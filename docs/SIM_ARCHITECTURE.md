# NetAnatomy 3D — Shared Simulation Architecture (`src/sim`)

Phase **SIM-0** introduces one pure TypeScript, framework-free discrete-event simulation engine shared by every lab (**Connect**, **Link Budget**, **Rack & Cabinet**, **Parts Lab**, and **Learn** missions). React components and Three.js renderers never implement device logic—they only read immutable snapshots from `useSimStore` and dispatch commands to the Comlink Web Worker.

---

## 1. Architecture Overview

```
React UI / 3D Canvas
        │
        │  reads SimSnapshot / sends commands
        ▼
  useSimStore (Zustand)
        │
        │  Comlink RPC (off main thread)
        ▼
   worker.ts (Web Worker)
        │
        ▼
  SimulationEngine (pure TS)
   ├── SimSceneGraph (Devices > Ports > Links)
   ├── SimScheduler  (1x, 2x, 10x, pause, step)
   ├── SeededRng     (Mulberry32, reproducible)
   ├── BehaviorRegistry (mapped by DeviceCategory)
   ├── optical.ts    (delegates to powerBudget() & canConnect())
   ├── commands.ts   (undo/redo Command pattern)
   └── Event Log & Packet Trace (feeds /log print, show logging)
```

### Key Files
| File | Responsibility |
| --- | --- |
| `src/sim/types.ts` | Scene graph, `SimFrame`, `SimEvent`, `PacketTraceHop`, `SourcedValue<T>` truth badges (`datasheet` / `typical` / `simulated`) |
| `src/sim/rng.ts` | Deterministic Mulberry32 PRNG with state capture/restore |
| `src/sim/scheduler.ts` | Priority-sorted discrete-event queue and simulated clock |
| `src/sim/optical.ts` | Single-source-of-truth wrapper around `src/engine/powerBudget.ts` and `src/engine/compatibility.ts` |
| `src/sim/behaviors/` | Modular `DeviceBehavior` interface, category registry, and built-in L2/L3/Firewall/OLT/ONU/Passive/Host pipelines |
| `src/sim/commands.ts` | Reversible commands for undo/redo |
| `src/sim/engine.ts` | Headless `SimulationEngine` with JSON save/load and named snapshot/restore |
| `src/sim/worker.ts` | Comlink Web Worker host keeping the UI/3D main thread free |
| `src/sim/workerClient.ts` | Comlink proxy client with non-Worker fallback for SSR/tests |
| `src/sim/useSimStore.ts` | Shared Zustand store exposing state snapshots and async commands |

---

## 2. Scene Graph & Frame Model

- **Device**: `{ id, modelRef, category, powerState, config, ports, runtime, behaviors[], specSource }`
- **Port**: physical/passive interface with `medium`, `speedGbps`, `duplex`, `adminUp`, `linkState`, optical readouts (`txPowerDbm`, `rxPowerDbm`, `rxSensitivityDbm`, `overloadDbm`, `opticalAlarm`), and counters (`rxFrames`, `txFrames`, `crcErrors`, `drops`, `ber`).
- **Link**: connects two `(deviceId, portId)` endpoints with `medium` (`copper`, `smf`, `mmf`, `coax`, `wireless`), `lengthKm`, `connectors`, `splices`, `lossItems[]`, `state` (`up` / `down` / `flapping`), `speedGbps`, `duplex`, and `errorRate`.
- **Frame (`SimFrame`)**:
  ```ts
  {
    l2: { srcMac, dstMac, vlan: number[], etherType },
    l3?: { src, dst, proto, ttl },
    l4?: { srcPort?, dstPort?, flags?, seq?, icmpType? },
    payloadKind:
      | 'arp' | 'dhcp' | 'pppoe-discovery' | 'pppoe-session'
      | 'icmp' | 'tcp-http' | 'bgp-keepalive' | 'ospf-hello'
      | 'olt-ploam' | 'epon-mpcp',
    sizeBytes: number,
    flowId: string,
  }
  ```

---

## 3. Optical Single Source of Truth

`src/sim/optical.ts` never duplicates compatibility or loss math. On every link change, power change, or loss injection it calls:

1. `canConnect()` (`src/engine/compatibility.ts`) for physical/protocol/speed validation.
2. `powerBudget()` (`src/engine/powerBudget.ts`) for end-to-end dBm calculation.

Derived states:
- **Rx < sensitivity** → `opticalAlarm: 'los'`, link forced `down`.
- **Rx > overload** → `opticalAlarm: 'overload'`, `flapping` with errors (or `down` when > 2 dB over ceiling).
- **Thin margin (< 3 dB)** → `opticalAlarm: 'low-margin'`, rising `ber` and `crcErrors` counters during ticks and frame reception.

---

## 4. `DeviceBehavior` Interface

Behaviors register by `DeviceCategory`, so adding a new device to `/src/data` requires **data only**, not code:

```ts
export interface DeviceBehavior {
  id: string;
  categories: DeviceCategory[];
  onPower?: (ctx: BehaviorContext, device: SimDevice, nextState: PowerState) => void;
  onTick?: (ctx: BehaviorContext, device: SimDevice, deltaMs: number) => void;
  onFrame?: (ctx: BehaviorContext, device: SimDevice, inPortId: string, frame: SimFrame) => boolean | void;
  onConfigChange?: (ctx: BehaviorContext, device: SimDevice, prevConfig: SimDeviceConfig, nextConfig: SimDeviceConfig) => void;
  onCommand?: (ctx: BehaviorContext, device: SimDevice, command: string) => CommandResult | null;
  ledMap?: (device: SimDevice) => Record<string, SimLedState>;
}
```

Built-in category modules:
- `l2-switch` (`switch`, `hub-repeater-bridge`): MAC learning, VLAN-aware flooding, loop guard.
- `l3-router` (`router`, `bras`, `sdn-controller`, `load-balancer`): prefix routing, TTL decrement, ARP, ICMP, BGP/OSPF keepalives.
- `firewall-acl` (`firewall`): ACL deny rules prior to L3 pipeline.
- `pon-olt` (`olt`): periodic GPON PLOAM / EPON MPCP control frames.
- `pon-onu` (`onu`, `modem`): registration tracking and `pon`/`los` LED state map.
- `passive-passthrough` (`odf`, `patch-panel`, `splitter`, `attenuator`, `wdm`, `splice-closure`, `fdb-box`, `coax-splitter`, `cable-management`): zero-power port-to-port or fan-out pass-through.
- `generic-host` (`server-appliance`, `access-point`, `media-converter`, `wlc`, `iot-gateway`, etc.).

---

## 5. "Hello World" Two-Device Ping Example

```ts
import { SimulationEngine } from '@/src/sim';

const sim = new SimulationEngine({ seed: 42, name: 'Hello World Ping' });

sim.addDevice(
  sim.createDevice({
    id: 'r1',
    modelRef: 'mikrotik-ccr2004-1g-12s-2xs',
    category: 'router',
    hostname: 'R1-CORE',
    mgmtIp: '10.0.0.1',
    ports: [{ id: 'ether1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '10.0.0.1' }],
  }),
);

sim.addDevice(
  sim.createDevice({
    id: 'r2',
    modelRef: 'mikrotik-ccr2004-1g-12s-2xs',
    category: 'router',
    hostname: 'R2-EDGE',
    mgmtIp: '10.0.0.2',
    ports: [{ id: 'ether1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '10.0.0.2' }],
  }),
);

sim.addLink({
  id: 'link-1',
  label: 'R1↔R2',
  a: { deviceId: 'r1', portId: 'ether1' },
  b: { deviceId: 'r2', portId: 'ether1' },
  medium: 'copper',
  lengthKm: 0.01,
  connectors: 2,
  splices: 0,
  lossItems: [],
  state: 'up',
  speedGbps: 1,
  duplex: 'full',
  errorRate: 0,
});

// Send ICMP echo-request and advance discrete clock
sim.runCommand('r1', 'ping 10.0.0.2');
sim.step(100);

// Inspect hop-by-hop trace and device CLI logs
console.log(sim.getPacketTrace());
console.log(sim.runCommand('r1', '/log print').output);
console.log(sim.runCommand('r1', 'show logging').output);
```

---

## 6. Truth Labels, Persistence & Testing

- **Truth Labels**: Every optical reading, loss item, event, trace hop, and CLI output carries `source: 'datasheet' | 'typical' | 'simulated'`.
- **Undo / Redo**: Reversible commands (`AddDevice`, `RemoveDevice`, `AddLink`, `RemoveLink`, `SetDevicePower`, `UpdateDeviceConfig`, `SetLinkState`, `InjectLoss`).
- **Snapshot / Restore**: Call `saveSnapshot('baseline')`, inject faults, and `restoreSnapshot('baseline')` for instant "break it and reset" training.
- **JSON Save / Load**: `saveJson()` / `loadJson(json)` persist the entire scene, RNG state, simulated clock, event log, and packet trace.
- **Verification**: Run `npm test` (Vitest) to verify deterministic replay, loop-guard termination, optical LOS/overload/BER+CRC behavior, persistence, and 50-device performance.

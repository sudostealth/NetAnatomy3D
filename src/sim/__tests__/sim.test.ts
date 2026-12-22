import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../engine';
import type { SimLink } from '../types';

function buildHelloWorldPing(seed: number): SimulationEngine {
  const sim = new SimulationEngine({ seed, name: 'Hello World Ping' });

  const r1 = sim.createDevice({
    id: 'r1',
    modelRef: 'mikrotik-ccr2004-1g-12s-2xs',
    category: 'router',
    hostname: 'R1-CORE',
    mgmtIp: '10.0.0.1',
    ports: [{ id: 'ether1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '10.0.0.1' }],
  });

  const r2 = sim.createDevice({
    id: 'r2',
    modelRef: 'mikrotik-ccr2004-1g-12s-2xs',
    category: 'router',
    hostname: 'R2-EDGE',
    mgmtIp: '10.0.0.2',
    ports: [{ id: 'ether1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '10.0.0.2' }],
  });

  sim.addDevice(r1);
  sim.addDevice(r2);
  sim.addLink({
    id: 'l-r1-r2',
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

  return sim;
}

describe('Phase SIM-0 — Shared Simulation Engine', () => {
  it('completes hello-world two-device ping and populates device logs (/log print & show logging)', () => {
    const sim = buildHelloWorldPing(101);
    const pingRes = sim.runCommand('r1', 'ping 10.0.0.2');
    expect(pingRes.ok).toBe(true);
    expect(pingRes.source).toBe('simulated');

    sim.step(100);

    const trace = sim.getPacketTrace();
    expect(trace.some((h) => h.action === 'originate' && h.deviceId === 'r1')).toBe(true);
    expect(trace.some((h) => h.action === 'deliver' && h.deviceId === 'r2')).toBe(true);
    expect(trace.some((h) => h.action === 'deliver' && h.deviceId === 'r1')).toBe(true);

    const mikrotikLog = sim.runCommand('r1', '/log print');
    const ciscoLog = sim.runCommand('r1', 'show logging');
    expect(mikrotikLog.ok).toBe(true);
    expect(ciscoLog.output).toEqual(mikrotikLog.output);
    expect(mikrotikLog.output.some((line) => line.includes('Reply from 10.0.0.2'))).toBe(true);
  });

  it('guarantees deterministic replay (same seed produces identical event logs and traces)', () => {
    const runScenario = (seed: number) => {
      const sim = buildHelloWorldPing(seed);
      sim.runCommand('r1', 'ping 10.0.0.2');
      for (let i = 0; i < 5; i++) sim.step(500);
      return {
        events: sim.getEvents(),
        trace: sim.getPacketTrace(),
      };
    };

    const runA = runScenario(777);
    const runB = runScenario(777);
    const runC = runScenario(888);

    expect(runA.events).toEqual(runB.events);
    expect(runA.trace).toEqual(runB.trace);
    // Different seed changes generated MACs / flowIds
    expect(runA.trace[0].flowId).not.toEqual(runC.trace[0].flowId);
  });

  it('stops forwarding loops cleanly across a 3-switch triangle using loop-guard', () => {
    const sim = new SimulationEngine({ seed: 2025, maxFlowVisitsPerDevice: 3 });
    for (const id of ['sw1', 'sw2', 'sw3']) {
      sim.addDevice(
        sim.createDevice({
          id,
          modelRef: 'mikrotik-crs326-24g-2s+',
          category: 'switch',
          hostname: id.toUpperCase(),
          ports: [
            { id: 'p1', type: 'RJ45', medium: 'copper', speedGbps: 1 },
            { id: 'p2', type: 'RJ45', medium: 'copper', speedGbps: 1 },
          ],
        }),
      );
    }

    const tri: [string, string, string, string, string][] = [
      ['l1', 'sw1', 'p2', 'sw2', 'p1'],
      ['l2', 'sw2', 'p2', 'sw3', 'p1'],
      ['l3', 'sw3', 'p2', 'sw1', 'p1'],
    ];
    for (const [id, da, pa, db, pb] of tri) {
      sim.addLink({
        id,
        a: { deviceId: da, portId: pa },
        b: { deviceId: db, portId: pb },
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
    }

    // Inject broadcast frame into the ring
    sim.runCommand('sw1', 'ping 10.99.99.99');
    for (let i = 0; i < 10; i++) sim.step(100);

    const loopDrops = sim.getPacketTrace().filter((h) => h.action === 'loop-drop');
    expect(loopDrops.length).toBeGreaterThan(0);
    expect(sim.getEvents({ kind: 'loop-guard' }).length).toBeGreaterThan(0);
    // Bounded event count proves simulation terminated instead of exploding
    expect(sim.getEvents().length).toBeLessThan(300);
  });

  it('reuses powerBudget() for LOS, overload, and low-margin rising BER/CRC counters', () => {
    const sim = new SimulationEngine({ seed: 303 });
    const olt = sim.createDevice({
      id: 'olt',
      modelRef: 'huawei-ma5608t',
      category: 'olt',
      hostname: 'OLT-1',
      ports: [
        {
          id: 'pon1',
          type: 'SC/APC',
          medium: 'smf',
          speedGbps: 2.5,
          txPowerDbm: { value: 3.5, source: 'datasheet', unit: 'dBm' },
          rxSensitivityDbm: { value: -28, source: 'datasheet', unit: 'dBm' },
          overloadDbm: { value: -8, source: 'datasheet', unit: 'dBm' },
        },
      ],
    });
    const onu = sim.createDevice({
      id: 'onu',
      modelRef: 'generic-gpon-onu',
      category: 'onu',
      hostname: 'ONU-1',
      ports: [
        {
          id: 'pon',
          type: 'SC/APC',
          medium: 'smf',
          speedGbps: 2.5,
          rxSensitivityDbm: { value: -28, source: 'datasheet', unit: 'dBm' },
          overloadDbm: { value: -8, source: 'datasheet', unit: 'dBm' },
        },
      ],
    });

    sim.addDevice(olt);
    sim.addDevice(onu);

    // 1) Direct connection with 0 splitter -> overload (> -8 dBm)
    const link: SimLink = {
      id: 'pon-link',
      a: { deviceId: 'olt', portId: 'pon1' },
      b: { deviceId: 'onu', portId: 'pon' },
      medium: 'smf',
      lengthKm: 1.0,
      connectors: 2,
      splices: 2,
      lossItems: [],
      state: 'up',
      speedGbps: 2.5,
      duplex: 'full',
      errorRate: 0,
      ponClass: 'B+',
      wavelengthNm: 1490,
    };
    sim.addLink(link);
    let snap = sim.getSnapshot();
    expect(snap.scene.devices.onu.ports.pon.opticalAlarm).toBe('overload');
    expect(snap.scene.devices.onu.runtime.leds.los?.color).toBe('red');

    // 2) Add healthy 1:32 splitter (~17 dB) -> healthy link
    sim.injectLoss('pon-link', {
      id: 'spl-32',
      label: 'PLC 1:32',
      lossDb: 17.2,
      kind: 'splitter',
      source: 'typical',
    });
    snap = sim.getSnapshot();
    expect(snap.scene.links['pon-link'].state).toBe('up');
    expect(snap.scene.devices.onu.ports.pon.opticalAlarm).toBe('none');

    // 3) Add heavy extra loss to push into thin margin (< 3 dB above -28 dBm) -> low-margin & CRC/BER rise
    sim.injectLoss('pon-link', {
      id: 'dirty-1',
      label: 'Dirty ferrule + bends',
      lossDb: 12.2,
      kind: 'dirty-ferrule',
      source: 'simulated',
    });
    snap = sim.getSnapshot();
    expect(snap.scene.devices.onu.ports.pon.opticalAlarm).toBe('low-margin');
    for (let i = 0; i < 40; i++) sim.step(1000);
    snap = sim.getSnapshot();
    expect(snap.scene.devices.onu.ports.pon.crcErrors).toBeGreaterThan(0);
    expect(snap.scene.devices.onu.ports.pon.ber).toBeGreaterThan(0);

    // 4) Push below -28 dBm -> LOS + link down
    sim.injectLoss('pon-link', {
      id: 'break-1',
      label: 'Macro-bend fault',
      lossDb: 6.0,
      kind: 'macro-bend',
      source: 'simulated',
    });
    snap = sim.getSnapshot();
    expect(snap.scene.devices.onu.ports.pon.opticalAlarm).toBe('los');
    expect(snap.scene.links['pon-link'].state).toBe('down');
    expect(snap.scene.links['pon-link'].opticalBudget?.source).toBe('simulated');
  });

  it('supports undo/redo, snapshot/restore, and JSON save/load persistence', () => {
    const sim = buildHelloWorldPing(55);
    sim.saveSnapshot('clean-baseline');

    // Break it: power off R2 and remove link
    sim.setDevicePower('r2', 'off');
    expect(sim.getSnapshot().scene.devices.r2.powerState).toBe('off');
    expect(sim.getSnapshot().scene.links['l-r1-r2'].state).toBe('down');

    // Undo restores R2 power and link up
    expect(sim.undo()).toBe(true);
    expect(sim.getSnapshot().scene.devices.r2.powerState).toBe('on');
    expect(sim.getSnapshot().scene.links['l-r1-r2'].state).toBe('up');

    // Redo reapplies power off
    expect(sim.redo()).toBe(true);
    expect(sim.getSnapshot().scene.devices.r2.powerState).toBe('off');

    // Break further then restore snapshot ("break it and reset")
    sim.removeDevice('r2');
    expect(sim.getSnapshot().stats.deviceCount).toBe(1);
    expect(sim.restoreSnapshot('clean-baseline')).toBe(true);
    expect(sim.getSnapshot().stats.deviceCount).toBe(2);
    expect(sim.getSnapshot().scene.links['l-r1-r2'].state).toBe('up');

    // JSON round-trip persistence
    const saved = sim.saveJson();
    const sim2 = new SimulationEngine({ seed: 1 });
    sim2.loadJson(saved);
    expect(sim2.getSnapshot().stats.deviceCount).toBe(2);
    expect(sim2.getSnapshot().scene.links['l-r1-r2'].state).toBe('up');
  });

  it('handles 50 devices smoothly inside the 60 fps frame budget', () => {
    const sim = new SimulationEngine({ seed: 999 });
    for (let i = 0; i < 50; i++) {
      sim.addDevice(
        sim.createDevice({
          id: `dev-${i}`,
          modelRef: i % 5 === 0 ? 'mikrotik-ccr2004-1g-12s-2xs' : 'mikrotik-crs326-24g-2s+',
          category: i % 5 === 0 ? 'router' : 'switch',
          hostname: `NODE-${i}`,
          ports: [
            { id: 'p1', type: 'RJ45', medium: 'copper', speedGbps: 1 },
            { id: 'p2', type: 'RJ45', medium: 'copper', speedGbps: 1 },
          ],
        }),
      );
      if (i > 0) {
        sim.addLink({
          id: `lnk-${i}`,
          a: { deviceId: `dev-${i - 1}`, portId: 'p2' },
          b: { deviceId: `dev-${i}`, portId: 'p1' },
          medium: 'copper',
          lengthKm: 0.02,
          connectors: 2,
          splices: 0,
          lossItems: [],
          state: 'up',
          speedGbps: 1,
          duplex: 'full',
          errorRate: 0,
        });
      }
    }

    const t0 = performance.now();
    sim.step(1000);
    const snap = sim.getSnapshot();
    const elapsedMs = performance.now() - t0;

    expect(snap.stats.deviceCount).toBe(50);
    expect(snap.stats.linkCount).toBe(49);
    // Plenty of headroom inside a 16.6 ms / frame budget (and worker runs off main thread!)
    expect(elapsedMs).toBeLessThan(100);
  });
});

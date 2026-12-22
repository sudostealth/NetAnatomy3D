import type {
  HubForwardResult,
  L2ForwardDecision,
  LacpBondResult,
  LacpMemberState,
  MacTableEntry,
  RepeaterResult,
  StpBridgeConfig,
  StpLinkConfig,
  StpPortResult,
  StpTopologyResult,
  SwitchPortVlanConfig,
} from './types';

function isBroadcastOrMulticast(mac: string): boolean {
  const m = mac.toLowerCase();
  if (m === 'ff:ff:ff:ff:ff:ff') return true;
  const firstOctet = parseInt(m.split(':')[0] ?? '0', 16);
  return (firstOctet & 1) === 1;
}

/**
 * Pure MAC learning & aging table for L2 switches and bridges.
 * Supports aging (default 300 s), static entries, and per-VLAN scoping.
 */
export class SwitchMacTable {
  private entries = new Map<string, MacTableEntry>();
  readonly agingTimeoutMs: number;

  constructor(agingTimeoutMs = 300_000) {
    this.agingTimeoutMs = agingTimeoutMs;
  }

  private key(mac: string, vlan: number): string {
    return `${vlan}:${mac.toLowerCase()}`;
  }

  learn(mac: string, portId: string, vlan: number, simTimeMs: number, dynamic = true): boolean {
    if (!mac || isBroadcastOrMulticast(mac)) return false;
    const k = this.key(mac, vlan);
    this.entries.set(k, { mac: mac.toLowerCase(), portId, vlan, learnedAtMs: simTimeMs, dynamic });
    return true;
  }

  lookup(mac: string, vlan: number, simTimeMs: number): MacTableEntry | null {
    const k = this.key(mac, vlan);
    const e = this.entries.get(k);
    if (!e) return null;
    if (e.dynamic && simTimeMs - e.learnedAtMs > this.agingTimeoutMs) {
      this.entries.delete(k);
      return null;
    }
    return e;
  }

  ageOut(simTimeMs: number): number {
    let removed = 0;
    for (const [k, e] of this.entries.entries()) {
      if (e.dynamic && simTimeMs - e.learnedAtMs > this.agingTimeoutMs) {
        this.entries.delete(k);
        removed++;
      }
    }
    return removed;
  }

  flushPort(portId: string): number {
    let removed = 0;
    for (const [k, e] of this.entries.entries()) {
      if (e.dynamic && e.portId === portId) {
        this.entries.delete(k);
        removed++;
      }
    }
    return removed;
  }

  clear(): void {
    this.entries.clear();
  }

  list(simTimeMs?: number): MacTableEntry[] {
    if (simTimeMs !== undefined) this.ageOut(simTimeMs);
    return [...this.entries.values()];
  }
}

/**
 * Evaluate L2 VLAN tagging/untagging, QinQ (802.1ad), port isolation,
 * bridge membership, storm control, and MAC unicast vs flood decision.
 */
export function evaluateL2SwitchFrame(params: {
  inPort: SwitchPortVlanConfig;
  allPorts: SwitchPortVlanConfig[];
  upPortIds: Set<string>;
  blockedPortIds?: Set<string>;
  macTable: SwitchMacTable;
  srcMac: string;
  dstMac: string;
  ingressVlans: number[];
  simTimeMs: number;
  isBumpTraffic?: boolean; // broadcast / unknown-unicast / multicast
  recentStormFpsOnPort?: number;
}): L2ForwardDecision {
  const {
    inPort,
    allPorts,
    upPortIds,
    blockedPortIds,
    macTable,
    srcMac,
    dstMac,
    ingressVlans,
    simTimeMs,
    recentStormFpsOnPort = 0,
  } = params;

  if (blockedPortIds?.has(inPort.portId)) {
    return {
      action: 'drop',
      outPorts: [],
      reason: `STP blocking ingress port ${inPort.portId}`,
      source: 'simulated',
    };
  }

  // Storm control enforcement on BUM traffic
  const isBum = isBroadcastOrMulticast(dstMac) || Boolean(params.isBumpTraffic);
  if (isBum && inPort.stormLimitFps !== undefined && recentStormFpsOnPort >= inPort.stormLimitFps) {
    return {
      action: 'drop',
      outPorts: [],
      stormDropped: true,
      reason: `Storm control dropped frame on ${inPort.portId} (${recentStormFpsOnPort} >= ${inPort.stormLimitFps} fps)`,
      source: 'simulated',
    };
  }

  // Resolve internal VLAN stack on ingress
  let internalVlans: number[] = [...ingressVlans];
  let ingressVlan: number;

  if (inPort.mode === 'access') {
    if (ingressVlans.length > 0 && ingressVlans[0] !== inPort.pvid) {
      return {
        action: 'drop',
        outPorts: [],
        reason: `Access port ${inPort.portId} (PVID ${inPort.pvid}) rejected tagged VLAN ${ingressVlans[0]}`,
        source: 'simulated',
      };
    }
    internalVlans = [inPort.pvid];
    ingressVlan = inPort.pvid;
  } else if (inPort.mode === 'qinq-edge') {
    const sVlan = inPort.sVlan ?? inPort.pvid;
    internalVlans = [sVlan, ...ingressVlans];
    ingressVlan = sVlan;
  } else {
    // trunk / hybrid
    const nativeVlan = inPort.nativeVlan ?? inPort.pvid;
    if (ingressVlans.length === 0) {
      internalVlans = [nativeVlan];
      ingressVlan = nativeVlan;
    } else {
      ingressVlan = ingressVlans[0];
      if (inPort.allowedVlans && inPort.allowedVlans.length > 0 && !inPort.allowedVlans.includes(ingressVlan)) {
        return {
          action: 'drop',
          outPorts: [],
          reason: `Trunk ${inPort.portId} denied VLAN ${ingressVlan} (not in allowed list)`,
          source: 'simulated',
        };
      }
    }
  }

  macTable.learn(srcMac, inPort.portId, ingressVlan, simTimeMs);

  const inBridge = inPort.bridge ?? 'br0';

  const canEgressTo = (outP: SwitchPortVlanConfig): { vlans: number[]; action: L2ForwardDecision['outPorts'][number]['action'] } | null => {
    if (outP.portId === inPort.portId) return null;
    if (!upPortIds.has(outP.portId)) return null;
    if (blockedPortIds?.has(outP.portId)) return null;
    if ((outP.bridge ?? 'br0') !== inBridge) return null;
    // Port isolation rule: isolated <-> isolated blocked
    if (inPort.isolated && outP.isolated) return null;

    if (outP.mode === 'access') {
      if (internalVlans[0] !== outP.pvid) return null;
      return { vlans: [], action: 'untag' };
    }

    if (outP.mode === 'qinq-edge') {
      const sVlan = outP.sVlan ?? outP.pvid;
      if (internalVlans[0] !== sVlan) return null;
      // Pop outer S-tag when exiting toward customer edge
      return { vlans: internalVlans.slice(1), action: 'qinq-pop' };
    }

    // trunk / hybrid
    const allowed = outP.allowedVlans;
    if (allowed && allowed.length > 0 && !allowed.includes(ingressVlan)) return null;
    const nativeVlan = outP.nativeVlan ?? outP.pvid;
    if (internalVlans.length === 1 && internalVlans[0] === nativeVlan) {
      return { vlans: [], action: 'untag' };
    }
    return {
      vlans: [...internalVlans],
      action: inPort.mode === 'qinq-edge' ? 'qinq-push' : 'tag',
    };
  };

  // Unicast MAC lookup
  if (!isBroadcastOrMulticast(dstMac)) {
    const hit = macTable.lookup(dstMac, ingressVlan, simTimeMs);
    if (hit) {
      const outP = allPorts.find((p) => p.portId === hit.portId);
      if (outP) {
        const res = canEgressTo(outP);
        if (res) {
          return {
            action: 'forward',
            outPorts: [{ portId: outP.portId, vlans: res.vlans, action: res.action }],
            reason: `MAC hit ${dstMac} VLAN ${ingressVlan} -> ${outP.portId} (${res.action})`,
            source: 'simulated',
          };
        }
        return {
          action: 'drop',
          outPorts: [],
          reason: `MAC hit ${outP.portId} blocked by VLAN/isolation/STP rule`,
          source: 'simulated',
        };
      }
    }
  }

  // Broadcast / unknown-unicast flood
  const flooded: L2ForwardDecision['outPorts'] = [];
  for (const outP of allPorts) {
    const res = canEgressTo(outP);
    if (res) flooded.push({ portId: outP.portId, vlans: res.vlans, action: res.action });
  }

  if (flooded.length === 0) {
    return {
      action: 'drop',
      outPorts: [],
      reason: `No eligible egress ports for VLAN ${ingressVlan}`,
      source: 'simulated',
    };
  }

  return {
    action: 'flood',
    outPorts: flooded,
    reason: isBroadcastOrMulticast(dstMac)
      ? `Broadcast flood VLAN ${ingressVlan} to ${flooded.length} port(s)`
      : `Unknown-unicast flood VLAN ${ingressVlan} to ${flooded.length} port(s)`,
    source: 'simulated',
  };
}

/**
 * Simplified RSTP spanning tree solver (single CST instance; PVST+/MSTP marked not simulated).
 * Elects lowest (priority, bridgeMac) as Root Bridge, computes shortest root path cost,
 * blocks redundant links to break L2 loops, and tracks topology changes.
 */
export function computeStpTopology(
  bridges: StpBridgeConfig[],
  links: StpLinkConfig[],
  previousTopologyChanges = 0,
  previousBlockedKey = '',
): StpTopologyResult {
  if (bridges.length === 0) {
    return {
      rootBridgeId: '',
      loopDetected: false,
      blockedPorts: [],
      ports: {},
      topologyChanges: previousTopologyChanges,
      source: 'simulated',
    };
  }

  const compareBridgeId = (a: StpBridgeConfig, b: StpBridgeConfig): number => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.bridgeMac.localeCompare(b.bridgeMac);
  };

  const sorted = [...bridges].sort(compareBridgeId);
  const root = sorted[0];
  const byId = new Map(bridges.map((b) => [b.deviceId, b]));
  const costToRoot = new Map<string, number>();
  const rootPortOf = new Map<string, string>();
  const activeLinks = links.filter((l) => l.up);

  costToRoot.set(root.deviceId, 0);

  // Bellman-Ford relaxation for deterministic shortest root paths
  for (let i = 0; i < bridges.length; i++) {
    let updated = false;
    for (const l of activeLinks) {
      const ca = costToRoot.get(l.aDeviceId);
      const cb = costToRoot.get(l.bDeviceId);
      if (ca !== undefined) {
        const cand = ca + l.cost;
        if (cb === undefined || cand < cb) {
          costToRoot.set(l.bDeviceId, cand);
          rootPortOf.set(l.bDeviceId, l.bPortId);
          updated = true;
        }
      }
      if (cb !== undefined) {
        const cand = cb + l.cost;
        if (ca === undefined || cand < ca) {
          costToRoot.set(l.aDeviceId, cand);
          rootPortOf.set(l.aDeviceId, l.aPortId);
          updated = true;
        }
      }
    }
    if (!updated) break;
  }

  const ports: Record<string, StpPortResult> = {};
  const blockedPorts: Array<{ deviceId: string; portId: string }> = [];

  for (const b of bridges) {
    const bCost = costToRoot.get(b.deviceId) ?? Infinity;
    for (const pid of b.portIds) {
      ports[`${b.deviceId}:${pid}`] = {
        deviceId: b.deviceId,
        portId: pid,
        role: 'disabled',
        state: 'disabled',
        costToRoot: bCost,
      };
    }
  }

  for (const l of activeLinks) {
    const ba = byId.get(l.aDeviceId);
    const bb = byId.get(l.bDeviceId);
    if (!ba || !bb) continue;
    const ca = costToRoot.get(l.aDeviceId) ?? Infinity;
    const cb = costToRoot.get(l.bDeviceId) ?? Infinity;
    const keyA = `${l.aDeviceId}:${l.aPortId}`;
    const keyB = `${l.bDeviceId}:${l.bPortId}`;

    const aIsRootPort = rootPortOf.get(l.aDeviceId) === l.aPortId;
    const bIsRootPort = rootPortOf.get(l.bDeviceId) === l.bPortId;

    if (aIsRootPort) {
      ports[keyA] = { deviceId: l.aDeviceId, portId: l.aPortId, role: 'root', state: 'forwarding', costToRoot: ca };
      ports[keyB] = { deviceId: l.bDeviceId, portId: l.bPortId, role: 'designated', state: 'forwarding', costToRoot: cb };
    } else if (bIsRootPort) {
      ports[keyB] = { deviceId: l.bDeviceId, portId: l.bPortId, role: 'root', state: 'forwarding', costToRoot: cb };
      ports[keyA] = { deviceId: l.aDeviceId, portId: l.aPortId, role: 'designated', state: 'forwarding', costToRoot: ca };
    } else {
      // Redundant link creating a loop: pick designated side by lower root cost then lower bridge ID
      const aWins = ca < cb || (ca === cb && compareBridgeId(ba, bb) < 0);
      if (aWins) {
        ports[keyA] = { deviceId: l.aDeviceId, portId: l.aPortId, role: 'designated', state: 'forwarding', costToRoot: ca };
        ports[keyB] = { deviceId: l.bDeviceId, portId: l.bPortId, role: 'alternate', state: 'blocking', costToRoot: cb };
        blockedPorts.push({ deviceId: l.bDeviceId, portId: l.bPortId });
      } else {
        ports[keyB] = { deviceId: l.bDeviceId, portId: l.bPortId, role: 'designated', state: 'forwarding', costToRoot: cb };
        ports[keyA] = { deviceId: l.aDeviceId, portId: l.aPortId, role: 'alternate', state: 'blocking', costToRoot: ca };
        blockedPorts.push({ deviceId: l.aDeviceId, portId: l.aPortId });
      }
    }
  }

  const nextBlockedKey = blockedPorts
    .map((p) => `${p.deviceId}:${p.portId}`)
    .sort()
    .join(',');
  const tc =
    previousBlockedKey && previousBlockedKey !== nextBlockedKey
      ? previousTopologyChanges + 1
      : !previousBlockedKey && blockedPorts.length > 0
        ? previousTopologyChanges + 1
        : previousTopologyChanges;

  return {
    rootBridgeId: root.deviceId,
    loopDetected: blockedPorts.length > 0,
    blockedPorts,
    ports,
    topologyChanges: tc,
    source: 'simulated',
  };
}

/**
 * Simplified LACP (802.3ad) bonding negotiator.
 * Active-Active and Active-Passive bundle when keys match; Passive-Passive stays unbundled.
 */
export function evaluateLacpBond(
  bondId: string,
  members: LacpMemberState[],
  memberSpeedGbps: number,
  partnerMode: 'active' | 'passive',
  flowHash = 0,
): LacpBondResult {
  const bundled: string[] = [];
  const standby: string[] = [];

  for (const m of members) {
    const modeCompatible = m.mode === 'active' || partnerMode === 'active';
    const keyCompatible = m.partnerKey === undefined || m.partnerKey === m.key;
    if (m.adminUp && m.linkUp && modeCompatible && keyCompatible) {
      bundled.push(m.portId);
    } else {
      standby.push(m.portId);
    }
  }

  const up = bundled.length > 0;
  const selectedPortId = up ? bundled[Math.abs(flowHash) % bundled.length] : undefined;

  return {
    bondId,
    up,
    bundledPorts: bundled,
    standbyPorts: standby,
    aggregateGbps: Number((bundled.length * memberSpeedGbps).toFixed(2)),
    selectedPortId,
    reason: up
      ? `LACP bundled ${bundled.length}/${members.length} links (${bundled.length * memberSpeedGbps} Gbps)`
      : 'LACP down: no compatible active member links',
    source: 'simulated',
  };
}

/**
 * Legacy shared-media Hub behavior: repeats every frame to all other UP ports
 * and detects collisions when simultaneous transmitters share the collision domain.
 */
export function evaluateHubForward(params: {
  inPortId: string;
  upPortIds: string[];
  simultaneousTxCount: number;
  prevCollisions: number;
  prevBroadcasts: number;
}): HubForwardResult {
  const collisionOccurred = params.simultaneousTxCount > 1;
  const forwardedPorts = params.upPortIds.filter((p) => p !== params.inPortId);
  return {
    forwardedPorts: collisionOccurred ? [] : forwardedPorts,
    collisionOccurred,
    collisionCount: params.prevCollisions + (collisionOccurred ? 1 : 0),
    broadcastFrameCount: params.prevBroadcasts + 1,
    source: 'simulated',
  };
}

/**
 * 2-port inline Repeater / Optical Regenerator behavior:
 * regenerates signal cleanly and adds deterministic propagation latency.
 */
export function evaluateRepeater(
  inPortId: string,
  portA: string,
  portB: string,
  peerUp: boolean,
  addedLatencyMs = 0.02,
): RepeaterResult {
  const outPortId = inPortId === portA ? portB : inPortId === portB ? portA : null;
  if (!outPortId || !peerUp) {
    return { outPortId: null, regenerated: false, addedLatencyMs: 0, source: 'simulated' };
  }
  return { outPortId, regenerated: true, addedLatencyMs, source: 'simulated' };
}

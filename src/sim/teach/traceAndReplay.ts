import type { TeachSimState } from './faultCatalog';

export interface DetailedPacketHop {
  hopIndex: number;
  simTimeMs: number;
  deviceId: string;
  hostname: string;
  inPortId: string;
  outPortId?: string;
  vlan: number;
  macLookup: string;
  routeMatch: string;
  natAction: string;
  firewallRule: string;
  queue: string;
  decision: 'forward' | 'drop' | 'deliver' | 'flood';
  reason: string;
  ttl: number;
}

export interface PacketFlowTrace {
  flowId: string;
  label: string;
  payloadKind: 'pppoe-session' | 'icmp' | 'tcp-http' | 'vlan-202' | 'dhcp';
  packetBytes: number;
  delivered: boolean;
  hops: DetailedPacketHop[];
}

export interface TimelineFrame {
  index: number;
  simTimeMs: number;
  summary: string;
  alarmCount: number;
  throughputMbps: number;
  onuRxDbm: number;
  onuState: 'O5' | 'O6' | 'O7';
}

/** Trace a packet hop-by-hop across the REAL simulation state showing L2/L3/NAT/FW/Queue decisions */
export function traceFlow(
  state: TeachSimState,
  payloadKind: PacketFlowTrace['payloadKind'],
  packetBytes = 1480,
): PacketFlowTrace {
  const hops: DetailedPacketHop[] = [];
  let ttl = 64;
  let delivered = true;

  const isBranchVlan = payloadKind === 'vlan-202';
  const path = isBranchVlan
    ? ['cpe-1', 'acc-sw', 'bng-1', 'fw-1', 'iig-1']
    : ['onu-1', 'olt-1', 'bng-1', 'fw-1', 'iig-1'];

  for (let i = 0; i < path.length; i++) {
    const devId = path[i];
    const nextDevId = path[i + 1];
    const node = state.nodes[devId];
    if (!node) continue;

    const inPort = i === 0 ? 'lan0' : `eth-${path[i - 1]}`;
    const outPort = nextDevId ? `eth-${nextDevId}` : 'wan0';
    const link = Object.values(state.links).find(
      (l) => (l.from === devId && l.to === nextDevId) || (l.to === devId && l.from === nextDevId),
    );

    const hop: DetailedPacketHop = {
      hopIndex: i + 1,
      simTimeMs: state.simTimeMs + i * 2,
      deviceId: devId,
      hostname: node.hostname,
      inPortId: inPort,
      outPortId: nextDevId ? outPort : undefined,
      vlan: isBranchVlan ? 202 : 100,
      macLookup: node.role === 'switch' || node.role === 'olt' ? `HIT (${node.macCount} entries)` : 'local/bypass',
      routeMatch: node.role === 'bng' || node.role === 'iig' ? (node.hasDefaultRoute ? '0.0.0.0/0 -> next-hop' : 'MISS') : 'L2',
      natAction: node.role === 'bng' ? (node.cgnatFreePorts > 0 ? 'CGNAT src-nat OK' : 'EXHAUSTED') : 'none',
      firewallRule: node.role === 'firewall' ? (node.firewallAllowInternet ? 'Rule #2 accept established' : 'Rule #1 DROP customer-in') : 'n/a',
      queue: link && link.utilizationPct > 90 ? 'Queue #3 fq-codel (CONGESTED)' : 'Queue #1 default (OK)',
      decision: nextDevId ? 'forward' : 'deliver',
      reason: nextDevId ? 'Forwarded cleanly' : 'Delivered to destination',
      ttl,
    };

    if (!node.powerOn) {
      hop.decision = 'drop';
      hop.reason = `Device ${node.hostname} powered OFF`;
      delivered = false;
      hops.push(hop);
      break;
    }
    if (devId === 'olt-1' && !node.sfpOk) {
      hop.decision = 'drop';
      hop.reason = 'SFP transceiver rejected / LOS';
      delivered = false;
      hops.push(hop);
      break;
    }
    if (devId === 'onu-1' && (node.rogueLaser || state.onuState !== 'O5')) {
      hop.decision = 'drop';
      hop.reason = node.rogueLaser ? 'Rogue ONU continuous TX blinding PON' : `ONU not registered (${state.onuState}, Rx ${state.onuRxDbm} dBm)`;
      delivered = false;
      hops.push(hop);
      break;
    }
    if (devId === 'acc-sw' && isBranchVlan && !node.allowedVlans.includes(202)) {
      hop.decision = 'drop';
      hop.reason = 'VLAN 202 not allowed on switch trunk/access port';
      delivered = false;
      hops.push(hop);
      break;
    }
    if (devId === 'bng-1') {
      if (payloadKind === 'dhcp' && node.dhcpFreeLeases <= 0) {
        hop.decision = 'drop';
        hop.reason = 'DHCP pool exhausted (0 free leases)';
        delivered = false;
        hops.push(hop);
        break;
      }
      if (!node.pppoeAuthOk && payloadKind === 'pppoe-session') {
        hop.decision = 'drop';
        hop.reason = 'RADIUS Access-Reject: invalid PPPoE password';
        delivered = false;
        hops.push(hop);
        break;
      }
      if (!node.hasDefaultRoute) {
        hop.decision = 'drop';
        hop.reason = 'No matching route to 0.0.0.0/0 (blackhole)';
        delivered = false;
        hops.push(hop);
        break;
      }
      if (node.cgnatFreePorts <= 0 && payloadKind === 'tcp-http') {
        hop.decision = 'drop';
        hop.reason = 'CGNAT port block exhausted';
        delivered = false;
        hops.push(hop);
        break;
      }
    }
    if (devId === 'fw-1' && !node.firewallAllowInternet) {
      hop.decision = 'drop';
      hop.reason = 'Blocked by Firewall Rule #1 (drop forward customer-in)';
      delivered = false;
      hops.push(hop);
      break;
    }
    if (link && link.cut) {
      hop.decision = 'drop';
      hop.reason = `Link ${link.id} physically cut (LOS)`;
      delivered = false;
      hops.push(hop);
      break;
    }
    if (link && packetBytes > link.mtuBytes) {
      hop.decision = 'drop';
      hop.reason = `MTU exceeded (${packetBytes}B > ${link.mtuBytes}B, DF bit set)`;
      delivered = false;
      hops.push(hop);
      break;
    }
    if (link && link.hasLoop) {
      hop.decision = 'drop';
      hop.reason = 'STP loop-guard drop / broadcast storm';
      delivered = false;
      hops.push(hop);
      break;
    }

    if (node.role === 'bng' || node.role === 'firewall' || node.role === 'iig') {
      ttl = Math.max(0, ttl - 1);
    }
    hops.push(hop);
  }

  return {
    flowId: `${payloadKind}-${state.simTimeMs}`,
    label: isBranchVlan ? 'VLAN 202 Branch Flow' : `${payloadKind.toUpperCase()} Subscriber Flow`,
    payloadKind,
    packetBytes,
    delivered,
    hops,
  };
}

/** Encode/decode a TeachSimState into a compact shareable URL query parameter */
export function encodeTeachStateToQuery(state: TeachSimState): string {
  const payload = {
    s: state.seed,
    f: state.activeFaults.map((f) => [f.kind, f.target]),
  };
  const json = JSON.stringify(payload);
  return typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(json))) : Buffer.from(json).toString('base64');
}

export function decodeTeachQueryFaults(encoded: string): { seed: number; faults: Array<[string, string]> } | null {
  try {
    const raw =
      typeof atob === 'function' ? decodeURIComponent(escape(atob(encoded))) : Buffer.from(encoded, 'base64').toString('utf8');
    const parsed = JSON.parse(raw) as { s?: number; f?: Array<[string, string]> };
    if (typeof parsed.s === 'number' && Array.isArray(parsed.f)) {
      return { seed: parsed.s, faults: parsed.f };
    }
    return null;
  } catch {
    return null;
  }
}

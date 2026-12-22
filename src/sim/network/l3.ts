import type {
  BgpPeer,
  CgnatPortBlock,
  ConntrackEntry,
  DhcpLease,
  L3LookupResult,
  NatRule,
  OspfNeighbor,
  PolicyRouteRule,
  RouteEntry,
  TunnelInterfaceConfig,
} from './types';

// ==================== IPv4 CIDR Utilities ====================

export function ipToInt(ip: string): number {
  const parts = ip.trim().split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return -1;
  }
  return (((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + parts[3]) >>> 0;
}

export function intToIp(num: number): string {
  const n = num >>> 0;
  return `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;
}

export function parseCidr(cidr: string): { net: number; mask: number; prefixLen: number } | null {
  const [ipStr, lenStr] = cidr.trim().split('/');
  const ip = ipToInt(ipStr);
  if (ip === -1) return null;
  const prefixLen = lenStr === undefined ? 32 : Number(lenStr);
  if (!Number.isInteger(prefixLen) || prefixLen < 0 || prefixLen > 32) return null;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return { net: (ip & mask) >>> 0, mask, prefixLen };
}

export function ipInCidr(ip: string, cidr: string): boolean {
  const parsed = parseCidr(cidr);
  const ipNum = ipToInt(ip);
  if (!parsed || ipNum === -1) return false;
  return ((ipNum & parsed.mask) >>> 0) === parsed.net;
}

export function prefixLengthOf(cidr: string): number {
  return parseCidr(cidr)?.prefixLen ?? -1;
}

// ==================== L3 Routing (LPM, ECMP, Policy) ====================

/**
 * Policy routing + Longest-Prefix Match (LPM) + Admin Distance + Metric + ECMP hash selection.
 */
export function lookupL3Route(params: {
  dstIp: string;
  srcIp?: string;
  routingMark?: string;
  routes: RouteEntry[];
  policyRules?: PolicyRouteRule[];
  flowHash?: number;
}): L3LookupResult {
  const { dstIp, srcIp, routingMark, routes, policyRules = [], flowHash = 0 } = params;

  // 1. Policy routing rules checked first
  for (const rule of policyRules) {
    if (rule.routingMark && rule.routingMark !== routingMark) continue;
    if (rule.srcCidr && (!srcIp || !ipInCidr(srcIp, rule.srcCidr))) continue;
    if (rule.dstCidr && !ipInCidr(dstIp, rule.dstCidr)) continue;
    rule.hits++;
    const synthetic: RouteEntry = {
      prefix: rule.dstCidr ?? '0.0.0.0/0',
      nextHop: rule.targetNextHop,
      outPortId: rule.targetOutPortId,
      protocol: 'static',
      adminDistance: 1,
      metric: 0,
      routingMark: rule.routingMark,
    };
    return {
      matched: true,
      route: synthetic,
      ecmpCandidates: [synthetic],
      policyMatchedId: rule.id,
      reason: `Policy route ${rule.id} via ${rule.targetNextHop} (${rule.targetOutPortId})`,
      source: 'simulated',
    };
  }

  // 2. Filter matching CIDR prefixes
  const matching = routes.filter((r) => ipInCidr(dstIp, r.prefix));
  if (matching.length === 0) {
    return {
      matched: false,
      ecmpCandidates: [],
      reason: `No route to host ${dstIp}`,
      source: 'simulated',
    };
  }

  // 3. Longest prefix length wins
  const bestLen = Math.max(...matching.map((r) => prefixLengthOf(r.prefix)));
  const longest = matching.filter((r) => prefixLengthOf(r.prefix) === bestLen);

  // 4. Lowest administrative distance wins
  const bestAd = Math.min(...longest.map((r) => r.adminDistance));
  const byAd = longest.filter((r) => r.adminDistance === bestAd);

  // 5. Lowest metric wins (ties form ECMP group)
  const bestMetric = Math.min(...byAd.map((r) => r.metric));
  const ecmp = byAd.filter((r) => r.metric === bestMetric);

  const selected = ecmp[Math.abs(flowHash) % ecmp.length];
  return {
    matched: true,
    route: selected,
    ecmpCandidates: ecmp,
    reason:
      ecmp.length > 1
        ? `ECMP (${ecmp.length} paths) LPM ${selected.prefix} via ${selected.nextHop} [${selected.protocol}]`
        : `LPM ${selected.prefix} via ${selected.nextHop} [${selected.protocol}, AD=${selected.adminDistance}]`,
    source: 'simulated',
  };
}

// ==================== Simplified ICMP Traceroute ====================

export interface TracerouteHop {
  ttl: number;
  routerId: string;
  ip: string;
  rttMs: number;
  icmpType: 'time-exceeded' | 'echo-reply';
}

export function simulateTraceroute(
  hops: Array<{ deviceId: string; ip: string; rttMs?: number }>,
  maxTtl = 30,
): TracerouteHop[] {
  const result: TracerouteHop[] = [];
  for (let i = 0; i < hops.length && i < maxTtl; i++) {
    const isFinal = i === hops.length - 1;
    result.push({
      ttl: i + 1,
      routerId: hops[i].deviceId,
      ip: hops[i].ip,
      rttMs: Number((hops[i].rttMs ?? (i + 1) * 1.4).toFixed(2)),
      icmpType: isFinal ? 'echo-reply' : 'time-exceeded',
    });
  }
  return result;
}

// ==================== Simplified OSPF FSM ====================

export function stepOspfNeighbor(
  neighbor: OspfNeighbor,
  event: 'hello-rx' | 'bidirectional-hello' | 'lsa-sync' | 'dead-timer',
  simTimeMs: number,
  learnedPrefixes?: string[],
): { neighbor: OspfNeighbor; installedRoutes: RouteEntry[] } {
  const next: OspfNeighbor = { ...neighbor, advertisedPrefixes: [...neighbor.advertisedPrefixes] };
  const installedRoutes: RouteEntry[] = [];

  if (event === 'dead-timer') {
    next.state = 'Down';
    return { neighbor: next, installedRoutes };
  }

  next.lastHelloMs = simTimeMs;
  if (event === 'hello-rx' && next.state === 'Down') {
    next.state = 'Init';
  } else if (event === 'bidirectional-hello' && (next.state === 'Init' || next.state === 'Down')) {
    next.state = '2-Way';
  } else if (event === 'lsa-sync' && next.state === '2-Way') {
    next.state = 'Full';
    if (learnedPrefixes) next.advertisedPrefixes = [...learnedPrefixes];
    for (const prefix of next.advertisedPrefixes) {
      installedRoutes.push({
        prefix,
        nextHop: next.ip,
        outPortId: 'ospf-auto',
        protocol: 'ospf',
        adminDistance: 110,
        metric: 20,
      });
    }
  }
  return { neighbor: next, installedRoutes };
}

// ==================== Simplified BGP FSM & Best Path ====================

export function stepBgpPeer(
  peer: BgpPeer,
  event: 'start' | 'tcp-open' | 'tcp-fail' | 'open-sent' | 'keepalive-rx' | 'reset',
): BgpPeer {
  const next: BgpPeer = {
    ...peer,
    prefixesReceived: [...peer.prefixesReceived],
    prefixesAdvertised: [...peer.prefixesAdvertised],
  };

  if (event === 'reset') {
    next.state = 'Idle';
    return next;
  }

  switch (peer.state) {
    case 'Idle':
      if (event === 'start') next.state = 'Connect';
      break;
    case 'Connect':
      if (event === 'tcp-open') next.state = 'OpenSent';
      else if (event === 'tcp-fail') next.state = 'Active';
      break;
    case 'Active':
      if (event === 'tcp-open') next.state = 'OpenSent';
      break;
    case 'OpenSent':
      if (event === 'keepalive-rx') {
        next.state = 'Established';
        next.keepaliveCount++;
      }
      break;
    case 'Established':
      if (event === 'keepalive-rx') next.keepaliveCount++;
      break;
  }
  return next;
}

/** BGP simplified best-path selection: highest Local-Pref, then shortest AS-Path */
export function selectBgpBestPath(
  candidates: Array<{ prefix: string; asPath: number[]; localPref: number; nextHop: string }>,
): { prefix: string; asPath: number[]; localPref: number; nextHop: string } | null {
  if (candidates.length === 0) return null;
  return [...candidates].sort((a, b) => {
    if (b.localPref !== a.localPref) return b.localPref - a.localPref;
    return a.asPath.length - b.asPath.length;
  })[0];
}

// ==================== DHCP Server & Relay ====================

export class SimDhcpServer {
  private poolStart: number;
  private poolEnd: number;
  private leases = new Map<string, DhcpLease>(); // keyed by MAC
  readonly leaseDurationMs: number;

  constructor(poolStartIp: string, poolEndIp: string, leaseDurationMs = 3_600_000) {
    this.poolStart = ipToInt(poolStartIp);
    this.poolEnd = ipToInt(poolEndIp);
    this.leaseDurationMs = leaseDurationMs;
  }

  allocate(mac: string, simTimeMs: number, hostname?: string, relayAgentIp?: string): DhcpLease | null {
    const m = mac.toLowerCase();
    const existing = this.leases.get(m);
    if (existing && existing.expiresAtMs > simTimeMs) {
      return existing;
    }

    const used = new Set([...this.leases.values()].filter((l) => l.expiresAtMs > simTimeMs).map((l) => l.ip));
    for (let ip = this.poolStart; ip <= this.poolEnd; ip++) {
      const candidate = intToIp(ip);
      if (!used.has(candidate)) {
        const lease: DhcpLease = {
          ip: candidate,
          mac: m,
          hostname,
          leasedAtMs: simTimeMs,
          expiresAtMs: simTimeMs + this.leaseDurationMs,
          relayAgentIp,
        };
        this.leases.set(m, lease);
        return lease;
      }
    }
    return null;
  }

  listLeases(simTimeMs?: number): DhcpLease[] {
    const all = [...this.leases.values()];
    if (simTimeMs === undefined) return all;
    return all.filter((l) => l.expiresAtMs > simTimeMs);
  }
}

export function relayDhcpRequest(
  server: SimDhcpServer,
  clientMac: string,
  relayAgentIp: string,
  simTimeMs: number,
  hostname?: string,
): DhcpLease | null {
  return server.allocate(clientMac, simTimeMs, hostname, relayAgentIp);
}

// ==================== NAT & CGNAT Port-Block Engine ====================

export class NatEngine {
  private rules: NatRule[] = [];
  private conntrack = new Map<string, ConntrackEntry>();
  private cgnatBlocks = new Map<string, CgnatPortBlock>();
  private nextPortBlockStart = 10000;
  private cgnatBlockSize: number;
  private seq = 1;

  constructor(cgnatBlockSize = 512) {
    this.cgnatBlockSize = cgnatBlockSize;
  }

  addRule(rule: NatRule): void {
    this.rules.push(rule);
  }

  getRules(): NatRule[] {
    return [...this.rules];
  }

  getConntrack(): ConntrackEntry[] {
    return [...this.conntrack.values()];
  }

  getCgnatBlocks(): CgnatPortBlock[] {
    return [...this.cgnatBlocks.values()];
  }

  private getOrAllocateBlock(subscriberIp: string, publicIp: string): CgnatPortBlock {
    const existing = this.cgnatBlocks.get(subscriberIp);
    if (existing) return existing;
    const start = this.nextPortBlockStart;
    const end = start + this.cgnatBlockSize - 1;
    this.nextPortBlockStart = end + 1;
    const block: CgnatPortBlock = {
      subscriberIp,
      publicIp,
      portStart: start,
      portEnd: end,
      blockSize: this.cgnatBlockSize,
    };
    this.cgnatBlocks.set(subscriberIp, block);
    return block;
  }

  translate(params: {
    proto: 'tcp' | 'udp' | 'icmp';
    srcIp: string;
    srcPort: number;
    dstIp: string;
    dstPort: number;
    simTimeMs: number;
  }): ConntrackEntry {
    const { proto, srcIp, srcPort, dstIp, dstPort, simTimeMs } = params;
    const key = `${proto}:${srcIp}:${srcPort}->${dstIp}:${dstPort}`;
    const existing = this.conntrack.get(key);
    if (existing) {
      existing.state = 'established';
      existing.lastSeenMs = simTimeMs;
      return existing;
    }

    const entry: ConntrackEntry = {
      id: `ct-${this.seq++}`,
      proto,
      origSrc: srcIp,
      origSrcPort: srcPort,
      origDst: dstIp,
      origDstPort: dstPort,
      state: 'new',
      createdAtMs: simTimeMs,
      lastSeenMs: simTimeMs,
    };

    for (const rule of this.rules) {
      if (rule.srcCidr && !ipInCidr(srcIp, rule.srcCidr)) continue;
      if (rule.dstIp && rule.dstIp !== dstIp) continue;
      if (rule.dstPort !== undefined && rule.dstPort !== dstPort) continue;

      rule.hits++;
      entry.natKind = rule.action;
      if (rule.action === 'masquerade' || rule.action === 'src-nat') {
        entry.translatedSrc = rule.toAddress;
        entry.translatedSrcPort = srcPort;
      } else if (rule.action === 'cgnat') {
        const block = this.getOrAllocateBlock(srcIp, rule.toAddress);
        const offset = srcPort % block.blockSize;
        entry.translatedSrc = block.publicIp;
        entry.translatedSrcPort = block.portStart + offset;
      } else if (rule.action === 'dst-nat') {
        entry.translatedDst = rule.toAddress;
        entry.translatedDstPort = rule.toPort ?? dstPort;
      }
      break;
    }

    this.conntrack.set(key, entry);
    return entry;
  }
}

// ==================== Tunnel / Sub-Interface Encapsulation Notes ====================

export function describeTunnelOverhead(cfg: TunnelInterfaceConfig): {
  overheadBytes: number;
  effectiveMtu: number;
  note: string;
} {
  if (cfg.kind === 'eoip') {
    return { overheadBytes: 42, effectiveMtu: cfg.mtu - 42, note: `EoIP L2-over-IP tunnel-id=${cfg.tunnelId ?? 0}` };
  }
  if (cfg.kind === 'gre') {
    return { overheadBytes: 24, effectiveMtu: cfg.mtu - 24, note: `GRE IP tunnel ${cfg.localIp ?? '?'} -> ${cfg.remoteIp ?? '?'}` };
  }
  return { overheadBytes: 4, effectiveMtu: cfg.mtu - 4, note: `802.1Q VLAN ${cfg.vlanId ?? 1} on ${cfg.parentPortId ?? 'eth'}` };
}

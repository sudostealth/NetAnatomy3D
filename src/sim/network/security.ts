import { ipInCidr } from './l3';
import type {
  ConntrackState,
  FirewallChain,
  FirewallEvalResult,
  FirewallRule,
  IdsIpsResult,
  LoadBalancerBackend,
  LoadBalancerResult,
  SecurityInspectMode,
} from './types';

/**
 * Simplified MikroTik/Cisco-style firewall evaluator:
 * - Evaluates `raw` table before `filter` table
 * - Evaluates rules top-down by `order` within the requested chain (`input`/`forward`/`output`)
 * - Supports CIDR matching, address-lists, connection-tracking states, protocol/port, and hit counters
 * - Default policy: accept if no rule matches
 */
export class FirewallEngine {
  private rules: FirewallRule[] = [];
  private addressLists = new Map<string, Set<string>>();

  addRule(rule: FirewallRule): void {
    this.rules.push(rule);
    this.rules.sort((a, b) => a.order - b.order);
  }

  getRules(): FirewallRule[] {
    return [...this.rules];
  }

  addToAddressList(listName: string, ipOrCidr: string): void {
    const s = this.addressLists.get(listName) ?? new Set<string>();
    s.add(ipOrCidr);
    this.addressLists.set(listName, s);
  }

  getAddressList(listName: string): string[] {
    return [...(this.addressLists.get(listName) ?? [])];
  }

  private matchesList(listName: string, ip: string): boolean {
    const s = this.addressLists.get(listName);
    if (!s) return false;
    for (const entry of s) {
      if (entry.includes('/')) {
        if (ipInCidr(ip, entry)) return true;
      } else if (entry === ip) {
        return true;
      }
    }
    return false;
  }

  evaluate(params: {
    chain: FirewallChain;
    srcIp: string;
    dstIp: string;
    inPortId?: string;
    outPortId?: string;
    proto?: 'icmp' | 'tcp' | 'udp' | 'any';
    dstPort?: number;
    connectionState?: ConntrackState;
    sizeBytes?: number;
  }): FirewallEvalResult {
    const { chain, srcIp, dstIp, inPortId, outPortId, proto = 'any', dstPort, connectionState = 'new', sizeBytes = 64 } = params;

    // 1. Evaluate RAW table first (pre-conntrack fast drop)
    // 2. Then FILTER table
    for (const table of ['raw', 'filter'] as const) {
      for (const rule of this.rules) {
        if ((rule.table ?? 'filter') !== table) continue;
        if (rule.chain !== chain) continue;
        if (rule.srcCidr && !ipInCidr(srcIp, rule.srcCidr)) continue;
        if (rule.dstCidr && !ipInCidr(dstIp, rule.dstCidr)) continue;
        if (rule.srcAddressList && !this.matchesList(rule.srcAddressList, srcIp)) continue;
        if (rule.dstAddressList && !this.matchesList(rule.dstAddressList, dstIp)) continue;
        if (rule.inPortId && rule.inPortId !== inPortId) continue;
        if (rule.outPortId && rule.outPortId !== outPortId) continue;
        if (rule.proto && rule.proto !== 'any' && rule.proto !== proto) continue;
        if (rule.dstPort !== undefined && rule.dstPort !== dstPort) continue;
        if (table === 'filter' && rule.connectionStates && rule.connectionStates.length > 0) {
          if (!rule.connectionStates.includes(connectionState)) continue;
        }

        rule.packets++;
        rule.bytes += sizeBytes;
        return {
          action: rule.action,
          table,
          matchedRuleId: rule.id,
          reason: `${table}/${chain} rule ${rule.id} (${rule.action})${rule.comment ? `: ${rule.comment}` : ''}`,
          source: 'simulated',
        };
      }
    }

    return {
      action: 'accept',
      table: 'filter',
      matchedRuleId: null,
      reason: `Default accept on ${chain} (no rule matched)`,
      source: 'simulated',
    };
  }
}

/**
 * Simplified IDS/IPS & VPN gateway inspection module.
 */
export function evaluateIdsIps(params: {
  mode: SecurityInspectMode;
  payloadKind: string;
  suspiciousSignature?: string;
}): IdsIpsResult {
  const { mode, payloadKind, suspiciousSignature } = params;
  if (!suspiciousSignature) {
    return {
      action: 'allow',
      note: `Clean ${payloadKind} traffic passed`,
      source: 'simulated',
    };
  }
  if (mode === 'block') {
    return {
      action: 'block',
      signature: suspiciousSignature,
      severity: 'high',
      note: `IPS blocked ${suspiciousSignature}`,
      source: 'simulated',
    };
  }
  if (mode === 'inspect') {
    return {
      action: 'alert',
      signature: suspiciousSignature,
      severity: 'medium',
      note: `IDS alert raised for ${suspiciousSignature} (traffic allowed)`,
      source: 'simulated',
    };
  }
  return {
    action: 'allow',
    signature: suspiciousSignature,
    severity: 'low',
    note: `Allow mode bypassed ${suspiciousSignature}`,
    source: 'simulated',
  };
}

/**
 * Simplified Load Balancer: round-robin and least-connections across healthy backends.
 */
export function selectLoadBalancerBackend(
  backends: LoadBalancerBackend[],
  algorithm: 'round-robin' | 'least-connections',
  cursor: number,
): LoadBalancerResult {
  const healthy = backends.filter((b) => b.healthy);
  if (healthy.length === 0) {
    return {
      backend: null,
      algorithm,
      nextCursor: cursor,
      reason: 'No healthy backends available',
      source: 'simulated',
    };
  }

  if (algorithm === 'round-robin') {
    const idx = cursor % healthy.length;
    const picked = healthy[idx];
    picked.activeConnections++;
    picked.totalAssigned++;
    return {
      backend: picked,
      algorithm,
      nextCursor: (idx + 1) % healthy.length,
      reason: `Round-robin selected ${picked.id} (${picked.ip})`,
      source: 'simulated',
    };
  }

  // least-connections
  const picked = [...healthy].sort((a, b) => a.activeConnections - b.activeConnections)[0];
  picked.activeConnections++;
  picked.totalAssigned++;
  return {
    backend: picked,
    algorithm,
    nextCursor: cursor,
    reason: `Least-connections selected ${picked.id} (${picked.activeConnections - 1} prior conns)`,
    source: 'simulated',
  };
}

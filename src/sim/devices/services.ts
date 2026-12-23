import type { SourceBadge } from '../types';

// ==================== AAA / RADIUS / TACACS+ ====================

export interface AaaUser {
  username: string;
  password: string;
  role: 'subscriber-pppoe' | 'admin' | 'operator';
  rateLimit?: string;
}

export interface AaaAuthResult {
  accepted: boolean;
  protocol: 'RADIUS' | 'TACACS+';
  role?: AaaUser['role'];
  privilegeLevel?: number;
  rateLimit?: string;
  reason: string;
  source: SourceBadge;
}

export class AaaServer {
  private users = new Map<string, AaaUser>();
  accountingLog: Array<{ username: string; protocol: string; accepted: boolean; reason: string; simTimeMs: number }> = [];

  addUser(user: AaaUser): void {
    this.users.set(user.username, user);
  }

  authenticate(
    username: string,
    password: string,
    protocol: 'RADIUS' | 'TACACS+',
    simTimeMs: number,
  ): AaaAuthResult {
    const u = this.users.get(username);
    if (!u || u.password !== password) {
      const reason = !u ? 'Unknown user' : 'Invalid password';
      this.accountingLog.push({ username, protocol, accepted: false, reason, simTimeMs });
      return { accepted: false, protocol, reason, source: 'simulated' };
    }
    const privilegeLevel = u.role === 'admin' ? 15 : u.role === 'operator' ? 7 : 0;
    const reason = `${protocol} Accept (${u.role}, priv=${privilegeLevel})`;
    this.accountingLog.push({ username, protocol, accepted: true, reason, simTimeMs });
    return {
      accepted: true,
      protocol,
      role: u.role,
      privilegeLevel,
      rateLimit: u.rateLimit,
      reason,
      source: 'simulated',
    };
  }
}

// ==================== CDN / MEC Edge Cache ====================

export interface CdnFetchResult {
  url: string;
  cacheStatus: 'HIT' | 'MISS';
  latencyMs: number;
  servedFrom: 'local-edge' | 'origin-iig';
  hitRatioPct: number;
  source: SourceBadge;
}

export class CdnEdgeNode {
  private cache = new Set<string>();
  hits = 0;
  misses = 0;

  request(url: string): CdnFetchResult {
    const isHit = this.cache.has(url);
    if (isHit) {
      this.hits++;
    } else {
      this.misses++;
      this.cache.add(url);
    }
    const total = this.hits + this.misses;
    return {
      url,
      cacheStatus: isHit ? 'HIT' : 'MISS',
      latencyMs: isHit ? 2.1 : 38.5,
      servedFrom: isHit ? 'local-edge' : 'origin-iig',
      hitRatioPct: Number(((this.hits / Math.max(1, total)) * 100).toFixed(1)),
      source: 'simulated',
    };
  }
}

// ==================== SDN Controller ====================

export interface SdnFlowRule {
  id: string;
  switchId: string;
  matchVlan: number;
  outPort: string;
  action: 'forward' | 'drop' | 'mirror';
  synced: boolean;
}

export class SdnController {
  flows: SdnFlowRule[] = [];

  pushFlow(rule: Omit<SdnFlowRule, 'synced'>): SdnFlowRule {
    const installed: SdnFlowRule = { ...rule, synced: true };
    this.flows.push(installed);
    return installed;
  }

  getSwitchFlows(switchId: string): SdnFlowRule[] {
    return this.flows.filter((f) => f.switchId === switchId);
  }
}

// ==================== 5G Core VNFs (Logical Layer Overlay) ====================

export type FiveGVnfRole = 'AMF' | 'SMF' | 'UPF';

export interface FiveGLogicalInterface {
  id: 'N2' | 'N3' | 'N4' | 'N6';
  from: string;
  to: string;
  plane: 'control' | 'user';
  description: string;
}

export const FIVE_G_LOGICAL_INTERFACES: FiveGLogicalInterface[] = [
  { id: 'N2', from: 'gNB', to: 'AMF', plane: 'control', description: 'NGAP control-plane signaling (logical interface)' },
  { id: 'N3', from: 'gNB', to: 'UPF', plane: 'user', description: 'GTP-U user-plane tunnel (logical interface)' },
  { id: 'N4', from: 'SMF', to: 'UPF', plane: 'control', description: 'PFCP session rules & QoS enforcement (logical interface)' },
  { id: 'N6', from: 'UPF', to: 'DN/Internet', plane: 'user', description: 'Subscriber IP breakout to IIG/Internet (logical interface)' },
];

export function evaluateUpfUserPlane(params: {
  subscriberIp: string;
  dstIp: string;
  sessionEstablished: boolean;
  upfOnline: boolean;
}): { forwarded: boolean; path: string[]; note: string; source: SourceBadge } {
  if (!params.upfOnline) {
    return { forwarded: false, path: ['gNB'], note: 'UPF offline — N3 tunnel down', source: 'simulated' };
  }
  if (!params.sessionEstablished) {
    return { forwarded: false, path: ['gNB', 'AMF', 'SMF'], note: 'No active PFCP N4 session from SMF', source: 'simulated' };
  }
  return {
    forwarded: true,
    path: ['gNB', 'N3', 'UPF', 'N6', 'DN/Internet'],
    note: `Forwarded ${params.subscriberIp} -> ${params.dstIp} over UPF user plane`,
    source: 'simulated',
  };
}

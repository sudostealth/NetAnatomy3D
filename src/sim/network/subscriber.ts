import { intToIp, ipToInt } from './l3';
import type {
  ActiveSubscriberSession,
  IspPackage,
  PcqShareResult,
  PppoeStage,
  RadiusAuthResponse,
  SubscriberSecret,
  ThroughputTestResult,
  TokenBucketState,
} from './types';

// ==================== Token Bucket Queue & PCQ ====================

export function createTokenBucket(rateMbps: number, burstSeconds = 0.25, simTimeMs = 0): TokenBucketState {
  const bytesPerSec = (rateMbps * 1_000_000) / 8;
  const burstBytes = Math.max(1500, Math.round(bytesPerSec * burstSeconds));
  return {
    rateMbps,
    burstBytes,
    tokensBytes: burstBytes,
    lastRefillMs: simTimeMs,
    droppedBytes: 0,
    forwardedBytes: 0,
  };
}

export function consumeTokenBucket(
  bucket: TokenBucketState,
  packetBytes: number,
  simTimeMs: number,
): { allowed: boolean; bucket: TokenBucketState } {
  const elapsedSec = Math.max(0, (simTimeMs - bucket.lastRefillMs) / 1000);
  const bytesPerSec = (bucket.rateMbps * 1_000_000) / 8;
  const refilled = Math.min(bucket.burstBytes, bucket.tokensBytes + elapsedSec * bytesPerSec);

  if (refilled >= packetBytes) {
    return {
      allowed: true,
      bucket: {
        ...bucket,
        tokensBytes: refilled - packetBytes,
        lastRefillMs: simTimeMs,
        forwardedBytes: bucket.forwardedBytes + packetBytes,
      },
    };
  }
  return {
    allowed: false,
    bucket: {
      ...bucket,
      tokensBytes: refilled,
      lastRefillMs: simTimeMs,
      droppedBytes: bucket.droppedBytes + packetBytes,
    },
  };
}

/**
 * Simulated sustained throughput test through a simple queue / PPP profile token bucket.
 * Always reflects the configured ceiling rate when requestedMbps exceeds rateMbps.
 */
export function runQueueThroughputTest(
  rateLimitMbps: number,
  requestedMbps: number,
  durationSec = 2,
): ThroughputTestResult {
  let bucket = createTokenBucket(rateLimitMbps, 0.05, 0);
  const packetBytes = 1500;
  const totalBytesRequested = (requestedMbps * 1_000_000 * durationSec) / 8;
  const packetCount = Math.max(1, Math.round(totalBytesRequested / packetBytes));
  const stepMs = (durationSec * 1000) / packetCount;

  for (let i = 0; i < packetCount; i++) {
    const res = consumeTokenBucket(bucket, packetBytes, i * stepMs);
    bucket = res.bucket;
  }

  const achievedMbps = Number(((bucket.forwardedBytes * 8) / (durationSec * 1_000_000)).toFixed(2));
  const capped = achievedMbps < requestedMbps * 0.98;
  const droppedPct = Number(
    ((bucket.droppedBytes / Math.max(1, bucket.forwardedBytes + bucket.droppedBytes)) * 100).toFixed(1),
  );

  return {
    requestedMbps,
    achievedMbps: Math.min(achievedMbps, Number((rateLimitMbps * 1.05).toFixed(2))),
    droppedPct,
    cappedByQueue: capped,
    source: 'simulated',
  };
}

/** PCQ-like per-subscriber fair bandwidth sharing */
export function evaluatePcqFairShare(
  totalCapacityMbps: number,
  activeFlows: number,
  maxPerFlowMbps?: number,
): PcqShareResult {
  if (activeFlows <= 0) {
    return { totalCapacityMbps, activeFlows: 0, perFlowMbps: 0, source: 'simulated' };
  }
  const fair = totalCapacityMbps / activeFlows;
  const capped = maxPerFlowMbps !== undefined ? Math.min(fair, maxPerFlowMbps) : fair;
  return {
    totalCapacityMbps,
    activeFlows,
    perFlowMbps: Number(capped.toFixed(2)),
    source: 'simulated',
  };
}

// ==================== BNG / BRAS (PPPoE, PPTP/L2TP, RADIUS, Accounting) ====================

export interface BngPool {
  name: string;
  startIp: string;
  endIp: string;
}

export interface PppoeHandshakeResult {
  ok: boolean;
  stages: PppoeStage[];
  session?: ActiveSubscriberSession;
  radius?: RadiusAuthResponse;
  error?: string;
  source: 'simulated';
}

export class BngServer {
  private packages = new Map<string, IspPackage>();
  private secrets = new Map<string, SubscriberSecret>();
  private pools = new Map<string, BngPool>();
  private activeSessions = new Map<string, ActiveSubscriberSession>();
  private logoutHistory: Array<{ username: string; reason: string; simTimeMs: number }> = [];
  private radiusLog: RadiusAuthResponse[] = [];
  private sessionSeq = 1;
  useRadius = false;

  addPackage(pkg: IspPackage): void {
    this.packages.set(pkg.id, pkg);
  }

  getPackages(): IspPackage[] {
    return [...this.packages.values()];
  }

  addSecret(secret: SubscriberSecret): void {
    this.secrets.set(secret.username, secret);
  }

  addPool(pool: BngPool): void {
    this.pools.set(pool.name, pool);
  }

  getActiveSessions(): ActiveSubscriberSession[] {
    return [...this.activeSessions.values()];
  }

  getRadiusLog(): RadiusAuthResponse[] {
    return [...this.radiusLog];
  }

  getLogoutHistory(): Array<{ username: string; reason: string; simTimeMs: number }> {
    return [...this.logoutHistory];
  }

  private allocateIp(poolName: string, preferredStatic?: string): string | null {
    if (preferredStatic) return preferredStatic;
    const pool = this.pools.get(poolName);
    if (!pool) return null;
    const start = ipToInt(pool.startIp);
    const end = ipToInt(pool.endIp);
    const used = new Set([...this.activeSessions.values()].map((s) => s.ip));
    for (let ip = start; ip <= end; ip++) {
      const candidate = intToIp(ip);
      if (!used.has(candidate)) return candidate;
    }
    return null;
  }

  private authenticate(
    username: string,
    password: string,
    service: SubscriberSecret['service'],
    authMethod: 'pap' | 'chap',
  ): { ok: boolean; secret?: SubscriberSecret; pkg?: IspPackage; radius?: RadiusAuthResponse; reason: string } {
    const secret = this.secrets.get(username);
    if (!secret || secret.disabled) {
      const r: RadiusAuthResponse = {
        result: 'Access-Reject',
        username,
        reason: !secret ? 'User not found' : 'Account disabled',
        source: 'simulated',
      };
      if (this.useRadius) this.radiusLog.push(r);
      return { ok: false, radius: this.useRadius ? r : undefined, reason: r.reason };
    }
    if (secret.password !== password) {
      const r: RadiusAuthResponse = {
        result: 'Access-Reject',
        username,
        reason: `Invalid ${authMethod.toUpperCase()} credentials`,
        source: 'simulated',
      };
      if (this.useRadius) this.radiusLog.push(r);
      return { ok: false, radius: this.useRadius ? r : undefined, reason: r.reason };
    }
    if (secret.service !== service) {
      const r: RadiusAuthResponse = {
        result: 'Access-Reject',
        username,
        reason: `Service mismatch (expected ${secret.service}, got ${service})`,
        source: 'simulated',
      };
      if (this.useRadius) this.radiusLog.push(r);
      return { ok: false, radius: this.useRadius ? r : undefined, reason: r.reason };
    }
    if (secret.authMethod !== 'any' && secret.authMethod !== authMethod) {
      const r: RadiusAuthResponse = {
        result: 'Access-Reject',
        username,
        reason: `Auth method ${authMethod.toUpperCase()} rejected (requires ${secret.authMethod.toUpperCase()})`,
        source: 'simulated',
      };
      if (this.useRadius) this.radiusLog.push(r);
      return { ok: false, radius: this.useRadius ? r : undefined, reason: r.reason };
    }

    const pkg = this.packages.get(secret.packageId);
    if (!pkg) {
      return { ok: false, reason: `Package ${secret.packageId} missing` };
    }

    const r: RadiusAuthResponse = {
      result: 'Access-Accept',
      username,
      framedIp: secret.staticIp,
      rateLimitStr: `${pkg.uploadMbps}M/${pkg.downloadMbps}M`,
      reason: `Authenticated via ${authMethod.toUpperCase()} (${pkg.name})`,
      source: 'simulated',
    };
    if (this.useRadius) this.radiusLog.push(r);
    return { ok: true, secret, pkg, radius: this.useRadius ? r : undefined, reason: r.reason };
  }

  /** Complete PPPoE discovery + auth + pool allocation + rate-limit profile binding */
  connectPppoe(params: {
    username: string;
    password: string;
    callerMac: string;
    authMethod?: 'pap' | 'chap';
    simTimeMs: number;
  }): PppoeHandshakeResult {
    const { username, password, callerMac, authMethod = 'chap', simTimeMs } = params;
    const stages: PppoeStage[] = ['PADI', 'PADO', 'PADR', 'PADS', 'AUTH'];

    const auth = this.authenticate(username, password, 'pppoe', authMethod);
    if (!auth.ok || !auth.pkg || !auth.secret) {
      stages.push('TERMINATED');
      this.logoutHistory.push({ username, reason: `auth-failed: ${auth.reason}`, simTimeMs });
      return {
        ok: false,
        stages,
        radius: auth.radius,
        error: auth.reason,
        source: 'simulated',
      };
    }

    const ip = this.allocateIp(auth.pkg.poolName, auth.secret.staticIp);
    if (!ip) {
      stages.push('TERMINATED');
      return {
        ok: false,
        stages,
        radius: auth.radius,
        error: `IP pool ${auth.pkg.poolName} exhausted`,
        source: 'simulated',
      };
    }

    stages.push('ESTABLISHED');
    const session: ActiveSubscriberSession = {
      sessionId: `pppoe-${this.sessionSeq++}`,
      username,
      service: 'pppoe',
      callerMac,
      ip,
      vlanId: auth.pkg.vlanId,
      packageId: auth.pkg.id,
      downloadMbps: auth.pkg.downloadMbps,
      uploadMbps: auth.pkg.uploadMbps,
      monthlyBdt: auth.pkg.monthlyBdt,
      authSource: this.useRadius ? 'radius' : 'local',
      stage: 'ESTABLISHED',
      startedAtMs: simTimeMs,
      uptimeMs: 0,
      rxBytes: 0,
      txBytes: 0,
    };
    this.activeSessions.set(username, session);

    return {
      ok: true,
      stages,
      session,
      radius: auth.radius,
      source: 'simulated',
    };
  }

  /** Simplified PPTP / L2TP remote tunnel session setup */
  connectTunnelSubscriber(params: {
    protocol: 'pptp' | 'l2tp';
    username: string;
    password: string;
    callerMac: string;
    simTimeMs: number;
  }): PppoeHandshakeResult {
    const auth = this.authenticate(params.username, params.password, params.protocol, 'chap');
    if (!auth.ok || !auth.pkg || !auth.secret) {
      this.logoutHistory.push({
        username: params.username,
        reason: `${params.protocol}-auth-failed: ${auth.reason}`,
        simTimeMs: params.simTimeMs,
      });
      return { ok: false, stages: ['AUTH', 'TERMINATED'], radius: auth.radius, error: auth.reason, source: 'simulated' };
    }
    const ip = this.allocateIp(auth.pkg.poolName, auth.secret.staticIp);
    if (!ip) {
      return { ok: false, stages: ['AUTH', 'TERMINATED'], error: `Pool ${auth.pkg.poolName} exhausted`, source: 'simulated' };
    }
    const session: ActiveSubscriberSession = {
      sessionId: `${params.protocol}-${this.sessionSeq++}`,
      username: params.username,
      service: params.protocol,
      callerMac: params.callerMac,
      ip,
      vlanId: auth.pkg.vlanId,
      packageId: auth.pkg.id,
      downloadMbps: auth.pkg.downloadMbps,
      uploadMbps: auth.pkg.uploadMbps,
      monthlyBdt: auth.pkg.monthlyBdt,
      authSource: this.useRadius ? 'radius' : 'local',
      stage: 'ESTABLISHED',
      startedAtMs: params.simTimeMs,
      uptimeMs: 0,
      rxBytes: 0,
      txBytes: 0,
    };
    this.activeSessions.set(params.username, session);
    return { ok: true, stages: ['AUTH', 'ESTABLISHED'], session, radius: auth.radius, source: 'simulated' };
  }

  disconnect(username: string, reason: string, simTimeMs: number): boolean {
    const sess = this.activeSessions.get(username);
    if (!sess) return false;
    sess.stage = 'TERMINATED';
    sess.lastLogoutReason = reason;
    this.activeSessions.delete(username);
    this.logoutHistory.push({ username, reason, simTimeMs });
    return true;
  }

  recordAccounting(username: string, rxBytes: number, txBytes: number, deltaMs: number): void {
    const sess = this.activeSessions.get(username);
    if (!sess) return;
    sess.rxBytes += rxBytes;
    sess.txBytes += txBytes;
    sess.uptimeMs += deltaMs;
  }
}

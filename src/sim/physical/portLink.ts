import type {
  CableCategory,
  EthernetPortConfig,
  FlapTrackerState,
  NegotiatedLinkResult,
  PoeGrantResult,
  PoePortRequest,
  PortLedBinding,
} from './types';
import type { LedColor } from '../types';

const CABLE_MAX_SPEED_GBPS: Record<CableCategory, { maxShort: number; max100m: number }> = {
  cat5e: { maxShort: 1, max100m: 1 }, // Cat5e cannot reliably pass 10G
  cat6: { maxShort: 10, max100m: 1 }, // Cat6 supports 10G up to 55 m
  cat6a: { maxShort: 10, max100m: 10 },
};

const POE_STANDARD_MAX_W: Record<'af' | 'at' | 'bt' | 'passive24', number> = {
  af: 15.4,
  at: 30,
  bt: 90,
  passive24: 24,
};

/**
 * Evaluate copper Ethernet auto-negotiation, forced speed/duplex mismatches,
 * Cat5e/Cat6/Cat6a category limits, and IEEE 100 m distance limit.
 */
export function negotiateEthernetLink(
  a: EthernetPortConfig,
  b: EthernetPortConfig,
  cableCategory: CableCategory,
  lengthM: number,
): NegotiatedLinkResult {
  if (!a.adminUp || !b.adminUp || a.errDisabled || b.errDisabled) {
    return {
      up: false,
      speedGbps: 0,
      duplex: 'half',
      speedMismatch: false,
      duplexMismatch: false,
      crcIncrementPerTick: 0,
      collisionIncrementPerTick: 0,
      reason: a.errDisabled || b.errDisabled ? 'Port in err-disable state.' : 'Port admin down.',
      source: 'simulated',
    };
  }

  if (lengthM > 100) {
    return {
      up: false,
      speedGbps: 0,
      duplex: 'half',
      speedMismatch: false,
      duplexMismatch: false,
      crcIncrementPerTick: 0,
      collisionIncrementPerTick: 0,
      reason: `Cable length ${lengthM} m exceeds 100 m copper Ethernet limit.`,
      source: 'datasheet',
    };
  }

  const cableLimits = CABLE_MAX_SPEED_GBPS[cableCategory];
  const cableMaxGbps = lengthM > 55 ? cableLimits.max100m : cableLimits.maxShort;

  // Forced speed check
  const speedA = a.autoNeg || a.speedGbps === 'auto' ? null : a.speedGbps;
  const speedB = b.autoNeg || b.speedGbps === 'auto' ? null : b.speedGbps;

  if (speedA !== null && speedB !== null && speedA !== speedB) {
    return {
      up: false,
      speedGbps: 0,
      duplex: 'half',
      speedMismatch: true,
      duplexMismatch: false,
      crcIncrementPerTick: 0,
      collisionIncrementPerTick: 0,
      reason: `Forced speed mismatch (${speedA}G vs ${speedB}G).`,
      source: 'datasheet',
    };
  }

  // Cable category limit check for forced 10G
  const requestedMax = Math.max(speedA ?? 0, speedB ?? 0);
  if (requestedMax > cableMaxGbps) {
    return {
      up: false,
      speedGbps: 0,
      duplex: 'half',
      speedMismatch: false,
      duplexMismatch: false,
      crcIncrementPerTick: 0,
      collisionIncrementPerTick: 0,
      reason: `${cableCategory.toUpperCase()} at ${lengthM} m cannot carry ${requestedMax}G (max ${cableMaxGbps}G).`,
      source: 'datasheet',
    };
  }

  // Negotiated speed
  let finalSpeed: number;
  if (speedA !== null) {
    finalSpeed = speedA;
  } else if (speedB !== null) {
    finalSpeed = speedB;
  } else {
    const common = a.supportedSpeedsGbps.filter((s) => b.supportedSpeedsGbps.includes(s) && s <= cableMaxGbps);
    if (common.length === 0) {
      return {
        up: false,
        speedGbps: 0,
        duplex: 'half',
        speedMismatch: true,
        duplexMismatch: false,
        crcIncrementPerTick: 0,
        collisionIncrementPerTick: 0,
        reason: 'No common auto-negotiation speed supported.',
        source: 'datasheet',
      };
    }
    finalSpeed = Math.max(...common);
  }

  // Duplex negotiation: one side forced full + other auto-neg -> falls back to half -> DUPLEX MISMATCH!
  const dupA = a.autoNeg || a.duplex === 'auto' ? 'auto' : a.duplex;
  const dupB = b.autoNeg || b.duplex === 'auto' ? 'auto' : b.duplex;

  let duplexMismatch = false;
  let finalDuplex: 'full' | 'half' = 'full';

  if (dupA !== 'auto' && dupB !== 'auto' && dupA !== dupB) {
    duplexMismatch = true;
    finalDuplex = 'half';
  } else if ((dupA === 'full' && dupB === 'auto') || (dupB === 'full' && dupA === 'auto')) {
    // Classic IEEE 802.3 parallel detection mismatch: forced full meets auto half
    duplexMismatch = true;
    finalDuplex = 'half';
  } else if (dupA === 'half' || dupB === 'half') {
    finalDuplex = 'half';
  }

  return {
    up: true,
    speedGbps: finalSpeed,
    duplex: finalDuplex,
    speedMismatch: false,
    duplexMismatch,
    crcIncrementPerTick: duplexMismatch ? 4 : 0,
    collisionIncrementPerTick: duplexMismatch ? 12 : 0,
    reason: duplexMismatch
      ? `Link UP at ${finalSpeed}G with DUPLEX MISMATCH (collisions & CRC rising).`
      : `Link UP at ${finalSpeed}G ${finalDuplex}-duplex (${cableCategory.toUpperCase()}).`,
    source: 'simulated',
  };
}

/**
 * Priority-ordered IEEE 802.3af/at/bt PoE budget allocator.
 * Rejects passive 24 V vs active 48 V mismatches and denies lower-priority ports when budget runs out.
 */
export function negotiatePoeBudget(
  totalBudgetW: number,
  requests: PoePortRequest[],
): { grants: PoeGrantResult[]; usedW: number; remainingW: number } {
  let remaining = Math.max(0, totalBudgetW);
  const sorted = [...requests].sort((x, y) => x.priority - y.priority);
  const grants: PoeGrantResult[] = [];

  for (const req of sorted) {
    if (req.standard === 'passive24' && req.pseSupportsPassive24 === false) {
      grants.push({
        portId: req.portId,
        granted: false,
        grantedW: 0,
        reason: '24V passive PoE incompatible with active 48V IEEE PSE.',
        ledColor: 'red',
        source: 'datasheet',
      });
      continue;
    }

    const classMax = POE_STANDARD_MAX_W[req.standard];
    const pseMax = req.pseStandard ? POE_STANDARD_MAX_W[req.pseStandard] : 90;

    if (req.requestedW > pseMax || req.requestedW > classMax) {
      grants.push({
        portId: req.portId,
        granted: false,
        grantedW: 0,
        reason: `PD requests ${req.requestedW}W exceeding PSE/class cap (${Math.min(pseMax, classMax)}W).`,
        ledColor: 'red',
        source: 'datasheet',
      });
      continue;
    }

    if (req.requestedW > remaining) {
      grants.push({
        portId: req.portId,
        granted: false,
        grantedW: 0,
        reason: `PoE budget exhausted (${remaining.toFixed(1)}W left, need ${req.requestedW}W).`,
        ledColor: 'amber',
        source: 'simulated',
      });
      continue;
    }

    remaining = Number((remaining - req.requestedW).toFixed(1));
    grants.push({
      portId: req.portId,
      granted: true,
      grantedW: req.requestedW,
      reason: `Granted ${req.requestedW}W (802.3${req.standard}, priority ${req.priority}).`,
      ledColor: 'green',
      source: 'simulated',
    });
  }

  return {
    grants,
    usedW: Number((totalBudgetW - remaining).toFixed(1)),
    remainingW: remaining,
  };
}

/** Record a port link flap and trip err-disable + hold-down timer if threshold exceeded */
export function recordPortFlap(
  state: FlapTrackerState,
  nowMs: number,
  maxFlapsInWindow = 4,
  windowMs = 10000,
  holdDownMs = 30000,
): FlapTrackerState {
  const resetWindow = nowMs - state.windowStartMs > windowMs;
  const flapCount = resetWindow ? 1 : state.flapCount + 1;
  const windowStartMs = resetWindow ? nowMs : state.windowStartMs;

  if (flapCount >= maxFlapsInWindow) {
    return {
      flapCount,
      windowStartMs,
      holdDownUntilMs: nowMs + holdDownMs,
      errDisabled: true,
      errDisableReason: `Link flap threshold exceeded (${flapCount} flaps in ${windowMs / 1000}s).`,
    };
  }
  return { ...state, flapCount, windowStartMs };
}

/** Attempt automatic recovery once hold-down timer expires (or forced manual clear) */
export function tryRecoverErrDisable(
  state: FlapTrackerState,
  nowMs: number,
  forceManual = false,
): FlapTrackerState {
  if (!state.errDisabled) return state;
  if (forceManual || nowMs >= state.holdDownUntilMs) {
    return {
      flapCount: 0,
      windowStartMs: nowMs,
      holdDownUntilMs: 0,
      errDisabled: false,
      errDisableReason: undefined,
    };
  }
  return state;
}

/** Map port link/activity/speed/PoE state into realistic RJ45/SFP LED colors */
export function getPortLedBinding(params: {
  up: boolean;
  speedGbps: number;
  hasTraffic: boolean;
  errDisabled?: boolean;
  flapping?: boolean;
  poeGranted?: boolean;
  poeFault?: boolean;
}): PortLedBinding {
  if (params.errDisabled) {
    return { link: 'red', act: 'off', speedColor: 'off', poe: params.poeFault ? 'red' : 'off' };
  }
  if (params.flapping) {
    return { link: 'amber', act: 'fast', speedColor: 'amber', poe: 'off' };
  }
  if (!params.up) {
    return { link: 'off', act: 'off', speedColor: 'off', poe: params.poeFault ? 'red' : 'off' };
  }
  let speedColor: LedColor = 'amber';
  if (params.speedGbps >= 10) speedColor = 'cyan';
  else if (params.speedGbps >= 1) speedColor = 'green';
  else if (params.speedGbps >= 0.1) speedColor = 'amber';

  return {
    link: 'green',
    act: params.hasTraffic ? 'pulse' : 'off',
    speedColor,
    poe: params.poeFault ? 'red' : params.poeGranted ? 'green' : 'off',
  };
}

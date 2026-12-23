import { powerBudget } from '../../engine/powerBudget';
import type { SourceBadge } from '../types';

export interface OpmReading {
  powerDbm: number;
  powerMw: number;
  relativeDb: number;
  wavelengthNm: number;
  status: 'ok' | 'low' | 'overload' | 'los';
  source: SourceBadge;
}

export interface OtdrEvent {
  distanceKm: number;
  kind: 'launch' | 'splice' | 'connector' | 'splitter' | 'dirty-connector' | 'macro-bend' | 'end-break';
  lossDb: number;
  reflectanceDb: number;
  label: string;
}

export interface OtdrTraceResult {
  wavelengthNm: 1310 | 1550 | 1625;
  pulseWidthNs: number;
  totalLengthKm: number;
  totalLossDb: number;
  events: OtdrEvent[];
  points: Array<{ km: number; dbmRelative: number }>;
  source: SourceBadge;
}

export interface OlsOutput {
  active: boolean;
  wavelengthNm: 1310 | 1490 | 1550;
  outputPowerDbm: number;
  modulation: 'CW' | '270Hz' | '1kHz' | '2kHz';
  source: SourceBadge;
}

export interface VflResult {
  active: boolean;
  wavelengthNm: 650;
  visibleFaultDetected: boolean;
  faultDistanceM?: number;
  note: string;
  source: SourceBadge;
}

export interface FiberIdentifierResult {
  liveSignal: boolean;
  direction: 'left-to-right' | 'right-to-left' | 'none';
  detectedTone: 'CW' | '270Hz' | '1kHz' | '2kHz' | 'none';
  estimatedCoreDbm: number;
  source: SourceBadge;
}

export type WiremapFault = 'pass' | 'open-pair' | 'short' | 'split-pair' | 'reversed' | 'crossover';

export interface CableTesterResult {
  pins: number[]; // pin 1..8 mapping
  fault: WiremapFault;
  lengthMeters: number;
  maxSpeedLabel: '1000BASE-T' | '100BASE-TX' | 'FAIL';
  note: string;
  source: SourceBadge;
}

export interface CapturedPacket {
  no: number;
  timeMs: number;
  src: string;
  dst: string;
  proto: string;
  bytes: number;
  info: string;
}

/** 1. Optical Power Meter — strictly delegates loss/Rx calculation to powerBudget() */
export function measureOpm(params: {
  sourceTxDbm: number;
  fiberLengthKm: number;
  splitterLossDb: number;
  connectorCount: number;
  spliceCount: number;
  extraPenaltyDb: number;
  wavelengthNm: 1310 | 1490 | 1550 | 1270 | 1577 | 850;
  referenceDbm?: number;
  rxSensitivityDbm?: number;
  overloadDbm?: number;
}): OpmReading {
  const b = powerBudget({
    txPowerDbm: params.sourceTxDbm,
    rxSensitivityDbm: params.rxSensitivityDbm ?? -27,
    overloadDbm: params.overloadDbm ?? -8,
    fiberLengthKm: params.fiberLengthKm,
    wavelengthNm: params.wavelengthNm,
    splitterLossDb: params.splitterLossDb,
    connectorCount: params.connectorCount,
    spliceCount: params.spliceCount,
    extraPenaltyDb: params.extraPenaltyDb,
  });

  const mw = Number(Math.pow(10, b.estimatedRxDbm / 10).toFixed(6));
  const rel = params.referenceDbm !== undefined ? Number((b.estimatedRxDbm - params.referenceDbm).toFixed(2)) : 0;
  const status: OpmReading['status'] =
    b.estimatedRxDbm < (params.rxSensitivityDbm ?? -27)
      ? 'los'
      : b.estimatedRxDbm > (params.overloadDbm ?? -8)
        ? 'overload'
        : b.status === 'WARN'
          ? 'low'
          : 'ok';

  return {
    powerDbm: b.estimatedRxDbm,
    powerMw: mw,
    relativeDb: rel,
    wavelengthNm: params.wavelengthNm,
    status,
    source: 'simulated',
  };
}

/** 2. OTDR trace generator directly from real link events */
export function generateOtdrTrace(params: {
  wavelengthNm: 1310 | 1550 | 1625;
  pulseWidthNs?: number;
  totalLengthKm: number;
  events: OtdrEvent[];
}): OtdrTraceResult {
  const attenPerKm = params.wavelengthNm === 1310 ? 0.35 : params.wavelengthNm === 1550 ? 0.22 : 0.25;
  const sorted = [...params.events].sort((a, b) => a.distanceKm - b.distanceKm);
  const points: Array<{ km: number; dbmRelative: number }> = [];
  const steps = 40;
  const stepKm = Math.max(0.05, params.totalLengthKm / steps);
  let cumulativeEventLoss = 0;
  let evIdx = 0;

  for (let i = 0; i <= steps; i++) {
    const km = Number((i * stepKm).toFixed(2));
    while (evIdx < sorted.length && sorted[evIdx].distanceKm <= km) {
      cumulativeEventLoss += sorted[evIdx].lossDb;
      evIdx++;
    }
    const level = -(km * attenPerKm + cumulativeEventLoss);
    points.push({ km, dbmRelative: Number(level.toFixed(2)) });
  }

  const totalLossDb = Number(
    (params.totalLengthKm * attenPerKm + sorted.reduce((s, e) => s + e.lossDb, 0)).toFixed(2),
  );

  return {
    wavelengthNm: params.wavelengthNm,
    pulseWidthNs: params.pulseWidthNs ?? 100,
    totalLengthKm: params.totalLengthKm,
    totalLossDb,
    events: sorted,
    points,
    source: 'simulated',
  };
}

/** 3. Optical Light Source */
export function readOlsOutput(
  active: boolean,
  wavelengthNm: 1310 | 1490 | 1550 = 1310,
  modulation: OlsOutput['modulation'] = 'CW',
): OlsOutput {
  return {
    active,
    wavelengthNm,
    outputPowerDbm: active ? -7.0 : -60,
    modulation,
    source: 'simulated',
  };
}

/** 4. Visual Fault Locator (650 nm red laser, ~5 km practical range) */
export function runVflCheck(
  active: boolean,
  hasBreakOrBend: boolean,
  faultDistanceM?: number,
): VflResult {
  if (!active) {
    return { active: false, wavelengthNm: 650, visibleFaultDetected: false, note: 'VFL switched off', source: 'simulated' };
  }
  const inRange = hasBreakOrBend && (faultDistanceM === undefined || faultDistanceM <= 5000);
  return {
    active: true,
    wavelengthNm: 650,
    visibleFaultDetected: inRange,
    faultDistanceM: inRange ? faultDistanceM : undefined,
    note: inRange
      ? `Visible 650 nm red glow detected at ${faultDistanceM ?? 'near-end'} m`
      : hasBreakOrBend
        ? 'Fault beyond ~5 km VFL visual range — switch to OTDR'
        : 'Continuous red laser exiting far end (no break/bend detected)',
    source: 'simulated',
  };
}

/** 5. Live Fiber Identifier */
export function readFiberIdentifier(params: {
  rxPowerDbm: number;
  direction: FiberIdentifierResult['direction'];
  tone?: FiberIdentifierResult['detectedTone'];
}): FiberIdentifierResult {
  const live = params.rxPowerDbm > -35;
  return {
    liveSignal: live,
    direction: live ? params.direction : 'none',
    detectedTone: live ? (params.tone ?? 'CW') : 'none',
    estimatedCoreDbm: params.rxPowerDbm,
    source: 'simulated',
  };
}

/** 6. Copper Cable Tester (wiremap + TDR length) */
export function runCableTester(fault: WiremapFault, lengthMeters: number): CableTesterResult {
  const map: Record<WiremapFault, { pins: number[]; speed: CableTesterResult['maxSpeedLabel']; note: string }> = {
    pass: { pins: [1, 2, 3, 4, 5, 6, 7, 8], speed: '1000BASE-T', note: 'All 4 twisted pairs continuous (T568B)' },
    'open-pair': { pins: [1, 2, 3, 0, 0, 6, 7, 8], speed: '100BASE-TX', note: 'Pair 3 (pins 4-5) open — drops Gigabit to 100M' },
    short: { pins: [1, 2, 3, 4, 5, 6, 7, 7], speed: 'FAIL', note: 'Short circuit on pair 4 (pins 7-8)' },
    'split-pair': { pins: [1, 2, 3, 4, 5, 6, 7, 8], speed: '100BASE-TX', note: 'Split pair crosstalk detected (TDR mismatch)' },
    reversed: { pins: [8, 7, 6, 5, 4, 3, 2, 1], speed: 'FAIL', note: 'Reversed flat satin cable detected' },
    crossover: { pins: [3, 6, 1, 4, 5, 2, 7, 8], speed: '1000BASE-T', note: 'T568A-to-T568B crossover cable' },
  };
  const info = map[fault];
  return {
    pins: info.pins,
    fault,
    lengthMeters,
    maxSpeedLabel: info.speed,
    note: info.note,
    source: 'simulated',
  };
}

/** 7. Protocol Analyzer packet filter from tapped/monitor port */
export function filterCapturedPackets(packets: CapturedPacket[], protoFilter?: string): CapturedPacket[] {
  if (!protoFilter || protoFilter.toLowerCase() === 'all') return packets;
  const f = protoFilter.toLowerCase();
  return packets.filter((p) => p.proto.toLowerCase().includes(f));
}

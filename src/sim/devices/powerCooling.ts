import { stepThermalModel } from '../physical/powerBootThermal';
import type { SourceBadge } from '../types';

export interface PduOutlet {
  outletId: string;
  label: string;
  on: boolean;
  connectedDeviceId?: string;
  loadWatts: number;
}

export interface PduEvalResult {
  totalLoadWatts: number;
  capacityWatts: number;
  breakerTripped: boolean;
  poweredDevices: Record<string, boolean>;
  warning?: string;
  source: SourceBadge;
}

export interface UpsState {
  mainsPresent: boolean;
  capacityWatts: number;
  batteryWh: number;
  batteryChargePct: number; // 0..100
  efficiency: number; // e.g. 0.88
  loadWatts: number;
  runtimeMinutesEstimate: number;
  status: 'online' | 'on-battery' | 'low-battery' | 'overload' | 'shutdown';
  source: SourceBadge;
}

export interface RackThermalResult {
  rackTempC: number;
  fansFailed: number;
  alarm: 'none' | 'warn' | 'critical' | 'shutdown';
  note: string;
  source: SourceBadge;
}

/** Cascade PDU outlet toggles & trip breaker when load exceeds capacity */
export function evaluatePduPower(
  outlets: PduOutlet[],
  capacityWatts: number,
  upsSupplyingPower = true,
): PduEvalResult {
  const totalLoad = outlets
    .filter((o) => o.on)
    .reduce((sum, o) => sum + o.loadWatts, 0);
  const tripped = !upsSupplyingPower || totalLoad > capacityWatts;

  const poweredDevices: Record<string, boolean> = {};
  for (const o of outlets) {
    if (!o.connectedDeviceId) continue;
    poweredDevices[o.connectedDeviceId] = upsSupplyingPower && !tripped && o.on;
  }

  return {
    totalLoadWatts: Number(totalLoad.toFixed(1)),
    capacityWatts,
    breakerTripped: totalLoad > capacityWatts,
    poweredDevices,
    warning:
      totalLoad > capacityWatts
        ? `PDU overload tripped (${totalLoad} W > ${capacityWatts} W)`
        : !upsSupplyingPower
          ? 'No upstream UPS power — all outlets de-energized'
          : undefined,
    source: 'simulated',
  };
}

/** Advance UPS battery countdown on mains failure (labeled estimate/simulated) */
export function stepUpsState(prev: UpsState, deltaSeconds: number): UpsState {
  if (prev.loadWatts > prev.capacityWatts) {
    return { ...prev, status: 'overload', runtimeMinutesEstimate: 0 };
  }

  const effLoadW = Math.max(1, prev.loadWatts / Math.max(0.5, prev.efficiency));
  let pct = prev.batteryChargePct;

  if (prev.mainsPresent) {
    // Recharge ~15% per simulated hour
    pct = Math.min(100, pct + (deltaSeconds / 3600) * 15);
  } else {
    const whConsumed = (effLoadW * deltaSeconds) / 3600;
    const pctDrop = (whConsumed / Math.max(1, prev.batteryWh)) * 100;
    pct = Math.max(0, pct - pctDrop);
  }

  const remainingWh = (pct / 100) * prev.batteryWh;
  const runtimeMin = Number(((remainingWh / effLoadW) * 60).toFixed(1));

  let status: UpsState['status'] = prev.mainsPresent ? 'online' : 'on-battery';
  if (pct <= 0 && !prev.mainsPresent) status = 'shutdown';
  else if (!prev.mainsPresent && pct <= 20) status = 'low-battery';

  return {
    ...prev,
    batteryChargePct: Number(pct.toFixed(1)),
    runtimeMinutesEstimate: runtimeMin,
    status,
    source: 'simulated',
  };
}

/** Evaluate rack thermal behavior reusing SIM-1 stepThermalModel */
export function evaluateRackCooling(params: {
  currentTempC: number;
  ambientTempC: number;
  loadPct: number;
  totalFans: number;
  failedFans: number;
  deltaSec: number;
}): RackThermalResult {
  const warnThresholdC = 55;
  const shutdownThresholdC = 72;
  const res = stepThermalModel(
    {
      ambientC: params.ambientTempC,
      tempC: params.currentTempC,
      loadPct: params.loadPct,
      fanFailed: params.failedFans > 0,
      shutdownThresholdC,
      warnThresholdC,
      thermalShutdown: false,
      source: 'simulated',
    },
    params.deltaSec * 1000,
  );

  const isOverWarn = res.tempC >= warnThresholdC;
  const alarm: RackThermalResult['alarm'] = res.thermalShutdown
    ? 'shutdown'
    : isOverWarn
      ? params.failedFans > 0
        ? 'critical'
        : 'warn'
      : 'none';

  return {
    rackTempC: res.tempC,
    fansFailed: params.failedFans,
    alarm,
    note: res.thermalShutdown
      ? `Thermal shutdown (${res.tempC}°C >= ${shutdownThresholdC}°C)`
      : params.failedFans > 0
        ? `Fan tray fault (${params.failedFans}/${params.totalFans} failed) — temp rising to ${res.tempC}°C`
        : `Cooling nominal (${res.tempC}°C)`,
    source: 'simulated',
  };
}

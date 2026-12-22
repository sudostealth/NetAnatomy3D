import type { SimDevice, SimLedState, SimLink } from '../types';
import { getBootStageAt } from './powerBootThermal';
import { getPortLedBinding } from './portLink';
import type { CableGlowState, PsuStatus, ThermalState } from './types';

/**
 * Derive 3D cable glow state directly from simulation link & optical state.
 * Shared by RackStage3D, Connect 3D stage, and Link Budget visualizations.
 */
export function deriveCableGlowState(params: {
  linkState: SimLink['state'];
  medium: SimLink['medium'];
  errorRate?: number;
  opticalAlarm?: 'none' | 'low-margin' | 'los' | 'overload' | 'mismatch';
  hasRecentTraffic?: boolean;
}): CableGlowState {
  if (params.linkState === 'down' || params.opticalAlarm === 'los' || params.opticalAlarm === 'mismatch') {
    return {
      mode: 'fault',
      colorHex: '#ef4444',
      emissiveIntensity: 0.75,
      pulseHz: 2.0,
      source: 'simulated',
    };
  }
  if (params.opticalAlarm === 'overload') {
    return {
      mode: 'fault',
      colorHex: '#f43f5e',
      emissiveIntensity: 0.85,
      pulseHz: 3.0,
      source: 'simulated',
    };
  }
  if (
    params.linkState === 'flapping' ||
    params.opticalAlarm === 'low-margin' ||
    (params.errorRate ?? 0) > 0.005
  ) {
    return {
      mode: 'warn',
      colorHex: '#f59e0b',
      emissiveIntensity: 0.5,
      pulseHz: 1.5,
      source: 'simulated',
    };
  }
  if (params.hasRecentTraffic) {
    return {
      mode: 'activity',
      colorHex: params.medium === 'smf' || params.medium === 'mmf' ? '#22d3ee' : '#34d399',
      emissiveIntensity: 0.45,
      pulseHz: 1.2,
      source: 'simulated',
    };
  }
  return {
    mode: 'healthy',
    colorHex: params.medium === 'smf' ? '#facc15' : params.medium === 'mmf' ? '#38bdf8' : '#22c55e',
    emissiveIntensity: 0.12,
    pulseHz: 0,
    source: 'simulated',
  };
}

/**
 * Derive comprehensive physical LED map combining power/PSU redundancy,
 * boot sequence stage, fan/thermal shutdown, and per-port link/act/speed/PoE LEDs.
 */
export function derivePhysicalLedMap(
  device: SimDevice,
  opts?: {
    psu?: PsuStatus;
    thermal?: ThermalState;
    hasTrafficPortIds?: Set<string>;
    errDisabledPortIds?: Set<string>;
    poeGrantedPortIds?: Set<string>;
  },
): Record<string, SimLedState> {
  const leds: Record<string, SimLedState> = {};

  if (device.powerState === 'off' || opts?.psu?.operational === false) {
    leds.pwr = { color: opts?.psu?.ledColor === 'red' ? 'red' : 'off', reason: opts?.psu?.reason ?? 'Powered off' };
    leds.sys = { color: 'off' };
    return leds;
  }

  if (opts?.thermal?.thermalShutdown) {
    leds.pwr = { color: 'red', blink: 'fast', reason: 'Thermal shutdown' };
    leds.fan = { color: 'red', blink: 'fast', reason: 'Over-temperature fault' };
    return leds;
  }

  // Boot sequence stage LEDs
  const bootStage = getBootStageAt(device.category, device.runtime.uptimeMs);
  leds.pwr = {
    color: opts?.psu?.alarmActive ? 'amber' : bootStage.pwrLed,
    blink: opts?.psu?.alarmActive ? 'slow' : bootStage.blink,
    reason: opts?.psu?.alarmActive ? opts.psu.reason : bootStage.label,
  };
  leds.sys = { color: bootStage.sysLed, blink: bootStage.blink, reason: bootStage.label };

  if (opts?.thermal) {
    leds.fan = opts.thermal.fanFailed
      ? { color: 'red', blink: 'fast', reason: 'Fan tray failed' }
      : opts.thermal.tempC >= opts.thermal.warnThresholdC
        ? { color: 'amber', blink: 'slow', reason: `Temp ${opts.thermal.tempC}°C` }
        : { color: 'green', blink: 'solid', reason: 'Cooling normal' };
  }

  if (opts?.psu?.redundant) {
    leds.psu = { color: opts.psu.ledColor, blink: opts.psu.alarmActive ? 'slow' : 'solid', reason: opts.psu.reason };
  }

  for (const p of Object.values(device.ports)) {
    const binding = getPortLedBinding({
      up: p.linkState === 'up',
      speedGbps: p.speedGbps,
      hasTraffic: opts?.hasTrafficPortIds?.has(p.id) ?? p.rxFrames + p.txFrames > 0,
      errDisabled: opts?.errDisabledPortIds?.has(p.id),
      flapping: p.linkState === 'flapping',
      poeGranted: opts?.poeGrantedPortIds?.has(p.id),
    });
    leds[`port:${p.id}`] = {
      color: p.opticalAlarm === 'los' || p.opticalAlarm === 'overload' ? 'red' : binding.link,
      blink: binding.act === 'fast' ? 'fast' : binding.act === 'pulse' ? 'slow' : 'solid',
      reason: `Speed ${p.speedGbps}G`,
    };
    leds[`port:${p.id}:speed`] = { color: binding.speedColor, blink: 'solid' };
  }

  return leds;
}

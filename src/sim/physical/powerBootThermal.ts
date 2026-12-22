import type { DeviceCategory } from '../../data/schemas';
import type {
  BootProfile,
  BootStage,
  PsuState,
  PsuStatus,
  ResetButtonResult,
  ThermalState,
} from './types';

/** Typical boot sequence profiles per device class (explicitly labeled source='typical') */
const BOOT_DURATION_BY_CATEGORY: Partial<Record<DeviceCategory, number>> = {
  router: 28000,
  bras: 90000,
  firewall: 45000,
  switch: 35000,
  olt: 65000,
  onu: 18000,
  modem: 22000,
  'access-point': 25000,
  'server-appliance': 55000,
  'sdn-controller': 50000,
  'load-balancer': 48000,
  wlc: 40000,
  'media-converter': 1500,
  'hub-repeater-bridge': 2000,
  'iot-gateway': 30000,
  odf: 0,
  'patch-panel': 0,
  splitter: 0,
  attenuator: 0,
  wdm: 0,
  'splice-closure': 0,
  'fdb-box': 0,
  'coax-splitter': 0,
  'cable-management': 0,
};

export function getBootProfile(category: DeviceCategory): BootProfile {
  const duration = BOOT_DURATION_BY_CATEGORY[category] ?? 20000;
  if (duration === 0) {
    return {
      category,
      bootDurationMs: 0,
      stages: [{ label: 'passive-ready', atMs: 0, pwrLed: 'off', sysLed: 'off', blink: 'solid' }],
      source: 'typical',
    };
  }
  const stages: BootStage[] = [
    { label: 'power-rail-init', atMs: 0, pwrLed: 'amber', sysLed: 'off', blink: 'fast' },
    {
      label: 'bootloader-post',
      atMs: Math.round(duration * 0.2),
      pwrLed: 'green',
      sysLed: 'amber',
      blink: 'fast',
    },
    {
      label: 'os-kernel-loading',
      atMs: Math.round(duration * 0.55),
      pwrLed: 'green',
      sysLed: 'green',
      blink: 'slow',
    },
    { label: 'ready', atMs: duration, pwrLed: 'green', sysLed: 'green', blink: 'solid' },
  ];
  return { category, bootDurationMs: duration, stages, source: 'typical' };
}

export function getBootStageAt(category: DeviceCategory, elapsedMs: number): BootStage {
  const profile = getBootProfile(category);
  let active = profile.stages[0];
  for (const s of profile.stages) {
    if (elapsedMs >= s.atMs) active = s;
  }
  return active;
}

/** Console (serial/SSH) is only available once boot reaches the ready state */
export function isConsoleAvailable(
  category: DeviceCategory,
  powerOn: boolean,
  uptimeMs: number,
  thermalShutdown = false,
): boolean {
  if (!powerOn || thermalShutdown) return false;
  const profile = getBootProfile(category);
  if (profile.bootDurationMs === 0) return false;
  return uptimeMs >= profile.bootDurationMs;
}

/** Evaluate single or redundant dual-PSU + DC/UPS/PDU power feed */
export function evaluatePsuRedundancy(state: PsuState): PsuStatus {
  if (state.pduOutletOn === false) {
    return {
      operational: false,
      redundant: state.psuB !== undefined,
      alarmActive: true,
      ledColor: 'off',
      reason: 'PDU outlet switched OFF — no AC feed.',
      source: 'simulated',
    };
  }
  if (state.dcInputOk === false) {
    return {
      operational: false,
      redundant: state.psuB !== undefined,
      alarmActive: true,
      ledColor: 'red',
      reason: 'DC -48V input lost.',
      source: 'simulated',
    };
  }
  const hasDual = state.psuB !== undefined;
  const aOk = state.psuA === 'ok';
  const bOk = state.psuB === 'ok';

  if (!hasDual) {
    if (aOk) {
      return {
        operational: true,
        redundant: false,
        alarmActive: Boolean(state.upsOnBattery),
        ledColor: state.upsOnBattery ? 'amber' : 'green',
        reason: state.upsOnBattery ? 'Running on UPS battery backup.' : 'Single PSU healthy.',
        source: 'simulated',
      };
    }
    return {
      operational: false,
      redundant: false,
      alarmActive: true,
      ledColor: 'red',
      reason: 'Single PSU failed — device powered off.',
      source: 'simulated',
    };
  }

  if (aOk && bOk) {
    return {
      operational: true,
      redundant: true,
      alarmActive: Boolean(state.upsOnBattery),
      ledColor: state.upsOnBattery ? 'amber' : 'green',
      reason: state.upsOnBattery
        ? 'Dual PSUs online on UPS battery backup.'
        : 'Dual redundant PSUs healthy.',
      source: 'simulated',
    };
  }
  if (aOk || bOk) {
    return {
      operational: true,
      redundant: true,
      alarmActive: true,
      ledColor: 'amber',
      reason: `Redundant PSU ${!aOk ? 'A' : 'B'} failed — device remains UP on alarm.`,
      source: 'simulated',
    };
  }
  return {
    operational: false,
    redundant: true,
    alarmActive: true,
    ledColor: 'red',
    reason: 'Both PSU A and PSU B failed — device down.',
    source: 'simulated',
  };
}

/** Advance thermal/fan model; load raises temp, fan failure spikes temp, trips shutdown at threshold */
export function stepThermalModel(state: ThermalState, deltaMs: number): ThermalState {
  const clampedLoad = Math.max(0, Math.min(1, state.loadPct / 100));
  const fanPenaltyC = state.fanFailed ? 32 : 0;
  const targetC = state.ambientC + 8 + clampedLoad * 34 + fanPenaltyC;
  const rate = Math.min(1, (deltaMs / 10000) * (state.fanFailed ? 0.55 : 0.35));
  const nextTemp = Number((state.tempC + (targetC - state.tempC) * rate).toFixed(1));
  const shutdown = state.thermalShutdown || nextTemp >= state.shutdownThresholdC;
  return {
    ...state,
    tempC: nextTemp,
    thermalShutdown: shutdown,
    source: 'simulated',
  };
}

/**
 * Physical reset button behavior:
 * - short press (< 5s): warm reboot keeping config
 * - long press (>= 5s): factory reset / Netinstall recovery note
 */
export function pressResetButton(
  category: DeviceCategory,
  pressDurationSec: number,
  modelRef = '',
): ResetButtonResult {
  const profile = getBootProfile(category);
  const isMikrotik = modelRef.toLowerCase().includes('mikrotik');
  if (pressDurationSec < 5) {
    return {
      action: 'reboot',
      note: 'Short press: warm reboot initiated, configuration preserved.',
      rebootDurationMs: profile.bootDurationMs,
      clearsConfig: false,
      source: 'typical',
    };
  }
  return {
    action: 'factory-reset',
    note: isMikrotik
      ? 'Long press (>= 5s): configuration reset to defaults; hold 15s for Netinstall/Etherboot mode.'
      : 'Long press (>= 5s): factory reset triggered — startup configuration cleared.',
    rebootDurationMs: profile.bootDurationMs,
    clearsConfig: true,
    source: 'typical',
  };
}

import { powerBudget } from '../../engine/powerBudget';
import type {
  AttenuatorSpec,
  CrossConnectEntry,
  DdmAlarm,
  DdmSnapshot,
  MediaConverterResult,
  MediaConverterState,
  OpticHostSlot,
  OpticModuleSpec,
  OpticalPairResult,
  OpticalPathFaults,
  SplitterSpec,
  WdmSpec,
} from './types';

/** Typical loss constants (dB) labeled as typical/simulated */
export const TYPICAL_SPLICE_LOSS_DB = 0.1;
export const BAD_SPLICE_LOSS_DB = 1.8;
export const TYPICAL_CONNECTOR_LOSS_DB = 0.3;
export const BAD_CONNECTOR_LOSS_DB = 1.5;
export const APC_UPC_PENALTY_DB = 3.5;
export const DIRTY_CONNECTOR_PENALTY_DB = 1.5;
export const MACRO_BEND_PENALTY_DB = 2.5;

/** Check SFP/SFP+/SFP28/QSFP+ host slot compatibility (vendor-lock, speed, form factor) */
export function checkSfpHostCompatibility(
  host: OpticHostSlot,
  optic: OpticModuleSpec,
): { compatible: boolean; reason: string; source: 'datasheet' | 'simulated' } {
  if (!host.acceptedFormFactors.includes(optic.formFactor)) {
    return {
      compatible: false,
      reason: `Form factor mismatch: cage accepts [${host.acceptedFormFactors.join(', ')}], got ${optic.formFactor}.`,
      source: 'datasheet',
    };
  }
  const minSpeed = Math.min(...optic.supportedSpeedsGbps);
  if (minSpeed > host.maxSpeedGbps) {
    return {
      compatible: false,
      reason: `Optic speed (${minSpeed}G) exceeds host cage max (${host.maxSpeedGbps}G).`,
      source: 'datasheet',
    };
  }
  if (
    host.vendorLock &&
    host.vendorLock.toLowerCase() !== 'unlocked' &&
    optic.vendor.toLowerCase() !== host.vendorLock.toLowerCase()
  ) {
    return {
      compatible: false,
      reason: `Vendor lock rejected ${optic.vendor} transceiver (requires ${host.vendorLock}).`,
      source: 'simulated',
    };
  }
  return {
    compatible: true,
    reason: `Accepted ${optic.vendor} ${optic.formFactor} (${optic.supportedSpeedsGbps.join('/')}G).`,
    source: 'datasheet',
  };
}

/**
 * Evaluate optical link between two transceivers, reusing powerBudget() as single source of truth.
 * Enforces wavelength/BiDi pairing, SM/MM mismatch, APC/UPC penalty, dirty ferrule, macro-bend,
 * bad splices/connectors, splitter/attenuator/WDM losses.
 */
export function evaluateOpticalLinkPair(
  a: OpticModuleSpec,
  b: OpticModuleSpec,
  path: OpticalPathFaults,
): OpticalPairResult {
  // 1. SM / MM core mismatch
  if (a.medium !== b.medium) {
    return {
      linkUp: false,
      alarm: 'mismatch',
      rxPowerDbm: -40,
      totalLossDb: 99,
      marginDb: -40,
      penaltiesDb: { apcUpcMismatch: 0, dirtyConnector: 0, macroBend: 0, badSplices: 0, badConnectors: 0 },
      reason: `SM/MM mismatch: ${a.medium.toUpperCase()} cannot pair directly with ${b.medium.toUpperCase()}.`,
      source: 'datasheet',
    };
  }

  // 2. Duplex vs BiDi mismatch
  if (a.isBidi !== b.isBidi) {
    return {
      linkUp: false,
      alarm: 'mismatch',
      rxPowerDbm: -40,
      totalLossDb: 99,
      marginDb: -40,
      penaltiesDb: { apcUpcMismatch: 0, dirtyConnector: 0, macroBend: 0, badSplices: 0, badConnectors: 0 },
      reason: 'Cannot pair BiDi single-fiber optic with standard duplex optic.',
      source: 'datasheet',
    };
  }

  // 3. Wavelength pairing check: A Tx must match B Rx and B Tx must match A Rx
  if (a.txWavelengthNm !== b.rxWavelengthNm || b.txWavelengthNm !== a.rxWavelengthNm) {
    return {
      linkUp: false,
      alarm: 'mismatch',
      rxPowerDbm: -40,
      totalLossDb: 99,
      marginDb: -40,
      penaltiesDb: { apcUpcMismatch: 0, dirtyConnector: 0, macroBend: 0, badSplices: 0, badConnectors: 0 },
      reason: a.isBidi
        ? `BiDi wavelength collision: A(${a.txWavelengthNm}/${a.rxWavelengthNm}) vs B(${b.txWavelengthNm}/${b.rxWavelengthNm}).`
        : `Wavelength mismatch: A Tx ${a.txWavelengthNm} nm != B Rx ${b.rxWavelengthNm} nm.`,
      source: 'datasheet',
    };
  }

  // 4. Penalties (APC/UPC, dirty ferrule, macro-bend, bad splices, bad connectors)
  const apcUpcMismatch = a.polish !== b.polish ? APC_UPC_PENALTY_DB : 0;
  const dirtyConnector = path.dirtyConnector ? DIRTY_CONNECTOR_PENALTY_DB : 0;
  const macroBend = path.macroBend ? MACRO_BEND_PENALTY_DB : 0;
  const badSplices = (path.badSplices ?? 0) * (BAD_SPLICE_LOSS_DB - TYPICAL_SPLICE_LOSS_DB);
  const badConnectors =
    (path.badConnectors ?? 0) * (BAD_CONNECTOR_LOSS_DB - TYPICAL_CONNECTOR_LOSS_DB);
  const extraPenaltyDb =
    apcUpcMismatch +
    dirtyConnector +
    macroBend +
    badSplices +
    badConnectors +
    (path.attenuatorLossDb ?? 0) +
    (path.wdmInsertionLossDb ?? 0);

  const wl = ([1310, 1490, 1550, 1270, 1577, 850] as const).includes(
    a.txWavelengthNm as 1310 | 1490 | 1550 | 1270 | 1577 | 850,
  )
    ? (a.txWavelengthNm as 1310 | 1490 | 1550 | 1270 | 1577 | 850)
    : a.medium === 'mmf'
      ? 850
      : 1310;

  const isPon = Boolean((path.splitterLossDb ?? 0) > 0 || a.txWavelengthNm === 1490);
  const budget = powerBudget({
    txPowerDbm: a.txPowerDbm,
    rxSensitivityDbm: b.rxSensitivityDbm,
    overloadDbm: b.overloadDbm,
    fiberLengthKm: path.lengthKm,
    wavelengthNm: wl,
    splitterLossDb: path.splitterLossDb ?? 0,
    connectorCount: path.connectors ?? 2,
    spliceCount: path.splices ?? 2,
    extraPenaltyDb,
    isPonLink: isPon,
  });

  const penaltiesDb = {
    apcUpcMismatch,
    dirtyConnector,
    macroBend,
    badSplices: Number(badSplices.toFixed(2)),
    badConnectors: Number(badConnectors.toFixed(2)),
  };

  const hasFault =
    dirtyConnector > 0 || macroBend > 0 || badSplices > 0 || badConnectors > 0 || apcUpcMismatch > 0;

  if (budget.estimatedRxDbm < b.rxSensitivityDbm) {
    return {
      linkUp: false,
      alarm: 'los',
      rxPowerDbm: budget.estimatedRxDbm,
      totalLossDb: budget.totalLossDb,
      marginDb: budget.marginDb,
      penaltiesDb,
      reason: `LOS: Rx ${budget.estimatedRxDbm} dBm below sensitivity (${b.rxSensitivityDbm} dBm).`,
      source: hasFault ? 'simulated' : 'typical',
    };
  }
  if (budget.estimatedRxDbm > b.overloadDbm) {
    return {
      linkUp: false,
      alarm: 'overload',
      rxPowerDbm: budget.estimatedRxDbm,
      totalLossDb: budget.totalLossDb,
      marginDb: budget.marginDb,
      penaltiesDb,
      reason: `Overload: Rx ${budget.estimatedRxDbm} dBm exceeds max (${b.overloadDbm} dBm).`,
      source: hasFault ? 'simulated' : 'typical',
    };
  }
  if (budget.marginDb < 3.0) {
    return {
      linkUp: true,
      alarm: 'low-margin',
      rxPowerDbm: budget.estimatedRxDbm,
      totalLossDb: budget.totalLossDb,
      marginDb: budget.marginDb,
      penaltiesDb,
      reason: `Low margin: ${budget.marginDb} dB above sensitivity (CRC/BER risk).`,
      source: hasFault ? 'simulated' : 'typical',
    };
  }
  return {
    linkUp: true,
    alarm: 'none',
    rxPowerDbm: budget.estimatedRxDbm,
    totalLossDb: budget.totalLossDb,
    marginDb: budget.marginDb,
    penaltiesDb,
    reason: `Optical link healthy: Rx ${budget.estimatedRxDbm} dBm (${budget.marginDb} dB margin).`,
    source: hasFault ? 'simulated' : 'typical',
  };
}

/** Derive realistic DDM (DOM) telemetry and alarms from link Rx power and chassis temperature */
export function computeDdmSnapshot(
  optic: OpticModuleSpec,
  rxPowerDbm: number,
  chassisTempC = 32,
  vccV = 3.3,
): DdmSnapshot {
  const tempC = Number((chassisTempC + 6).toFixed(1));
  const biasMa = Number((optic.txPowerDbm > 2 ? 24 + (optic.txPowerDbm - 2) * 3.5 : 16).toFixed(1));
  const alarms: DdmAlarm[] = [];

  const maxTemp = optic.tempRatingC ?? 70;
  if (tempC >= maxTemp) {
    alarms.push({ kind: 'high-temp', severity: 'alarm', message: `DDM high temp ${tempC}°C >= ${maxTemp}°C` });
  } else if (tempC >= maxTemp - 10) {
    alarms.push({ kind: 'high-temp', severity: 'warn', message: `DDM temp warning ${tempC}°C` });
  }
  if (vccV < 3.0) {
    alarms.push({ kind: 'low-vcc', severity: 'alarm', message: `DDM low Vcc ${vccV}V` });
  } else if (vccV > 3.6) {
    alarms.push({ kind: 'high-vcc', severity: 'alarm', message: `DDM high Vcc ${vccV}V` });
  }
  if (biasMa > 65) {
    alarms.push({ kind: 'high-bias', severity: 'alarm', message: `DDM high bias current ${biasMa} mA` });
  }
  if (rxPowerDbm < optic.rxSensitivityDbm) {
    alarms.push({
      kind: 'low-rx',
      severity: 'alarm',
      message: `DDM Rx LOW ${rxPowerDbm} dBm < ${optic.rxSensitivityDbm} dBm`,
    });
  } else if (rxPowerDbm < optic.rxSensitivityDbm + 3) {
    alarms.push({
      kind: 'low-rx',
      severity: 'warn',
      message: `DDM Rx warning ${rxPowerDbm} dBm (thin margin)`,
    });
  }
  if (rxPowerDbm > optic.overloadDbm) {
    alarms.push({
      kind: 'high-rx',
      severity: 'alarm',
      message: `DDM Rx HIGH ${rxPowerDbm} dBm > ${optic.overloadDbm} dBm (overload)`,
    });
  }

  return {
    tempC,
    vccV: Number(vccV.toFixed(2)),
    biasMa,
    txPowerDbm: optic.txPowerDbm,
    rxPowerDbm,
    alarms,
    source: 'simulated',
  };
}

/** Calculate per-leg insertion loss (dB) for even PLC splitters (1:2..1:64) or uneven FBT splitters (e.g. 30/70, 10/90) */
export function evaluateSplitterLegs(spec: SplitterSpec): { legLossesDb: number[]; source: 'typical' } {
  const excess = spec.excessLossDb ?? 0.6;
  if (spec.unevenLegsPct && spec.unevenLegsPct.length > 0) {
    const legLossesDb = spec.unevenLegsPct.map((pct) => {
      const frac = Math.max(0.001, pct / 100);
      return Number((-10 * Math.log10(frac) + excess).toFixed(2));
    });
    return { legLossesDb, source: 'typical' };
  }
  const n = spec.ratio ?? 2;
  const perLeg = Number((-10 * Math.log10(1 / n) + excess + (n >= 16 ? 0.8 : 0.3)).toFixed(2));
  return { legLossesDb: Array.from({ length: n }, () => perLeg), source: 'typical' };
}

/** Fixed or variable optical attenuator loss evaluation (clamped to min/max) */
export function evaluateAttenuator(spec: AttenuatorSpec): { lossDb: number; source: 'typical' } {
  if (spec.mode === 'fixed') {
    return { lossDb: Math.max(0, Number(spec.lossDb.toFixed(2))), source: 'typical' };
  }
  const min = spec.minDb ?? 0;
  const max = spec.maxDb ?? 30;
  return { lossDb: Number(Math.max(min, Math.min(max, spec.lossDb)).toFixed(2)), source: 'typical' };
}

/** CWDM/DWDM/PON WDM wavelength routing check */
export function evaluateWdmRoute(
  spec: WdmSpec,
  wavelengthNm: number,
): { passed: boolean; insertionLossDb: number; reason: string; source: 'datasheet' | 'typical' } {
  const hit = spec.channelsNm.some((ch) => Math.abs(ch - wavelengthNm) <= 10);
  if (!hit) {
    return {
      passed: false,
      insertionLossDb: spec.isolationDb ?? 35,
      reason: `Channel ${wavelengthNm} nm blocked by WDM filter (passes ${spec.channelsNm.join(', ')} nm).`,
      source: 'datasheet',
    };
  }
  return {
    passed: true,
    insertionLossDb: spec.insertionLossDb,
    reason: `Channel ${wavelengthNm} nm routed with ${spec.insertionLossDb} dB insertion loss.`,
    source: 'typical',
  };
}

export function evaluateSpliceLoss(bad = false): { lossDb: number; source: 'typical' | 'simulated' } {
  return bad
    ? { lossDb: BAD_SPLICE_LOSS_DB, source: 'simulated' }
    : { lossDb: TYPICAL_SPLICE_LOSS_DB, source: 'typical' };
}

export function evaluateConnectorLoss(bad = false): { lossDb: number; source: 'typical' | 'simulated' } {
  return bad
    ? { lossDb: BAD_CONNECTOR_LOSS_DB, source: 'simulated' }
    : { lossDb: TYPICAL_CONNECTOR_LOSS_DB, source: 'typical' };
}

/** ODF / Patch Panel front<->rear cross-connect table */
export class OdfCrossConnectTable {
  private entries: CrossConnectEntry[] = [];

  connect(frontPortId: string, rearPortId: string, label?: string): CrossConnectEntry {
    this.disconnectPort(frontPortId);
    this.disconnectPort(rearPortId);
    const entry: CrossConnectEntry = {
      id: `xc-${frontPortId}-${rearPortId}`,
      frontPortId,
      rearPortId,
      label,
    };
    this.entries.push(entry);
    return entry;
  }

  disconnectPort(portId: string): boolean {
    const prevLen = this.entries.length;
    this.entries = this.entries.filter(
      (e) => e.frontPortId !== portId && e.rearPortId !== portId,
    );
    return this.entries.length < prevLen;
  }

  getPeer(portId: string): string | null {
    const hit = this.entries.find((e) => e.frontPortId === portId || e.rearPortId === portId);
    if (!hit) return null;
    return hit.frontPortId === portId ? hit.rearPortId : hit.frontPortId;
  }

  list(): CrossConnectEntry[] {
    return [...this.entries];
  }
}

/** Media Converter: LFPT (link-fault-pass-through), copper/fiber speed mismatch, power-off effect */
export function evaluateMediaConverter(state: MediaConverterState): MediaConverterResult {
  if (!state.powered) {
    return {
      effectiveCopperUp: false,
      effectiveFiberUp: false,
      speedMismatch: false,
      alarmLed: 'off',
      reason: 'Media converter powered off — both copper and fiber links down.',
      source: 'simulated',
    };
  }
  const speedMismatch = state.copperSpeedGbps !== state.fiberSpeedGbps;
  if (speedMismatch) {
    return {
      effectiveCopperUp: false,
      effectiveFiberUp: false,
      speedMismatch: true,
      alarmLed: 'red',
      reason: `Speed mismatch: copper ${state.copperSpeedGbps}G vs fiber ${state.fiberSpeedGbps}G.`,
      source: 'datasheet',
    };
  }
  if (state.lfptEnabled) {
    const bothUp = state.copperLinkUp && state.fiberLinkUp;
    return {
      effectiveCopperUp: bothUp,
      effectiveFiberUp: bothUp,
      speedMismatch: false,
      alarmLed: bothUp ? 'green' : 'amber',
      reason: bothUp
        ? 'LFPT armed — both copper and fiber links UP.'
        : 'LFPT propagated fault to opposite side so peer router detects outage.',
      source: 'simulated',
    };
  }
  return {
    effectiveCopperUp: state.copperLinkUp,
    effectiveFiberUp: state.fiberLinkUp,
    speedMismatch: false,
    alarmLed: state.copperLinkUp && state.fiberLinkUp ? 'green' : 'amber',
    reason: 'LFPT disabled — copper and fiber sides indicate link state independently.',
    source: 'simulated',
  };
}

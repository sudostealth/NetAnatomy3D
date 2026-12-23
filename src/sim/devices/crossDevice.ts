import { PON_CLASS_DEFAULTS, type PonClass } from '../../engine/powerBudget';
import { computeDdmSnapshot } from '../physical/opticsAndPassives';
import { generateOtdrTrace, measureOpm, type OpmReading, type OtdrEvent, type OtdrTraceResult } from './instruments';

export interface CrossDeviceFiberState {
  opm: OpmReading;
  otdr: OtdrTraceResult;
  ddmRxDbm: number;
  ddmLowAlarm: boolean;
  onuRxDbm: number;
  onuState: 'O5' | 'O6';
  oltAlarm: string | null;
  ledLosColor: 'red' | 'amber' | 'off';
  ledPonColor: 'green' | 'off';
  trafficForwarding: boolean;
}

/**
 * Single-source-of-truth cross-device consistency evaluator:
 * Any fiber fault (dirty connector, macro-bend, high split, fiber cut) propagates identically to:
 *  OPM, OTDR, SFP DDM, ONU Rx, OLT alarm log, ONU LEDs, and traffic forwarding.
 */
export function evaluateCrossDeviceFiberFault(params: {
  ponClass?: Exclude<PonClass, 'N/A'>;
  feederKm: number;
  dropKm: number;
  splitterLossDb: number;
  dirtyConnectorDb: number;
  dirtyAtKm?: number;
  fiberCut?: boolean;
}): CrossDeviceFiberState {
  const ponClass = params.ponClass ?? 'B+';
  const defs = PON_CLASS_DEFAULTS[ponClass];
  const totalKm = Number((params.feederKm + params.dropKm).toFixed(2));
  const extraPenaltyDb = params.fiberCut ? 60 : params.dirtyConnectorDb;

  const opm = measureOpm({
    sourceTxDbm: defs.txTypicalDbm,
    fiberLengthKm: totalKm,
    splitterLossDb: params.splitterLossDb,
    connectorCount: 4,
    spliceCount: 4,
    extraPenaltyDb,
    wavelengthNm: 1490,
    rxSensitivityDbm: defs.sensitivityDbm,
    overloadDbm: defs.overloadDbm,
  });

  const events: OtdrEvent[] = [
    { distanceKm: 0, kind: 'launch', lossDb: 0.3, reflectanceDb: -45, label: 'OLT Launch Connector' },
    { distanceKm: params.feederKm, kind: 'splitter', lossDb: params.splitterLossDb, reflectanceDb: -50, label: 'PLC Splitter' },
  ];
  if (params.dirtyConnectorDb > 0) {
    events.push({
      distanceKm: params.dirtyAtKm ?? params.feederKm + 0.15,
      kind: 'dirty-connector',
      lossDb: params.dirtyConnectorDb,
      reflectanceDb: -28,
      label: `Dirty SC/APC Connector (+${params.dirtyConnectorDb} dB)`,
    });
  }
  if (params.fiberCut) {
    events.push({
      distanceKm: Number((params.feederKm + params.dropKm * 0.6).toFixed(2)),
      kind: 'end-break',
      lossDb: 60,
      reflectanceDb: -14,
      label: 'Fiber Break (Fresnel Spike)',
    });
  }

  const otdr = generateOtdrTrace({
    wavelengthNm: 1310,
    totalLengthKm: Math.max(0.5, totalKm),
    events,
  });

  const ddm = computeDdmSnapshot(
    {
      id: 'gpon-onu-bosa',
      vendor: 'Generic',
      formFactor: 'SFP',
      supportedSpeedsGbps: [2.5],
      medium: 'smf',
      polish: 'APC',
      txWavelengthNm: 1310,
      rxWavelengthNm: 1490,
      isBidi: true,
      txPowerDbm: 2.5,
      rxSensitivityDbm: defs.sensitivityDbm,
      overloadDbm: defs.overloadDbm,
      source: 'typical',
    },
    opm.powerDbm,
    42,
  );

  const belowSens = opm.powerDbm < defs.sensitivityDbm;
  const lowMargin = !belowSens && opm.powerDbm < defs.sensitivityDbm + 3;

  return {
    opm,
    otdr,
    ddmRxDbm: ddm.rxPowerDbm,
    ddmLowAlarm: ddm.alarms.some((a) => a.kind === 'low-rx' && a.severity === 'alarm') || belowSens,
    onuRxDbm: opm.powerDbm,
    onuState: belowSens ? 'O6' : 'O5',
    oltAlarm: params.fiberCut
      ? `LOS fiber cut (${opm.powerDbm} dBm)`
      : belowSens
        ? `RX_LOW below sensitivity (${opm.powerDbm} dBm < ${defs.sensitivityDbm} dBm)`
        : lowMargin
          ? `RX_WARN thin margin (${opm.powerDbm} dBm)`
          : params.dirtyConnectorDb > 0
            ? `BIP_WARN elevated loss (+${params.dirtyConnectorDb} dB dirty connector)`
            : null,
    ledLosColor: belowSens ? 'red' : lowMargin ? 'amber' : 'off',
    ledPonColor: belowSens ? 'off' : 'green',
    trafficForwarding: !belowSens,
  };
}

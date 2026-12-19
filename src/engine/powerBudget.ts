export type PonClass = 'B+' | 'C+' | 'PX20+' | 'N1' | 'N/A';
export type PowerBudgetStatus = 'PASS' | 'WARN' | 'FAIL';

export interface OpticalBudgetInput {
  txPowerDbm: number;
  rxSensitivityDbm?: number;
  overloadDbm?: number;
  fiberLengthKm: number;
  wavelengthNm?: 1310 | 1490 | 1550 | 1270 | 1577 | 850;
  attenuationPerKmDb?: number;
  splitterLossDb?: number;
  connectorCount?: number;
  connectorLossPerUnitDb?: number;
  spliceCount?: number;
  spliceLossPerUnitDb?: number;
  extraPenaltyDb?: number;
  ponClass?: PonClass;
  isPonLink?: boolean;
}

export interface OpticalBudgetResult {
  txPowerDbm: number;
  fiberLossDb: number;
  splitterLossDb: number;
  connectorLossDb: number;
  spliceLossDb: number;
  extraPenaltyDb: number;
  totalLossDb: number;
  rxDbm: number;
  estimatedRxDbm: number;
  marginDb: number;
  overloadMarginDb: number;
  classMaxBudgetDb: number;
  status: PowerBudgetStatus;
  withinBudget: boolean;
  reason: string;
  fix: string;
}

const DEFAULT_ATTENUATION_DB_PER_KM: Record<number, number> = {
  1310: 0.35,
  1490: 0.25,
  1550: 0.22,
  1270: 0.4,
  1577: 0.25,
  850: 3.0,
};

export const PON_CLASS_BUDGET_DB: Record<PonClass, number> = {
  'B+': 28,
  'C+': 32,
  'PX20+': 28,
  N1: 29,
  'N/A': 28,
};

export const PON_CLASS_DEFAULTS: Record<
  Exclude<PonClass, 'N/A'>,
  { txMinDbm: number; txTypicalDbm: number; sensitivityDbm: number; overloadDbm: number; budgetDb: number }
> = {
  'B+': { txMinDbm: 1.5, txTypicalDbm: 3.0, sensitivityDbm: -27, overloadDbm: -8, budgetDb: 28 },
  'C+': { txMinDbm: 3.0, txTypicalDbm: 5.0, sensitivityDbm: -32, overloadDbm: -12, budgetDb: 32 },
  'PX20+': { txMinDbm: 2.0, txTypicalDbm: 4.5, sensitivityDbm: -30, overloadDbm: -6, budgetDb: 28 },
  N1: { txMinDbm: 2.0, txTypicalDbm: 3.5, sensitivityDbm: -28, overloadDbm: -7, budgetDb: 29 },
};

const round2 = (n: number) => Number(n.toFixed(2));

/**
 * Computes end-to-end optical link power budget:
 * Rx dBm = Tx power - splitter loss - fiber loss - connectors (0.3 dB) - splices (0.1 dB) - extra penalties.
 */
export function powerBudget(input: OpticalBudgetInput): OpticalBudgetResult {
  const ponClass: PonClass = input.ponClass ?? 'B+';
  const defaults = ponClass !== 'N/A' ? PON_CLASS_DEFAULTS[ponClass] : PON_CLASS_DEFAULTS['B+'];

  const rxSensitivityDbm = input.rxSensitivityDbm ?? defaults.sensitivityDbm;
  const overloadDbm = input.overloadDbm ?? defaults.overloadDbm;
  const classMaxBudgetDb = PON_CLASS_BUDGET_DB[ponClass];

  const defaultAtten =
    input.wavelengthNm !== undefined
      ? (DEFAULT_ATTENUATION_DB_PER_KM[input.wavelengthNm] ?? 0.35)
      : 0.35;
  const attenPerKm = input.attenuationPerKmDb ?? defaultAtten;

  const fiberLossDb = round2(Math.max(0, input.fiberLengthKm) * attenPerKm);
  const splitterLossDb = round2(Math.max(0, input.splitterLossDb ?? 0));
  const connectorLossDb = round2(
    Math.max(0, input.connectorCount ?? 2) * (input.connectorLossPerUnitDb ?? 0.3),
  );
  const spliceLossDb = round2(
    Math.max(0, input.spliceCount ?? 2) * (input.spliceLossPerUnitDb ?? 0.1),
  );
  const extraPenaltyDb = round2(Math.max(0, input.extraPenaltyDb ?? 0));

  const totalLossDb = round2(
    fiberLossDb + splitterLossDb + connectorLossDb + spliceLossDb + extraPenaltyDb,
  );
  const rxDbm = round2(input.txPowerDbm - totalLossDb);
  const marginDb = round2(rxDbm - rxSensitivityDbm);
  const overloadMarginDb = round2(overloadDbm - rxDbm);

  const isPon = input.isPonLink ?? (splitterLossDb > 0 || input.ponClass !== undefined);

  if (isPon && input.fiberLengthKm > 20) {
    return {
      txPowerDbm: input.txPowerDbm,
      fiberLossDb,
      splitterLossDb,
      connectorLossDb,
      spliceLossDb,
      extraPenaltyDb,
      totalLossDb,
      rxDbm,
      estimatedRxDbm: rxDbm,
      marginDb,
      overloadMarginDb,
      classMaxBudgetDb,
      status: 'FAIL',
      withinBudget: false,
      reason: `Logical PON reach exceeded (${input.fiberLengthKm} km > 20 km GPON/EPON limit).`,
      fix: 'Keep OLT-to-ONU physical distance within 20 km or deploy an active Ethernet/P2P repeater POP.',
    };
  }

  if (rxDbm > overloadDbm) {
    return {
      txPowerDbm: input.txPowerDbm,
      fiberLossDb,
      splitterLossDb,
      connectorLossDb,
      spliceLossDb,
      extraPenaltyDb,
      totalLossDb,
      rxDbm,
      estimatedRxDbm: rxDbm,
      marginDb,
      overloadMarginDb,
      classMaxBudgetDb,
      status: 'FAIL',
      withinBudget: false,
      reason: `Optical receiver overload: Rx ${rxDbm} dBm exceeds ${overloadDbm} dBm max threshold.`,
      fix: 'Insert a PLC splitter (1:4 to 1:64) or inline optical attenuator (5–10 dB) to prevent BOSA saturation/damage.',
    };
  }

  if (rxDbm < rxSensitivityDbm || (isPon && totalLossDb > classMaxBudgetDb)) {
    return {
      txPowerDbm: input.txPowerDbm,
      fiberLossDb,
      splitterLossDb,
      connectorLossDb,
      spliceLossDb,
      extraPenaltyDb,
      totalLossDb,
      rxDbm,
      estimatedRxDbm: rxDbm,
      marginDb,
      overloadMarginDb,
      classMaxBudgetDb,
      status: 'FAIL',
      withinBudget: false,
      reason:
        rxDbm < rxSensitivityDbm
          ? `Optical LOS: Rx ${rxDbm} dBm is below receiver sensitivity (${rxSensitivityDbm} dBm).`
          : `ODN loss (${totalLossDb} dB) exceeds Class ${ponClass} budget (${classMaxBudgetDb} dB).`,
      fix: 'Reduce splitter cascade ratio, upgrade OLT optic from Class B+ to C+, or fix high-loss splices/APC-UPC mismatches.',
    };
  }

  if (marginDb < 3.0 || (isPon && totalLossDb > classMaxBudgetDb - 2.0)) {
    return {
      txPowerDbm: input.txPowerDbm,
      fiberLossDb,
      splitterLossDb,
      connectorLossDb,
      spliceLossDb,
      extraPenaltyDb,
      totalLossDb,
      rxDbm,
      estimatedRxDbm: rxDbm,
      marginDb,
      overloadMarginDb,
      classMaxBudgetDb,
      status: 'WARN',
      withinBudget: true,
      reason: `Thin optical margin (${marginDb} dB above ${rxSensitivityDbm} dBm): high LOS risk on fiber aging or bends.`,
      fix: 'Target >= 3.0 dB margin by reducing split ratio, cleaning connectors, or using Class C+ (+3 to +7 dBm) optics.',
    };
  }

  return {
    txPowerDbm: input.txPowerDbm,
    fiberLossDb,
    splitterLossDb,
    connectorLossDb,
    spliceLossDb,
    extraPenaltyDb,
    totalLossDb,
    rxDbm,
    estimatedRxDbm: rxDbm,
    marginDb,
    overloadMarginDb,
    classMaxBudgetDb,
    status: 'PASS',
    withinBudget: true,
    reason: `Healthy optical budget: Rx ${rxDbm} dBm (${marginDb} dB margin above sensitivity).`,
    fix: 'No change needed — maintain clean SC/APC ferrules and > 30 mm bend radius.',
  };
}

/** Alias retained for backwards compatibility */
export const calculatePowerBudget = powerBudget;

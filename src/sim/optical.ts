import { canConnect, type PortConnectionEndpoint } from '../engine/compatibility';
import { powerBudget, type OpticalBudgetResult } from '../engine/powerBudget';
import type { PortData } from '../data/schemas';
import type {
  OpticalAlarmState,
  SimDevice,
  SimLink,
  SimPort,
  SourceBadge,
} from './types';

export interface OpticalEvaluationSummary {
  budget: OpticalBudgetResult;
  alarmA: OpticalAlarmState;
  alarmB: OpticalAlarmState;
  linkState: SimLink['state'];
  errorRate: number;
  source: SourceBadge;
}

function toPortData(port: SimPort): PortData {
  return {
    id: port.id,
    label: port.label,
    type: port.type,
    position: [0, 0, 0],
    normal: [0, 0, 1],
    speed: [`${port.speedGbps}G`],
    medium:
      port.medium === 'smf'
        ? 'smf'
        : port.medium === 'mmf'
          ? 'mmf'
          : port.medium === 'coax'
            ? 'copper'
            : 'copper',
    polish: port.type.includes('APC') ? 'APC' : port.type.includes('UPC') ? 'UPC' : 'N/A',
    notes: '',
  };
}

/**
 * Evaluate optical budget and physical/protocol compatibility for a single link
 * strictly by delegating to src/engine/powerBudget.ts and src/engine/compatibility.ts
 * (single source of truth — zero duplicated rules).
 */
export function evaluateSimLink(
  link: SimLink,
  devA: SimDevice | undefined,
  devB: SimDevice | undefined,
): {
  optical?: OpticalEvaluationSummary;
  compat?: ReturnType<typeof canConnect>;
  derivedState: SimLink['state'];
  errorRate: number;
} {
  if (!devA || !devB) {
    return { derivedState: 'down', errorRate: 0 };
  }
  const portA = devA.ports[link.a.portId];
  const portB = devB.ports[link.b.portId];
  if (!portA || !portB) {
    return { derivedState: 'down', errorRate: 0 };
  }

  // Powered-off endpoints or admin-down ports bring link cleanly down
  const poweredA = devA.powerState === 'on' || portA.passive;
  const poweredB = devB.powerState === 'on' || portB.passive;
  if (!poweredA || !poweredB || !portA.adminUp || !portB.adminUp) {
    portA.opticalAlarm = 'none';
    portB.opticalAlarm = 'none';
    return { derivedState: 'down', errorRate: 0 };
  }

  const epA: PortConnectionEndpoint = {
    port: toPortData(portA),
    deviceCategory: devA.category,
  };
  const epB: PortConnectionEndpoint = {
    port: toPortData(portB),
    deviceCategory: devB.category,
  };

  const isFiber = link.medium === 'smf' || link.medium === 'mmf';
  const splitterLossDb = link.lossItems
    .filter((i) => i.kind === 'splitter')
    .reduce((sum, i) => sum + i.lossDb, 0);
  const extraPenaltyDb = link.lossItems
    .filter((i) => i.kind !== 'splitter')
    .reduce((sum, i) => sum + i.lossDb, 0);

  const compat = canConnect(epA, epB, undefined, {
    distanceKm: link.lengthKm,
    splitterLossDb,
    connectorCount: link.connectors,
    spliceCount: link.splices,
    ponClass: link.ponClass,
    requireSplitterForPon: false,
  });

  if (!isFiber) {
    portA.opticalAlarm = 'none';
    portB.opticalAlarm = 'none';
    const derivedState: SimLink['state'] =
      compat.severity === 'fail' ? 'down' : link.state === 'flapping' ? 'flapping' : 'up';
    return {
      compat,
      derivedState,
      errorRate: compat.severity === 'warn' ? 0.002 : link.state === 'flapping' ? 0.15 : 0,
    };
  }

  // Optical path budget strictly via powerBudget()
  const isPon =
    Boolean(link.ponClass && link.ponClass !== 'N/A') ||
    splitterLossDb > 0 ||
    devA.category === 'olt' ||
    devB.category === 'olt' ||
    devA.category === 'onu' ||
    devB.category === 'onu';

  const txPowerDbm = portA.txPowerDbm?.value ?? portB.txPowerDbm?.value ?? (isPon ? 3.5 : 0.0);
  const rxSensDbm = portB.rxSensitivityDbm?.value ?? portA.rxSensitivityDbm?.value ?? (isPon ? -28 : -14);
  const overloadDbm = portB.overloadDbm?.value ?? portA.overloadDbm?.value ?? (isPon ? -8 : 3);

  const budget = powerBudget({
    txPowerDbm,
    rxSensitivityDbm: rxSensDbm,
    overloadDbm,
    fiberLengthKm: link.lengthKm,
    wavelengthNm: link.wavelengthNm ?? (link.medium === 'mmf' ? 850 : 1310),
    splitterLossDb,
    connectorCount: link.connectors,
    spliceCount: link.splices,
    extraPenaltyDb,
    ponClass: link.ponClass ?? (isPon ? 'B+' : 'N/A'),
    isPonLink: isPon,
  });

  // Update per-port optical readouts with truth labels
  const lossSource: SourceBadge =
    link.lossItems.some((l) => l.source === 'simulated') ? 'simulated' : 'typical';
  portB.rxPowerDbm = { value: budget.estimatedRxDbm, source: lossSource, unit: 'dBm' };
  portA.rxPowerDbm = { value: budget.estimatedRxDbm, source: lossSource, unit: 'dBm' };

  let alarm: OpticalAlarmState = 'none';
  let derivedState: SimLink['state'] = 'up';
  let errorRate = 0;

  if (budget.estimatedRxDbm < rxSensDbm) {
    alarm = 'los';
    derivedState = 'down';
    errorRate = 1.0;
  } else if (budget.estimatedRxDbm > overloadDbm) {
    alarm = 'overload';
    // Severe overload triggers errors or LOS when > 2 dB over ceiling
    derivedState = budget.estimatedRxDbm > overloadDbm + 2 ? 'down' : 'flapping';
    errorRate = budget.estimatedRxDbm > overloadDbm + 2 ? 1.0 : 0.35;
  } else if (budget.status === 'WARN' || budget.marginDb < 3.0) {
    alarm = 'low-margin';
    derivedState = link.state === 'flapping' ? 'flapping' : 'up';
    // Rising BER/CRC proportional to how thin the margin is below 3 dB
    errorRate = Math.max(0.01, Number(((3.0 - Math.max(0, budget.marginDb)) * 0.04).toFixed(4)));
  } else if (isPon && link.lengthKm > 20) {
    alarm = 'los';
    derivedState = 'down';
    errorRate = 1.0;
  }

  portA.opticalAlarm = alarm;
  portB.opticalAlarm = alarm;

  return {
    optical: {
      budget,
      alarmA: alarm,
      alarmB: alarm,
      linkState: derivedState,
      errorRate,
      source: lossSource,
    },
    compat,
    derivedState,
    errorRate,
  };
}

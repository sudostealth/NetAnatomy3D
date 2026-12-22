import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../engine';
import {
  APC_UPC_PENALTY_DB,
  BAD_CONNECTOR_LOSS_DB,
  BAD_SPLICE_LOSS_DB,
  DIRTY_CONNECTOR_PENALTY_DB,
  MACRO_BEND_PENALTY_DB,
  OdfCrossConnectTable,
  TYPICAL_CONNECTOR_LOSS_DB,
  TYPICAL_SPLICE_LOSS_DB,
  checkSfpHostCompatibility,
  computeDdmSnapshot,
  deriveCableGlowState,
  derivePhysicalLedMap,
  evaluateAttenuator,
  evaluateConnectorLoss,
  evaluateMediaConverter,
  evaluateOpticalLinkPair,
  evaluatePsuRedundancy,
  evaluateSpliceLoss,
  evaluateSplitterLegs,
  evaluateWdmRoute,
  getBootProfile,
  getBootStageAt,
  getPortLedBinding,
  isConsoleAvailable,
  negotiateEthernetLink,
  negotiatePoeBudget,
  pressResetButton,
  recordPortFlap,
  stepThermalModel,
  tryRecoverErrDisable,
  type EthernetPortConfig,
  type FlapTrackerState,
  type OpticModuleSpec,
  type ThermalState,
} from '../physical';

const makeEth = (overrides: Partial<EthernetPortConfig> = {}): EthernetPortConfig => ({
  adminUp: true,
  autoNeg: true,
  speedGbps: 'auto',
  duplex: 'auto',
  supportedSpeedsGbps: [0.01, 0.1, 1, 10],
  ...overrides,
});

const makeOptic = (overrides: Partial<OpticModuleSpec> = {}): OpticModuleSpec => ({
  id: 'sfp-lr',
  vendor: 'Generic',
  formFactor: 'SFP+',
  supportedSpeedsGbps: [10],
  medium: 'smf',
  polish: 'UPC',
  txWavelengthNm: 1310,
  rxWavelengthNm: 1310,
  isBidi: false,
  txPowerDbm: -1,
  rxSensitivityDbm: -14,
  overloadDbm: 0.5,
  tempRatingC: 70,
  source: 'datasheet',
  ...overrides,
});

describe('Phase SIM-1 — Power, Boot, PSU, Thermal & Reset', () => {
  it('01. returns typical boot profile for router', () => {
    const p = getBootProfile('router');
    expect(p.bootDurationMs).toBeGreaterThan(0);
    expect(p.source).toBe('typical');
  });
  it('02. returns zero boot time for passive ODF', () => {
    expect(getBootProfile('odf').bootDurationMs).toBe(0);
  });
  it('03. transitions boot LEDs from power-rail-init to ready', () => {
    expect(getBootStageAt('switch', 0).label).toBe('power-rail-init');
    expect(getBootStageAt('switch', 10000).label).toBe('bootloader-post');
    expect(getBootStageAt('switch', 25000).label).toBe('os-kernel-loading');
    expect(getBootStageAt('switch', 40000).label).toBe('ready');
  });
  it('04. gates console unavailable while powered off', () => {
    expect(isConsoleAvailable('router', false, 99999)).toBe(false);
  });
  it('05. gates console unavailable while still booting', () => {
    expect(isConsoleAvailable('router', true, 1000)).toBe(false);
  });
  it('06. enables console once boot completes', () => {
    expect(isConsoleAvailable('router', true, 30000)).toBe(true);
  });
  it('07. disables console on thermal shutdown', () => {
    expect(isConsoleAvailable('router', true, 60000, true)).toBe(false);
  });
  it('08. disables console on passive splitter', () => {
    expect(isConsoleAvailable('splitter', true, 60000)).toBe(false);
  });
  it('09. reports single PSU healthy', () => {
    const s = evaluatePsuRedundancy({ psuA: 'ok' });
    expect(s.operational).toBe(true);
    expect(s.alarmActive).toBe(false);
    expect(s.ledColor).toBe('green');
  });
  it('10. reports single PSU failure shuts down device', () => {
    const s = evaluatePsuRedundancy({ psuA: 'failed' });
    expect(s.operational).toBe(false);
    expect(s.ledColor).toBe('red');
  });
  it('11. reports dual PSU both ok as green redundant', () => {
    const s = evaluatePsuRedundancy({ psuA: 'ok', psuB: 'ok' });
    expect(s.operational).toBe(true);
    expect(s.redundant).toBe(true);
    expect(s.alarmActive).toBe(false);
  });
  it('12. reports dual PSU single failure stays UP with amber alarm', () => {
    const s = evaluatePsuRedundancy({ psuA: 'ok', psuB: 'failed' });
    expect(s.operational).toBe(true);
    expect(s.alarmActive).toBe(true);
    expect(s.ledColor).toBe('amber');
  });
  it('13. reports dual PSU both failed as down', () => {
    const s = evaluatePsuRedundancy({ psuA: 'failed', psuB: 'failed' });
    expect(s.operational).toBe(false);
    expect(s.ledColor).toBe('red');
  });
  it('14. handles PDU outlet switched off', () => {
    const s = evaluatePsuRedundancy({ psuA: 'ok', psuB: 'ok', pduOutletOn: false });
    expect(s.operational).toBe(false);
    expect(s.ledColor).toBe('off');
  });
  it('15. handles DC -48V input lost', () => {
    const s = evaluatePsuRedundancy({ psuA: 'ok', dcInputOk: false });
    expect(s.operational).toBe(false);
    expect(s.ledColor).toBe('red');
  });
  it('16. flags amber alarm when running on UPS battery', () => {
    const s = evaluatePsuRedundancy({ psuA: 'ok', upsOnBattery: true });
    expect(s.operational).toBe(true);
    expect(s.alarmActive).toBe(true);
    expect(s.ledColor).toBe('amber');
  });
  it('17. raises temperature under high load', () => {
    const t0: ThermalState = {
      ambientC: 25,
      tempC: 30,
      loadPct: 95,
      fanFailed: false,
      shutdownThresholdC: 85,
      warnThresholdC: 65,
      thermalShutdown: false,
      source: 'simulated',
    };
    const t1 = stepThermalModel(t0, 10000);
    expect(t1.tempC).toBeGreaterThan(t0.tempC);
    expect(t1.thermalShutdown).toBe(false);
  });
  it('18. spikes temperature and trips thermal shutdown on fan failure', () => {
    let t: ThermalState = {
      ambientC: 28,
      tempC: 55,
      loadPct: 100,
      fanFailed: true,
      shutdownThresholdC: 80,
      warnThresholdC: 65,
      thermalShutdown: false,
      source: 'simulated',
    };
    for (let i = 0; i < 6; i++) t = stepThermalModel(t, 10000);
    expect(t.tempC).toBeGreaterThanOrEqual(80);
    expect(t.thermalShutdown).toBe(true);
  });
  it('19. short reset press triggers warm reboot preserving config', () => {
    const r = pressResetButton('router', 2);
    expect(r.action).toBe('reboot');
    expect(r.clearsConfig).toBe(false);
  });
  it('20. long reset press triggers factory reset and includes Netinstall note for MikroTik', () => {
    const r = pressResetButton('router', 10, 'mikrotik-ccr2004-1g-12s-2xs');
    expect(r.action).toBe('factory-reset');
    expect(r.clearsConfig).toBe(true);
    expect(r.note.toLowerCase()).toContain('netinstall');
  });
});

describe('Phase SIM-1 — Port Auto-Neg, Cable Limits, PoE, Flap & Err-Disable', () => {
  it('21. auto-negotiates 1G full-duplex on Cat5e', () => {
    const res = negotiateEthernetLink(makeEth(), makeEth(), 'cat5e', 20);
    expect(res.up).toBe(true);
    expect(res.speedGbps).toBe(1);
    expect(res.duplex).toBe('full');
  });
  it('22. auto-negotiates 10G full-duplex on Cat6a at 80 m', () => {
    const res = negotiateEthernetLink(makeEth(), makeEth(), 'cat6a', 80);
    expect(res.up).toBe(true);
    expect(res.speedGbps).toBe(10);
  });
  it('23. auto-negotiates 10G on Cat6 within 55 m', () => {
    const res = negotiateEthernetLink(makeEth(), makeEth(), 'cat6', 35);
    expect(res.up).toBe(true);
    expect(res.speedGbps).toBe(10);
  });
  it('24. drops Cat6 from 10G to 1G beyond 55 m', () => {
    const res = negotiateEthernetLink(makeEth(), makeEth(), 'cat6', 75);
    expect(res.up).toBe(true);
    expect(res.speedGbps).toBe(1);
  });
  it('25. fails forced 10G on Cat5e', () => {
    const res = negotiateEthernetLink(
      makeEth({ autoNeg: false, speedGbps: 10, duplex: 'full' }),
      makeEth({ autoNeg: false, speedGbps: 10, duplex: 'full' }),
      'cat5e',
      15,
    );
    expect(res.up).toBe(false);
    expect(res.reason).toContain('CAT5E');
  });
  it('26. fails copper link longer than 100 m', () => {
    const res = negotiateEthernetLink(makeEth(), makeEth(), 'cat6a', 120);
    expect(res.up).toBe(false);
    expect(res.reason).toContain('100 m');
  });
  it('27. fails forced speed mismatch (100M vs 1G)', () => {
    const res = negotiateEthernetLink(
      makeEth({ autoNeg: false, speedGbps: 0.1, duplex: 'full' }),
      makeEth({ autoNeg: false, speedGbps: 1, duplex: 'full' }),
      'cat6',
      5,
    );
    expect(res.up).toBe(false);
    expect(res.speedMismatch).toBe(true);
  });
  it('28. detects duplex mismatch (forced full vs auto) and emits collisions/CRC', () => {
    const res = negotiateEthernetLink(
      makeEth({ autoNeg: false, speedGbps: 0.1, duplex: 'full' }),
      makeEth({ autoNeg: true, speedGbps: 'auto', duplex: 'auto' }),
      'cat5e',
      10,
    );
    expect(res.up).toBe(true);
    expect(res.duplexMismatch).toBe(true);
    expect(res.crcIncrementPerTick).toBeGreaterThan(0);
    expect(res.collisionIncrementPerTick).toBeGreaterThan(0);
  });
  it('29. detects forced full vs forced half duplex mismatch', () => {
    const res = negotiateEthernetLink(
      makeEth({ autoNeg: false, speedGbps: 0.1, duplex: 'full' }),
      makeEth({ autoNeg: false, speedGbps: 0.1, duplex: 'half' }),
      'cat5e',
      10,
    );
    expect(res.duplexMismatch).toBe(true);
  });
  it('30. negotiates 10M half-duplex legacy link', () => {
    const res = negotiateEthernetLink(
      makeEth({ supportedSpeedsGbps: [0.01], autoNeg: false, speedGbps: 0.01, duplex: 'half' }),
      makeEth({ supportedSpeedsGbps: [0.01], autoNeg: false, speedGbps: 0.01, duplex: 'half' }),
      'cat5e',
      5,
    );
    expect(res.up).toBe(true);
    expect(res.speedGbps).toBe(0.01);
    expect(res.duplex).toBe('half');
  });
  it('31. fails link when port is err-disabled', () => {
    const res = negotiateEthernetLink(makeEth({ errDisabled: true }), makeEth(), 'cat6', 5);
    expect(res.up).toBe(false);
  });
  it('32. fails link when admin down', () => {
    const res = negotiateEthernetLink(makeEth({ adminUp: false }), makeEth(), 'cat6', 5);
    expect(res.up).toBe(false);
  });
  it('33. grants PoE af/at/bt within budget by priority order', () => {
    const { grants, usedW, remainingW } = negotiatePoeBudget(45, [
      { portId: 'p3', standard: 'at', requestedW: 25, priority: 3 },
      { portId: 'p1', standard: 'af', requestedW: 12, priority: 1 },
      { portId: 'p2', standard: 'at', requestedW: 28, priority: 2 },
    ]);
    expect(grants.find((g) => g.portId === 'p1')?.granted).toBe(true);
    expect(grants.find((g) => g.portId === 'p2')?.granted).toBe(true);
    expect(grants.find((g) => g.portId === 'p3')?.granted).toBe(false);
    expect(usedW).toBe(40);
    expect(remainingW).toBe(5);
  });
  it('34. rejects passive 24V PoE on active 48V-only PSE', () => {
    const { grants } = negotiatePoeBudget(100, [
      { portId: 'p1', standard: 'passive24', requestedW: 12, priority: 1, pseSupportsPassive24: false },
    ]);
    expect(grants[0].granted).toBe(false);
    expect(grants[0].ledColor).toBe('red');
  });
  it('35. rejects PD requesting wattage over class cap', () => {
    const { grants } = negotiatePoeBudget(100, [
      { portId: 'p1', standard: 'af', requestedW: 25, priority: 1 },
    ]);
    expect(grants[0].granted).toBe(false);
  });
  it('36. rejects PoE+ PD on 802.3af-only PSE', () => {
    const { grants } = negotiatePoeBudget(100, [
      { portId: 'p1', standard: 'at', requestedW: 25, priority: 1, pseStandard: 'af' },
    ]);
    expect(grants[0].granted).toBe(false);
  });
  it('37. grants 802.3bt 60W PD when budget sufficient', () => {
    const { grants } = negotiatePoeBudget(120, [
      { portId: 'p1', standard: 'bt', requestedW: 60, priority: 1, pseStandard: 'bt' },
    ]);
    expect(grants[0].granted).toBe(true);
    expect(grants[0].grantedW).toBe(60);
  });
  it('38. trips err-disable after threshold flaps in window', () => {
    let st: FlapTrackerState = { flapCount: 0, windowStartMs: 0, holdDownUntilMs: 0, errDisabled: false };
    st = recordPortFlap(st, 1000, 3, 10000, 20000);
    st = recordPortFlap(st, 2000, 3, 10000, 20000);
    expect(st.errDisabled).toBe(false);
    st = recordPortFlap(st, 3000, 3, 10000, 20000);
    expect(st.errDisabled).toBe(true);
    expect(st.holdDownUntilMs).toBe(23000);
  });
  it('39. resets flap window when flaps are far apart', () => {
    let st: FlapTrackerState = { flapCount: 2, windowStartMs: 0, holdDownUntilMs: 0, errDisabled: false };
    st = recordPortFlap(st, 25000, 3, 10000, 20000);
    expect(st.flapCount).toBe(1);
    expect(st.errDisabled).toBe(false);
  });
  it('40. keeps err-disable locked during hold-down timer and recovers after expiry', () => {
    const locked: FlapTrackerState = { flapCount: 3, windowStartMs: 0, holdDownUntilMs: 30000, errDisabled: true };
    expect(tryRecoverErrDisable(locked, 15000).errDisabled).toBe(true);
    expect(tryRecoverErrDisable(locked, 30000).errDisabled).toBe(false);
    expect(tryRecoverErrDisable(locked, 5000, true).errDisabled).toBe(false);
  });
  it('41. binds LED colors for 10G cyan, 1G green, 100M amber', () => {
    expect(getPortLedBinding({ up: true, speedGbps: 10, hasTraffic: true }).speedColor).toBe('cyan');
    expect(getPortLedBinding({ up: true, speedGbps: 1, hasTraffic: false }).speedColor).toBe('green');
    expect(getPortLedBinding({ up: true, speedGbps: 0.1, hasTraffic: false }).speedColor).toBe('amber');
  });
  it('42. binds red LED on err-disable and amber fast blink on flapping', () => {
    expect(getPortLedBinding({ up: false, speedGbps: 0, hasTraffic: false, errDisabled: true }).link).toBe('red');
    expect(getPortLedBinding({ up: true, speedGbps: 1, hasTraffic: false, flapping: true }).act).toBe('fast');
  });
});

describe('Phase SIM-1 — Optics, DDM, Passives & Media Converter', () => {
  it('43. accepts matching SFP+ transceiver in SFP+ host cage', () => {
    const res = checkSfpHostCompatibility(
      { acceptedFormFactors: ['SFP', 'SFP+'], maxSpeedGbps: 10 },
      makeOptic(),
    );
    expect(res.compatible).toBe(true);
  });
  it('44. rejects QSFP+ transceiver in SFP+ cage (form factor)', () => {
    const res = checkSfpHostCompatibility(
      { acceptedFormFactors: ['SFP+'], maxSpeedGbps: 10 },
      makeOptic({ formFactor: 'QSFP+', supportedSpeedsGbps: [40] }),
    );
    expect(res.compatible).toBe(false);
  });
  it('45. rejects 25G optic in 10G cage (speed)', () => {
    const res = checkSfpHostCompatibility(
      { acceptedFormFactors: ['SFP+', 'SFP28'], maxSpeedGbps: 10 },
      makeOptic({ formFactor: 'SFP28', supportedSpeedsGbps: [25] }),
    );
    expect(res.compatible).toBe(false);
  });
  it('46. rejects mismatched vendor when host vendor-lock enabled', () => {
    const res = checkSfpHostCompatibility(
      { acceptedFormFactors: ['SFP+'], maxSpeedGbps: 10, vendorLock: 'Cisco' },
      makeOptic({ vendor: 'MikroTik' }),
    );
    expect(res.compatible).toBe(false);
  });
  it('47. accepts matching vendor when vendor-lock enabled', () => {
    const res = checkSfpHostCompatibility(
      { acceptedFormFactors: ['SFP+'], maxSpeedGbps: 10, vendorLock: 'Cisco' },
      makeOptic({ vendor: 'Cisco' }),
    );
    expect(res.compatible).toBe(true);
  });
  it('48. passes healthy duplex SMF optical pair', () => {
    const res = evaluateOpticalLinkPair(makeOptic(), makeOptic(), { lengthKm: 2 });
    expect(res.linkUp).toBe(true);
    expect(res.alarm).toBe('none');
  });
  it('49. rejects SM/MM mismatch', () => {
    const res = evaluateOpticalLinkPair(
      makeOptic({ medium: 'smf' }),
      makeOptic({ medium: 'mmf', txWavelengthNm: 850, rxWavelengthNm: 850 }),
      { lengthKm: 0.1 },
    );
    expect(res.linkUp).toBe(false);
    expect(res.alarm).toBe('mismatch');
  });
  it('50. rejects BiDi vs duplex pairing', () => {
    const res = evaluateOpticalLinkPair(
      makeOptic({ isBidi: true, txWavelengthNm: 1270, rxWavelengthNm: 1330 }),
      makeOptic({ isBidi: false }),
      { lengthKm: 1 },
    );
    expect(res.linkUp).toBe(false);
  });
  it('51. rejects BiDi same-end collision (1270/1330 vs 1270/1330)', () => {
    const a = makeOptic({ isBidi: true, txWavelengthNm: 1270, rxWavelengthNm: 1330 });
    const res = evaluateOpticalLinkPair(a, a, { lengthKm: 1 });
    expect(res.linkUp).toBe(false);
    expect(res.reason).toContain('BiDi');
  });
  it('52. passes complementary BiDi pair (1270/1330 <-> 1330/1270)', () => {
    const a = makeOptic({ isBidi: true, txWavelengthNm: 1270, rxWavelengthNm: 1330 });
    const b = makeOptic({ isBidi: true, txWavelengthNm: 1330, rxWavelengthNm: 1270 });
    const res = evaluateOpticalLinkPair(a, b, { lengthKm: 2 });
    expect(res.linkUp).toBe(true);
  });
  it('53. applies exact APC/UPC mismatch penalty', () => {
    const res = evaluateOpticalLinkPair(
      makeOptic({ polish: 'APC' }),
      makeOptic({ polish: 'UPC' }),
      { lengthKm: 1 },
    );
    expect(res.penaltiesDb.apcUpcMismatch).toBe(APC_UPC_PENALTY_DB);
  });
  it('54. applies dirty connector and macro-bend injectable fault penalties', () => {
    const res = evaluateOpticalLinkPair(makeOptic(), makeOptic(), {
      lengthKm: 1,
      dirtyConnector: true,
      macroBend: true,
    });
    expect(res.penaltiesDb.dirtyConnector).toBe(DIRTY_CONNECTOR_PENALTY_DB);
    expect(res.penaltiesDb.macroBend).toBe(MACRO_BEND_PENALTY_DB);
    expect(res.source).toBe('simulated');
  });
  it('55. applies bad splice & bad connector penalties above typical loss', () => {
    expect(evaluateSpliceLoss(false).lossDb).toBe(TYPICAL_SPLICE_LOSS_DB);
    expect(evaluateSpliceLoss(true).lossDb).toBe(BAD_SPLICE_LOSS_DB);
    expect(evaluateConnectorLoss(false).lossDb).toBe(TYPICAL_CONNECTOR_LOSS_DB);
    expect(evaluateConnectorLoss(true).lossDb).toBe(BAD_CONNECTOR_LOSS_DB);
  });
  it('56. triggers LOS when optical path exceeds sensitivity', () => {
    const res = evaluateOpticalLinkPair(makeOptic(), makeOptic(), {
      lengthKm: 2,
      attenuatorLossDb: 16,
    });
    expect(res.linkUp).toBe(false);
    expect(res.alarm).toBe('los');
  });
  it('57. triggers overload when Rx exceeds ceiling', () => {
    const res = evaluateOpticalLinkPair(
      makeOptic({ txPowerDbm: 4 }),
      makeOptic({ overloadDbm: -2 }),
      { lengthKm: 0.1 },
    );
    expect(res.linkUp).toBe(false);
    expect(res.alarm).toBe('overload');
  });
  it('58. computes DDM telemetry and alarms for low-Rx and high-temp', () => {
    const ddm = computeDdmSnapshot(makeOptic(), -18, 68, 2.8);
    expect(ddm.alarms.some((a) => a.kind === 'low-rx')).toBe(true);
    expect(ddm.alarms.some((a) => a.kind === 'high-temp')).toBe(true);
    expect(ddm.alarms.some((a) => a.kind === 'low-vcc')).toBe(true);
  });
  it('59. calculates even PLC splitter 1:8 and 1:32 losses', () => {
    expect(evaluateSplitterLegs({ id: 's8', ratio: 8 }).legLossesDb).toHaveLength(8);
    expect(evaluateSplitterLegs({ id: 's32', ratio: 32 }).legLossesDb[0]).toBeGreaterThan(15);
  });
  it('60. calculates uneven FBT splitter 30/70 and 10/90 leg losses', () => {
    const legs = evaluateSplitterLegs({ id: 'u', unevenLegsPct: [30, 70] }).legLossesDb;
    expect(legs[0]).toBeGreaterThan(legs[1]); // 30% tap loses more than 70% pass leg
  });
  it('61. evaluates fixed and clamped variable attenuators', () => {
    expect(evaluateAttenuator({ mode: 'fixed', lossDb: 10 }).lossDb).toBe(10);
    expect(evaluateAttenuator({ mode: 'variable', lossDb: 45, minDb: 0, maxDb: 30 }).lossDb).toBe(30);
  });
  it('62. routes matching WDM wavelength and blocks wrong channel', () => {
    const wdm = { channelsNm: [1470, 1490, 1510, 1530], insertionLossDb: 2.2 };
    expect(evaluateWdmRoute(wdm, 1490).passed).toBe(true);
    expect(evaluateWdmRoute(wdm, 1610).passed).toBe(false);
  });
  it('63. tracks ODF front<->rear cross-connect mappings', () => {
    const xc = new OdfCrossConnectTable();
    xc.connect('front-1', 'rear-a', 'Feeder-1');
    expect(xc.getPeer('front-1')).toBe('rear-a');
    expect(xc.getPeer('rear-a')).toBe('front-1');
    xc.disconnectPort('front-1');
    expect(xc.getPeer('rear-a')).toBeNull();
  });
  it('64. media converter LFPT propagates fault to opposite side', () => {
    const r = evaluateMediaConverter({
      powered: true,
      lfptEnabled: true,
      copperLinkUp: true,
      fiberLinkUp: false,
      copperSpeedGbps: 1,
      fiberSpeedGbps: 1,
    });
    expect(r.effectiveCopperUp).toBe(false);
    expect(r.effectiveFiberUp).toBe(false);
  });
  it('65. media converter with LFPT off isolates copper from fiber fault', () => {
    const r = evaluateMediaConverter({
      powered: true,
      lfptEnabled: false,
      copperLinkUp: true,
      fiberLinkUp: false,
      copperSpeedGbps: 1,
      fiberSpeedGbps: 1,
    });
    expect(r.effectiveCopperUp).toBe(true);
    expect(r.effectiveFiberUp).toBe(false);
  });
  it('66. media converter flags speed mismatch and drops both sides on power-off', () => {
    const mismatch = evaluateMediaConverter({
      powered: true,
      lfptEnabled: true,
      copperLinkUp: true,
      fiberLinkUp: true,
      copperSpeedGbps: 0.1,
      fiberSpeedGbps: 1,
    });
    expect(mismatch.speedMismatch).toBe(true);
    expect(mismatch.alarmLed).toBe('red');

    const off = evaluateMediaConverter({
      powered: false,
      lfptEnabled: false,
      copperLinkUp: true,
      fiberLinkUp: true,
      copperSpeedGbps: 1,
      fiberSpeedGbps: 1,
    });
    expect(off.effectiveCopperUp).toBe(false);
    expect(off.effectiveFiberUp).toBe(false);
  });
});

describe('Phase SIM-1 — Engine, LEDs & 3D Cable Glow Wiring', () => {
  it('67. derives 3D cable glow states for healthy, activity, warn, fault', () => {
    expect(deriveCableGlowState({ linkState: 'up', medium: 'smf' }).mode).toBe('healthy');
    expect(deriveCableGlowState({ linkState: 'up', medium: 'smf', hasRecentTraffic: true }).mode).toBe('activity');
    expect(deriveCableGlowState({ linkState: 'up', medium: 'smf', opticalAlarm: 'low-margin' }).mode).toBe('warn');
    expect(deriveCableGlowState({ linkState: 'down', medium: 'smf', opticalAlarm: 'los' }).mode).toBe('fault');
  });

  it('68. wires reset button, console gating, DDM, LED map, and cable glow into SimulationEngine', () => {
    const sim = new SimulationEngine({ seed: 42 });
    const r1 = sim.createDevice({
      id: 'r1',
      modelRef: 'mikrotik-ccr2004-1g-12s-2xs',
      category: 'router',
      hostname: 'R1',
      ports: [{ id: 'sfp1', type: 'LC/UPC', medium: 'smf', speedGbps: 10 }],
    });
    sim.addDevice(r1);
    expect(sim.isConsoleReady('r1')).toBe(false);
    sim.step(30000);
    expect(sim.isConsoleReady('r1')).toBe(true);

    const leds = derivePhysicalLedMap(sim.getSnapshot().scene.devices.r1, {
      psu: evaluatePsuRedundancy({ psuA: 'ok', psuB: 'failed' }),
    });
    expect(leds.pwr.color).toBe('amber');

    const ddm = sim.getDeviceDdm('r1', 'sfp1', makeOptic());
    expect(ddm?.source).toBe('simulated');

    const resetRes = sim.pressResetButton('r1', 12);
    expect(resetRes?.clearsConfig).toBe(true);
    expect(sim.isConsoleReady('r1')).toBe(false);
    expect(sim.getEvents().some((e) => e.message.includes('factory-reset'))).toBe(true);
    expect(sim.getCableGlowMap()).toEqual({});
  });
});

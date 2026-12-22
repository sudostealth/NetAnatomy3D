import { PON_CLASS_DEFAULTS, powerBudget } from '../../engine/powerBudget';
import type {
  DbaProfile,
  DbaScheduleSummary,
  EponOnuState,
  GponOnuState,
  OltPonPortConfig,
  OnuConfig,
  OnuLedMap,
  OnuRuntimeState,
  PonAlarmLog,
  PonFiberPathVisual,
  PonLineProfile,
  PonScenarioKind,
  PonServiceProfile,
  PonTech,
} from './types';

export const SPLITTER_TYPICAL_LOSS_DB: Record<4 | 8 | 16 | 32 | 64, number> = {
  4: 7.3,
  8: 10.5,
  16: 13.8,
  32: 17.2,
  64: 20.5,
};

export function defaultOltPonPort(tech: PonTech = 'gpon'): OltPonPortConfig {
  const ponClass = tech === 'epon' ? 'PX20+' : tech === 'xgs-pon' ? 'N1' : 'B+';
  const defs = PON_CLASS_DEFAULTS[ponClass];
  return {
    id: tech === 'epon' ? 'epon0/1' : tech === 'xgs-pon' ? 'xgpon0/1' : 'gpon0/1',
    tech,
    ponClass,
    adminEnabled: true,
    txPowerDbm: defs.txTypicalDbm,
    rxSensitivityDbm: defs.sensitivityDbm,
    overloadDbm: defs.overloadDbm,
    maxDistanceKm: 20,
    maxOnus: tech === 'epon' ? 64 : 128,
    upstreamCapacityMbps: tech === 'xgs-pon' ? 9953 : tech === 'epon' ? 1000 : 1244,
    downstreamWavelengthNm: tech === 'xgs-pon' ? 1577 : 1490,
    upstreamWavelengthNm: tech === 'xgs-pon' ? 1270 : 1310,
    authMode: tech === 'epon' ? 'mac' : 'sn',
    provisionMode: 'auto-find',
    uplinkVlanTrunk: [100, 200, 300, 999],
    splitterRatio: 32,
    splitterFailed: false,
    discoveryWindowMs: 200,
  };
}

/** Simplified DBA scheduler enforcing fixed -> assured -> best-effort max sharing */
export function runDbaScheduler(
  capacityMbps: number,
  requests: Array<{ onuId: string; requestedMbps: number; profile: DbaProfile }>,
): DbaScheduleSummary {
  const perOnuMbps: Record<string, number> = {};
  if (requests.length === 0) {
    return {
      ponCapacityMbps: capacityMbps,
      totalRequestedMbps: 0,
      totalAllocatedMbps: 0,
      congested: false,
      contentionRatio: 0,
      perOnuMbps,
      source: 'simulated',
    };
  }

  let remaining = capacityMbps;
  let totalRequested = 0;

  // Phase 1: Fixed bandwidth
  for (const r of requests) {
    totalRequested += r.requestedMbps;
    const fixed = Math.min(r.profile.fixedMbps, r.requestedMbps, remaining);
    perOnuMbps[r.onuId] = fixed;
    remaining -= fixed;
  }

  // Phase 2: Assured bandwidth (proportional if oversubscribed)
  const assuredNeeds = requests.map((r) => ({
    id: r.onuId,
    need: Math.max(0, Math.min(r.profile.assuredMbps, r.requestedMbps) - perOnuMbps[r.onuId]),
  }));
  const totalAssuredNeed = assuredNeeds.reduce((s, x) => s + x.need, 0);
  if (totalAssuredNeed > 0 && remaining > 0) {
    const scale = Math.min(1, remaining / totalAssuredNeed);
    for (const a of assuredNeeds) {
      const grant = a.need * scale;
      perOnuMbps[a.id] += grant;
      remaining -= grant;
    }
  }

  // Phase 3: Best-effort up to Max bandwidth
  const maxNeeds = requests.map((r) => ({
    id: r.onuId,
    need: Math.max(0, Math.min(r.profile.maxMbps, r.requestedMbps) - perOnuMbps[r.onuId]),
  }));
  const totalMaxNeed = maxNeeds.reduce((s, x) => s + x.need, 0);
  if (totalMaxNeed > 0 && remaining > 0) {
    const scale = Math.min(1, remaining / totalMaxNeed);
    for (const m of maxNeeds) {
      const grant = m.need * scale;
      perOnuMbps[m.id] += grant;
      remaining -= grant;
    }
  }

  let totalAllocated = 0;
  for (const id of Object.keys(perOnuMbps)) {
    perOnuMbps[id] = Number(perOnuMbps[id].toFixed(1));
    totalAllocated += perOnuMbps[id];
  }
  totalAllocated = Number(totalAllocated.toFixed(1));

  return {
    ponCapacityMbps: capacityMbps,
    totalRequestedMbps: Number(totalRequested.toFixed(1)),
    totalAllocatedMbps: totalAllocated,
    congested: totalRequested > capacityMbps,
    contentionRatio: Number((totalRequested / Math.max(1, capacityMbps)).toFixed(2)),
    perOnuMbps,
    source: 'simulated',
  };
}

function buildOnuLeds(cfg: OnuConfig, st: {
  online: boolean;
  los: boolean;
  rogueBlocked: boolean;
  rxLowWarn: boolean;
}): OnuLedMap {
  if (!cfg.poweredOn) {
    return {
      POWER: { color: 'off', blink: 'off', reason: 'No AC/DC power (Dying Gasp sent)' },
      PON: { color: 'off', blink: 'off', reason: 'Offline' },
      LOS: { color: 'off', blink: 'off', reason: 'Unpowered' },
      LAN: { color: 'off', blink: 'off', reason: 'Unpowered' },
      WLAN: { color: 'off', blink: 'off', reason: 'Unpowered' },
    };
  }
  return {
    POWER: { color: 'green', blink: 'solid', reason: 'Power OK' },
    PON: st.online
      ? { color: 'green', blink: 'solid', reason: 'Registered (O5 / MPCP)' }
      : st.rogueBlocked
        ? { color: 'amber', blink: 'fast', reason: 'Disrupted by rogue ONU laser' }
        : st.los
          ? { color: 'off', blink: 'off', reason: 'Optical LOS' }
          : { color: 'green', blink: 'slow', reason: 'Discovering / Ranging' },
    LOS: st.los
      ? { color: 'red', blink: 'fast', reason: 'Loss of signal' }
      : st.rxLowWarn
        ? { color: 'amber', blink: 'slow', reason: 'Low optical margin warning' }
        : { color: 'off', blink: 'off', reason: 'Signal OK' },
    LAN: cfg.lanLinkUp && st.online
      ? { color: 'green', blink: 'solid', reason: `LAN UP ${cfg.lanSpeedMbps}M` }
      : { color: 'off', blink: 'off', reason: cfg.lanLinkUp ? 'No WAN/PON' : 'Unplugged' },
    WLAN: cfg.wifiEnabled
      ? { color: 'green', blink: st.online ? 'solid' : 'slow', reason: `SSID: ${cfg.ssid}` }
      : { color: 'off', blink: 'off', reason: 'Radio disabled' },
  };
}

/**
 * Pure TypeScript GPON / EPON / XGS-PON OLT & ONU Simulator.
 * Reuses powerBudget() as the single optical calculation source of truth.
 */
export class PonSimulator {
  port: OltPonPortConfig;
  dbaProfiles = new Map<string, DbaProfile>();
  lineProfiles = new Map<string, PonLineProfile>();
  serviceProfiles = new Map<string, PonServiceProfile>();
  onus = new Map<string, OnuConfig>();
  alarms: PonAlarmLog[] = [];
  simTimeMs = 0;
  private alarmSeq = 1;
  lastStates = new Map<string, OnuRuntimeState>();
  lastDba: DbaScheduleSummary;

  constructor(tech: PonTech = 'gpon') {
    this.port = defaultOltPonPort(tech);
    this.dbaProfiles.set('dba-std', { id: 'dba-std', name: 'Type-3/4 Standard', fixedMbps: 20, assuredMbps: 100, maxMbps: 400 });
    this.dbaProfiles.set('dba-vip', { id: 'dba-vip', name: 'Type-2/3 Corporate', fixedMbps: 100, assuredMbps: 300, maxMbps: 800 });
    this.lineProfiles.set('lp-home', { id: 'lp-home', name: 'FTTH Home', tcontId: 1, gemPortOrLlid: 128, dbaProfileId: 'dba-std' });
    this.lineProfiles.set('lp-corp', { id: 'lp-corp', name: 'FTTH Corporate', tcontId: 2, gemPortOrLlid: 256, dbaProfileId: 'dba-vip' });
    this.serviceProfiles.set('sp-pppoe', { id: 'sp-pppoe', name: 'HGU PPPoE', mode: 'route-hgu', userVlan: 100, oltTrunkVlan: 100, lanPorts: 4, wifiEnabled: true, voipEnabled: true });
    this.serviceProfiles.set('sp-bridge', { id: 'sp-bridge', name: 'SFU Bridge', mode: 'bridge', userVlan: 100, oltTrunkVlan: 200, lanPorts: 1, wifiEnabled: false, voipEnabled: false });

    this.lastDba = runDbaScheduler(this.port.upstreamCapacityMbps, []);
    this.seedDefaultOnus();
    this.evaluate();
  }

  private seedDefaultOnus(): void {
    const items: OnuConfig[] = [
      {
        id: 'onu-1',
        label: 'ONU-1 (Dhk-Sec4)',
        serialNumber: 'VSOL0001A1B2',
        password: 'pass1',
        mac: 'e0:67:b3:10:00:01',
        loid: 'LOID-1001',
        lineProfileId: 'lp-home',
        serviceProfileId: 'sp-pppoe',
        mode: 'route-hgu',
        poweredOn: true,
        whitelisted: true,
        blacklisted: false,
        confirmed: true,
        wifiEnabled: true,
        ssid: 'HomeFiber-101',
        voipActive: true,
        lanLinkUp: true,
        lanSpeedMbps: 1000,
        pppoeUser: 'dhk-home-101',
        requestedUpstreamMbps: 220,
        path: { feederKm: 2.5, dropKm: 0.4, connectorCount: 4, spliceCount: 4, extraPenaltyDb: 0, txWavelengthNm: 1310 },
      },
      {
        id: 'onu-2',
        label: 'ONU-2 (Utr-Sec11)',
        serialNumber: 'BDCM0002C3D4',
        password: 'pass2',
        mac: '74:9d:79:20:00:02',
        loid: 'LOID-1002',
        lineProfileId: 'lp-home',
        serviceProfileId: 'sp-bridge',
        mode: 'bridge',
        poweredOn: true,
        whitelisted: true,
        blacklisted: false,
        confirmed: true,
        wifiEnabled: false,
        ssid: 'Disabled',
        voipActive: false,
        lanLinkUp: true,
        lanSpeedMbps: 1000,
        requestedUpstreamMbps: 180,
        path: { feederKm: 2.5, dropKm: 1.1, connectorCount: 4, spliceCount: 6, extraPenaltyDb: 0, txWavelengthNm: 1310 },
      },
      {
        id: 'onu-3',
        label: 'ONU-3 (Ban-Rd11)',
        serialNumber: 'CDAT0003E5F6',
        password: 'pass3',
        mac: '48:fd:8e:30:00:03',
        loid: 'LOID-1003',
        lineProfileId: 'lp-corp',
        serviceProfileId: 'sp-pppoe',
        mode: 'route-hgu',
        poweredOn: true,
        whitelisted: true,
        blacklisted: false,
        confirmed: true,
        wifiEnabled: true,
        ssid: 'CorpNet-303',
        voipActive: true,
        lanLinkUp: true,
        lanSpeedMbps: 1000,
        pppoeUser: 'corp-ban-303',
        requestedUpstreamMbps: 350,
        path: { feederKm: 2.5, dropKm: 2.0, connectorCount: 6, spliceCount: 6, extraPenaltyDb: 0, txWavelengthNm: 1310 },
      },
    ];
    for (const o of items) {
      o.path.txWavelengthNm = this.port.upstreamWavelengthNm;
      this.onus.set(o.id, o);
    }
  }

  private addAlarm(
    severity: PonAlarmLog['severity'],
    code: PonAlarmLog['code'],
    message: string,
    onuId?: string,
  ): void {
    this.alarms.push({
      seq: this.alarmSeq++,
      simTimeMs: this.simTimeMs,
      severity,
      code,
      onuId,
      message,
      source: 'simulated',
    });
    if (this.alarms.length > 200) this.alarms.splice(0, this.alarms.length - 200);
  }

  setTech(tech: PonTech): void {
    const prev = this.port;
    this.port = {
      ...defaultOltPonPort(tech),
      splitterRatio: prev.splitterRatio,
      provisionMode: prev.provisionMode,
    };
    for (const onu of this.onus.values()) {
      onu.path.txWavelengthNm = this.port.upstreamWavelengthNm;
    }
    this.evaluate();
  }

  /** Walk an explicit step-by-step GPON registration transition (O1 -> O2 -> O3 -> O4 -> O5) */
  simulateRegistrationSteps(onuId: string): Array<{ stage: GponOnuState; label: string; elapsedMs: number }> {
    const onu = this.onus.get(onuId);
    const baseMs = onu ? Math.round((onu.path.feederKm + onu.path.dropKm) * 15 + 120) : 150;
    return [
      { stage: 'O1', label: 'Initial state (awaiting downstream sync)', elapsedMs: 0 },
      { stage: 'O2', label: 'Standby state (received upstream overhead)', elapsedMs: 120 },
      { stage: 'O3', label: 'Serial number state (SN/LOID sent in discovery window)', elapsedMs: 120 + this.port.discoveryWindowMs },
      { stage: 'O4', label: 'Ranging state (equalization delay & RTT measured)', elapsedMs: 120 + this.port.discoveryWindowMs + baseMs },
      { stage: 'O5', label: 'Operation state (OMCI/GEM ready, traffic active)', elapsedMs: 220 + this.port.discoveryWindowMs + baseMs },
    ];
  }

  evaluate(): { states: OnuRuntimeState[]; dba: DbaScheduleSummary; fiberVisual: PonFiberPathVisual } {
    this.simTimeMs += 1000;
    const states: OnuRuntimeState[] = [];
    const seenSerials = new Map<string, string>();
    const activeForDba: Array<{ onuId: string; requestedMbps: number; profile: DbaProfile }> = [];
    const rogueOnu = [...this.onus.values()].find((o) => o.poweredOn && o.rogueLaserActive);

    if (rogueOnu) {
      this.addAlarm('critical', 'ROGUE_ONU', `Rogue always-on laser detected on ${rogueOnu.label} (${rogueOnu.serialNumber}) — disturbing entire PON port ${this.port.id}`, rogueOnu.id);
    }

    const splitterLossDb = this.port.splitterFailed
      ? 60
      : SPLITTER_TYPICAL_LOSS_DB[this.port.splitterRatio];

    let index = 0;
    for (const onu of this.onus.values()) {
      index++;
      const totalKm = Number((onu.path.feederKm + onu.path.dropKm).toFixed(2));
      const rttUs = Number((totalKm * 10.2).toFixed(1)); // ~5 us/km one-way -> ~10.2 us RTT
      const svc = this.serviceProfiles.get(onu.serviceProfileId)!;
      const line = this.lineProfiles.get(onu.lineProfileId)!;
      const dbaProf = this.dbaProfiles.get(line.dbaProfileId)!;

      // Single source of truth optical calculation via powerBudget()
      const budget = powerBudget({
        txPowerDbm: this.port.txPowerDbm,
        rxSensitivityDbm: this.port.rxSensitivityDbm,
        overloadDbm: this.port.overloadDbm,
        fiberLengthKm: totalKm,
        wavelengthNm: this.port.downstreamWavelengthNm,
        splitterLossDb,
        connectorCount: onu.path.connectorCount,
        spliceCount: onu.path.spliceCount,
        extraPenaltyDb: onu.path.fiberCut ? 60 : onu.path.extraPenaltyDb,
        ponClass: this.port.ponClass,
        isPonLink: true,
      });

      let gponState: GponOnuState = 'O1';
      let eponState: EponOnuState = 'DEREGISTERED';
      let online = false;
      let failureReason: string | null = null;
      let los = false;
      let rxLowWarn = false;
      let dyingGaspSent = false;
      let bipErrors = 0;
      let fecCorrected = 0;
      let fecUncorrected = 0;

      const prevSerialOwner = seenSerials.get(onu.serialNumber);
      seenSerials.set(onu.serialNumber, onu.id);

      if (!this.port.adminEnabled) {
        gponState = 'O1';
        eponState = 'DEREGISTERED';
        failureReason = `OLT PON port ${this.port.id} is admin-disabled`;
      } else if (!onu.poweredOn) {
        gponState = 'O1';
        eponState = 'DEREGISTERED';
        dyingGaspSent = true;
        failureReason = 'Power outage (Dying Gasp received)';
        this.addAlarm('warn', 'DYING_GASP', `${onu.label} sent Dying Gasp (power lost)`, onu.id);
      } else if (this.port.splitterFailed) {
        gponState = 'O1';
        eponState = 'DEREGISTERED';
        los = true;
        failureReason = 'Splitter failure (total ODN loss)';
        this.addAlarm('critical', 'SPLITTER_FAIL', `${onu.label} LOS due to splitter failure`, onu.id);
      } else if (onu.path.fiberCut) {
        gponState = 'O6';
        eponState = 'DEREGISTERED';
        los = true;
        failureReason = 'LOS (fiber cut on drop/feeder)';
        this.addAlarm('critical', 'LOS', `${onu.label} optical LOS (Rx ${budget.estimatedRxDbm} dBm)`, onu.id);
      } else if (onu.path.txWavelengthNm !== this.port.upstreamWavelengthNm) {
        gponState = 'O2';
        eponState = 'DISCOVERING';
        failureReason = `Wrong upstream wavelength (${onu.path.txWavelengthNm} nm != ${this.port.upstreamWavelengthNm} nm)`;
        this.addAlarm('critical', 'WAVELENGTH_MISMATCH', `${onu.label} blocked: ${failureReason}`, onu.id);
      } else if (totalKm > this.port.maxDistanceKm) {
        gponState = 'O4';
        eponState = 'WAIT_GATE';
        failureReason = `Distance exceeded (${totalKm} km > ${this.port.maxDistanceKm} km logical limit)`;
        this.addAlarm('warn', 'DIST_EXCEEDED', `${onu.label} ranging failed: ${failureReason}`, onu.id);
      } else if (budget.estimatedRxDbm < this.port.rxSensitivityDbm) {
        gponState = 'O6';
        eponState = 'DEREGISTERED';
        los = true;
        failureReason = `Rx power too low (${budget.estimatedRxDbm} dBm < ${this.port.rxSensitivityDbm} dBm)`;
        bipErrors = 48;
        fecUncorrected = 12;
        this.addAlarm('critical', 'RX_LOW', `${onu.label} ${failureReason}`, onu.id);
      } else if (budget.estimatedRxDbm > this.port.overloadDbm) {
        gponState = 'O6';
        eponState = 'DENIED';
        failureReason = `Rx optical overload (${budget.estimatedRxDbm} dBm > ${this.port.overloadDbm} dBm)`;
        bipErrors = 25;
        this.addAlarm('critical', 'RX_HIGH', `${onu.label} ${failureReason}`, onu.id);
      } else if (onu.blacklisted) {
        gponState = 'O7';
        eponState = 'DENIED';
        failureReason = 'ONU blacklisted (emergency stop O7)';
        this.addAlarm('warn', 'AUTH_FAIL', `${onu.label} rejected: blacklisted`, onu.id);
      } else if (prevSerialOwner) {
        gponState = 'O3';
        eponState = 'DENIED';
        failureReason = `Duplicate serial ${onu.serialNumber} (conflicts with ${prevSerialOwner})`;
        this.addAlarm('critical', 'DUP_SERIAL', `${onu.label} ${failureReason}`, onu.id);
      } else if (!onu.whitelisted || (this.port.provisionMode === 'manual-confirm' && !onu.confirmed)) {
        gponState = 'O3';
        eponState = 'REGISTERING';
        failureReason = !onu.whitelisted ? 'Not whitelisted on OLT' : 'Awaiting manual confirm (auto-find)';
        this.addAlarm('warn', 'AUTH_FAIL', `${onu.label} ${failureReason}`, onu.id);
      } else if (index > this.port.maxOnus) {
        gponState = 'O3';
        eponState = 'DENIED';
        failureReason = `PON port ONU capacity exceeded (max ${this.port.maxOnus})`;
      } else if (rogueOnu) {
        if (onu.id === rogueOnu.id) {
          gponState = 'O7';
          eponState = 'DENIED';
          failureReason = 'Rogue ONU laser active — forced emergency stop (O7)';
        } else {
          gponState = 'O6';
          eponState = 'DEREGISTERED';
          failureReason = `Upstream disturbed by rogue ONU ${rogueOnu.label}`;
          bipErrors = 120;
          fecUncorrected = 35;
          this.addAlarm('critical', 'LOF', `${onu.label} LOF/collision caused by rogue ONU`, onu.id);
        }
      } else {
        gponState = 'O5';
        eponState = 'REGISTERED';
        online = true;
        if (budget.status === 'WARN' || budget.marginDb < 3) {
          rxLowWarn = true;
          bipErrors = 6;
          fecCorrected = 42;
          this.addAlarm('warn', 'RX_LOW', `${onu.label} thin margin (${budget.marginDb} dB)`, onu.id);
        } else {
          fecCorrected = 2;
        }
        activeForDba.push({ onuId: onu.id, requestedMbps: onu.requestedUpstreamMbps, profile: dbaProf });
      }

      const prev = this.lastStates.get(onu.id);
      if (online && prev && !prev.online) {
        this.addAlarm('info', 'ONU_ONLINE', `${onu.label} came online (O5, ${totalKm} km)`, onu.id);
      } else if (!online && prev && prev.online && !dyingGaspSent) {
        this.addAlarm('warn', 'ONU_OFFLINE', `${onu.label} went offline: ${failureReason ?? 'unknown'}`, onu.id);
      }

      const state: OnuRuntimeState = {
        onuId: onu.id,
        label: onu.label,
        serialNumber: onu.serialNumber,
        gponState,
        eponState,
        online,
        distanceKm: totalKm,
        rttUs,
        rxPowerDbm: onu.poweredOn && !onu.path.fiberCut && !this.port.splitterFailed ? budget.estimatedRxDbm : -40,
        txPowerDbm: onu.poweredOn ? 2.5 : -40,
        marginDb: onu.poweredOn ? budget.marginDb : -12,
        opticalStatus: online ? (rxLowWarn ? 'WARN' : 'PASS') : 'FAIL',
        failureReason,
        registrationTimeMs: online ? Math.round(220 + this.port.discoveryWindowMs + totalKm * 15) : 0,
        allocatedUpstreamMbps: 0,
        requestedUpstreamMbps: onu.requestedUpstreamMbps,
        userVlan: svc.userVlan,
        uplinkVlan: svc.oltTrunkVlan,
        pppoeStatus: onu.mode === 'route-hgu' ? (online && onu.pppoeUser ? 'connected' : 'disconnected') : 'n/a',
        voipStatus: svc.voipEnabled && onu.voipActive && online ? 'idle' : 'disabled',
        bipErrors,
        fecCorrected,
        fecUncorrected,
        dyingGaspSent,
        leds: buildOnuLeds(onu, { online, los, rogueBlocked: Boolean(rogueOnu), rxLowWarn }),
        source: 'simulated',
      };
      states.push(state);
    }

    const dba = runDbaScheduler(this.port.upstreamCapacityMbps, activeForDba);
    if (dba.congested) {
      this.addAlarm('warn', 'DBA_CONGESTION', `Upstream DBA congested (${dba.totalRequestedMbps}/${dba.ponCapacityMbps} Mbps, ratio ${dba.contentionRatio}x)`);
    }

    for (const s of states) {
      s.allocatedUpstreamMbps = dba.perOnuMbps[s.onuId] ?? 0;
      this.lastStates.set(s.onuId, s);
    }
    this.lastDba = dba;

    const dropColors: Record<string, string> = {};
    for (const s of states) {
      dropColors[s.onuId] = s.online
        ? s.opticalStatus === 'WARN'
          ? '#FBBF24'
          : '#34D399'
        : rogueOnu
          ? '#C084FC'
          : '#F87171';
    }

    const fiberVisual: PonFiberPathVisual = {
      feederStatus: rogueOnu ? 'rogue' : this.port.splitterFailed || !this.port.adminEnabled ? 'fail' : states.some((s) => s.opticalStatus === 'WARN') ? 'warn' : 'ok',
      feederColor: rogueOnu ? '#C084FC' : this.port.splitterFailed || !this.port.adminEnabled ? '#F87171' : '#22D3EE',
      splitterStatus: this.port.splitterFailed ? 'fail' : 'ok',
      dropColors,
    };

    return { states, dba, fiberVisual };
  }

  /** Apply any of the 10 injectable scenarios (plus healthy reset) */
  applyScenario(kind: PonScenarioKind): { states: OnuRuntimeState[]; dba: DbaScheduleSummary; fiberVisual: PonFiberPathVisual } {
    // Reset to clean baseline first
    this.port.adminEnabled = true;
    this.port.splitterFailed = false;
    this.port.splitterRatio = 32;
    this.port.provisionMode = 'auto-find';
    this.onus.clear();
    this.seedDefaultOnus();

    const o1 = this.onus.get('onu-1')!;
    const o2 = this.onus.get('onu-2')!;
    const o3 = this.onus.get('onu-3')!;

    switch (kind) {
      case 'los-fiber-cut':
        o2.path.fiberCut = true;
        break;
      case 'low-rx-dirty':
        this.port.splitterRatio = 64;
        o2.path.extraPenaltyDb = 8.5; // dirty ferrule + macro-bend + poor splice
        break;
      case 'rogue-onu':
        o1.rogueLaserActive = true;
        break;
      case 'unauthorized-onu':
        o3.whitelisted = false;
        this.port.provisionMode = 'manual-confirm';
        o3.confirmed = false;
        break;
      case 'duplicate-serial':
        o2.serialNumber = o1.serialNumber;
        break;
      case 'distance-exceeded':
        o3.path.feederKm = 18;
        o3.path.dropKm = 4.5; // 22.5 km > 20 km logical limit
        break;
      case 'power-outage-dying-gasp':
        o1.poweredOn = false;
        break;
      case 'splitter-failure':
        this.port.splitterFailed = true;
        break;
      case 'upstream-congestion-dba':
        o1.requestedUpstreamMbps = 600;
        o2.requestedUpstreamMbps = 500;
        o3.requestedUpstreamMbps = 700; // 1800 Mbps > 1244 Mbps GPON capacity
        break;
      case 'wrong-wavelength':
        o2.path.txWavelengthNm = this.port.upstreamWavelengthNm === 1310 ? 1270 : 1310;
        break;
      case 'healthy':
        break;
    }

    return this.evaluate();
  }

  /** Generate realistic OLT CLI output */
  getOltCliOutput(): string[] {
    const header =
      this.port.tech === 'epon'
        ? `OLT# show epon active-onu ${this.port.id}`
        : `OLT# display ont info ${this.port.id} all`;
    const lines = [
      header,
      `PORT=${this.port.id}  TECH=${this.port.tech.toUpperCase()}  CLASS=${this.port.ponClass}  TX=${this.port.txPowerDbm}dBm  SPLIT=1:${this.port.splitterRatio}  TRUNK_VLANS=${this.port.uplinkVlanTrunk.join(',')}`,
      'ID     SERIAL/MAC     STATE     RX(dBm)  DIST(km)  DBA(Mbps)  BIP   REASON',
    ];
    for (const s of this.lastStates.values()) {
      const st = this.port.tech === 'epon' ? s.eponState : s.gponState;
      lines.push(
        `${s.onuId.padEnd(6)} ${s.serialNumber.slice(0, 12).padEnd(14)} ${st.padEnd(9)} ${String(s.rxPowerDbm).padStart(6)}   ${String(s.distanceKm).padStart(5)}     ${String(s.allocatedUpstreamMbps).padStart(6)}     ${String(s.bipErrors).padStart(3)}   ${s.failureReason ?? 'OK'}`,
      );
    }
    return lines;
  }
}

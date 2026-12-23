import { describe, expect, it } from 'vitest';
import {
  AaaServer,
  CdnEdgeNode,
  FIVE_G_LOGICAL_INTERFACES,
  SdnController,
  computeWifiRssiDbm,
  detectChannelOverlap,
  evaluateClientRoaming,
  evaluateCrossDeviceFiberFault,
  evaluatePduPower,
  evaluateRackCooling,
  evaluateUpfUserPlane,
  filterCapturedPackets,
  generateOtdrTrace,
  getApPoeDrawW,
  measureOpm,
  readFiberIdentifier,
  readOlsOutput,
  runCableTester,
  runVflCheck,
  stepUpsState,
  stepWlcAdoption,
  type AccessPointState,
  type UpsState,
  type WifiClientState,
} from '../devices';

describe('Phase SIM-5 — AP/WLC Wireless, Instruments, Power/Cooling & Service Nodes', () => {
  it('models Wi-Fi RSSI by distance, PoE draw, WLC adoption, roaming, and channel overlap warnings', () => {
    const rNear = computeWifiRssiDbm({ txPowerDbm: 20, distanceMeters: 3, band: '2.4GHz' });
    const rFar = computeWifiRssiDbm({ txPowerDbm: 20, distanceMeters: 25, band: '2.4GHz', walls: 2 });
    expect(rNear).toBeGreaterThan(rFar);
    expect(getApPoeDrawW('802.3at', 10)).toBeGreaterThan(getApPoeDrawW('802.3af', 2));

    let ap1: AccessPointState = {
      id: 'ap1', name: 'AP-1', ssid: 'Corp', security: 'wpa3-sae', band: '2.4GHz',
      channel: 1, txPowerDbm: 20, maxClients: 64, poeClass: '802.3at', poeDrawW: 16,
      poweredOn: true, adoptionState: 'discovered', xMeters: 0, yMeters: 0, connectedClients: [],
    };
    ap1 = stepWlcAdoption(ap1, true);
    expect(ap1.adoptionState).toBe('adopting');
    ap1 = stepWlcAdoption(ap1, true);
    expect(ap1.adoptionState).toBe('adopted');
    ap1 = stepWlcAdoption(ap1, true);
    expect(ap1.adoptionState).toBe('online');

    const ap2: AccessPointState = { ...ap1, id: 'ap2', name: 'AP-2', channel: 3, xMeters: 20 };
    const overlaps = detectChannelOverlap([ap1, ap2]);
    expect(overlaps.length).toBe(1);
    expect(overlaps[0].severity).toBe('critical'); // ch 1 vs ch 3 overlaps

    const client: WifiClientState = { id: 'c1', name: 'Laptop', xMeters: 18, yMeters: 0, associatedApId: 'ap1', rssiDbm: -75, roamCount: 0 };
    const roamed = evaluateClientRoaming(client, [ap1, ap2]);
    expect(roamed.roamed).toBe(true);
    expect(roamed.client.associatedApId).toBe('ap2');
    expect(roamed.client.roamCount).toBe(1);
  });

  it('produces accurate OPM, OTDR, OLS, VFL, Fiber Identifier, Cable Tester, and Protocol Analyzer readings', () => {
    const opm = measureOpm({
      sourceTxDbm: 3, fiberLengthKm: 2, splitterLossDb: 17.2,
      connectorCount: 4, spliceCount: 4, extraPenaltyDb: 0, wavelengthNm: 1490,
    });
    expect(opm.status).toBe('ok');
    expect(opm.powerDbm).toBeCloseTo(-16.3, 1);

    const otdr = generateOtdrTrace({
      wavelengthNm: 1310, totalLengthKm: 3,
      events: [{ distanceKm: 1.5, kind: 'dirty-connector', lossDb: 3.5, reflectanceDb: -28, label: 'Dirty ferrule' }],
    });
    expect(otdr.events[0].kind).toBe('dirty-connector');
    expect(otdr.points.length).toBeGreaterThan(20);

    expect(readOlsOutput(true, 1550, '270Hz').active).toBe(true);
    expect(runVflCheck(true, true, 1200).visibleFaultDetected).toBe(true);
    expect(runVflCheck(true, true, 8000).visibleFaultDetected).toBe(false);
    expect(readFiberIdentifier({ rxPowerDbm: -19, direction: 'left-to-right', tone: '1kHz' }).liveSignal).toBe(true);
    expect(runCableTester('open-pair', 35).maxSpeedLabel).toBe('100BASE-TX');
    expect(runCableTester('pass', 35).maxSpeedLabel).toBe('1000BASE-T');

    const filtered = filterCapturedPackets(
      [
        { no: 1, timeMs: 1, src: '1.1.1.1', dst: '2.2.2.2', proto: 'DNS', bytes: 64, info: 'q' },
        { no: 2, timeMs: 2, src: '1.1.1.1', dst: '2.2.2.2', proto: 'PPPoE', bytes: 64, info: 'PADI' },
      ],
      'PPPoE',
    );
    expect(filtered).toHaveLength(1);
  });

  it('cascades PDU outlets, trips on overload, counts down UPS runtime, and raises fan/thermal alarms', () => {
    const pduOk = evaluatePduPower(
      [
        { outletId: '1', label: 'R1', on: true, connectedDeviceId: 'r1', loadWatts: 100 },
        { outletId: '2', label: 'OLT', on: false, connectedDeviceId: 'olt', loadWatts: 200 },
      ],
      500,
    );
    expect(pduOk.poweredDevices.r1).toBe(true);
    expect(pduOk.poweredDevices.olt).toBe(false);

    const pduTrip = evaluatePduPower(
      [{ outletId: '1', label: 'Heavy', on: true, connectedDeviceId: 'srv', loadWatts: 600 }],
      500,
    );
    expect(pduTrip.breakerTripped).toBe(true);
    expect(pduTrip.poweredDevices.srv).toBe(false);

    const ups0: UpsState = {
      mainsPresent: false, capacityWatts: 2000, batteryWh: 1000,
      batteryChargePct: 100, efficiency: 0.9, loadWatts: 450,
      runtimeMinutesEstimate: 0, status: 'on-battery', source: 'simulated',
    };
    const ups1 = stepUpsState(ups0, 3600); // 1 hour drain at 500W effective -> ~50% left
    expect(ups1.batteryChargePct).toBeCloseTo(50, 0);
    expect(ups1.runtimeMinutesEstimate).toBeCloseTo(60, 0);

    const hot = evaluateRackCooling({ currentTempC: 54, ambientTempC: 25, loadPct: 90, totalFans: 4, failedFans: 4, deltaSec: 60 });
    expect(hot.alarm === 'critical' || hot.alarm === 'shutdown').toBe(true);
  });

  it('runs AAA, CDN cache hit/miss, SDN flow pushes, and 5G Core VNF logical overlays', () => {
    const aaa = new AaaServer();
    aaa.addUser({ username: 'admin', password: 'pw', role: 'admin' });
    expect(aaa.authenticate('admin', 'pw', 'TACACS+', 100).privilegeLevel).toBe(15);
    expect(aaa.authenticate('admin', 'bad', 'RADIUS', 200).accepted).toBe(false);

    const cdn = new CdnEdgeNode();
    const m = cdn.request('/asset/1.ts');
    const h = cdn.request('/asset/1.ts');
    expect(m.cacheStatus).toBe('MISS');
    expect(h.cacheStatus).toBe('HIT');
    expect(h.latencyMs).toBeLessThan(m.latencyMs);

    const sdn = new SdnController();
    sdn.pushFlow({ id: 'f1', switchId: 'sw1', matchVlan: 100, outPort: 'sfp1', action: 'forward' });
    expect(sdn.getSwitchFlows('sw1')).toHaveLength(1);

    expect(FIVE_G_LOGICAL_INTERFACES.map((i) => i.id)).toEqual(['N2', 'N3', 'N4', 'N6']);
    const upf = evaluateUpfUserPlane({ subscriberIp: '10.60.0.5', dstIp: '8.8.8.8', sessionEstablished: true, upfOnline: true });
    expect(upf.forwarded).toBe(true);
    expect(upf.path).toContain('UPF');
  });

  it('keeps ONE dirty-connector fault 100% consistent across OPM, OTDR, DDM, ONU Rx, OLT log, LED, and traffic', () => {
    const clean = evaluateCrossDeviceFiberFault({ feederKm: 2.5, dropKm: 0.8, splitterLossDb: 17.2, dirtyConnectorDb: 0 });
    expect(clean.onuState).toBe('O5');
    expect(clean.ledLosColor).toBe('off');
    expect(clean.trafficForwarding).toBe(true);

    // Severe dirty connector (+12 dB) pushes Rx below sensitivity (-27 dBm)
    const dirty = evaluateCrossDeviceFiberFault({ feederKm: 2.5, dropKm: 0.8, splitterLossDb: 17.2, dirtyConnectorDb: 12, dirtyAtKm: 2.65 });
    expect(dirty.opm.powerDbm).toBe(dirty.onuRxDbm);
    expect(dirty.ddmRxDbm).toBe(dirty.onuRxDbm);
    expect(dirty.ddmLowAlarm).toBe(true);
    expect(dirty.otdr.events.some((e) => e.kind === 'dirty-connector' && e.distanceKm === 2.65)).toBe(true);
    expect(dirty.onuState).toBe('O6');
    expect(dirty.oltAlarm).toContain('RX_LOW');
    expect(dirty.ledLosColor).toBe('red');
    expect(dirty.ledPonColor).toBe('off');
    expect(dirty.trafficForwarding).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { PonSimulator, runDbaScheduler } from '../pon';

describe('Phase SIM-3 — Full PON Behavior (GPON / EPON / XGS-PON)', () => {
  it('progresses GPON ONU step-by-step through O1 -> O2 -> O3 -> O4 -> O5 with ranging RTT', () => {
    const sim = new PonSimulator('gpon');
    const steps = sim.simulateRegistrationSteps('onu-1');
    expect(steps.map((s) => s.stage)).toEqual(['O1', 'O2', 'O3', 'O4', 'O5']);
    expect(steps[4].elapsedMs).toBeGreaterThan(steps[0].elapsedMs);

    const { states, fiberVisual } = sim.evaluate();
    expect(states.every((s) => s.online && s.gponState === 'O5')).toBe(true);
    expect(states[0].rttUs).toBeGreaterThan(0);
    expect(states[0].leds.POWER.color).toBe('green');
    expect(states[0].leds.PON.color).toBe('green');
    expect(states[0].leds.LOS.color).toBe('off');
    expect(states[0].pppoeStatus).toBe('connected');
    expect(states[1].pppoeStatus).toBe('n/a'); // bridge mode
    expect(fiberVisual.feederStatus).toBe('ok');
  });

  it('supports EPON MPCP and XGS-PON wavelengths (1577/1270 nm) and capacity limits', () => {
    const sim = new PonSimulator('epon');
    expect(sim.port.maxOnus).toBe(64);
    expect(sim.evaluate().states.every((s) => s.eponState === 'REGISTERED')).toBe(true);
    expect(sim.getOltCliOutput()[0]).toContain('show epon active-onu');

    sim.setTech('xgs-pon');
    expect(sim.port.downstreamWavelengthNm).toBe(1577);
    expect(sim.port.upstreamWavelengthNm).toBe(1270);
    expect(sim.port.upstreamCapacityMbps).toBe(9953);
    expect(sim.evaluate().states.every((s) => s.online)).toBe(true);
  });

  it('handles OLT port admin-disable and ONU blacklist emergency stop (O7)', () => {
    const sim = new PonSimulator('gpon');
    sim.port.adminEnabled = false;
    const off = sim.evaluate();
    expect(off.states.every((s) => !s.online && s.gponState === 'O1')).toBe(true);

    sim.port.adminEnabled = true;
    sim.onus.get('onu-2')!.blacklisted = true;
    const bl = sim.evaluate();
    const o2 = bl.states.find((s) => s.onuId === 'onu-2')!;
    expect(o2.gponState).toBe('O7');
    expect(o2.eponState).toBe('DENIED');
    expect(o2.failureReason).toContain('blacklisted');
  });

  it('Scenario 1: LOS (fiber cut) sets O6, red blinking LOS LED, fiber color red, and logs LOS', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('los-fiber-cut');
    const o2 = res.states.find((s) => s.onuId === 'onu-2')!;
    expect(o2.online).toBe(false);
    expect(o2.gponState).toBe('O6');
    expect(o2.leds.LOS.color).toBe('red');
    expect(o2.leds.LOS.blink).toBe('fast');
    expect(res.fiberVisual.dropColors['onu-2']).toBe('#F87171');
    expect(sim.alarms.some((a) => a.code === 'LOS')).toBe(true);
  });

  it('Scenario 2: Low Rx (1:64 splitter + dirty connector) triggers low-margin / RX_LOW and BIP/FEC errors', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('low-rx-dirty');
    const o2 = res.states.find((s) => s.onuId === 'onu-2')!;
    expect(o2.online).toBe(false);
    expect(o2.gponState).toBe('O6');
    expect(o2.bipErrors).toBeGreaterThan(0);
    expect(o2.fecUncorrected).toBeGreaterThan(0);
    expect(sim.alarms.some((a) => a.code === 'RX_LOW')).toBe(true);
  });

  it('Scenario 3: Rogue ONU laser disturbs the entire PON port (rogue O7, peers O6/LOF)', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('rogue-onu');
    expect(res.states.find((s) => s.onuId === 'onu-1')?.gponState).toBe('O7');
    expect(res.states.find((s) => s.onuId === 'onu-2')?.gponState).toBe('O6');
    expect(res.states.find((s) => s.onuId === 'onu-3')?.online).toBe(false);
    expect(res.fiberVisual.feederStatus).toBe('rogue');
    expect(sim.alarms.some((a) => a.code === 'ROGUE_ONU')).toBe(true);
  });

  it('Scenario 4: Unauthorized ONU stops at O3 awaiting manual confirm / whitelist', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('unauthorized-onu');
    const o3 = res.states.find((s) => s.onuId === 'onu-3')!;
    expect(o3.gponState).toBe('O3');
    expect(o3.online).toBe(false);
    expect(o3.failureReason).toContain('Not whitelisted');
  });

  it('Scenario 5: Duplicate serial blocks conflicting ONU at O3 and raises DUP_SERIAL', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('duplicate-serial');
    const o2 = res.states.find((s) => s.onuId === 'onu-2')!;
    expect(o2.gponState).toBe('O3');
    expect(o2.failureReason).toContain('Duplicate serial');
    expect(sim.alarms.some((a) => a.code === 'DUP_SERIAL')).toBe(true);
  });

  it('Scenario 6: Distance > 20 km fails ranging at O4 and raises DIST_EXCEEDED', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('distance-exceeded');
    const o3 = res.states.find((s) => s.onuId === 'onu-3')!;
    expect(o3.distanceKm).toBeGreaterThan(20);
    expect(o3.gponState).toBe('O4');
    expect(o3.failureReason).toContain('Distance exceeded');
    expect(sim.alarms.some((a) => a.code === 'DIST_EXCEEDED')).toBe(true);
  });

  it('Scenario 7: Power outage sends Dying Gasp and turns POWER/PON/LOS LEDs off', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('power-outage-dying-gasp');
    const o1 = res.states.find((s) => s.onuId === 'onu-1')!;
    expect(o1.dyingGaspSent).toBe(true);
    expect(o1.leds.POWER.color).toBe('off');
    expect(o1.leds.PON.color).toBe('off');
    expect(sim.alarms.some((a) => a.code === 'DYING_GASP')).toBe(true);
  });

  it('Scenario 8: Splitter failure knocks down all ONUs and marks splitter failed', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('splitter-failure');
    expect(res.fiberVisual.splitterStatus).toBe('fail');
    expect(res.states.every((s) => !s.online)).toBe(true);
    expect(sim.alarms.some((a) => a.code === 'SPLITTER_FAIL')).toBe(true);
  });

  it('Scenario 9: Upstream DBA congestion enforces fixed -> assured -> max sharing', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('upstream-congestion-dba');
    expect(res.dba.congested).toBe(true);
    expect(res.dba.totalAllocatedMbps).toBeLessThanOrEqual(res.dba.ponCapacityMbps);
    expect(sim.alarms.some((a) => a.code === 'DBA_CONGESTION')).toBe(true);

    // Direct scheduler verification: fixed always honored before assured/max
    const direct = runDbaScheduler(100, [
      { onuId: 'a', requestedMbps: 80, profile: { id: 'p1', name: 'VIP', fixedMbps: 50, assuredMbps: 60, maxMbps: 100 } },
      { onuId: 'b', requestedMbps: 80, profile: { id: 'p2', name: 'STD', fixedMbps: 10, assuredMbps: 40, maxMbps: 100 } },
    ]);
    expect(direct.congested).toBe(true);
    expect(direct.perOnuMbps.a).toBeGreaterThanOrEqual(50);
    expect(direct.perOnuMbps.b).toBeGreaterThanOrEqual(10);
  });

  it('Scenario 10: Wrong upstream wavelength stops ONU at O2 and raises WAVELENGTH_MISMATCH', () => {
    const sim = new PonSimulator('gpon');
    const res = sim.applyScenario('wrong-wavelength');
    const o2 = res.states.find((s) => s.onuId === 'onu-2')!;
    expect(o2.gponState).toBe('O2');
    expect(o2.failureReason).toContain('Wrong upstream wavelength');
    expect(sim.alarms.some((a) => a.code === 'WAVELENGTH_MISMATCH')).toBe(true);
  });

  it('updates OLT CLI output live with ONU states, Rx dBm, distance, DBA, and failure reason', () => {
    const sim = new PonSimulator('gpon');
    sim.applyScenario('los-fiber-cut');
    const cli = sim.getOltCliOutput().join('\n');
    expect(cli).toContain('display ont info gpon0/1 all');
    expect(cli).toContain('O6');
    expect(cli).toContain('LOS (fiber cut');
  });
});

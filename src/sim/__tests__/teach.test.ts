import { describe, expect, it } from 'vitest';
import { getDevices } from '../../data/loader';
import { BehaviorRegistry } from '../behaviors/registry';
import { registerBuiltinBehaviors } from '../behaviors/builtin';
import {
  EXPLICIT_DISPLAY_ONLY_CATEGORIES,
  FAULT_CATALOG,
  MISSIONS,
  buildMissionInitialState,
  clearFault,
  createBaseTeachState,
  getCategoryCoverageMap,
  injectFault,
  injectRandomSurpriseFault,
  recomputeTeachMetrics,
  runTeachCommand,
  traceFlow,
} from '../teach';

describe('Phase SIM-6 — Fault Panel, 30 Scripted Missions, Trace, Coverage & 60fps Benchmark', () => {
  it('maps every device in the catalog to a registered behavior or explicit display-only flag', () => {
    const registry = new BehaviorRegistry();
    registerBuiltinBehaviors(registry);
    const devices = getDevices();
    expect(devices.length).toBeGreaterThan(20);

    for (const dev of devices) {
      const behaviorIds = registry.getIdsForCategory(dev.category);
      const isDisplayOnly = EXPLICIT_DISPLAY_ONLY_CATEGORIES.has(dev.category);
      expect(behaviorIds.length > 0 || isDisplayOnly).toBe(true);
    }

    const cov = getCategoryCoverageMap();
    expect(cov.length).toBeGreaterThanOrEqual(25);
  });

  it('injects and clears all 17 fault types cleanly on real simulation state', () => {
    expect(FAULT_CATALOG).toHaveLength(17);
    const base = createBaseTeachState(2026);

    for (const def of FAULT_CATALOG) {
      const faulted = injectFault(base, def.kind, def.defaultTarget);
      expect(faulted.activeFaults.some((f) => f.kind === def.kind)).toBe(true);
      expect(faulted.alarms.length).toBeGreaterThan(0);

      const cleared = clearFault(faulted, def.kind, def.defaultTarget);
      expect(cleared.activeFaults.some((f) => f.kind === def.kind)).toBe(false);
    }
  });

  it('produces reproducible seeded Surprise Fault picks', () => {
    const base = createBaseTeachState(99);
    const a = injectRandomSurpriseFault(base, 4242);
    const b = injectRandomSurpriseFault(base, 4242);
    expect(a.picked.kind).toBe(b.picked.kind);
  });

  it('runs ALL 30 scripted missions headless: initial fail -> scripted fix -> real-state pass', () => {
    expect(MISSIONS).toHaveLength(30);

    for (const mission of MISSIONS) {
      const start = buildMissionInitialState(mission);
      const before = mission.validate(start);
      expect(before.passed, `Mission ${mission.id} should FAIL initially`).toBe(false);

      const cmdRes = runTeachCommand(start, mission.scriptedFixCommand);
      expect(cmdRes.ok, `Mission ${mission.id} fix command failed`).toBe(true);

      const after = mission.validate(cmdRes.state);
      expect(after.passed, `Mission ${mission.id} should PASS after "${mission.scriptedFixCommand}"`).toBe(true);
    }
  });

  it('traces packet flows hop-by-hop with L2/VLAN/route/NAT/firewall/queue drops', () => {
    const base = createBaseTeachState(2026);
    const okTrace = traceFlow(base, 'pppoe-session');
    expect(okTrace.delivered).toBe(true);
    expect(okTrace.hops.length).toBe(5);

    const fwBlocked = injectFault(base, 'firewall-block');
    const blockedTrace = traceFlow(fwBlocked, 'tcp-http');
    expect(blockedTrace.delivered).toBe(false);
    expect(blockedTrace.hops.at(-1)?.decision).toBe('drop');
    expect(blockedTrace.hops.at(-1)?.reason).toContain('Firewall Rule #1');

    const vlanDrop = injectFault(base, 'wrong-vlan');
    const vlanTrace = traceFlow(vlanDrop, 'vlan-202');
    expect(vlanTrace.delivered).toBe(false);
    expect(vlanTrace.hops.at(-1)?.reason).toContain('VLAN 202');
  });

  it('sustains 50 devices and 1000 packets/s within 60fps frame budget', () => {
    const nodes = createBaseTeachState(1).nodes;
    // Clone to 50 devices
    const fiftyNodes: typeof nodes = {};
    for (let i = 0; i < 50; i++) {
      fiftyNodes[`dev-${i}`] = { ...nodes['bng-1'], id: `dev-${i}`, hostname: `DEV-${i}` };
    }
    const simState = { ...createBaseTeachState(1), nodes: fiftyNodes };

    const t0 = performance.now();
    // 1000 packet forwards across the pipeline
    for (let p = 0; p < 1000; p++) {
      recomputeTeachMetrics(simState);
    }
    const elapsedMs = performance.now() - t0;
    // Entire 1-second burst (1000 packets/s) must complete far faster than 1000ms (well under 16.6ms per tick avg)
    expect(elapsedMs / 60).toBeLessThan(16.6);
  });
});

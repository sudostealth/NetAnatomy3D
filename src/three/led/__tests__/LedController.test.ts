import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { evaluateLedPattern, evaluateLedState } from '../LedController';
import {
  ALL_LED_SCENARIOS,
  inferLedRole,
  mapCategoryToLedDeviceType,
  normalizeBaseLedColor,
  resolveLedBehavior,
} from '../scenarioMatrix';

function countRisingEdges(pattern: 'slow' | 'fast' | 'double-flash', durationMs: number, stepMs = 1): number {
  let prev = evaluateLedPattern(pattern, 0).on;
  let rises = 0;
  for (let t = stepMs; t <= durationMs; t += stepMs) {
    const curr = evaluateLedPattern(pattern, t).on;
    if (curr && !prev) rises++;
    prev = curr;
  }
  return rises;
}

describe('LedController time-based timing accuracy (<= 5% tolerance)', () => {
  it('blinks slow pattern at exactly 1 Hz over 10 seconds', () => {
    const rises = countRisingEdges('slow', 10_000, 5);
    expect(rises).toBeGreaterThanOrEqual(9);
    expect(rises).toBeLessThanOrEqual(11);
    expect(Math.abs(rises - 10) / 10).toBeLessThanOrEqual(0.05);
  });

  it('blinks fast pattern at exactly 4 Hz over 5 seconds', () => {
    const rises = countRisingEdges('fast', 5_000, 5);
    expect(Math.abs(rises - 20) / 20).toBeLessThanOrEqual(0.05);
  });

  it('produces double-flash pulses at 2 flashes per 1000 ms cycle', () => {
    const rises = countRisingEdges('double-flash', 5_000, 5);
    expect(rises).toBe(10);
  });

  it('oscillates breathing pattern smoothly between 0.12 and 1.0', () => {
    const samples = Array.from({ length: 48 }, (_, i) =>
      evaluateLedPattern('breathing', i * 50).intensity,
    );
    const min = Math.min(...samples);
    const max = Math.max(...samples);
    expect(min).toBeGreaterThanOrEqual(0.11);
    expect(min).toBeLessThanOrEqual(0.15);
    expect(max).toBeGreaterThanOrEqual(0.98);
    expect(max).toBeLessThanOrEqual(1.0);
  });

  it('scales random activity duty cycle monotonically with traffic load', () => {
    const calcDuty = (trafficLoad: number) => {
      let onCount = 0;
      const total = 400;
      for (let i = 0; i < total; i++) {
        if (evaluateLedPattern('random', i * 60, { seed: 42, trafficLoad }).on) onCount++;
      }
      return onCount / total;
    };
    const low = calcDuty(0.1);
    const high = calcDuty(0.95);
    expect(high).toBeGreaterThan(low);
  });

  it('runs timed booting cascade sequence regardless of FPS', () => {
    const spec = resolveLedBehavior('router', 'sys', 'booting', 'green', true, false);
    const early = evaluateLedState(spec, 100, 'booting', 0, { roleIndex: 2 });
    const mid = evaluateLedState(spec, 800, 'booting', 0, { roleIndex: 2 });
    const ready = evaluateLedState(spec, 5000, 'booting', 0, { roleIndex: 2 });
    expect(early.on).toBe(false);
    expect(mid.pattern).toBe('fast');
    expect(ready.pattern).toBe('solid');
  });

  it('gives HDR emissive intensity 3.2..6.0 when ON and 0 when OFF', () => {
    const solidSpec = resolveLedBehavior('olt', 'pwr', 'normal', 'green', true, true);
    const onEval = evaluateLedState(solidSpec, 100, 'normal', 0);
    expect(onEval.emissiveIntensity).toBeGreaterThanOrEqual(3);
    expect(onEval.emissiveIntensity).toBeLessThanOrEqual(6);

    const offSpec = resolveLedBehavior('olt', 'pwr', 'normal', 'green', false, true);
    const offEval = evaluateLedState(offSpec, 100, 'normal', 0);
    expect(offEval.emissiveIntensity).toBe(0);
  });
});

describe('Reference JSON LED coverage across all 11 scenarios', () => {
  it('resolves valid behavior for every LED in every reference device across every scenario', () => {
    const refDir = path.resolve(process.cwd(), 'src/data/reference');
    const files = fs.readdirSync(refDir).filter((f) => f.endsWith('.json') && !f.endsWith('.parts.json'));
    let ledCount = 0;

    for (const file of files) {
      const ref = JSON.parse(fs.readFileSync(path.join(refDir, file), 'utf-8'));
      const devType = mapCategoryToLedDeviceType(
        file.includes('olt') || file.includes('v1600') || file.includes('c320') || file.includes('ma5608')
          ? 'olt'
          : file.includes('hg8') || file.includes('f6') || file.includes('v2801')
            ? 'onu'
            : file.includes('eap') || file.includes('u6')
              ? 'access-point'
              : file.includes('mc-')
                ? 'media-converter'
                : 'router',
      );

      for (const faceName of Object.keys(ref.faces ?? {})) {
        const face = ref.faces[faceName];
        for (const el of face.elements ?? []) {
          if (el.kind !== 'led') continue;
          ledCount++;
          const tokens = String(el.label || el.id)
            .split(/[·/\s]+/)
            .map((t: string) => t.trim())
            .filter(Boolean);
          const baseColor = normalizeBaseLedColor(String(el.color || 'green'));
          for (const tok of tokens.length > 0 ? tokens : ['LED']) {
            const role = inferLedRole(tok, el.id);
            for (const scenario of ALL_LED_SCENARIOS) {
              const spec = resolveLedBehavior(devType, role, scenario.id, baseColor, true, Boolean(el.verified));
              expect(spec.color).toBeTruthy();
              expect(spec.pattern).toBeTruthy();
              expect(spec.stateLabelEn.length).toBeGreaterThan(0);
              expect(spec.stateLabelBn.length).toBeGreaterThan(0);
              expect(typeof spec.documented).toBe('boolean');
            }
          }
        }
      }
    }

    expect(ledCount).toBeGreaterThan(10);
  });
});

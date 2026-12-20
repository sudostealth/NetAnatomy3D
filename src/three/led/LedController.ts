import {
  LED_COLOR_HEX,
  type LedBehaviorSpec,
  type LedEvaluation,
  type LedPattern,
  type LedScenarioId,
} from './types';

/** Deterministic integer hash for traffic-proportional random flicker */
function hashInt(n: number): number {
  let x = (n ^ 61) ^ (n >>> 16);
  x = x + (x << 3);
  x = x ^ (x >>> 4);
  x = Math.imul(x, 0x27d4eb2d);
  x = x ^ (x >>> 15);
  return (x >>> 0) / 4294967295;
}

export interface PatternSample {
  on: boolean;
  /** Normalized 0..1 intensity */
  intensity: number;
}

/**
 * Pure time-based LED pattern evaluator using milliseconds (`performance.now()`).
 * Independent of frame rate (accurate at 15 FPS, 30 FPS, 60 FPS, or 144 FPS).
 */
export function evaluateLedPattern(
  pattern: LedPattern,
  elapsedMs: number,
  options?: {
    seed?: number;
    trafficLoad?: number; // 0..1
  },
): PatternSample {
  const t = Math.max(0, elapsedMs);
  const seed = options?.seed ?? 1;
  const traffic = Math.max(0, Math.min(1, options?.trafficLoad ?? 0.5));

  switch (pattern) {
    case 'off':
      return { on: false, intensity: 0 };

    case 'solid':
      return { on: true, intensity: 1 };

    case 'slow': {
      // Exact 1 Hz square wave (1000 ms period, 50% duty)
      const phase = (t % 1000) / 1000;
      const on = phase < 0.5;
      return { on, intensity: on ? 1 : 0 };
    }

    case 'fast': {
      // Exact 4 Hz square wave (250 ms period, 50% duty)
      const phase = (t % 250) / 250;
      const on = phase < 0.5;
      return { on, intensity: on ? 1 : 0 };
    }

    case 'double-flash': {
      // 1000 ms cycle: ON [0, 80), OFF [80, 180), ON [180, 260), OFF [260, 1000)
      const phase = t % 1000;
      const on = phase < 80 || (phase >= 180 && phase < 260);
      return { on, intensity: on ? 1 : 0 };
    }

    case 'breathing': {
      // Smooth 2400 ms raised-cosine wave oscillating between 0.12 and 1.0
      const phase = (t % 2400) / 2400;
      const wave = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      const intensity = 0.12 + 0.88 * wave;
      return { on: true, intensity };
    }

    case 'random': {
      // Deterministic activity bucket flicker proportional to simulated traffic load.
      // At traffic=0 -> always solid/idle dimly lit; at traffic=1 -> rapid 55 ms bursts ~85% duty.
      if (traffic <= 0.02) {
        return { on: true, intensity: 0.72 };
      }
      const bucketMs = Math.round(130 - traffic * 75); // 130 ms (low) -> 55 ms (high)
      const bucket = Math.floor(t / bucketMs);
      const r = hashInt(bucket * 31 + seed * 997);
      const duty = 0.22 + traffic * 0.63; // 0.22 .. 0.85
      const on = r < duty;
      return { on, intensity: on ? 0.85 + 0.15 * hashInt(bucket * 17 + seed) : 0.16 };
    }
  }
}

/**
 * Computes HDR emissive intensity (3.2–6.0) when illuminated, 0 when off.
 * Designed so selective bloom (threshold ~0.9) lights ONLY the LEDs.
 */
export function computeEmissiveIntensity(sample: PatternSample, hovered = false): number {
  if (!sample.on || sample.intensity <= 0.02) return 0;
  const base = 3.2 + sample.intensity * 2.4; // 3.2 .. 5.6
  return hovered ? Math.min(6.4, base + 0.8) : base;
}

/**
 * Evaluates a single LED for the current timestamp, scenario, and traffic load.
 * Handles the timed Booting LED cascade sequence deterministically.
 */
export function evaluateLedState(
  spec: LedBehaviorSpec,
  nowMs: number,
  scenario: LedScenarioId,
  scenarioStartMs: number,
  options?: {
    seed?: number;
    trafficLoad?: number;
    hovered?: boolean;
    roleIndex?: number;
  },
): LedEvaluation {
  const seed = options?.seed ?? 1;
  const trafficLoad = options?.trafficLoad ?? 0.55;
  const hovered = options?.hovered ?? false;
  const roleIndex = options?.roleIndex ?? 0;

  let activePattern = spec.pattern;
  let activeColor = spec.color;

  // Timed POST cascade for Booting scenario
  if (scenario === 'booting' && spec.pattern !== 'off') {
    const dt = Math.max(0, nowMs - scenarioStartMs);
    const waveDelay = roleIndex * 220;
    if (dt < 4500) {
      if (dt < waveDelay) {
        activePattern = 'off';
      } else if (dt < waveDelay + 1100) {
        activePattern = 'fast';
        activeColor = 'amber';
      } else if (dt < 3800) {
        activePattern = 'slow';
        activeColor = spec.color;
      } else {
        activePattern = 'solid';
      }
    } else {
      activePattern = 'solid';
    }
  }

  const sample = evaluateLedPattern(activePattern, nowMs, {
    seed,
    trafficLoad: scenario === 'high-traffic' ? Math.max(0.85, trafficLoad) : trafficLoad,
  });

  return {
    on: sample.on,
    intensity: sample.intensity,
    emissiveIntensity: computeEmissiveIntensity(sample, hovered),
    color: activeColor,
    hex: LED_COLOR_HEX[activeColor],
    pattern: activePattern,
    stateLabelEn: spec.stateLabelEn,
    stateLabelBn: spec.stateLabelBn,
    documented: spec.documented,
  };
}

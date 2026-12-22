/**
 * Deterministic seeded PRNG (Mulberry32) with exact state capture/restore
 * so any simulation scenario replays identically for the same seed.
 */
export class SeededRng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Capture current internal 32-bit state for snapshot/restore */
  getState(): number {
    return this.state >>> 0;
  }

  /** Restore previously captured internal state */
  setState(state: number): void {
    this.state = state >>> 0;
  }

  /** Reset back to a new seed */
  reseed(seed: number): void {
    this.state = seed >>> 0;
  }

  /** Uniform float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Integer in [min, max] inclusive */
  int(min: number, max: number): number {
    if (max <= min) return min;
    return min + Math.floor(this.next() * (max - min + 1));
  }

  /** Bernoulli trial with probability p in [0, 1] */
  chance(p: number): boolean {
    if (p <= 0) return false;
    if (p >= 1) return true;
    return this.next() < p;
  }

  /** Deterministic pseudo-MAC suffix from seeded RNG */
  hexByte(): string {
    return this.int(0, 255).toString(16).padStart(2, '0');
  }
}

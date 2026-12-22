import type { SimSpeed } from './types';

export interface ScheduledTask {
  id: number;
  atMs: number;
  priority: number;
  label: string;
  run: () => void;
}

/**
 * Deterministic discrete-event scheduler with simulated clock.
 * Tie-breaking uses (atMs, priority, id) so execution order is 100% reproducible.
 */
export class SimScheduler {
  private queue: ScheduledTask[] = [];
  private nextId = 1;
  private simTimeMs = 0;
  private tickCount = 0;
  private running = false;
  private speed: SimSpeed = 1;

  getTimeMs(): number {
    return this.simTimeMs;
  }

  getTickCount(): number {
    return this.tickCount;
  }

  isRunning(): boolean {
    return this.running;
  }

  getSpeed(): SimSpeed {
    return this.speed;
  }

  getQueuedCount(): number {
    return this.queue.length;
  }

  setRunning(running: boolean): void {
    this.running = running;
  }

  setSpeed(speed: SimSpeed): void {
    this.speed = speed;
  }

  setTimeAndTick(simTimeMs: number, tickCount: number): void {
    this.simTimeMs = simTimeMs;
    this.tickCount = tickCount;
  }

  clear(): void {
    this.queue = [];
    this.nextId = 1;
  }

  /** Schedule a callback at delayMs from current simulated time */
  scheduleIn(delayMs: number, label: string, run: () => void, priority = 10): number {
    return this.scheduleAt(this.simTimeMs + Math.max(0, delayMs), label, run, priority);
  }

  /** Schedule a callback at an absolute simulated timestamp */
  scheduleAt(atMs: number, label: string, run: () => void, priority = 10): number {
    const task: ScheduledTask = {
      id: this.nextId++,
      atMs: Math.max(this.simTimeMs, atMs),
      priority,
      label,
      run,
    };
    // Insert sorted by (atMs, priority, id)
    let lo = 0;
    let hi = this.queue.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const cur = this.queue[mid];
      const cmp =
        cur.atMs !== task.atMs
          ? cur.atMs - task.atMs
          : cur.priority !== task.priority
            ? cur.priority - task.priority
            : cur.id - task.id;
      if (cmp <= 0) lo = mid + 1;
      else hi = mid;
    }
    this.queue.splice(lo, 0, task);
    return task.id;
  }

  cancel(id: number): boolean {
    const idx = this.queue.findIndex((t) => t.id === id);
    if (idx === -1) return false;
    this.queue.splice(idx, 1);
    return true;
  }

  /**
   * Process all events scheduled at or before targetTimeMs, advancing simTimeMs.
   * Caps iterations to prevent accidental infinite self-scheduling loops.
   */
  advanceTo(targetTimeMs: number, maxEvents = 5000): number {
    const target = Math.max(this.simTimeMs, targetTimeMs);
    let processed = 0;
    while (this.queue.length > 0 && this.queue[0].atMs <= target && processed < maxEvents) {
      const task = this.queue.shift()!;
      this.simTimeMs = task.atMs;
      task.run();
      processed++;
    }
    if (this.queue.length === 0 || this.queue[0].atMs > target) {
      this.simTimeMs = target;
    }
    return processed;
  }

  /** Advance simulated clock by deltaMs (scaled by current speed unless ignoreSpeed=true) */
  advanceBy(deltaMs: number, ignoreSpeed = false): number {
    const scaled = ignoreSpeed ? deltaMs : deltaMs * this.speed;
    return this.advanceTo(this.simTimeMs + Math.max(0, scaled));
  }

  /** Advance by exactly one logical tick (default 1000 ms) */
  step(stepMs = 1000): number {
    this.tickCount++;
    return this.advanceTo(this.simTimeMs + stepMs);
  }

  /** Drain exactly one next scheduled event if available */
  stepNextEvent(): boolean {
    const task = this.queue.shift();
    if (!task) return false;
    this.simTimeMs = task.atMs;
    task.run();
    return true;
  }
}

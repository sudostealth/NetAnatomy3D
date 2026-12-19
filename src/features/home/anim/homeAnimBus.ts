/**
 * Lightweight module-level event bus so Home interactions (Hero ping ripple,
 * scroll velocity) communicate with the sibling <NetworkBackdrop /> canvas
 * without coupling AppShell to Home-only React context.
 */

export type PingListener = (x: number, y: number, timestamp: number) => void;
export type CursorMode = 'default' | 'button' | 'link' | 'device';

const PING_COOLDOWN_MS = 600;
let lastPingAt = -PING_COOLDOWN_MS;
let pingListeners = new Set<PingListener>();

let scrollVelocity = 0; // px/s normalized gently for backdrop pulse boost
let lastScrollY = 0;
let lastScrollTime = 0;

let activeCursorMode: CursorMode = 'default';
let cursorModeListeners = new Set<(mode: CursorMode) => void>();

export function triggerPing(x: number, y: number): boolean {
  const now = performance.now();
  if (now - lastPingAt < PING_COOLDOWN_MS) return false;
  lastPingAt = now;
  pingListeners.forEach((fn) => fn(x, y, now));
  return true;
}

export function subscribePing(listener: PingListener): () => void {
  pingListeners.add(listener);
  return () => {
    pingListeners.delete(listener);
  };
}

export function resetPingCooldownForTest(): void {
  lastPingAt = -PING_COOLDOWN_MS;
}

export function recordScrollSample(scrollY: number): void {
  const now = performance.now();
  if (lastScrollTime > 0) {
    const dt = Math.max(8, now - lastScrollTime);
    const inst = Math.abs(scrollY - lastScrollY) / (dt / 1000);
    // Clamp and smooth
    scrollVelocity = Math.min(2600, Math.max(scrollVelocity, inst));
  }
  lastScrollY = scrollY;
  lastScrollTime = now;
}

export function getAndDecayScrollVelocity(dtSeconds: number): number {
  const v = scrollVelocity;
  const decay = Math.exp(-dtSeconds * 4.5);
  scrollVelocity = scrollVelocity * decay;
  if (scrollVelocity < 2) scrollVelocity = 0;
  return v;
}

export function setGlobalCursorMode(mode: CursorMode): void {
  if (activeCursorMode === mode) return;
  activeCursorMode = mode;
  cursorModeListeners.forEach((fn) => fn(mode));
}

export function subscribeCursorMode(listener: (mode: CursorMode) => void): () => void {
  cursorModeListeners.add(listener);
  listener(activeCursorMode);
  return () => {
    cursorModeListeners.delete(listener);
  };
}

export function isFinePointerDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

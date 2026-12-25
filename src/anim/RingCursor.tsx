import { useEffect, useRef } from 'react';
import { utils, useAmbientMotionEnabled } from './index';

/**
 * Calm Lab geometric ring cursor with utils.damp follow.
 * Sleeps when idle (zero CPU burn when pointer is still), preserves hover scale on pointerup,
 * and stays below modal dialogs (z-40).
 */
export function RingCursor() {
  const ringRef = useRef<HTMLDivElement>(null);
  const ambientEnabled = useAmbientMotionEnabled();

  useEffect(() => {
    if (!ambientEnabled || typeof window === 'undefined') return;
    if (window.matchMedia('(hover: none)').matches) return;
    const el = ringRef.current;
    if (!el) return;

    let tx = -100;
    let ty = -100;
    let cx = -100;
    let cy = -100;
    let scale = 1;
    let hoverScale = 1;
    let targetScale = 1;
    let opacity = 0;
    let targetOpacity = 0;
    let rafId = 0;
    let running = false;

    const tick = () => {
      cx = utils.damp(cx, tx, 14, 0.016);
      cy = utils.damp(cy, ty, 14, 0.016);
      scale = utils.damp(scale, targetScale, 14, 0.016);
      opacity = utils.damp(opacity, targetOpacity, 10, 0.016);
      el.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%) scale(${scale})`;
      el.style.opacity = String(opacity);

      const settled =
        Math.abs(cx - tx) < 0.1 &&
        Math.abs(cy - ty) < 0.1 &&
        Math.abs(scale - targetScale) < 0.005 &&
        Math.abs(opacity - targetOpacity) < 0.005;

      if (settled) {
        running = false;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (running) return;
      running = true;
      rafId = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      targetOpacity = 0.7;
      const hit = (e.target as HTMLElement | null)?.closest(
        'a, button, [role="button"], input[type="range"], select',
      );
      hoverScale = hit ? 1.75 : 1;
      targetScale = hoverScale;
      wake();
    };

    const onLeave = () => {
      targetOpacity = 0;
      wake();
    };

    const onDown = () => {
      targetScale = 0.82;
      wake();
    };

    const onUp = () => {
      targetScale = hoverScale;
      wake();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, [ambientEnabled]);

  if (!ambientEnabled) return null;

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-40 hidden h-7 w-7 rounded-full border border-[#22D3EE]/60 md:block"
      style={{ opacity: 0, willChange: 'transform, opacity' }}
    />
  );
}

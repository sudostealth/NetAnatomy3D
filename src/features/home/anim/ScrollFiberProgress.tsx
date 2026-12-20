import { useEffect, useRef } from 'react';
import { utils, useAmbientMotionEnabled } from '../../../anim';

/**
 * Thin fiber scroll-progress line directly under the sticky header.
 * Synchronized smoothly with page scroll via utils.damp inside a single rAF ticker.
 */
export function ScrollFiberProgress() {
  const strandRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const ambientEnabled = useAmbientMotionEnabled();

  useEffect(() => {
    const strand = strandRef.current;
    if (!strand) return;

    let current = 0;
    let target = 0;
    let rafId = 0;

    const computeTarget = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      target = Math.max(0, Math.min(1, window.scrollY / max));
    };

    const tick = () => {
      if (document.hidden) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      computeTarget();
      current = ambientEnabled ? utils.damp(current, target, 12, 0.016) : target;
      strand.style.transform = `scaleX(${current})`;
      if (headRef.current) {
        headRef.current.style.left = `${(current * 100).toFixed(2)}%`;
        headRef.current.style.opacity =
          current < 0.01 ? '0.2' : current > 0.99 ? '0.5' : '1';
      }
      rafId = requestAnimationFrame(tick);
    };

    computeTarget();
    window.addEventListener('scroll', computeTarget, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', computeTarget);
    };
  }, [ambientEnabled]);

  return (
    <div
      aria-hidden="true"
      data-testid="scroll-fiber-progress"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/[0.04]"
    >
      <div
        ref={strandRef}
        style={{ transformOrigin: '0% 50%', transform: 'scaleX(0)' }}
        className="h-full w-full bg-gradient-to-r from-[#22D3EE]/35 via-[#22D3EE] to-[#A78BFA]/85"
      />
      {ambientEnabled && (
        <span
          ref={headRef}
          style={{ left: '0%', opacity: 0.25 }}
          className="absolute top-1/2 h-[6px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#67E8F9] shadow-[0_0_10px_2px_rgba(34,211,238,0.85)]"
        />
      )}
    </div>
  );
}

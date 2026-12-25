import { useEffect, useRef } from 'react';
import { utils, useAmbientMotionEnabled } from '../../../anim';

/**
 * Thin optical-bus scroll-progress bar directly under the sticky header.
 * Uses GPU-composited scaleX + translateX (no style.left layout/paint per frame).
 */
export function ScrollFiberProgress() {
  const trackRef = useRef<HTMLDivElement>(null);
  const strandRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const ambientEnabled = useAmbientMotionEnabled();

  useEffect(() => {
    const strand = strandRef.current;
    const track = trackRef.current;
    if (!strand || !track) return;

    let current = 0;
    let target = 0;
    let trackW = track.clientWidth || window.innerWidth;
    let rafId = 0;
    let running = false;

    const applyVisual = (val: number) => {
      strand.style.transform = `scaleX(${val})`;
      if (headRef.current) {
        headRef.current.style.transform = `translate3d(${(val * trackW).toFixed(1)}px, -50%, 0) translateX(-50%)`;
        headRef.current.style.opacity = val < 0.01 ? '0.2' : val > 0.99 ? '0.45' : '1';
      }
    };

    const computeTarget = () => {
      trackW = track.clientWidth || window.innerWidth;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      target = Math.max(0, Math.min(1, window.scrollY / max));
    };

    const tick = () => {
      current = ambientEnabled ? utils.damp(current, target, 12, 0.016) : target;
      applyVisual(current);
      if (Math.abs(current - target) < 0.0005) {
        current = target;
        applyVisual(current);
        running = false;
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const onScrollOrResize = () => {
      computeTarget();
      if (!ambientEnabled) {
        current = target;
        applyVisual(current);
        return;
      }
      if (!running) {
        running = true;
        rafId = requestAnimationFrame(tick);
      }
    };

    onScrollOrResize();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [ambientEnabled]);

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      data-testid="scroll-fiber-progress"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/[0.04]"
    >
      <div
        ref={strandRef}
        style={{ transformOrigin: '0% 50%', transform: 'scaleX(0)' }}
        className="h-full w-full bg-gradient-to-r from-[#22D3EE]/35 via-[#22D3EE] to-[#5EEAD4]"
      />
      {ambientEnabled && (
        <span
          ref={headRef}
          style={{ left: 0, top: '50%', opacity: 0.25 }}
          className="absolute h-[3px] w-[14px] rounded-[1px] bg-[#5EEAD4] will-change-transform"
        />
      )}
    </div>
  );
}

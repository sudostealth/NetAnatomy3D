import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { animate, ANIME_EASES, useMotionReduced } from '../anim';

export function RouteProgressBar() {
  const { pathname } = useLocation();
  const barRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useMotionReduced();
  const firstRef = useRef(true);

  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    const bar = barRef.current;
    if (!bar) return;
    if (reducedMotion) return;

    bar.style.opacity = '1';
    bar.style.transform = 'scaleX(0.12)';
    const a1 = animate(bar, {
      scaleX: [0.12, 1],
      opacity: [1, 0],
      duration: 420,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      a1.pause();
    };
  }, [pathname, reducedMotion]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[9000] h-[2px] overflow-hidden"
    >
      <div
        ref={barRef}
        data-testid="route-progress-bar"
        style={{ width: '100%', transformOrigin: 'left center', transform: 'scaleX(0)', opacity: 0 }}
        className="h-full bg-gradient-to-r from-[#22D3EE] via-[#34D399] to-[#A78BFA] shadow-[0_0_8px_rgba(34,211,238,0.65)] will-change-transform"
      />
    </div>
  );
}

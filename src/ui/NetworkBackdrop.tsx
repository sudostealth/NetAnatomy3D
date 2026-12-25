import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useAppStore } from '../store/useAppStore';

/**
 * Calm, zero-rAF optical-bench background.
 * Replaces drifting cyan/violet AI-template blobs and competing canvas loops
 * with a crisp engineering dot/coordinate grid and subtle reading vignette.
 */
export function NetworkBackdrop() {
  const location = useLocation();
  const theme = useAppStore((s) => s.theme);
  const [reducedMotion, setReducedMotion] = useState(false);

  const isHero = location.pathname === '/';
  const isLearn = location.pathname.startsWith('/learn');
  const isLight = theme === 'light';

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMq = () => setReducedMotion(mq.matches);
    updateMq();
    mq.addEventListener('change', updateMq);
    return () => mq.removeEventListener('change', updateMq);
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="ambient-backdrop"
      data-intensity={isHero ? 'hero' : 'subtle'}
      data-canvas-active="false"
      data-animation-state={reducedMotion || isLearn ? 'paused' : 'static'}
      data-static-gradient="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-canvas)]"
    >
      {/* Subtle overhead neutral studio light wash */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isLight
            ? isHero
              ? 'radial-gradient(ellipse 68% 48% at 68% 20%, rgba(14, 116, 144, 0.055) 0%, rgba(15, 23, 42, 0.015) 48%, transparent 76%)'
              : 'radial-gradient(ellipse 75% 42% at 50% 0%, rgba(14, 116, 144, 0.035) 0%, transparent 72%)'
            : isHero
              ? 'radial-gradient(ellipse 68% 48% at 68% 22%, rgba(255, 255, 255, 0.042) 0%, rgba(203, 213, 225, 0.012) 45%, transparent 76%)'
              : 'radial-gradient(ellipse 75% 42% at 50% 0%, rgba(255, 255, 255, 0.028) 0%, transparent 72%)',
        }}
      />

      {/* Precision optical-bench millimeter grid (major 128px + minor 32px) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          opacity: isLearn ? 0.42 : isHero ? 0.85 : 0.52,
          backgroundImage: isLight
            ? 'linear-gradient(to right, rgba(15, 23, 42, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.04) 1px, transparent 1px), radial-gradient(rgba(15, 23, 42, 0.085) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(255, 255, 255, 0.022) 1px, transparent 1px), linear-gradient(to bottom, rgba(255, 255, 255, 0.022) 1px, transparent 1px), radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px)',
          backgroundSize: '128px 128px, 128px 128px, 32px 32px',
        }}
      />

      {/* Edge vignette so text regions stay deeply legible */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isLight
            ? 'radial-gradient(ellipse 86% 80% at 50% 42%, rgba(245, 246, 248, 0) 0%, rgba(236, 239, 243, 0.35) 72%, rgba(226, 232, 240, 0.62) 100%)'
            : 'radial-gradient(ellipse 84% 78% at 50% 42%, rgba(8, 9, 12, 0) 0%, rgba(8, 9, 12, 0.36) 70%, rgba(8, 9, 12, 0.78) 100%)',
        }}
      />
    </div>
  );
}

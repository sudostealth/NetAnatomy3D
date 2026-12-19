import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { useAppStore } from '../../../store/useAppStore';

/**
 * Thin fiber scroll-progress line directly under the sticky header.
 * Draws a hairline cyan optical strand with a glowing light head traveling along it.
 */
export function ScrollFiberProgress() {
  const reducedMotion = Boolean(useReducedMotion());
  const qualityMode = useAppStore((s) => s.qualityMode);
  const { scrollYProgress } = useScroll();

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  const headLeft = useTransform(smoothProgress, [0, 1], ['0%', '100%']);
  const headOpacity = useTransform(smoothProgress, [0, 0.02, 0.98, 1], [0.25, 1, 1, 0.5]);

  const activeScale = reducedMotion ? scrollYProgress : smoothProgress;

  return (
    <div
      aria-hidden="true"
      data-testid="scroll-fiber-progress"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-visible bg-white/[0.04]"
    >
      {/* Drawn optical strand */}
      <motion.div
        style={{ scaleX: activeScale, transformOrigin: '0% 50%' }}
        className="h-full w-full bg-gradient-to-r from-[#22D3EE]/35 via-[#22D3EE] to-[#A78BFA]/85"
      />
      {/* Traveling photon head */}
      {!reducedMotion && qualityMode !== 'low' && (
        <motion.span
          style={{ left: headLeft, opacity: headOpacity }}
          className="absolute top-1/2 h-[6px] w-[14px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#67E8F9] shadow-[0_0_10px_2px_rgba(34,211,238,0.85)]"
        />
      )}
    </div>
  );
}

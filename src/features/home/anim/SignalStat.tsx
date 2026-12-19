import { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { CALM_EASE } from '../../../ui/motion';
import { useHomeAnim } from './homeAnimContext';

interface SignalStatProps {
  target: number;
  label: string;
  /** 0..1 visual signal-strength fill beside the stat */
  strength?: number;
  delay?: number;
}

/**
 * Slim Home stat item: counts up once on view with a tiny filling signal-strength bar.
 */
export function SignalStat({
  target,
  label,
  strength = 0.82,
  delay = 0,
}: SignalStatProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.3 });
  const { reducedMotion } = useHomeAnim();
  const hasStartedRef = useRef(false);
  const [val, setVal] = useState(reducedMotion ? target : 0);

  useEffect(() => {
    if (reducedMotion) {
      setVal(target);
      hasStartedRef.current = true;
      return;
    }
    if (!inView || hasStartedRef.current) return;
    hasStartedRef.current = true;

    let rafId = 0;
    const durationMs = 520;
    const start = performance.now() + delay * 1000;

    const step = (now: number) => {
      if (now < start) {
        rafId = requestAnimationFrame(step);
        return;
      }
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(eased * target));
      if (t < 1) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [inView, reducedMotion, target, delay]);

  const active = reducedMotion || inView;

  return (
    <span ref={ref} className="inline-flex items-center gap-2.5">
      {/* Tiny filling signal-strength bar */}
      <span
        aria-hidden="true"
        className="relative h-1.5 w-8 overflow-hidden rounded-full bg-white/[0.08]"
      >
        <motion.span
          initial={{ scaleX: reducedMotion ? strength : 0 }}
          animate={active ? { scaleX: strength } : { scaleX: 0 }}
          transition={{ duration: 0.55, delay, ease: CALM_EASE }}
          style={{ transformOrigin: '0% 50%' }}
          className="block h-full w-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#34D399]"
        />
      </span>
      <span className="inline-flex items-baseline gap-1.5">
        <span className="font-mono text-sm font-semibold text-slate-200 tabular-nums">
          {val}
        </span>
        <span className="text-slate-400">{label}</span>
      </span>
    </span>
  );
}

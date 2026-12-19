import { useRef, type ReactNode } from 'react';
import { motion, useInView } from 'framer-motion';
import { CALM_EASE } from '../../../ui/motion';
import { useHomeAnim } from './homeAnimContext';

interface LinkUpCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  ledPosition?: 'top-right' | 'top-left';
}

/**
 * "Link-up" reveal wrapper for cards/rows:
 * 1. Top hairline cable draws from left edge (stroke-dashoffset 400ms)
 * 2. Content fades in softly
 * 3. Corner status LED dot transitions to green (#34D399) once linked
 */
export function LinkUpCard({
  children,
  className = '',
  delay = 0,
  ledPosition = 'top-right',
}: LinkUpCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.18 });
  const { reducedMotion } = useHomeAnim();

  const active = reducedMotion || inView;

  return (
    <div ref={ref} className={`relative ${className}`}>
      {/* Drawn top hairline fiber cable */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 2"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-0 right-4 left-4 z-10 h-[2px] w-[calc(100%-2rem)] overflow-visible"
      >
        <motion.line
          x1="0"
          y1="1"
          x2="100"
          y2="1"
          stroke="url(#linkup-grad)"
          strokeWidth="1.5"
          strokeLinecap="round"
          initial={{ pathLength: reducedMotion ? 1 : 0, opacity: reducedMotion ? 0.6 : 0 }}
          animate={
            active
              ? { pathLength: 1, opacity: 0.7 }
              : { pathLength: 0, opacity: 0 }
          }
          transition={{ duration: 0.4, delay, ease: CALM_EASE }}
        />
        <defs>
          <linearGradient id="linkup-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.15" />
            <stop offset="70%" stopColor="#22D3EE" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.95" />
          </linearGradient>
        </defs>
      </svg>

      {/* Corner link-up LED dot */}
      <motion.span
        aria-hidden="true"
        className={`pointer-events-none absolute top-3 z-10 h-1.5 w-1.5 rounded-full ${
          ledPosition === 'top-right' ? 'right-3' : 'left-3'
        }`}
        initial={{
          backgroundColor: 'rgba(100,116,139,0.45)',
          boxShadow: '0 0 0 rgba(52,211,153,0)',
          scale: 0.85,
        }}
        animate={
          active
            ? {
                backgroundColor: '#34D399',
                boxShadow: '0 0 8px rgba(52,211,153,0.75)',
                scale: 1,
              }
            : {
                backgroundColor: 'rgba(100,116,139,0.45)',
                boxShadow: '0 0 0 rgba(52,211,153,0)',
                scale: 0.85,
              }
        }
        transition={{ duration: 0.25, delay: reducedMotion ? 0 : delay + 0.34, ease: CALM_EASE }}
      />

      {/* Card body fade-in */}
      <motion.div
        className="h-full"
        initial={reducedMotion ? false : { opacity: 0, y: 10 }}
        animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
        transition={{ duration: 0.35, delay: reducedMotion ? 0 : delay + 0.08, ease: CALM_EASE }}
      >
        {children}
      </motion.div>
    </div>
  );
}

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { animate, ANIME_DURATIONS, ANIME_EASES, useMotionReduced } from '../anim';

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Tooltip({ content, children, className = '' }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <span
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={open ? id : undefined} className="inline-flex">
        {children}
      </span>

      {open && (
        <span
          id={id}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-xs -translate-x-1/2 rounded-[12px] border border-white/[0.08] bg-[#172033] px-3 py-2 text-xs leading-relaxed text-slate-200 shadow-[var(--shadow-calm)]"
        >
          {content}
        </span>
      )}
    </span>
  );
}

export interface SkeletonProps {
  className?: string;
  rounded?: 'card' | 'control' | 'pill';
}

export function Skeleton({ className = 'h-5 w-full', rounded = 'control' }: SkeletonProps) {
  const radius =
    rounded === 'card'
      ? 'rounded-[16px]'
      : rounded === 'pill'
        ? 'rounded-full'
        : 'rounded-[12px]';

  return <div aria-hidden="true" className={`skeleton-shimmer ${radius} ${className}`} />;
}

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[16px] bg-[#111827]/60 backdrop-blur-[12px] px-6 py-14 text-center ${className}`}
    >
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] bg-[#172033] text-[#22D3EE]">
          {icon}
        </div>
      )}
      <h3 className="text-xl font-semibold text-slate-100">{title}</h3>
      <p className="mt-2 max-w-[65ch] text-base leading-[1.6] text-slate-400">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export interface PageTransitionProps {
  children: ReactNode;
  transitionKey: string;
  className?: string;
}

export function PageTransition({
  children,
  transitionKey,
  className = 'h-full',
}: PageTransitionProps) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useMotionReduced();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: [10, 0],
      duration: ANIME_DURATIONS.fast + 60,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [transitionKey, reduced]);

  return (
    <div ref={ref} key={transitionKey} className={className}>
      {children}
    </div>
  );
}

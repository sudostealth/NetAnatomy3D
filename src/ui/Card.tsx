import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  variant?: 'glass' | 'raised' | 'subtle';
  bordered?: boolean;
  interactive?: boolean;
}

export function Card({
  children,
  className = '',
  variant = 'glass',
  bordered = false,
  interactive = false,
  ...rest
}: CardProps) {
  const surfaceClass =
    variant === 'raised'
      ? 'bg-[#1A1F27]'
      : variant === 'subtle'
        ? 'bg-[#111419]/84'
        : 'bg-[#111419]';

  const borderClass = bordered
    ? 'border border-white/[0.08] border-t-white/[0.15]'
    : 'border-t border-t-white/[0.08]';
  const interactiveClass = interactive
    ? 'transition-[background-color,border-color,transform,box-shadow] duration-[200ms] ease-out hover:bg-[#1A1F27] hover:border-white/[0.16] hover:-translate-y-[1px] hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.92)]'
    : '';

  return (
    <div
      className={`rounded-[12px] shadow-[var(--shadow-calm)] ${surfaceClass} ${borderClass} ${interactiveClass} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Backwards-compatible wrapper for Card */
export interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  glow?: 'none' | 'cyan' | 'violet';
  bordered?: boolean;
}

export function GlassCard({
  children,
  className = '',
  glow: _glow = 'none',
  bordered = false,
  ...rest
}: GlassCardProps) {
  return (
    <Card bordered={bordered} className={className} {...rest}>
      {children}
    </Card>
  );
}

export interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  active?: boolean;
  tone?: 'neutral' | 'cyan' | 'violet';
}

export function Pill({
  children,
  active = false,
  tone = 'cyan',
  className = '',
  onClick,
  ...rest
}: PillProps) {
  const activeStyle =
    tone === 'violet'
      ? 'bg-[#FBBF24]/14 text-[#FDE68A] border border-[#FBBF24]/40'
      : 'bg-[#22D3EE]/16 text-[#A5F3FC] border border-[#22D3EE]/40';

  const idleStyle = onClick
    ? 'bg-[#111419] text-[#AEB6C4] border border-white/[0.08] hover:bg-[#1A1F27] hover:text-[#F0F2F5]'
    : 'bg-[#1A1F27] text-[#AEB6C4] border border-white/[0.08]';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-[200ms] ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
          active ? activeStyle : idleStyle
        } ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-[13px] font-medium whitespace-nowrap ${
        active ? activeStyle : idleStyle
      } ${className}`}
    >
      {children}
    </span>
  );
}

export interface StatPillProps {
  label: string;
  value: ReactNode;
  accent?: 'cyan' | 'violet' | 'emerald';
}

export function StatPill({ label, value, accent = 'cyan' }: StatPillProps) {
  const accentText =
    accent === 'violet'
      ? 'text-[#FDE68A]'
      : accent === 'emerald'
        ? 'text-[#34D399]'
        : 'text-[#5EEAD4]';

  return (
    <div className="rounded-[8px] border border-white/[0.08] border-t-white/[0.14] bg-[#111419] px-4 py-3">
      <div className="text-[13px] text-[var(--text-secondary)]">{label}</div>
      <div
        data-readout
        className={`mt-0.5 font-mono text-[20px] font-semibold tabular-nums ${accentText}`}
      >
        {value}
      </div>
    </div>
  );
}

export type BadgeTone = 'cyan' | 'violet' | 'emerald' | 'green' | 'amber' | 'red' | 'neutral';

export interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  const toneClass =
    tone === 'cyan'
      ? 'bg-[#22D3EE]/12 text-[#A5F3FC] border-[#22D3EE]/32'
      : tone === 'violet'
        ? 'bg-white/[0.07] text-[#E2E8F0] border-white/[0.16]'
        : tone === 'emerald' || tone === 'green'
          ? 'bg-[#34D399]/12 text-[#A7F3D0] border-[#34D399]/32'
          : tone === 'amber'
            ? 'bg-[#FBBF24]/12 text-[#FDE68A] border-[#FBBF24]/34'
            : tone === 'red'
              ? 'bg-[#F87171]/12 text-[#FECACA] border-[#F87171]/34'
              : 'bg-white/[0.06] text-[var(--text-secondary)] border-white/[0.1]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[13px] font-medium whitespace-nowrap ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center rounded-[6px] border border-white/[0.12] bg-[#08090C] px-1.5 py-0.5 font-mono text-[13px] font-medium text-[var(--text-secondary)]">
      {children}
    </kbd>
  );
}

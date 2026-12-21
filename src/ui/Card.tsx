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
      ? 'bg-[#172033]'
      : variant === 'subtle'
        ? 'bg-[#111827]/80'
        : 'bg-[#111827]/86 backdrop-blur-[12px]';

  const borderClass = bordered ? 'border border-white/[0.06]' : '';
  const interactiveClass = interactive
    ? 'transition-[background-color,transform,box-shadow] duration-[220ms] ease-out hover:bg-[#172033]/85 hover:-translate-y-[2px] hover:shadow-[0_10px_28px_-12px_rgba(2,6,23,0.85),0_18px_44px_-18px_rgba(34,211,238,0.14)]'
    : '';

  return (
    <div
      className={`rounded-[16px] shadow-[var(--shadow-calm)] ${surfaceClass} ${borderClass} ${interactiveClass} ${className}`}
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
      ? 'bg-[#A78BFA]/18 text-[#E9D5FF] border border-[#A78BFA]/40'
      : 'bg-[#22D3EE]/16 text-[#A5F3FC] border border-[#22D3EE]/40';

  const idleStyle = onClick
    ? 'bg-[#111827]/70 text-slate-300 border border-white/[0.06] hover:bg-[#172033] hover:text-slate-100'
    : 'bg-[#172033]/75 text-slate-300 border border-white/[0.06]';

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors duration-[250ms] ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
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
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-medium whitespace-nowrap ${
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
      ? 'text-[#C4B5FD]'
      : accent === 'emerald'
        ? 'text-[#34D399]'
        : 'text-[#5EEAD4]';

  return (
    <div className="rounded-[12px] bg-[#111827]/86 backdrop-blur-[12px] px-4 py-3">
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
      ? 'bg-[#22D3EE]/14 text-[#A5F3FC] border-[#22D3EE]/32'
      : tone === 'violet'
        ? 'bg-[#A78BFA]/16 text-[#DDD6FE] border-[#A78BFA]/34'
        : tone === 'emerald' || tone === 'green'
          ? 'bg-[#34D399]/14 text-[#A7F3D0] border-[#34D399]/32'
          : tone === 'amber'
            ? 'bg-[#FBBF24]/14 text-[#FDE68A] border-[#FBBF24]/34'
            : tone === 'red'
              ? 'bg-[#F87171]/14 text-[#FECACA] border-[#F87171]/34'
              : 'bg-white/[0.06] text-[var(--text-secondary)] border-white/[0.1]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center rounded-[6px] border border-white/12 bg-[#0B0F17] px-1.5 py-0.5 font-mono text-[12px] font-medium text-[var(--text-secondary)]">
      {children}
    </kbd>
  );
}

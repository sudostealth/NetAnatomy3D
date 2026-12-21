import type { ReactNode } from 'react';
import { AlertTriangle, BookOpen, Lightbulb } from 'lucide-react';

export type CalloutTone = 'tip' | 'rule' | 'warning';

export interface CalloutProps {
  tone?: CalloutTone;
  label?: string;
  children: ReactNode;
  className?: string;
}

const CALLOUT_STYLES: Record<
  CalloutTone,
  { border: string; bg: string; labelColor: string; defaultLabel: string; Icon: typeof Lightbulb }
> = {
  tip: {
    border: 'border-[#5EEAD4]/28',
    bg: 'bg-[#111827]/92',
    labelColor: 'text-[#5EEAD4]',
    defaultLabel: 'Tip',
    Icon: Lightbulb,
  },
  rule: {
    border: 'border-[#A78BFA]/30',
    bg: 'bg-[#111827]/92',
    labelColor: 'text-[#C4B5FD]',
    defaultLabel: 'Field rule',
    Icon: BookOpen,
  },
  warning: {
    border: 'border-[#FBBF24]/32',
    bg: 'bg-[#111827]/92',
    labelColor: 'text-[#FDE68A]',
    defaultLabel: 'Warning',
    Icon: AlertTriangle,
  },
};

/**
 * Calm structured callout using all-around hairline border + icon + label (never color-only, never thick left bar).
 */
export function Callout({ tone = 'tip', label, children, className = '' }: CalloutProps) {
  const cfg = CALLOUT_STYLES[tone];
  const Icon = cfg.Icon;
  return (
    <aside
      role={tone === 'warning' ? 'alert' : 'note'}
      className={`rounded-[12px] border ${cfg.border} ${cfg.bg} p-4 ${className}`}
    >
      <div className={`flex items-center gap-2 text-[14px] font-semibold ${cfg.labelColor}`}>
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label ?? cfg.defaultLabel}</span>
      </div>
      <div className="mt-1.5 max-w-[66ch] text-[15px] leading-[1.6] text-[var(--text-primary)]">
        {children}
      </div>
    </aside>
  );
}

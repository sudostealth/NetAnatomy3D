import type { ReactNode } from 'react';

export interface SectionHeaderProps {
  /** Use only on primary page hero if needed (max 1 uppercase eyebrow per page). */
  eyebrow?: string;
  /** Clean UI sans kicker for internal sections. */
  kicker?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  action?: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
}

export function SectionHeader({
  eyebrow,
  kicker,
  title,
  description,
  align = 'left',
  action,
  as = 'h2',
}: SectionHeaderProps) {
  const HeadingTag = as;
  const containerClass =
    align === 'center' ? 'mx-auto max-w-[65ch] text-center space-y-3' : 'max-w-[65ch] space-y-3';

  return (
    <div
      className={
        action
          ? 'flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between'
          : undefined
      }
    >
      <div className={containerClass}>
        {eyebrow && (
          <p className="font-mono text-xs font-medium tracking-[0.14em] text-[#22D3EE] uppercase">
            {eyebrow}
          </p>
        )}
        {!eyebrow && kicker && (
          <p className="text-sm font-medium text-[#22D3EE]">{kicker}</p>
        )}
        <HeadingTag
          className={
            as === 'h1'
              ? 'text-[32px] leading-[1.15] font-semibold tracking-tight text-slate-100 sm:text-[40px]'
              : 'text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100 sm:text-[32px]'
          }
          style={{ textWrap: 'balance' }}
        >
          {title}
        </HeadingTag>
        {description && (
          <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

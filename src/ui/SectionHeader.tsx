import type { ReactNode } from 'react';

export interface SectionHeaderProps {
  /** Use only on primary page hero if needed (max 1 eyebrow per page). */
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
        {eyebrow && <p className="ty-eyebrow">{eyebrow}</p>}
        {!eyebrow && kicker && (
          <p className="text-[14px] font-medium text-[#5EEAD4]">{kicker}</p>
        )}
        <HeadingTag
          className={
            as === 'h1'
              ? 'text-[var(--text-h1)] leading-[var(--leading-h1)] font-bold tracking-[var(--tracking-h1)] text-[var(--text-primary)]'
              : 'text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]'
          }
          style={{ textWrap: 'balance' }}
        >
          {title}
        </HeadingTag>
        {description && (
          <p className="max-w-[66ch] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

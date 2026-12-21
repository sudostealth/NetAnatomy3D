import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router';

export type ButtonVariant = 'primary' | 'ghost' | 'quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  to?: string;
  href?: string;
  external?: boolean;
  children: ReactNode;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3.5 py-2 text-[14px]',
  md: 'px-5 py-2.5 text-[15px]',
  lg: 'px-6 py-3 text-[16px]',
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#22D3EE] text-[#0B0F17] font-semibold hover:bg-[#5EEAD4] hover:shadow-[0_0_22px_-4px_rgba(34,211,238,0.42)] active:bg-[#06B6D4]',
  ghost:
    'bg-[#111827]/86 text-[var(--text-primary)] border border-white/[0.1] hover:bg-[#172033] hover:border-[#5EEAD4]/40 hover:text-[#5EEAD4]',
  quiet:
    'bg-transparent text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  to,
  href,
  external,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-[12px] font-medium whitespace-nowrap shrink-0 transition-[color,background-color,border-color,box-shadow,transform] duration-[220ms] ease-out active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4] disabled:text-[var(--text-disabled)] disabled:opacity-60 disabled:pointer-events-none cursor-pointer';

  const classes = `${base} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`;

  if (to) {
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    );
  }

  if (href) {
    return (
      <a
        href={href}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        className={classes}
      >
        {children}
      </a>
    );
  }

  return (
    <button type="button" className={classes} {...rest}>
      {children}
    </button>
  );
}

/** Backwards-compatible alias mapped to calm Button variants */
export interface GlowButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'quiet';
  size?: ButtonSize;
  to?: string;
  href?: string;
  external?: boolean;
  children: ReactNode;
}

export function GlowButton({ variant = 'primary', ...props }: GlowButtonProps) {
  const mapped: ButtonVariant = variant === 'secondary' ? 'ghost' : variant;
  return <Button variant={mapped} {...props} />;
}

import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { animate, createAnimatable, ANIME_EASES } from '../../../anim';
import { useHomeAnim } from './homeAnimContext';

interface MagneticButtonProps {
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  variant?: 'primary' | 'quiet';
  className?: string;
  ariaLabel?: string;
}

/**
 * Primary/quiet action button powered by a single persistent Anime.js createAnimatable
 * instance (no per-pixel tween spawning) with crisp 8px hardware corners.
 */
export function MagneticButton({
  children,
  to,
  onClick,
  variant = 'primary',
  className = '',
  ariaLabel,
}: MagneticButtonProps) {
  const { disableRichMotion, isTouchDevice } = useHomeAnim();
  const wrapRef = useRef<HTMLDivElement>(null);
  const sweepRef = useRef<HTMLSpanElement>(null);
  const animRef = useRef<ReturnType<typeof createAnimatable> | null>(null);
  const enableMagnetic = !disableRichMotion && !isTouchDevice;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !enableMagnetic) return;
    animRef.current = createAnimatable(el, {
      translateX: { duration: 220, ease: ANIME_EASES.springMagnetic },
      translateY: { duration: 220, ease: ANIME_EASES.springMagnetic },
      scale: { duration: 220, ease: ANIME_EASES.springButton },
    });
    return () => {
      animRef.current?.revert();
      animRef.current = null;
    };
  }, [enableMagnetic]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableMagnetic || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const tx = Math.max(-6, Math.min(6, dx * 0.18));
    const ty = Math.max(-6, Math.min(6, dy * 0.18));
    animRef.current?.translateX?.(tx);
    animRef.current?.translateY?.(ty);
  };

  const handlePointerEnter = () => {
    if (disableRichMotion || !sweepRef.current) return;
    animate(sweepRef.current, {
      translateX: ['-115%', '160%'],
      opacity: [0, 0.75, 0],
      duration: 460,
      ease: ANIME_EASES.outExpo,
    });
  };

  const handlePointerLeave = () => {
    animRef.current?.translateX?.(0);
    animRef.current?.translateY?.(0);
    animRef.current?.scale?.(1);
  };

  const handlePointerDown = () => {
    if (disableRichMotion) return;
    animRef.current?.scale?.(0.97);
  };

  const handlePointerUp = () => {
    animRef.current?.scale?.(1);
  };

  const baseClass =
    variant === 'primary'
      ? 'bg-[#22D3EE] text-[#08090C] hover:bg-[#38DFFA]'
      : 'border border-white/[0.12] bg-[#111419] text-[var(--text-primary)] hover:border-white/[0.22] hover:bg-[#1A1F27]';

  const content = (
    <>
      <span
        ref={sweepRef}
        aria-hidden="true"
        style={{ transform: 'translateX(-115%) skewX(-12deg)', opacity: 0 }}
        className={`pointer-events-none absolute inset-y-0 w-16 ${
          variant === 'primary'
            ? 'bg-gradient-to-r from-transparent via-white/45 to-transparent'
            : 'bg-gradient-to-r from-transparent via-[#22D3EE]/25 to-transparent'
        }`}
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </>
  );

  const sharedClasses = `relative inline-flex min-h-[46px] items-center justify-center overflow-hidden rounded-[8px] px-5 py-2.5 text-sm font-semibold transition-colors duration-[180ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] cursor-pointer ${baseClass} ${className}`;

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="inline-block will-change-transform"
    >
      {to ? (
        <Link to={to} aria-label={ariaLabel} data-cursor="button" className={sharedClasses}>
          {content}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onClick}
          aria-label={ariaLabel}
          data-cursor="button"
          className={sharedClasses}
        >
          {content}
        </button>
      )}
    </div>
  );
}

import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { animate, ANIME_EASES } from '../../../anim';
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
 * Primary/quiet action button powered by Anime.js:
 * - Magnetic spring pull on desktop pointer move
 * - Ink-fill horizontal sweep on hover
 * - Press scale .97 with spring snap back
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
  const enableMagnetic = !disableRichMotion && !isTouchDevice;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableMagnetic || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const tx = Math.max(-8, Math.min(8, dx * 0.22));
    const ty = Math.max(-8, Math.min(8, dy * 0.22));
    animate(wrapRef.current, {
      translateX: tx,
      translateY: ty,
      duration: 240,
      ease: ANIME_EASES.springMagnetic,
    });
  };

  const handlePointerEnter = () => {
    if (disableRichMotion || !sweepRef.current) return;
    animate(sweepRef.current, {
      translateX: ['-115%', '160%'],
      opacity: [0, 0.9, 0],
      duration: 540,
      ease: ANIME_EASES.outExpo,
    });
  };

  const handlePointerLeave = () => {
    if (!wrapRef.current) return;
    animate(wrapRef.current, {
      translateX: 0,
      translateY: 0,
      scale: 1,
      duration: 380,
      ease: ANIME_EASES.springButton,
    });
  };

  const handlePointerDown = () => {
    if (disableRichMotion || !wrapRef.current) return;
    animate(wrapRef.current, {
      scale: 0.97,
      duration: 120,
      ease: ANIME_EASES.outQuad,
    });
  };

  const handlePointerUp = () => {
    if (!wrapRef.current) return;
    animate(wrapRef.current, {
      scale: 1,
      duration: 320,
      ease: ANIME_EASES.springButton,
    });
  };

  const baseClass =
    variant === 'primary'
      ? 'bg-[#22D3EE] text-[#0B0F17] hover:bg-[#38DFFA] shadow-[0_6px_22px_-8px_rgba(34,211,238,0.55)]'
      : 'border border-white/[0.1] bg-[#111827]/70 text-slate-200 hover:bg-[#172033] hover:text-slate-100';

  const content = (
    <>
      <span
        ref={sweepRef}
        aria-hidden="true"
        style={{ transform: 'translateX(-115%) skewX(-12deg)', opacity: 0 }}
        className={`pointer-events-none absolute inset-y-0 w-20 ${
          variant === 'primary'
            ? 'bg-gradient-to-r from-transparent via-white/55 to-transparent'
            : 'bg-gradient-to-r from-transparent via-[#22D3EE]/35 to-transparent'
        }`}
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </>
  );

  const sharedClasses = `relative inline-flex min-h-[48px] items-center justify-center overflow-hidden rounded-[12px] px-6 py-3 text-sm font-semibold transition-colors duration-[220ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] cursor-pointer ${baseClass} ${className}`;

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

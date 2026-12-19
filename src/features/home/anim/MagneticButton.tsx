import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { motion, useSpring } from 'framer-motion';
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
 * Primary/quiet action button with desktop magnetic hover pull (max 8px)
 * and a single light-packet sweep running across on hover.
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
  const ref = useRef<HTMLDivElement>(null);
  const [hoverSeq, setHoverSeq] = useState(0);
  const [isHovered, setIsHovered] = useState(false);

  const springX = useSpring(0, { stiffness: 320, damping: 22, mass: 0.4 });
  const springY = useSpring(0, { stiffness: 320, damping: 22, mass: 0.4 });

  const enableMagnetic = !disableRichMotion && !isTouchDevice;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableMagnetic || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const pullX = Math.max(-8, Math.min(8, dx * 0.22));
    const pullY = Math.max(-8, Math.min(8, dy * 0.22));
    springX.set(pullX);
    springY.set(pullY);
  };

  const handlePointerEnter = () => {
    setIsHovered(true);
    if (!disableRichMotion) {
      setHoverSeq((n) => n + 1);
    }
  };

  const handlePointerLeave = () => {
    setIsHovered(false);
    springX.set(0);
    springY.set(0);
  };

  const baseClass =
    variant === 'primary'
      ? 'bg-[#22D3EE] text-[#0B0F17] hover:bg-[#38DFFA] shadow-[0_6px_22px_-8px_rgba(34,211,238,0.55)]'
      : 'border border-white/[0.1] bg-[#111827]/70 text-slate-200 hover:bg-[#172033] hover:text-slate-100';

  const content = (
    <>
      {!disableRichMotion && isHovered && (
        <motion.span
          key={hoverSeq}
          aria-hidden="true"
          initial={{ x: '-120%', opacity: 0 }}
          animate={{ x: '180%', opacity: [0, 0.9, 0] }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className={`pointer-events-none absolute inset-y-0 w-16 -skew-x-12 ${
            variant === 'primary'
              ? 'bg-gradient-to-r from-transparent via-white/55 to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#22D3EE]/35 to-transparent'
          }`}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </>
  );

  const sharedClasses = `relative inline-flex min-h-[48px] items-center justify-center overflow-hidden rounded-[12px] px-6 py-3 text-sm font-semibold transition-colors duration-[220ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] cursor-pointer ${baseClass} ${className}`;

  return (
    <motion.div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      style={enableMagnetic ? { x: springX, y: springY } : undefined}
      className="inline-block"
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
    </motion.div>
  );
}

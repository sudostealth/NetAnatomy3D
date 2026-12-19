import { useRef, useState, type ReactNode } from 'react';
import { motion, useSpring } from 'framer-motion';
import { useHomeAnim } from './homeAnimContext';

interface TiltTeaserCardProps {
  children: ReactNode;
  variant?: 'learn' | 'fault';
  className?: string;
}

/**
 * Interactive 3D tilt teaser card (max ±5°) with soft moving highlight
 * and subtle domain micro-animation on hover:
 * - 'learn': tiny plug sliding into a jack with LED lighting green
 * - 'fault': status LED flipping green -> red with "LOS" badge
 */
export function TiltTeaserCard({
  children,
  variant = 'learn',
  className = '',
}: TiltTeaserCardProps) {
  const { disableRichMotion, isTouchDevice } = useHomeAnim();
  const ref = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);
  const [spot, setSpot] = useState({ x: 50, y: 50 });

  const enableTilt = !disableRichMotion && !isTouchDevice;

  const rotateX = useSpring(0, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(0, { stiffness: 260, damping: 24 });

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableTilt || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rotateY.set((px - 0.5) * 10); // max ±5°
    rotateX.set((0.5 - py) * 10); // max ±5°
    setSpot({ x: px * 100, y: py * 100 });
  };

  const onLeave = () => {
    setHovered(false);
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={
        enableTilt
          ? {
              rotateX,
              rotateY,
              transformPerspective: 900,
              willChange: hovered ? 'transform' : 'auto',
            }
          : undefined
      }
      className={`group relative rounded-[16px] ${className}`}
    >
      {/* Moving soft highlight */}
      {enableTilt && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-[16px] transition-opacity duration-200"
          style={{
            opacity: hovered ? 1 : 0,
            background: `radial-gradient(circle 190px at ${spot.x}% ${spot.y}%, rgba(34,211,238,0.11), transparent 70%)`,
          }}
        />
      )}

      {/* Mini domain hover micro-animation */}
      {variant === 'learn' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-5 bottom-4 z-20 flex items-center gap-1"
        >
          {/* Plug sliding into jack */}
          <span
            className={`block h-2.5 w-3.5 rounded-[2px] bg-[#22D3EE]/80 transition-transform duration-300 ease-out ${
              hovered ? 'translate-x-1.5' : 'translate-x-0'
            }`}
          />
          <span className="flex h-3.5 w-4 items-center justify-center rounded-[2px] border border-white/[0.2] bg-[#0B0F17]">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
                hovered
                  ? 'bg-[#34D399] shadow-[0_0_8px_#34D399]'
                  : 'bg-slate-600'
              }`}
            />
          </span>
        </div>
      )}

      {variant === 'fault' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0B0F17]/85 px-2.5 py-0.5 font-mono text-[10px]"
        >
          <span
            className={`h-2 w-2 rounded-full transition-colors duration-250 ${
              hovered
                ? 'bg-[#F87171] shadow-[0_0_8px_#F87171]'
                : 'bg-[#34D399] shadow-[0_0_6px_#34D399]'
            }`}
          />
          <span className={hovered ? 'text-[#F87171]' : 'text-[#34D399]'}>
            {hovered ? 'LOS' : 'SYNC'}
          </span>
        </div>
      )}

      {children}
    </motion.div>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createAnimatable, ANIME_EASES } from '../../../anim';
import { useHomeAnim } from './homeAnimContext';

interface TiltTeaserCardProps {
  children: ReactNode;
  variant?: 'learn' | 'fault';
  className?: string;
}

/**
 * Interactive 3D tilt teaser card (max ±5°) driven by Anime.js createAnimatable.
 */
export function TiltTeaserCard({
  children,
  variant = 'learn',
  className = '',
}: TiltTeaserCardProps) {
  const { disableRichMotion, isTouchDevice } = useHomeAnim();
  const ref = useRef<HTMLDivElement>(null);
  const animRef = useRef<ReturnType<typeof createAnimatable> | null>(null);
  const [hovered, setHovered] = useState(false);
  const [spot, setSpot] = useState({ x: 50, y: 50 });

  const enableTilt = !disableRichMotion && !isTouchDevice;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enableTilt) return;
    animRef.current = createAnimatable(el, {
      rotateX: { duration: 240, ease: ANIME_EASES.springGentle },
      rotateY: { duration: 240, ease: ANIME_EASES.springGentle },
    });
    return () => {
      animRef.current?.revert();
      animRef.current = null;
    };
  }, [enableTilt]);

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enableTilt || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    animRef.current?.rotateY?.((px - 0.5) * 10);
    animRef.current?.rotateX?.((0.5 - py) * 10);
    setSpot({ x: px * 100, y: py * 100 });
  };

  const onLeave = () => {
    setHovered(false);
    animRef.current?.rotateX?.(0);
    animRef.current?.rotateY?.(0);
  };

  return (
    <div
      ref={ref}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={{
        perspective: enableTilt ? '900px' : undefined,
        willChange: hovered && enableTilt ? 'transform' : 'auto',
      }}
      className={`group relative rounded-[16px] ${className}`}
    >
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

      {variant === 'learn' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-5 bottom-4 z-20 flex items-center gap-1"
        >
          <span
            className={`block h-2.5 w-3.5 rounded-[2px] bg-[#22D3EE]/80 transition-transform duration-300 ease-out ${
              hovered ? 'translate-x-1.5' : 'translate-x-0'
            }`}
          />
          <span className="flex h-3.5 w-4 items-center justify-center rounded-[2px] border border-white/[0.2] bg-[#0B0F17]">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${
                hovered ? 'bg-[#34D399] shadow-[0_0_8px_#34D399]' : 'bg-slate-600'
              }`}
            />
          </span>
        </div>
      )}

      {variant === 'fault' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#0B0F17]/85 px-2.5 py-0.5 font-mono text-[13px]"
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
    </div>
  );
}

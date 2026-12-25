import { useState, type ReactNode } from 'react';

interface TiltTeaserCardProps {
  children: ReactNode;
  variant?: 'learn' | 'fault';
  /** Drives real status readout on fault quiz card instead of fake hover-flip telemetry. */
  faultState?: 'idle' | 'warn' | 'ok';
  className?: string;
}

/**
 * Calm hardware-bench teaser card wrapper.
 * Removes ±5° trading-card 3D tilt from static documentation cards and ties
 * fault-card status badges to actual user selection state instead of hover.
 */
export function TiltTeaserCard({
  children,
  variant = 'learn',
  faultState = 'idle',
  className = '',
}: TiltTeaserCardProps) {
  const [hovered, setHovered] = useState(false);

  const badgeTone =
    faultState === 'ok'
      ? {
          dot: 'bg-[#34D399]',
          text: 'text-[#34D399]',
          label: 'OK · SOLVED',
        }
      : faultState === 'warn'
        ? {
            dot: 'bg-[#FBBF24]',
            text: 'text-[#FDE68A]',
            label: 'CHECK',
          }
        : {
            dot: 'bg-[#F87171]',
            text: 'text-[#FCA5A5]',
            label: 'LOS',
          };

  return (
    <div
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      className={`group relative rounded-[12px] ${className}`}
    >
      {variant === 'learn' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-5 bottom-4 z-20 flex items-center gap-1"
        >
          <span
            className={`block h-2 w-3 rounded-[2px] bg-[#22D3EE]/75 transition-transform duration-200 ease-out ${
              hovered ? 'translate-x-1' : 'translate-x-0'
            }`}
          />
          <span className="flex h-3 w-3.5 items-center justify-center rounded-[2px] border border-white/[0.18] bg-[#08090C]">
            <span
              className={`h-1.5 w-1.5 rounded-full transition-colors duration-200 ${
                hovered ? 'bg-[#34D399]' : 'bg-slate-600'
              }`}
            />
          </span>
        </div>
      )}

      {variant === 'fault' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-5 right-5 z-20 inline-flex items-center gap-1.5 rounded-[6px] border border-white/[0.1] bg-[#08090C]/92 px-2 py-0.5 font-mono text-[13px]"
        >
          <span className={`h-2 w-2 rounded-full ${badgeTone.dot}`} />
          <span className={badgeTone.text}>{badgeTone.label}</span>
        </div>
      )}

      {children}
    </div>
  );
}

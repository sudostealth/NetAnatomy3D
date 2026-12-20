import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { animate, ANIME_DURATIONS, ANIME_EASES, useMotionReduced } from '../anim';

export interface AccordionProps {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  children: ReactNode;
  className?: string;
}

export function Accordion({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  children,
  className = '',
}: AccordionProps) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const bodyRef = useRef<HTMLDivElement>(null);
  const reduced = useMotionReduced();

  useEffect(() => {
    const el = bodyRef.current;
    if (!el || !isOpen || reduced) return;
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: [-6, 0],
      duration: ANIME_DURATIONS.fast,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [isOpen, reduced]);

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <div
      className={`rounded-[16px] bg-[#111827]/60 backdrop-blur-[12px] overflow-hidden ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors duration-[250ms] ease-out hover:bg-[#172033]/55 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#22D3EE]"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-base font-semibold text-slate-100">{title}</span>
            {badge}
          </div>
          {subtitle && (
            <p className="text-sm text-slate-400">{subtitle}</p>
          )}
        </div>

        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-[280ms] ease-out ${
            isOpen ? 'rotate-180 text-[#22D3EE]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div ref={bodyRef} className="overflow-hidden border-t border-white/[0.06] px-5 py-4">
          {children}
        </div>
      )}
    </div>
  );
}

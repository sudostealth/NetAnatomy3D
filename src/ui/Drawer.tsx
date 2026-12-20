import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { animate, ANIME_DURATIONS, ANIME_EASES, useMotionReduced } from '../anim';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: 'right' | 'left';
  children: ReactNode;
  footer?: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  side = 'right',
  children,
  footer,
}: DrawerProps) {
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const reduced = useMotionReduced();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  useEffect(() => {
    if (!open || reduced) return;
    const backdrop = backdropRef.current;
    const panel = panelRef.current;
    const slideX = side === 'right' ? 28 : -28;
    const a1 = backdrop
      ? animate(backdrop, {
          opacity: [0, 1],
          duration: ANIME_DURATIONS.fast,
          ease: ANIME_EASES.outQuad,
        })
      : null;
    const a2 = panel
      ? animate(panel, {
          opacity: [0, 1],
          translateX: [slideX, 0],
          duration: 320,
          ease: ANIME_EASES.outExpo,
        })
      : null;
    return () => {
      a1?.revert();
      a2?.revert();
    };
  }, [open, reduced, side]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        ref={backdropRef}
        onClick={onClose}
        className="fixed inset-0 bg-[#05080E]/75 backdrop-blur-xs"
      />

      <aside
        ref={panelRef}
        className={`relative z-10 flex h-full w-full max-w-lg flex-col bg-[#111827]/95 backdrop-blur-[12px] shadow-[var(--shadow-calm)] ${
          side === 'right'
            ? 'ml-auto border-l border-white/[0.06]'
            : 'mr-auto border-r border-white/[0.06]'
        }`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-6 py-5">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold text-slate-100">{title}</h2>
            {subtitle && <p className="text-sm text-slate-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="rounded-[12px] p-2 text-slate-400 transition-colors hover:bg-[#172033] hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>

        {footer && (
          <footer className="border-t border-white/[0.06] px-6 py-4">{footer}</footer>
        )}
      </aside>
    </div>
  );
}

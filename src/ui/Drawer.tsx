import { useEffect, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { CALM_EASE, DURATION } from './motion';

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

  const slideX = side === 'right' ? 24 : -24;

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DURATION.page, ease: CALM_EASE }}
            onClick={onClose}
            className="fixed inset-0 bg-[#05080E]/75 backdrop-blur-xs"
          />

          <motion.aside
            initial={{ opacity: 0, x: slideX }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: slideX }}
            transition={{ duration: DURATION.fast, ease: CALM_EASE }}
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
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Box, Layers, Search, Wrench, X } from 'lucide-react';
import {
  getBrands,
  getDevices,
  getFaultScenarios,
  getLessons,
} from '../data/loader';
import { Kbd } from './primitives';
import { pageTransition, scaleIn } from './motion';

interface CommandItem {
  id: string;
  label: string;
  sublabel: string;
  kind: 'device' | 'brand' | 'lesson' | 'fault';
  to: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const allItems = useMemo<CommandItem[]>(() => {
    const devices = getDevices().map((d) => ({
      id: `dev-${d.id}`,
      label: d.name,
      sublabel: `${d.model} · ${d.category.toUpperCase()}`,
      kind: 'device' as const,
      to: `/device/${d.id}`,
    }));
    const brands = getBrands().map((b) => ({
      id: `brand-${b.id}`,
      label: b.name,
      sublabel: `${b.country} · ${b.focus}`,
      kind: 'brand' as const,
      to: `/catalog?brand=${encodeURIComponent(b.id)}`,
    }));
    const lessons = getLessons().map((l) => ({
      id: `lesson-${l.id}`,
      label: l.title,
      sublabel: l.subtitle,
      kind: 'lesson' as const,
      to: `/learn?tab=lessons&lesson=${encodeURIComponent(l.id)}`,
    }));
    const faults = getFaultScenarios().map((f) => ({
      id: `fault-${f.id}`,
      label: f.title,
      sublabel: `NOC Fault Lab · ${f.symptom}`,
      kind: 'fault' as const,
      to: `/learn?tab=faults`,
    }));

    return [...devices, ...brands, ...lessons, ...faults];
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 12);
    return allItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.sublabel.toLowerCase().includes(q),
      )
      .slice(0, 14);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) =>
          results.length === 0 ? 0 : (i - 1 + results.length) % results.length,
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        navigate(results[activeIndex].to);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, navigate, onClose, open, results]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={pageTransition.initial}
          animate={pageTransition.animate}
          exit={pageTransition.exit}
          transition={pageTransition.transition}
          className="fixed inset-0 z-50 flex items-start justify-center bg-[#05080E]/75 px-4 pt-20 backdrop-blur-[12px]"
          role="dialog"
          aria-modal="true"
          aria-label="Quick command palette"
          onClick={onClose}
        >
          <motion.div
            initial={scaleIn.initial}
            animate={scaleIn.animate}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={scaleIn.transition}
            className="w-full max-w-xl overflow-hidden rounded-[16px] border border-white/[0.06] bg-[#111827] shadow-[var(--shadow-calm)]"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-3.5">
          <Search className="h-4 w-4 text-[#22D3EE] shrink-0" aria-hidden="true" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to device, brand, OLT, ONT, SFP, or lesson..."
            className="w-full bg-transparent text-base text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded-[12px] p-1.5 text-slate-400 hover:bg-[#172033] hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto divide-y divide-white/[0.04] p-2">
          {results.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-slate-400">
              No matching device, brand, or lesson found.
            </li>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIndex;
              const Icon =
                item.kind === 'device'
                  ? Box
                  : item.kind === 'brand'
                    ? Layers
                    : item.kind === 'lesson'
                      ? BookOpen
                      : Wrench;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      navigate(item.to);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-[12px] px-3.5 py-2.5 text-left transition-colors duration-[200ms] cursor-pointer ${
                      active ? 'bg-[#172033] text-slate-100' : 'text-slate-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          active ? 'text-[#22D3EE]' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">{item.label}</div>
                        <div className="truncate text-xs text-slate-400">{item.sublabel}</div>
                      </div>
                    </div>
                    <span className="text-xs text-slate-500 capitalize shrink-0">
                      {item.kind}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex items-center justify-between border-t border-white/[0.06] bg-[#0B0F17]/60 px-5 py-2.5 text-xs text-slate-400">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <Kbd>↑↓</Kbd> navigate
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Kbd>Enter</Kbd> open
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>Esc</Kbd> close
          </span>
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

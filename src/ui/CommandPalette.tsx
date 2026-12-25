import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { BookOpen, Box, Layers, Search, Wrench, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getBrands,
  getDevices,
  getFaultScenarios,
  getLessons,
} from '../data/loader';
import {
  ALL_DEVICE_CATEGORIES,
  CATALOG_GROUPS,
} from '../data/categories';
import { localizeFaultScenario, localizeLesson } from '../data/i18n';
import { useAppStore } from '../store/useAppStore';
import { animate, ANIME_DURATIONS, ANIME_EASES, stagger, useMotionReduced } from '../anim';
import { Kbd } from './primitives';
import { useFocusTrap } from './useFocusTrap';

interface CommandItem {
  id: string;
  label: string;
  sublabel: string;
  keywords?: string;
  kind: 'device' | 'category' | 'brand' | 'lesson' | 'fault';
  to: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const { t } = useTranslation('common');
  const { t: tCat } = useTranslation('catalog');
  const language = useAppStore((s) => s.language);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const reduced = useMotionReduced();
  const backdropRef = useRef<HTMLDivElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, modalRef);

  const allItems = useMemo<CommandItem[]>(() => {
    const groups: CommandItem[] = CATALOG_GROUPS.map((g) => ({
      id: `grp-${g.id}`,
      label: tCat(g.i18nKey),
      sublabel: g.categories.map((c) => tCat(`categories.${c}`)).slice(0, 4).join(' · '),
      keywords: g.keywords.join(' '),
      kind: 'category' as const,
      to: `/catalog?group=${encodeURIComponent(g.id)}`,
    }));
    const categories: CommandItem[] = ALL_DEVICE_CATEGORIES.filter((c) => c !== 'calibration').map(
      (cat) => ({
        id: `cat-${cat}`,
        label: tCat(`categories.${cat}`),
        sublabel: tCat('title'),
        keywords: cat,
        kind: 'category' as const,
        to: `/catalog?category=${encodeURIComponent(cat)}`,
      }),
    );
    const devices = getDevices().map((d) => ({
      id: `dev-${d.id}`,
      label: d.name,
      sublabel: `${d.model} · ${tCat(`categories.${d.category}`, { defaultValue: d.category })}`,
      keywords: `${d.category} ${d.brand} ${d.typicalIspRole}`,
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
    const lessons = getLessons().map((raw) => {
      const l = localizeLesson(raw, language);
      return {
        id: `lesson-${l.id}`,
        label: l.title,
        sublabel: l.subtitle,
        kind: 'lesson' as const,
        to: `/learn?tab=lessons&lesson=${encodeURIComponent(l.id)}`,
      };
    });
    const faults = getFaultScenarios().map((raw) => {
      const f = localizeFaultScenario(raw, language);
      return {
        id: `fault-${f.id}`,
        label: f.title,
        sublabel: `${f.symptom}`,
        kind: 'fault' as const,
        to: `/learn?tab=faults`,
      };
    });

    return [...devices, ...groups, ...categories, ...brands, ...lessons, ...faults];
  }, [language, tCat]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 12);
    return allItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.sublabel.toLowerCase().includes(q) ||
          (item.keywords?.toLowerCase().includes(q) ?? false),
      )
      .slice(0, 14);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open || reduced) return;
    const backdrop = backdropRef.current;
    const modal = modalRef.current;
    const a1 = backdrop
      ? animate(backdrop, { opacity: [0, 1], duration: 180, ease: ANIME_EASES.outQuad })
      : null;
    const a2 = modal
      ? animate(modal, {
          opacity: [0, 1],
          scale: [0.97, 1],
          translateY: [8, 0],
          duration: ANIME_DURATIONS.fast,
          ease: ANIME_EASES.outExpo,
        })
      : null;
    const items = modal?.querySelectorAll('li');
    const a3 =
      items && items.length > 0
        ? animate(items, {
            opacity: [0, 1],
            translateY: [6, 0],
            delay: stagger(20, { start: 40 }),
            duration: 240,
            ease: ANIME_EASES.outExpo,
          })
        : null;
    return () => {
      a1?.revert();
      a2?.revert();
      a3?.revert();
    };
  }, [open, reduced]);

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

  const kindLabel = (kind: CommandItem['kind']) => {
    if (kind === 'device') return t('palette.groupDevices');
    if (kind === 'category') return t('palette.groupCategories');
    if (kind === 'brand') return t('nav.catalog');
    if (kind === 'lesson') return t('nav.learn');
    return t('nav.labs');
  };

  if (!open) return null;

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#05080E]/75 px-4 pt-20 backdrop-blur-[12px]"
      role="dialog"
      aria-modal="true"
      aria-label={t('nav.openSearch')}
      onClick={onClose}
    >
      <div
        ref={modalRef}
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
            placeholder={t('palette.placeholder')}
            className="w-full bg-transparent text-base text-slate-100 placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t('actions.close')}
            className="rounded-[12px] p-1.5 text-slate-400 hover:bg-[#172033] hover:text-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto divide-y divide-white/[0.04] p-2">
          {results.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-slate-400">
              {t('palette.noResults')}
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
                    <span className="text-xs text-[var(--text-muted)] shrink-0">
                      {kindLabel(item.kind)}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-[#0B0F17]/60 px-5 py-2.5 text-xs text-slate-400">
          <span>{t('palette.hint')}</span>
          <span className="inline-flex items-center gap-1.5">
            <Kbd>Esc</Kbd> {t('actions.close')}
          </span>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHomeAnim } from './homeAnimContext';

export interface RackSectionItem {
  id: string;
  labelKey: string;
  unit: string;
}

export const HOME_RACK_SECTIONS: RackSectionItem[] = [
  { id: 'hero', labelKey: 'rackNav.hero', unit: '1U' },
  { id: 'brands', labelKey: 'rackNav.brands', unit: '2U' },
  { id: 'fiber-link', labelKey: 'rackNav.fiberLink', unit: '3U' },
  { id: 'learn', labelKey: 'rackNav.learn', unit: '4U' },
  { id: 'noc-cli', labelKey: 'rackNav.nocCli', unit: '5U' },
];

/**
 * 19-inch rack elevation rail index (1U–5U).
 * Signature domain-native navigation showing subtle persistent unit ticks
 * and active elevation readout.
 */
export function RackUnitNav() {
  const { t } = useTranslation('home');
  const { scrollToSection } = useHomeAnim();
  const [activeId, setActiveId] = useState<string>(HOME_RACK_SECTIONS[0].id);

  useEffect(() => {
    const sections = HOME_RACK_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el),
    );
    if (sections.length === 0) return;

    const handleScroll = () => {
      const markerY = window.innerHeight * 0.36;
      let current = sections[0].id;
      for (const el of sections) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= markerY) {
          current = el.id;
        }
      }
      setActiveId(current);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  return (
    <nav
      aria-label={t('rackNav.ariaLabel')}
      data-testid="rack-unit-nav"
      className="fixed right-2 lg:right-3 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-end gap-1 md:flex"
    >
      {/* Subtle 1U vertical rack spine */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-2 bottom-2 right-0 w-[1px] bg-white/[0.08]"
      />
      {HOME_RACK_SECTIONS.map((sec) => {
        const active = activeId === sec.id;
        const label = t(sec.labelKey);
        return (
          <button
            key={sec.id}
            type="button"
            onClick={() => scrollToSection(sec.id)}
            aria-label={t('rackNav.jumpTo', { label })}
            aria-current={active ? 'location' : undefined}
            data-active={String(active)}
            className="group relative flex items-center gap-2 py-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            <span
              className={`pointer-events-none rounded-[6px] border border-white/[0.08] bg-[#111419]/95 px-2 py-0.5 text-[13px] tracking-wide whitespace-nowrap transition-[opacity,transform] duration-150 ${
                active
                  ? 'text-[#22D3EE] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  : 'text-[var(--text-secondary)] opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100'
              }`}
            >
              <span className="font-mono font-semibold">{sec.unit}</span> · {label}
            </span>
            <span
              className={`font-mono text-[13px] leading-none tabular-nums transition-colors duration-150 ${
                active ? 'text-[#22D3EE] font-semibold' : 'text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'
              }`}
            >
              {sec.unit}
            </span>
            <span
              className={`relative block h-[2px] rounded-[1px] transition-[width,background-color] duration-[220ms] ease-out ${
                active
                  ? 'w-5 bg-[#22D3EE]'
                  : 'w-2.5 bg-white/[0.2] group-hover:w-4 group-hover:bg-white/[0.5]'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}

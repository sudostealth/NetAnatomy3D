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
      className="fixed right-1.5 lg:right-2.5 top-1/2 z-20 hidden -translate-y-1/2 flex-col items-end gap-2.5 md:flex"
    >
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
            className="group flex items-center gap-2 py-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            <span
              className={`pointer-events-none rounded-[6px] bg-[#111827]/90 px-2 py-0.5 text-[13px] tracking-wide whitespace-nowrap transition-[opacity,transform] duration-200 ${
                active
                  ? 'text-[#22D3EE] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                  : 'text-slate-400 opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100'
              }`}
            >
              <span className="font-mono">{sec.unit}</span> · {label}
            </span>
            <span
              className={`relative block h-[4px] rounded-[2px] transition-[width,background-color,box-shadow] duration-[260ms] ease-out ${
                active
                  ? 'w-7 bg-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.6)]'
                  : 'w-4 bg-white/[0.18] group-hover:w-6 group-hover:bg-white/[0.45]'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}

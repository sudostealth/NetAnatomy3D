import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';
import {
  animate,
  createDraggable,
  onScroll,
  stagger,
  ANIME_EASES,
} from '../../../anim';
import type { BrandData, DeviceData } from '../../../data/schemas';
import { useLocale } from '../../../lib/i18nFormat';
import { useHomeAnim } from './homeAnimContext';
import { WordSplitReveal } from './WordSplitReveal';

const BRAND_ACCENTS: Record<string, string> = {
  mikrotik: '#22D3EE',
  cisco: '#38BDF8',
  juniper: '#34D399',
  huawei: '#F87171',
  zte: '#60A5FA',
  vsol: '#A78BFA',
  bdcom: '#FBBF24',
  'c-data': '#22D3EE',
  fiberhome: '#34D399',
  'tp-link': '#2DD4BF',
  ubiquiti: '#3B82F6',
  corning: '#A78BFA',
  commscope: '#FBBF24',
  furukawa: '#38BDF8',
};

interface BrandScrollSectionProps {
  brands: BrandData[];
  devices: DeviceData[];
}

/**
 * "Explore by brand" — horizontal rail using Anime.js createDraggable
 * (container bounds, smooth inertia, snap) with stagger-in on viewport enter.
 */
export function BrandScrollSection({ brands, devices }: BrandScrollSectionProps) {
  const { t, n } = useLocale('home');
  const { reducedMotion } = useHomeAnim();
  const wrapperRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const countsByBrand = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of devices) {
      map.set(d.brand, (map.get(d.brand) ?? 0) + 1);
    }
    return map;
  }, [devices]);

  // Anime.js createDraggable on horizontal brand rail + enter stagger
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!wrapper || !viewport || !track) return;

    const drag = createDraggable(track, {
      y: false,
      container: viewport,
      containerFriction: 0.72,
      releaseEase: ANIME_EASES.outExpo,
      x: { snap: 120 },
    });

    if (reducedMotion) {
      return () => {
        drag.revert();
      };
    }

    let revealed = false;
    let revealAnim: ReturnType<typeof animate> | null = null;
    const chips = track.querySelectorAll('[data-brand-chip]');

    const reveal = () => {
      if (revealed) return;
      revealed = true;
      revealAnim = animate(chips, {
        opacity: [0, 1],
        translateY: [14, 0],
        duration: 460,
        delay: stagger(32, { from: 'first' }),
        ease: ANIME_EASES.outExpo,
      });
    };

    const obs = onScroll({
      target: wrapper,
      enter: 'bottom-=12% top',
      repeat: false,
      onEnter: reveal,
    });

    if (wrapper.getBoundingClientRect().top < window.innerHeight * 0.94) {
      reveal();
    }

    return () => {
      obs.revert();
      revealAnim?.revert();
      drag.revert();
    };
  }, [brands.length, reducedMotion]);

  return (
    <section
      id="brands"
      ref={wrapperRef}
      data-testid="brand-scroll-section"
      className="py-14 md:py-20 space-y-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <WordSplitReveal
            text={t('brands.title')}
            as="h2"
            className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
          />
          <p className="max-w-[65ch] text-base text-slate-400">
            {t('brands.subtitleDesktop')}
          </p>
        </div>
        <Link
          to="/catalog"
          data-cursor="link"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
        >
          {t('brands.browseCatalog')}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      <div
        ref={viewportRef}
        className="relative w-full overflow-x-auto pb-3 pt-2 [scrollbar-width:none] cursor-grab active:cursor-grabbing"
        style={{
          WebkitMaskImage:
            'linear-gradient(90deg, transparent 0%, black 3%, black 97%, transparent 100%)',
          maskImage:
            'linear-gradient(90deg, transparent 0%, black 3%, black 97%, transparent 100%)',
        }}
      >
        <div ref={trackRef} className="flex w-max items-center gap-3 px-2 will-change-transform">
          {brands.map((brand) => {
            const accent = BRAND_ACCENTS[brand.id] ?? '#22D3EE';
            const count = countsByBrand.get(brand.id) ?? 0;
            return (
              <Link
                key={brand.id}
                data-brand-chip
                to={`/catalog?brand=${encodeURIComponent(brand.id)}`}
                draggable={false}
                data-cursor="link"
                className="group relative inline-flex items-center gap-3 rounded-full border border-white/[0.08] bg-[#111827]/72 px-5 py-3 text-sm text-slate-200 whitespace-nowrap shrink-0 transition-[background-color,border-color,box-shadow] duration-[240ms] ease-out hover:border-[#22D3EE]/40 hover:bg-[#172033] hover:shadow-[0_10px_24px_-12px_rgba(34,211,238,0.28)]"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0 transition-transform duration-200 group-hover:scale-125"
                  style={{ backgroundColor: accent }}
                  aria-hidden="true"
                />
                <span className="font-medium group-hover:text-slate-100">{brand.name}</span>
                <span className="font-mono text-[13px] text-[#22D3EE] tabular-nums">
                  {count > 0 ? t('brands.modelsCount', { count: n(count) }) : t('brands.specsLabel')}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

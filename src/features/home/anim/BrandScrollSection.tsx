import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import type { BrandData, DeviceData } from '../../../data/schemas';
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
 * "Explore by brand" — ~120vh pinned horizontal scroll rail on desktop.
 * On mobile/reduced-motion/low-quality, degrades cleanly to a drag/scroll-snap row.
 */
export function BrandScrollSection({ brands, devices }: BrandScrollSectionProps) {
  const { disableRichMotion, isMobileViewport } = useHomeAnim();
  const wrapperRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [maxShift, setMaxShift] = useState(0);

  const countsByBrand = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of devices) {
      map.set(d.brand, (map.get(d.brand) ?? 0) + 1);
    }
    return map;
  }, [devices]);

  const usePinnedHorizontal = !disableRichMotion && !isMobileViewport && maxShift > 24;

  useEffect(() => {
    const measure = () => {
      if (!trackRef.current || !viewportRef.current) return;
      const overflow = Math.max(
        0,
        trackRef.current.scrollWidth - viewportRef.current.clientWidth + 16,
      );
      setMaxShift(overflow);
    };
    measure();
    window.addEventListener('resize', measure, { passive: true });
    return () => window.removeEventListener('resize', measure);
  }, [brands.length]);

  const { scrollYProgress } = useScroll({
    target: wrapperRef,
    offset: ['start end', 'end start'],
  });

  const translateX = useTransform(scrollYProgress, [0.22, 0.78], [0, -maxShift]);

  const chipItems = brands.map((brand) => {
    const accent = BRAND_ACCENTS[brand.id] ?? '#22D3EE';
    const count = countsByBrand.get(brand.id) ?? 0;
    return (
      <Link
        key={brand.id}
        to={`/catalog?brand=${encodeURIComponent(brand.id)}`}
        data-cursor="link"
        className="group relative inline-flex snap-start items-center gap-3 rounded-full border border-white/[0.08] bg-[#111827]/72 px-5 py-3 text-sm text-slate-200 whitespace-nowrap shrink-0 transition-[background-color,border-color,transform,box-shadow] duration-[240ms] ease-out hover:-translate-y-1 hover:border-[#22D3EE]/40 hover:bg-[#172033] hover:shadow-[0_10px_24px_-12px_rgba(34,211,238,0.28)]"
      >
        <span
          className="h-2.5 w-2.5 rounded-full shrink-0 transition-transform duration-200 group-hover:scale-125"
          style={{ backgroundColor: accent }}
          aria-hidden="true"
        />
        <span className="font-medium group-hover:text-slate-100">{brand.name}</span>
        <span className="max-w-0 overflow-hidden font-mono text-[11px] text-[#22D3EE] opacity-0 transition-[max-width,opacity,margin] duration-[240ms] ease-out group-hover:max-w-[90px] group-hover:opacity-100 group-focus-visible:max-w-[90px] group-focus-visible:opacity-100 tabular-nums">
          {count > 0 ? `${count} models` : 'Specs'}
        </span>
      </Link>
    );
  });

  if (disableRichMotion || isMobileViewport) {
    return (
      <section
        id="brands"
        ref={wrapperRef}
        className="py-14 md:py-20 space-y-6"
        data-testid="brand-scroll-section"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <WordSplitReveal
              text="Explore by brand"
              as="h2"
              className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
            />
            <p className="max-w-[65ch] text-base text-slate-400">
              Filter millimeter-accurate routers, OLTs, switches, and optics by vendor.
            </p>
          </div>
          <Link
            to="/catalog"
            data-cursor="link"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
          >
            Browse catalog
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div
          ref={viewportRef}
          className="flex snap-x snap-mandatory items-center gap-3 overflow-x-auto pb-3 pt-1 [scrollbar-width:thin]"
        >
          <div ref={trackRef} className="flex items-center gap-3">
            {chipItems}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      id="brands"
      ref={wrapperRef}
      data-testid="brand-scroll-section"
      className="relative"
      style={{ height: '120vh' }}
    >
      <div className="sticky top-[88px] flex h-[calc(100vh-110px)] flex-col justify-center space-y-8 overflow-x-clip">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <WordSplitReveal
              text="Explore by brand"
              as="h2"
              className="text-[30px] leading-[1.2] font-semibold tracking-tight text-slate-100"
            />
            <p className="max-w-[65ch] text-base text-slate-400">
              Scroll to sweep vendors — hover any chip to see catalog model count.
            </p>
          </div>
          <Link
            to="/catalog"
            data-cursor="link"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
          >
            Browse catalog
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div
          ref={viewportRef}
          className="relative w-full overflow-x-clip py-3"
          style={{
            WebkitMaskImage:
              'linear-gradient(90deg, transparent 0%, black 4%, black 96%, transparent 100%)',
            maskImage:
              'linear-gradient(90deg, transparent 0%, black 4%, black 96%, transparent 100%)',
          }}
        >
          <motion.div
            ref={trackRef}
            style={usePinnedHorizontal ? { x: translateX } : undefined}
            className="flex w-max items-center gap-3.5 px-2"
          >
            {chipItems}
          </motion.div>
        </div>
      </div>
    </section>
  );
}

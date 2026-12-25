import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ArrowRight, Check, Search, SlidersHorizontal, X } from 'lucide-react';
import { animate, ANIME_EASES, stagger, useMotionReduced } from '../../anim';
import {
  getBrands,
  getCables,
  getConnectors,
  getDeviceMaxSpeedGbps,
  getDevices,
  getModules,
} from '../../data/loader';
import {
  ALL_DEVICE_CATEGORIES,
  CATALOG_GROUPS,
  countDevicesByGroup,
  getCatalogGroupByCategory,
  isValidCatalogGroupId,
  isValidDeviceCategory,
  type CatalogGroupId,
} from '../../data/categories';
import type { DeviceCategory, DeviceData } from '../../data/schemas';
import { useAppStore } from '../../store/useAppStore';
import { useLocale } from '../../lib/i18nFormat';
import { countPhysicalPorts } from '../../lib/deviceCounts';
import { localizeDeviceRole } from '../../data/i18n';
import {
  getCachedDeviceThumbnail,
  requestDeviceThumbnail,
} from '../../three/thumbnailRenderer';
import { GlossaryText } from '../../ui/GlossaryTerm';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Pill,
  Skeleton,
} from '../../ui/primitives';

type CatalogSection = 'devices' | 'modules' | 'cables' | 'connectors';

const CATEGORY_IDS: Array<'all' | DeviceCategory> = ['all', ...ALL_DEVICE_CATEGORIES];

function DeviceThumbnail({ device, openLabel }: { device: DeviceData; openLabel: string }) {
  const theme = useAppStore((s) => s.theme);
  const staticThumb = `/thumbs/${device.id}-360${theme === 'light' ? '-light' : ''}.svg`;
  const [src, setSrc] = useState<string | undefined>(() =>
    getCachedDeviceThumbnail(device.id, theme) ?? staticThumb,
  );
  const [triedFallback, setTriedFallback] = useState(false);

  useEffect(() => {
    setTriedFallback(false);
    setSrc(getCachedDeviceThumbnail(device.id, theme) ?? staticThumb);
  }, [device.id, staticThumb, theme]);

  const handleImgError = () => {
    if (triedFallback) return;
    setTriedFallback(true);
    requestDeviceThumbnail(device, theme).then((url) => setSrc(url));
  };

  return (
    <div className="relative h-48 w-full overflow-hidden rounded-[12px] bg-[#090D16]">
      {src ? (
        <img
          src={src}
          alt={`${device.name} 3D preview`}
          onError={handleImgError}
          className="h-full w-full object-cover transition-transform duration-[320ms] ease-out group-hover:scale-[1.04]"
        />
      ) : (
        <Skeleton className="h-full w-full" rounded="control" />
      )}

      {/* Soft bottom scrim for hover "Open in 3D" cue */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0B0F17]/90 via-[#0B0F17]/40 to-transparent opacity-0 transition-opacity duration-[240ms] ease-out group-hover:opacity-100"
      />
      <span className="pointer-events-none absolute right-3 bottom-3 inline-flex translate-y-1.5 items-center gap-1.5 rounded-full bg-[#22D3EE] px-3 py-1 text-xs font-semibold text-[#0B0F17] opacity-0 shadow-[0_6px_18px_-6px_rgba(34,211,238,0.65)] transition-[opacity,transform] duration-[240ms] ease-out group-hover:translate-y-0 group-hover:opacity-100">
        {openLabel}
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </span>

      <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-full bg-[#111827]/85 px-2.5 py-0.5 font-mono text-[13px] text-slate-300">
        {device.formFactor}
      </span>
    </div>
  );
}

function DeviceCardSkeleton() {
  return (
    <Card className="p-5 space-y-4">
      <Skeleton className="h-48 w-full" rounded="control" />
      <div className="space-y-2">
        <Skeleton className="h-3.5 w-24" rounded="pill" />
        <Skeleton className="h-6 w-3/4" rounded="control" />
        <Skeleton className="h-4 w-full" rounded="control" />
      </div>
    </Card>
  );
}

function deviceSupportsPortType(device: DeviceData, portFilter: string): boolean {
  if (portFilter === 'all') return true;
  if (device.ports.some((p) => p.type === portFilter)) return true;
  if (
    device.slots.some(
      (s) =>
        s.acceptedModuleTypes.includes(portFilter) ||
        (portFilter === 'PON' && s.acceptedModuleTypes.some((m) => m.includes('PON'))),
    )
  ) {
    return true;
  }
  return false;
}

function deviceSupportsPonType(device: DeviceData, ponFilter: string): boolean {
  if (ponFilter === 'all') return true;
  if (device.ports.some((p) => p.ponType === ponFilter)) return true;
  if (
    device.slots.some((s) =>
      s.acceptedModuleTypes.some((m) => m.toUpperCase().includes(ponFilter)),
    )
  ) {
    return true;
  }
  return false;
}

const SPEED_LABELS: Record<string, string> = {
  '1': '1G+',
  '2.5': '2.5G+',
  '10': '10G+',
  '25': '25G+',
  '40': '40G+',
};

export function CatalogPage() {
  const { t, isBn, n } = useLocale('catalog');
  const [searchParams, setSearchParams] = useSearchParams();

  const categories = useMemo(
    () =>
      CATEGORY_IDS.map((id) => ({
        id,
        label:
          id === 'access-point'
            ? isBn
              ? 'অ্যাক্সেস পয়েন্ট'
              : 'Access Points'
            : t(`categories.${id}`),
      })),
    [isBn, t],
  );

  const brands = getBrands();
  const devices = getDevices();
  const modules = getModules();
  const cables = getCables();
  const connectors = getConnectors();

  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompareId = useAppStore((s) => s.toggleCompareId);
  const clearCompareIds = useAppStore((s) => s.clearCompareIds);

  const brandParam = searchParams.get('brand');
  const groupParam = searchParams.get('group');
  const categoryParam = searchParams.get('category');
  const [section, setSection] = useState<CatalogSection>('devices');
  const [selectedBrand, setSelectedBrand] = useState<string>(
    brandParam && brands.some((b) => b.id === brandParam) ? brandParam : 'all',
  );
  const [selectedGroup, setSelectedGroup] = useState<'all' | CatalogGroupId>(
    isValidCatalogGroupId(groupParam) ? groupParam : 'all',
  );
  const [selectedCategory, setSelectedCategory] = useState<'all' | DeviceCategory>(
    isValidDeviceCategory(categoryParam) ? categoryParam : 'all',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [speedFilter, setSpeedFilter] = useState<string>('all');
  const [portFilter, setPortFilter] = useState<string>('all');
  const [ponFilter, setPonFilter] = useState<string>('all');
  const [compareOnly, setCompareOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [gridLoading, setGridLoading] = useState(true);
  const segListRef = useRef<HTMLDivElement>(null);
  const segPillRef = useRef<HTMLSpanElement>(null);
  const deviceGridRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useMotionReduced();

  useEffect(() => {
    const id = window.setTimeout(() => setGridLoading(false), 120);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (brandParam && brands.some((b) => b.id === brandParam)) {
      setSelectedBrand(brandParam);
      setSection('devices');
    } else if (brandParam === null) {
      setSelectedBrand('all');
    }
  }, [brandParam, brands]);

  useEffect(() => {
    if (isValidCatalogGroupId(groupParam)) {
      setSelectedGroup(groupParam);
      setSection('devices');
    } else if (groupParam === null) {
      setSelectedGroup('all');
    }
  }, [groupParam]);

  useEffect(() => {
    if (isValidDeviceCategory(categoryParam)) {
      setSelectedCategory(categoryParam);
      setSection('devices');
    } else if (categoryParam === null) {
      setSelectedCategory('all');
    }
  }, [categoryParam]);

  const handleSelectBrand = (brandId: string) => {
    setSelectedBrand(brandId);
    const nextParams = new URLSearchParams(searchParams);
    if (brandId === 'all') {
      nextParams.delete('brand');
    } else {
      nextParams.set('brand', brandId);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleSelectGroup = (groupId: 'all' | CatalogGroupId) => {
    setSelectedGroup(groupId);
    setSelectedCategory('all');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('category');
    if (groupId === 'all') {
      nextParams.delete('group');
    } else {
      nextParams.set('group', groupId);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleSelectCategory = (catId: 'all' | DeviceCategory) => {
    setSelectedCategory(catId);
    const nextParams = new URLSearchParams(searchParams);
    if (catId === 'all') {
      nextParams.delete('category');
    } else {
      nextParams.set('category', catId);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const brandNameMap = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);

  const brandDeviceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of devices) {
      counts.set(d.brand, (counts.get(d.brand) ?? 0) + 1);
    }
    return counts;
  }, [devices]);

  const groupDeviceCounts = useMemo(() => countDevicesByGroup(devices), [devices]);

  const visibleCategories = useMemo(() => {
    if (selectedGroup === 'all') {
      // Keep default row scannable: show populated categories + active group entries
      const populated = new Set<DeviceCategory>(devices.map((d) => d.category));
      return categories.filter((c) => c.id === 'all' || populated.has(c.id));
    }
    const meta = CATALOG_GROUPS.find((g) => g.id === selectedGroup);
    if (!meta) return categories;
    const allowed = new Set<DeviceCategory>(meta.categories);
    return categories.filter((c) => c.id === 'all' || allowed.has(c.id));
  }, [categories, devices, selectedGroup]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices.filter((dev) => {
      if (selectedBrand !== 'all' && dev.brand !== selectedBrand) return false;
      if (selectedGroup !== 'all' && getCatalogGroupByCategory(dev.category) !== selectedGroup) {
        return false;
      }
      if (selectedCategory !== 'all' && dev.category !== selectedCategory) return false;
      if (!deviceSupportsPortType(dev, portFilter)) return false;
      if (!deviceSupportsPonType(dev, ponFilter)) return false;
      if (compareOnly && !compareIds.includes(dev.id)) return false;

      if (speedFilter !== 'all') {
        const targetGbps = Number(speedFilter);
        if (getDeviceMaxSpeedGbps(dev) < targetGbps) return false;
      }

      if (q) {
        const hay =
          `${dev.name} ${dev.model} ${dev.brand} ${dev.category} ${dev.typicalIspRole} ${dev.datasheetNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    compareIds,
    compareOnly,
    devices,
    ponFilter,
    portFilter,
    searchQuery,
    selectedBrand,
    selectedCategory,
    selectedGroup,
    speedFilter,
  ]);

  // Sliding spring pill for Devices / Optics / Cables / Connectors
  useEffect(() => {
    const list = segListRef.current;
    const pill = segPillRef.current;
    if (!list || !pill) return;
    const activeBtn = list.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!activeBtn) {
      pill.style.opacity = '0';
      return;
    }
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    const scaleX = Math.max(0.01, w / 100);
    pill.style.width = '100px';
    pill.style.transformOrigin = 'left center';
    if (reducedMotion) {
      pill.style.opacity = '1';
      pill.style.transform = `translateX(${x}px) scaleX(${scaleX})`;
      return;
    }
    const anim = animate(pill, {
      translateX: x,
      scaleX,
      opacity: 1,
      duration: 300,
      ease: ANIME_EASES.springSnap,
    });
    return () => {
      anim.pause();
    };
  }, [section, reducedMotion]);

  // Stagger-in device cards whenever filters change
  useEffect(() => {
    if (section !== 'devices' || gridLoading || reducedMotion) return;
    const grid = deviceGridRef.current;
    if (!grid) return;
    const cards = grid.querySelectorAll('.catalog-card-item');
    if (cards.length === 0) return;
    const anim = animate(cards, {
      opacity: [0, 1],
      translateY: [10, 0],
      delay: stagger(35, { from: 'first' }),
      duration: 320,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [section, gridLoading, selectedBrand, selectedGroup, selectedCategory, speedFilter, portFilter, ponFilter, compareOnly, searchQuery, reducedMotion]);

  const filteredModules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return modules;
    return modules.filter((m) =>
      `${m.name} ${m.type} ${m.speed} ${m.connector} ${m.whatIsIt}`.toLowerCase().includes(q),
    );
  }, [modules, searchQuery]);

  const filteredCables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return cables;
    return cables.filter((c) =>
      `${c.name} ${c.fiberStandard} ${c.connectorA} ${c.connectorB} ${c.whatIsIt}`
        .toLowerCase()
        .includes(q),
    );
  }, [cables, searchQuery]);

  const filteredConnectors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return connectors;
    return connectors.filter((c) =>
      `${c.name} ${c.medium} ${c.polish} ${c.housingColor} ${c.whatIsIt}`
        .toLowerCase()
        .includes(q),
    );
  }, [connectors, searchQuery]);

  const compareDevices = useMemo(
    () =>
      compareIds
        .map((id) => devices.find((d) => d.id === id))
        .filter((d): d is DeviceData => Boolean(d)),
    [compareIds, devices],
  );

  const resetAllFilters = () => {
    setSelectedBrand('all');
    setSelectedGroup('all');
    setSelectedCategory('all');
    setSearchQuery('');
    setSpeedFilter('all');
    setPortFilter('all');
    setPonFilter('all');
    setCompareOnly(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('brand');
    nextParams.delete('group');
    nextParams.delete('category');
    setSearchParams(nextParams, { replace: true });
  };

  // Removable active filter chips (shown inline below category row)
  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onRemove: () => void }> = [];
    if (selectedBrand !== 'all') {
      chips.push({
        id: 'brand',
        label: `${isBn ? 'ব্র্যান্ড' : 'Brand'}: ${brandNameMap.get(selectedBrand) ?? selectedBrand}`,
        onRemove: () => handleSelectBrand('all'),
      });
    }
    if (selectedGroup !== 'all') {
      chips.push({
        id: 'group',
        label: t(`groups.${selectedGroup}`),
        onRemove: () => handleSelectGroup('all'),
      });
    }
    if (selectedCategory !== 'all') {
      const catLabel = categories.find((c) => c.id === selectedCategory)?.label ?? selectedCategory;
      chips.push({
        id: 'category',
        label: catLabel,
        onRemove: () => handleSelectCategory('all'),
      });
    }
    if (speedFilter !== 'all') {
      chips.push({
        id: 'speed',
        label: `Min ${SPEED_LABELS[speedFilter] ?? `${speedFilter}G+`}`,
        onRemove: () => setSpeedFilter('all'),
      });
    }
    if (portFilter !== 'all') {
      chips.push({
        id: 'port',
        label: `Port: ${portFilter}`,
        onRemove: () => setPortFilter('all'),
      });
    }
    if (ponFilter !== 'all') {
      chips.push({
        id: 'pon',
        label: `PON: ${ponFilter}`,
        onRemove: () => setPonFilter('all'),
      });
    }
    if (compareOnly) {
      chips.push({
        id: 'compare',
        label: isBn ? 'শুধু তুলনায় থাকা' : 'In Compare only',
        onRemove: () => setCompareOnly(false),
      });
    }
    return chips;
  }, [brandNameMap, categories, compareOnly, isBn, ponFilter, portFilter, selectedBrand, selectedCategory, selectedGroup, speedFilter, t]);

  const drawerFilterCount =
    (speedFilter !== 'all' ? 1 : 0) +
    (portFilter !== 'all' ? 1 : 0) +
    (ponFilter !== 'all' ? 1 : 0) +
    (compareOnly ? 1 : 0);

  const segmentItems: Array<{ id: CatalogSection; label: string; count: number }> = [
    { id: 'devices', label: t('tabs.devices'), count: devices.length },
    { id: 'modules', label: t('tabs.optics'), count: modules.length },
    { id: 'cables', label: t('tabs.cables'), count: cables.length },
    { id: 'connectors', label: t('tabs.connectors'), count: connectors.length },
  ];

  return (
    <main className="relative z-10 mx-auto max-w-[1440px] space-y-6 px-5 py-6 md:py-8 pb-32 sm:px-6">
      {/* Hardware workbench toolbar: left-aligned heading + right gallery link */}
      <header className="space-y-4 border-b border-white/[0.07] pb-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="space-y-1">
            <h1 className="text-[28px] sm:text-[34px] leading-[1.12] font-bold tracking-tight text-slate-100">
              {t('title')}
            </h1>
            <p className="max-w-[65ch] text-[15px] leading-[1.55] text-slate-400">
              {t('subtitle')}
            </p>
          </div>
          <Link
            to="/devices-gallery"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-400 transition-colors hover:text-[#22D3EE] whitespace-nowrap shrink-0"
          >
            {t('blueprintGallery')}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Recessed workbench search + Filters trigger */}
          <div className="flex w-full max-w-2xl items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('searchPlaceholder')}
                aria-label={t('searchPlaceholder')}
                className="h-10 w-full rounded-[8px] border border-white/[0.1] bg-[#0B0F17]/90 pr-9 pl-10 text-[14px] text-slate-100 placeholder:text-[var(--text-muted)] transition-colors focus:border-[#22D3EE] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={isBn ? 'অনুসন্ধান মুছুন' : 'Clear search'}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-[6px] p-1 text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            {section === 'devices' && (
              <button
                type="button"
                data-testid="catalog-filters-btn"
                onClick={() => setFiltersOpen(true)}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-[8px] border px-3.5 text-[14px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  drawerFilterCount > 0
                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#22D3EE]'
                    : 'border-white/[0.1] bg-[#111827] text-slate-200 hover:bg-[#172033]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('filtersButton')}</span>
                {drawerFilterCount > 0 && (
                  <span className="flex h-5 min-w-[20px] items-center justify-center rounded-[4px] bg-[#22D3EE] px-1.5 font-mono text-[13px] font-semibold text-[#0B0F17] tabular-nums">
                    {n(drawerFilterCount)}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Animated segmented control: Devices / Optics / Cables / Connectors */}
          <div
            ref={segListRef}
            role="tablist"
            aria-label="Catalog resource type"
            className="relative inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[8px] border border-white/[0.08] bg-[#0B0F17]/90 p-1"
          >
            <span
              ref={segPillRef}
              aria-hidden="true"
              style={{ opacity: 0 }}
              className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-[6px] bg-[#22D3EE]"
            />
            {segmentItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSection(item.id)}
                  className={`relative inline-flex items-center gap-1 sm:gap-1.5 rounded-[6px] px-2.5 sm:px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-[#0B0F17]' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <span className="relative z-10">{item.label}</span>
                  <span
                    className={`relative z-10 hidden sm:inline font-mono text-[13px] tabular-nums ${
                      active ? 'text-[#0B0F17]/75' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {n(item.count)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {section === 'devices' && (
        <div className="space-y-6">
          {/* Brand horizontal scrollable text pills (logo-free, with count) */}
          <div className="space-y-3">
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1 pr-6 [scrollbar-width:thin]"
              style={{
                WebkitMaskImage:
                  'linear-gradient(90deg, black 0%, black 94%, transparent 100%)',
                maskImage: 'linear-gradient(90deg, black 0%, black 94%, transparent 100%)',
              }}
              role="group"
              aria-label="Filter by brand"
            >
              <button
                type="button"
                aria-pressed={selectedBrand === 'all'}
                onClick={() => handleSelectBrand('all')}
                className={`inline-flex shrink-0 items-center gap-2 rounded-[8px] border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedBrand === 'all'
                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/14 text-[#22D3EE]'
                    : 'border-white/[0.07] bg-[#111827] text-slate-300 hover:bg-[#172033] hover:text-slate-100'
                }`}
              >
                <span>{t('allBrands')}</span>
                <span className="font-mono text-[13px] opacity-75 tabular-nums">
                  {n(devices.length)}
                </span>
              </button>

              {brands.map((brand) => {
                const count = brandDeviceCounts.get(brand.id) ?? 0;
                if (count === 0) return null;
                const active = selectedBrand === brand.id;
                return (
                  <button
                    key={brand.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectBrand(active ? 'all' : brand.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-[8px] border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'border-[#22D3EE]/50 bg-[#22D3EE]/14 text-[#22D3EE]'
                        : 'border-white/[0.07] bg-[#111827] text-slate-300 hover:bg-[#172033] hover:text-slate-100'
                    }`}
                  >
                    <span>{brand.name}</span>
                    <span className="font-mono text-[13px] opacity-70 tabular-nums">{n(count)}</span>
                  </button>
                );
              })}
            </div>

            {/* ADD-0 category group row */}
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]"
              role="group"
              aria-label={t('groups.all')}
              data-testid="catalog-group-filters"
            >
              <button
                type="button"
                aria-pressed={selectedGroup === 'all'}
                onClick={() => handleSelectGroup('all')}
                className={`inline-flex shrink-0 items-center gap-2 rounded-[8px] border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  selectedGroup === 'all'
                    ? 'border-[#5EEAD4]/50 bg-[#22D3EE]/16 text-[#5EEAD4]'
                    : 'border-white/[0.08] bg-[#111827] text-[var(--text-secondary)] hover:bg-[#172033] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{t('groups.all')}</span>
                <span className="font-mono text-[13px] opacity-80 tabular-nums">{n(devices.length)}</span>
              </button>
              {CATALOG_GROUPS.map((group) => {
                const active = selectedGroup === group.id;
                const count = groupDeviceCounts[group.id];
                return (
                  <button
                    key={group.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectGroup(active ? 'all' : group.id)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-[8px] border px-3 py-1.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'border-[#5EEAD4]/50 bg-[#22D3EE]/16 text-[#5EEAD4]'
                        : 'border-white/[0.08] bg-[#111827] text-[var(--text-secondary)] hover:bg-[#172033] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{t(group.i18nKey)}</span>
                    <span className="font-mono text-[13px] text-[var(--text-muted)] tabular-nums">
                      {n(count)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* ONE row of category pills */}
            <div
              className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]"
              role="group"
              aria-label="Device category filter"
            >
              {visibleCategories.map((cat) => (
                <Pill
                  key={cat.id}
                  active={selectedCategory === cat.id}
                  onClick={() => handleSelectCategory(cat.id)}
                >
                  <span className="whitespace-nowrap">{cat.label}</span>
                </Pill>
              ))}
            </div>

            {/* Active filters shown as removable chips */}
            {activeFilterChips.length > 0 && (
              <div
                className="flex flex-wrap items-center gap-2 pt-1"
                data-testid="active-filter-chips"
              >
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onRemove}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3 py-1 text-xs font-medium text-[#A5F3FC] hover:bg-[#22D3EE]/20 cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="text-xs text-slate-400 hover:text-slate-100 ml-1 cursor-pointer"
                >
                  {t('clearFilters')}
                </button>
              </div>
            )}
          </div>

          {/* Device Grid (3 / 2 / 1 columns) with loading skeletons */}
          {gridLoading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <DeviceCardSkeleton key={idx} />
              ))}
            </div>
          ) : filteredDevices.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" aria-hidden="true" />}
              title={t('emptyTitle')}
              description={
                selectedGroup !== 'all' && groupDeviceCounts[selectedGroup] === 0
                  ? t('emptyGroupDesc')
                  : t('emptyDesc')
              }
              action={
                <Button variant="primary" onClick={resetAllFilters}>
                  {t('clearFilters')}
                </Button>
              }
            />
          ) : (
            <div ref={deviceGridRef} className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {filteredDevices.map((device) => {
                const isCompared = compareIds.includes(device.id);
                return (
                  <Card
                    key={device.id}
                    interactive
                    className="catalog-card-item group relative flex flex-col justify-between p-5 transition-[transform,box-shadow,background-color] duration-[240ms] ease-out hover:-translate-y-1 hover:bg-[#172033]/75"
                  >
                    <Link
                      to={`/device/${device.id}`}
                      className="block space-y-3.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE] rounded-[12px]"
                    >
                      <DeviceThumbnail device={device} openLabel={t('openIn3D')} />

                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="truncate">
                            {brandNameMap.get(device.brand) ?? device.brand}
                          </span>
                          <span className="font-mono text-slate-400 tabular-nums shrink-0">
                            {n(countPhysicalPorts(device))} {t('card.ports')}
                          </span>
                        </div>
                        <h3 className="text-[19px] leading-[1.25] font-semibold text-slate-100 group-hover:text-white">
                          {device.model}
                        </h3>
                        <p className="text-sm leading-[1.5] text-slate-400 line-clamp-1">
                          {localizeDeviceRole(device.typicalIspRole, isBn ? 'bn' : 'en')}
                        </p>
                      </div>
                    </Link>

                    <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                      <Link
                        to={`/device/${device.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap"
                      >
                        {t('openIn3D')}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => toggleCompareId(device.id)}
                        aria-pressed={isCompared}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          isCompared
                            ? 'bg-[#34D399]/14 text-[#34D399]'
                            : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                        }`}
                      >
                        {isCompared && <Check className="h-3 w-3" aria-hidden="true" />}
                        {isCompared ? t('card.inCompare') : t('card.addCompare')}
                      </button>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {section === 'modules' && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredModules.map((mod) => (
            <Card key={mod.id} className="space-y-4 p-6">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{mod.type}</span>
                <span className="font-mono text-[#22D3EE] tabular-nums">{mod.speed}</span>
              </div>
              <h3 className="text-[20px] leading-[1.3] font-semibold text-slate-100">{mod.name}</h3>
              <p className="text-sm leading-[1.6] text-slate-400">
                <GlossaryText text={mod.whatIsIt} />
              </p>
              <dl className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4 text-xs">
                <div>
                  <dt className="text-slate-400">{t('card.wavelengthTxRx')}</dt>
                  <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
                    {n(String(mod.wavelengthTx ?? '—'))} / {n(String(mod.wavelengthRx ?? '—'))} nm
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">{t('card.connectorReach')}</dt>
                  <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
                    {mod.connector} · {n(mod.reachKm)} km
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">{t('card.txRxSens')}</dt>
                  <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
                    {mod.txPowerDbm ? `${n(mod.txPowerDbm[0])}..${n(mod.txPowerDbm[1])} dBm` : '—'} /{' '}
                    {mod.rxSensitivityDbm !== undefined ? `${n(mod.rxSensitivityDbm)} dBm` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">{t('card.bidiPonClass')}</dt>
                  <dd className="mt-0.5 font-mono text-slate-100">
                    {mod.bidi ? t('card.singleFiberBidi') : t('card.duplex')} · {mod.ponClass ?? 'N/A'}
                  </dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>
      )}

      {section === 'cables' && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCables.map((cable) => (
            <Card key={cable.id} className="space-y-4 p-6">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{cable.fiberStandard}</span>
                <span className="font-mono text-[#22D3EE]">{cable.jacketColor}</span>
              </div>
              <h3 className="text-[20px] leading-[1.3] font-semibold text-slate-100">
                {cable.name}
              </h3>
              <p className="text-sm leading-[1.6] text-slate-400">
                <GlossaryText text={cable.whatIsIt} />
              </p>
              <dl className="grid grid-cols-2 gap-3 border-t border-white/[0.06] pt-4 text-xs">
                <div>
                  <dt className="text-slate-400">{t('card.ends')}</dt>
                  <dd className="mt-0.5 font-mono text-slate-100">
                    {cable.connectorA} ↔ {cable.connectorB}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">{t('card.maxSpeedReach')}</dt>
                  <dd className="mt-0.5 font-mono text-slate-100 tabular-nums">
                    {n(cable.maxSpeedGbps)}G · {n(cable.maxReachM)} m
                  </dd>
                </div>
              </dl>
            </Card>
          ))}
        </div>
      )}

      {section === 'connectors' && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredConnectors.map((conn) => (
            <Card key={conn.id} className="space-y-4 p-6">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{conn.medium}</span>
                <span className="font-mono text-[#22D3EE]">{conn.housingColor}</span>
              </div>
              <h3 className="text-[20px] leading-[1.3] font-semibold text-slate-100">
                {conn.name}
              </h3>
              <p className="text-sm leading-[1.6] text-slate-400">
                <GlossaryText text={conn.whatIsIt} />
              </p>
              <dl className="space-y-1.5 border-t border-white/[0.06] pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-400">{t('card.polish')}</dt>
                  <dd className="font-mono text-slate-100">{conn.polish}</dd>
                </div>
                {conn.ferruleDiameterMm && (
                  <div className="flex justify-between">
                    <dt className="text-slate-400">{t('card.ferrule')}</dt>
                    <dd className="font-mono text-slate-100 tabular-nums">
                      {n(conn.ferruleDiameterMm)} mm
                    </dd>
                  </div>
                )}
                {conn.returnLossDb && (
                  <div className="flex justify-between">
                    <dt className="text-slate-400">{t('card.returnLoss')}</dt>
                    <dd className="font-mono text-slate-100 tabular-nums">
                      &gt; {n(conn.returnLossDb)} dB
                    </dd>
                  </div>
                )}
              </dl>
            </Card>
          ))}
        </div>
      )}

      {/* Right Filters Drawer */}
      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t('filtersTitle')}
        subtitle={
          isBn
            ? 'গতি, পোর্ট টাইপ, PON স্ট্যান্ডার্ড বা তুলনা তালিকা দিয়ে হার্ডওয়্যার ফিল্টার করুন।'
            : 'Narrow hardware by minimum speed, interface type, PON standard, or compare list.'
        }
        footer={
          <div className="flex items-center justify-between gap-3">
            <Button variant="quiet" size="sm" onClick={resetAllFilters}>
              {t('clearFilters')}
            </Button>
            <Button variant="primary" size="sm" onClick={() => setFiltersOpen(false)}>
              {n(t('resultsCount', { count: filteredDevices.length }))}
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-200">{t('filters.minSpeed')}</span>
            <select
              value={speedFilter}
              onChange={(e) => setSpeedFilter(e.target.value)}
              className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
            >
              <option value="all">{t('filters.any')}</option>
              <option value="1">{n('1 Gbps+')}</option>
              <option value="2.5">{n('2.5 Gbps+')}</option>
              <option value="10">{n('10 Gbps+')}</option>
              <option value="25">{n('25 Gbps+')}</option>
              <option value="40">{n('40 Gbps+')}</option>
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-200">{t('filters.portType')}</span>
            <select
              value={portFilter}
              onChange={(e) => setPortFilter(e.target.value)}
              className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
            >
              <option value="all">{t('filters.any')}</option>
              <option value="RJ45">RJ45 Copper</option>
              <option value="SFP">SFP (1G)</option>
              <option value="SFP+">SFP+ (10G)</option>
              <option value="SFP28">SFP28 (25G)</option>
              <option value="QSFP+">QSFP+ / QSFP28</option>
              <option value="SC/APC">SC/APC Fiber</option>
              <option value="SC/UPC">SC/UPC Fiber</option>
              <option value="PON">PON OLT Slots</option>
            </select>
          </label>

          <label className="block space-y-2">
            <span className="text-sm font-medium text-slate-200">{t('filters.ponType')}</span>
            <select
              value={ponFilter}
              onChange={(e) => setPonFilter(e.target.value)}
              className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
            >
              <option value="all">{t('filters.any')}</option>
              <option value="GPON">GPON</option>
              <option value="EPON">EPON</option>
              <option value="XGS-PON">XGS-PON</option>
              <option value="XPON">XPON (Dual)</option>
            </select>
          </label>

          <div className="space-y-3 border-t border-white/[0.06] pt-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-200">
                {n(t('filters.compareSelected', { count: compareIds.length }))}
              </span>
              <Badge tone={compareIds.length > 0 ? 'cyan' : 'neutral'}>
                {n(`${compareIds.length}/3`)}
              </Badge>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-[12px] bg-[#0B0F17] px-4 py-3 text-sm text-slate-200 cursor-pointer">
              <span>{isBn ? 'শুধু তুলনার ডিভাইস দেখান' : 'Show only compared devices'}</span>
              <input
                type="checkbox"
                checked={compareOnly}
                onChange={(e) => setCompareOnly(e.target.checked)}
                className="h-4 w-4 accent-[#22D3EE]"
              />
            </label>
            {compareDevices.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {compareDevices.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleCompareId(d.id)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#172033] px-3 py-1 font-mono text-xs text-slate-200 hover:text-white cursor-pointer"
                  >
                    <span>{d.model}</span>
                    <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            <Button to="/compare" variant="ghost" size="sm" className="w-full justify-center">
              {t('filters.compareAction')}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Drawer>

      {/* Floating Comparison Bar */}
      {compareDevices.length > 0 && (
        <div className="fixed inset-x-0 bottom-5 z-30 mx-auto max-w-3xl px-4">
          <Card
            variant="raised"
            bordered
            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
              <span className="font-semibold text-[#22D3EE]">
                {n(t('filters.compareSelected', { count: compareDevices.length }))}:
              </span>
              {compareDevices.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => toggleCompareId(d.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] px-3 py-1 font-mono text-xs text-slate-200 hover:text-white cursor-pointer"
                >
                  <span>{d.model}</span>
                  <X className="h-3 w-3 text-slate-400" aria-hidden="true" />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="quiet" size="sm" onClick={clearCompareIds}>
                {isBn ? 'মুছুন' : 'Clear'}
              </Button>
              <Button to="/compare" variant="primary" size="sm">
                {t('filters.compareAction')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          </Card>
        </div>
      )}
    </main>
  );
}

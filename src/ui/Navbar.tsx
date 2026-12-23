import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Box,
  Cable,
  ChevronDown,
  ClipboardCheck,
  Gauge,
  Globe,
  Layers,
  Menu,
  Network,
  Search,
  Server,
  Wrench,
  X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Kbd } from './primitives';
import { CommandPalette } from './CommandPalette';
import { animate, createDrawable, stagger, ANIME_DURATIONS, ANIME_EASES, useMotionReduced } from '../anim';
import { ScrollFiberProgress } from '../features/home/anim/ScrollFiberProgress';
import { GitHubStarButton } from './GitHubStarButton';
import { switchAppLanguage } from '../i18n';

export function Navbar() {
  const { t } = useTranslation('common');
  const location = useLocation();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const setUseBanglaDigits = useAppStore((s) => s.setUseBanglaDigits);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [labsOpen, setLabsOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const labsRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);
  const logoSvgRef = useRef<SVGSVGElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const activePillRef = useRef<HTMLSpanElement>(null);
  const labsMenuRef = useRef<HTMLDivElement>(null);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const mobileBackdropRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useMotionReduced();

  // Draw geometric logo mark once on mount via Anime.js createDrawable
  useEffect(() => {
    const svg = logoSvgRef.current;
    if (!svg || reducedMotion) return;
    const strokes = svg.querySelectorAll('.logo-draw');
    if (strokes.length === 0) return;
    const drawables = createDrawable(strokes);
    const anim = animate(drawables, {
      draw: ['0 0', '0 1'],
      duration: 640,
      delay: stagger(90),
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [reducedMotion]);

  // Morph active underline indicator between desktop nav links via Anime.js spring
  useEffect(() => {
    const nav = navRef.current;
    const pill = activePillRef.current;
    if (!nav || !pill) return;
    const activeEl = nav.querySelector<HTMLElement>('[data-nav-active="true"]');
    if (!activeEl) {
      pill.style.opacity = '0';
      return;
    }
    const navRect = nav.getBoundingClientRect();
    const actRect = activeEl.getBoundingClientRect();
    const x = actRect.left - navRect.left;
    const w = actRect.width;
    const scaleX = Math.max(0.01, w / 100);
    if (reducedMotion) {
      pill.style.opacity = '1';
      pill.style.transform = `translateX(${x}px) scaleX(${scaleX})`;
      return;
    }
    const anim = animate(pill, {
      translateX: x,
      scaleX,
      opacity: 1,
      duration: 360,
      ease: ANIME_EASES.springSnap,
    });
    return () => {
      anim.pause();
    };
  }, [location.pathname, reducedMotion]);

  // Animate dropdown popovers & mobile drawer via Anime.js
  useEffect(() => {
    if (labsOpen && labsMenuRef.current && !reducedMotion) {
      animate(labsMenuRef.current, {
        opacity: [0, 1],
        scale: [0.97, 1],
        translateY: [-6, 0],
        duration: 220,
        ease: ANIME_EASES.outExpo,
      });
    }
  }, [labsOpen, reducedMotion]);

  useEffect(() => {
    if (langOpen && langMenuRef.current && !reducedMotion) {
      animate(langMenuRef.current, {
        opacity: [0, 1],
        scale: [0.97, 1],
        translateY: [-6, 0],
        duration: 220,
        ease: ANIME_EASES.outExpo,
      });
    }
  }, [langOpen, reducedMotion]);

  useEffect(() => {
    if (!mobileOpen || reducedMotion) return;
    if (mobileBackdropRef.current) {
      animate(mobileBackdropRef.current, {
        opacity: [0, 1],
        duration: ANIME_DURATIONS.fast,
        ease: ANIME_EASES.outQuad,
      });
    }
    if (mobileDrawerRef.current) {
      animate(mobileDrawerRef.current, {
        translateX: ['100%', '0%'],
        duration: 320,
        ease: ANIME_EASES.outExpo,
      });
    }
  }, [mobileOpen, reducedMotion]);

  const isFullViewport3D =
    location.pathname.startsWith('/device/') ||
    location.pathname === '/lab' ||
    location.pathname === '/labs/rack' ||
    location.pathname === '/connect';

  const isLabsActive =
    location.pathname.startsWith('/device/') ||
    location.pathname === '/lab' ||
    location.pathname === '/labs/rack' ||
    location.pathname === '/labs/network' ||
    location.pathname === '/labs/pon' ||
    location.pathname === '/labs/services' ||
    location.pathname === '/labs/missions' ||
    location.pathname === '/layers';

  // Close menus on navigation
  useEffect(() => {
    setLabsOpen(false);
    setLangOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  // Sticky scroll state (threshold 24px)
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global keyboard shortcuts (Ctrl+K & Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setLabsOpen(false);
        setLangOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Click outside to close dropdowns
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (labsRef.current && !labsRef.current.contains(target)) {
        setLabsOpen(false);
      }
      if (langRef.current && !langRef.current.contains(target)) {
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const selectLanguage = (next: 'en' | 'bn') => {
    setLanguage(next);
    void switchAppLanguage(next);
    setLangOpen(false);
  };

  // Max 4 direct links + 1 Labs mega dropdown
  const primaryLinks = [
    { to: '/catalog', label: t('nav.catalog'), matchPrefix: '/catalog' },
    { to: '/learn', label: t('nav.learn'), matchPrefix: '/learn' },
    { to: '/connect', label: t('nav.connect'), matchPrefix: '/connect' },
    { to: '/compare', label: t('nav.compare'), matchPrefix: '/compare' },
  ];

  const labItems = [
    {
      to: '/device/vsol-v1600d4',
      title: t('nav.inspector'),
      description: t('nav.inspectorDesc'),
      icon: Box,
      accent: 'text-[#22D3EE]',
    },
    {
      to: '/lab',
      title: t('nav.partsLab'),
      description: t('nav.partsLabDesc'),
      icon: Wrench,
      accent: 'text-[#A78BFA]',
    },
    {
      to: '/labs/rack',
      title: t('nav.rackLab'),
      description: t('nav.rackLabDesc'),
      icon: Server,
      accent: 'text-[#34D399]',
    },
    {
      to: '/labs/network',
      title: t('nav.networkLab'),
      description: t('nav.networkLabDesc'),
      icon: Network,
      accent: 'text-[#FBBF24]',
    },
    {
      to: '/labs/pon',
      title: t('nav.ponLab'),
      description: t('nav.ponLabDesc'),
      icon: Cable,
      accent: 'text-[#38BDF8]',
    },
    {
      to: '/labs/services',
      title: t('nav.servicesLab'),
      description: t('nav.servicesLabDesc'),
      icon: Gauge,
      accent: 'text-[#C084FC]',
    },
    {
      to: '/labs/missions',
      title: t('nav.missionsLab'),
      description: t('nav.missionsLabDesc'),
      icon: ClipboardCheck,
      accent: 'text-[#FB7185]',
    },
    {
      to: '/layers',
      title: t('nav.layersLab'),
      description: t('nav.layersLabDesc'),
      icon: Layers,
      accent: 'text-[#34D399]',
    },
  ];

  const headerSurfaceClass = isFullViewport3D
    ? 'border-b border-white/[0.06] bg-[#0B0F17]'
    : scrolled
      ? 'border-b border-white/[0.06] bg-[#0B0F17]/78 backdrop-blur-[14px] shadow-[var(--shadow-calm)]'
      : 'border-b border-transparent bg-transparent';

  const headerHeightClass = isFullViewport3D
    ? 'h-[64px]'
    : scrolled
      ? 'h-[56px]'
      : 'h-[72px]';

  return (
    <>
      <header
        className={`sticky top-0 z-30 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-[250ms] ease-out ${headerSurfaceClass}`}
      >
        <div
          className={`mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-6 transition-[height] duration-[250ms] ease-out ${headerHeightClass}`}
        >
          {/* Left: Logo with Anime.js createDrawable geometric mark */}
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-base sm:text-lg font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE]"
          >
            <svg
              ref={logoSvgRef}
              viewBox="0 0 24 24"
              className="h-5 w-5 text-[#22D3EE] shrink-0"
              fill="none"
              aria-hidden="true"
            >
              <path
                className="logo-draw"
                d="M4 12 L9 5 L15 19 L20 12"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                className="logo-draw"
                cx="4"
                cy="12"
                r="2"
                stroke="#34D399"
                strokeWidth="1.6"
              />
              <circle
                className="logo-draw"
                cx="20"
                cy="12"
                r="2"
                stroke="#A78BFA"
                strokeWidth="1.6"
              />
            </svg>
            <span>{t('brand')}</span>
          </Link>

          {/* Center: 4 direct links + Labs dropdown + single morphing active pill */}
          <nav
            ref={navRef}
            className="relative hidden lg:flex items-center gap-6"
            aria-label="Primary navigation"
          >
            <span
              ref={activePillRef}
              aria-hidden="true"
              style={{ opacity: 0, width: '100px', transformOrigin: 'left center' }}
              className="pointer-events-none absolute -bottom-[1px] left-0 h-[2px] rounded-full bg-[#22D3EE] will-change-transform"
            />
            {primaryLinks.map((item) => {
              const active = location.pathname.startsWith(item.matchPrefix);
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  data-nav-active={active ? 'true' : undefined}
                  className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-[220ms] ease-out ${
                    active ? 'text-[#22D3EE]' : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </NavLink>
              );
            })}

            {/* Labs Mega Menu Dropdown */}
            <div ref={labsRef} className="relative">
              <button
                type="button"
                aria-expanded={labsOpen}
                aria-haspopup="menu"
                data-nav-active={isLabsActive ? 'true' : undefined}
                onClick={() => {
                  setLabsOpen((o) => !o);
                  setLangOpen(false);
                }}
                className={`relative inline-flex items-center gap-1.5 py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-[220ms] ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE] ${
                  isLabsActive || labsOpen
                    ? 'text-[#22D3EE]'
                    : 'text-slate-300 hover:text-slate-100'
                }`}
              >
                {t('nav.labs')}
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-[220ms] ease-out ${
                    labsOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {labsOpen && (
                <div
                  ref={labsMenuRef}
                  role="menu"
                  className="absolute left-1/2 top-full mt-3 w-[340px] -translate-x-1/2 rounded-[16px] border border-white/[0.08] bg-[#111827]/95 p-2 backdrop-blur-[16px] shadow-[var(--shadow-calm)]"
                >
                  {labItems.map((lab) => {
                    const Icon = lab.icon;
                    return (
                      <Link
                        key={lab.to}
                        to={lab.to}
                        role="menuitem"
                        onClick={() => setLabsOpen(false)}
                        className="group flex items-start gap-3.5 rounded-[12px] p-3.5 transition-colors duration-[200ms] ease-out hover:bg-[#172033]"
                      >
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#0B0F17] border border-white/[0.06]">
                          <Icon className={`h-4 w-4 ${lab.accent}`} aria-hidden="true" />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-100 group-hover:text-[#22D3EE]">
                            <span>{lab.title}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5 opacity-0 -translate-x-1 transition-all duration-[200ms] group-hover:opacity-100 group-hover:translate-x-0"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-xs leading-relaxed text-slate-400">
                            {lab.description}
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Search pill + Language icon dropdown + Single Primary Button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label={t('nav.openSearch')}
              className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#111827]/70 px-3 py-1.5 text-xs text-slate-300 transition-[color,background-color,border-color,transform] duration-[220ms] ease-out hover:bg-[#172033] hover:text-slate-100 active:scale-[0.98] whitespace-nowrap cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
              <span className="hidden lg:inline">{t('nav.search')}</span>
              <span className="hidden lg:inline">
                <Kbd>Ctrl K</Kbd>
              </span>
            </button>

            {/* Small Language Icon Dropdown */}
            <div ref={langRef} className="relative">
              <button
                type="button"
                aria-expanded={langOpen}
                aria-haspopup="menu"
                aria-label={t('nav.selectLanguage')}
                onClick={() => {
                  setLangOpen((o) => !o);
                  setLabsOpen(false);
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#111827]/70 text-slate-300 transition-[color,background-color,transform] duration-[220ms] ease-out hover:bg-[#172033] hover:text-[#22D3EE] active:scale-[0.98] cursor-pointer"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
              </button>

              {langOpen && (
                <div
                  ref={langMenuRef}
                  role="menu"
                  className="absolute right-0 top-full mt-2 w-36 rounded-[12px] border border-white/[0.08] bg-[#111827]/95 p-1.5 backdrop-blur-[16px] shadow-[var(--shadow-calm)]"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => selectLanguage('en')}
                    className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      language === 'en'
                        ? 'bg-[#22D3EE]/14 text-[#22D3EE]'
                        : 'text-slate-300 hover:bg-[#172033] hover:text-slate-100'
                    }`}
                  >
                    <span>English</span>
                    <span className="text-[13px] font-medium">EN</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => selectLanguage('bn')}
                    className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors cursor-pointer ${
                      language === 'bn'
                        ? 'bg-[#22D3EE]/14 text-[#5EEAD4]'
                        : 'text-[var(--text-secondary)] hover:bg-[#172033] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>বাংলা</span>
                    <span className="text-[13px] font-medium">BN</span>
                  </button>
                  {language === 'bn' && (
                    <div className="mt-1 border-t border-white/[0.08] pt-1.5 px-1">
                      <div className="mb-1 px-2 text-[13px] font-medium text-[var(--text-muted)]">
                        {t('nav.digitsToggle')}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => setUseBanglaDigits(true)}
                          data-testid="header-digits-bn"
                          className={`rounded-[6px] py-1 text-[13px] font-medium cursor-pointer ${
                            useBanglaDigits
                              ? 'bg-[#22D3EE]/16 text-[#5EEAD4]'
                              : 'text-[var(--text-secondary)] hover:bg-[#172033]'
                          }`}
                        >
                          {t('nav.digitsBangla')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setUseBanglaDigits(false)}
                          data-testid="header-digits-latin"
                          className={`rounded-[6px] py-1 text-[13px] font-medium cursor-pointer ${
                            !useBanglaDigits
                              ? 'bg-[#22D3EE]/16 text-[#5EEAD4]'
                              : 'text-[var(--text-secondary)] hover:bg-[#172033]'
                          }`}
                        >
                          {t('nav.digitsLatin')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <GitHubStarButton desktopOnly testId="header-github-star" />

            <Link
              to="/catalog"
              className="hidden lg:inline-flex items-center rounded-[12px] bg-[#22D3EE] px-3.5 py-2 text-[14px] font-semibold text-[#0B0F17] transition-[background-color,box-shadow,transform] duration-[220ms] ease-out hover:bg-[#38DFFA] hover:shadow-[0_0_20px_-4px_rgba(34,211,238,0.42)] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
            >
              {t('nav.exploreHardware')}
            </Link>

            {/* Mobile Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-[12px] border border-white/[0.08] bg-[#111827]/70 text-slate-200 transition-colors hover:bg-[#172033] cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
        {location.pathname === '/' && <ScrollFiberProgress />}
      </header>

      {/* Mobile Slide-In Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            ref={mobileBackdropRef}
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-[#05080E]/75 backdrop-blur-xs"
          />
          <aside
            ref={mobileDrawerRef}
            className="relative z-10 ml-auto flex h-full w-[min(86vw,340px)] flex-col border-l border-white/[0.08] bg-[#0B0F17] shadow-[var(--shadow-calm)]"
          >
            <div className="flex h-[64px] items-center justify-between border-b border-white/[0.06] px-5">
              <span className="text-base font-semibold text-slate-100">
                {t('brand')}
              </span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 items-center justify-center rounded-[12px] text-slate-300 hover:bg-[#172033] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
              <nav className="space-y-1" aria-label="Mobile links">
                {primaryLinks.map((item) => {
                  const active = location.pathname.startsWith(item.matchPrefix);
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      className={`flex items-center justify-between rounded-[12px] px-4 py-3.5 text-base font-medium transition-colors ${
                        active
                          ? 'bg-[#22D3EE]/12 text-[#22D3EE]'
                          : 'text-slate-200 hover:bg-[#111827]'
                      }`}
                    >
                      {item.label}
                      <ArrowRight className="h-4 w-4 opacity-60" aria-hidden="true" />
                    </Link>
                  );
                })}
              </nav>

              <div className="space-y-2 border-t border-white/[0.06] pt-5">
                <div className="px-4 text-xs font-medium text-slate-400">
                  {t('nav.labs')}
                </div>
                {labItems.map((lab) => {
                  const Icon = lab.icon;
                  return (
                    <Link
                      key={lab.to}
                      to={lab.to}
                      className="flex items-start gap-3.5 rounded-[12px] px-4 py-3.5 hover:bg-[#111827]"
                    >
                      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${lab.accent}`} aria-hidden="true" />
                      <div className="space-y-0.5">
                        <div className="text-base font-medium text-slate-100">
                          {lab.title}
                        </div>
                        <p className="text-xs leading-relaxed text-slate-400">
                          {lab.description}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>

              <div className="space-y-2 border-t border-white/[0.06] px-2 pt-5">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => selectLanguage('en')}
                    className={`flex-1 rounded-[12px] py-3 text-sm font-medium ${
                      language === 'en'
                        ? 'bg-[#22D3EE]/14 text-[#22D3EE]'
                        : 'bg-[#111827] text-slate-300'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => selectLanguage('bn')}
                    className={`flex-1 rounded-[12px] py-3 text-sm font-medium ${
                      language === 'bn'
                        ? 'bg-[#22D3EE]/14 text-[#22D3EE]'
                        : 'bg-[#111827] text-slate-300'
                    }`}
                  >
                    বাংলা
                  </button>
                </div>
                {language === 'bn' && (
                  <button
                    type="button"
                    onClick={() => setUseBanglaDigits(!useBanglaDigits)}
                    data-testid="mobile-digits-toggle"
                    className="flex w-full items-center justify-between rounded-[12px] border border-white/[0.06] bg-[#111827] px-4 py-2.5 text-xs text-slate-300"
                  >
                    <span>{t('nav.digitsToggle')}</span>
                    <span className="font-mono font-semibold text-[#22D3EE]">
                      {useBanglaDigits ? '০১২৩' : '0123'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-white/[0.06] p-4">
              <GitHubStarButton fullWidth testId="mobile-drawer-github-star" />
              <Link
                to="/catalog"
                className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#22D3EE] py-3.5 text-sm font-semibold text-[#0B0F17]"
              >
                {t('nav.exploreHardware')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </aside>
        </div>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
}

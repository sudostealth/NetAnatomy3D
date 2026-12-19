import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowUp, Globe, Star } from 'lucide-react';
import { PROJECT_CONFIG } from '../config/project';
import { SITE_PROFILE } from '../data/site';
import { formatGitHubCount, useCountUp, useGitHubStats } from '../lib/github';
import { useAppStore } from '../store/useAppStore';
import { FooterNetworkCanvas } from './FooterNetworkCanvas';
import { GitHubProfileCard } from './GitHubProfileCard';
import { CALM_EASE } from './motion';

interface CableLinkProps {
  to?: string;
  href?: string;
  children: ReactNode;
  trailing?: ReactNode;
  testId?: string;
}

/**
 * Footer link with a calm optical-cable hover:
 * - Cable line draws smoothly underneath (200ms)
 * - Small LED dot turns green (#34D399)
 */
function FooterCableLink({ to, href, children, trailing, testId }: CableLinkProps) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-600/80 transition-[background-color,box-shadow] duration-[200ms] ease-out group-hover:bg-[#34D399] group-hover:shadow-[0_0_8px_rgba(52,211,153,0.75)]"
      />
      <span className="relative py-0.5">
        <span className="inline-flex items-center gap-2 transition-colors duration-[200ms] ease-out group-hover:text-slate-100">
          <span>{children}</span>
          {trailing}
        </span>
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[1.5px] origin-left scale-x-0 rounded-full bg-gradient-to-r from-[#22D3EE] via-[#34D399] to-[#22D3EE]/50 transition-transform duration-[200ms] ease-out group-hover:scale-x-100"
        />
      </span>
    </>
  );

  const className =
    'group inline-flex items-center gap-2.5 text-[15px] text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE] rounded-sm';

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={testId}
        className={className}
      >
        {inner}
      </a>
    );
  }

  return (
    <Link to={to || '/'} data-testid={testId} className={className}>
      {inner}
    </Link>
  );
}

export function Footer() {
  const { t, i18n } = useTranslation();
  const reducedMotion = Boolean(useReducedMotion());
  const qualityMode = useAppStore((s) => s.qualityMode);
  const setQualityMode = useAppStore((s) => s.setQualityMode);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);

  const { stats } = useGitHubStats();
  const animatedStars = useCountUp(stats?.stars ?? null, {
    durationMs: 700,
    instant: reducedMotion,
  });
  const starText = formatGitHubCount(animatedStars, language);

  const currentYear = new Date().getFullYear();
  const footerRef = useRef<HTMLElement>(null);
  const backBtnRef = useRef<HTMLButtonElement>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const inViewOnce = useInView(footerRef, { once: true, amount: 0.12 });
  const entered = reducedMotion || inViewOnce;

  const [isVisible, setIsVisible] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [magnet, setMagnet] = useState({ x: 0, y: 0 });
  const [scrollPulseKey, setScrollPulseKey] = useState(0);
  const [showScrollPulse, setShowScrollPulse] = useState(false);

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)
    );
  }, []);

  // Pause canvas loop cleanly when footer is off-screen
  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        setIsVisible(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const staticCanvas = reducedMotion || qualityMode === 'low' || isTouchDevice;

  const handleFooterMouseMove = (e: ReactMouseEvent<HTMLElement>) => {
    if (staticCanvas || !footerRef.current) return;
    const rect = footerRef.current.getBoundingClientRect();
    pointerRef.current.x = e.clientX - rect.left;
    pointerRef.current.y = e.clientY - rect.top;
    pointerRef.current.active = true;
  };

  const handleFooterMouseLeave = () => {
    pointerRef.current.active = false;
  };

  const handleBackMouseMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (staticCanvas || !backBtnRef.current) return;
    const rect = backBtnRef.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    // Pull up to 8px toward cursor
    setMagnet({
      x: Math.max(-8, Math.min(8, dx * 8)),
      y: Math.max(-8, Math.min(8, dy * 8)),
    });
  };

  const handleBackMouseLeave = () => {
    setMagnet({ x: 0, y: 0 });
  };

  const handleBackToTop = () => {
    if (!reducedMotion && qualityMode !== 'low') {
      setScrollPulseKey((k) => k + 1);
      setShowScrollPulse(true);
      window.setTimeout(() => setShowScrollPulse(false), 780);
    }
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const selectLanguage = (next: 'en' | 'bn') => {
    setLanguage(next);
    void i18n.changeLanguage(next);
  };

  return (
    <>
      {/* Vertical optical light pulse travelling up the right page edge on back-to-top */}
      <AnimatePresence>
        {showScrollPulse && (
          <motion.div
            key={scrollPulseKey}
            aria-hidden="true"
            data-testid="back-to-top-pulse"
            initial={{ opacity: 0.95, y: '100vh' }}
            animate={{ opacity: 0, y: '-24vh' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.72, ease: CALM_EASE }}
            className="pointer-events-none fixed right-0 top-0 z-50 h-[28vh] w-[3px] rounded-full bg-gradient-to-t from-transparent via-[#22D3EE] to-[#A78BFA] shadow-[0_0_16px_rgba(34,211,238,0.85)]"
          />
        )}
      </AnimatePresence>

      <footer
        ref={footerRef}
        data-testid="site-footer"
        onMouseMove={handleFooterMouseMove}
        onMouseLeave={handleFooterMouseLeave}
        className="relative z-10 overflow-hidden bg-[#0B0F17]/94 backdrop-blur-[12px]"
      >
        {/* Top edge: animated fiber gradient line + slow light pulse every 6s */}
        <div
          aria-hidden="true"
          className="relative h-[2px] w-full overflow-hidden bg-white/[0.05]"
        >
          <motion.div
            data-testid="footer-fiber-line"
            initial={{ scaleX: reducedMotion ? 1 : 0 }}
            animate={{ scaleX: entered ? 1 : 0 }}
            transition={{ duration: 0.65, ease: CALM_EASE }}
            style={{ transformOrigin: '0% 50%' }}
            className="h-full w-full bg-gradient-to-r from-[#22D3EE]/15 via-[#22D3EE]/70 to-[#A78BFA]/55"
          />
          {!reducedMotion && qualityMode !== 'low' && (
            <div className="footer-fiber-pulse absolute inset-y-0 left-0 w-44 bg-gradient-to-r from-transparent via-[#A5F3FC] to-transparent shadow-[0_0_12px_rgba(34,211,238,0.75)]" />
          )}
        </div>

        {/* Faint dot-grid background */}
        <div
          aria-hidden="true"
          style={{
            backgroundImage:
              'radial-gradient(rgba(148, 163, 184, 0.14) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
          className="pointer-events-none absolute inset-0 opacity-45"
        />

        {/* Mouse-reactive 14-node network canvas */}
        <FooterNetworkCanvas
          pointerRef={pointerRef}
          active={isVisible}
          staticMode={staticCanvas}
        />

        {/* Subtle bottom-to-top veil so footer links remain high contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0F17]/55 via-transparent to-[#0B0F17]/75"
        />

        <div className="relative z-10 mx-auto max-w-[1440px] space-y-14 px-5 py-16 sm:px-6 lg:py-20">
          {/* Top Row: Brand + one line left, big GitHub Profile Card right */}
          <div className="flex flex-col items-start justify-between gap-10 lg:flex-row lg:items-center">
            <div className="max-w-[54ch] space-y-4">
              <Link
                to="/"
                className="inline-block text-2xl font-semibold tracking-tight text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE]"
              >
                {PROJECT_CONFIG.name}
              </Link>
              <p className="text-base leading-relaxed text-slate-400">
                {t('footer.mission')}
              </p>
            </div>

            <div className="w-full lg:w-auto lg:min-w-[380px]">
              <GitHubProfileCard />
            </div>
          </div>

          {/* Middle Row: 3 calm link columns (15px links, no tiny uppercase headings) */}
          <div className="grid gap-10 border-t border-white/[0.06] pt-12 sm:grid-cols-3 lg:gap-12">
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-200">
                Explore
              </h3>
              <ul className="space-y-3">
                <li>
                  <FooterCableLink to="/catalog">Catalog</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/device/vsol-v1600d4">3D Lab</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/lab">Parts Lab</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/connect">Connect</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/compare">Compare</FooterCableLink>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-200">
                Learn
              </h3>
              <ul className="space-y-3">
                <li>
                  <FooterCableLink to="/learn">Learning Path</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/learn?tab=faults">Fault Scenarios</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/learn?tab=glossary">Glossary</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/styleguide">Design System</FooterCableLink>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-200">
                Project
              </h3>
              <ul className="space-y-3">
                <li>
                  <FooterCableLink to="/resources">Docs</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/resources#report">Report a wrong spec</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/resources#changelog">Changelog</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink
                    href={SITE_PROFILE.repoUrl}
                    testId="footer-github-repo-link"
                    trailing={
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111827]/90 px-2 py-0.5 text-xs font-mono text-slate-200 tabular-nums">
                        <Star
                          className="h-3 w-3 fill-[#FBBF24]/30 text-[#FBBF24]"
                          aria-hidden="true"
                        />
                        {starText && (
                          <span data-testid="footer-github-star-count">{starText}</span>
                        )}
                      </span>
                    }
                  >
                    GitHub Repository
                  </FooterCableLink>
                </li>
              </ul>
            </div>
          </div>

          {/* Bottom Bar: copyright, version, disclaimer, language switch, Low Quality toggle, magnetic back-to-top */}
          <div className="flex flex-col gap-5 border-t border-white/[0.06] pt-8 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1 text-sm text-slate-400">
              <div className="tabular-nums text-slate-300">
                © {currentYear} {PROJECT_CONFIG.name} ·{' '}
                <span className="font-mono text-xs text-slate-400">
                  v{PROJECT_CONFIG.version}
                </span>
              </div>
              <p className="text-xs text-slate-500">{t('footer.disclaimer')}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
              {/* Language Switch */}
              <div
                role="group"
                aria-label="Language switch"
                data-testid="footer-language-switch"
                className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111827]/90 p-1"
              >
                <Globe className="ml-2 mr-0.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => selectLanguage('en')}
                  aria-pressed={language === 'en'}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    language === 'en'
                      ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => selectLanguage('bn')}
                  aria-pressed={language === 'bn'}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    language === 'bn'
                      ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  বাংলা
                </button>
              </div>

              {/* Low Quality Toggle */}
              <button
                type="button"
                onClick={() => setQualityMode(qualityMode === 'high' ? 'low' : 'high')}
                aria-pressed={qualityMode === 'low'}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  qualityMode === 'low'
                    ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#A5F3FC]'
                    : 'border-white/[0.08] bg-[#111827]/90 text-slate-400 hover:bg-[#172033] hover:text-slate-200'
                }`}
              >
                {qualityMode === 'low' ? 'Low Quality: On' : 'Low Quality: Off'}
              </button>

              {/* Magnetic Back-to-Top Button */}
              <button
                ref={backBtnRef}
                type="button"
                onClick={handleBackToTop}
                onMouseMove={handleBackMouseMove}
                onMouseLeave={handleBackMouseLeave}
                aria-label="Back to top"
                data-testid="footer-back-to-top"
                style={{
                  transform: staticCanvas
                    ? undefined
                    : `translate3d(${magnet.x.toFixed(1)}px, ${magnet.y.toFixed(1)}px, 0)`,
                }}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.1] bg-[#111827]/90 text-[#22D3EE] transition-[background-color,border-color,box-shadow,transform] duration-[220ms] ease-out hover:border-[#22D3EE]/45 hover:bg-[#172033] hover:shadow-[0_0_20px_-4px_rgba(34,211,238,0.45)] active:scale-[0.95] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

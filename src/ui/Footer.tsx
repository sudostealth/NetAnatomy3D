import { useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Globe, Pause, Play, Star } from 'lucide-react';
import { animate, onScroll, ANIME_EASES, syncGlobalEnginePause, useMotionReduced } from '../anim';
import { DotGridCanvas } from '../anim/DotGridCanvas';
import { PROJECT_CONFIG } from '../config/project';
import { SITE_PROFILE } from '../data/site';
import { switchAppLanguage } from '../i18n';
import { formatGitHubCount, useCountUp, useGitHubStats } from '../lib/github';
import { formatLocalizedDigits } from '../lib/i18nFormat';
import { useAppStore } from '../store/useAppStore';
import { FooterNetworkCanvas } from './FooterNetworkCanvas';
import { GitHubProfileCard } from './GitHubProfileCard';

interface CableLinkProps {
  to?: string;
  href?: string;
  children: ReactNode;
  trailing?: ReactNode;
  testId?: string;
}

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
    'group inline-flex items-center gap-2.5 text-[15px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5EEAD4] rounded-sm';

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
  const { t } = useTranslation(['footer', 'common']);
  const reducedMotion = useMotionReduced();
  const qualityMode = useAppStore((s) => s.qualityMode);
  const setQualityMode = useAppStore((s) => s.setQualityMode);
  const animationsPaused = useAppStore((s) => s.animationsPaused);
  const setAnimationsPaused = useAppStore((s) => s.setAnimationsPaused);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const setUseBanglaDigits = useAppStore((s) => s.setUseBanglaDigits);

  const fiberLineRef = useRef<HTMLDivElement>(null);
  const pulseElRef = useRef<HTMLDivElement>(null);

  const { stats } = useGitHubStats();
  const animatedStars = useCountUp(stats?.stars ?? null, {
    durationMs: 700,
    instant: reducedMotion,
  });
  const starText = formatGitHubCount(animatedStars, language, useBanglaDigits);

  const currentYear = formatLocalizedDigits(
    new Date().getFullYear(),
    language,
    useBanglaDigits,
  );
  const footerRef = useRef<HTMLElement>(null);
  const backBtnRef = useRef<HTMLButtonElement>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  const [entered, setEntered] = useState(reducedMotion);
  const [isVisible, setIsVisible] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [magnet, setMagnet] = useState({ x: 0, y: 0 });
  const [showScrollPulse, setShowScrollPulse] = useState(false);

  useEffect(() => {
    const el = footerRef.current;
    const line = fiberLineRef.current;
    if (!el || !line) return;
    if (reducedMotion) {
      setEntered(true);
      line.style.transform = 'scaleX(1)';
      return;
    }
    const obs = onScroll({
      target: el,
      enter: 'bottom-=10% top',
      repeat: false,
      onEnter: () => {
        setEntered(true);
        animate(line, {
          scaleX: [0, 1],
          duration: 680,
          ease: ANIME_EASES.outExpo,
        });
      },
    });
    return () => {
      obs.revert();
    };
  }, [reducedMotion]);

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)
    );
  }, []);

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
      setShowScrollPulse(true);
      window.setTimeout(() => {
        if (pulseElRef.current) {
          animate(pulseElRef.current, {
            translateY: ['100vh', '-24vh'],
            opacity: [0.95, 0],
            duration: 720,
            ease: ANIME_EASES.outExpo,
            onComplete: () => setShowScrollPulse(false),
          });
        } else {
          setShowScrollPulse(false);
        }
      }, 16);
    }
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const toggleAnimationsPaused = () => {
    const next = !animationsPaused;
    setAnimationsPaused(next);
    syncGlobalEnginePause(next);
  };

  const selectLanguage = (next: 'en' | 'bn') => {
    setLanguage(next);
    void switchAppLanguage(next);
  };

  return (
    <>
      {showScrollPulse && (
        <div
          ref={pulseElRef}
          aria-hidden="true"
          data-testid="back-to-top-pulse"
          className="pointer-events-none fixed right-0 top-0 z-50 h-[28vh] w-[3px] rounded-full bg-gradient-to-t from-transparent via-[#22D3EE] to-[#A78BFA] shadow-[0_0_16px_rgba(34,211,238,0.85)]"
        />
      )}

      <footer
        ref={footerRef}
        data-testid="site-footer"
        onMouseMove={handleFooterMouseMove}
        onMouseLeave={handleFooterMouseLeave}
        className="relative z-10 overflow-hidden bg-[#0B0F17]/94 backdrop-blur-[12px]"
      >
        <div
          aria-hidden="true"
          className="relative h-[2px] w-full overflow-hidden bg-white/[0.05]"
        >
          <div
            ref={fiberLineRef}
            data-testid="footer-fiber-line"
            style={{ transformOrigin: '0% 50%', transform: entered ? 'scaleX(1)' : 'scaleX(0)' }}
            className="h-full w-full bg-gradient-to-r from-[#22D3EE]/15 via-[#22D3EE]/70 to-[#A78BFA]/55"
          />
          {!reducedMotion && qualityMode !== 'low' && (
            <div className="footer-fiber-pulse absolute inset-y-0 left-0 w-44 bg-gradient-to-r from-transparent via-[#A5F3FC] to-transparent shadow-[0_0_12px_rgba(34,211,238,0.75)]" />
          )}
        </div>

        {/* Subtle Anime.js DotGridCanvas with pointer proximity */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50">
          <DotGridCanvas cols={19} rows={7} variant="footer" />
        </div>

        <FooterNetworkCanvas
          pointerRef={pointerRef}
          active={isVisible}
          staticMode={staticCanvas}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B0F17]/55 via-transparent to-[#0B0F17]/75"
        />

        <div className="relative z-10 mx-auto max-w-[1440px] space-y-14 px-5 py-16 sm:px-6 lg:py-20">
          <div className="flex flex-col items-start justify-between gap-10 rounded-[16px] bg-[#0B0F17]/84 p-5 sm:p-6 lg:flex-row lg:items-center">
            <div className="max-w-[54ch] space-y-4">
              <Link
                to="/"
                className="inline-block text-[24px] font-semibold tracking-tight text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5EEAD4]"
              >
                {PROJECT_CONFIG.name}
              </Link>
              <p className="text-[16px] leading-[1.6] text-[var(--text-secondary)]">
                {t('footer:mission')}
              </p>
            </div>

            <div className="w-full lg:w-auto lg:min-w-[380px]">
              <GitHubProfileCard />
            </div>
          </div>

          <div className="grid gap-10 rounded-[16px] border-t border-white/[0.08] bg-[#0B0F17]/84 px-5 pt-10 pb-6 sm:grid-cols-3 sm:px-6 lg:gap-12">
            <div className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                {t('footer:columns.explore')}
              </h3>
              <ul className="space-y-3">
                <li>
                  <FooterCableLink to="/catalog">{t('footer:links.catalog')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/device/vsol-v1600d4">{t('footer:links.lab3d')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/lab">{t('footer:links.partsLab')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/connect">{t('footer:links.connect')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/compare">{t('footer:links.compare')}</FooterCableLink>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                {t('footer:columns.learn')}
              </h3>
              <ul className="space-y-3">
                <li>
                  <FooterCableLink to="/learn">{t('footer:links.learningPath')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/learn?tab=faults">{t('footer:links.faultScenarios')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/learn?tab=glossary">{t('footer:links.glossary')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/styleguide">{t('footer:links.designSystem')}</FooterCableLink>
                </li>
              </ul>
            </div>

            <div className="space-y-4">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                {t('footer:columns.project')}
              </h3>
              <ul className="space-y-3">
                <li>
                  <FooterCableLink to="/resources">{t('footer:links.docs')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/resources#report">{t('footer:links.reportSpec')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink to="/resources#changelog">{t('footer:links.changelog')}</FooterCableLink>
                </li>
                <li>
                  <FooterCableLink
                    href={SITE_PROFILE.repoUrl}
                    testId="footer-github-repo-link"
                    trailing={
                      <span
                        data-readout
                        className="inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#111827] px-2 py-0.5 text-[13px] font-mono text-[var(--text-primary)] tabular-nums"
                      >
                        <Star
                          className="h-3.5 w-3.5 fill-[#FBBF24]/30 text-[#FBBF24]"
                          aria-hidden="true"
                        />
                        {starText && (
                          <span data-testid="footer-github-star-count">{starText}</span>
                        )}
                      </span>
                    }
                  >
                    {t('footer:links.githubRepo')}
                  </FooterCableLink>
                </li>
              </ul>
            </div>
          </div>

          <div className="flex flex-col gap-5 rounded-[16px] border-t border-white/[0.08] bg-[#0B0F17]/88 px-5 py-6 sm:px-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1 text-[14px] text-[var(--text-secondary)]">
              <div data-readout className="tabular-nums text-[var(--text-primary)]">
                © {currentYear} {PROJECT_CONFIG.name} ·{' '}
                <span className="font-mono text-[13px] text-[var(--text-muted)]">
                  v{PROJECT_CONFIG.version}
                </span>
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">{t('footer:disclaimer')}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
              {/* Language Switch */}
              <div
                role="group"
                aria-label={t('footer:controls.languageLabel')}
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

              {/* Optional Bangla Digits Toggle */}
              {language === 'bn' && (
                <button
                  type="button"
                  data-testid="footer-digits-toggle"
                  onClick={() => setUseBanglaDigits(!useBanglaDigits)}
                  aria-pressed={useBanglaDigits}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#111827]/90 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:bg-[#172033] hover:text-[#22D3EE] whitespace-nowrap cursor-pointer"
                >
                  <span>{t('common:nav.digitsToggle')}:</span>
                  <span className="font-mono text-[#22D3EE]">
                    {useBanglaDigits ? t('common:nav.digitsBangla') : t('common:nav.digitsLatin')}
                  </span>
                </button>
              )}

              {/* Pause Animations Toggle (A11y) */}
              <button
                type="button"
                data-testid="footer-pause-animations"
                onClick={toggleAnimationsPaused}
                aria-pressed={animationsPaused}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  animationsPaused
                    ? 'border-[#FBBF24]/45 bg-[#FBBF24]/14 text-[#FDE68A]'
                    : 'border-white/[0.08] bg-[#111827]/90 text-slate-400 hover:bg-[#172033] hover:text-slate-200'
                }`}
              >
                {animationsPaused ? (
                  <Play className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Pause className="h-3 w-3" aria-hidden="true" />
                )}
                <span>
                  {animationsPaused
                    ? language === 'bn'
                      ? 'অ্যানিমেশন চালু করুন'
                      : 'Resume animations'
                    : language === 'bn'
                      ? 'অ্যানিমেশন বিরতি'
                      : 'Pause animations'}
                </span>
              </button>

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
                {qualityMode === 'low'
                  ? t('footer:controls.lowQualityOn')
                  : t('footer:controls.lowQualityOff')}
              </button>

              {/* Magnetic Back-to-Top Button */}
              <button
                ref={backBtnRef}
                type="button"
                onClick={handleBackToTop}
                onMouseMove={handleBackMouseMove}
                onMouseLeave={handleBackMouseLeave}
                aria-label={t('footer:controls.backToTop')}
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

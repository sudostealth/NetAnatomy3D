import { useRef } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Globe, Moon, Star, Sun } from 'lucide-react';
import { useMotionReduced } from '../anim';
import { PROJECT_CONFIG } from '../config/project';
import { SITE_PROFILE } from '../data/site';
import { switchAppLanguage } from '../i18n';
import { formatGitHubCount, useCountUp, useGitHubStats } from '../lib/github';
import { formatLocalizedDigits } from '../lib/i18nFormat';
import { useAppStore } from '../store/useAppStore';
import { GitHubProfileCard } from './GitHubProfileCard';

interface CableLinkProps {
  to?: string;
  href?: string;
  children: ReactNode;
  trailing?: ReactNode;
  testId?: string;
}

function FooterLink({ to, href, children, trailing, testId }: CableLinkProps) {
  const inner = (
    <span className="inline-flex items-center gap-2 py-0.5 transition-colors duration-[160ms] ease-out group-hover:text-slate-100">
      <span className="border-b border-transparent group-hover:border-[#22D3EE]/70 transition-colors">
        {children}
      </span>
      {trailing}
    </span>
  );

  const className =
    'group inline-flex items-center text-[15px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE] rounded-[4px]';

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

/**
 * Calm engineering colophon footer:
 * - Zero stacked background canvases, zero laser scroll streaks, zero mousemove setState
 * - Crisp hairline separation over the unified optical-bench background
 * - Consistent 8px utility controls
 */
export function Footer() {
  const { t } = useTranslation(['footer', 'common']);
  const reducedMotion = useMotionReduced();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const setUseBanglaDigits = useAppStore((s) => s.setUseBanglaDigits);

  const footerRef = useRef<HTMLElement>(null);

  const { stats } = useGitHubStats();
  const animatedStars = useCountUp(stats?.stars ?? null, {
    durationMs: 650,
    instant: reducedMotion,
  });
  const starText = formatGitHubCount(animatedStars, language, useBanglaDigits);

  const currentYear = formatLocalizedDigits(
    new Date().getFullYear(),
    language,
    useBanglaDigits,
  );

  const handleBackToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  const selectLanguage = (next: 'en' | 'bn') => {
    setLanguage(next);
    void switchAppLanguage(next);
  };

  return (
    <footer
      ref={footerRef}
      data-testid="site-footer"
      className="relative z-10 border-t border-white/[0.1] bg-[#0E1015]"
    >
      <div className="mx-auto max-w-[1440px] px-5 py-14 sm:px-6 lg:py-16 space-y-12">
        {/* Top row: brand mission + compact open-source maintainer colophon */}
        <div className="flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-[54ch] space-y-3">
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-display text-[22px] font-semibold tracking-tight text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE]"
            >
              {PROJECT_CONFIG.name}
            </Link>
            <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
              {t('footer:mission')}
            </p>
          </div>

          <div className="w-full lg:w-auto lg:min-w-[380px]">
            <GitHubProfileCard />
          </div>
        </div>

        {/* Middle row: clean 3-column link index directly on footer canvas */}
        <div className="grid gap-10 border-t border-white/[0.08] pt-10 sm:grid-cols-3 lg:gap-12">
          <div className="space-y-3.5">
            <h3 className="font-sans text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
              {t('footer:columns.explore')}
            </h3>
            <ul className="space-y-2.5">
              <li>
                <FooterLink to="/catalog">{t('footer:links.catalog')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/device/vsol-v1600d4">{t('footer:links.lab3d')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/lab">{t('footer:links.partsLab')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/connect">{t('footer:links.connect')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/compare">{t('footer:links.compare')}</FooterLink>
              </li>
            </ul>
          </div>

          <div className="space-y-3.5">
            <h3 className="font-sans text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
              {t('footer:columns.learn')}
            </h3>
            <ul className="space-y-2.5">
              <li>
                <FooterLink to="/learn">{t('footer:links.learningPath')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/learn?tab=faults">{t('footer:links.faultScenarios')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/learn?tab=glossary">{t('footer:links.glossary')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/styleguide">{t('footer:links.designSystem')}</FooterLink>
              </li>
            </ul>
          </div>

          <div className="space-y-3.5">
            <h3 className="font-sans text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
              {t('footer:columns.project')}
            </h3>
            <ul className="space-y-2.5">
              <li>
                <FooterLink to="/resources">{t('footer:links.docs')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/resources#report">{t('footer:links.reportSpec')}</FooterLink>
              </li>
              <li>
                <FooterLink to="/resources#changelog">{t('footer:links.changelog')}</FooterLink>
              </li>
              <li>
                <FooterLink
                  href={SITE_PROFILE.repoUrl}
                  testId="footer-github-repo-link"
                  trailing={
                    <span
                      data-readout
                      className="inline-flex items-center gap-1 rounded-[6px] border border-white/[0.1] bg-[#111419] px-2 py-0.5 text-[13px] font-mono text-[var(--text-primary)] tabular-nums"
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
                </FooterLink>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom row: copyright + aligned 8px instrument controls */}
        <div className="flex flex-col gap-5 border-t border-white/[0.07] pt-7 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1 text-[14px] text-[var(--text-secondary)]">
            <div data-readout className="tabular-nums text-[var(--text-primary)]">
              © {currentYear} {PROJECT_CONFIG.name} ·{' '}
              <span className="font-mono text-[13px] text-[var(--text-muted)]">
                v{PROJECT_CONFIG.version}
              </span>
            </div>
            <p className="text-[13px] text-[var(--text-muted)]">{t('footer:disclaimer')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            {/* Language Switch */}
            <div
              role="group"
              aria-label={t('footer:controls.languageLabel')}
              data-testid="footer-language-switch"
              className="inline-flex h-9 items-center gap-0.5 rounded-[8px] border border-white/[0.08] bg-[#111419] p-0.5"
            >
              <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => selectLanguage('en')}
                aria-pressed={language === 'en'}
                className={`h-full rounded-[6px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  language === 'en'
                    ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => selectLanguage('bn')}
                aria-pressed={language === 'bn'}
                className={`h-full rounded-[6px] px-2.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  language === 'bn'
                    ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                বাংলা
              </button>
            </div>

            {language === 'bn' && (
              <button
                type="button"
                data-testid="footer-digits-toggle"
                onClick={() => setUseBanglaDigits(!useBanglaDigits)}
                aria-pressed={useBanglaDigits}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-white/[0.08] bg-[#111419] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[#1A1F27] hover:text-[#22D3EE] whitespace-nowrap cursor-pointer"
              >
                <span>{t('common:nav.digitsToggle')}:</span>
                <span className="font-mono text-[#22D3EE]">
                  {useBanglaDigits ? t('common:nav.digitsBangla') : t('common:nav.digitsLatin')}
                </span>
              </button>
            )}

            {/* Theme Switch */}
            <div
              role="group"
              aria-label={t('footer:controls.themeLabel')}
              data-testid="footer-theme-switch"
              className="inline-flex h-9 items-center gap-0.5 rounded-[8px] border border-white/[0.08] bg-[#111419] p-0.5"
            >
              <button
                type="button"
                data-testid="footer-theme-light"
                onClick={() => setTheme('light')}
                aria-pressed={theme === 'light'}
                className={`inline-flex h-full items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('footer:controls.lightMode')}</span>
              </button>
              <button
                type="button"
                data-testid="footer-theme-dark"
                onClick={() => setTheme('dark')}
                aria-pressed={theme === 'dark'}
                className={`inline-flex h-full items-center gap-1.5 rounded-[6px] px-2.5 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('footer:controls.darkMode')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleBackToTop}
              aria-label={t('footer:controls.backToTop')}
              data-testid="footer-back-to-top"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-white/[0.1] bg-[#111419] text-[#22D3EE] transition-[background-color,border-color,transform] duration-[160ms] ease-out hover:border-[#22D3EE]/45 hover:bg-[#1A1F27] hover:-translate-y-0.5 active:scale-[0.95] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { motion, useInView, useReducedMotion } from 'framer-motion';
import { ArrowUp, Github } from 'lucide-react';
import { PROJECT_CONFIG } from '../config/project';
import { useAppStore } from '../store/useAppStore';
import { CALM_EASE } from './motion';

export function Footer() {
  const { t } = useTranslation();
  const reducedMotion = Boolean(useReducedMotion());
  const qualityMode = useAppStore((s) => s.qualityMode);
  const setQualityMode = useAppStore((s) => s.setQualityMode);
  const currentYear = new Date().getFullYear();
  const [avatarFailed, setAvatarFailed] = useState(false);
  const footerRef = useRef<HTMLElement>(null);
  const inView = useInView(footerRef, { once: true, amount: 0.15 });
  const entered = reducedMotion || inView;

  const handleBackToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <footer
      ref={footerRef}
      data-testid="site-footer"
      className="relative z-10 bg-[#0B0F17]/90 backdrop-blur-[12px]"
    >
      {/* Final optical fiber line drawing across top edge on entrance */}
      <div
        aria-hidden="true"
        className="relative h-[2px] w-full overflow-hidden bg-white/[0.04]"
      >
        <motion.div
          data-testid="footer-fiber-line"
          initial={{ scaleX: reducedMotion ? 1 : 0 }}
          animate={{ scaleX: entered ? 1 : 0 }}
          transition={{ duration: 0.65, ease: CALM_EASE }}
          style={{ transformOrigin: '0% 50%' }}
          className="h-full w-full bg-gradient-to-r from-[#22D3EE]/15 via-[#22D3EE] to-[#A78BFA]/70"
        />
      </div>

      <div className="mx-auto max-w-[1440px] space-y-10 px-5 py-12 sm:px-6">
        {/* Row 1: Logo + one-line mission + GitHub pill button (pulses gently once on view) */}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <Link
              to="/"
              className="text-lg font-semibold tracking-tight text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#22D3EE]"
            >
              {PROJECT_CONFIG.name}
            </Link>
            <p className="max-w-[58ch] text-sm text-slate-400">
              {t('footer.mission')}
            </p>
          </div>

          <motion.a
            href={PROJECT_CONFIG.githubProfileUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="footer-github-pill"
            initial={false}
            animate={
              entered && !reducedMotion && qualityMode !== 'low'
                ? {
                    boxShadow: [
                      '0 0 0 0px rgba(34,211,238,0)',
                      '0 0 0 6px rgba(34,211,238,0.2)',
                      '0 0 0 12px rgba(34,211,238,0)',
                    ],
                  }
                : undefined
            }
            transition={{ duration: 0.9, delay: 0.45, ease: CALM_EASE }}
            className="group inline-flex items-center gap-3 self-start rounded-full border border-white/[0.08] bg-[#111827]/80 py-1.5 pr-4 pl-1.5 text-sm transition-[background-color,border-color,transform] duration-[220ms] ease-out hover:border-[#22D3EE]/40 hover:bg-[#172033] active:scale-[0.98] sm:self-auto"
          >
            {!avatarFailed ? (
              <img
                src="https://github.com/sudostealth.png"
                alt="sudostealth GitHub avatar"
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-8 w-8 rounded-full bg-[#0B0F17] object-cover"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B0F17] text-[#22D3EE]">
                <Github className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <span className="text-slate-200 whitespace-nowrap">
              Built by {PROJECT_CONFIG.author}{' '}
              <span className="font-mono text-xs text-slate-400">
                @{PROJECT_CONFIG.author}
              </span>
            </span>
            <span className="rounded-full bg-[#22D3EE]/14 px-2.5 py-0.5 text-xs font-medium text-[#22D3EE] transition-colors group-hover:bg-[#22D3EE] group-hover:text-[#0B0F17]">
              Follow
            </span>
          </motion.a>
        </div>

        {/* Row 2: 3 concise link columns (no duplicates) */}
        <div className="grid gap-8 border-t border-white/[0.06] pt-8 sm:grid-cols-3">
          <div className="space-y-3 text-sm">
            <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Explore
            </h3>
            <ul className="space-y-2 text-slate-400">
              <li>
                <Link to="/catalog" className="hover:text-[#22D3EE]">
                  Catalog
                </Link>
              </li>
              <li>
                <Link to="/device/vsol-v1600d4" className="hover:text-[#22D3EE]">
                  3D Lab
                </Link>
              </li>
              <li>
                <Link to="/lab" className="hover:text-[#22D3EE]">
                  Parts Lab
                </Link>
              </li>
              <li>
                <Link to="/connect" className="hover:text-[#22D3EE]">
                  Connect
                </Link>
              </li>
              <li>
                <Link to="/compare" className="hover:text-[#22D3EE]">
                  Compare
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3 text-sm">
            <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Learn
            </h3>
            <ul className="space-y-2 text-slate-400">
              <li>
                <Link to="/learn" className="hover:text-[#22D3EE]">
                  Learning Path
                </Link>
              </li>
              <li>
                <Link to="/learn?tab=faults" className="hover:text-[#22D3EE]">
                  Fault Scenarios
                </Link>
              </li>
              <li>
                <Link to="/learn?tab=glossary" className="hover:text-[#22D3EE]">
                  Glossary
                </Link>
              </li>
              <li>
                <Link to="/styleguide" className="hover:text-[#22D3EE]">
                  Design System
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3 text-sm">
            <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase">
              Project
            </h3>
            <ul className="space-y-2 text-slate-400">
              <li>
                <Link to="/resources" className="hover:text-[#22D3EE]">
                  Docs
                </Link>
              </li>
              <li>
                <Link to="/resources#report" className="hover:text-[#22D3EE]">
                  Report a wrong spec
                </Link>
              </li>
              <li>
                <Link to="/resources#changelog" className="hover:text-[#22D3EE]">
                  Changelog
                </Link>
              </li>
              <li>
                <a
                  href={PROJECT_CONFIG.githubRepoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#22D3EE]"
                >
                  GitHub Repository
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar: copyright, version, disclaimer, quality toggle, back-to-top icon */}
        <div className="flex flex-col gap-4 border-t border-white/[0.06] pt-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5 text-xs text-slate-500">
            <div className="text-slate-400 tabular-nums">
              © {currentYear} {PROJECT_CONFIG.name} ·{' '}
              <span className="font-mono">v{PROJECT_CONFIG.version}</span>
            </div>
            <p>{t('footer.disclaimer')}</p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setQualityMode(qualityMode === 'high' ? 'low' : 'high')}
              aria-pressed={qualityMode === 'low'}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                qualityMode === 'low'
                  ? 'border-[#22D3EE]/40 bg-[#22D3EE]/12 text-[#A5F3FC]'
                  : 'border-white/[0.08] bg-[#111827] text-slate-400 hover:bg-[#172033] hover:text-slate-200'
              }`}
            >
              {qualityMode === 'low' ? 'Low Quality: On' : 'Low Quality: Off'}
            </button>

            <button
              type="button"
              onClick={handleBackToTop}
              aria-label="Back to top"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-[#111827] text-[#22D3EE] transition-[background-color,transform] duration-[220ms] ease-out hover:bg-[#172033] active:scale-[0.95] cursor-pointer"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

import { useState } from 'react';
import { FolderGit2, Github, Star, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useMotionReduced } from '../anim';
import { SITE_PROFILE } from '../data/site';
import { formatGitHubCount, useCountUp, useGitHubStats } from '../lib/github';
import { useAppStore } from '../store/useAppStore';

/**
 * Calm, honest open-source maintainer colophon card.
 * Retires the spinning rainbow avatar ring, fake static "Online" pill,
 * and per-pixel pointermove setState tilt.
 */
export function GitHubProfileCard() {
  const { t } = useTranslation('footer');
  const language = useAppStore((s) => s.language);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const reducedMotion = useMotionReduced();
  const { stats, loading } = useGitHubStats();

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string>(
    stats?.avatar_url || SITE_PROFILE.fallbackAvatar,
  );

  const starsCount = useCountUp(stats?.stars ?? null, {
    durationMs: 650,
    instant: reducedMotion,
  });
  const followersCount = useCountUp(stats?.followers ?? null, {
    durationMs: 650,
    instant: reducedMotion,
  });
  const reposCount = useCountUp(stats?.public_repos ?? null, {
    durationMs: 650,
    instant: reducedMotion,
  });

  const resolvedAvatar = stats?.avatar_url || avatarSrc;
  const tagline = language === 'bn' ? SITE_PROFILE.taglineBn : SITE_PROFILE.tagline;

  return (
    <div
      data-testid="github-profile-card"
      className="w-full max-w-[420px] rounded-[12px] border border-white/[0.08] border-t-white/[0.15] bg-[#111419] p-5 shadow-[var(--shadow-calm)]"
    >
      <div className="space-y-4">
        {/* Maintainer row — clean static avatar, no rainbow spinner or fake Online status */}
        <div className="flex items-center gap-3.5">
          {!avatarFailed ? (
            <img
              src={resolvedAvatar}
              alt={`${SITE_PROFILE.displayName} GitHub avatar`}
              referrerPolicy="no-referrer"
              onError={() => {
                if (resolvedAvatar !== SITE_PROFILE.fallbackAvatar) {
                  setAvatarSrc(SITE_PROFILE.fallbackAvatar);
                } else {
                  setAvatarFailed(true);
                }
              }}
              className="h-11 w-11 shrink-0 rounded-[8px] border border-white/[0.1] bg-[#08090C] object-cover"
            />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] border border-white/[0.1] bg-[#08090C] text-[#22D3EE]">
              <Github className="h-5 w-5" aria-hidden="true" />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold text-slate-100">
              {SITE_PROFILE.displayName}
            </div>
            <a
              href={SITE_PROFILE.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block font-mono text-[13px] text-slate-400 transition-colors hover:text-[#22D3EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
            >
              @{SITE_PROFILE.githubUser}
            </a>
          </div>
        </div>

        <p className="text-[14px] leading-relaxed text-slate-400">{tagline}</p>

        {/* Inline hairline-separated live GitHub metrics */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-white/[0.07] py-2.5 text-[13px]">
          <div data-testid="profile-stat-stars" className="inline-flex items-center gap-1.5">
            <Star className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
            {loading ? (
              <span className="skeleton-shimmer inline-block h-4 w-7 rounded-[4px]" aria-hidden="true" />
            ) : (
              <span data-readout className="font-mono font-semibold text-slate-100 tabular-nums">
                {formatGitHubCount(starsCount, language, useBanglaDigits) || '—'}
              </span>
            )}
            <span className="text-slate-400">{t('profile.stars')}</span>
          </div>

          <div data-testid="profile-stat-followers" className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {loading ? (
              <span className="skeleton-shimmer inline-block h-4 w-7 rounded-[4px]" aria-hidden="true" />
            ) : (
              <span data-readout className="font-mono font-semibold text-slate-100 tabular-nums">
                {formatGitHubCount(followersCount, language, useBanglaDigits) || '—'}
              </span>
            )}
            <span className="text-slate-400">{t('profile.followers')}</span>
          </div>

          <div data-testid="profile-stat-repos" className="inline-flex items-center gap-1.5">
            <FolderGit2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {loading ? (
              <span className="skeleton-shimmer inline-block h-4 w-7 rounded-[4px]" aria-hidden="true" />
            ) : (
              <span data-readout className="font-mono font-semibold text-slate-100 tabular-nums">
                {formatGitHubCount(reposCount, language, useBanglaDigits) || '—'}
              </span>
            )}
            <span className="text-slate-400">{t('profile.repos')}</span>
          </div>
        </div>

        {/* Crisp 8px action buttons (zero mousemove setState) */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <a
            href={SITE_PROFILE.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="profile-follow-btn"
            aria-label={`${t('profile.follow')} @${SITE_PROFILE.githubUser}`}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] border border-white/[0.1] bg-[#08090C] px-3.5 py-2 text-[14px] font-medium text-[var(--text-secondary)] transition-colors hover:border-white/[0.2] hover:bg-[#1A1F27] hover:text-[var(--text-primary)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            <span>{t('profile.follow')}</span>
          </a>

          <a
            href={SITE_PROFILE.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="profile-star-btn"
            aria-label={`${t('profile.starOnGitHub')} ${SITE_PROFILE.repoName}`}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-[8px] border border-white/[0.14] bg-[#1A1F27] px-3.5 py-2 text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[#22D3EE]/50 hover:text-[#22D3EE] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            <Star className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
            <span>{t('profile.starOnGitHub')}</span>
          </a>
        </div>
      </div>
    </div>
  );
}

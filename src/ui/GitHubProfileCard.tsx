import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { FolderGit2, Github, Star, UserPlus, Users } from 'lucide-react';
import { onScroll, animate, ANIME_EASES, useMotionReduced } from '../anim';
import { useTranslation } from 'react-i18next';
import { SITE_PROFILE } from '../data/site';
import { formatGitHubCount, useCountUp, useGitHubStats } from '../lib/github';
import { useAppStore } from '../store/useAppStore';

interface MagneticActionProps {
  href: string;
  variant: 'primary' | 'secondary';
  ariaLabel: string;
  testId?: string;
  disabledMotion: boolean;
  children: ReactNode;
}

function MagneticActionButton({
  href,
  variant,
  ariaLabel,
  testId,
  disabledMotion,
  children,
}: MagneticActionProps) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [sweeping, setSweeping] = useState(false);

  const onMove = (e: ReactMouseEvent<HTMLAnchorElement>) => {
    if (disabledMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
    const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
    setOffset({
      x: Math.max(-5, Math.min(5, dx * 5)),
      y: Math.max(-5, Math.min(5, dy * 5)),
    });
  };

  const onLeave = () => {
    setOffset({ x: 0, y: 0 });
    setSweeping(false);
  };

  const baseClass =
    variant === 'primary'
      ? 'bg-[#22D3EE] text-[#0B0F17] hover:bg-[#38DFFA] hover:shadow-[0_0_24px_-6px_rgba(34,211,238,0.55)]'
      : 'border border-white/[0.12] bg-[#172033]/85 text-slate-100 hover:border-[#22D3EE]/40 hover:bg-[#1E293B]';

  return (
    <a
      ref={ref}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={ariaLabel}
      data-testid={testId}
      onMouseEnter={() => {
        if (!disabledMotion) setSweeping(true);
      }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={{
        transform: disabledMotion
          ? undefined
          : `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
      }}
      className={`group relative inline-flex flex-1 items-center justify-center gap-2 overflow-hidden rounded-[12px] px-4 py-2.5 text-sm font-semibold whitespace-nowrap transition-[transform,background-color,border-color,box-shadow] duration-[220ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${baseClass}`}
    >
      {/* Subtle pulse sweep on hover */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 skew-x-[-20deg] bg-gradient-to-r from-transparent ${
          variant === 'primary' ? 'via-white/35' : 'via-[#22D3EE]/22'
        } to-transparent transition-transform duration-[600ms] ease-out ${
          sweeping && !disabledMotion ? 'translate-x-[320%]' : '-translate-x-full'
        }`}
      />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </a>
  );
}

interface StatChipProps {
  label: string;
  value: number | null;
  language: string;
  useBanglaDigits: boolean;
  icon: typeof Star;
  accentClass: string;
  startCount: boolean;
  instantCount: boolean;
  loading: boolean;
  testId: string;
}

function StatChip({
  label,
  value,
  language,
  useBanglaDigits,
  icon: Icon,
  accentClass,
  startCount,
  instantCount,
  loading,
  testId,
}: StatChipProps) {
  const animated = useCountUp(value, {
    durationMs: 780,
    start: startCount,
    instant: instantCount,
  });
  const formatted = formatGitHubCount(animated, language, useBanglaDigits);

  return (
    <div
      data-testid={testId}
      className="flex flex-col items-start gap-1 rounded-[12px] border border-white/[0.06] bg-[#0B0F17]/65 px-3 py-2.5"
    >
      <div className="flex items-center gap-1.5 text-xs text-slate-400">
        <Icon className={`h-3.5 w-3.5 ${accentClass}`} aria-hidden="true" />
        <span>{label}</span>
      </div>
      {loading ? (
        <div className="skeleton-shimmer h-5 w-12 rounded-md" aria-hidden="true" />
      ) : (
        <span className="font-mono text-base font-semibold text-slate-100 tabular-nums">
          {formatted || '—'}
        </span>
      )}
    </div>
  );
}

export function GitHubProfileCard() {
  const { t } = useTranslation('footer');
  const language = useAppStore((s) => s.language);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const qualityMode = useAppStore((s) => s.qualityMode);
  const reducedMotion = useMotionReduced();
  const { stats, loading } = useGitHubStats();

  const cardRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(reducedMotion);

  useEffect(() => {
    const el = cardRef.current;
    if (!el || reducedMotion) {
      setInView(true);
      return;
    }
    const obs = onScroll({
      target: el,
      enter: 'bottom-=12% top',
      repeat: false,
      onEnter: () => {
        setInView(true);
        animate(el, {
          opacity: [0, 1],
          translateY: [12, 0],
          duration: 380,
          ease: ANIME_EASES.outExpo,
        });
      },
    });
    if (el.getBoundingClientRect().top < window.innerHeight * 0.94) {
      setInView(true);
    }
    return () => {
      obs.revert();
    };
  }, [reducedMotion]);

  const [avatarFailed, setAvatarFailed] = useState(false);
  const [avatarSrc, setAvatarSrc] = useState<string>(
    stats?.avatar_url || SITE_PROFILE.fallbackAvatar
  );
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [pointer, setPointer] = useState({
    active: false,
    x: 50,
    y: 50,
    angle: 135,
    rx: 0,
    ry: 0,
  });

  useEffect(() => {
    setIsTouchDevice(
      typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)
    );
  }, []);

  useEffect(() => {
    if (stats?.avatar_url) {
      setAvatarSrc(stats.avatar_url);
      setAvatarFailed(false);
    }
  }, [stats?.avatar_url]);

  const disableEffects = reducedMotion || qualityMode === 'low' || isTouchDevice;

  const handleMouseMove = useCallback(
    (e: ReactMouseEvent<HTMLDivElement>) => {
      if (disableEffects || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const cx = px - 0.5;
      const cy = py - 0.5;
      const angle = (Math.atan2(cy, cx) * 180) / Math.PI + 90;

      // Max 5 deg tilt
      const ry = Math.max(-5, Math.min(5, cx * 10));
      const rx = Math.max(-5, Math.min(5, -cy * 10));

      setPointer({
        active: true,
        x: px * 100,
        y: py * 100,
        angle,
        rx,
        ry,
      });
    },
    [disableEffects]
  );

  const handleMouseLeave = useCallback(() => {
    setPointer((prev) => ({
      ...prev,
      active: false,
      rx: 0,
      ry: 0,
    }));
  }, []);

  const tagline = language === 'bn' ? SITE_PROFILE.taglineBn : SITE_PROFILE.tagline;

  return (
    <div
      ref={cardRef}
      data-testid="github-profile-card"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: disableEffects
          ? undefined
          : `perspective(920px) rotateX(${pointer.rx.toFixed(2)}deg) rotateY(${pointer.ry.toFixed(2)}deg)`,
        backgroundImage: disableEffects
          ? 'linear-gradient(135deg, rgba(255,255,255,0.09), rgba(255,255,255,0.03))'
          : `conic-gradient(from ${pointer.angle.toFixed(1)}deg at 50% 50%, rgba(34,211,238,${
              pointer.active ? 0.62 : 0.28
            }) 0deg, rgba(167,139,250,${
              pointer.active ? 0.5 : 0.22
            }) 110deg, rgba(255,255,255,0.06) 220deg, rgba(34,211,238,${
              pointer.active ? 0.62 : 0.28
            }) 360deg)`,
      }}
      className="relative w-full max-w-[400px] rounded-[16px] p-[1px] shadow-[var(--shadow-calm)] transition-transform duration-[220ms] ease-out"
    >
      {/* Inner Glass Surface */}
      <div className="relative overflow-hidden rounded-[15px] bg-[#111827]/88 p-5 backdrop-blur-[16px] sm:p-6">
        {/* Moving radial highlight following pointer */}
        {!disableEffects && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-300 ease-out"
            style={{
              opacity: pointer.active ? 1 : 0,
              background: `radial-gradient(280px circle at ${pointer.x}% ${pointer.y}%, rgba(34,211,238,0.12), rgba(167,139,250,0.04) 45%, transparent 72%)`,
            }}
          />
        )}

        <div className="relative z-10 space-y-5">
          {/* Identity row */}
          <div className="flex items-center gap-4">
            <div className="relative h-14 w-14 shrink-0">
              {/* Slowly rotating gradient ring */}
              <div
                aria-hidden="true"
                className={`absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#22D3EE,#A78BFA,#34D399,#22D3EE)] p-[2px] ${
                  reducedMotion || qualityMode === 'low' ? '' : 'avatar-ring-spin'
                }`}
              >
                <div className="h-full w-full rounded-full bg-[#0B0F17]" />
              </div>
              {!avatarFailed ? (
                <img
                  src={avatarSrc}
                  alt={`${SITE_PROFILE.displayName} GitHub avatar`}
                  referrerPolicy="no-referrer"
                  onError={() => {
                    if (avatarSrc !== SITE_PROFILE.fallbackAvatar) {
                      setAvatarSrc(SITE_PROFILE.fallbackAvatar);
                    } else {
                      setAvatarFailed(true);
                    }
                  }}
                  className="relative z-10 m-[3px] h-[50px] w-[50px] rounded-full bg-[#0B0F17] object-cover"
                />
              ) : (
                <span className="relative z-10 m-[3px] flex h-[50px] w-[50px] items-center justify-center rounded-full bg-[#0B0F17] text-[#22D3EE]">
                  <Github className="h-6 w-6" aria-hidden="true" />
                </span>
              )}
              {/* Online status indicator dot */}
              <span
                title="Online"
                aria-label="Online status"
                className="absolute right-0 bottom-0 z-20 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#111827]"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.75)]" />
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-2">
                <span className="truncate text-base font-semibold text-slate-100">
                  {SITE_PROFILE.displayName}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#34D399]/12 px-2 py-0.5 text-[13px] font-medium text-[#34D399]">
                  {t('profile.online')}
                </span>
              </div>
              <a
                href={SITE_PROFILE.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-mono text-xs text-slate-400 transition-colors hover:text-[#22D3EE] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
              >
                @{SITE_PROFILE.githubUser}
              </a>
            </div>
          </div>

          {/* Tagline from /src/data/site.ts */}
          <p className="text-[14px] leading-relaxed text-slate-300">{tagline}</p>

          {/* 3 Live Stat Chips */}
          <div className="grid grid-cols-3 gap-2.5">
            <StatChip
              label={t('profile.stars')}
              value={stats?.stars ?? null}
              language={language}
              useBanglaDigits={useBanglaDigits}
              icon={Star}
              accentClass="text-[#FBBF24]"
              startCount={inView}
              instantCount={reducedMotion}
              loading={loading}
              testId="profile-stat-stars"
            />
            <StatChip
              label={t('profile.followers')}
              value={stats?.followers ?? null}
              language={language}
              useBanglaDigits={useBanglaDigits}
              icon={Users}
              accentClass="text-[#22D3EE]"
              startCount={inView}
              instantCount={reducedMotion}
              loading={loading}
              testId="profile-stat-followers"
            />
            <StatChip
              label={t('profile.repos')}
              value={stats?.public_repos ?? null}
              language={language}
              useBanglaDigits={useBanglaDigits}
              icon={FolderGit2}
              accentClass="text-[#A78BFA]"
              startCount={inView}
              instantCount={reducedMotion}
              loading={loading}
              testId="profile-stat-repos"
            />
          </div>

          {/* Two Magnetic Action Buttons */}
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <MagneticActionButton
              href={SITE_PROFILE.profileUrl}
              variant="secondary"
              ariaLabel={`${t('profile.follow')} @${SITE_PROFILE.githubUser}`}
              testId="profile-follow-btn"
              disabledMotion={disableEffects}
            >
              <UserPlus className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
              <span>{t('profile.follow')}</span>
            </MagneticActionButton>

            <MagneticActionButton
              href={SITE_PROFILE.repoUrl}
              variant="primary"
              ariaLabel={`${t('profile.starOnGitHub')} ${SITE_PROFILE.repoName}`}
              testId="profile-star-btn"
              disabledMotion={disableEffects}
            >
              <Star className="h-4 w-4 transition-transform duration-300 group-hover:rotate-[72deg]" aria-hidden="true" />
              <span>{t('profile.starOnGitHub')}</span>
            </MagneticActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}

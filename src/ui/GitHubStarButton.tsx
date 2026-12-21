import { useRef } from 'react';
import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { animate, ANIME_EASES, useMotionReduced } from '../anim';
import { SITE_PROFILE } from '../data/site';
import { formatGitHubCount, useCountUp, useGitHubStats } from '../lib/github';
import { useAppStore } from '../store/useAppStore';

interface GitHubStarButtonProps {
  className?: string;
  fullWidth?: boolean;
  desktopOnly?: boolean;
  testId?: string;
}

export function GitHubStarButton({
  className = '',
  fullWidth = false,
  desktopOnly = false,
  testId = 'header-github-star',
}: GitHubStarButtonProps) {
  const { t } = useTranslation('common');
  const language = useAppStore((s) => s.language);
  const useBanglaDigits = useAppStore((s) => s.useBanglaDigits);
  const reducedMotion = useMotionReduced();
  const { stats } = useGitHubStats();
  const starRef = useRef<SVGSVGElement>(null);

  const animatedStars = useCountUp(stats?.stars ?? null, {
    durationMs: 700,
    instant: reducedMotion,
  });

  const formattedCount = formatGitHubCount(animatedStars, language, useBanglaDigits);
  const starLabel = t('actions.star');
  const ariaLabel = formattedCount
    ? `${starLabel} NetAnatomy3D (${formattedCount})`
    : `${starLabel} NetAnatomy3D`;

  const displayClass = desktopOnly ? 'hidden lg:inline-flex' : 'inline-flex';

  const onEnter = () => {
    if (reducedMotion || !starRef.current) return;
    animate(starRef.current, {
      rotate: 72,
      scale: 1.15,
      duration: 360,
      ease: ANIME_EASES.springSnap,
    });
  };

  const onLeave = () => {
    if (!starRef.current) return;
    animate(starRef.current, {
      rotate: 0,
      scale: 1,
      duration: 300,
      ease: ANIME_EASES.springGentle,
    });
  };

  return (
    <a
      href={SITE_PROFILE.repoUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      aria-label={ariaLabel}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className={`group ${displayClass} h-9 items-center justify-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111827]/88 px-3 text-[14px] font-medium text-[var(--text-primary)] whitespace-nowrap shrink-0 transition-[border-color,background-color,box-shadow,color] duration-[220ms] ease-out hover:border-[#5EEAD4]/50 hover:bg-[#172033] hover:text-[#5EEAD4] hover:shadow-[0_0_22px_-4px_rgba(34,211,238,0.45)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4] ${
        fullWidth ? 'w-full h-11 text-[15px] gap-2' : ''
      } ${className}`}
    >
      <span>{starLabel}</span>
      <Star
        ref={starRef}
        aria-hidden="true"
        className={`h-3.5 w-3.5 text-[#FBBF24] fill-[#FBBF24]/25 group-hover:fill-[#FBBF24] ${
          fullWidth ? 'h-4 w-4' : ''
        }`}
      />
      {formattedCount && (
        <span
          data-readout
          data-testid={`${testId}-count`}
          className="border-l border-white/[0.12] pl-1.5 font-mono text-[13px] font-semibold text-[var(--text-primary)] tabular-nums"
        >
          {formattedCount}
        </span>
      )}
    </a>
  );
}

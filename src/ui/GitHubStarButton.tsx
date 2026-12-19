import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Star } from 'lucide-react';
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
  const language = useAppStore((s) => s.language);
  const reducedMotion = Boolean(useReducedMotion());
  const { stats } = useGitHubStats();
  const [hovered, setHovered] = useState(false);

  const animatedStars = useCountUp(stats?.stars ?? null, {
    durationMs: 700,
    instant: reducedMotion,
  });

  const formattedCount = formatGitHubCount(animatedStars, language);
  const ariaLabel = formattedCount
    ? `Star NetAnatomy3D on GitHub (${formattedCount} stars)`
    : 'Star NetAnatomy3D on GitHub';

  const displayClass = desktopOnly ? 'hidden md:inline-flex' : 'inline-flex';

  return (
    <a
      href={SITE_PROFILE.repoUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      aria-label={ariaLabel}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group ${displayClass} h-8 items-center justify-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111827]/78 px-3 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 transition-[border-color,background-color,box-shadow,color,transform] duration-[220ms] ease-out hover:border-[#22D3EE]/50 hover:bg-[#172033] hover:text-white hover:shadow-[0_0_22px_-4px_rgba(34,211,238,0.45)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
        fullWidth ? 'w-full h-11 text-sm gap-2' : ''
      } ${className}`}
    >
      <span>Star</span>
      <Star
        aria-hidden="true"
        className={`h-3.5 w-3.5 text-[#FBBF24] transition-transform duration-[320ms] ease-out ${
          hovered && !reducedMotion ? 'rotate-[72deg] scale-110 fill-[#FBBF24]' : 'fill-[#FBBF24]/25'
        } ${fullWidth ? 'h-4 w-4' : ''}`}
      />
      {formattedCount && (
        <span
          data-testid={`${testId}-count`}
          className="border-l border-white/[0.1] pl-1.5 font-mono text-[11px] font-semibold text-slate-100 tabular-nums"
        >
          {formattedCount}
        </span>
      )}
    </a>
  );
}

import { useEffect, useRef, useState } from 'react';
import { SITE_PROFILE } from '../data/site';

export interface GitHubStats {
  stars: number | null;
  forks: number | null;
  followers: number | null;
  public_repos: number | null;
  avatar_url: string;
}

interface CachedGitHubStats {
  timestamp: number;
  data: GitHubStats;
}

const CACHE_KEY = 'netanatomy:github-stats:v1';
const CACHE_TTL_MS = 60 * 60 * 1000; // 60 minutes

const REPO_ENDPOINT = `https://api.github.com/repos/${SITE_PROFILE.githubUser}/${SITE_PROFILE.repoName}`;
const USER_ENDPOINT = `https://api.github.com/users/${SITE_PROFILE.githubUser}`;

const BANGLA_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'] as const;

export function toBanglaDigits(input: string): string {
  return input.replace(/\d/g, (digit) => BANGLA_DIGITS[Number(digit)] ?? digit);
}

/**
 * Formats counts compactly (e.g. 128 -> "128", 1234 -> "1.2k")
 * and localizes digits to Bangla when `language === 'bn'`.
 */
export function formatGitHubCount(
  value: number | null | undefined,
  language: string = 'en',
  useBanglaDigits: boolean = true,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }

  const safe = Math.max(0, Math.round(value));
  let formatted: string;

  if (safe >= 1_000_000) {
    formatted = `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  } else if (safe >= 1_000) {
    formatted = `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  } else {
    formatted = String(safe);
  }

  return language === 'bn' && useBanglaDigits ? toBanglaDigits(formatted) : formatted;
}

function readCache(): CachedGitHubStats | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedGitHubStats>;
    if (
      typeof parsed.timestamp !== 'number' ||
      !parsed.data ||
      typeof parsed.data !== 'object'
    ) {
      return null;
    }
    return {
      timestamp: parsed.timestamp,
      data: {
        stars: typeof parsed.data.stars === 'number' ? parsed.data.stars : null,
        forks: typeof parsed.data.forks === 'number' ? parsed.data.forks : null,
        followers: typeof parsed.data.followers === 'number' ? parsed.data.followers : null,
        public_repos: typeof parsed.data.public_repos === 'number' ? parsed.data.public_repos : null,
        avatar_url:
          typeof parsed.data.avatar_url === 'string' && parsed.data.avatar_url.length > 0
            ? parsed.data.avatar_url
            : SITE_PROFILE.fallbackAvatar,
      },
    };
  } catch {
    return null;
  }
}

function writeCache(data: GitHubStats): void {
  try {
    const payload: CachedGitHubStats = {
      timestamp: Date.now(),
      data,
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

// Module-level shared promise so header + footer don't duplicate requests on mount
let inFlightPromise: Promise<GitHubStats | null> | null = null;
let memorySnapshot: CachedGitHubStats | null = null;

function getBestSnapshot(): CachedGitHubStats | null {
  if (memorySnapshot) return memorySnapshot;
  if (typeof window === 'undefined') return null;
  const cached = readCache();
  if (cached) memorySnapshot = cached;
  return cached;
}

async function fetchGitHubStatsFresh(previous: GitHubStats | null): Promise<GitHubStats | null> {
  if (inFlightPromise) return inFlightPromise;

  inFlightPromise = (async () => {
    try {
      const [repoRes, userRes] = await Promise.allSettled([
        fetch(REPO_ENDPOINT, { headers: { Accept: 'application/vnd.github+json' } }),
        fetch(USER_ENDPOINT, { headers: { Accept: 'application/vnd.github+json' } }),
      ]);

      let stars: number | null = previous?.stars ?? null;
      let forks: number | null = previous?.forks ?? null;
      let followers: number | null = previous?.followers ?? null;
      let public_repos: number | null = previous?.public_repos ?? null;
      let avatar_url: string = previous?.avatar_url || SITE_PROFILE.fallbackAvatar;
      let updatedAny = false;

      if (repoRes.status === 'fulfilled' && repoRes.value.ok) {
        const repoJson = (await repoRes.value.json()) as Record<string, unknown>;
        if (typeof repoJson.stargazers_count === 'number') {
          stars = repoJson.stargazers_count;
          updatedAny = true;
        }
        if (typeof repoJson.forks_count === 'number') {
          forks = repoJson.forks_count;
          updatedAny = true;
        }
      }

      if (userRes.status === 'fulfilled' && userRes.value.ok) {
        const userJson = (await userRes.value.json()) as Record<string, unknown>;
        if (typeof userJson.followers === 'number') {
          followers = userJson.followers;
          updatedAny = true;
        }
        if (typeof userJson.public_repos === 'number') {
          public_repos = userJson.public_repos;
          updatedAny = true;
        }
        if (typeof userJson.avatar_url === 'string' && userJson.avatar_url.length > 0) {
          avatar_url = userJson.avatar_url;
          updatedAny = true;
        }
      }

      if (!updatedAny) {
        // Rate limit or network failure — keep last cached value without overwriting
        return previous;
      }

      const next: GitHubStats = {
        stars,
        forks,
        followers,
        public_repos,
        avatar_url,
      };
      memorySnapshot = { timestamp: Date.now(), data: next };
      writeCache(next);
      return next;
    } catch {
      return previous;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

export interface UseGitHubStatsResult {
  stats: GitHubStats | null;
  loading: boolean;
  error: boolean;
}

/**
 * Loads GitHub repo + profile stats client-side with a 60-minute localStorage cache.
 * Renders cached values immediately and refreshes in the background when stale.
 * Never blocks rendering on error or GitHub API rate limits (60 req/hr).
 */
export function useGitHubStats(): UseGitHubStatsResult {
  const initial = getBestSnapshot();
  const [stats, setStats] = useState<GitHubStats | null>(initial?.data ?? null);
  const [loading, setLoading] = useState<boolean>(!initial);
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const cached = getBestSnapshot();

    if (cached && active) {
      setStats(cached.data);
      setLoading(false);
    }

    const isFresh = cached ? Date.now() - cached.timestamp < CACHE_TTL_MS : false;
    if (isFresh) {
      // Cached value is within the 60 min window; no need to hit the API
      return () => {
        active = false;
      };
    }

    void fetchGitHubStatsFresh(cached?.data ?? null).then((next) => {
      if (!active) return;
      if (next) {
        setStats(next);
        setError(false);
      } else {
        setError(true);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  return { stats, loading, error };
}

/**
 * Smoothly counts a number up once when loaded.
 * Respects reduced-motion by jumping directly to the target value.
 */
export function useCountUp(
  target: number | null | undefined,
  options?: { durationMs?: number; start?: boolean; instant?: boolean }
): number | null {
  const durationMs = options?.durationMs ?? 720;
  const start = options?.start ?? true;
  const instant = options?.instant ?? false;
  const hasAnimatedRef = useRef(false);
  const [display, setDisplay] = useState<number | null>(
    typeof target === 'number' ? (instant ? target : 0) : null
  );

  useEffect(() => {
    if (typeof target !== 'number' || !Number.isFinite(target)) {
      setDisplay(null);
      return;
    }

    if (instant || hasAnimatedRef.current || target === 0) {
      setDisplay(target);
      if (instant || target === 0) {
        hasAnimatedRef.current = true;
      }
      return;
    }

    if (!start) {
      setDisplay(0);
      return;
    }

    hasAnimatedRef.current = true;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(target * eased));
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(target);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, durationMs, start, instant]);

  return display;
}

/** Test-only helper to clear module memory cache when switching between mock scenarios */
export function __resetGitHubMemoryCacheForTests(): void {
  memorySnapshot = null;
  inFlightPromise = null;
}

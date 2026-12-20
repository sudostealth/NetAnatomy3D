import { useEffect, useRef, useState, type DependencyList, type RefObject } from 'react';
import { animate } from 'animejs/animation';
import { createTimeline, type Timeline } from 'animejs/timeline';
import { createTimer } from 'animejs/timer';
import { createAnimatable } from 'animejs/animatable';
import { createDraggable } from 'animejs/draggable';
import { createLayout } from 'animejs/layout';
import { createScope, type Scope } from 'animejs/scope';
import { engine } from 'animejs/engine';
import { onScroll, type ScrollObserver } from 'animejs/events';
import { spring } from 'animejs/easings/spring';
import { eases } from 'animejs/easings/eases';
import { createDrawable, createMotionPath, morphTo } from 'animejs/svg';
import { splitText, scrambleText } from 'animejs/text';
import * as utils from 'animejs/utils';
import { waapi } from 'animejs/waapi';
import type { ScrollObserverParams } from 'animejs';
import { useAppStore } from '../store/useAppStore';

// Configure Anime.js single global engine defaults once
if (typeof window !== 'undefined') {
  engine.pauseOnDocumentHidden = true;
}

// Re-export modular tree-shaken Anime.js v4/v5 primitives
export {
  animate,
  createTimeline,
  createTimer,
  createAnimatable,
  createDraggable,
  createLayout,
  createScope,
  engine,
  onScroll,
  spring,
  eases,
  createDrawable,
  createMotionPath,
  morphTo,
  splitText,
  scrambleText,
  utils,
  waapi,
};
export type { Scope, Timeline, ScrollObserver };

// Convenience alias matching Anime.js v4 stagger export
export const stagger = utils.stagger;

/**
 * Shared NetAnatomy 3D Anime.js eases (Calm Lab aesthetic: crisp, geometric, zero frantic overshoot).
 */
export const ANIME_EASES = {
  inOutCubic: 'inOut(3)',
  inOutQuad: 'inOutQuad',
  outExpo: 'outExpo',
  inOutExpo: 'inOutExpo',
  outQuad: 'outQuad',
  linear: 'linear',
  springSnap: spring({ bounce: 0.16, duration: 360 }),
  springGentle: spring({ bounce: 0.08, duration: 520 }),
  springMagnetic: spring({ stiffness: 260, damping: 20, mass: 0.7 }),
  springButton: spring({ stiffness: 420, damping: 24, mass: 0.6 }),
} as const;

/**
 * Shared durations in milliseconds.
 */
export const ANIME_DURATIONS = {
  fast: 250,
  base: 500,
  slow: 900,
} as const;

/**
 * Shared stagger presets.
 */
export const ANIME_STAGGERS = {
  list: () => stagger(45, { from: 'first' }),
  listTight: () => stagger(30, { from: 'first' }),
  fromFirst: (ms = 60) => stagger(ms, { from: 'first' }),
  fromRandom: (ms = 40) => stagger(ms, { from: 'random' }),
  gridFromCenter: (grid: [number, number], ms = 42) =>
    stagger(ms, { grid, from: 'center' }),
  gridFromIndex: (grid: [number, number], fromIndex: number, ms = 36) =>
    stagger(ms, { grid, from: fromIndex }),
  gridFromFirst: (grid: [number, number], ms = 48) =>
    stagger(ms, { grid, from: 'first' }),
} as const;

export const ANIME_MEDIA_QUERIES = {
  reduced: '(prefers-reduced-motion: reduce)',
  mobile: '(max-width: 767px)',
  touch: '(hover: none)',
} as const;

/**
 * Returns true if animations should be reduced or paused globally
 * (OS prefers-reduced-motion OR user footer "Pause animations" toggle).
 */
export function useMotionReduced(): boolean {
  const paused = useAppStore((s) => s.animationsPaused);
  const [osReduced, setOsReduced] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(ANIME_MEDIA_QUERIES.reduced).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia(ANIME_MEDIA_QUERIES.reduced);
    const onChange = (e: MediaQueryListEvent) => setOsReduced(e.matches);
    setOsReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return paused || osReduced;
}

/**
 * Returns true when ambient background loops should stay disabled
 * (reduced motion, user pause, or low-quality graphics mode).
 */
export function useAmbientMotionEnabled(): boolean {
  const reduced = useMotionReduced();
  const lowQuality = useAppStore((s) => s.qualityMode === 'low');
  return !reduced && !lowQuality;
}

/**
 * Synchronizes Anime.js global engine pause/resume with footer pause toggle.
 */
export function syncGlobalEnginePause(paused: boolean): void {
  if (typeof window === 'undefined') return;
  if (paused) {
    engine.pause();
  } else {
    engine.resume();
  }
}

/**
 * React StrictMode-safe Anime.js Scope hook.
 * Automatically configures root + standard mediaQueries and reverts on unmount.
 */
export function useAnimeScope<T extends HTMLElement = HTMLElement>(
  rootRef: RefObject<T | null>,
  setup: (scope: Scope) => (() => void) | void,
  deps: DependencyList = [],
): RefObject<Scope | null> {
  const scopeRef = useRef<Scope | null>(null);
  const paused = useAppStore((s) => s.animationsPaused);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const scope = createScope({
      root,
      mediaQueries: ANIME_MEDIA_QUERIES,
    }).add((self) => {
      if (paused || !self) {
        return;
      }
      return setup(self);
    });

    scopeRef.current = scope;

    return () => {
      scope.revert();
      scopeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootRef, paused, ...deps]);

  return scopeRef;
}

/**
 * Scroll-synced timeline helper using Anime.js onScroll({ sync }).
 * Automatically cleans up on unmount or when reduced motion is enabled.
 */
export function useScrollSync<T extends HTMLElement = HTMLElement>(
  targetRef: RefObject<T | null>,
  tlFactory: (target: T, scope: Scope) => Timeline | void,
  options: Omit<ScrollObserverParams, 'target'> = {},
  deps: DependencyList = [],
): void {
  const reduced = useMotionReduced();

  useEffect(() => {
    const el = targetRef.current;
    if (!el || reduced) return;

    let observer: ScrollObserver | null = null;
    const scope = createScope({
      root: el,
      mediaQueries: ANIME_MEDIA_QUERIES,
    }).add((self) => {
      if (!self || self.matches.reduced) return;
      const tl = tlFactory(el, self);
      if (tl) {
        observer = onScroll({
          target: el,
          sync: 0.28,
          ...options,
        }).link(tl);
      }
    });

    return () => {
      observer?.revert();
      scope.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetRef, reduced, ...deps]);
}

/**
 * One-shot viewport enter reveal helper driven by Anime.js onScroll({ enter }).
 * Falls back immediately to entered=true under reduced motion so content is never hidden.
 */
export function useInViewOnce<T extends HTMLElement = HTMLElement>(
  targetRef: RefObject<T | null>,
  options: { enter?: string; onEnter?: (el: T) => void } = {},
): boolean {
  const reduced = useMotionReduced();
  const [entered, setEntered] = useState(reduced);
  const firedRef = useRef(reduced);

  useEffect(() => {
    if (reduced) {
      setEntered(true);
      firedRef.current = true;
      return;
    }
    const el = targetRef.current;
    if (!el || firedRef.current) return;

    const obs = onScroll({
      target: el,
      enter: options.enter ?? 'bottom-=12% top',
      repeat: false,
      onEnter: () => {
        if (firedRef.current) return;
        firedRef.current = true;
        setEntered(true);
        options.onEnter?.(el);
      },
    });

    // If element is already above or inside the fold on mount, trigger immediately
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0 && !firedRef.current) {
      firedRef.current = true;
      setEntered(true);
      options.onEnter?.(el);
    }

    return () => {
      obs.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetRef, reduced, options.enter]);

  return entered;
}

/**
 * Helper to check if a string contains Bangla Unicode glyphs (U+0980..U+09FF).
 */
export function containsBangla(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

/**
 * Splits a string into grapheme clusters via Intl.Segmenter so Bangla conjuncts never break.
 */
export function splitGraphemes(text: string, locale = 'bn'): string[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const seg = new Intl.Segmenter(locale, { granularity: 'grapheme' });
    return Array.from(seg.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

/**
 * Splits text safely into words while preserving Bangla conjunct integrity.
 */
export function splitWordsSafe(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

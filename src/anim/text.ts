import { animate, createTimeline, containsBangla, ANIME_DURATIONS, ANIME_EASES, stagger } from './index';
import { scrambleText } from 'animejs/text';
import { splitText } from 'animejs/text';

export interface HeadlineOptions {
  delay?: number;
  staggerMs?: number;
  duration?: number;
  reduced?: boolean;
}

/**
 * Reveals an element's words rising from y:'100%' -> '0%' inside overflow-hidden masks.
 * Uses Anime.js splitText for Latin and preserves Bangla word/conjunct shaping intact.
 */
export function animateHeadlineWords(
  el: HTMLElement,
  opts: HeadlineOptions = {},
): () => void {
  const { delay = 0, staggerMs = 50, duration = 650, reduced = false } = opts;
  const text = el.textContent ?? '';

  if (reduced) {
    const anim = animate(el, {
      opacity: [0, 1],
      duration: ANIME_DURATIONS.fast,
      ease: ANIME_EASES.outQuad,
    });
    return () => {
      anim.revert();
    };
  }

  // Bangla conjunct safety: wrap words manually with Intl-safe whitespace splits
  if (containsBangla(text)) {
    const originalHtml = el.innerHTML;
    const words = text.trim().split(/\s+/).filter(Boolean);
    el.innerHTML = words
      .map(
        (w) =>
          `<span class="inline-block overflow-hidden align-top pb-[0.14em]"><span class="anime-bn-word inline-block will-change-transform">${escapeHtml(w)}</span></span>`,
      )
      .join(' ');
    const wordEls = el.querySelectorAll('.anime-bn-word');
    const anim = animate(wordEls, {
      translateY: ['105%', '0%'],
      opacity: [0, 1],
      duration,
      delay: stagger(staggerMs, { start: delay }),
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
      el.innerHTML = originalHtml;
    };
  }

  const splitter = splitText(el, {
    words: { wrap: 'clip' },
  });

  const anim = animate(splitter.words, {
    translateY: ['105%', '0%'],
    opacity: [0, 1],
    duration,
    delay: stagger(staggerMs, { start: delay }),
    ease: ANIME_EASES.outExpo,
  });

  return () => {
    anim.revert();
    splitter.revert();
  };
}

/**
 * Reveals subtitle/body text line by line using splitText lines on Latin,
 * or smooth whole-paragraph fade-up on Bangla so conjuncts never split awkwardly.
 */
export function animateLinesReveal(
  el: HTMLElement,
  opts: HeadlineOptions = {},
): () => void {
  const { delay = 140, staggerMs = 60, duration = 560, reduced = false } = opts;
  const text = el.textContent ?? '';

  if (reduced || containsBangla(text)) {
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: reduced ? [0, 0] : [10, 0],
      duration: reduced ? ANIME_DURATIONS.fast : duration,
      delay: reduced ? 0 : delay,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }

  const splitter = splitText(el, {
    lines: { wrap: 'clip' },
  });

  const anim = animate(splitter.lines, {
    translateY: ['100%', '0%'],
    opacity: [0, 1],
    duration,
    delay: stagger(staggerMs, { start: delay }),
    ease: ANIME_EASES.outExpo,
  });

  return () => {
    anim.revert();
    splitter.revert();
  };
}

/**
 * Uses Anime.js scrambleText (cursor '░▒▓█') for English/ASCII labels.
 * For Bangla text, NEVER scrambles glyphs — performs a clean word fade-up instead.
 */
export function animateScrambleOrFade(
  el: HTMLElement,
  targetText?: string,
  opts: {
    duration?: number;
    delay?: number;
    cursor?: string;
    chars?: string;
    reduced?: boolean;
  } = {},
): () => void {
  const finalText = targetText ?? el.textContent ?? '';
  const {
    duration = 750,
    delay = 0,
    cursor = '░▒▓█',
    chars = '01ABCDEF/:-_░▒',
    reduced = false,
  } = opts;

  if (reduced) {
    el.textContent = finalText;
    const anim = animate(el, {
      opacity: [0, 1],
      duration: ANIME_DURATIONS.fast,
      ease: ANIME_EASES.outQuad,
    });
    return () => {
      anim.revert();
    };
  }

  if (containsBangla(finalText)) {
    const original = el.innerHTML;
    el.textContent = finalText;
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: [8, 0],
      duration: ANIME_DURATIONS.base,
      delay,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
      el.innerHTML = original;
    };
  }

  const anim = animate(el, {
    textContent: scrambleText({
      text: finalText,
      chars,
      cursor,
      ease: 'inOutQuad',
      revealRate: 52,
      settleDuration: 240,
      duration,
    }),
    delay,
    duration,
    ease: 'linear',
  });

  return () => {
    anim.revert();
    el.textContent = finalText;
  };
}

/**
 * Convenience timeline builder that animates a numeric counter element once with rounding.
 */
export function animateCounter(
  el: HTMLElement,
  toValue: number,
  opts: {
    from?: number;
    duration?: number;
    delay?: number;
    formatter?: (val: number) => string;
    reduced?: boolean;
  } = {},
): () => void {
  const {
    from = 0,
    duration = 900,
    delay = 0,
    formatter = (v) => String(Math.round(v)),
    reduced = false,
  } = opts;

  if (reduced) {
    el.textContent = formatter(toValue);
    return () => {};
  }

  const proxy = { value: from };
  const tl = createTimeline({ autoplay: true }).add(proxy, {
    value: toValue,
    duration,
    delay,
    ease: ANIME_EASES.outExpo,
    onUpdate: () => {
      el.textContent = formatter(proxy.value);
    },
    onComplete: () => {
      el.textContent = formatter(toValue);
    },
  });

  return () => {
    tl.revert();
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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
    el.style.opacity = '1';
    el.style.transform = 'none';
    return () => {};
  }

  // Bangla conjunct safety: wrap words via safe DOM nodes (no innerHTML mutation)
  if (containsBangla(text)) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const fragment = document.createDocumentFragment();
    const wordEls: HTMLSpanElement[] = [];
    words.forEach((w, idx) => {
      const outer = document.createElement('span');
      outer.className = 'inline-block overflow-hidden align-top pb-[0.14em]';
      const inner = document.createElement('span');
      inner.className = 'anime-bn-word inline-block will-change-transform';
      inner.textContent = w;
      outer.appendChild(inner);
      fragment.appendChild(outer);
      if (idx < words.length - 1) {
        fragment.appendChild(document.createTextNode(' '));
      }
      wordEls.push(inner);
    });
    el.textContent = '';
    el.appendChild(fragment);
    const anim = animate(wordEls, {
      translateY: ['105%', '0%'],
      opacity: [0, 1],
      duration,
      delay: stagger(staggerMs, { start: delay }),
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
      el.textContent = text;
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

  if (reduced) {
    el.style.opacity = '1';
    el.style.transform = 'none';
    return () => {};
  }

  if (containsBangla(text)) {
    const anim = animate(el, {
      opacity: [0, 1],
      translateY: [10, 0],
      duration,
      delay,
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
    el.style.opacity = '1';
    el.style.transform = 'none';
    return () => {};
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

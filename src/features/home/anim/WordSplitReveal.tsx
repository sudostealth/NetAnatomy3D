import { useEffect, useRef } from 'react';
import { useMotionReduced, onScroll } from '../../../anim';
import { animateHeadlineWords } from '../../../anim/text';

interface WordSplitRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  /** Play immediately on mount (for hero H1) rather than waiting for scroll inView */
  immediate?: boolean;
  delay?: number;
}

/**
 * Splits a heading by words via Anime.js splitText (Bangla-safe word wrap)
 * and rises each word y: 105% -> 0% inside overflow-hidden clip masks with outExpo.
 */
export function WordSplitReveal({
  text,
  as = 'h2',
  className = '',
  immediate = false,
  delay = 0,
}: WordSplitRevealProps) {
  const reduced = useMotionReduced();
  const ref = useRef<HTMLHeadingElement>(null);
  const Tag = as;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let cleanup: (() => void) | null = null;
    const run = () => {
      if (cleanup) cleanup();
      cleanup = animateHeadlineWords(el, {
        delay: delay * 1000,
        staggerMs: 50,
        duration: 680,
        reduced,
      });
    };

    if (immediate || reduced) {
      run();
      return () => {
        cleanup?.();
      };
    }

    const obs = onScroll({
      target: el,
      enter: 'bottom-=12% top',
      repeat: false,
      onEnter: run,
    });

    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
      run();
    }

    return () => {
      obs.revert();
      cleanup?.();
    };
  }, [delay, immediate, reduced, text]);

  return (
    <Tag key={text} ref={ref} className={className} style={{ textWrap: 'balance' }} aria-label={text}>
      {text}
    </Tag>
  );
}

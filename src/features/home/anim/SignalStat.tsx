import { useEffect, useRef } from 'react';
import { animate, createTimeline, onScroll, ANIME_EASES, useMotionReduced } from '../../../anim';
import { useLocale } from '../../../lib/i18nFormat';

interface SignalStatProps {
  target: number;
  label: string;
  /** 0..1 visual signal-strength fill beside the stat */
  strength?: number;
  delay?: number;
}

/**
 * Slim Home stat item powered by Anime.js:
 * Counts up once with round + fills signal bar inside the same timeline.
 */
export function SignalStat({
  target,
  label,
  strength = 0.82,
  delay = 0,
}: SignalStatProps) {
  const { n } = useLocale('home');
  const rootRef = useRef<HTMLSpanElement>(null);
  const numRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const reduced = useMotionReduced();

  useEffect(() => {
    const root = rootRef.current;
    const numEl = numRef.current;
    const barEl = barRef.current;
    if (!root || !numEl || !barEl) return;

    if (reduced) {
      numEl.textContent = n(target);
      barEl.style.transform = `scaleX(${strength})`;
      return;
    }

    let fired = false;
    let tl: ReturnType<typeof createTimeline> | null = null;

    const run = () => {
      if (fired) return;
      fired = true;
      const proxy = { value: 0 };
      tl = createTimeline({ autoplay: true })
        .add(proxy, {
          value: target,
          duration: 760,
          delay: delay * 1000,
          ease: ANIME_EASES.outExpo,
          onUpdate: () => {
            numEl.textContent = n(Math.round(proxy.value));
          },
          onComplete: () => {
            numEl.textContent = n(target);
          },
        })
        .add(
          barEl,
          {
            scaleX: [0, strength],
            duration: 680,
            ease: ANIME_EASES.outExpo,
          },
          delay * 1000,
        );
    };

    const obs = onScroll({
      target: root,
      enter: 'bottom-=10% top',
      repeat: false,
      onEnter: run,
    });

    if (root.getBoundingClientRect().top < window.innerHeight * 0.95) {
      run();
    } else {
      animate(barEl, { scaleX: 0, duration: 0 });
    }

    return () => {
      obs.revert();
      tl?.revert();
    };
  }, [delay, n, reduced, strength, target]);

  return (
    <span ref={rootRef} className="inline-flex items-center gap-2.5">
      <span
        aria-hidden="true"
        className="relative h-1.5 w-8 overflow-hidden rounded-full bg-white/[0.08]"
      >
        <span
          ref={barRef}
          style={{ transformOrigin: '0% 50%', transform: reduced ? `scaleX(${strength})` : 'scaleX(0)' }}
          className="block h-full w-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#34D399]"
        />
      </span>
      <span className="inline-flex items-baseline gap-1.5">
        <span
          ref={numRef}
          className="font-mono text-sm font-semibold text-slate-200 tabular-nums"
        >
          {n(reduced ? target : 0)}
        </span>
        <span className="text-slate-400">{label}</span>
      </span>
    </span>
  );
}

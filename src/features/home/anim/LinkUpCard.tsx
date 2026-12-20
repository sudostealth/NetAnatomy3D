import { useEffect, useRef, type ReactNode } from 'react';
import { createDrawable, createTimeline, onScroll, ANIME_EASES, useMotionReduced } from '../../../anim';

interface LinkUpCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  ledPosition?: 'top-right' | 'top-left';
}

/**
 * "Link-up" reveal wrapper powered by Anime.js:
 * 1. Top hairline cable draws from left edge via createDrawable
 * 2. Card body fades/rises gently
 * 3. Corner status LED dot transitions to green (#34D399) once linked
 */
export function LinkUpCard({
  children,
  className = '',
  delay = 0,
  ledPosition = 'top-right',
}: LinkUpCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const ledRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const reduced = useMotionReduced();

  useEffect(() => {
    const root = rootRef.current;
    const line = lineRef.current;
    const led = ledRef.current;
    const body = bodyRef.current;
    if (!root || !line || !led || !body) return;

    if (reduced) {
      line.setAttribute('stroke-dashoffset', '0');
      line.style.opacity = '0.65';
      led.style.backgroundColor = '#34D399';
      led.style.boxShadow = '0 0 8px rgba(52,211,153,0.7)';
      body.style.opacity = '1';
      body.style.transform = 'none';
      return;
    }

    let fired = false;
    let tl: ReturnType<typeof createTimeline> | null = null;
    const [drawable] = createDrawable(line);

    const run = () => {
      if (fired) return;
      fired = true;
      tl = createTimeline({ autoplay: true })
        .add(
          drawable,
          {
            draw: ['0 0', '0 1'],
            duration: 420,
            delay: delay * 1000,
            ease: ANIME_EASES.outExpo,
          },
          0,
        )
        .add(
          body,
          {
            opacity: [0, 1],
            translateY: [10, 0],
            duration: 380,
            ease: ANIME_EASES.outExpo,
          },
          delay * 1000 + 60,
        )
        .add(
          led,
          {
            scale: [0.8, 1.2, 1],
            backgroundColor: '#34D399',
            boxShadow: '0 0 8px rgba(52,211,153,0.75)',
            duration: 280,
            ease: ANIME_EASES.springSnap,
          },
          delay * 1000 + 320,
        );
    };

    const obs = onScroll({
      target: root,
      enter: 'bottom-=12% top',
      repeat: false,
      onEnter: run,
    });

    if (root.getBoundingClientRect().top < window.innerHeight * 0.94) {
      run();
    }

    return () => {
      obs.revert();
      tl?.revert();
    };
  }, [delay, reduced]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <svg
        aria-hidden="true"
        viewBox="0 0 100 2"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-0 right-4 left-4 z-10 h-[2px] w-[calc(100%-2rem)] overflow-visible"
      >
        <defs>
          <linearGradient id="linkup-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.15" />
            <stop offset="70%" stopColor="#22D3EE" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <line
          ref={lineRef}
          x1="0"
          y1="1"
          x2="100"
          y2="1"
          stroke="url(#linkup-grad)"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>

      <span
        ref={ledRef}
        aria-hidden="true"
        className={`pointer-events-none absolute top-3 z-10 h-1.5 w-1.5 rounded-full bg-slate-600/50 ${
          ledPosition === 'top-right' ? 'right-3' : 'left-3'
        }`}
      />

      <div ref={bodyRef} className="h-full will-change-transform">
        {children}
      </div>
    </div>
  );
}

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createDrawable, createTimeline, onScroll, ANIME_EASES, useMotionReduced } from '../../../anim';

interface LinkUpCardProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  ledPosition?: 'top-right' | 'top-left';
  /** Opt-in corner link LED strictly for live interactive cards (false by default). */
  showStatusLed?: boolean;
}

/**
 * Restrained optical-bench card wrapper.
 * Removes repetitive green LED dots from routine cards; keeps a whisper-thin
 * hairline reveal only where explicitly opted in.
 */
export function LinkUpCard({
  children,
  className = '',
  delay = 0,
  ledPosition = 'top-right',
  showStatusLed = false,
}: LinkUpCardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGLineElement>(null);
  const ledRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const reduced = useMotionReduced();
  const gradId = `linkup-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

  useEffect(() => {
    const root = rootRef.current;
    const line = lineRef.current;
    const body = bodyRef.current;
    if (!root || !body) return;

    if (reduced || !showStatusLed || !line) {
      body.style.opacity = '1';
      body.style.transform = 'none';
      if (ledRef.current && showStatusLed) {
        ledRef.current.style.backgroundColor = '#34D399';
      }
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
            duration: 380,
            delay: delay * 1000,
            ease: ANIME_EASES.outExpo,
          },
          0,
        )
        .add(
          body,
          {
            opacity: [0.65, 1],
            translateY: [6, 0],
            duration: 320,
            ease: ANIME_EASES.outExpo,
          },
          delay * 1000,
        );
      if (ledRef.current) {
        tl.add(
          ledRef.current,
          {
            backgroundColor: '#34D399',
            duration: 240,
            ease: ANIME_EASES.outQuad,
          },
          delay * 1000 + 260,
        );
      }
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
  }, [delay, reduced, showStatusLed]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {showStatusLed && (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 100 2"
            preserveAspectRatio="none"
            className="pointer-events-none absolute top-0 right-3 left-3 z-10 h-[1.5px] w-[calc(100%-1.5rem)] overflow-visible"
          >
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.1" />
                <stop offset="75%" stopColor="#22D3EE" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#34D399" stopOpacity="0.8" />
              </linearGradient>
            </defs>
            <line
              ref={lineRef}
              x1="0"
              y1="1"
              x2="100"
              y2="1"
              stroke={`url(#${gradId})`}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span
            ref={ledRef}
            aria-hidden="true"
            className={`pointer-events-none absolute top-3.5 z-10 h-1.5 w-1.5 rounded-full bg-slate-600/60 ${
              ledPosition === 'top-right' ? 'right-3.5' : 'left-3.5'
            }`}
          />
        </>
      )}

      <div ref={bodyRef} className="h-full">
        {children}
      </div>
    </div>
  );
}

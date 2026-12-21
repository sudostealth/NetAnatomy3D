import { useEffect, useRef, useState } from 'react';
import { animate, createDrawable, stagger, ANIME_EASES, useMotionReduced } from '../anim';
import i18n from '../i18n';
import { getDevices } from '../data/loader';
import { useAppStore } from '../store/useAppStore';

const SESSION_KEY = 'netanatomy:boot-done-v1';

const STATUS_LINES = {
  en: ['Initializing optical engine', 'Loading hardware specs', 'Calibrating 3D lab'],
  bn: ['অপটিক্যাল ইঞ্জিন চালু হচ্ছে', 'হার্ডওয়্যার তথ্য লোড হচ্ছে', '৩ডি ল্যাব প্রস্তুত হচ্ছে'],
};

export function AppPreloader() {
  const language = useAppStore((s) => s.language);
  const reducedMotion = useMotionReduced();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(SESSION_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [fading, setFading] = useState(false);
  const [progress, setProgress] = useState(12);
  const [statusIdx, setStatusIdx] = useState(0);

  const svgRef = useRef<SVGSVGElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  // Immediately dismiss the static inline HTML shell once React mounts
  useEffect(() => {
    const bootEl = document.getElementById('boot-preloader');
    if (bootEl) {
      bootEl.classList.add('is-done');
      window.setTimeout(() => {
        bootEl.remove();
      }, 260);
    }
  }, []);

  // Draw geometric logo mark with Anime.js createDrawable
  useEffect(() => {
    if (!visible || reducedMotion || !svgRef.current) return;
    const strokes = svgRef.current.querySelectorAll('.bp-logo-draw');
    if (strokes.length === 0) return;
    const drawables = createDrawable(strokes);
    const anim = animate(drawables, {
      draw: ['0 0', '0 1'],
      duration: 620,
      delay: stagger(90),
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [reducedMotion, visible]);

  // Real progress tracking across fonts, i18n, and hardware dataset
  useEffect(() => {
    if (!visible) return;
    const startMs = performance.now();
    let cancelled = false;

    const statusTimer = window.setInterval(() => {
      setStatusIdx((i) => (i + 1) % 3);
    }, 650);

    const finish = () => {
      if (cancelled) return;
      const elapsed = performance.now() - startMs;
      const waitMs = Math.max(0, 500 - elapsed);
      setProgress(100);
      window.setTimeout(() => {
        if (cancelled) return;
        setFading(true);
        try {
          window.sessionStorage.setItem(SESSION_KEY, '1');
        } catch {
          // ignore storage errors
        }
        window.setTimeout(() => {
          if (!cancelled) setVisible(false);
        }, 400);
      }, waitMs);
    };

    // Hard max timeout of 6s so a slow font/asset can never trap the user
    const maxCap = window.setTimeout(finish, 6000);

    const runChecks = async () => {
      // 1) Critical data bundle
      try {
        getDevices();
      } catch {
        // non-fatal
      }
      if (!cancelled) setProgress((p) => Math.max(p, 42));

      // 2) i18n readiness
      if (i18n.isInitialized) {
        if (!cancelled) setProgress((p) => Math.max(p, 72));
      } else {
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          i18n.once('initialized', done);
          window.setTimeout(done, 1500);
        });
        if (!cancelled) setProgress((p) => Math.max(p, 72));
      }

      // 3) Fonts readiness
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready.catch(() => undefined),
          new Promise((r) => window.setTimeout(r, 1200)),
        ]);
      }
      if (!cancelled) setProgress(94);
      finish();
    };

    void runChecks();

    return () => {
      cancelled = true;
      window.clearInterval(statusTimer);
      window.clearTimeout(maxCap);
    };
  }, [visible]);

  useEffect(() => {
    if (!barRef.current) return;
    if (reducedMotion) {
      barRef.current.style.transform = `scaleX(${progress / 100})`;
      return;
    }
    const anim = animate(barRef.current, {
      scaleX: progress / 100,
      duration: 280,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [progress, reducedMotion]);

  if (!visible) return null;

  const lines = language === 'bn' ? STATUS_LINES.bn : STATUS_LINES.en;

  return (
    <div
      data-testid="app-preloader"
      aria-live="polite"
      className={`fixed inset-0 z-[9990] flex flex-col items-center justify-center gap-5 bg-[#0B0F17] transition-opacity duration-[400ms] ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <svg
        ref={svgRef}
        width="48"
        height="48"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          className="bp-logo-draw"
          d="M4 12 L9 5 L15 19 L20 12"
          stroke="#22D3EE"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          className="bp-logo-draw"
          cx="4"
          cy="12"
          r="2"
          stroke="#34D399"
          strokeWidth="1.6"
        />
        <circle
          className="bp-logo-draw"
          cx="20"
          cy="12"
          r="2"
          stroke="#A78BFA"
          strokeWidth="1.6"
        />
      </svg>

      <div className="flex w-52 flex-col gap-2">
        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            ref={barRef}
            style={{ width: '100%', transformOrigin: 'left center', transform: 'scaleX(0.12)' }}
            className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] via-[#34D399] to-[#A78BFA] will-change-transform"
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-[13px] text-slate-400">
          <span className="truncate">{lines[statusIdx]}</span>
          <span className="font-mono text-[#22D3EE] tabular-nums">{progress}%</span>
        </div>
      </div>
    </div>
  );
}

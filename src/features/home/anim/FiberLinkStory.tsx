import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import {
  animate,
  createDrawable,
  createMotionPath,
  createTimeline,
  morphTo,
  onScroll,
  stagger,
  ANIME_EASES,
} from '../../../anim';
import { useLocale } from '../../../lib/i18nFormat';
import { useHomeAnim } from './homeAnimContext';

interface StoryStep {
  number: number;
  id: string;
  eyebrow: string;
  title: string;
  caption: string;
  metric: string;
}

const STEP_IDS = ['uplink', 'olt', 'splitter', 'drop', 'onu'] as const;

function StepDiagram({
  activeStep,
  isBroken,
  reducedMotion,
}: {
  activeStep: number;
  isBroken: boolean;
  reducedMotion: boolean;
}) {
  const { t, n } = useLocale('home');
  const stageRef = useRef<HTMLDivElement>(null);
  const rxValue = isBroken ? -34.8 : -21.4;
  const gaugePct = Math.max(4, Math.min(100, ((rxValue + 40) / 32) * 100));

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const cleanups: Array<() => void> = [];

    if (!reducedMotion) {
      const enterAnim = animate(stage, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: 320,
        ease: ANIME_EASES.outExpo,
      });
      cleanups.push(() => enterAnim.revert());
    }

    // Step 0 (uplink): motion path photon traveling along fiber
    if (activeStep === 0 && !reducedMotion) {
      const path = stage.querySelector('#uplink-fiber-path');
      const pkt = stage.querySelector('#uplink-photon');
      if (path && pkt) {
        const mp = createMotionPath(path);
        const a = animate(pkt, {
          ...mp,
          duration: 1400,
          loop: true,
          ease: 'inOutQuad',
        });
        cleanups.push(() => a.revert());
      }
    }

    // Step 1 (olt): opposite-direction 1490nm & 1310nm BiDi packets
    if (activeStep === 1 && !reducedMotion) {
      const down = stage.querySelector('#bidi-down-pkt');
      const up = stage.querySelector('#bidi-up-pkt');
      if (down) {
        const a = animate(down, {
          translateX: ['-15%', '320%'],
          duration: 1500,
          loop: true,
          ease: 'linear',
        });
        cleanups.push(() => a.revert());
      }
      if (up) {
        const a = animate(up, {
          translateX: ['320%', '-15%'],
          duration: 1500,
          loop: true,
          ease: 'linear',
        });
        cleanups.push(() => a.revert());
      }
    }

    // Step 2 (splitter): createDrawable input + 4 staggered fan-out branches
    if (activeStep === 2) {
      const inLine = stage.querySelector('#splitter-in-line');
      const branches = stage.querySelectorAll('.splitter-branch');
      if (reducedMotion) {
        branches.forEach((b) => b.setAttribute('stroke-dashoffset', '0'));
      } else if (inLine) {
        const [dIn] = createDrawable(inLine);
        const dBranches = createDrawable(branches);
        const tl = createTimeline({ autoplay: true })
          .add(dIn, { draw: ['0 0', '0 1'], duration: 420, ease: ANIME_EASES.outExpo })
          .add(
            dBranches,
            {
              draw: ['0 0', '0 1'],
              duration: 500,
              delay: stagger(75, { from: 'first' }),
              ease: ANIME_EASES.outExpo,
            },
            '-=120',
          );
        cleanups.push(() => tl.revert());
      }
    }

    // Step 3 (drop): UPC <-> APC ferrule morphTo demonstration
    if (activeStep === 3 && !reducedMotion) {
      const morphPath = stage.querySelector('#ferrule-morph-path');
      const apcTarget = stage.querySelector('#ferrule-apc-target');
      if (morphPath && apcTarget) {
        const a = animate(morphPath, {
          d: morphTo(apcTarget),
          duration: 900,
          loop: true,
          alternate: true,
          loopDelay: 600,
          ease: ANIME_EASES.inOutCubic,
        });
        cleanups.push(() => a.revert());
      }
    }

    // Step 4 (onu): Rx gauge needle/bar tween + Break it side timeline
    if (activeStep === 4) {
      const bar = stage.querySelector<HTMLElement>('#rx-gauge-bar');
      if (bar) {
        const a = animate(bar, {
          scaleX: Math.max(0.01, Math.min(1, gaugePct / 100)),
          duration: reducedMotion ? 120 : 480,
          ease: isBroken ? ANIME_EASES.inOutCubic : ANIME_EASES.outExpo,
        });
        cleanups.push(() => a.revert());
      }
      if (isBroken && !reducedMotion) {
        const led = stage.querySelector('[data-testid="onu-los-led"]');
        if (led) {
          const a = animate(led, {
            scale: [1, 1.35, 1],
            opacity: [1, 0.5, 1],
            duration: 600,
            loop: true,
            ease: 'inOutQuad',
          });
          cleanups.push(() => a.revert());
        }
      }
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, [activeStep, gaugePct, isBroken, reducedMotion]);

  return (
    <div className="relative flex min-h-[290px] w-full flex-col justify-center overflow-hidden rounded-[12px] border border-white/[0.08] border-t-white/[0.15] bg-[#111419] p-6 sm:p-8 shadow-[var(--shadow-calm)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      <div
        ref={stageRef}
        key={`${activeStep}-${isBroken ? 'fault' : 'ok'}`}
        className="relative z-10 flex flex-col items-center justify-center gap-6"
      >
        {/* Step 1: IIG Uplink with SVG motion path */}
        {activeStep === 0 && (
          <div className="w-full max-w-md space-y-5">
            <div className="flex items-center justify-between text-xs font-mono text-slate-400">
              <span>IIG / NTTN</span>
              <span className="text-[#22D3EE]">OS2 SMF · 1310 nm</span>
              <span>POP Core</span>
            </div>
            <div className="relative flex items-center justify-between">
              <div className="z-10 flex h-16 w-20 flex-col items-center justify-center rounded-[8px] border border-white/[0.12] bg-[#1A1F27]">
                <span className="font-mono text-[13px] font-semibold text-[#F0F2F5]">NTTN</span>
                <span className="font-mono text-[13px] text-[#34D399]">TX OK</span>
              </div>
              <svg viewBox="0 0 220 28" className="mx-2 h-7 flex-1 overflow-visible" aria-hidden="true">
                <path
                  id="uplink-fiber-path"
                  d="M 0 14 C 70 4, 150 24, 220 14"
                  fill="none"
                  stroke="rgba(234,179,8,0.4)"
                  strokeWidth="2.5"
                />
                <circle
                  id="uplink-photon"
                  cx="0"
                  cy="0"
                  r="4.5"
                  fill="var(--accent-primary)"
                />
              </svg>
              <div className="z-10 flex h-16 w-20 flex-col items-center justify-center rounded-[8px] border border-[#22D3EE]/45 bg-[#08090C]">
                <span className="font-mono text-[13px] font-semibold text-[#22D3EE]">POP</span>
                <span className="font-mono text-[13px] text-[var(--text-muted)]">10G SFP+</span>
              </div>
            </div>
            <div className="text-center font-mono text-xs text-slate-300">
              {t('story.lightEnters')} <span className="text-[#34D399]">{n('+1.2 dBm')}</span>
            </div>
          </div>
        )}

        {/* Step 2: OLT BiDi opposite-direction packets */}
        {activeStep === 1 && (
          <div className="w-full max-w-md space-y-5">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="text-[#22D3EE]">{t('story.downstream')}</span>
              <span className="text-[#FBBF24]">{t('story.upstream')}</span>
            </div>
            <div className="space-y-4">
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  id="bidi-down-pkt"
                  className="h-full w-24 rounded-full bg-gradient-to-r from-transparent via-[#22D3EE] to-[#67E8F9]"
                />
              </div>
              <div className="flex items-center justify-center gap-3">
                <div className="rounded-[8px] border border-[#22D3EE]/35 bg-[#08090C] px-4 py-2 font-mono text-xs text-[#22D3EE]">
                  OLT GPON SFP (Class B+)
                </div>
                <div className="flex gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                  <span className="h-2 w-2 rounded-full bg-[#FBBF24]" />
                </div>
              </div>
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  id="bidi-up-pkt"
                  className="h-full w-24 rounded-full bg-gradient-to-l from-transparent via-[#FBBF24] to-[#FDE68A]"
                />
              </div>
            </div>
            <div className="text-center font-mono text-xs text-slate-300">
              {n(t('story.bidiCaption'))}
            </div>
          </div>
        )}

        {/* Step 3: PLC 1:4 Splitter draw */}
        {activeStep === 2 && (
          <div className="w-full max-w-md space-y-4">
            <svg
              viewBox="0 0 380 150"
              className="mx-auto h-auto w-full max-w-[380px]"
              aria-label="1 to 4 PLC splitter beam division"
            >
              <defs>
                <linearGradient id="split-in" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="1" />
                </linearGradient>
              </defs>
              <line
                id="splitter-in-line"
                x1="12"
                y1="75"
                x2="138"
                y2="75"
                stroke="url(#split-in)"
                strokeWidth="3.5"
              />
              <rect
                x="138"
                y="45"
                width="66"
                height="60"
                rx="8"
                fill="var(--surface-raised)"
                stroke="var(--fiber-smf)"
                strokeWidth="1.5"
              />
              <text x="171" y="73" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontFamily="JetBrains Mono, ui-monospace, monospace">
                PLC 1:4
              </text>
              <text x="171" y="89" textAnchor="middle" fill="var(--fiber-smf)" fontSize="9.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                -7.2 dB
              </text>
              {[24, 58, 92, 126].map((targetY, idx) => (
                <g key={targetY}>
                  <path
                    className="splitter-branch"
                    d={`M 204 ${57 + idx * 12} C 245 ${57 + idx * 12}, 255 ${targetY}, 315 ${targetY}`}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="2"
                    strokeOpacity="0.85"
                  />
                  <text x="324" y={targetY + 4} fill="var(--text-muted)" fontSize="10" fontFamily="JetBrains Mono, ui-monospace, monospace">
                    25% · -7.2 dB
                  </text>
                </g>
              ))}
            </svg>
            <div className="text-center font-mono text-xs text-slate-300">
              {n(t('story.passiveSplitCaption'))}
            </div>
          </div>
        )}

        {/* Step 4: Drop Fiber UPC vs APC morphTo */}
        {activeStep === 3 && (
          <div className="grid w-full max-w-md grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-[14px] border border-sky-400/25 bg-[#111827]/80 p-4 space-y-2.5 text-center">
              <svg viewBox="0 0 120 44" className="mx-auto h-11 w-28" aria-label="UPC to APC ferrule morph">
                <path
                  id="ferrule-morph-path"
                  d="M 10 8 L 58 8 L 58 36 L 10 36 Z"
                  fill="rgba(56,189,248,0.68)"
                  stroke="#7dd3fc"
                  strokeWidth="1.5"
                />
                <path
                  id="ferrule-apc-target"
                  d="M 10 8 L 64 8 L 52 36 L 10 36 Z"
                  fill="none"
                  stroke="none"
                  className="hidden"
                />
                <line x1="60" y1="6" x2="60" y2="38" stroke="var(--text-muted)" strokeWidth="1" strokeDasharray="3 2" opacity="0.55" />
                <path d="M 64 8 L 110 8 L 110 36 L 64 36 Z" fill="rgba(52,211,153,0.45)" stroke="#34d399" strokeWidth="1.2" />
              </svg>
              <div className="font-mono text-xs font-semibold text-sky-300">
                SC/UPC · 0° ↔ 8°
              </div>
              <div className="text-[13px] text-slate-400">{n(t('story.upcSub'))}</div>
            </div>

            <div className="rounded-[14px] border border-emerald-400/35 bg-[#111827]/80 p-4 space-y-2.5 text-center">
              <div className="mx-auto flex h-11 items-center justify-center gap-1">
                <span
                  className="h-6 w-12 rounded-l-[4px] bg-emerald-500/80 border border-emerald-300/60"
                  style={{ clipPath: 'polygon(0 0, 100% 0, 88% 100%, 0 100%)' }}
                />
                <span className="h-6 w-1 bg-emerald-200 rotate-[8deg]" title="8° Angled Ferrule" />
                <span
                  className="h-6 w-12 rounded-r-[4px] bg-emerald-500/80 border border-emerald-300/60"
                  style={{ clipPath: 'polygon(12% 0, 100% 0, 100% 100%, 0 100%)' }}
                />
              </div>
              <div className="font-mono text-xs font-semibold text-[#34D399]">
                SC/APC · 8° Angled
              </div>
              <div className="text-[13px] text-slate-400">{n(t('story.apcSub'))}</div>
            </div>
            <div className="sm:col-span-2 text-center font-mono text-[13px] text-[#FBBF24]">
              {n(t('story.apcWarning'))}
            </div>
          </div>
        )}

        {/* Step 5: ONU Rx Gauge + Break It Fault Replay */}
        {activeStep === 4 && (
          <div className="w-full max-w-md space-y-5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="font-mono text-[13px] text-slate-400 tracking-wider">
                  {t('story.rxMeterLabel')}
                </div>
                <div
                  data-testid="onu-rx-reading"
                  className={`font-mono text-2xl font-bold tabular-nums ${
                    isBroken ? 'text-[#F87171]' : 'text-[#34D399]'
                  }`}
                >
                  {n(rxValue.toFixed(1))} dBm{' '}
                  <span className="text-sm font-semibold">{isBroken ? '· LOS' : '· OK'}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-[12px] bg-[#111827] px-3.5 py-2.5 border border-white/[0.06]">
                <div className="flex flex-col items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
                  <span className="font-mono text-[13px] text-slate-400">PWR</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span
                    className={`h-2.5 w-2.5 rounded-full transition-colors ${
                      isBroken ? 'bg-slate-600' : 'bg-[#34D399] shadow-[0_0_8px_#34D399]'
                    }`}
                  />
                  <span className="font-mono text-[13px] text-slate-400">PON</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <span
                    data-testid="onu-los-led"
                    data-status={isBroken ? 'fault' : 'ok'}
                    className={`h-2.5 w-2.5 rounded-full transition-colors ${
                      isBroken ? 'bg-[#F87171] shadow-[0_0_10px_#F87171]' : 'bg-slate-700'
                    }`}
                  />
                  <span className="font-mono text-[13px] text-slate-400">LOS</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#172033]">
                <div
                  id="rx-gauge-bar"
                  style={{ width: '100%', transform: `scaleX(${Math.max(0.01, Math.min(1, gaugePct / 100))})`, transformOrigin: 'left center' }}
                  className={`h-full rounded-full will-change-transform ${
                    isBroken
                      ? 'bg-gradient-to-r from-[#F87171] to-[#EF4444]'
                      : 'bg-gradient-to-r from-[#22D3EE] to-[#34D399]'
                  }`}
                />
              </div>
              <div className="flex justify-between font-mono text-[13px] text-[var(--text-muted)] tabular-nums">
                <span>{n('-40 dBm (LOS)')}</span>
                <span>{n('-27 dBm min')}</span>
                <span>{n('-8 dBm max')}</span>
              </div>
            </div>

            {isBroken && (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#F87171]/35 bg-[#F87171]/10 px-3.5 py-2 text-xs text-[#FCA5A5]">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#F87171]" aria-hidden="true" />
                <span>{n(t('story.dirtyWarning'))}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Pinned scroll story: "How a fiber link works" (~300vh on desktop).
 * Driven by ONE Anime.js createTimeline with labels ('uplink', 'olt', 'splitter', 'drop', 'onu')
 * synced to scroll progress via onScroll({ sync: 0.3 }).
 */
export function FiberLinkStory() {
  const { t, n } = useLocale('home');
  const { reducedMotion, lowQuality, isMobileViewport, lowFpsMobile, scrollToSection } =
    useHomeAnim();

  const wrapperRef = useRef<HTMLElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const dbmReadoutRef = useRef<HTMLSpanElement>(null);
  const timelineRef = useRef<ReturnType<typeof createTimeline> | null>(null);
  const [scrollStep, setScrollStep] = useState(0);
  const [manualStep, setManualStep] = useState<number | null>(null);
  const [isBroken, setIsBroken] = useState(false);

  const staticFallback = reducedMotion || lowQuality || (isMobileViewport && lowFpsMobile);
  const activeStep = manualStep ?? scrollStep;

  const storySteps: StoryStep[] = useMemo(() => {
    const raw = t('story.steps', { returnObjects: true }) as Array<{
      eyebrow: string;
      title: string;
      caption: string;
      metric: string;
    }>;
    const list = Array.isArray(raw) ? raw : [];
    return STEP_IDS.map((id, idx) => ({
      number: idx + 1,
      id,
      eyebrow: list[idx]?.eyebrow ?? `0${idx + 1}`,
      title: list[idx]?.title ?? '',
      caption: list[idx]?.caption ?? '',
      metric: list[idx]?.metric ?? '',
    }));
  }, [t]);

  // ONE Anime.js timeline synced to scroll via onScroll({ sync: 0.3 })
  useEffect(() => {
    if (staticFallback || !wrapperRef.current) return;
    const el = wrapperRef.current;
    const proxy = { progress: 0 };

    const tl = createTimeline({ autoplay: false })
      .label('uplink', 0)
      .add(proxy, { progress: 0.2, duration: 1000, ease: 'linear' })
      .label('olt', 1000)
      .add(proxy, { progress: 0.4, duration: 1000, ease: 'linear' })
      .label('splitter', 2000)
      .add(proxy, { progress: 0.6, duration: 1000, ease: 'linear' })
      .label('drop', 3000)
      .add(proxy, { progress: 0.8, duration: 1000, ease: 'linear' })
      .label('onu', 4000)
      .add(proxy, { progress: 1.0, duration: 1000, ease: 'linear' });

    timelineRef.current = tl;

    const obs = onScroll({
      target: el,
      enter: 'top top',
      leave: 'bottom bottom',
      sync: 0.3,
      onUpdate: (self) => {
        const p = Math.max(0, Math.min(1, self.progress));
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${p})`;
        }
        if (dbmReadoutRef.current) {
          // Continuous optical budget scrub: +3.5 dBm (OLT Tx) down to -21.4 dBm (ONU Rx)
          const dbm = 3.5 - p * 24.9;
          dbmReadoutRef.current.textContent = `${dbm >= 0 ? '+' : ''}${dbm.toFixed(1)} dBm`;
        }
        const idx = Math.min(4, Math.max(0, Math.floor(p * 5)));
        setScrollStep((prev) => {
          if (prev !== idx) {
            setManualStep(null);
          }
          return idx;
        });
        if (idx < 4) setIsBroken(false);
      },
    }).link(tl);

    return () => {
      obs.revert();
      tl.revert();
      timelineRef.current = null;
    };
  }, [staticFallback]);

  const jumpToStep = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(4, idx));
      setManualStep(clamped);
      if (clamped < 4) setIsBroken(false);
      if (timelineRef.current) {
        timelineRef.current.seek(clamped * 1000);
      }

      if (!staticFallback && wrapperRef.current) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const scrollable = Math.max(1, wrapperRef.current.offsetHeight - window.innerHeight);
        const startY = rect.top + window.scrollY;
        const targetY = startY + scrollable * ((clamped + 0.5) / 5);
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      }
    },
    [staticFallback],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      jumpToStep(activeStep + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      jumpToStep(activeStep - 1);
    }
  };

  const current = storySteps[activeStep];

  if (staticFallback) {
    return (
      <section
        id="fiber-link"
        data-testid="fiber-link-story"
        data-mode="static"
        className="py-14 md:py-20 space-y-8"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1.5">
            <h2 className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100">
              {t('story.title')}
            </h2>
            <p className="max-w-[65ch] text-base text-slate-400">
              {t('story.staticSubtitle')}
            </p>
          </div>
          <Link
            to="/connect"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
          >
            {t('story.openBuilder')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {storySteps.map((s) => (
            <div
              key={s.id}
              data-testid={`fiber-static-card-${s.number}`}
              className="rounded-[12px] border border-white/[0.08] bg-[#111419] p-5 space-y-2.5"
            >
              <div className="font-mono text-[13px] text-[#22D3EE]">{n(s.eyebrow)}</div>
              <h3 className="text-base font-semibold text-slate-100">{s.title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{s.caption}</p>
              <div className="pt-1 font-mono text-xs text-[#34D399]">{n(s.metric)}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsBroken((b) => !b)}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#F87171]/35 bg-[#F87171]/10 px-4 py-2 text-sm font-medium text-[#FCA5A5] cursor-pointer"
          >
            {isBroken ? t('story.restoreStatic') : t('story.breakItStatic')}
          </button>
          <span className="font-mono text-sm text-slate-300" data-testid="onu-rx-reading">
            ONU Rx: {isBroken ? n('-34.8 dBm · LOS') : n('-21.4 dBm · OK')}
          </span>
        </div>
      </section>
    );
  }

  return (
    <section
      id="fiber-link"
      ref={wrapperRef}
      data-testid="fiber-link-story"
      data-mode="pinned"
      data-active-step={activeStep + 1}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label={t('story.ariaLabel')}
      className="relative outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]/40 rounded-[12px]"
      style={{ height: '190vh' }}
    >
      <div className="sticky top-[68px] flex h-[calc(100vh-80px)] min-h-[540px] flex-col justify-center gap-6 py-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[26px] sm:text-[32px] leading-[1.15] font-semibold tracking-tight text-slate-100">
            {t('story.title')}
          </h2>
          <div className="flex items-center gap-4 shrink-0">
            <span
              data-readout
              className="hidden sm:inline-flex items-center gap-2 rounded-[6px] border border-white/[0.08] bg-[#111827] px-2.5 py-1 font-mono text-[13px] tabular-nums"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#EAB308]" aria-hidden="true" />
              <span
                ref={dbmReadoutRef}
                className={activeStep === 4 && isBroken ? 'text-[#F87171]' : 'text-[#34D399]'}
              >
                {activeStep === 4 && isBroken ? n('-34.8 dBm') : n('+3.5 dBm')}
              </span>
            </span>
            <button
              type="button"
              onClick={() => scrollToSection('learn')}
              data-testid="skip-fiber-story"
              className="text-[13px] font-medium text-slate-400 hover:text-[#22D3EE] transition-colors whitespace-nowrap cursor-pointer"
            >
              {t('story.skip')}
            </button>
          </div>
        </div>

        {/* Continuous optical-budget progress rail synced directly to scroll */}
        <div className="space-y-2">
          <div className="h-[2px] w-full overflow-hidden rounded-[1px] bg-white/[0.07]" aria-hidden="true">
            <div
              ref={progressBarRef}
              style={{ transformOrigin: '0% 50%', transform: 'scaleX(0)' }}
              className="h-full w-full bg-gradient-to-r from-[#22D3EE] via-[#EAB308] to-[#34D399]"
            />
          </div>
          <div className="grid grid-cols-5 gap-2 text-[13px] font-mono text-[var(--text-muted)]">
            {['UPLINK', 'OLT B+', '1:4 PLC', 'DROP', 'ONU Rx'].map((label, idx) => (
              <span
                key={label}
                className={`truncate transition-colors ${
                  idx === activeStep
                    ? 'text-[#22D3EE] font-semibold'
                    : idx < activeStep
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)]'
                }`}
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-6 lg:col-span-5">
            <div key={current.id} className="space-y-3">
              <p className="ty-eyebrow">
                {n(current.eyebrow)}
              </p>
              <h3 className="text-2xl sm:text-[26px] font-semibold leading-[1.2] text-slate-100">
                {current.title}
              </h3>
              <p className="line-clamp-2 max-w-[46ch] text-base leading-[1.55] text-slate-400">
                {current.caption}
              </p>
              <div
                className={`pt-1 font-mono text-xs tabular-nums ${
                  activeStep === 4 && isBroken ? 'text-[#F87171]' : 'text-[#34D399]'
                }`}
              >
                {activeStep === 4 && isBroken ? n('RX -34.8 dBm · LOS') : n(current.metric)}
              </div>
            </div>

            {activeStep === 4 && (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="break-fiber-btn"
                  onClick={() => setIsBroken((b) => !b)}
                  className={`inline-flex items-center gap-2 rounded-[12px] px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    isBroken
                      ? 'border border-[#34D399]/40 bg-[#34D399]/14 text-[#A7F3D0] hover:bg-[#34D399]/22'
                      : 'border border-[#F87171]/40 bg-[#F87171]/14 text-[#FCA5A5] hover:bg-[#F87171]/22'
                  }`}
                >
                  {isBroken ? (
                    <>
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      {t('story.restore')}
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      {t('story.breakIt')}
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {storySteps.map((s, idx) => {
                const isActive = idx === activeStep;
                return (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`story-step-btn-${s.number}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => jumpToStep(idx)}
                  className={`inline-flex h-8 min-w-[36px] items-center justify-center rounded-[8px] px-2.5 font-mono text-[13px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#22D3EE] text-[#08090C] font-semibold'
                      : 'bg-[#111419] text-[var(--text-muted)] border border-white/[0.08] hover:text-[var(--text-primary)] hover:bg-[#1A1F27]'
                  }`}
                >
                  {n(s.number)}
                </button>
              );
            })}

            <div className="ml-2 inline-flex items-center gap-1">
              <button
                type="button"
                aria-label={t('story.prevStep')}
                onClick={() => jumpToStep(activeStep - 1)}
                disabled={activeStep === 0}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#111419] text-[var(--text-secondary)] disabled:opacity-35 hover:bg-[#1A1F27] cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={t('story.nextStep')}
                onClick={() => jumpToStep(activeStep + 1)}
                disabled={activeStep === 4}
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#111419] text-[var(--text-secondary)] disabled:opacity-35 hover:bg-[#1A1F27] cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            </div>

            <div className="pt-1">
              <Link
                to="/connect"
                data-cursor="link"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA]"
              >
                {t('story.openBuilder')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <StepDiagram
              activeStep={activeStep}
              isBroken={isBroken}
              reducedMotion={reducedMotion}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion, useScroll } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { CALM_EASE } from '../../../ui/motion';
import { useHomeAnim } from './homeAnimContext';
import { WordSplitReveal } from './WordSplitReveal';

interface StoryStep {
  number: number;
  id: string;
  label: string;
  eyebrow: string;
  title: string;
  caption: string;
  metric: string;
}

const STORY_STEPS: StoryStep[] = [
  {
    number: 1,
    id: 'iig',
    label: 'IIG Uplink',
    eyebrow: '01 · Backhaul',
    title: 'IIG / NTTN uplink enters the POP',
    caption: 'A single 10G optical stream arrives at the provider core over single-mode OS2 fiber.',
    metric: '+1.2 dBm · 10GBASE-LR',
  },
  {
    number: 2,
    id: 'olt',
    label: 'OLT',
    eyebrow: '02 · Aggregation',
    title: 'OLT runs 1490 nm down and 1310 nm up',
    caption: 'One fiber carries both directions simultaneously using BiDi wavelength separation.',
    metric: 'TX +3.5 dBm · Class B+',
  },
  {
    number: 3,
    id: 'splitter',
    label: 'Splitter',
    eyebrow: '03 · ODN',
    title: 'PLC 1:4 splitter divides the beam',
    caption: 'Passive quartz waveguides split light evenly into 4 branches at roughly 7.2 dB loss.',
    metric: '25% share · -7.2 dB',
  },
  {
    number: 4,
    id: 'drop',
    label: 'Drop Fiber',
    eyebrow: '04 · Connector',
    title: 'UPC blue vs APC green mating',
    caption: 'Flat 0° UPC and angled 8° APC ferrules must match—mixing them spikes reflection loss.',
    metric: 'APC -60 dB return loss',
  },
  {
    number: 5,
    id: 'onu',
    label: 'ONU',
    eyebrow: '05 · Subscriber',
    title: 'ONU locks optical Rx power',
    caption: 'The home ONU reads -21.4 dBm with solid green LEDs. Trigger a dirty ferrule to see LOS.',
    metric: 'RX -21.4 dBm · OK',
  },
];

function StepDiagram({
  activeStep,
  isBroken,
  reducedMotion,
}: {
  activeStep: number;
  isBroken: boolean;
  reducedMotion: boolean;
}) {
  const rxValue = isBroken ? -34.8 : -21.4;
  // Map -40..-8 dBm to 0..100% gauge fill
  const gaugePct = Math.max(4, Math.min(100, ((rxValue + 40) / 32) * 100));

  return (
    <div className="relative flex min-h-[290px] w-full flex-col justify-center overflow-hidden rounded-[20px] border border-white/[0.08] bg-[#0B0F17]/92 p-6 sm:p-8 shadow-[var(--shadow-calm)]">
      {/* Subtle blueprint grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #94a3b8 1px, transparent 1px), linear-gradient(to bottom, #94a3b8 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={`${activeStep}-${isBroken ? 'fault' : 'ok'}`}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
          transition={{ duration: 0.28, ease: CALM_EASE }}
          className="relative z-10 flex flex-col items-center justify-center gap-6"
        >
          {/* Step 1: IIG Uplink */}
          {activeStep === 0 && (
            <div className="w-full max-w-md space-y-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>IIG / NTTN</span>
                <span className="text-[#22D3EE]">OS2 SMF · 1310 nm</span>
                <span>POP Core</span>
              </div>
              <div className="relative flex items-center justify-between">
                <div className="z-10 flex h-16 w-20 flex-col items-center justify-center rounded-[12px] border border-white/[0.12] bg-[#172033]">
                  <span className="font-mono text-[11px] font-semibold text-slate-200">NTTN</span>
                  <span className="font-mono text-[10px] text-[#34D399]">TX OK</span>
                </div>
                <div className="relative mx-2 h-[3px] flex-1 overflow-hidden rounded-full bg-white/[0.12]">
                  {!reducedMotion && (
                    <motion.div
                      initial={{ x: '-30%' }}
                      animate={{ x: '260%' }}
                      transition={{ duration: 1.4, ease: CALM_EASE, repeat: 1 }}
                      className="h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-[#22D3EE] to-[#67E8F9] shadow-[0_0_12px_rgba(34,211,238,0.85)]"
                    />
                  )}
                </div>
                <div className="z-10 flex h-16 w-20 flex-col items-center justify-center rounded-[12px] border border-[#22D3EE]/45 bg-[#111827]">
                  <span className="font-mono text-[11px] font-semibold text-[#22D3EE]">POP</span>
                  <span className="font-mono text-[10px] text-slate-400">10G SFP+</span>
                </div>
              </div>
              <div className="text-center font-mono text-xs text-slate-300">
                Light packet enters POP uplink · <span className="text-[#34D399]">+1.2 dBm</span>
              </div>
            </div>
          )}

          {/* Step 2: OLT BiDi */}
          {activeStep === 1 && (
            <div className="w-full max-w-md space-y-5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#22D3EE]">1490 nm Downstream →</span>
                <span className="text-[#A78BFA]">← 1310 nm Upstream</span>
              </div>
              <div className="space-y-4">
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div
                    initial={{ x: reducedMotion ? '0%' : '-40%' }}
                    animate={{ x: '110%' }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 1.5, ease: 'linear', repeat: 1 }
                    }
                    className="h-full w-24 rounded-full bg-gradient-to-r from-transparent via-[#22D3EE] to-[#67E8F9]"
                  />
                </div>
                <div className="flex items-center justify-center gap-3">
                  <div className="rounded-[10px] border border-[#22D3EE]/35 bg-[#111827] px-4 py-2 font-mono text-xs text-[#22D3EE]">
                    OLT GPON SFP (Class B+)
                  </div>
                  <div className="flex gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
                    <span className="h-2 w-2 rounded-full bg-[#22D3EE] shadow-[0_0_8px_#22D3EE]" />
                  </div>
                </div>
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <motion.div
                    initial={{ x: reducedMotion ? '0%' : '140%' }}
                    animate={{ x: '-30%' }}
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { duration: 1.5, ease: 'linear', repeat: 1 }
                    }
                    className="h-full w-24 rounded-full bg-gradient-to-l from-transparent via-[#A78BFA] to-[#C4B5FD]"
                  />
                </div>
              </div>
              <div className="text-center font-mono text-xs text-slate-300">
                2.488G Down / 1.244G Up on one single-mode strand
              </div>
            </div>
          )}

          {/* Step 3: PLC 1:4 Splitter */}
          {activeStep === 2 && (
            <div className="w-full max-w-md space-y-4">
              <svg
                viewBox="0 0 380 150"
                className="mx-auto h-auto w-full max-w-[380px]"
                aria-label="1 to 4 PLC splitter beam division"
              >
                <defs>
                  <linearGradient id="split-in" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.2" />
                    <stop offset="100%" stopColor="#22D3EE" stopOpacity="1" />
                  </linearGradient>
                </defs>
                {/* Input fiber */}
                <motion.line
                  x1="12"
                  y1="75"
                  x2="138"
                  y2="75"
                  stroke="url(#split-in)"
                  strokeWidth="3.5"
                  initial={{ pathLength: reducedMotion ? 1 : 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.45, ease: CALM_EASE }}
                />
                {/* Splitter block */}
                <rect
                  x="138"
                  y="45"
                  width="66"
                  height="60"
                  rx="10"
                  fill="#172033"
                  stroke="#A78BFA"
                  strokeWidth="1.5"
                />
                <text
                  x="171"
                  y="73"
                  textAnchor="middle"
                  fill="#e2e8f0"
                  fontSize="11"
                  fontFamily="monospace"
                >
                  PLC 1:4
                </text>
                <text
                  x="171"
                  y="89"
                  textAnchor="middle"
                  fill="#A78BFA"
                  fontSize="9.5"
                  fontFamily="monospace"
                >
                  -7.2 dB
                </text>

                {/* 4 output branches */}
                {[24, 58, 92, 126].map((targetY, idx) => (
                  <g key={targetY}>
                    <motion.path
                      d={`M 204 ${57 + idx * 12} C 245 ${57 + idx * 12}, 255 ${targetY}, 315 ${targetY}`}
                      fill="none"
                      stroke="#22D3EE"
                      strokeWidth="2"
                      strokeOpacity="0.78"
                      initial={{ pathLength: reducedMotion ? 1 : 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{
                        duration: 0.5,
                        delay: reducedMotion ? 0 : 0.2 + idx * 0.08,
                        ease: CALM_EASE,
                      }}
                    />
                    <text
                      x="324"
                      y={targetY + 4}
                      fill="#94a3b8"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      25% · -7.2 dB
                    </text>
                  </g>
                ))}
              </svg>
              <div className="text-center font-mono text-xs text-slate-300">
                Passive split divides optical power evenly across 4 drops
              </div>
            </div>
          )}

          {/* Step 4: Drop Fiber UPC vs APC */}
          {activeStep === 3 && (
            <div className="grid w-full max-w-md grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-[14px] border border-sky-400/25 bg-[#111827]/80 p-4 space-y-2.5 text-center">
                <div className="mx-auto flex h-12 items-center justify-center gap-1">
                  <span className="h-6 w-12 rounded-l-[4px] bg-sky-500/80 border border-sky-300/60" />
                  <span className="h-5 w-1 bg-slate-200" title="0° Flat Ferrule" />
                  <span className="h-6 w-12 rounded-r-[4px] bg-sky-500/80 border border-sky-300/60" />
                </div>
                <div className="font-mono text-xs font-semibold text-sky-300">
                  SC/UPC · 0° Flat
                </div>
                <div className="text-[11px] text-slate-400">Blue housing · ~-50 dB RL</div>
              </div>

              <div className="rounded-[14px] border border-emerald-400/35 bg-[#111827]/80 p-4 space-y-2.5 text-center">
                <div className="mx-auto flex h-12 items-center justify-center gap-1">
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
                <div className="text-[11px] text-slate-400">Green housing · ~-60 dB RL</div>
              </div>
              <div className="sm:col-span-2 text-center font-mono text-[11px] text-[#FBBF24]">
                Never mate blue UPC into green APC — adds ~4–5 dB loss and damages end-faces
              </div>
            </div>
          )}

          {/* Step 5: ONU Rx Gauge + Break It Fault Replay */}
          {activeStep === 4 && (
            <div className="w-full max-w-md space-y-5">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="font-mono text-[11px] text-slate-400 uppercase tracking-wider">
                    ONU Optical Rx Meter
                  </div>
                  <div
                    data-testid="onu-rx-reading"
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      isBroken ? 'text-[#F87171]' : 'text-[#34D399]'
                    }`}
                  >
                    {rxValue.toFixed(1)} dBm{' '}
                    <span className="text-sm font-semibold">
                      {isBroken ? '· LOS' : '· OK'}
                    </span>
                  </div>
                </div>

                {/* Status LEDs */}
                <div className="flex items-center gap-3 rounded-[12px] bg-[#111827] px-3.5 py-2.5 border border-white/[0.06]">
                  <div className="flex flex-col items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#34D399] shadow-[0_0_8px_#34D399]" />
                    <span className="font-mono text-[9px] text-slate-400">PWR</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <span
                      className={`h-2.5 w-2.5 rounded-full transition-colors ${
                        isBroken
                          ? 'bg-slate-600'
                          : 'bg-[#34D399] shadow-[0_0_8px_#34D399]'
                      }`}
                    />
                    <span className="font-mono text-[9px] text-slate-400">PON</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <span
                      data-testid="onu-los-led"
                      data-status={isBroken ? 'fault' : 'ok'}
                      className={`h-2.5 w-2.5 rounded-full transition-colors ${
                        isBroken
                          ? 'bg-[#F87171] shadow-[0_0_10px_#F87171]'
                          : 'bg-slate-700'
                      }`}
                    />
                    <span className="font-mono text-[9px] text-slate-400">LOS</span>
                  </div>
                </div>
              </div>

              {/* Rx Budget Bar */}
              <div className="space-y-1.5">
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#172033]">
                  <motion.div
                    initial={false}
                    animate={{ width: `${gaugePct}%` }}
                    transition={{ duration: 0.45, ease: CALM_EASE }}
                    className={`h-full rounded-full ${
                      isBroken
                        ? 'bg-gradient-to-r from-[#F87171] to-[#EF4444]'
                        : 'bg-gradient-to-r from-[#22D3EE] to-[#34D399]'
                    }`}
                  />
                </div>
                <div className="flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                  <span>-40 dBm (LOS)</span>
                  <span>-27 dBm min</span>
                  <span>-8 dBm max</span>
                </div>
              </div>

              {isBroken && (
                <div className="flex items-center gap-2 rounded-[10px] border border-[#F87171]/35 bg-[#F87171]/10 px-3.5 py-2 text-xs text-[#FCA5A5]">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#F87171]" aria-hidden="true" />
                  <span>
                    Dirty SC/APC end-face injected ~13.4 dB extra loss. Clean ferrule to restore link.
                  </span>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/**
 * Pinned scroll story: "How a fiber link works" (~300vh on desktop).
 * - Scroll progress drives steps 1 -> 5 smoothly forward & reverse.
 * - Clickable step indicator (1–5), arrow-key navigation, "Skip animation" link.
 * - Step 5 includes a "Break it" button to simulate a dirty connector fault.
 * - Reduced motion or mobile (<768px) with FPS < 40 degrades to 5 static stacked cards.
 */
export function FiberLinkStory() {
  const { reducedMotion, lowQuality, isMobileViewport, lowFpsMobile, scrollToSection } =
    useHomeAnim();

  const wrapperRef = useRef<HTMLElement>(null);
  const [scrollStep, setScrollStep] = useState(0);
  const [manualStep, setManualStep] = useState<number | null>(null);
  const [isBroken, setIsBroken] = useState(false);

  const staticFallback = reducedMotion || lowQuality || (isMobileViewport && lowFpsMobile);
  const activeStep = manualStep ?? scrollStep;

  const { scrollYProgress } = useScroll({
    target: wrapperRef,
    offset: ['start start', 'end end'],
  });

  useEffect(() => {
    if (staticFallback) return;
    return scrollYProgress.on('change', (latest) => {
      const idx = Math.min(4, Math.max(0, Math.floor(latest * 5)));
      setScrollStep((prev) => {
        if (prev !== idx) {
          setManualStep(null);
        }
        return idx;
      });
      if (idx < 4) setIsBroken(false);
    });
  }, [scrollYProgress, staticFallback]);

  const jumpToStep = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(4, idx));
      setManualStep(clamped);
      if (clamped < 4) setIsBroken(false);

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

  const current = STORY_STEPS[activeStep];

  // Static stacked-card degradation for reduced motion or low-FPS mobile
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
              How a fiber link works
            </h2>
            <p className="max-w-[65ch] text-base text-slate-400">
              Five steps from the POP uplink to the subscriber ONU.
            </p>
          </div>
          <Link
            to="/connect"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
          >
            Open link builder
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          {STORY_STEPS.map((s) => (
            <div
              key={s.id}
              data-testid={`fiber-static-card-${s.number}`}
              className="rounded-[16px] border border-white/[0.06] bg-[#111827]/72 p-5 space-y-2.5"
            >
              <div className="font-mono text-[11px] text-[#22D3EE]">{s.eyebrow}</div>
              <h3 className="text-base font-semibold text-slate-100">{s.title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{s.caption}</p>
              <div className="pt-1 font-mono text-xs text-[#34D399]">{s.metric}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setIsBroken((b) => !b)}
            className="inline-flex items-center gap-2 rounded-[12px] border border-[#F87171]/35 bg-[#F87171]/10 px-4 py-2 text-sm font-medium text-[#FCA5A5] cursor-pointer"
          >
            {isBroken ? 'Restore clean ferrule' : 'Break it (dirty ferrule)'}
          </button>
          <span className="font-mono text-sm text-slate-300" data-testid="onu-rx-reading">
            ONU Rx: {isBroken ? '-34.8 dBm · LOS' : '-21.4 dBm · OK'}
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
      aria-label="How a fiber link works interactive scroll story"
      className="relative outline-none focus-visible:ring-1 focus-visible:ring-[#22D3EE]/40 rounded-[20px]"
      style={{ height: '300vh' }}
    >
      <div className="sticky top-[68px] flex h-[calc(100vh-80px)] min-h-[540px] flex-col justify-center gap-6 py-4">
        {/* Top bar: section header + Skip animation */}
        <div className="flex items-center justify-between gap-4">
          <WordSplitReveal
            text="How a fiber link works"
            as="h2"
            className="text-[26px] sm:text-[32px] leading-[1.15] font-semibold tracking-tight text-slate-100"
          />
          <button
            type="button"
            onClick={() => scrollToSection('learn')}
            data-testid="skip-fiber-story"
            className="text-xs font-medium text-slate-400 hover:text-[#22D3EE] transition-colors whitespace-nowrap cursor-pointer"
          >
            Skip animation
          </button>
        </div>

        {/* Main 2-column stage */}
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left: Step caption (max 2 lines) + controls */}
          <div className="space-y-6 lg:col-span-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25, ease: CALM_EASE }}
                className="space-y-3"
              >
                <p className="font-mono text-xs font-medium tracking-[0.12em] text-[#22D3EE] uppercase">
                  {current.eyebrow}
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
                  {activeStep === 4 && isBroken ? 'RX -34.8 dBm · LOS' : current.metric}
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Step 5 fault simulation button */}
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
                      Clean ferrule &amp; restore
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      Break it
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Clickable 1-5 step indicator + Prev/Next */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              {STORY_STEPS.map((s, idx) => {
                const isActive = idx === activeStep;
                return (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`story-step-btn-${s.number}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => jumpToStep(idx)}
                    className={`inline-flex h-8 min-w-[36px] items-center justify-center rounded-[10px] px-2.5 font-mono text-xs font-medium transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#22D3EE] text-[#0B0F17] font-semibold'
                        : 'bg-[#111827] text-slate-400 border border-white/[0.06] hover:text-slate-200 hover:bg-[#172033]'
                    }`}
                  >
                    {s.number}
                  </button>
                );
              })}

              <div className="ml-2 inline-flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous step"
                  onClick={() => jumpToStep(activeStep - 1)}
                  disabled={activeStep === 0}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/[0.06] bg-[#111827] text-slate-300 disabled:opacity-35 hover:bg-[#172033] cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next step"
                  onClick={() => jumpToStep(activeStep + 1)}
                  disabled={activeStep === 4}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-white/[0.06] bg-[#111827] text-slate-300 disabled:opacity-35 hover:bg-[#172033] cursor-pointer disabled:cursor-not-allowed"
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
                Open link builder
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Right: Animated diagram */}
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

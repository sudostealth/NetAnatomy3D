import { useEffect, useRef, useState } from 'react';
import {
  animate,
  createDrawable,
  createMotionPath,
  createDraggable,
  createTimeline,
  morphTo,
  stagger,
  ANIME_DURATIONS,
  ANIME_EASES,
  useMotionReduced,
} from '../../anim';
import {
  animateHeadlineWords,
  animateScrambleOrFade,
  animateCounter,
} from '../../anim/text';
import { DotGridCanvas } from '../../anim/DotGridCanvas';
import { MagneticButton } from '../home/anim/MagneticButton';
import { Button, Card, SectionHeader } from '../../ui/primitives';
import { Pause, Play, RotateCcw } from 'lucide-react';

const UPC_PATH = 'M 20 55 L 70 55 L 70 25 L 120 25 L 120 85 L 70 85 L 70 55';
const APC_PATH = 'M 20 55 L 70 55 L 70 25 L 128 32 L 112 88 L 70 85 L 70 55';

export function AnimLabPage() {
  const reduced = useMotionReduced();
  const [replayTick, setReplayTick] = useState(0);
  const [isApc, setIsApc] = useState(false);
  const [paused, setPaused] = useState(false);

  const easeRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const enWordRef = useRef<HTMLHeadingElement>(null);
  const bnWordRef = useRef<HTMLHeadingElement>(null);
  const scrambleEnRef = useRef<HTMLParagraphElement>(null);
  const scrambleBnRef = useRef<HTMLParagraphElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const svgDrawRef = useRef<SVGSVGElement>(null);
  const motionPathSvgRef = useRef<SVGSVGElement>(null);
  const morphPathRef = useRef<SVGPathElement>(null);
  const morphTargetRef = useRef<SVGPathElement>(null);
  const dragBoxRef = useRef<HTMLDivElement>(null);
  const dragHandleRef = useRef<HTMLDivElement>(null);
  const tlRef = useRef<ReturnType<typeof createTimeline> | null>(null);

  // 1) Ease & Duration racers
  useEffect(() => {
    const el = easeRef.current;
    if (!el || reduced) return;
    const bars = el.querySelectorAll('.ease-bar');
    const eases = [
      ANIME_EASES.outExpo,
      ANIME_EASES.inOutCubic,
      ANIME_EASES.inOutQuad,
      ANIME_EASES.springSnap,
    ];
    const anims = Array.from(bars).map((bar, i) =>
      animate(bar, {
        translateX: [0, 220],
        duration: i === 3 ? 620 : ANIME_DURATIONS.slow,
        delay: i * 80,
        ease: eases[i],
      }),
    );
    return () => {
      anims.forEach((a) => a.revert());
    };
  }, [replayTick, reduced]);

  // 2) Grid-from-center stagger
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid || reduced) return;
    const cells = grid.querySelectorAll('.grid-cell');
    const anim = animate(cells, {
      scale: [0.3, 1],
      opacity: [0.2, 1],
      delay: stagger(40, { grid: [7, 4], from: 'center' }),
      duration: 520,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [replayTick, reduced]);

  // 3) Text choreography (EN splitText + BN safe word wrap + scrambleText vs BN fade)
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (enWordRef.current) {
      cleanups.push(animateHeadlineWords(enWordRef.current, { reduced }));
    }
    if (bnWordRef.current) {
      cleanups.push(animateHeadlineWords(bnWordRef.current, { reduced, delay: 120 }));
    }
    if (scrambleEnRef.current) {
      cleanups.push(
        animateScrambleOrFade(scrambleEnRef.current, 'GPON_OLT :: RX -18.4 dBm :: LINK_UP', {
          reduced,
          duration: 780,
        }),
      );
    }
    if (scrambleBnRef.current) {
      cleanups.push(
        animateScrambleOrFade(scrambleBnRef.current, 'অপটিক্যাল লিঙ্ক সক্রিয় — যুক্তাক্ষর অক্ষত থাকে', {
          reduced,
          delay: 160,
        }),
      );
    }
    if (counterRef.current) {
      cleanups.push(
        animateCounter(counterRef.current, 1024, {
          from: 0,
          duration: 900,
          reduced,
          formatter: (v) => `${Math.round(v)} Gbps`,
        }),
      );
    }
    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [replayTick, reduced]);

  // 4) SVG createDrawable + createMotionPath
  useEffect(() => {
    const svg = svgDrawRef.current;
    const mpSvg = motionPathSvgRef.current;
    if (reduced) return;

    const cleanups: Array<() => void> = [];
    if (svg) {
      const lines = svg.querySelectorAll('.draw-seg');
      const a = animate(createDrawable(lines), {
        draw: ['0 0', '0 1'],
        delay: stagger(110),
        duration: 680,
        ease: ANIME_EASES.outExpo,
      });
      cleanups.push(() => a.revert());
    }

    if (mpSvg) {
      const pathEl = mpSvg.querySelector('#lab-motion-path') as SVGPathElement | null;
      const packetEl = mpSvg.querySelector('#lab-packet') as SVGCircleElement | null;
      if (pathEl && packetEl) {
        const mp = createMotionPath(pathEl);
        const a = animate(packetEl, {
          ...mp,
          duration: 1800,
          loop: true,
          ease: 'inOutSine',
        });
        tlRef.current = null;
        if (paused) a.pause();
        cleanups.push(() => a.revert());
      }
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [replayTick, reduced, paused]);

  // 5) SVG morphTo (UPC 0° <-> APC 8°)
  useEffect(() => {
    const fromEl = morphPathRef.current;
    const targetEl = morphTargetRef.current;
    if (!fromEl || !targetEl) return;
    targetEl.setAttribute('d', isApc ? APC_PATH : UPC_PATH);
    if (reduced) {
      fromEl.setAttribute('d', isApc ? APC_PATH : UPC_PATH);
      return;
    }
    const anim = animate(fromEl, {
      d: morphTo(targetEl),
      duration: 420,
      ease: ANIME_EASES.inOutCubic,
    });
    return () => {
      anim.revert();
    };
  }, [isApc, reduced]);

  // 6) createDraggable bounded handle
  useEffect(() => {
    const box = dragBoxRef.current;
    const handle = dragHandleRef.current;
    if (!box || !handle) return;
    const drag = createDraggable(handle, {
      container: box,
      releaseEase: ANIME_EASES.springSnap,
    });
    return () => {
      drag.revert();
    };
  }, []);

  return (
    <main className="relative z-10 mx-auto max-w-[1200px] px-5 py-12 md:py-16 sm:px-6 space-y-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.06] pb-6">
        <div className="space-y-2">
          <p className="font-mono text-xs tracking-[0.14em] text-[#22D3EE] uppercase">
            Anime.js v5 · Motion Sandbox
          </p>
          <h1 className="text-[32px] sm:text-[42px] leading-[1.1] font-bold tracking-tight text-slate-100">
            Animation Lab
          </h1>
          <p className="max-w-[60ch] text-sm sm:text-base text-slate-400">
            Live testbench for every shared preset: eases, grid stagger, Latin &amp; Bangla-safe text reveals, SVG draw/morph/path, draggable physics, and interactive dot grid.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="ghost" size="sm" onClick={() => setPaused((p) => !p)}>
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            {paused ? 'Resume Packet' : 'Pause Packet'}
          </Button>
          <Button variant="primary" size="sm" onClick={() => setReplayTick((k) => k + 1)}>
            <RotateCcw className="h-4 w-4" />
            Replay All
          </Button>
        </div>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {/* 1. Eases */}
        <Card className="p-6 space-y-4">
          <SectionHeader title="Eases & Springs" description="outExpo, inOut(3), inOutQuad, and springSnap side-by-side." />
          <div ref={easeRef} className="space-y-3 font-mono text-xs text-slate-400">
            {['outExpo', 'inOut(3)', 'inOutQuad', 'springSnap'].map((label) => (
              <div key={label} className="space-y-1">
                <div className="flex justify-between">
                  <span>{label}</span>
                  <span>{label === 'springSnap' ? '620ms' : '900ms'}</span>
                </div>
                <div className="relative h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                  <span className="ease-bar absolute top-0 left-0 h-2.5 w-10 rounded-full bg-[#22D3EE]" />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* 2. Grid stagger from center */}
        <Card className="p-6 space-y-4">
          <SectionHeader title="Grid Stagger (from center)" description="7×4 matrix radiating outward with 40ms cadence." />
          <div ref={gridRef} className="grid grid-cols-7 gap-2 pt-2">
            {Array.from({ length: 28 }).map((_, idx) => (
              <span
                key={idx}
                className="grid-cell h-8 rounded-[8px] border border-[#22D3EE]/30 bg-[#22D3EE]/15"
              />
            ))}
          </div>
        </Card>

        {/* 3. Text safety (EN + BN) */}
        <Card className="p-6 space-y-4 md:col-span-2">
          <SectionHeader
            title="Typography & Bangla Conjunct Safety"
            description="Latin uses splitText + scrambleText ('░▒▓█'); Bangla uses safe word spans and fade-up so conjuncts never split or scramble."
          />
          <div className="grid gap-6 sm:grid-cols-2">
            <div className="space-y-2 rounded-[12px] bg-[#0B0F17] p-4 border border-white/[0.06]">
              <div className="text-[11px] font-mono text-slate-500">EN · splitText + scrambleText</div>
              <h2 ref={enWordRef} className="text-xl font-semibold text-slate-100">
                Precision Optical Architecture
              </h2>
              <p ref={scrambleEnRef} className="font-mono text-xs text-[#22D3EE]">
                GPON_OLT :: RX -18.4 dBm :: LINK_UP
              </p>
            </div>
            <div className="space-y-2 rounded-[12px] bg-[#0B0F17] p-4 border border-white/[0.06]">
              <div className="text-[11px] font-mono text-slate-500">BN · safe words + fade-up</div>
              <h2 ref={bnWordRef} className="text-xl font-semibold text-slate-100 leading-[1.6]">
                নির্ভুল অপটিক্যাল নেটওয়ার্ক
              </h2>
              <p ref={scrambleBnRef} className="text-sm text-[#34D399] leading-[1.7]">
                অপটিক্যাল লিঙ্ক সক্রিয় — যুক্তাক্ষর অক্ষত থাকে
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div>
              <span className="text-xs text-slate-400 mr-2">Counter:</span>
              <span ref={counterRef} className="font-mono text-lg font-semibold text-[#22D3EE] tabular-nums">
                1024 Gbps
              </span>
            </div>
            <MagneticButton onClick={() => setReplayTick((k) => k + 1)} variant="primary">
              Magnetic Spring Button
            </MagneticButton>
          </div>
        </Card>

        {/* 4. SVG createDrawable + createMotionPath */}
        <Card className="p-6 space-y-4">
          <SectionHeader title="SVG Draw & Motion Path" description="createDrawable strokes + packet riding createMotionPath." />
          <svg ref={svgDrawRef} viewBox="0 0 280 80" className="w-full h-16" fill="none">
            <path className="draw-seg" d="M12 40 H90 L118 16 H170 L198 64 H268" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <circle className="draw-seg" cx="12" cy="40" r="5" stroke="#34D399" strokeWidth="2" />
            <circle className="draw-seg" cx="268" cy="64" r="5" stroke="#A78BFA" strokeWidth="2" />
          </svg>
          <svg ref={motionPathSvgRef} viewBox="0 0 280 70" className="w-full h-16 rounded-[10px] bg-[#0B0F17] border border-white/[0.06]" fill="none">
            <path id="lab-motion-path" d="M20 45 C 80 5, 200 65, 260 25" stroke="rgba(34,211,238,0.3)" strokeWidth="2" strokeDasharray="4 4" />
            <circle id="lab-packet" r="5" fill="#22D3EE" />
          </svg>
        </Card>

        {/* 5. SVG morphTo UPC <-> APC */}
        <Card className="p-6 space-y-4">
          <SectionHeader
            title="SVG morphTo (UPC 0° ↔ APC 8°)"
            description="Smooth ferrule profile morph between flat UPC and angled APC."
            action={
              <Button variant="ghost" size="sm" onClick={() => setIsApc((v) => !v)}>
                {isApc ? 'Switch to UPC' : 'Switch to APC'}
              </Button>
            }
          />
          <div className="flex items-center justify-center rounded-[12px] bg-[#0B0F17] border border-white/[0.06] py-4">
            <svg viewBox="0 0 150 110" className="h-24 w-40" fill="none">
              <path ref={morphTargetRef} d={UPC_PATH} className="hidden" />
              <path
                ref={morphPathRef}
                d={UPC_PATH}
                fill={isApc ? 'rgba(52,211,153,0.18)' : 'rgba(34,211,238,0.18)'}
                stroke={isApc ? '#34D399' : '#22D3EE'}
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="font-mono text-xs text-slate-400 text-center">
            Active polish: {isApc ? 'APC (8° green angle)' : 'UPC (0° flat blue)'}
          </p>
        </Card>

        {/* 6. createDraggable */}
        <Card className="p-6 space-y-4">
          <SectionHeader title="Bounded Draggable" description="createDraggable with spring snap release inside container bounds." />
          <div
            ref={dragBoxRef}
            className="relative flex h-32 items-center justify-center rounded-[12px] border border-dashed border-white/[0.14] bg-[#0B0F17]"
          >
            <div
              ref={dragHandleRef}
              className="flex h-12 w-28 items-center justify-center rounded-[10px] border border-[#22D3EE]/50 bg-[#22D3EE]/15 font-mono text-xs font-medium text-[#A5F3FC] cursor-grab active:cursor-grabbing select-none"
            >
              Drag me
            </div>
          </div>
        </Card>

        {/* 7. DotGridCanvas */}
        <Card className="relative overflow-hidden p-6 space-y-3 h-48">
          <DotGridCanvas cols={15} rows={7} className="opacity-75" />
          <div className="relative z-10 pointer-events-none">
            <h3 className="text-base font-semibold text-slate-100">Interactive DotGridCanvas</h3>
            <p className="text-xs text-slate-400">Move cursor or click inside to trigger damped repulsion and ping ripples.</p>
          </div>
        </Card>
      </div>
    </main>
  );
}

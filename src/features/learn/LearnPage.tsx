import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { animate, createDrawable, ANIME_DURATIONS, ANIME_EASES, stagger, useMotionReduced } from '../../anim';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
} from 'lucide-react';
import {
  getDeviceById,
  getFaultScenarios,
  getGlossaryEntries,
  getLessons,
} from '../../data/loader';
import {
  localizeFaultScenario,
  localizeGlossaryEntry,
  localizeLesson,
} from '../../data/i18n';
import type { LessonData } from '../../data/schemas';
import { useLocale } from '../../lib/i18nFormat';
import { useAppStore } from '../../store/useAppStore';
import { useLearnStore } from '../../store/useLearnStore';
import type { LabBuilderProps } from '../../three/builders/parts/types';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { Accordion, Badge, Button, Card } from '../../ui/primitives';
import { ISP_CHAIN_HOPS } from './IspChain3DScene';
import { LearnViewport3D } from './LearnViewport3D';
import { FaultLabView } from './FaultLabView';
import { GlossaryDirectory } from './GlossaryDirectory';

type LearnSectionTab = 'lessons' | 'faults' | 'glossary';
type LessonStage = 'learn' | 'try' | 'quiz';

const SPLITTER_LOSS_DB: Record<'1:2' | '1:4' | '1:8' | '1:16' | '1:32' | '1:64', number> = {
  '1:2': 3.5,
  '1:4': 7.2,
  '1:8': 10.5,
  '1:16': 13.7,
  '1:32': 17.1,
  '1:64': 20.5,
};

function buildDefaultPartProps(lesson: LessonData): LabBuilderProps {
  const raw = lesson.scene.defaultProps ?? {};
  return {
    variant: typeof raw.variant === 'string' ? raw.variant : undefined,
    color: typeof raw.color === 'string' ? raw.color : undefined,
    polish: raw.polish === 'APC' || raw.polish === 'UPC' ? raw.polish : undefined,
    explode: typeof raw.explode === 'number' ? raw.explode : 0.25,
    bendRadiusMm: typeof raw.bendRadiusMm === 'number' ? raw.bendRadiusMm : undefined,
    inserted: typeof raw.inserted === 'boolean' ? raw.inserted : undefined,
    dustCap: typeof raw.dustCap === 'boolean' ? raw.dustCap : undefined,
    duplex: typeof raw.duplex === 'boolean' ? raw.duplex : undefined,
    showAdapter: typeof raw.showAdapter === 'boolean' ? raw.showAdapter : undefined,
    splitRatio:
      raw.splitRatio === '1:2' ||
      raw.splitRatio === '1:4' ||
      raw.splitRatio === '1:8' ||
      raw.splitRatio === '1:16' ||
      raw.splitRatio === '1:32' ||
      raw.splitRatio === '1:64'
        ? raw.splitRatio
        : undefined,
  };
}

// Subtle one-time CSS/motion confetti burst (zero extra dependencies)
const CONFETTI_PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  const dist = 36 + (i % 3) * 18;
  const colors = ['#22D3EE', '#A78BFA', '#34D399', '#FBBF24'];
  return {
    id: i,
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist - 14,
    rot: (i * 47) % 360,
    color: colors[i % colors.length],
  };
});

function SubtleConfetti({ active }: { active: boolean }) {
  const wrapRef = useRef<HTMLSpanElement>(null);
  const reduced = useMotionReduced();

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!active || !wrap || reduced) return;
    const dots = wrap.querySelectorAll('.confetti-dot');
    const anims = Array.from(dots).map((dot, i) => {
      const p = CONFETTI_PARTICLES[i];
      return animate(dot, {
        opacity: [1, 0],
        translateX: [0, p.x],
        translateY: [0, p.y],
        scale: [0.95, 0.45],
        rotate: [0, p.rot],
        duration: 850,
        ease: ANIME_EASES.outExpo,
      });
    });
    return () => {
      anims.forEach((a) => a.revert());
    };
  }, [active, reduced]);

  if (!active || reduced) return null;
  return (
    <span ref={wrapRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
      {CONFETTI_PARTICLES.map((p) => (
        <span
          key={p.id}
          style={{ backgroundColor: p.color }}
          className="confetti-dot absolute top-1/2 left-1/2 h-1.5 w-1.5 rounded-[2px]"
        />
      ))}
    </span>
  );
}

function DrawnCheckmark() {
  const svgRef = useRef<SVGSVGElement>(null);
  const reduced = useMotionReduced();
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || reduced) return;
    const path = svg.querySelector('path');
    if (!path) return;
    const anim = animate(createDrawable(path), {
      draw: ['0 0', '0 1'],
      duration: 380,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [reduced]);
  return (
    <svg ref={svgRef} viewBox="0 0 16 16" className="inline-block h-4 w-4 text-[#34D399] mr-1.5 align-middle" fill="none" aria-hidden="true">
      <path d="M3 8.5L6.5 12L13 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Keep chunked paragraph body tight (first 2 sentences visible, remainder in "Read more")
function splitIntoChunk(text: string): { short: string; extra: string | null } {
  const sentences = text.match(/[^.!?।]+[.!?।]+(?:\s|$)/g);
  if (!sentences || sentences.length <= 2) {
    return { short: text, extra: null };
  }
  const short = sentences.slice(0, 2).join('').trim();
  const extra = sentences.slice(2).join('').trim();
  return { short, extra: extra.length > 0 ? extra : null };
}

export function LearnPage() {
  const { t, language, n } = useLocale('learn');
  const [searchParams, setSearchParams] = useSearchParams();
  const rawLessons = useMemo(() => getLessons(), []);
  const rawFaults = useMemo(() => getFaultScenarios(), []);
  const rawGlossaryEntries = useMemo(() => getGlossaryEntries(), []);
  const lessons = useMemo(
    () => rawLessons.map((l) => localizeLesson(l, language)),
    [rawLessons, language],
  );
  const faults = useMemo(
    () => rawFaults.map((f) => localizeFaultScenario(f, language)),
    [rawFaults, language],
  );
  const glossaryEntries = useMemo(
    () => rawGlossaryEntries.map((g) => localizeGlossaryEntry(g, language)),
    [rawGlossaryEntries, language],
  );

  const initialTabParam = searchParams.get('tab');
  const [sectionTab, setSectionTab] = useState<LearnSectionTab>(
    initialTabParam === 'faults' || initialTabParam === 'glossary' ? initialTabParam : 'lessons',
  );

  const initialLessonId = searchParams.get('lesson');
  const [activeLessonId, setActiveLessonId] = useState<string>(
    lessons.find((l) => l.id === initialLessonId)?.id ?? lessons[0].id,
  );

  const activeLesson = useMemo(
    () => lessons.find((l) => l.id === activeLessonId) ?? lessons[0],
    [activeLessonId, lessons],
  );
  const activeLessonIdx = lessons.findIndex((l) => l.id === activeLesson.id);
  const nextLesson = activeLessonIdx >= 0 ? lessons[activeLessonIdx + 1] ?? null : null;

  // Guided flow inside lesson: Learn -> Try it -> Quiz (one question per screen)
  const [stage, setStage] = useState<LessonStage>('learn');
  const [quizIndex, setQuizIndex] = useState(0);
  const [progressOpen, setProgressOpen] = useState(false);
  const [confettiBurst, setConfettiBurst] = useState(false);
  const celebratedRef = useRef<Set<string>>(new Set());
  const progressRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const progressPopoverRef = useRef<HTMLDivElement>(null);
  const secTabsRef = useRef<HTMLDivElement>(null);
  const secPillRef = useRef<HTMLSpanElement>(null);
  const stagePanelRef = useRef<HTMLDivElement>(null);
  const quizCardRef = useRef<HTMLDivElement>(null);
  const quizFeedbackRef = useRef<HTMLParagraphElement>(null);
  const reducedMotion = useMotionReduced();

  const [partProps, setPartProps] = useState<LabBuilderProps>(() =>
    buildDefaultPartProps(activeLesson),
  );
  const [ispFaultMode, setIspFaultMode] = useState<'none' | 'nttn-cut' | 'odn-fault'>('none');
  const [selectedHopId, setSelectedHopId] = useState<string | null>('olt');
  const [mcPairedValid, setMcPairedValid] = useState<boolean>(false);

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const setExplodeAmount = useAppStore((s) => s.setExplodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const setXrayMode = useAppStore((s) => s.setXrayMode);
  const setLedScenario = useAppStore((s) => s.setLedScenario);
  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);

  const lessonQuizAnswers = useLearnStore((s) => s.lessonQuizAnswers);
  const completedLessons = useLearnStore((s) => s.completedLessons);
  const tryItCompleted = useLearnStore((s) => s.tryItCompleted);
  const solvedFaults = useLearnStore((s) => s.solvedFaults);
  const earnedBadges = useLearnStore((s) => s.earnedBadges);
  const answerLessonQuestion = useLearnStore((s) => s.answerLessonQuestion);
  const markTryItDone = useLearnStore((s) => s.markTryItDone);
  const resetProgress = useLearnStore((s) => s.resetProgress);

  useEffect(() => {
    setPartProps(buildDefaultPartProps(activeLesson));
    setSelectedHotspotId(null);
    setIspFaultMode('none');
    setSelectedHopId('olt');
    setExplodeAmount(0);
    setXrayMode(false);
    setStage('learn');
    setQuizIndex(0);
    if (activeLesson.tryIt.controlType === 'mc-pair') {
      setMcPairedValid(false);
      setLedScenario('los');
    } else {
      setLedScenario('normal');
    }
  }, [activeLesson, setExplodeAmount, setLedScenario, setSelectedHotspotId, setXrayMode]);

  // Close Progress popover on outside click / Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (progressRef.current && !progressRef.current.contains(e.target as Node)) {
        setProgressOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProgressOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const activeAnswers = lessonQuizAnswers[activeLesson.id] ?? {};
  const isLessonComplete = completedLessons.includes(activeLesson.id);
  const isTryItDone = tryItCompleted.includes(activeLesson.id);
  const activeHop = ISP_CHAIN_HOPS.find((h) => h.id === selectedHopId) ?? ISP_CHAIN_HOPS[3];

  // One-time subtle confetti burst when a lesson becomes completed
  useEffect(() => {
    if (isLessonComplete && !celebratedRef.current.has(activeLesson.id)) {
      celebratedRef.current.add(activeLesson.id);
      setConfettiBurst(true);
      const timer = window.setTimeout(() => setConfettiBurst(false), 950);
      return () => window.clearTimeout(timer);
    }
  }, [activeLesson.id, isLessonComplete]);

  const selectLesson = (lessonId: string) => {
    setActiveLessonId(lessonId);
    setSearchParams({ tab: 'lessons', lesson: lessonId }, { replace: true });
  };

  const switchSectionTab = (tab: LearnSectionTab) => {
    setSectionTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const activeDevice = useMemo(() => {
    if (activeLesson.scene.mode === 'device' && activeLesson.scene.deviceId) {
      return getDeviceById(activeLesson.scene.deviceId);
    }
    return undefined;
  }, [activeLesson]);

  const allBadges = useMemo(
    () => [
      ...lessons.map((l) => ({ id: l.badgeId, title: l.badgeTitle, group: t('progressExtra.groupLesson') })),
      ...faults.map((f) => ({ id: f.badgeId, title: f.badgeTitle, group: t('progressExtra.groupFault') })),
    ],
    [faults, lessons, t],
  );

  const activeSplitRatio = (partProps.splitRatio ?? '1:16') as keyof typeof SPLITTER_LOSS_DB;
  const splitLoss = SPLITTER_LOSS_DB[activeSplitRatio];
  const simRxDbm = Number((3.0 - splitLoss - 1.2 - 1.05).toFixed(1));

  const progressPct = Math.round((completedLessons.length / Math.max(1, lessons.length)) * 100);
  const currentQuestion =
    activeLesson.quiz[Math.min(quizIndex, activeLesson.quiz.length - 1)] ?? activeLesson.quiz[0];
  const chosenForCurrent = currentQuestion ? activeAnswers[currentQuestion.id] : undefined;

  const sectionItems: Array<{ id: LearnSectionTab; label: string }> = [
    { id: 'lessons', label: t('tabsShort.lessons') },
    { id: 'faults', label: t('tabsShort.faults') },
    { id: 'glossary', label: t('tabsShort.glossary') },
  ];

  // Progress bar fill animation (GPU scaleX, zero layout reflow)
  useEffect(() => {
    const fill = progressFillRef.current;
    if (!fill) return;
    const ratio = Math.max(0, Math.min(1, progressPct / 100));
    fill.style.transformOrigin = 'left center';
    if (reducedMotion) {
      fill.style.transform = `scaleX(${ratio})`;
      return;
    }
    const anim = animate(fill, {
      scaleX: ratio,
      duration: 460,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [progressPct, reducedMotion]);

  // Progress popover reveal
  useEffect(() => {
    if (progressOpen && progressPopoverRef.current && !reducedMotion) {
      animate(progressPopoverRef.current, {
        opacity: [0, 1],
        translateY: [6, 0],
        scale: [0.98, 1],
        duration: 220,
        ease: ANIME_EASES.outExpo,
      });
    }
  }, [progressOpen, reducedMotion]);

  // Section segmented pill slide
  useEffect(() => {
    const list = secTabsRef.current;
    const pill = secPillRef.current;
    if (!list || !pill) return;
    const activeBtn = list.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!activeBtn) return;
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    const scaleX = Math.max(0.01, w / 100);
    pill.style.width = '100px';
    pill.style.transformOrigin = 'left center';
    if (reducedMotion) {
      pill.style.transform = `translateX(${x}px) scaleX(${scaleX})`;
      return;
    }
    const anim = animate(pill, {
      translateX: x,
      scaleX,
      duration: 280,
      ease: ANIME_EASES.springSnap,
    });
    return () => {
      anim.pause();
    };
  }, [sectionTab, reducedMotion]);

  // Stage switch fade + slight slide
  useEffect(() => {
    if (stagePanelRef.current && !reducedMotion) {
      animate(stagePanelRef.current, {
        opacity: [0, 1],
        translateY: [10, 0],
        duration: ANIME_DURATIONS.fast + 40,
        ease: ANIME_EASES.outExpo,
      });
    }
  }, [activeLesson.id, stage, reducedMotion]);

  // Quiz question enter
  useEffect(() => {
    if (stage === 'quiz' && quizCardRef.current && !reducedMotion) {
      animate(quizCardRef.current, {
        opacity: [0, 1],
        translateX: [12, 0],
        duration: 240,
        ease: ANIME_EASES.outExpo,
      });
      const opts = quizCardRef.current.querySelectorAll('.quiz-opt-btn');
      if (opts.length > 0) {
        animate(opts, {
          opacity: [0, 1],
          translateY: [6, 0],
          delay: stagger(35, { start: 40 }),
          duration: 240,
          ease: ANIME_EASES.outExpo,
        });
      }
    }
  }, [stage, currentQuestion?.id, reducedMotion]);

  // Quiz feedback reveal / soft shake on wrong answer
  useEffect(() => {
    if (chosenForCurrent === undefined || !currentQuestion || reducedMotion) return;
    const isRight = chosenForCurrent === currentQuestion.correctIndex;
    if (quizFeedbackRef.current) {
      animate(quizFeedbackRef.current, {
        opacity: [0, 1],
        translateY: [6, 0],
        duration: 220,
        ease: ANIME_EASES.outExpo,
      });
    }
    if (!isRight && quizCardRef.current) {
      animate(quizCardRef.current, {
        translateX: [-6, 6, -4, 4, 0],
        duration: 340,
        ease: ANIME_EASES.outQuad,
      });
    }
  }, [chosenForCurrent, currentQuestion, reducedMotion]);

  return (
    <main className="relative z-10 mx-auto max-w-[1440px] px-5 py-10 md:py-12 space-y-8 sm:px-6">
      {/* Calm Course Header: Title + single progress bar + Progress popover */}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.06] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-[30px] sm:text-[36px] leading-[1.12] font-bold tracking-tight text-slate-100">
            {t('title')}
          </h1>
          <p className="max-w-[60ch] text-sm sm:text-base leading-[1.6] text-slate-400">
            {t('subtitleShort')}
          </p>
        </div>

        {/* Single Progress Bar + "Progress" Popover (replaces 3 stat boxes) */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="w-44 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
              <span>{t('progressExtra.lessonsProgress', { done: n(completedLessons.length), total: n(lessons.length) })}</span>
              <span className="font-mono text-[#22D3EE]">{n(progressPct)}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <div
                ref={progressFillRef}
                style={{ width: '100%', transform: `scaleX(${Math.max(0, Math.min(1, progressPct / 100))})`, transformOrigin: 'left center' }}
                className="h-full rounded-full bg-[#22D3EE] will-change-transform"
              />
            </div>
          </div>

          <div ref={progressRef} className="relative">
            <button
              type="button"
              aria-expanded={progressOpen}
              data-testid="learn-progress-btn"
              onClick={() => setProgressOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#172033] cursor-pointer whitespace-nowrap"
            >
              <Award className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
              <span>{t('progressExtra.buttonLabel')}</span>
            </button>

            {progressOpen && (
              <div
                ref={progressPopoverRef}
                role="dialog"
                aria-label={t('progressExtra.ariaLabel')}
                className="absolute right-0 top-full z-40 mt-2 w-80 rounded-[16px] border border-white/[0.1] bg-[#111827] p-4 shadow-[var(--shadow-calm)] space-y-4"
              >
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-[10px] bg-[#0B0F17] px-3 py-2">
                    <div className="text-slate-400">{t('progressExtra.faultsSolved')}</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                      {n(solvedFaults.length)} / {n(faults.length)}
                    </div>
                  </div>
                  <div className="rounded-[10px] bg-[#0B0F17] px-3 py-2">
                    <div className="text-slate-400">{t('progressExtra.badges')}</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-[#22D3EE] tabular-nums">
                      {n(earnedBadges.length)} / {n(allBadges.length)}
                    </div>
                  </div>
                </div>

                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {allBadges.map((b) => {
                    const unlocked = earnedBadges.includes(b.id);
                    return (
                      <div
                        key={b.id}
                        className={`flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs ${
                          unlocked
                            ? 'bg-[#34D399]/10 text-slate-100'
                            : 'bg-[#0B0F17]/60 text-[var(--text-muted)]'
                        }`}
                      >
                        <Award
                          className={`h-3.5 w-3.5 shrink-0 ${
                            unlocked ? 'text-[#34D399]' : 'text-[var(--text-muted)]'
                          }`}
                        />
                        <span className="truncate font-medium">{b.title}</span>
                        <span className="ml-auto font-mono text-[13px] opacity-75">
                          {unlocked ? '✓' : b.group}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {(earnedBadges.length > 0 ||
                  Object.keys(lessonQuizAnswers).length > 0 ||
                  solvedFaults.length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      resetProgress();
                      setProgressOpen(false);
                    }}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-white/[0.06] bg-[#0B0F17] py-1.5 text-xs text-slate-400 hover:text-[#F87171] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    {t('progressExtra.resetSaved')}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ONE Animated Segmented Control: Path / Faults / Glossary */}
      <div className="flex items-center justify-between gap-4">
        <div
          ref={secTabsRef}
          role="tablist"
          aria-label={t('title')}
          className="relative inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-[#111827]/85 p-1"
        >
          <span
            ref={secPillRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-[#22D3EE]"
          />
          {sectionItems.map((item) => {
            const active = sectionTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchSectionTab(item.id)}
                className={`relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-[#0B0F17]' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: GUIDED COURSE PATH */}
      {sectionTab === 'lessons' && (
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* Vertical Timeline / Stepper on the Left */}
          <nav
            aria-label="Course lessons"
            className="lg:col-span-3 lg:sticky lg:top-20"
          >
            <ol className="relative space-y-1 before:pointer-events-none before:absolute before:top-5 before:bottom-5 before:left-[18px] before:w-px before:bg-white/[0.08]">
              {lessons.map((lesson, idx) => {
                const active = lesson.id === activeLesson.id;
                const done = completedLessons.includes(lesson.id);
                return (
                  <li key={lesson.id} className="relative">
                    <button
                      type="button"
                      onClick={() => selectLesson(lesson.id)}
                      aria-current={active ? 'step' : undefined}
                      className={`group flex w-full items-start gap-3 rounded-[14px] px-2 py-2.5 text-left transition-colors cursor-pointer ${
                        active ? 'bg-[#172033]' : 'hover:bg-[#111827]/70'
                      }`}
                    >
                      <span
                        className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[13px] font-semibold transition-colors ${
                          done
                            ? 'bg-[#34D399] text-[#0B0F17]'
                            : active
                              ? 'bg-[#22D3EE] text-[#0B0F17]'
                              : 'bg-[#111827] text-slate-400 ring-1 ring-white/15'
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" aria-hidden="true" /> : n(idx + 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium leading-snug ${
                            active ? 'text-white' : 'text-slate-300 group-hover:text-white'
                          }`}
                        >
                          {lesson.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[13px] text-[var(--text-muted)] tabular-nums">
                          {t('lesson.duration', { min: n(lesson.durationMin) })}
                          {done ? t('lesson.doneSuffix') : ''}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>

          {/* Split Lesson View: Left = Sticky 3D Scene | Right = Learn / Try it / Quiz Flow */}
          <div className="lg:col-span-9 grid gap-6 xl:grid-cols-12 items-start">
            {/* Sticky 3D Scene */}
            <div className="xl:col-span-6 xl:sticky xl:top-20 space-y-3">
              <div className="h-[360px] sm:h-[420px] xl:h-[470px]">
                <LearnViewport3D
                  mode={{
                    kind: 'lesson',
                    lesson: activeLesson,
                    partProps,
                    ispFaultMode,
                    selectedHopId,
                    onSelectHop: (hopId) => {
                      setSelectedHopId(hopId);
                      markTryItDone(activeLesson.id);
                    },
                  }}
                  hintBanner={activeLesson.scene.cameraHint}
                />
              </div>

              {/* Compact Interactive Step Switcher under scene */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('lesson.stepLearn')}>
                  {(
                    [
                      { id: 'learn', label: t('lesson.stepLearn') },
                      { id: 'try', label: t('lesson.stepTry') },
                      { id: 'quiz', label: t('lesson.stepQuiz') },
                    ] as const
                  ).map((step) => {
                    const active = stage === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStage(step.id)}
                        className={`rounded-full px-3 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#22D3EE]/16 text-[#67E8F9] ring-1 ring-[#22D3EE]/40'
                            : 'bg-[#111827] text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {step.label}
                      </button>
                    );
                  })}
                </div>
                {isLessonComplete && (
                  <span className="inline-flex items-center gap-1 font-medium text-[#34D399]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('lesson.completed')}
                  </span>
                )}
              </div>
            </div>

            {/* Right Reading / Activity Column */}
            <div ref={stagePanelRef} className="xl:col-span-6">
              {stage === 'learn' && (
                <div
                  key={`${activeLesson.id}-learn`}
                  className="space-y-6"
                >
                    <div className="space-y-2 border-b border-white/[0.06] pb-4">
                      <div className="font-mono text-xs text-[#22D3EE] tabular-nums">
                        {t('lesson.lessonOf', { num: n(activeLessonIdx + 1), min: n(activeLesson.durationMin) })}
                      </div>
                      <h2 className="text-2xl font-semibold tracking-tight text-slate-100">
                        {activeLesson.title}
                      </h2>
                      <p className="text-sm leading-[1.65] text-slate-400">
                        <GlossaryText text={activeLesson.summary} expandFirstUse />
                      </p>
                    </div>

                    {/* Short Chunks + Calm "Field rule" Callout + "Read more" Accordions */}
                    <div className="space-y-6">
                      {activeLesson.sections.map((sec, idx) => {
                        const { short, extra } = splitIntoChunk(sec.body);
                        return (
                          <section key={idx} className="space-y-2.5">
                            <h3 className="text-base font-semibold text-slate-100">
                              {sec.heading}
                            </h3>
                            <p className="text-[15px] leading-[1.65] text-slate-300">
                              <GlossaryText text={short} />
                            </p>
                            {extra && (
                              <Accordion title={t('lesson.readMore')} defaultOpen={false}>
                                <p className="text-sm leading-[1.65] text-slate-300">
                                  <GlossaryText text={extra} />
                                </p>
                              </Accordion>
                            )}
                            <div className="rounded-[12px] border-l-2 border-[#22D3EE] bg-[#111827]/85 px-4 py-3 text-xs leading-[1.6] text-[#CFFAFE]">
                              <span className="font-semibold text-[#67E8F9]">{t('lesson.fieldRule')}: </span>
                              <GlossaryText text={sec.keyRule} />
                            </div>
                          </section>
                        );
                      })}
                    </div>

                    <div className="flex justify-end pt-2">
                      <Button variant="primary" size="sm" onClick={() => setStage('try')}>
                        {t('lesson.continueToTry')}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                </div>
              )}

              {stage === 'try' && (
                <div
                  key={`${activeLesson.id}-try`}
                  className="space-y-5"
                >
                    <Card className="p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-semibold text-slate-100">{t('lesson.tryIt')}</h2>
                        <Badge tone={isTryItDone ? 'green' : 'neutral'}>
                          {isTryItDone ? t('lesson.done') : t('lesson.interactive')}
                        </Badge>
                      </div>
                      <p className="text-sm leading-[1.6] text-slate-300">
                        <GlossaryText text={activeLesson.tryIt.prompt} />
                      </p>

                      {activeLesson.tryIt.controlType === 'part-polish' && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {(['SC', 'LC'] as const).map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => {
                                setPartProps((p) => ({ ...p, variant: v }));
                                markTryItDone(activeLesson.id);
                              }}
                              className={`rounded-full border px-3.5 py-1.5 font-mono font-medium cursor-pointer ${
                                partProps.variant === v
                                  ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                              }`}
                            >
                              {v} ({n(v === 'SC' ? '2.5' : '1.25')} mm)
                            </button>
                          ))}
                          {(['APC', 'UPC'] as const).map((pol) => (
                            <button
                              key={pol}
                              type="button"
                              onClick={() => {
                                setPartProps((p) => ({ ...p, polish: pol }));
                                markTryItDone(activeLesson.id);
                              }}
                              className={`rounded-full border px-3.5 py-1.5 font-medium cursor-pointer ${
                                partProps.polish === pol
                                  ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                              }`}
                            >
                              {pol === 'APC' ? t('lesson.apcLabel') : t('lesson.upcLabel')}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setPartProps((p) => ({ ...p, duplex: !p.duplex }));
                              markTryItDone(activeLesson.id);
                            }}
                            className={`rounded-full border px-3.5 py-1.5 font-medium cursor-pointer ${
                              partProps.duplex
                                ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                            }`}
                          >
                            {t('lesson.duplex')}: {partProps.duplex ? t('lesson.on') : t('lesson.off')}
                          </button>
                        </div>
                      )}

                      {activeLesson.tryIt.controlType === 'sfp-state' && (
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setPartProps((p) => ({ ...p, inserted: !p.inserted }));
                              markTryItDone(activeLesson.id);
                            }}
                            className={`rounded-full border px-3.5 py-1.5 font-medium cursor-pointer ${
                              partProps.inserted
                                ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#A7F3D0]'
                                : 'border-[#FBBF24]/50 bg-[#FBBF24]/15 text-[#FDE68A]'
                            }`}
                          >
                            {partProps.inserted ? t('lesson.seatedEject') : t('lesson.ejectedInsert')}
                          </button>
                          {(
                            [
                              { id: 'blue', label: '1310nm SMF' },
                              { id: 'black', label: '850nm MMF' },
                              { id: 'yellow', label: '1550nm BiDi' },
                              { id: 'green', label: 'PON OLT' },
                            ] as const
                          ).map((bail) => (
                            <button
                              key={bail.id}
                              type="button"
                              onClick={() => {
                                setPartProps((p) => ({ ...p, color: bail.id }));
                                markTryItDone(activeLesson.id);
                              }}
                              className={`rounded-full border px-3 py-1.5 cursor-pointer ${
                                partProps.color === bail.id
                                  ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                              }`}
                            >
                              {bail.label}
                            </button>
                          ))}
                        </div>
                      )}

                      {activeLesson.tryIt.controlType === 'device-explode' && (
                        <div className="space-y-3 text-xs">
                          <div className="flex items-center gap-3">
                            <label htmlFor="learn-explode" className="text-slate-300 whitespace-nowrap">
                              {t('lesson.explodePct', { pct: n(Math.round(explodeAmount * 100)) })}
                            </label>
                            <input
                              id="learn-explode"
                              type="range"
                              min={0}
                              max={1}
                              step={0.05}
                              value={explodeAmount}
                              onChange={(e) => {
                                setExplodeAmount(Number(e.target.value));
                                markTryItDone(activeLesson.id);
                              }}
                              className="flex-1 accent-[#22D3EE]"
                            />
                          </div>
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setXrayMode(!xrayMode);
                                markTryItDone(activeLesson.id);
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-medium cursor-pointer ${
                                xrayMode
                                  ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                              }`}
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              {xrayMode ? t('lesson.xrayOn') : t('lesson.xray')}
                            </button>
                            {activeDevice && (
                              <Link
                                to={`/device/${activeDevice.id}`}
                                className="text-[#22D3EE] hover:underline"
                              >
                                {t('lesson.openDevice', { model: activeDevice.model })}
                              </Link>
                            )}
                            {selectedHotspotId && (
                              <span className="font-mono text-[#34D399]">
                                {t('lesson.selected')}: {selectedHotspotId}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {activeLesson.tryIt.controlType === 'split-ratio' && (
                        <div className="space-y-3 text-xs">
                          <div className="flex flex-wrap gap-1.5">
                            {(['1:2', '1:4', '1:8', '1:16', '1:32', '1:64'] as const).map((ratio) => (
                              <button
                                key={ratio}
                                type="button"
                                onClick={() => {
                                  setPartProps((p) => ({ ...p, splitRatio: ratio }));
                                  markTryItDone(activeLesson.id);
                                }}
                                className={`rounded-full border px-3 py-1 font-mono tabular-nums cursor-pointer ${
                                  activeSplitRatio === ratio
                                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                    : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                                }`}
                              >
                                {n(ratio)}
                              </button>
                            ))}
                          </div>
                          <div className="rounded-[12px] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-xs tabular-nums flex flex-wrap justify-between gap-2">
                            <span className="text-slate-300">{t('lesson.lossLabel')}: {n(splitLoss)} dB</span>
                            <span
                              className={
                                simRxDbm >= -26.5 ? 'text-[#34D399]' : 'text-[#FBBF24]'
                              }
                            >
                              {t('lesson.onuRxLabel')}: {n(simRxDbm)} dBm
                            </span>
                          </div>
                        </div>
                      )}

                      {activeLesson.tryIt.controlType === 'mc-pair' && (
                        <div className="space-y-2 text-xs">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setMcPairedValid(false);
                                setLedScenario('los');
                                markTryItDone(activeLesson.id);
                              }}
                              className={`rounded-full border px-3 py-1.5 font-medium cursor-pointer ${
                                !mcPairedValid
                                  ? 'border-[#F87171]/60 bg-[#F87171]/15 text-[#FECACA]'
                                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                              }`}
                            >
                              {t('lesson.mcMismatch')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMcPairedValid(true);
                                setLedScenario('normal');
                                markTryItDone(activeLesson.id);
                              }}
                              className={`rounded-full border px-3 py-1.5 font-medium cursor-pointer ${
                                mcPairedValid
                                  ? 'border-[#34D399]/60 bg-[#34D399]/15 text-[#A7F3D0]'
                                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                              }`}
                            >
                              {t('lesson.mcLinked')}
                            </button>
                          </div>
                          <p className="font-mono text-slate-400">
                            {mcPairedValid ? t('lesson.mcUpMsg') : t('lesson.mcLosMsg')}
                          </p>
                        </div>
                      )}

                      {activeLesson.tryIt.controlType === 'isp-hop-trace' && (
                        <div className="space-y-3 text-xs">
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { id: 'none', label: t('lesson.ispHealthy') },
                                { id: 'nttn-cut', label: t('lesson.ispNttnCut') },
                                { id: 'odn-fault', label: t('lesson.ispOdnCut') },
                              ] as const
                            ).map((sim) => (
                              <button
                                key={sim.id}
                                type="button"
                                onClick={() => {
                                  setIspFaultMode(sim.id);
                                  markTryItDone(activeLesson.id);
                                }}
                                className={`rounded-full border px-3 py-1.5 font-medium cursor-pointer ${
                                  ispFaultMode === sim.id
                                    ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                                    : 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                                }`}
                              >
                                {sim.label}
                              </button>
                            ))}
                          </div>
                          <div className="rounded-[12px] bg-[#0B0F17] p-3 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-100">
                                {t('lesson.hopLabel', { num: n(`0${activeHop.order}`) })}: {activeHop.title}
                              </span>
                              <span className="font-mono text-[#22D3EE]">{activeHop.code}</span>
                            </div>
                            <div className="text-slate-400">{activeHop.deviceExample}</div>
                          </div>
                        </div>
                      )}

                      <p className="text-xs text-[var(--text-muted)]">{t('lesson.tipLabel')}: {activeLesson.tryIt.hint}</p>
                    </Card>

                    <div className="flex items-center justify-between">
                      <Button variant="quiet" size="sm" onClick={() => setStage('learn')}>
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('lesson.stepLearn')}
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => setStage('quiz')}>
                        {t('lesson.startQuiz')}
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                </div>
              )}

              {stage === 'quiz' && currentQuestion && (
                <div
                  key={`${activeLesson.id}-quiz`}
                  className="space-y-4"
                >
                    <Card className="p-6 space-y-5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-slate-400 tabular-nums">
                          {t('lesson.questionOf', { num: n(quizIndex + 1), total: n(activeLesson.quiz.length) })}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {activeLesson.quiz.map((q, idx) => {
                            const ans = activeAnswers[q.id];
                            const right = ans === q.correctIndex;
                            return (
                              <button
                                key={q.id}
                                type="button"
                                aria-label={t('lesson.goToQuestion', { num: n(idx + 1) })}
                                onClick={() => setQuizIndex(idx)}
                                className={`h-2 rounded-full transition-all cursor-pointer ${
                                  idx === quizIndex
                                    ? 'w-6 bg-[#22D3EE]'
                                    : ans !== undefined
                                      ? right
                                        ? 'w-2 bg-[#34D399]'
                                        : 'w-2 bg-[#F87171]'
                                      : 'w-2 bg-white/20'
                                }`}
                              />
                            );
                          })}
                        </div>
                      </div>

                      <div
                        ref={quizCardRef}
                        key={currentQuestion.id}
                        className="space-y-4"
                      >
                        <h2 className="text-base font-medium leading-relaxed text-slate-100">
                          <GlossaryText text={currentQuestion.question} maxHighlights={3} />
                        </h2>

                        <div className="space-y-2">
                          {currentQuestion.options.map((opt, optIdx) => {
                            const answered = chosenForCurrent !== undefined;
                            const isSelected = chosenForCurrent === optIdx;
                            const isRight = optIdx === currentQuestion.correctIndex;
                            let style =
                              'border-white/[0.08] bg-[#0B0F17]/75 text-slate-200 hover:bg-[#172033]';
                            if (answered && isSelected && isRight) {
                              style = 'border-[#34D399]/60 bg-[#34D399]/15 text-[#A7F3D0]';
                            } else if (answered && isSelected && !isRight) {
                              style = 'border-[#F87171]/60 bg-[#F87171]/15 text-[#FECACA]';
                            } else if (answered && isRight) {
                              style = 'border-[#34D399]/40 bg-[#34D399]/10 text-[#A7F3D0]';
                            }
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() =>
                                  answerLessonQuestion(activeLesson, currentQuestion.id, optIdx)
                                }
                                className={`quiz-opt-btn block w-full rounded-[12px] border px-4 py-3 text-left text-sm leading-relaxed transition-colors cursor-pointer ${style}`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>

                        {chosenForCurrent !== undefined && (
                          <p
                            ref={quizFeedbackRef}
                            className={`rounded-[12px] border px-4 py-3 text-xs leading-relaxed ${
                              chosenForCurrent === currentQuestion.correctIndex
                                ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#A7F3D0]'
                                : 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]'
                            }`}
                          >
                            {chosenForCurrent === currentQuestion.correctIndex && <DrawnCheckmark />}
                            <GlossaryText text={currentQuestion.explanation} maxHighlights={3} />
                          </p>
                        )}
                      </div>

                      {/* Quiz navigation */}
                      <div className="flex items-center justify-between border-t border-white/[0.06] pt-4">
                        <Button
                          variant="quiet"
                          size="sm"
                          onClick={() => {
                            if (quizIndex > 0) setQuizIndex((i) => i - 1);
                            else setStage('try');
                          }}
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          {quizIndex > 0 ? t('lesson.prevQuestion') : t('lesson.stepTry')}
                        </Button>

                        {quizIndex < activeLesson.quiz.length - 1 ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setQuizIndex((i) => i + 1)}
                          >
                            {t('lesson.nextQuestion')}
                            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ) : (
                          <div className="relative">
                            <SubtleConfetti active={confettiBurst} />
                            {nextLesson ? (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => selectLesson(nextLesson.id)}
                              >
                                {t('lesson.nextLesson')}
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => switchSectionTab('faults')}
                              >
                                {t('lesson.tryFaultScenarios')}
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </Card>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: ONE-AT-A-TIME FAULT SCENARIOS */}
      {sectionTab === 'faults' && <FaultLabView faults={faults} />}

      {/* SECTION 3: SEARCHABLE A-Z GLOSSARY */}
      {sectionTab === 'glossary' && <GlossaryDirectory entries={glossaryEntries} />}
    </main>
  );
}

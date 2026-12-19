import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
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
import type { LessonData } from '../../data/schemas';
import { useAppStore } from '../../store/useAppStore';
import { useLearnStore } from '../../store/useLearnStore';
import type { LabBuilderProps } from '../../three/builders/parts/types';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { Accordion, Badge, Button, Card, calmTransition } from '../../ui/primitives';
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
  if (!active) return null;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-visible">
      {CONFETTI_PARTICLES.map((p) => (
        <motion.span
          key={p.id}
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.9, rotate: 0 }}
          animate={{ opacity: 0, x: p.x, y: p.y, scale: 0.5, rotate: p.rot }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          style={{ backgroundColor: p.color }}
          className="absolute top-1/2 left-1/2 h-1.5 w-1.5 rounded-[2px]"
        />
      ))}
    </span>
  );
}

// Keep chunked paragraph body tight (first 2 sentences visible, remainder in "Read more")
function splitIntoChunk(text: string): { short: string; extra: string | null } {
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)/g);
  if (!sentences || sentences.length <= 2) {
    return { short: text, extra: null };
  }
  const short = sentences.slice(0, 2).join('').trim();
  const extra = sentences.slice(2).join('').trim();
  return { short, extra: extra.length > 0 ? extra : null };
}

export function LearnPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const lessons = useMemo(() => getLessons(), []);
  const faults = useMemo(() => getFaultScenarios(), []);
  const glossaryEntries = useMemo(() => getGlossaryEntries(), []);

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
      ...lessons.map((l) => ({ id: l.badgeId, title: l.badgeTitle, group: 'Lesson' })),
      ...faults.map((f) => ({ id: f.badgeId, title: f.badgeTitle, group: 'Fault' })),
    ],
    [faults, lessons],
  );

  const activeSplitRatio = (partProps.splitRatio ?? '1:16') as keyof typeof SPLITTER_LOSS_DB;
  const splitLoss = SPLITTER_LOSS_DB[activeSplitRatio];
  const simRxDbm = Number((3.0 - splitLoss - 1.2 - 1.05).toFixed(1));

  const progressPct = Math.round((completedLessons.length / Math.max(1, lessons.length)) * 100);
  const currentQuestion =
    activeLesson.quiz[Math.min(quizIndex, activeLesson.quiz.length - 1)] ?? activeLesson.quiz[0];
  const chosenForCurrent = currentQuestion ? activeAnswers[currentQuestion.id] : undefined;

  const sectionItems: Array<{ id: LearnSectionTab; label: string }> = [
    { id: 'lessons', label: 'Path' },
    { id: 'faults', label: 'Faults' },
    { id: 'glossary', label: 'Glossary' },
  ];

  return (
    <main className="relative z-10 mx-auto max-w-[1440px] px-5 py-10 md:py-12 space-y-8 sm:px-6">
      {/* Calm Course Header: Title + single progress bar + Progress popover */}
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.06] pb-6">
        <div className="space-y-1.5">
          <h1 className="text-[30px] sm:text-[36px] leading-[1.12] font-bold tracking-tight text-slate-100">
            Learn Academy
          </h1>
          <p className="max-w-[60ch] text-sm sm:text-base leading-[1.6] text-slate-400">
            Six guided 3D lessons from connectors to full FTTH links, plus live fault tickets.
          </p>
        </div>

        {/* Single Progress Bar + "Progress" Popover (replaces 3 stat boxes) */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="w-44 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
              <span>{completedLessons.length} of {lessons.length} lessons</span>
              <span className="font-mono text-[#22D3EE]">{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
              <motion.div
                className="h-full rounded-full bg-[#22D3EE]"
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={calmTransition}
              />
            </div>
          </div>

          <div ref={progressRef} className="relative">
            <button
              type="button"
              aria-expanded={progressOpen}
              data-testid="learn-progress-btn"
              onClick={() => setProgressOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#172033] cursor-pointer"
            >
              <Award className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
              <span>Progress</span>
            </button>

            <AnimatePresence>
              {progressOpen && (
                <motion.div
                  role="dialog"
                  aria-label="Academy progress and badges"
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="absolute right-0 top-full z-40 mt-2 w-80 rounded-[16px] border border-white/[0.1] bg-[#111827] p-4 shadow-[var(--shadow-calm)] space-y-4"
                >
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="rounded-[10px] bg-[#0B0F17] px-3 py-2">
                      <div className="text-slate-400">Faults solved</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
                        {solvedFaults.length} / {faults.length}
                      </div>
                    </div>
                    <div className="rounded-[10px] bg-[#0B0F17] px-3 py-2">
                      <div className="text-slate-400">Badges</div>
                      <div className="mt-0.5 font-mono text-sm font-semibold text-[#22D3EE] tabular-nums">
                        {earnedBadges.length} / {allBadges.length}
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
                              : 'bg-[#0B0F17]/60 text-slate-500'
                          }`}
                        >
                          <Award
                            className={`h-3.5 w-3.5 shrink-0 ${
                              unlocked ? 'text-[#34D399]' : 'text-slate-600'
                            }`}
                          />
                          <span className="truncate font-medium">{b.title}</span>
                          <span className="ml-auto font-mono text-[10px] opacity-75">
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
                      Reset saved progress
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {/* ONE Animated Segmented Control: Path / Faults / Glossary */}
      <div className="flex items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Learn sections"
          className="inline-flex items-center gap-1 rounded-full border border-white/[0.06] bg-[#111827]/85 p-1"
        >
          {sectionItems.map((item) => {
            const active = sectionTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchSectionTab(item.id)}
                className={`relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#0B0F17]' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="learn-section-pill"
                    transition={calmTransition}
                    className="absolute inset-0 rounded-full bg-[#22D3EE]"
                  />
                )}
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
                        className={`relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-semibold transition-colors ${
                          done
                            ? 'bg-[#34D399] text-[#0B0F17]'
                            : active
                              ? 'bg-[#22D3EE] text-[#0B0F17]'
                              : 'bg-[#111827] text-slate-400 ring-1 ring-white/15'
                        }`}
                      >
                        {done ? <Check className="h-3 w-3" aria-hidden="true" /> : idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium leading-snug ${
                            active ? 'text-white' : 'text-slate-300 group-hover:text-white'
                          }`}
                        >
                          {lesson.title}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {lesson.durationMin} min{done ? ' · Done' : ''}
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
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5" role="group" aria-label="Lesson step">
                  {(
                    [
                      { id: 'learn', label: '1. Learn' },
                      { id: 'try', label: '2. Try it' },
                      { id: 'quiz', label: '3. Quiz' },
                    ] as const
                  ).map((step) => {
                    const active = stage === step.id;
                    return (
                      <button
                        key={step.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStage(step.id)}
                        className={`rounded-full px-3 py-1 font-medium transition-colors cursor-pointer ${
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
                    Completed
                  </span>
                )}
              </div>
            </div>

            {/* Right Reading / Activity Column */}
            <div className="xl:col-span-6">
              <AnimatePresence mode="wait">
                {stage === 'learn' && (
                  <motion.div
                    key={`${activeLesson.id}-learn`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={calmTransition}
                    className="space-y-6"
                  >
                    <div className="space-y-2 border-b border-white/[0.06] pb-4">
                      <div className="font-mono text-xs text-[#22D3EE] tabular-nums">
                        Lesson {activeLessonIdx + 1} · {activeLesson.durationMin} min
                      </div>
                      <h2 className="text-2xl font-semibold tracking-tight text-slate-100">
                        {activeLesson.title}
                      </h2>
                      <p className="text-sm leading-[1.65] text-slate-400">
                        <GlossaryText text={activeLesson.summary} />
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
                              <Accordion title="Read more" defaultOpen={false}>
                                <p className="text-sm leading-[1.65] text-slate-300">
                                  <GlossaryText text={extra} />
                                </p>
                              </Accordion>
                            )}
                            <div className="rounded-[12px] border-l-2 border-[#22D3EE] bg-[#111827]/85 px-4 py-3 text-xs leading-[1.6] text-[#CFFAFE]">
                              <span className="font-semibold text-[#67E8F9]">Field rule: </span>
                              <GlossaryText text={sec.keyRule} />
                            </div>
                          </section>
                        );
                      })}
                    </div>

                    <div className="flex justify-end pt-2">
                      <Button variant="primary" size="sm" onClick={() => setStage('try')}>
                        Continue to Try it
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </motion.div>
                )}

                {stage === 'try' && (
                  <motion.div
                    key={`${activeLesson.id}-try`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={calmTransition}
                    className="space-y-5"
                  >
                    <Card className="p-6 space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-semibold text-slate-100">Try it in 3D</h2>
                        <Badge tone={isTryItDone ? 'green' : 'neutral'}>
                          {isTryItDone ? 'Done' : 'Interactive'}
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
                              {v} ({v === 'SC' ? '2.5 mm' : '1.25 mm'})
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
                              {pol === 'APC' ? 'APC 8° (Green)' : 'UPC 0° (Blue)'}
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
                            Duplex: {partProps.duplex ? 'On' : 'Off'}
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
                            {partProps.inserted ? 'Seated · Eject' : 'Ejected · Insert'}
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
                              Explode {Math.round(explodeAmount * 100)}%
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
                              {xrayMode ? 'X-Ray On' : 'X-Ray'}
                            </button>
                            {activeDevice && (
                              <Link
                                to={`/device/${activeDevice.id}`}
                                className="text-[#22D3EE] hover:underline"
                              >
                                Open {activeDevice.model} →
                              </Link>
                            )}
                            {selectedHotspotId && (
                              <span className="font-mono text-[#34D399]">
                                Selected: {selectedHotspotId}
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
                                {ratio}
                              </button>
                            ))}
                          </div>
                          <div className="rounded-[12px] bg-[#0B0F17] px-3.5 py-2.5 font-mono text-xs tabular-nums flex flex-wrap justify-between gap-2">
                            <span className="text-slate-300">Loss: {splitLoss} dB</span>
                            <span
                              className={
                                simRxDbm >= -26.5 ? 'text-[#34D399]' : 'text-[#FBBF24]'
                              }
                            >
                              ONU Rx: {simRxDbm} dBm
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
                              A ↔ A (Mismatch)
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
                              A ↔ B (Linked)
                            </button>
                          </div>
                          <p className="font-mono text-slate-400">
                            {mcPairedValid
                              ? 'FX LINK: Up (opposite WDM wavelengths matched)'
                              : 'FX LINK: LOS (identical Tx wavelengths collide)'}
                          </p>
                        </div>
                      )}

                      {activeLesson.tryIt.controlType === 'isp-hop-trace' && (
                        <div className="space-y-3 text-xs">
                          <div className="flex flex-wrap gap-2">
                            {(
                              [
                                { id: 'none', label: 'Healthy' },
                                { id: 'nttn-cut', label: 'NTTN Cut' },
                                { id: 'odn-fault', label: 'ODN Cut' },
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
                                Hop 0{activeHop.order}: {activeHop.title}
                              </span>
                              <span className="font-mono text-[#22D3EE]">{activeHop.code}</span>
                            </div>
                            <div className="text-slate-400">{activeHop.deviceExample}</div>
                          </div>
                        </div>
                      )}

                      <p className="text-xs text-slate-500">Tip: {activeLesson.tryIt.hint}</p>
                    </Card>

                    <div className="flex items-center justify-between">
                      <Button variant="quiet" size="sm" onClick={() => setStage('learn')}>
                        <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        Back
                      </Button>
                      <Button variant="primary" size="sm" onClick={() => setStage('quiz')}>
                        Start Quiz
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </motion.div>
                )}

                {stage === 'quiz' && currentQuestion && (
                  <motion.div
                    key={`${activeLesson.id}-quiz`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={calmTransition}
                    className="space-y-4"
                  >
                    <Card className="p-6 space-y-5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono text-slate-400 tabular-nums">
                          Question {quizIndex + 1} of {activeLesson.quiz.length}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {activeLesson.quiz.map((q, idx) => {
                            const ans = activeAnswers[q.id];
                            const right = ans === q.correctIndex;
                            return (
                              <button
                                key={q.id}
                                type="button"
                                aria-label={`Go to question ${idx + 1}`}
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

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={currentQuestion.id}
                          initial={{ opacity: 0, x: 14 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -14 }}
                          transition={{ duration: 0.22 }}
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
                                  className={`block w-full rounded-[12px] border px-4 py-3 text-left text-sm leading-relaxed transition-colors cursor-pointer ${style}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>

                          <AnimatePresence>
                            {chosenForCurrent !== undefined && (
                              <motion.p
                                initial={{ opacity: 0, y: 6 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.2 }}
                                className={`rounded-[12px] border px-4 py-3 text-xs leading-relaxed ${
                                  chosenForCurrent === currentQuestion.correctIndex
                                    ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#A7F3D0]'
                                    : 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]'
                                }`}
                              >
                                <GlossaryText text={currentQuestion.explanation} maxHighlights={3} />
                              </motion.p>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      </AnimatePresence>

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
                          {quizIndex > 0 ? 'Previous' : 'Try it'}
                        </Button>

                        {quizIndex < activeLesson.quiz.length - 1 ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => setQuizIndex((i) => i + 1)}
                          >
                            Next question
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
                                Next lesson
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => switchSectionTab('faults')}
                              >
                                Try Fault Scenarios
                                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </Card>
                  </motion.div>
                )}
              </AnimatePresence>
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

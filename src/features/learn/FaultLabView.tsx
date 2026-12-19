import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  SearchCheck,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { FaultInspectablePartData, FaultScenarioData } from '../../data/schemas';
import { useLearnStore } from '../../store/useLearnStore';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { Badge, Card, calmTransition } from '../../ui/primitives';
import { LearnViewport3D } from './LearnViewport3D';

interface FaultLabViewProps {
  faults: FaultScenarioData[];
}

export function FaultLabView({ faults }: FaultLabViewProps) {
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [selectedChoiceByFault, setSelectedChoiceByFault] = useState<Record<string, string>>({});

  const inspectedFaultParts = useLearnStore((s) => s.inspectedFaultParts);
  const solvedFaults = useLearnStore((s) => s.solvedFaults);
  const markFaultPartInspected = useLearnStore((s) => s.markFaultPartInspected);
  const markFaultSolved = useLearnStore((s) => s.markFaultSolved);

  const activeFault = faults[Math.min(scenarioIndex, faults.length - 1)] ?? faults[0];
  const inspectedIds = inspectedFaultParts[activeFault.id] ?? [];
  const activePart =
    activeFault.inspectableParts.find((p) => p.id === selectedPartId) ?? null;

  const minRequiredInspections = Math.min(2, activeFault.inspectableParts.length);
  const readyToDiagnose = inspectedIds.length >= minRequiredInspections;
  const isSolved = solvedFaults.includes(activeFault.id);

  const chosenId = selectedChoiceByFault[activeFault.id];
  const chosenChoice = activeFault.choices.find((c) => c.id === chosenId) ?? null;

  useEffect(() => {
    setSelectedPartId(null);
  }, [activeFault.id]);

  const handleInspectPart = (part: FaultInspectablePartData) => {
    setSelectedPartId(part.id);
    markFaultPartInspected(activeFault.id, part.id);
  };

  const handlePickChoice = (choiceId: string) => {
    if (!readyToDiagnose && !isSolved) return;
    setSelectedChoiceByFault((prev) => ({ ...prev, [activeFault.id]: choiceId }));
    const found = activeFault.choices.find((c) => c.id === choiceId);
    if (found?.isCorrect) {
      markFaultSolved(activeFault.id, activeFault.badgeId);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compact One-at-a-Time Scenario Stepper */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            Scenario {scenarioIndex + 1} of {faults.length}
          </span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Select fault scenario">
            {faults.map((f, idx) => {
              const active = idx === scenarioIndex;
              const solved = solvedFaults.includes(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-label={`Scenario ${idx + 1}: ${f.title}`}
                  aria-pressed={active}
                  onClick={() => setScenarioIndex(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    active
                      ? 'w-7 bg-[#22D3EE]'
                      : solved
                        ? 'w-2 bg-[#34D399]'
                        : 'w-2 bg-white/20 hover:bg-white/40'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={scenarioIndex === 0}
            onClick={() => setScenarioIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-300 disabled:opacity-40 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            disabled={scenarioIndex >= faults.length - 1}
            onClick={() => setScenarioIndex((i) => Math.min(faults.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-300 disabled:opacity-40 hover:text-white cursor-pointer"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Single Story Card + Sticky 3D Probe Stage */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeFault.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={calmTransition}
          className="grid gap-6 lg:grid-cols-12 items-start"
        >
          {/* Left: Sticky 3D Scene + Probe Buttons */}
          <div className="lg:col-span-7 lg:sticky lg:top-20 space-y-4">
            <div className="h-[420px] lg:h-[480px]">
              <LearnViewport3D
                mode={{
                  kind: 'fault',
                  fault: activeFault,
                  inspectedIds,
                  selectedPartId,
                  onInspectPart: handleInspectPart,
                }}
                hintBanner={`Inspect probes (${inspectedIds.length}/${activeFault.inspectableParts.length})`}
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {activeFault.inspectableParts.map((part) => {
                const inspected = inspectedIds.includes(part.id);
                const selected = selectedPartId === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => handleInspectPart(part)}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#22D3EE]/18 text-[#A5F3FC] border border-[#22D3EE]/45'
                        : inspected
                          ? 'bg-[#34D399]/12 text-[#A7F3D0] border border-[#34D399]/35'
                          : 'bg-[#111827] text-slate-300 border border-white/[0.08] hover:text-white'
                    }`}
                  >
                    {inspected ? '✓ ' : ''}
                    {part.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Short Story Card + Choices + Animated Reveal */}
          <div className="lg:col-span-5 space-y-4">
            <Card className="p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Badge tone={isSolved ? 'green' : 'amber'}>
                  {isSolved ? 'Solved' : 'NOC Ticket'}
                </Badge>
                {isSolved && (
                  <span className="inline-flex items-center gap-1 text-xs text-[#34D399]">
                    <Award className="h-3.5 w-3.5" aria-hidden="true" />
                    {activeFault.badgeTitle}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-semibold text-slate-100">{activeFault.title}</h2>
              <p className="text-sm leading-[1.6] text-slate-300">
                <GlossaryText text={activeFault.ticketContext} />
              </p>

              {/* Probe telemetry inside story card */}
              {activePart ? (
                <div className="mt-2 rounded-[12px] bg-[#0B0F17] p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-200">
                      <SearchCheck className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                      {activePart.label}
                    </span>
                    <Badge
                      tone={
                        activePart.status === 'fault'
                          ? 'red'
                          : activePart.status === 'warn'
                            ? 'amber'
                            : 'green'
                      }
                    >
                      {activePart.status === 'fault'
                        ? 'FAULT'
                        : activePart.status === 'warn'
                          ? 'WARN'
                          : 'OK'}
                    </Badge>
                  </div>
                  <div className="font-mono text-slate-200 tabular-nums">
                    {activePart.readingLabel}
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    <GlossaryText text={activePart.observation} />
                  </p>
                  {activePart.cliCommand && (
                    <div className="flex items-start gap-2 pt-1 font-mono text-[11px] text-[#34D399]">
                      <Terminal className="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
                      <span>{activePart.cliCommand}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-[12px] bg-[#0B0F17]/70 px-3.5 py-2.5 text-xs text-slate-400">
                  Check at least {minRequiredInspections} probe points in the 3D scene to unlock your diagnosis.
                </p>
              )}
            </Card>

            {/* 3-4 Diagnosis Choice Buttons */}
            <Card className="p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">What is the root cause?</h3>
                {!readyToDiagnose && !isSolved && (
                  <span className="text-[11px] text-[#FBBF24] tabular-nums">
                    {minRequiredInspections - inspectedIds.length} more probe(s)
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {activeFault.choices.map((choice) => {
                  const isChosen = chosenId === choice.id;
                  let style =
                    'bg-[#0B0F17]/75 text-slate-200 border border-white/[0.08] hover:bg-[#172033] cursor-pointer';
                  if (!readyToDiagnose && !isSolved) {
                    style =
                      'bg-[#0B0F17]/40 text-slate-500 border border-white/[0.04] cursor-not-allowed';
                  } else if (isChosen && choice.isCorrect) {
                    style =
                      'bg-[#34D399]/15 text-[#A7F3D0] border border-[#34D399]/50 cursor-pointer';
                  } else if (isChosen && !choice.isCorrect) {
                    style =
                      'bg-[#F87171]/15 text-[#FECACA] border border-[#F87171]/50 cursor-pointer';
                  } else if ((chosenChoice?.isCorrect || isSolved) && choice.isCorrect) {
                    style =
                      'bg-[#34D399]/10 text-[#A7F3D0] border border-[#34D399]/35 cursor-pointer';
                  }

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={!readyToDiagnose && !isSolved}
                      onClick={() => handlePickChoice(choice.id)}
                      className={`block w-full rounded-[12px] px-3.5 py-2.5 text-left text-xs leading-relaxed transition-colors cursor-pointer ${style}`}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>

              {/* Animated Explanation Reveal */}
              <AnimatePresence mode="wait">
                {(chosenChoice || isSolved) && (
                  <motion.div
                    key={chosenChoice?.id ?? 'solved'}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={calmTransition}
                    className="space-y-3 pt-2"
                  >
                    {chosenChoice && (
                      <div
                        className={`rounded-[12px] border p-3 text-xs leading-relaxed ${
                          chosenChoice.isCorrect
                            ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#A7F3D0]'
                            : 'border-[#F87171]/40 bg-[#F87171]/10 text-[#FECACA]'
                        }`}
                      >
                        {chosenChoice.feedback}
                      </div>
                    )}

                    {(chosenChoice?.isCorrect || isSolved) && (
                      <div className="space-y-2.5 border-t border-white/[0.06] pt-3 text-xs">
                        <div className="flex items-center gap-1.5 font-semibold text-[#34D399]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>Root Cause &amp; Field Fix</span>
                        </div>
                        <p className="leading-relaxed text-slate-300">
                          <GlossaryText text={activeFault.rootCauseExplanation} />
                        </p>
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 font-medium text-[#67E8F9]">
                            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Resolution Steps</span>
                          </div>
                          <ul className="list-disc space-y-1 pl-4 text-slate-300">
                            {activeFault.nocResolution.map((step, i) => (
                              <li key={i}>{step}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

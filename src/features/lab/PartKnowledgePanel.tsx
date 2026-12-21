import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import type { LabHotspotExtended, LabPartDefinition } from '../../three/builders/parts/types';
import { Accordion, Card, Tabs } from '../../ui/primitives';
import { useLocale } from '../../lib/i18nFormat';

export type LabKnowledgeTab = 'about' | 'specs' | 'parts' | 'quiz';

interface PartKnowledgePanelProps {
  part: LabPartDefinition;
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: LabHotspotExtended | null) => void;
  onHoverHotspot: (id: string | null) => void;
}

export function PartKnowledgePanel({
  part,
  selectedHotspotId,
  onSelectHotspot,
  onHoverHotspot,
}: PartKnowledgePanelProps) {
  const { t, isBn, n } = useLocale('labs');
  const [tab, setTab] = useState<LabKnowledgeTab>('about');
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [showAllSpecs, setShowAllSpecs] = useState(false);

  useEffect(() => {
    setAnswers({});
    setShowAllSpecs(false);
  }, [part.id]);

  const selectedHotspot = part.hotspots.find((h) => h.id === selectedHotspotId) ?? null;

  const tabItems = useMemo(
    () => [
      { id: 'about' as const, label: t('partsLab.inspector.about') },
      { id: 'specs' as const, label: t('partsLab.inspector.specs') },
      { id: 'parts' as const, label: t('partsLab.inspector.parts') },
      { id: 'quiz' as const, label: t('partsLab.inspector.quiz') },
    ],
    [t],
  );

  const visibleSpecs = showAllSpecs ? part.specs : part.specs.slice(0, 5);
  const hiddenSpecCount = Math.max(0, part.specs.length - 5);

  return (
    <div className="space-y-4">
      <Tabs
        compact
        items={tabItems}
        value={tab}
        onChange={setTab}
        ariaLabel="Part documentation tabs"
        layoutId="lab-knowledge-tabs"
      />

      {/* Selected Hotspot Spotlight (visible whenever zoomed to a feature) */}
      {selectedHotspot && (
        <section className="rounded-[14px] border border-[#22D3EE]/35 bg-[#22D3EE]/10 p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-[13px] text-[#67E8F9] tabular-nums">
                Zoomed Feature · {selectedHotspot.dimensionLabelMm}
              </p>
              <h3 className="text-sm font-semibold text-slate-100">{selectedHotspot.label}</h3>
            </div>
            <button
              type="button"
              onClick={() => onSelectHotspot(null)}
              className="rounded-full border border-white/[0.1] bg-[#111827] px-2.5 py-0.5 text-[13px] text-slate-300 transition-colors hover:text-white cursor-pointer"
            >
              Esc Reset
            </button>
          </div>
          <p className="text-xs leading-relaxed text-slate-200">{selectedHotspot.whatIsIt}</p>
          <p className="text-xs leading-relaxed text-slate-300">
            <span className="font-medium text-slate-100">ISP role: </span>
            {selectedHotspot.whereUsedInIsp}
          </p>
          <dl className="divide-y divide-white/[0.06] rounded-[12px] bg-[#0B0F17]/75 text-xs">
            {Object.entries(selectedHotspot.specs).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <dt className="text-slate-400">{k}</dt>
                <dd className="font-mono text-slate-100 text-right tabular-nums">{String(v)}</dd>
              </div>
            ))}
          </dl>
          {selectedHotspot.commonFaults.length > 0 && (
            <ul className="list-disc space-y-1 pl-4 text-xs text-[#FDE68A]">
              {selectedHotspot.commonFaults.map((f, idx) => (
                <li key={idx}>{f}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* TAB 1: ABOUT */}
      {tab === 'about' && (
        <div role="tabpanel" aria-label={t('partsLab.inspector.about')} className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-100">{t('partsLab.inspector.whatIsIt')}</h3>
            <p className="text-sm leading-[1.6] text-slate-300">{part.whatIsIt}</p>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-slate-100">{t('partsLab.inspector.whereUsed')}</h3>
            <p className="text-sm leading-[1.6] text-slate-300">{part.whereUsedInIsp}</p>
          </div>

          <Accordion title={t('partsLab.inspector.howToIdentify')} defaultOpen={false}>
            <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
              {part.howToIdentify.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </Accordion>

          <Accordion title={`${t('partsLab.inspector.commonFaults')} (${n(part.commonFaults.length)})`} defaultOpen={false}>
            <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
              {part.commonFaults.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </Accordion>
        </div>
      )}

      {/* TAB 2: SPECS (5 key rows + expandable "Show all specs" + subtle dot for unverified) */}
      {tab === 'specs' && (
        <div
          role="tabpanel"
          aria-label="Specs"
          data-testid="part-specs-panel"
          className="space-y-3 text-xs"
        >
          <dl className="divide-y divide-white/[0.06] rounded-[14px] bg-[#0B0F17]/80">
            {visibleSpecs.map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-3 px-4 py-2.5"
              >
                <dt className="flex items-center gap-1.5 text-slate-400">
                  <span>{item.label}</span>
                  {item.unverified && (
                    <span
                      title="Approximate / unverified — check vendor datasheet"
                      aria-label="unverified specification"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]"
                    />
                  )}
                </dt>
                <dd className="font-mono text-right text-slate-100 tabular-nums">{item.value}</dd>
              </div>
            ))}
          </dl>

          {hiddenSpecCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllSpecs((v) => !v)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-white/[0.06] bg-[#172033]/75 px-3 py-2 text-xs font-medium text-[#67E8F9] transition-colors hover:bg-[#172033] cursor-pointer"
            >
              {showAllSpecs ? (
                <>
                  <span>{t('partsLab.inspector.hideExtraSpecs')}</span>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  <span>{t('partsLab.inspector.showAllSpecs')} (+{n(hiddenSpecCount)})</span>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          )}

          {part.specs.some((s) => s.unverified) && (
            <p className="flex items-center gap-1.5 text-[13px] text-[var(--text-muted)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" aria-hidden="true" />
              <span>{t('partsLab.inspector.unverified')}</span>
            </p>
          )}
        </div>
      )}

      {/* TAB 3: PARTS */}
      {tab === 'parts' && (
        <div
          role="tabpanel"
          aria-label="Parts"
          data-testid="part-hotspots-panel"
          className="space-y-3 text-xs"
        >
          <p className="text-xs text-slate-400">
            Select a component to glide in, dim surrounding geometry, and show its mm dimension line.
          </p>

          <ul className="space-y-2">
            {part.hotspots.map((hotspot) => {
              const active = selectedHotspotId === hotspot.id;
              return (
                <li key={hotspot.id}>
                  <button
                    type="button"
                    onClick={() => onSelectHotspot(active ? null : hotspot)}
                    onMouseEnter={() => onHoverHotspot(hotspot.id)}
                    onMouseLeave={() => onHoverHotspot(null)}
                    aria-pressed={active}
                    className={`w-full rounded-[12px] border p-3 text-left transition-colors duration-[220ms] ease-out cursor-pointer ${
                      active
                        ? 'border-[#22D3EE]/50 bg-[#22D3EE]/12'
                        : 'border-white/[0.06] bg-[#0B0F17]/65 hover:bg-[#172033]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-100">{hotspot.label}</span>
                      <span className="font-mono text-[13px] text-[#67E8F9] tabular-nums shrink-0">
                        {hotspot.dimensionLabelMm}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-400 line-clamp-2">
                      {hotspot.whatIsIt}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>

          <Accordion title={isBn ? 'খোলার ধাপসমূহ' : 'Disassembly sequence'} defaultOpen={false}>
            <ol className="space-y-1.5 font-mono text-xs text-slate-300">
              {part.explodeSequence.map((s) => (
                <li key={s.key} className="flex items-center justify-between">
                  <span>{s.label}</span>
                  <span className="text-[var(--text-muted)]">{isBn ? `ধাপ ${n(s.order)}` : `step ${s.order}`}</span>
                </li>
              ))}
            </ol>
          </Accordion>
        </div>
      )}

      {/* TAB 4: QUIZ */}
      {tab === 'quiz' && (
        <div
          role="tabpanel"
          aria-label="Quiz"
          className="space-y-3 text-xs"
          data-testid="part-quiz-tab"
        >
          {part.quiz.map((q, qIdx) => {
            const chosen = answers[q.id];
            const isCorrect = chosen === q.correctIndex;
            return (
              <Card key={q.id} variant="raised" className="p-4 space-y-3">
                <p className="text-sm font-medium text-slate-100">
                  {qIdx + 1}. {q.question}
                </p>
                <div className="space-y-1.5">
                  {q.options.map((opt, optIdx) => {
                    const selected = chosen === optIdx;
                    const correct = optIdx === q.correctIndex;
                    let cls =
                      'border-white/[0.06] bg-[#0B0F17]/75 text-slate-200 hover:bg-[#111827]';
                    if (chosen !== undefined) {
                      if (correct) {
                        cls = 'border-[#34D399]/60 bg-[#34D399]/15 text-[#A7F3D0]';
                      } else if (selected) {
                        cls = 'border-[#F87171]/60 bg-[#F87171]/15 text-[#FECACA]';
                      }
                    }
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`w-full rounded-[12px] border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {chosen !== undefined && (
                  <p
                    className={`flex items-start gap-2 rounded-[12px] border px-3 py-2 leading-relaxed ${
                      isCorrect
                        ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#A7F3D0]'
                        : 'border-[#FBBF24]/35 bg-[#FBBF24]/10 text-[#FDE68A]'
                    }`}
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{q.explanation}</span>
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

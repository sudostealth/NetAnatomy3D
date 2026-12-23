import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, CheckCircle2, XCircle } from 'lucide-react';
import { getLayersQuizzes } from '../../../data/layers/loader';
import type { LayerNumber } from '../../../data/layers/schema';
import { useLearnStore } from '../../../store/useLearnStore';

export function LayerQuizPanel({
  layer,
  locale,
}: {
  layer: LayerNumber;
  locale: 'en' | 'bn';
}) {
  const { t } = useTranslation('layers');
  const quizzes = getLayersQuizzes();
  const layerQuestions = useMemo(
    () => quizzes.questions.filter((q) => q.layer === layer),
    [quizzes.questions, layer],
  );
  const answers = useLearnStore((s) => s.layerQuizAnswers);
  const completedLayers = useLearnStore((s) => s.completedLayers);
  const answerLayerQuestion = useLearnStore((s) => s.answerLayerQuestion);
  const sortSolved = useLearnStore((s) => s.layerSortSolved);
  const markLayerSortSolved = useLearnStore((s) => s.markLayerSortSolved);

  const [selectedDragId, setSelectedDragId] = useState<string | null>(null);
  const [dragMessage, setDragMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const correctCount = layerQuestions.filter((q) => answers[q.id] === q.correctIndex).length;
  const layerComplete = completedLayers.includes(layer);

  const handleAnswer = (qId: string, optionIdx: number) => {
    const nextAnswers = { ...answers, [qId]: optionIdx };
    const allCorrect = layerQuestions.every((q) => nextAnswers[q.id] === q.correctIndex);
    answerLayerQuestion(layer, qId, optionIdx, allCorrect);
  };

  const handleAssignDevice = (itemId: string, targetLayer: LayerNumber) => {
    const item = quizzes.dragDrop.find((d) => d.id === itemId);
    if (!item) return;
    if (item.correctLayer === targetLayer) {
      markLayerSortSolved(item.id);
      setDragMessage({ ok: true, text: locale === 'bn' ? item.reasonBn : item.reason });
    } else {
      setDragMessage({ ok: false, text: t('quiz.incorrect') });
    }
    setSelectedDragId(null);
  };

  const selectedDragItem = quizzes.dragDrop.find((d) => d.id === selectedDragId);

  return (
    <div className="flex flex-col gap-5">
      {/* Header & progress */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-semibold text-white">
          L{layer} · {t('quiz.heading')}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono text-slate-300">
            {t('quiz.score', { correct: correctCount, total: layerQuestions.length })}
          </span>
          {layerComplete && (
            <span className="inline-flex items-center gap-1 font-medium text-[#34D399]">
              <Award className="h-3.5 w-3.5" />
              {t('quiz.badgeEarned')}
            </span>
          )}
        </div>
      </div>

      {/* 5 questions for current layer */}
      <div className="flex flex-col gap-3">
        {layerQuestions.map((q, idx) => {
          const picked = answers[q.id];
          const answered = picked !== undefined;
          const ok = picked === q.correctIndex;
          const opts = locale === 'bn' ? q.optionsBn : q.options;
          return (
            <div key={q.id} className="rounded-xl border border-white/10 bg-[#0B0F17]/75 p-3">
              <div className="text-xs font-semibold leading-relaxed text-slate-100">
                {idx + 1}. {locale === 'bn' ? q.questionBn : q.question}
              </div>
              <div className="mt-2.5 flex flex-col gap-1.5">
                {opts.map((opt, oi) => {
                  const isPicked = picked === oi;
                  const isRight = oi === q.correctIndex;
                  const tone =
                    answered && isPicked
                      ? isRight
                        ? 'border-[#34D399] bg-[#34D399]/15 text-[#A7F3D0]'
                        : 'border-[#FB7185] bg-[#FB7185]/15 text-[#FECDD3]'
                      : answered && isRight
                        ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#A7F3D0]'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]';
                  return (
                    <button
                      key={`${q.id}-${oi}`}
                      type="button"
                      onClick={() => handleAnswer(q.id, oi)}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${tone}`}
                    >
                      <span>{opt}</span>
                      {answered && isPicked && (
                        isRight ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                        )
                      )}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <p className="mt-2 text-xs leading-relaxed text-slate-400">
                  <span className={ok ? 'font-semibold text-[#34D399]' : 'font-semibold text-[#FB7185]'}>
                    {ok ? t('quiz.correct') : t('quiz.incorrect')} ·
                  </span>{' '}
                  {locale === 'bn' ? q.explanationBn : q.explanation}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Drag & drop / click-to-assign device sorting */}
      <div className="border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-white">{t('quiz.dragHeading')}</div>
          <span className="font-mono text-xs text-[#22D3EE]">
            {t('quiz.sortedCount', { done: sortSolved.length, total: quizzes.dragDrop.length })}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-400">{t('quiz.dragSub')}</p>

        {selectedDragItem && (
          <div className="mt-2 text-xs font-medium text-[#22D3EE]">
            {t('quiz.selectedChip', {
              name: locale === 'bn' ? selectedDragItem.labelBn : selectedDragItem.label,
            })}
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {quizzes.dragDrop.map((item) => {
            const done = sortSolved.includes(item.id);
            const selected = selectedDragId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                draggable={!done}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', item.id);
                  setSelectedDragId(item.id);
                }}
                onClick={() => !done && setSelectedDragId(selected ? null : item.id)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                  done
                    ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7]'
                    : selected
                      ? 'border-[#22D3EE] bg-[#22D3EE]/20 text-white'
                      : 'border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10'
                }`}
              >
                {done ? `✓ ` : ''}
                {locale === 'bn' ? item.labelBn : item.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {([1, 2, 3, 4, 7] as LayerNumber[]).map((targetLayer) => (
            <button
              key={`bin-${targetLayer}`}
              type="button"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = e.dataTransfer.getData('text/plain') || selectedDragId;
                if (droppedId) handleAssignDevice(droppedId, targetLayer);
              }}
              onClick={() => selectedDragId && handleAssignDevice(selectedDragId, targetLayer)}
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-white/20 bg-[#0B0F17] px-2 py-3 text-center text-xs text-slate-300 transition-colors hover:border-[#22D3EE] hover:bg-[#22D3EE]/10"
            >
              <span className="font-mono font-semibold text-white">L{targetLayer}</span>
              <span className="mt-0.5 text-xs text-slate-400">{t('quiz.dropHere')}</span>
            </button>
          ))}
        </div>

        {dragMessage && (
          <p
            className={`mt-2 text-xs ${
              dragMessage.ok ? 'text-[#34D399]' : 'text-[#FB7185]'
            }`}
          >
            {dragMessage.text}
          </p>
        )}
      </div>
    </div>
  );
}

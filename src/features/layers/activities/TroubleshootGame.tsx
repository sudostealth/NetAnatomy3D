import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { getLayersQuizzes } from '../../../data/layers/loader';
import type { LayerNumber, LayerToolId } from '../../../data/layers/schema';
import {
  runTicketDiagnosticTool,
  validateTicketLayerAnswer,
  type TicketToolOutput,
} from '../../../sim/layers/layerSimulation';
import { useLearnStore } from '../../../store/useLearnStore';

const ALL_TOOLS: LayerToolId[] = [
  'opm',
  'cable-tester',
  'mac-table',
  'arp-route',
  'ping',
  'traceroute',
  'tcp-connect',
  'pppoe-log',
  'dns-lookup',
];

export function TroubleshootGame({ locale }: { locale: 'en' | 'bn' }) {
  const { t } = useTranslation('layers');
  const tickets = getLayersQuizzes().tickets;
  const solvedIds = useLearnStore((s) => s.layerTicketsSolved);
  const markTicketSolved = useLearnStore((s) => s.markLayerTicketSolved);

  const [ticketIdx, setTicketIdx] = useState(0);
  const [toolOutputs, setToolOutputs] = useState<Record<string, TicketToolOutput>>({});
  const [selectedLayer, setSelectedLayer] = useState<LayerNumber>(1);
  const [feedback, setFeedback] = useState<{ passed: boolean; message: string } | null>(null);

  const ticket = tickets[ticketIdx] ?? tickets[0];
  const isSolved = solvedIds.includes(ticket.id);

  const handleSelectTicket = (idx: number) => {
    setTicketIdx(idx);
    setToolOutputs({});
    setFeedback(null);
    setSelectedLayer(1);
  };

  const handleRunTool = (tool: LayerToolId) => {
    const out = runTicketDiagnosticTool(ticket.faultKey, tool);
    setToolOutputs((prev) => ({ ...prev, [tool]: out }));
  };

  const handleValidate = () => {
    const res = validateTicketLayerAnswer(ticket.faultKey, selectedLayer, ticket.correctLayer);
    if (res.passed) {
      markTicketSolved(ticket.id);
      setFeedback({
        passed: true,
        message: locale === 'bn' ? ticket.explanationBn : ticket.explanation,
      });
    } else {
      setFeedback({
        passed: false,
        message: t('troubleshoot.tryAgain'),
      });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">{t('troubleshoot.heading')}</h3>
          <p className="mt-1 text-xs text-slate-400">{t('troubleshoot.sub')}</p>
        </div>
        <span className="font-mono text-xs font-semibold text-[#34D399]">
          {t('troubleshoot.solvedCount', { done: solvedIds.length, total: tickets.length })}
        </span>
      </div>

      {/* Ticket selector strip */}
      <div className="flex flex-wrap gap-1.5">
        {tickets.map((tk, i) => {
          const done = solvedIds.includes(tk.id);
          const active = i === ticketIdx;
          return (
            <button
              key={tk.id}
              type="button"
              onClick={() => handleSelectTicket(i)}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors ${
                active
                  ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-white'
                  : done
                    ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7]'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
              }`}
            >
              {done && <CheckCircle2 className="h-3.5 w-3.5" />}
              <span>{i + 1}. {locale === 'bn' ? tk.titleBn : tk.title}</span>
            </button>
          );
        })}
      </div>

      {/* Active ticket symptom card */}
      <div className="rounded-xl border border-white/10 bg-[#0B0F17]/80 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-white">
            {locale === 'bn' ? ticket.titleBn : ticket.title}
          </div>
          <span className="text-xs text-slate-400">
            {ticket.acceptedMethod === 'bottom-up'
              ? t('troubleshoot.methodBottomUp')
              : t('troubleshoot.methodDivide')}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          {locale === 'bn' ? ticket.symptomBn : ticket.symptom}
        </p>

        {/* Sim diagnostic tools */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {ALL_TOOLS.map((tool) => {
            const ran = Boolean(toolOutputs[tool]);
            const recommended = ticket.recommendedTools.includes(tool);
            return (
              <button
                key={tool}
                type="button"
                onClick={() => handleRunTool(tool)}
                className={`h-8 cursor-pointer rounded-md border px-2.5 text-xs transition-colors ${
                  ran
                    ? 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#67E8F9]'
                    : recommended
                      ? 'border-white/25 bg-white/[0.06] text-slate-100 hover:bg-white/10'
                      : 'border-white/10 bg-transparent text-slate-400 hover:bg-white/[0.05]'
                }`}
              >
                {t('troubleshoot.runTool')}: {t(`tools.${tool}`)}
              </button>
            );
          })}
        </div>

        {/* Diagnostic output log */}
        {Object.keys(toolOutputs).length > 0 && (
          <div className="mt-3 flex flex-col gap-1.5">
            <div className="text-xs font-medium text-slate-400">{t('troubleshoot.toolEvidence')}</div>
            {Object.values(toolOutputs).map((out) => (
              <div
                key={out.tool}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0F1623] px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  {out.status === 'pass' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#34D399]" />
                  ) : out.status === 'warn' ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FBBF24]" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-[#FB7185]" />
                  )}
                  <span className="font-semibold text-slate-200">{t(`tools.${out.tool}`)} (L{out.layerChecked})</span>
                </div>
                <span className="font-mono text-xs text-slate-300">
                  {locale === 'bn' ? out.readingBn : out.reading}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Layer guess & validate */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          <span className="text-xs font-medium text-slate-300">{t('troubleshoot.pickLayer')}</span>
          <div className="flex gap-1">
            {([1, 2, 3, 4, 5, 6, 7] as LayerNumber[]).map((ln) => (
              <button
                key={ln}
                type="button"
                onClick={() => setSelectedLayer(ln)}
                className={`h-8 w-9 cursor-pointer rounded-md border font-mono text-xs font-semibold transition-colors ${
                  selectedLayer === ln
                    ? 'border-[#22D3EE] bg-[#22D3EE] text-[#0B0F17]'
                    : 'border-white/15 bg-white/[0.03] text-slate-300 hover:bg-white/10'
                }`}
              >
                L{ln}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleValidate}
            className="h-8 cursor-pointer rounded-lg bg-[#22D3EE] px-3.5 text-xs font-semibold text-[#0B0F17] transition-colors hover:bg-[#38DFFA]"
          >
            {t('troubleshoot.checkAnswer')}
          </button>
          <Link
            to="/labs/missions"
            className="ml-auto text-xs font-medium text-[#22D3EE] underline-offset-4 hover:underline"
          >
            {t('sections.openMissions')} →
          </Link>
        </div>

        {(feedback || isSolved) && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2.5 text-xs leading-relaxed ${
              feedback?.passed || isSolved
                ? 'border-[#34D399]/50 bg-[#34D399]/10 text-[#A7F3D0]'
                : 'border-[#FB7185]/50 bg-[#FB7185]/10 text-[#FECDD3]'
            }`}
          >
            <span className="font-semibold">
              {feedback?.passed || isSolved ? t('troubleshoot.solved') : t('quiz.incorrect')}:
            </span>{' '}
            {feedback?.message ?? (locale === 'bn' ? ticket.explanationBn : ticket.explanation)}
          </div>
        )}
      </div>
    </div>
  );
}

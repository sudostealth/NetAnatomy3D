import { useMemo, useState } from 'react';
import { Activity, AlertTriangle, Check, Copy } from 'lucide-react';
import type { DeviceData } from '../../data/schemas';
import { buildCategoryFaultPlaybook } from '../../engine/devicePhaseU3';
import type { LedScenario } from '../../store/useAppStore';
import { SourceBadge } from '../../ui/SourceBadge';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { useLocale } from '../../lib/i18nFormat';

interface FaultsPlaybookPanelProps {
  device: DeviceData;
  onSimulateLed: (scenario: LedScenario) => void;
}

export function FaultsPlaybookPanel({
  device,
  onSimulateLed,
}: FaultsPlaybookPanelProps) {
  const { isBn, n } = useLocale('device');
  const faults = useMemo(() => buildCategoryFaultPlaybook(device), [device]);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visibleFaults = useMemo(() => {
    if (severityFilter === 'all') return faults;
    return faults.filter((f) => f.severity === severityFilter);
  }, [faults, severityFilter]);

  const handleCopy = (id: string, cmd: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(cmd);
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 1500);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-200">
            {isBn
              ? `ফিল্ড ফল্ট প্লেবুক (${n(faults.length)} টি দৃশ্যপট)`
              : `Field Faults Playbook (${faults.length} Scenarios)`}
          </h2>
          <p className="text-[13px] text-slate-400">
            {isBn
              ? 'NOC কার্যপ্রণালি: লক্ষণ → কারণ → পরীক্ষা → সমাধান।'
              : 'Structured NOC workflow: Symptoms → Cause → Test → Fix.'}
          </p>
        </div>

        <div className="flex gap-1" role="group" aria-label={isBn ? 'গুরুত্ব অনুযায়ী ফিল্টার' : 'Filter faults by severity'}>
          {(['all', 'critical', 'warning'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`rounded px-2 py-1 text-[13px] font-medium capitalize transition-colors ${
                severityFilter === sev
                  ? 'bg-cyan-400 text-slate-950 font-semibold'
                  : 'border border-white/10 bg-[#121822] text-slate-300 hover:border-white/25'
              }`}
            >
              {isBn
                ? (sev === 'all' ? 'সবগুলো' : sev === 'critical' ? 'জরুরি' : 'সতর্কতা')
                : sev}
            </button>
          ))}
        </div>
      </div>

      {/* Device-Specific Datasheet Warnings */}
      {device.commonFaults.length > 0 && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-amber-200">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {isBn ? `মডেল-নির্দিষ্ট নোট (${device.model})` : `Model-Specific Notes (${device.model})`}
          </div>
          <ul className="list-disc space-y-1 pl-4 text-[13px] text-amber-100/90">
            {device.commonFaults.map((f, i) => (
              <li key={i}>
                <GlossaryText text={f} maxHighlights={4} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Playbook Cards */}
      <div className="space-y-3">
        {visibleFaults.map((flt) => (
          <div
            key={flt.id}
            className="rounded-md border border-white/10 bg-[#0b1018] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-[13px] font-mono">
                  <span
                    className={
                      flt.severity === 'critical' ? 'text-red-300 font-semibold' : 'text-amber-300 font-semibold'
                    }
                  >
                    {flt.severity.toUpperCase()}
                  </span>
                  <span className="text-[var(--text-muted)]">·</span>
                  <span className="text-slate-400">{flt.categoryTag}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-100">{flt.title}</h3>
              </div>
              <SourceBadge provenance={flt.provenance} compact />
            </div>

            <dl className="space-y-1.5 text-[13px] leading-relaxed">
              <div>
                <dt className="inline font-semibold text-rose-300">{isBn ? 'লক্ষণ: ' : 'Symptoms: '}</dt>
                <dd className="inline text-slate-300">
                  <GlossaryText text={flt.symptoms} maxHighlights={3} />
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold text-amber-300">{isBn ? 'কারণ: ' : 'Cause: '}</dt>
                <dd className="inline text-slate-300">
                  <GlossaryText text={flt.cause} maxHighlights={3} />
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold text-sky-300">{isBn ? 'পরীক্ষা: ' : 'Test: '}</dt>
                <dd className="inline text-slate-300">
                  <GlossaryText text={flt.testStep} maxHighlights={3} />
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold text-emerald-300">{isBn ? 'সমাধান: ' : 'Fix: '}</dt>
                <dd className="inline text-slate-200">
                  <GlossaryText text={flt.fix} maxHighlights={3} />
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
              {flt.cliCommand ? (
                <div className="flex items-center gap-1.5 max-w-full overflow-x-auto">
                  <code className="rounded border border-white/10 bg-[#060a11] px-2 py-1 font-mono text-[13px] text-emerald-300">
                    {flt.cliCommand}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(flt.id, flt.cliCommand!)}
                    aria-label={`Copy command for ${flt.title}`}
                    className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#131b28] px-1.5 py-1 text-[13px] text-slate-300 hover:text-cyan-200"
                  >
                    {copiedId === flt.id ? (
                      <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3" aria-hidden="true" />
                    )}
                  </button>
                </div>
              ) : (
                <span />
              )}

              {flt.ledScenario && (
                <button
                  type="button"
                  onClick={() => onSimulateLed(flt.ledScenario!)}
                  className="inline-flex items-center gap-1 rounded border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[13px] font-medium text-cyan-200 hover:bg-cyan-500/20 whitespace-nowrap"
                >
                  <Activity className="h-3 w-3" aria-hidden="true" />
                  {isBn ? '৩ডি LED দেখুন' : 'Simulate 3D LED'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

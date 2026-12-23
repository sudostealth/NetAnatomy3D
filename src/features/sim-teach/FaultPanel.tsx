import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Dices, ShieldAlert, Trash2 } from 'lucide-react';
import {
  FAULT_CATALOG,
  clearAllFaults,
  clearFault,
  injectFault,
  injectRandomSurpriseFault,
  type FaultKind,
  type TeachSimState,
} from '../../sim/teach/faultCatalog';

interface FaultPanelProps {
  state: TeachSimState;
  onChange: (next: TeachSimState, notice?: string) => void;
  compact?: boolean;
}

export function FaultPanel({ state, onChange, compact = false }: FaultPanelProps) {
  const { i18n } = useTranslation();
  const isBn = i18n.language?.startsWith('bn');
  const [seedInput, setSeedInput] = useState<string>(String(state.seed || 2026));
  const [layerFilter, setLayerFilter] = useState<'all' | 'optical' | 'physical' | 'l2' | 'l3' | 'pon' | 'service' | 'power'>('all');

  const activeSet = new Set<FaultKind>(state.activeFaults.map((f) => f.kind));
  const filtered = layerFilter === 'all' ? FAULT_CATALOG : FAULT_CATALOG.filter((f) => f.layer === layerFilter);

  const handleToggle = (kind: FaultKind) => {
    if (activeSet.has(kind)) {
      const next = clearFault(state, kind);
      onChange(next, `Cleared fault: ${kind}`);
    } else {
      const next = injectFault(state, kind);
      onChange(next, `Injected fault: ${kind}`);
    }
  };

  const handleSurprise = () => {
    const parsedSeed = Number.parseInt(seedInput, 10) || 2026;
    const nextSeed = parsedSeed + state.activeFaults.length + 1;
    setSeedInput(String(nextSeed));
    const { state: next, picked } = injectRandomSurpriseFault(
      state,
      nextSeed,
      state.activeFaults.map((f) => f.kind),
    );
    onChange(next, `Surprise fault injected (seed ${nextSeed}): ${isBn ? picked.labelBn : picked.label}`);
  };

  return (
    <section className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-400" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-100">
            {isBn ? 'ফল্ট ইনজেকশন প্যানেল (১৭টি ফল্ট)' : 'Fault Injection Panel (17 faults)'}
          </h3>
          <span className="rounded border border-white/[0.08] bg-[#0B0F17] px-2 py-0.5 font-mono text-xs text-slate-300">
            {state.activeFaults.length} {isBn ? 'সক্রিয়' : 'active'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-400">
            <span>{isBn ? 'সিড:' : 'Seed:'}</span>
            <input
              type="number"
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              className="w-20 rounded-[8px] border border-white/[0.1] bg-[#0B0F17] px-2 py-1 font-mono text-xs text-slate-100"
            />
          </label>
          <button
            type="button"
            onClick={handleSurprise}
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/25 cursor-pointer"
          >
            <Dices className="h-3.5 w-3.5" aria-hidden="true" />
            {isBn ? 'সারপ্রাইজ ফল্ট' : 'Surprise Fault'}
          </button>
          <button
            type="button"
            disabled={state.activeFaults.length === 0}
            onClick={() => onChange(clearAllFaults(state), 'All faults cleared')}
            className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-[#172033] disabled:opacity-40 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            {isBn ? 'সব ক্লিয়ার' : 'Clear All'}
          </button>
        </div>
      </div>

      {/* Layer filter */}
      <div className="flex flex-wrap gap-1.5">
        {(['all', 'physical', 'optical', 'pon', 'l2', 'l3', 'service', 'power'] as const).map((layer) => (
          <button
            key={layer}
            type="button"
            onClick={() => setLayerFilter(layer)}
            className={`rounded-[8px] border px-2 py-1 text-xs cursor-pointer ${
              layerFilter === layer
                ? 'border-[#22D3EE] bg-[#22D3EE]/16 text-[#22D3EE]'
                : 'border-white/[0.08] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
            }`}
          >
            {layer}
          </button>
        ))}
      </div>

      {/* Grid of 17 faults */}
      <div className={`grid gap-2 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
        {filtered.map((f) => {
          const active = activeSet.has(f.kind);
          return (
            <button
              key={f.kind}
              type="button"
              onClick={() => handleToggle(f.kind)}
              className={`flex flex-col items-start rounded-[10px] border p-2.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-rose-500/60 bg-rose-500/15 text-rose-100'
                  : 'border-white/[0.08] bg-[#0B0F17] text-slate-200 hover:border-white/[0.2] hover:bg-[#172033]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-xs font-semibold leading-snug">
                  {isBn ? f.labelBn : f.label}
                </span>
                {active ? (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
                )}
              </div>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                {isBn ? f.descriptionBn : f.description}
              </p>
              <span className="mt-1.5 font-mono text-xs text-cyan-300/80">
                {f.layer} · {f.severity}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

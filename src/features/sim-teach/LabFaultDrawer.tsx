import { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { createBaseTeachState, type TeachSimState } from '../../sim/teach/faultCatalog';
import { FaultPanel } from './FaultPanel';

/** Compact expandable 17-fault panel reusable inside any lab page */
export function LabFaultDrawer({ labTitle }: { labTitle: string }) {
  const [open, setOpen] = useState(false);
  const [faultState, setFaultState] = useState<TeachSimState>(() => createBaseTeachState(2026));
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <section className="rounded-[14px] border border-white/[0.08] bg-[#0F1623] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-200 hover:bg-[#172033] cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-rose-400" aria-hidden="true" />
          <span>Fault Injection Panel (17 Faults & Surprise Mode) — {labTitle}</span>
          {faultState.activeFaults.length > 0 && (
            <span className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-xs text-rose-200">
              {faultState.activeFaults.length} active
            </span>
          )}
        </span>
        {open ? (
          <ChevronUp className="h-4 w-4 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
        )}
      </button>
      {open && (
        <div className="border-t border-white/[0.06] p-3 space-y-2">
          {notice && (
            <div className="rounded-[8px] border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-200">
              {notice}
            </div>
          )}
          <FaultPanel
            state={faultState}
            onChange={(next, msg) => {
              setFaultState(next);
              if (msg) setNotice(msg);
            }}
          />
        </div>
      )}
    </section>
  );
}

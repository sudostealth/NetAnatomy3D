import { useMemo, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import type { DeviceData } from '../../data/schemas';
import { buildVendorCliPlaybook } from '../../engine/devicePhaseU3';
import { SourceBadge } from '../../ui/SourceBadge';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { useLocale } from '../../lib/i18nFormat';
import { SimTerminalPanel } from '../cli/SimTerminalPanel';
import type { CliVendor } from '../../sim/cli';

interface ConfigCliPanelProps {
  device: DeviceData;
}

function inferCliVendor(device: DeviceData): CliVendor {
  const brand = device.brand.toLowerCase();
  if (device.category === 'olt' || brand === 'vsol' || brand === 'bdcom' || brand === 'cdata' || brand === 'fiberhome') {
    return 'olt';
  }
  if (brand === 'cisco') return 'cisco';
  if (brand === 'huawei' || brand === 'zte') return 'huawei';
  return 'routeros';
}

export function ConfigCliPanel({ device }: ConfigCliPanelProps) {
  const { t, isBn } = useLocale('device');
  const playbook = useMemo(() => buildVendorCliPlaybook(device), [device]);
  const [selectedFamily, setSelectedFamily] = useState<string>(playbook.primaryFamily);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const defaultVendor = useMemo(() => inferCliVendor(device), [device]);

  const activeFamily = playbook.families.includes(selectedFamily)
    ? selectedFamily
    : playbook.primaryFamily;

  const visibleCommands = useMemo(
    () => playbook.commands.filter((c) => c.vendorFamily === activeFamily),
    [activeFamily, playbook.commands],
  );

  const handleCopy = (id: string, command: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(command);
    }
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === id ? null : cur));
    }, 1500);
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="space-y-1">
        <h2 className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Terminal className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
          {t('config.title')}
        </h2>
        <p className="text-[13px] text-slate-400">
          {t('config.note')}
        </p>
      </div>

      {/* Live Interactive CLI Terminal (Phase SIM-4) */}
      <SimTerminalPanel
        defaultVendor={defaultVendor}
        hostname={device.model.replaceAll(' ', '-').toUpperCase().slice(0, 18)}
        model={device.model}
        compact
      />

      {/* Vendor Family Selector */}
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vendor CLI family">
        {playbook.families.map((fam) => {
          const active = fam === activeFamily;
          return (
            <button
              key={fam}
              type="button"
              onClick={() => setSelectedFamily(fam)}
              className={`rounded px-2.5 py-1 text-[13px] font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-cyan-400 text-slate-950 font-semibold'
                  : 'border border-white/10 bg-[#121822] text-slate-300 hover:border-white/25'
              }`}
            >
              {fam}
            </button>
          );
        })}
      </div>

      {/* Command Cards */}
      <div className="space-y-3.5">
        {visibleCommands.map((entry) => (
          <div
            key={entry.id}
            className="rounded-md border border-white/10 bg-[#0b1018] p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[13px] font-semibold text-cyan-300">
                  {entry.tool}
                </span>
                <SourceBadge provenance={entry.provenance} compact />
              </div>

              <button
                type="button"
                onClick={() => handleCopy(entry.id, entry.command)}
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#131c2a] px-2 py-1 text-[13px] font-medium text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200"
              >
                {copiedId === entry.id ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                    {t('config.copied')}
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    {t('config.copy')}
                  </>
                )}
              </button>
            </div>

            <pre className="overflow-x-auto rounded border border-emerald-500/25 bg-[#060a11] p-2.5 font-mono text-[13px] text-emerald-300">
              {entry.command}
            </pre>

            <p className="text-[13px] text-slate-300">
              <GlossaryText text={entry.purpose} maxHighlights={4} />
            </p>

            <div className="space-y-1">
              <div className="text-[13px] font-semibold tracking-wider text-slate-400">
                {isBn ? 'প্রত্যাশিত আউটপুট' : 'What Output To Expect'}
              </div>
              <pre className="overflow-x-auto rounded border border-white/10 bg-[#070b13] p-2.5 font-mono text-[13px] leading-relaxed text-slate-300">
                {entry.expectedOutput}
              </pre>
            </div>

            <div className="space-y-1 border-t border-white/10 pt-2">
              <div className="text-[13px] font-semibold tracking-wider text-sky-300">
                {isBn ? 'কীভাবে পড়বেন' : 'How To Read It'}
              </div>
              <ul className="list-disc space-y-1 pl-4 text-[13px] text-slate-300">
                {entry.howToRead.map((line, idx) => (
                  <li key={idx}>
                    <GlossaryText text={line} maxHighlights={3} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

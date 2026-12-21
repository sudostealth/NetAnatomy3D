import { useMemo, useState } from 'react';
import { Check, Copy, Network, Terminal } from 'lucide-react';
import type { CableData, DeviceData, ModuleData, PortData, SlotData } from '../../data/schemas';
import { getPortDeepDetails } from '../../engine/deviceInsights';
import { GlossaryText } from '../../ui/GlossaryTerm';

interface PortDeepPanelProps {
  device: DeviceData;
  target: { kind: 'port'; port: PortData } | { kind: 'slot'; slot: SlotData; module?: ModuleData };
  allCables: CableData[];
  allModules: ModuleData[];
  onAnalyzeCompatibility: () => void;
  onSelectModuleDeep?: (moduleId: string) => void;
}

export function PortDeepPanel({
  device,
  target,
  allCables,
  allModules,
  onAnalyzeCompatibility,
  onSelectModuleDeep,
}: PortDeepPanelProps) {
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const details = useMemo(
    () => getPortDeepDetails(device, target, allCables, allModules),
    [allCables, allModules, device, target],
  );

  const isPort = target.kind === 'port';
  const title = isPort ? target.port.label : target.slot.label;
  const connectorLabel = isPort
    ? target.port.type
    : target.module
      ? `${target.slot.acceptedModuleTypes[0]} (${target.module.connector})`
      : target.slot.acceptedModuleTypes.join(' / ');
  const speeds = isPort
    ? target.port.speed.join(', ')
    : target.module
      ? target.module.speed
      : 'Depends on inserted optic';
  const medium = isPort
    ? target.port.medium.toUpperCase()
    : target.module
      ? target.module.medium.toUpperCase()
      : 'Pluggable Cage (SMF/MMF/DAC)';
  const poeText = isPort && target.port.poe && target.port.poe !== 'none'
    ? `${target.port.poe.toUpperCase()}${target.port.poeBudgetW ? ` · ${target.port.poeBudgetW} W budget` : ''}`
    : 'None';
  const commonFaults = isPort
    ? target.port.commonFaults ?? device.commonFaults
    : target.module?.commonFaults ?? device.commonFaults;

  const handleCopy = (cmd: string) => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(cmd);
    }
    setCopiedCmd(cmd);
    window.setTimeout(() => {
      setCopiedCmd((cur) => (cur === cmd ? null : cur));
    }, 1500);
  };

  return (
    <div className="space-y-4 rounded-lg border border-sky-400/35 bg-[#0f1622] p-4 text-xs">
      <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
        <div className="space-y-0.5">
          <div className="text-[13px] font-medium text-sky-300">
            {isPort ? 'Port Deep Inspection' : 'Module Cage Deep Inspection'} · Use: {details.typicalUse}
          </div>
          <h3 className="font-display text-base font-semibold text-slate-100">{title}</h3>
          <p className="text-[13px] text-slate-400">
            <GlossaryText text={details.typicalUseDescription} maxHighlights={4} />
          </p>
        </div>
      </div>

      {/* Electrical / Optical Specs */}
      <dl className="divide-y divide-white/10 rounded border border-white/10 bg-[#0b1018]">
        <div className="flex justify-between gap-3 px-3 py-1.5">
          <dt className="text-slate-400">Connector</dt>
          <dd className="font-mono text-slate-100 text-right">{connectorLabel}</dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-1.5">
          <dt className="text-slate-400">Speeds</dt>
          <dd className="font-mono text-slate-100 text-right tabular-nums">{speeds}</dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-1.5">
          <dt className="text-slate-400">Medium</dt>
          <dd className="font-mono text-slate-100 text-right">{medium}</dd>
        </div>
        <div className="flex justify-between gap-3 px-3 py-1.5">
          <dt className="text-slate-400">PoE Support</dt>
          <dd className="font-mono text-slate-100 text-right">{poeText}</dd>
        </div>
      </dl>

      {/* MAC / Serial Placement Note */}
      <div className="space-y-1">
        <h4 className="font-semibold text-slate-200">MAC / Serial Label Placement</h4>
        <p className="leading-relaxed text-slate-300">{details.macSerialNote}</p>
      </div>

      {/* LED Meaning Table */}
      <div className="space-y-1.5">
        <h4 className="font-semibold text-slate-200">Port LED Meaning Table</h4>
        <div className="overflow-hidden rounded border border-white/10 bg-[#0b1018]">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-white/10 bg-[#121925] text-slate-400">
              <tr>
                <th className="px-2.5 py-1.5 font-medium">LED</th>
                <th className="px-2.5 py-1.5 font-medium">Normal</th>
                <th className="px-2.5 py-1.5 font-medium">Fault</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-slate-300">
              {details.ledRows.map((row) => (
                <tr key={row.led}>
                  <td className="px-2.5 py-1.5 font-mono text-slate-100 whitespace-nowrap">
                    {row.led}
                  </td>
                  <td className="px-2.5 py-1.5 text-emerald-300/90">{row.normal}</td>
                  <td className="px-2.5 py-1.5 text-amber-300/90">{row.fault}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Accepted Modules & Cables */}
      <div className="space-y-2">
        <h4 className="font-semibold text-slate-200">Accepted Cables &amp; Transceivers</h4>
        {details.acceptedModules.length > 0 && (
          <div className="space-y-1">
            <div className="text-[13px] text-slate-400">Compatible Modules ({details.acceptedModules.length}):</div>
            <div className="flex flex-wrap gap-1.5">
              {details.acceptedModules.slice(0, 6).map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onSelectModuleDeep?.(mod.id)}
                  className="rounded border border-violet-400/35 bg-violet-500/10 px-2 py-1 text-[13px] text-violet-200 hover:bg-violet-500/20"
                >
                  {mod.name}
                </button>
              ))}
            </div>
          </div>
        )}
        {details.acceptedCables.length > 0 && (
          <ul className="list-disc space-y-1 pl-4 text-[13px] text-slate-300">
            {details.acceptedCables.slice(0, 5).map((cab) => (
              <li key={cab.id}>
                {cab.name} ({cab.connectorA} ↔ {cab.connectorB})
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Common Faults */}
      <div className="space-y-1">
        <h4 className="font-semibold text-slate-200">Common Field Faults</h4>
        <ul className="list-disc space-y-1 pl-4 text-[13px] text-amber-200/90">
          {commonFaults.slice(0, 3).map((fault, i) => (
            <li key={i}>
              <GlossaryText text={fault} maxHighlights={4} />
            </li>
          ))}
        </ul>
      </div>

      {/* CLI / Winbox Verify Commands */}
      <div className="space-y-2">
        <h4 className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Terminal className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          CLI / Winbox Verify Commands
        </h4>
        <div className="space-y-2">
          {details.cliCommands.map((item) => (
            <div
              key={item.command}
              className="rounded border border-white/10 bg-[#0a0e14] p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-medium text-slate-400">{item.tool}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(item.command)}
                  className="inline-flex items-center gap-1 text-[13px] text-sky-300 hover:text-sky-200"
                >
                  {copiedCmd === item.command ? (
                    <>
                      <Check className="h-3 w-3" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <code className="block font-mono text-[13px] text-emerald-300 break-all">
                {item.command}
              </code>
              <p className="text-[13px] text-slate-400">{item.purpose}</p>
            </div>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onAnalyzeCompatibility}
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400"
      >
        <Network className="h-3.5 w-3.5" aria-hidden="true" />
        What can connect to this port?
      </button>
    </div>
  );
}

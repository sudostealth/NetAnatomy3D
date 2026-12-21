import { useMemo } from 'react';
import { Eye, Layers } from 'lucide-react';
import type { ReferenceDevice } from '../../data/referenceSchema';
import type { DeviceData } from '../../data/schemas';
import { buildDeviceInternalsSpec } from '../../engine/devicePhaseU3';
import { SourceBadge } from '../../ui/SourceBadge';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { useLocale } from '../../lib/i18nFormat';
import { ExplodeAssemblyPanel } from './ExplodeAssemblyPanel';

interface InternalsPanelProps {
  device: DeviceData;
  reference?: ReferenceDevice;
  xrayMode: boolean;
  explodeAmount: number;
  onToggleOpenCase: (open: boolean) => void;
}

export function InternalsPanel({
  device,
  reference,
  xrayMode,
  explodeAmount,
  onToggleOpenCase,
}: InternalsPanelProps) {
  const { isBn, n } = useLocale('device');
  const internals = useMemo(
    () => buildDeviceInternalsSpec(device, reference),
    [device, reference],
  );

  const openCaseActive = xrayMode || explodeAmount > 0.25;

  const findBlock = (id: string) => internals.blocks.find((b) => b.id === id);
  const cpu = findBlock('cpu');
  const sw = findBlock('switchChip');
  const ram = findBlock('ram');
  const flash = findBlock('flash');
  const phys = findBlock('phys');
  const psu = findBlock('psu');
  const fans = findBlock('fans');

  const fmtSvgValue = (item: typeof cpu, fallback: string, maxLen: number) => {
    if (!item) return fallback;
    if (!item.documented) return 'Not documented';
    return item.value.length > maxLen ? `${item.value.slice(0, maxLen - 1)}…` : item.value;
  };

  return (
    <div className="space-y-5 text-xs">
      {/* Open-Case X-Ray 3D Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/10 bg-[#111722] p-3.5">
        <div className="space-y-0.5 max-w-xs">
          <h2 className="font-semibold text-slate-100">
            {isBn ? 'অভ্যন্তরীণ গঠন ও ওপেন-কেস X-Ray' : 'Internal Architecture & Open-Case X-Ray'}
          </h2>
          <p className="text-[13px] text-slate-400">
            {internals.architectureSummary}
          </p>
        </div>
        {internals.hasOpenCaseView && (
          <button
            type="button"
            onClick={() => onToggleOpenCase(!openCaseActive)}
            className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              openCaseActive
                ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                : 'border border-sky-400/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
            }`}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            {openCaseActive
              ? (isBn ? 'X-Ray ঢাকনা বন্ধ করুন' : 'Close X-Ray Lid')
              : (isBn ? 'ওপেন-কেস ৩ডি X-Ray' : 'Open-Case 3D X-Ray')}
          </button>
        )}
      </div>

      {/* Interactive Explode, Assembly Stepper, Synced Parts List & BOM Export */}
      <ExplodeAssemblyPanel device={device} />

      {/* Hardware Block Diagram SVG */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-200">
            {isBn ? 'হার্ডওয়্যার সাবসিস্টেম ব্লক ডায়াগ্রাম' : 'Hardware Subsystem Block Diagram'}
          </h3>
          <span className="font-mono text-[13px] text-slate-400">
            {isBn ? 'অপ্রকাশিত চিপ আলাদাভাবে চিহ্নিত' : 'Undocumented silicon marked explicitly'}
          </span>
        </div>

        <div className="overflow-hidden rounded-md border border-white/10 bg-[#070d18] p-2.5">
          <svg
            viewBox="0 0 436 186"
            className="w-full h-auto"
            role="img"
            aria-label={`Hardware subsystem block diagram for ${device.name}`}
          >
            {/* Connections */}
            <line x1="98" y1="52" x2="152" y2="52" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 2" />
            <line x1="98" y1="128" x2="152" y2="104" stroke="#38bdf8" strokeWidth="1.2" strokeDasharray="3 2" />
            <line x1="284" y1="52" x2="328" y2="52" stroke="#22c55e" strokeWidth="1.5" />
            <line x1="284" y1="128" x2="328" y2="128" stroke="#22d3ee" strokeWidth="1.5" />
            <line x1="218" y1="84" x2="218" y2="106" stroke="#f59e0b" strokeWidth="1.2" />

            {/* Top Left: Flash */}
            <rect
              x="8"
              y="24"
              width="90"
              height="54"
              rx="4"
              fill="#0d1726"
              stroke={flash?.documented ? '#38bdf8' : '#64748b'}
              strokeDasharray={flash?.documented ? undefined : '3 2'}
            />
            <text x="53" y="43" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="600">
              Flash Storage
            </text>
            <text x="53" y="59" textAnchor="middle" fill={flash?.documented ? '#7dd3fc' : '#fbbf24'} fontSize="7" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {fmtSvgValue(flash, 'Not documented', 16)}
            </text>

            {/* Bottom Left: RAM */}
            <rect
              x="8"
              y="102"
              width="90"
              height="54"
              rx="4"
              fill="#0d1726"
              stroke={ram?.documented ? '#38bdf8' : '#64748b'}
              strokeDasharray={ram?.documented ? undefined : '3 2'}
            />
            <text x="53" y="121" textAnchor="middle" fill="#cbd5e1" fontSize="8.5" fontWeight="600">
              System RAM
            </text>
            <text x="53" y="137" textAnchor="middle" fill={ram?.documented ? '#7dd3fc' : '#fbbf24'} fontSize="7" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {fmtSvgValue(ram, 'Not documented', 16)}
            </text>

            {/* Center Top: CPU / SoC */}
            <rect
              x="152"
              y="20"
              width="132"
              height="64"
              rx="5"
              fill="#101f33"
              stroke={cpu?.documented ? '#22d3ee' : '#f59e0b'}
              strokeWidth="1.2"
              strokeDasharray={cpu?.documented ? undefined : '4 2'}
            />
            <text x="218" y="41" textAnchor="middle" fill="#f1f5f9" fontSize="9.5" fontWeight="700">
              CPU / Control SoC
            </text>
            <text x="218" y="58" textAnchor="middle" fill={cpu?.documented ? '#67e8f9' : '#fbbf24'} fontSize="7.2" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {fmtSvgValue(cpu, 'Not documented', 24)}
            </text>

            {/* Center Bottom: Switch / ASIC */}
            <rect
              x="152"
              y="106"
              width="132"
              height="56"
              rx="5"
              fill="#101f33"
              stroke={sw?.documented ? '#38bdf8' : '#64748b'}
              strokeDasharray={sw?.documented ? undefined : '4 2'}
            />
            <text x="218" y="127" textAnchor="middle" fill="#f1f5f9" fontSize="9" fontWeight="700">
              Switch / Forwarding ASIC
            </text>
            <text x="218" y="144" textAnchor="middle" fill={sw?.documented ? '#7dd3fc' : '#fbbf24'} fontSize="7" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {fmtSvgValue(sw, 'Not documented', 24)}
            </text>

            {/* Right Top: PSU & Thermal */}
            <rect x="328" y="20" width="100" height="64" rx="4" fill="#0d1726" stroke="#f59e0b" />
            <text x="378" y="39" textAnchor="middle" fill="#fde68a" fontSize="8.5" fontWeight="600">
              Power &amp; Thermal
            </text>
            <text x="378" y="55" textAnchor="middle" fill="#e2e8f0" fontSize="7" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {fmtSvgValue(psu, `${device.powerW} W`, 18)}
            </text>
            <text x="378" y="70" textAnchor="middle" fill={fans?.documented ? '#94a3b8' : '#fbbf24'} fontSize="6.6" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {fmtSvgValue(fans, 'Cooling', 18)}
            </text>

            {/* Right Bottom: PHYs & Front Panel Ports */}
            <rect x="328" y="106" width="100" height="56" rx="4" fill="#0d1726" stroke="#22c55e" />
            <text x="378" y="125" textAnchor="middle" fill="#86efac" fontSize="8.5" fontWeight="600">
              PHYs &amp; I/O Cages
            </text>
            <text x="378" y="142" textAnchor="middle" fill="#e2e8f0" fontSize="7" fontFamily="JetBrains Mono, ui-monospace, monospace">
              {`${device.ports.length} ports · ${device.slots.length} cages`}
            </text>
          </svg>
        </div>
      </div>

      {/* Documented Subsystems Table */}
      <div className="space-y-2">
        <h3 className="font-semibold text-slate-200">
          {isBn ? 'সাবসিস্টেম ডকুমেন্টেশন যাচাই' : 'Subsystem Documentation Audit'}
        </h3>
        <div className="divide-y divide-white/10 rounded-md border border-white/10 bg-[#0b1018]">
          {internals.blocks.map((block) => (
            <div key={block.id} className="p-3 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-100">{block.title}</span>
                <SourceBadge provenance={block.provenance} compact />
              </div>
              <div
                className={`font-mono text-[13px] ${
                  block.documented ? 'text-cyan-300' : 'text-amber-300'
                }`}
              >
                {block.value}
              </div>
              <p className="text-[13px] text-slate-400 leading-relaxed">
                <GlossaryText text={block.role} maxHighlights={3} />
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Mechanical / 3D Sub-Assemblies List */}
      {device.parts && device.parts.length > 0 && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 font-semibold text-slate-200">
            <Layers className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            {isBn
              ? `৩ডি অভ্যন্তরীণ মেকানিক্যাল অংশ (${n(device.parts.length)})`
              : `3D Internal Mechanical Assemblies (${device.parts.length})`}
          </h3>
          <ul className="divide-y divide-white/10 rounded-md border border-white/10 bg-[#0b1018]">
            {device.parts.map((part) => (
              <li key={part.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <div>
                  <div className="font-medium text-slate-100">{part.label}</div>
                  <div className="text-[13px] text-slate-400">{part.role}</div>
                </div>
                <span className="font-mono text-[13px] text-slate-400 shrink-0 tabular-nums">
                  {n(part.size[0])}×{n(part.size[1])}×{n(part.size[2])} mm
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

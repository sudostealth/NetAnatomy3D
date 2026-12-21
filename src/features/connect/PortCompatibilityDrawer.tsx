import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CheckCircle2, Cable, Cpu, Server, X, XCircle } from 'lucide-react';
import type { DeviceData } from '../../data/schemas';
import { getCables, getDevices, getModules } from '../../data/loader';
import {
  scanCompatibleTargets,
  type SourceSelection,
} from '../../engine/portCompatibilityScanner';

interface PortCompatibilityDrawerProps {
  open: boolean;
  onClose: () => void;
  sourceDevice: DeviceData;
  source: SourceSelection;
  onLoadPairInConnectLab?: (params: {
    targetDeviceId: string;
    targetKind: 'port' | 'slot';
    targetId: string;
    moduleId?: string;
    cableId?: string;
  }) => void;
}

type FilterTab = 'compatible' | 'warnings' | 'cables' | 'modules' | 'incompatible';

export function PortCompatibilityDrawer({
  open,
  onClose,
  sourceDevice,
  source,
  onLoadPairInConnectLab,
}: PortCompatibilityDrawerProps) {
  const [tab, setTab] = useState<FilterTab>('compatible');
  const [search, setSearch] = useState('');

  const devices = getDevices();
  const cables = getCables();
  const modules = getModules();

  const report = useMemo(
    () => scanCompatibleTargets(sourceDevice, source, devices, cables, modules),
    [sourceDevice, source, devices, cables, modules],
  );

  if (!open) return null;

  const q = search.trim().toLowerCase();

  const filteredCompatible = report.compatibleDevices.filter(
    (item) =>
      !q ||
      item.deviceName.toLowerCase().includes(q) ||
      item.deviceBrand.toLowerCase().includes(q) ||
      item.targetLabel.toLowerCase().includes(q),
  );
  const filteredWarnings = report.warningDevices.filter(
    (item) =>
      !q ||
      item.deviceName.toLowerCase().includes(q) ||
      item.deviceBrand.toLowerCase().includes(q) ||
      item.targetLabel.toLowerCase().includes(q),
  );
  const filteredIncompatible = report.incompatibleDevices.filter(
    (item) =>
      !q ||
      item.deviceName.toLowerCase().includes(q) ||
      item.deviceBrand.toLowerCase().includes(q) ||
      item.targetLabel.toLowerCase().includes(q) ||
      item.result.reason.toLowerCase().includes(q),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="Port compatibility analyzer"
    >
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-white/15 bg-[#0c1119] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div className="space-y-1">
            <div className="text-[13px] font-mono tracking-wider text-sky-400">
              Compatibility Analyzer
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              What can connect to {report.sourceLabel}?
            </h2>
            <p className="text-xs text-slate-400">
              Tested across {devices.length} hardware models, {cables.length} cable assemblies, and{' '}
              {modules.length} optical transceivers.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close compatibility analyzer"
            className="rounded-md border border-white/10 bg-[#121925] p-2 text-slate-300 hover:bg-[#192233] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Summary & Search */}
        <div className="border-b border-white/10 bg-[#0f151f] px-6 py-3 space-y-3">
          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {report.compatibleDevices.length} Compatible Ports
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              {report.warningDevices.length} Conditional / Adapter
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="inline-flex items-center gap-1.5 text-sky-300 font-medium">
              <Cable className="h-3.5 w-3.5" aria-hidden="true" />
              {report.compatibleCables.length} Matching Cables
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="inline-flex items-center gap-1.5 text-red-300 font-medium">
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {report.incompatibleDevices.length} Incompatible
            </span>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex flex-wrap gap-1 rounded-md bg-[#0a0e14] p-1 border border-white/10">
              {(
                [
                  { id: 'compatible', label: `Compatible (${report.compatibleDevices.length})` },
                  { id: 'warnings', label: `Adapters (${report.warningDevices.length})` },
                  { id: 'cables', label: `Cables (${report.compatibleCables.length})` },
                  ...(source.kind === 'slot'
                    ? [{ id: 'modules' as const, label: `Optics (${report.compatibleModules.length})` }]
                    : []),
                  { id: 'incompatible', label: `Incompatible (${report.incompatibleDevices.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    tab === t.id
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter brand, model, or reason..."
              aria-label="Filter compatibility results"
              className="flex-1 rounded-md border border-white/15 bg-[#0a0e14] px-3 py-1.5 text-xs text-slate-100 placeholder:text-[var(--text-muted)] focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {!report.sourceEndpoint && source.kind === 'slot' && tab !== 'modules' && (
            <div className="rounded-md border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-1">
              <div className="font-semibold">Empty Transceiver Cage Selected</div>
              <p>
                {source.slot.label} has no SFP/PON module inserted yet. Switch to the Optics tab to
                see supported transceivers, or insert a module first.
              </p>
            </div>
          )}

          {tab === 'compatible' &&
            (filteredCompatible.length === 0 ? (
              <p className="text-xs text-slate-400">No direct clean matches found for this filter.</p>
            ) : (
              filteredCompatible.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-emerald-500/30 bg-[#111822] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Server className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span className="">{item.deviceBrand}</span>
                        <span>·</span>
                        <span>{item.deviceCategory}</span>
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-100">
                        {item.deviceName}
                      </h3>
                      <p className="font-mono text-xs text-emerald-300">{item.targetLabel}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to={`/device/${item.deviceId}`}
                        onClick={onClose}
                        className="rounded border border-white/15 bg-[#161f2c] px-2.5 py-1 text-[13px] font-medium text-slate-200 hover:bg-[#1e2a3b]"
                      >
                        Inspect
                      </Link>
                      {onLoadPairInConnectLab && (
                        <button
                          type="button"
                          onClick={() => {
                            onLoadPairInConnectLab({
                              targetDeviceId: item.deviceId,
                              targetKind: item.targetKind,
                              targetId: item.targetId,
                              moduleId: item.module?.id,
                            });
                            onClose();
                          }}
                          className="rounded bg-sky-500 px-2.5 py-1 text-[13px] font-semibold text-slate-950 hover:bg-sky-400"
                        >
                          Test in 3D
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-300">{item.result.reason}</p>
                  {item.viaSplitterNote && (
                    <p className="font-mono text-[13px] text-sky-300">{item.viaSplitterNote}</p>
                  )}
                </div>
              ))
            ))}

          {tab === 'warnings' &&
            (filteredWarnings.length === 0 ? (
              <p className="text-xs text-slate-400">No conditional/adapter warnings matched.</p>
            ) : (
              filteredWarnings.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-amber-500/35 bg-[#14171f] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-amber-300 font-medium">
                        {item.deviceName} · {item.targetLabel}
                      </div>
                      <p className="mt-1 text-xs text-slate-200">{item.result.reason}</p>
                    </div>
                    {onLoadPairInConnectLab && (
                      <button
                        type="button"
                        onClick={() => {
                          onLoadPairInConnectLab({
                            targetDeviceId: item.deviceId,
                            targetKind: item.targetKind,
                            targetId: item.targetId,
                            moduleId: item.module?.id,
                          });
                          onClose();
                        }}
                        className="shrink-0 rounded border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[13px] font-medium text-amber-200 hover:bg-amber-500/25"
                      >
                        Test in 3D
                      </button>
                    )}
                  </div>
                  <p className="text-[13px] text-slate-400">{item.result.whyItMatters}</p>
                  <p className="text-xs text-sky-300">Fix: {item.result.fix}</p>
                </div>
              ))
            ))}

          {tab === 'cables' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-emerald-300">
                  Compatible Cables ({report.compatibleCables.length})
                </h3>
                {report.compatibleCables.map(({ cable, result }) => (
                  <div
                    key={cable.id}
                    className="rounded-lg border border-emerald-500/30 bg-[#111822] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{cable.name}</span>
                      <span className="font-mono text-[13px] text-emerald-300">
                        {cable.connectorA} ↔ {cable.connectorB} · {cable.jacketColor}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{result.reason}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <h3 className="text-xs font-semibold text-red-300">
                  Incompatible / Caution Cables ({report.incompatibleCables.length})
                </h3>
                {report.incompatibleCables.map(({ cable, result }) => (
                  <div
                    key={cable.id}
                    className="rounded-lg border border-white/10 bg-[#10141c] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200">{cable.name}</span>
                      <span className="font-mono text-[13px] text-amber-300">
                        {result.severity.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{result.reason}</p>
                    <p className="text-xs text-sky-300">Fix: {result.fix}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'modules' && source.kind === 'slot' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                  Accepted Transceivers ({report.compatibleModules.length})
                </h3>
                {report.compatibleModules.map(({ module, reason }) => (
                  <div
                    key={module.id}
                    className="rounded-lg border border-emerald-500/30 bg-[#111822] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">{module.name}</span>
                      <span className="font-mono text-[13px] text-emerald-300">
                        {module.type} · {module.speed}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{reason}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <h3 className="text-xs font-semibold text-red-300">
                  Incompatible Transceivers ({report.incompatibleModules.length})
                </h3>
                {report.incompatibleModules.map(({ module, reason, fix }) => (
                  <div
                    key={module.id}
                    className="rounded-lg border border-red-500/25 bg-[#12131a] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-200">{module.name}</span>
                      <span className="font-mono text-[13px] text-red-300">{module.type}</span>
                    </div>
                    <p className="text-xs text-slate-300">{reason}</p>
                    <p className="text-xs text-sky-300">Fix: {fix}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'incompatible' &&
            (filteredIncompatible.length === 0 ? (
              <p className="text-xs text-slate-400">No incompatible endpoints matched your search.</p>
            ) : (
              filteredIncompatible.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-red-500/25 bg-[#12141c] p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      {item.deviceName} · {item.targetLabel}
                    </span>
                    <span className="font-mono text-[13px] text-red-300">INCOMPATIBLE</span>
                  </div>
                  <p className="text-xs text-red-200/90">{item.result.reason}</p>
                  <p className="text-[13px] text-slate-400">{item.result.whyItMatters}</p>
                  <p className="text-xs text-sky-300">Fix: {item.result.fix}</p>
                </div>
              ))
            ))}
        </div>
      </div>
    </div>
  );
}

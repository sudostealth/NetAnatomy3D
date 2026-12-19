import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Activity, AlertTriangle, CheckCircle2, Network, XCircle } from 'lucide-react';
import type {
  CableData,
  DeviceData,
  ModuleData,
  PortData,
  SlotData,
} from '../../data/schemas';
import type { CompatibilityResult } from '../../engine/compatibility';
import {
  scanCompatibleTargets,
  type SourceSelection,
} from '../../engine/portCompatibilityScanner';
import { powerBudget, type PonClass } from '../../engine/powerBudget';
import { SourceBadge } from '../../ui/SourceBadge';
import { typicalProvenance } from '../../engine/devicePhaseU3';

interface ConnectPowerPanelProps {
  device: DeviceData;
  allDevices: DeviceData[];
  allCables: CableData[];
  allModules: ModuleData[];
  portA: PortData | undefined;
  targetDevice: DeviceData;
  portB: PortData | undefined;
  cableId: string;
  connectResult: CompatibilityResult;
  onChangePortA: (id: string) => void;
  onChangeTargetDevice: (id: string) => void;
  onChangePortB: (id: string) => void;
  onChangeCable: (id: string) => void;
  onOpenAnalyzer: (source?: SourceSelection) => void;
}

const SPLITTER_OPTIONS = [
  { label: 'No Splitter (P2P / Direct)', lossDb: 0 },
  { label: '1:2 PLC (~3.6 dB)', lossDb: 3.6 },
  { label: '1:4 PLC (~7.2 dB)', lossDb: 7.2 },
  { label: '1:8 PLC (~10.5 dB)', lossDb: 10.5 },
  { label: '1:16 PLC (~13.8 dB)', lossDb: 13.8 },
  { label: '1:32 PLC (~17.1 dB)', lossDb: 17.1 },
  { label: '1:64 PLC (~20.5 dB)', lossDb: 20.5 },
] as const;

export function ConnectPowerPanel({
  device,
  allDevices,
  allCables,
  allModules,
  portA,
  targetDevice,
  portB,
  cableId,
  connectResult,
  onChangePortA,
  onChangeTargetDevice,
  onChangePortB,
  onChangeCable,
  onOpenAnalyzer,
}: ConnectPowerPanelProps) {
  // 1. Inline "What plugs into this port?" selection
  const endpointOptions = useMemo(() => {
    const items: Array<{ key: string; label: string; source: SourceSelection }> = [];
    device.ports.forEach((p) => {
      items.push({
        key: `port:${p.id}`,
        label: `${p.label} (${p.type})`,
        source: { kind: 'port', port: p },
      });
    });
    device.slots.forEach((s) => {
      const defMod =
        allModules.find((m) => m.id === s.defaultModuleId) ??
        allModules.find((m) => s.acceptedModuleTypes.includes(m.type));
      items.push({
        key: `slot:${s.id}`,
        label: `${s.label}${defMod ? ` [${defMod.name}]` : ''}`,
        source: { kind: 'slot', slot: s, module: defMod },
      });
    });
    return items;
  }, [allModules, device.ports, device.slots]);

  const [selectedEndpointKey, setSelectedEndpointKey] = useState<string>(
    endpointOptions[0]?.key ?? '',
  );
  const activeEndpoint =
    endpointOptions.find((e) => e.key === selectedEndpointKey) ?? endpointOptions[0];

  const scanReport = useMemo(() => {
    if (!activeEndpoint) return null;
    return scanCompatibleTargets(
      device,
      activeEndpoint.source,
      allDevices,
      allCables,
      allModules,
    );
  }, [activeEndpoint, allCables, allDevices, allModules, device]);

  // 2. Optical Power-Budget Calculator State
  const isPonDevice = device.category === 'olt' || device.category === 'onu' || device.category === 'splitter';
  const [ponClass, setPonClass] = useState<PonClass>(isPonDevice ? 'B+' : 'N/A');
  const [txPowerDbm, setTxPowerDbm] = useState<number>(isPonDevice ? 3.0 : -2.0);
  const [rxSensDbm, setRxSensDbm] = useState<number>(isPonDevice ? -27 : -14.4);
  const [overloadDbm, setOverloadDbm] = useState<number>(isPonDevice ? -8 : -1);
  const [wavelengthNm, setWavelengthNm] = useState<1310 | 1490 | 1550 | 850>(
    isPonDevice ? 1490 : 1310,
  );
  const [fiberLengthKm, setFiberLengthKm] = useState<number>(isPonDevice ? 3.5 : 1.2);
  const [splitterLossDb, setSplitterLossDb] = useState<number>(isPonDevice ? 17.1 : 0);
  const [connectorCount, setConnectorCount] = useState<number>(4);
  const [spliceCount, setSpliceCount] = useState<number>(4);
  const [apcUpcMixPenalty, setApcUpcMixPenalty] = useState<boolean>(false);
  const [dirtyFerrulePenalty, setDirtyFerrulePenalty] = useState<boolean>(false);

  const budget = useMemo(
    () =>
      powerBudget({
        txPowerDbm,
        rxSensitivityDbm: rxSensDbm,
        overloadDbm,
        fiberLengthKm,
        wavelengthNm,
        splitterLossDb,
        connectorCount,
        spliceCount,
        extraPenaltyDb: (apcUpcMixPenalty ? 4.5 : 0) + (dirtyFerrulePenalty ? 3.0 : 0),
        ponClass,
        isPonLink: ponClass !== 'N/A' || splitterLossDb > 0,
      }),
    [
      apcUpcMixPenalty,
      connectorCount,
      dirtyFerrulePenalty,
      fiberLengthKm,
      overloadDbm,
      ponClass,
      rxSensDbm,
      spliceCount,
      splitterLossDb,
      txPowerDbm,
      wavelengthNm,
    ],
  );

  // 3. Wavelength & Cable Picker
  const [pickerMedium, setPickerMedium] = useState<'smf' | 'mmf' | 'copper' | 'dac'>('smf');
  const [pickerTopology, setPickerTopology] = useState<'duplex' | 'bidi' | 'pon'>('bidi');

  const recommendedCables = useMemo(
    () => allCables.filter((c) => c.medium === pickerMedium),
    [allCables, pickerMedium],
  );

  return (
    <div className="space-y-6 text-xs">
      {/* A. "What plugs into this port?" with explicit reasons */}
      <div className="space-y-3 rounded-md border border-white/10 bg-[#0b1018] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-100">What Plugs Into This Port?</h2>
            <p className="text-[11px] text-slate-400">
              Live compatibility audit across catalog devices and cables with reasons.
            </p>
          </div>
          {activeEndpoint && (
            <button
              type="button"
              onClick={() => onOpenAnalyzer(activeEndpoint.source)}
              className="inline-flex items-center gap-1 rounded border border-sky-400/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
            >
              <Network className="h-3 w-3" aria-hidden="true" />
              Full Matrix
            </button>
          )}
        </div>

        <select
          aria-label="Inspect port or cage compatibility"
          value={activeEndpoint?.key ?? ''}
          onChange={(e) => setSelectedEndpointKey(e.target.value)}
          className="w-full rounded border border-white/15 bg-[#070b13] px-2.5 py-1.5 text-slate-100"
        >
          {endpointOptions.map((opt) => (
            <option key={opt.key} value={opt.key}>
              {opt.label}
            </option>
          ))}
        </select>

        {scanReport && (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {scanReport.compatibleDevices.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2 rounded border border-emerald-500/25 bg-emerald-500/5 p-2 text-[11px]"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                <div>
                  <div className="font-medium text-slate-100">
                    {item.deviceName} · <span className="text-emerald-300">{item.targetLabel}</span>
                  </div>
                  <div className="text-slate-400">{item.result.reason}</div>
                </div>
              </div>
            ))}
            {scanReport.warningDevices.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2 rounded border border-amber-500/30 bg-amber-500/5 p-2 text-[11px]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                <div>
                  <div className="font-medium text-slate-100">
                    {item.deviceName} · <span className="text-amber-300">{item.targetLabel}</span>
                  </div>
                  <div className="text-slate-300">{item.result.reason}</div>
                </div>
              </div>
            ))}
            {scanReport.incompatibleDevices.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2 rounded border border-white/10 bg-[#070b13] p-2 text-[11px]"
              >
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
                <div>
                  <div className="font-medium text-slate-300">
                    {item.deviceName} · {item.targetLabel}
                  </div>
                  <div className="text-slate-500">{item.result.reason}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* B. Optical Power-Budget Calculator */}
      <div className="space-y-3 rounded-md border border-white/10 bg-[#0b1018] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-semibold text-slate-100">
            <Activity className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
            Optical Power-Budget Calculator
          </h2>
          <SourceBadge
            provenance={typicalProvenance('ITU-T G.984 & TIA/EIA-568 optical budget math.')}
            compact
          />
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="text-slate-400">Link Profile Preset</span>
            <select
              value={ponClass === 'N/A' ? 'p2p-lr' : ponClass}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'B+') {
                  setPonClass('B+');
                  setTxPowerDbm(3.0);
                  setRxSensDbm(-27);
                  setOverloadDbm(-8);
                  setWavelengthNm(1490);
                  if (splitterLossDb === 0) setSplitterLossDb(17.1);
                } else if (v === 'C+') {
                  setPonClass('C+');
                  setTxPowerDbm(5.0);
                  setRxSensDbm(-32);
                  setOverloadDbm(-12);
                  setWavelengthNm(1490);
                  if (splitterLossDb === 0) setSplitterLossDb(20.5);
                } else {
                  setPonClass('N/A');
                  setTxPowerDbm(-2.0);
                  setRxSensDbm(-14.4);
                  setOverloadDbm(-1);
                  setWavelengthNm(1310);
                  setSplitterLossDb(0);
                }
              }}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2 py-1.5 text-slate-100"
            >
              <option value="B+">GPON Class B+ (+3 dBm / -27 dBm)</option>
              <option value="C+">GPON Class C+ (+5 dBm / -32 dBm)</option>
              <option value="p2p-lr">10G-LR / 1G-LX P2P (-2 dBm / -14.4 dBm)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-400">Splitter Ratio</span>
            <select
              value={splitterLossDb}
              onChange={(e) => setSplitterLossDb(Number(e.target.value))}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2 py-1.5 text-slate-100"
            >
              {SPLITTER_OPTIONS.map((sp) => (
                <option key={sp.label} value={sp.lossDb}>
                  {sp.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-400">Wavelength (dB/km loss)</span>
            <select
              value={wavelengthNm}
              onChange={(e) => setWavelengthNm(Number(e.target.value) as 1310 | 1490 | 1550 | 850)}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2 py-1.5 text-slate-100"
            >
              <option value={1490}>1490 nm GPON DS (0.25 dB/km)</option>
              <option value={1310}>1310 nm US / LR (0.35 dB/km)</option>
              <option value={1550}>1550 nm Video / BiDi (0.22 dB/km)</option>
              <option value={850}>850 nm MMF SR (3.0 dB/km)</option>
            </select>
          </label>

          <label className="space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Fiber Distance</span>
              <span className="font-mono text-cyan-300 tabular-nums">{fiberLengthKm} km</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={22}
              step={0.1}
              value={fiberLengthKm}
              onChange={(e) => setFiberLengthKm(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <label className="inline-flex items-center gap-1.5">
            <span>Connectors:</span>
            <input
              type="number"
              min={0}
              max={16}
              value={connectorCount}
              onChange={(e) => setConnectorCount(Math.max(0, Number(e.target.value)))}
              className="w-12 rounded border border-white/15 bg-[#070b13] px-1.5 py-0.5 font-mono text-slate-100"
            />
          </label>
          <label className="inline-flex items-center gap-1.5">
            <span>Splices:</span>
            <input
              type="number"
              min={0}
              max={32}
              value={spliceCount}
              onChange={(e) => setSpliceCount(Math.max(0, Number(e.target.value)))}
              className="w-12 rounded border border-white/15 bg-[#070b13] px-1.5 py-0.5 font-mono text-slate-100"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={apcUpcMixPenalty}
              onChange={(e) => setApcUpcMixPenalty(e.target.checked)}
              className="accent-amber-400"
            />
            <span>APC/UPC Mix (+4.5 dB)</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={dirtyFerrulePenalty}
              onChange={(e) => setDirtyFerrulePenalty(e.target.checked)}
              className="accent-amber-400"
            />
            <span>Dirty Ferrule (+3 dB)</span>
          </label>
        </div>

        {/* Budget Output Readout */}
        <div
          className={`rounded border p-3 space-y-1.5 ${
            budget.status === 'PASS'
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : budget.status === 'WARN'
                ? 'border-amber-500/40 bg-amber-500/10'
                : 'border-red-500/40 bg-red-500/10'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
            <span className="font-semibold text-slate-100">
              [{budget.status}] Estimated Rx: {budget.rxDbm} dBm
            </span>
            <span className="text-[11px] text-slate-200 tabular-nums">
              Total Loss: {budget.totalLossDb} dB · Margin: {budget.marginDb} dB
            </span>
          </div>
          <p className="text-[11px] text-slate-200">{budget.reason}</p>
          <p className="text-[11px] text-slate-300">Fix: {budget.fix}</p>
        </div>
      </div>

      {/* C. Wavelength & Cable Picker */}
      <div className="space-y-3 rounded-md border border-white/10 bg-[#0b1018] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-100">Wavelength &amp; Cable Picker</h2>
          <div className="flex gap-1">
            {(['smf', 'mmf', 'copper', 'dac'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPickerMedium(m)}
                className={`rounded px-2 py-0.5 font-mono text-[10px] uppercase transition-colors ${
                  pickerMedium === m
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'border border-white/10 bg-[#121822] text-slate-300 hover:border-white/25'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {pickerMedium === 'smf' && (
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'bidi', label: 'BiDi 1-Fiber (1310↔1550 nm)' },
                { id: 'pon', label: 'GPON FTTH (1490/1310 nm · SC/APC)' },
                { id: 'duplex', label: '2-Fiber Duplex LC (1310 nm)' },
              ] as const
            ).map((top) => (
              <button
                key={top.id}
                type="button"
                onClick={() => setPickerTopology(top.id)}
                className={`rounded px-2 py-1 text-[10.5px] transition-colors ${
                  pickerTopology === top.id
                    ? 'border border-violet-400/60 bg-violet-500/20 text-violet-200'
                    : 'border border-white/10 bg-[#121822] text-slate-400'
                }`}
              >
                {top.label}
              </button>
            ))}
          </div>
        )}

        <div className="rounded border border-white/10 bg-[#070b13] p-2.5 text-[11px] text-slate-300 space-y-1">
          {pickerMedium === 'smf' && (
            <p>
              Recommended: <span className="text-yellow-300 font-semibold">Yellow OS2 / G.657A2 Single-Mode (9/125 µm)</span>.{' '}
              {pickerTopology === 'pon'
                ? 'Use green SC/APC (8°) ferrules at splitter & ONU so return loss stays > 60 dB.'
                : pickerTopology === 'bidi'
                  ? 'Single strand requires mirrored Tx/Rx modules (1310/1550 ↔ 1550/1310) on blue UPC ferrules.'
                  : 'Standard 2-fiber LC/UPC-to-LC/UPC duplex cord handles 1G-LX and 10G-LR up to 10–40 km.'}
            </p>
          )}
          {pickerMedium === 'mmf' && (
            <p>
              Recommended: <span className="text-cyan-300 font-semibold">Aqua OM3/OM4 Multi-Mode (50/125 µm)</span> @ 850 nm with LC/UPC duplex connectors (up to 300–400 m at 10G). Never mix with Single-Mode LR optics.
            </p>
          )}
          {pickerMedium === 'copper' && (
            <p>
              Recommended: <span className="text-slate-100 font-semibold">Cat6 / Cat6a 23 AWG Copper UTP</span> terminated T568B on both RJ45 ends (1G up to 100 m; 10GBASE-T up to 55–100 m).
            </p>
          )}
          {pickerMedium === 'dac' && (
            <p>
              Recommended: <span className="text-slate-100 font-semibold">Passive SFP+/SFP28 Twinax DAC</span> (0.5 m – 3 m) for top-of-rack router-to-switch uplinks with ultra-low latency and &lt; 0.2 W heat.
            </p>
          )}
        </div>

        {recommendedCables.length > 0 && (
          <ul className="divide-y divide-white/10 rounded border border-white/10 bg-[#070b13]">
            {recommendedCables.slice(0, 4).map((cab) => (
              <li key={cab.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px]">
                <span className="text-slate-200">{cab.name}</span>
                <span className="font-mono text-[10px] text-slate-400">
                  {cab.connectorA} ↔ {cab.connectorB} · {cab.jacketColor}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* D. Quick Pair-to-Pair Tester + 3D Drag Lab */}
      <div className="space-y-3 rounded-md border border-white/10 bg-[#0b1018] p-3.5">
        <h2 className="font-semibold text-slate-100">Peer Device Link Verification</h2>
        <div className="space-y-2.5 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-400">Source Port ({device.model})</span>
            <select
              value={portA?.id ?? ''}
              onChange={(e) => onChangePortA(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2.5 py-1.5 text-slate-100"
            >
              {device.ports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.type})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Target Device</span>
            <select
              value={targetDevice.id}
              onChange={(e) => onChangeTargetDevice(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2.5 py-1.5 text-slate-100"
            >
              {allDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Target Port</span>
            <select
              value={portB?.id ?? ''}
              onChange={(e) => onChangePortB(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2.5 py-1.5 text-slate-100"
            >
              {targetDevice.ports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.type})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-slate-400">Patch Cable (Optional)</span>
            <select
              value={cableId}
              onChange={(e) => onChangeCable(e.target.value)}
              className="w-full rounded border border-white/15 bg-[#070b13] px-2.5 py-1.5 text-slate-100"
            >
              <option value="">Direct / No cable selected</option>
              {allCables.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div
          className={`rounded-md border p-3 text-xs space-y-1 ${
            connectResult.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
          }`}
        >
          <div className="font-semibold">
            {connectResult.ok ? 'Compatible Link' : 'Incompatible Connection'}
          </div>
          <p className="leading-relaxed">{connectResult.reason}</p>
          {connectResult.fixSuggestion && (
            <p className="text-slate-200">Fix: {connectResult.fixSuggestion}</p>
          )}
        </div>

        <Link
          to={`/connect?deviceA=${encodeURIComponent(device.id)}&deviceB=${encodeURIComponent(targetDevice.id)}`}
          className="inline-flex w-full items-center justify-center rounded-md bg-sky-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400"
        >
          Open in 3D Drag-to-Connect Lab
        </Link>
      </div>
    </div>
  );
}

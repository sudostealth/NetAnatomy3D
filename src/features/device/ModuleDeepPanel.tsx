import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { DeviceData, ModuleData } from '../../data/schemas';
import { prefersReducedMotion } from '../../three/glSupport';

interface ModuleDeepPanelProps {
  module: ModuleData;
  allDevices: DeviceData[];
  currentDeviceId?: string;
}

function buildReachChartData(mod: ModuleData) {
  const isCopper = mod.medium === 'copper';
  const isMmf = mod.medium === 'mmf';
  const isPon = Boolean(mod.ponClass && mod.ponClass !== 'N/A');

  if (isCopper) {
    return [
      { fiber: 'Cat6a UTP', km: 0.1, supported: true },
      { fiber: 'DAC Twinax', km: 0.005, supported: mod.speedGbps >= 10 },
      { fiber: 'OM4 MMF', km: 0, supported: false },
      { fiber: 'OS2 SMF', km: 0, supported: false },
    ];
  }

  if (isMmf) {
    const om4Km = mod.speedGbps >= 10 ? 0.4 : 0.55;
    const om3Km = mod.speedGbps >= 10 ? 0.3 : 0.55;
    const om1Km = mod.speedGbps >= 10 ? 0.03 : 0.275;
    return [
      { fiber: 'OM4 (50µm)', km: om4Km, supported: true },
      { fiber: 'OM3 (50µm)', km: om3Km, supported: true },
      { fiber: 'OM1 (62.5µm)', km: om1Km, supported: true },
      { fiber: 'OS2 SMF', km: 0, supported: false },
    ];
  }

  return [
    { fiber: 'OS2 (G.652D)', km: mod.reachKm, supported: true },
    { fiber: 'G.657A2 Drop', km: isPon ? mod.reachKm : Number((mod.reachKm * 0.9).toFixed(1)), supported: true },
    { fiber: 'OM4 (Mode-Cond)', km: isPon ? 0 : 0.3, supported: !isPon },
    { fiber: 'Cat6a Copper', km: 0, supported: false },
  ];
}

function formatWavelength(val: number | number[] | undefined): string {
  if (val === undefined) return 'Copper / Baseband';
  if (Array.isArray(val)) return `${val.join(' / ')} nm`;
  return `${val} nm`;
}

export function ModuleDeepPanel({
  module: mod,
  allDevices,
  currentDeviceId,
}: ModuleDeepPanelProps) {
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const [simulatedLossDb, setSimulatedLossDb] = useState<number>(
    mod.ponClass && mod.ponClass !== 'N/A' ? 19.5 : 4.5,
  );

  const reachData = useMemo(() => buildReachChartData(mod), [mod]);

  const hostMatrix = useMemo(() => {
    const accepted: Array<{ device: DeviceData; matchingSlots: string[] }> = [];
    const rejected: Array<{ device: DeviceData; reason: string }> = [];

    for (const dev of allDevices) {
      if (dev.id === 'test-calibration-cube') continue;
      const matchingSlots = dev.slots
        .filter((s) => s.acceptedModuleTypes.includes(mod.type))
        .map((s) => s.label);

      if (matchingSlots.length > 0) {
        accepted.push({ device: dev, matchingSlots });
      } else if (dev.slots.length > 0) {
        const slotTypes = Array.from(new Set(dev.slots.flatMap((s) => s.acceptedModuleTypes))).join(', ');
        rejected.push({
          device: dev,
          reason: `Cage accepts [${slotTypes}] — rejects ${mod.type}`,
        });
      }
    }
    return { accepted, rejected };
  }, [allDevices, mod.type]);

  const txTypical = mod.txPowerDbm ? (mod.txPowerDbm[0] + mod.txPowerDbm[1]) / 2 : 0;
  const rxSens = mod.rxSensitivityDbm ?? -18;
  const overload = mod.overloadDbm ?? -1;
  const estimatedRx = Number((txTypical - simulatedLossDb).toFixed(2));
  const rxHealthy = estimatedRx <= overload && estimatedRx >= rxSens + 3;
  const rxWarn = estimatedRx <= overload && estimatedRx >= rxSens && !rxHealthy;

  // Map -35 dBm .. 0 dBm onto 0% .. 100% gauge width
  const toGaugePct = (dbm: number) => Math.max(0, Math.min(100, ((dbm + 35) / 35) * 100));

  const txLabel = formatWavelength(mod.wavelengthTx);
  const rxLabel = formatWavelength(mod.wavelengthRx);

  return (
    <div className="space-y-5 rounded-lg border border-white/15 bg-[#0f1622] p-4 text-xs">
      {/* Header */}
      <div className="space-y-1 border-b border-white/10 pb-3">
        <div className="flex items-center justify-between gap-2 text-[13px] font-mono text-sky-300">
          <span>{mod.type} · {mod.standard}</span>
          <span className="tabular-nums">{mod.speed}</span>
        </div>
        <h3 className="font-display text-base font-semibold text-slate-100">{mod.name}</h3>
        <p className="leading-relaxed text-slate-300">{mod.whatIsIt}</p>
      </div>

      {/* Spec Table */}
      <dl className="divide-y divide-white/10 rounded border border-white/10 bg-[#0b1018]">
        <div className="flex justify-between px-3 py-1.5">
          <dt className="text-slate-400">Connector &amp; Polish</dt>
          <dd className="font-mono text-slate-100">{mod.connector} ({mod.polish})</dd>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <dt className="text-slate-400">Medium &amp; Max Reach</dt>
          <dd className="font-mono text-slate-100 tabular-nums">{mod.medium.toUpperCase()} · {mod.reachKm} km</dd>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <dt className="text-slate-400">Wavelength Tx / Rx</dt>
          <dd className="font-mono text-slate-100 tabular-nums">{txLabel} / {rxLabel}</dd>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <dt className="text-slate-400">Tx Launch Range</dt>
          <dd className="font-mono text-slate-100 tabular-nums">
            {mod.txPowerDbm ? `${mod.txPowerDbm[0]} to ${mod.txPowerDbm[1]} dBm` : 'Electrical'}
          </dd>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <dt className="text-slate-400">Rx Sensitivity / Overload</dt>
          <dd className="font-mono text-slate-100 tabular-nums">
            {mod.rxSensitivityDbm ?? '—'} dBm / {mod.overloadDbm ?? '—'} dBm
          </dd>
        </div>
        <div className="flex justify-between px-3 py-1.5">
          <dt className="text-slate-400">Operating Temp &amp; DDM</dt>
          <dd className="font-mono text-slate-100">{mod.temperatureRange} · DDM {mod.ddm ? 'Supported' : 'No'}</dd>
        </div>
      </dl>

      {/* Animated TX / RX Wavelength Diagram */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-200">TX / RX Optical Direction Diagram</h4>
          <span className="font-mono text-[13px] text-slate-400">
            {mod.bidi ? 'Single-Fiber WDM BiDi' : mod.medium === 'copper' ? 'Twisted-Pair Electrical' : '2-Fiber Duplex'}
          </span>
        </div>

        <div className="rounded border border-white/10 bg-[#0a0e14] p-3">
          <svg
            viewBox="0 0 360 110"
            className="w-full h-auto"
            role="img"
            aria-label={`Wavelength flow diagram for ${mod.name}`}
          >
            {/* Left Local Optic Box */}
            <rect x="8" y="16" width="76" height="78" rx="6" fill="#131c2a" stroke="#38bdf8" strokeWidth="1.2" />
            <text x="46" y="34" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="600">
              Local Optic
            </text>
            <text x="46" y="54" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
              TX: {txLabel}
            </text>
            <text x="46" y="76" textAnchor="middle" fill="#22c55e" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
              RX: {rxLabel}
            </text>

            {/* Right Remote Peer Box */}
            <rect x="276" y="16" width="76" height="78" rx="6" fill="#131c2a" stroke="#f59e0b" strokeWidth="1.2" />
            <text x="314" y="34" textAnchor="middle" fill="#e2e8f0" fontSize="10" fontWeight="600">
              Peer Optic
            </text>
            <text x="314" y="54" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
              RX: {txLabel}
            </text>
            <text x="314" y="76" textAnchor="middle" fill="#22c55e" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
              TX: {rxLabel}
            </text>

            {mod.bidi ? (
              <>
                {/* Single shared glass strand */}
                <line x1="84" y1="55" x2="276" y2="55" stroke="#eab308" strokeWidth="4" strokeOpacity="0.35" />
                <line x1="84" y1="48" x2="276" y2="48" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="5 4" />
                <line x1="276" y1="62" x2="84" y2="62" stroke="#22c55e" strokeWidth="1.5" strokeDasharray="5 4" />
                <text x="180" y="39" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  1× Single-Mode Strand (WDM Split)
                </text>
                {!reducedMotion && (
                  <>
                    <circle r="3.5" cy="48" fill="#38bdf8">
                      <animate attributeName="cx" from="92" to="268" dur="1.7s" repeatCount="indefinite" />
                    </circle>
                    <circle r="3.5" cy="62" fill="#22c55e">
                      <animate attributeName="cx" from="268" to="92" dur="1.7s" repeatCount="indefinite" />
                    </circle>
                  </>
                )}
              </>
            ) : (
              <>
                {/* Top Tx Fiber */}
                <line x1="84" y1="46" x2="276" y2="46" stroke="#38bdf8" strokeWidth="2.5" strokeOpacity="0.6" />
                {/* Bottom Rx Fiber */}
                <line x1="84" y1="68" x2="276" y2="68" stroke="#22c55e" strokeWidth="2.5" strokeOpacity="0.6" />
                <text x="180" y="38" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  Strand 1 (Tx → Rx)
                </text>
                <text x="180" y="84" textAnchor="middle" fill="#94a3b8" fontSize="8.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  Strand 2 (Rx ← Tx)
                </text>
                {!reducedMotion && (
                  <>
                    <circle r="3.5" cy="46" fill="#38bdf8">
                      <animate attributeName="cx" from="92" to="268" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                    <circle r="3.5" cy="68" fill="#22c55e">
                      <animate attributeName="cx" from="268" to="92" dur="1.6s" repeatCount="indefinite" />
                    </circle>
                  </>
                )}
              </>
            )}
          </svg>
        </div>
      </div>

      {/* Recharts: Reach vs Fiber Type Chart */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-semibold text-slate-200">Reach vs Fiber / Media Type (km)</h4>
          <span className="font-mono text-[13px] text-slate-400">Rated max {mod.reachKm} km</span>
        </div>
        <div className="h-44 w-full rounded border border-white/10 bg-[#0a0e14] p-2">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={reachData} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
              <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="fiber" tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={{ stroke: 'var(--border-strong)' }} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 10 }} axisLine={{ stroke: 'var(--border-strong)' }} />
              <Tooltip
                cursor={{ fill: 'rgba(14, 116, 144, 0.08)' }}
                contentStyle={{
                  backgroundColor: 'var(--surface-solid)',
                  borderColor: 'var(--border-strong)',
                  borderRadius: '6px',
                  fontSize: '11px',
                  color: 'var(--text-primary)',
                }}
                formatter={(val) => [`${Number(val)} km`, 'Max Reach']}
              />
              <Bar dataKey="km" radius={[4, 4, 0, 0]}>
                {reachData.map((entry, idx) => (
                  <Cell key={idx} fill={entry.supported ? '#0EA5E9' : 'var(--border-strong)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Power Budget Gauge */}
      {mod.txPowerDbm && mod.rxSensitivityDbm !== undefined && (
        <div className="space-y-2.5 rounded border border-white/10 bg-[#0b1018] p-3">
          <div className="flex items-center justify-between">
            <h4 className="flex items-center gap-1.5 font-semibold text-slate-200">
              <Activity className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Receiver Power Budget Gauge
            </h4>
            <span
              className={`font-mono font-semibold tabular-nums ${
                rxHealthy ? 'text-emerald-300' : rxWarn ? 'text-amber-300' : 'text-red-300'
              }`}
            >
              Rx {estimatedRx} dBm
            </span>
          </div>

          {/* Horizontal dBm track (-35 dBm to 0 dBm) */}
          <div className="relative h-3.5 w-full overflow-hidden rounded-sm bg-[#161e2b]">
            {/* Healthy green band */}
            <div
              className="absolute inset-y-0 bg-emerald-500/45"
              style={{
                left: `${toGaugePct(rxSens + 3)}%`,
                width: `${Math.max(4, toGaugePct(overload) - toGaugePct(rxSens + 3))}%`,
              }}
            />
            {/* Low-margin amber band */}
            <div
              className="absolute inset-y-0 bg-amber-500/45"
              style={{
                left: `${toGaugePct(rxSens)}%`,
                width: `${Math.max(2, toGaugePct(rxSens + 3) - toGaugePct(rxSens))}%`,
              }}
            />
            {/* Overload red band */}
            <div
              className="absolute inset-y-0 bg-red-500/50"
              style={{
                left: `${toGaugePct(overload)}%`,
                width: `${100 - toGaugePct(overload)}%`,
              }}
            />
            {/* Current Rx marker */}
            <div
              className="absolute inset-y-0 w-1 bg-white shadow"
              style={{ left: `${toGaugePct(estimatedRx)}%` }}
            />
          </div>

          <div className="flex justify-between font-mono text-[13px] text-slate-400 tabular-nums">
            <span>LOS &lt;{rxSens} dBm</span>
            <span>Ideal Window</span>
            <span>Overload &gt;{overload} dBm</span>
          </div>

          <label className="block space-y-1 pt-1">
            <div className="flex justify-between text-[13px]">
              <span className="text-slate-400">Simulated Path / Splitter Loss</span>
              <span className="font-mono text-sky-300 tabular-nums">{simulatedLossDb.toFixed(1)} dB</span>
            </div>
            <input
              type="range"
              min={0}
              max={34}
              step={0.5}
              value={simulatedLossDb}
              onChange={(e) => setSimulatedLossDb(Number(e.target.value))}
              className="w-full accent-sky-400"
            />
          </label>
        </div>
      )}

      {/* DDM Telemetry Explanation */}
      <div className="space-y-1.5 rounded border border-white/10 bg-[#0b1018] p-3">
        <h4 className="flex items-center gap-1.5 font-semibold text-slate-200">
          <Info className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          DDM / DOM Telemetry (SFF-8472)
        </h4>
        <p className="text-[13px] leading-relaxed text-slate-300">
          {mod.ddm
            ? 'Reads 5 real-time optical health registers over I²C EEPROM: Transceiver Temp (°C), Vcc Supply (3.3 V), Laser Bias Current (mA), Tx Output Power (dBm), and Rx Optical Input (dBm). Watch Tx bias climbing >60 mA or Rx dropping below sensitivity.'
            : 'This passive/legacy module has no digital diagnostic microcontroller; use an external Optical Power Meter (OPM) to measure line loss.'}
        </p>
      </div>

      {/* Host Compatibility Matrix */}
      <div className="space-y-2">
        <h4 className="font-semibold text-slate-200">
          Host Device Compatibility ({hostMatrix.accepted.length} Accepted · {hostMatrix.rejected.length} Rejected)
        </h4>
        <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
          {hostMatrix.accepted.map(({ device, matchingSlots }) => (
            <div
              key={device.id}
              className={`flex items-start gap-2 rounded border px-2.5 py-1.5 text-[13px] ${
                device.id === currentDeviceId
                  ? 'border-sky-400/50 bg-sky-500/10'
                  : 'border-emerald-500/25 bg-emerald-500/5'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              <div>
                <div className="font-medium text-slate-100">{device.name}</div>
                <div className="text-slate-400">Accepts in: {matchingSlots.slice(0, 2).join(', ')}</div>
              </div>
            </div>
          ))}
          {hostMatrix.rejected.slice(0, 8).map(({ device, reason }) => (
            <div
              key={device.id}
              className="flex items-start gap-2 rounded border border-white/10 bg-[#0b1018] px-2.5 py-1.5 text-[13px]"
            >
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
              <div>
                <div className="font-medium text-slate-300">{device.name}</div>
                <div className="text-[var(--text-muted)]">{reason}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

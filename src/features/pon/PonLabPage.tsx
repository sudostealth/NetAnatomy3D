import { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cable,
  Power,
  RotateCcw,
  Terminal,
} from 'lucide-react';
import { SimTerminalPanel } from '../cli/SimTerminalPanel';
import { LabFaultDrawer } from '../sim-teach/LabFaultDrawer';
import {
  PonSimulator,
  SPLITTER_TYPICAL_LOSS_DB,
  type PonScenarioKind,
  type PonTech,
} from '../../sim/pon';

const SCENARIOS: Array<{ id: PonScenarioKind; label: string }> = [
  { id: 'healthy', label: 'Healthy Baseline' },
  { id: 'los-fiber-cut', label: 'LOS (Fiber Cut)' },
  { id: 'low-rx-dirty', label: 'Low Rx (Dirty + 1:64)' },
  { id: 'rogue-onu', label: 'Rogue ONU Laser' },
  { id: 'unauthorized-onu', label: 'Unauthorized ONU' },
  { id: 'duplicate-serial', label: 'Duplicate Serial' },
  { id: 'distance-exceeded', label: 'Distance > 20 km' },
  { id: 'power-outage-dying-gasp', label: 'Power Outage (Dying Gasp)' },
  { id: 'splitter-failure', label: 'Splitter Failure' },
  { id: 'upstream-congestion-dba', label: 'DBA Upstream Congestion' },
  { id: 'wrong-wavelength', label: 'Wrong Wavelength' },
];

function ledDotClass(color: string, blink: string): string {
  const pulse = blink === 'fast' ? 'animate-ping' : blink === 'slow' ? 'animate-pulse' : '';
  if (color === 'green') return `bg-emerald-400 shadow-[0_0_8px_#34D399] ${pulse}`;
  if (color === 'amber') return `bg-amber-400 shadow-[0_0_8px_#FBBF24] ${pulse}`;
  if (color === 'red') return `bg-rose-500 shadow-[0_0_8px_#F43F5E] ${pulse}`;
  return 'bg-slate-700';
}

export function PonLabPage() {
  const simRef = useRef(new PonSimulator('gpon'));
  const [activeScenario, setActiveScenario] = useState<PonScenarioKind>('healthy');
  const [tech, setTech] = useState<PonTech>('gpon');
  const [splitterRatio, setSplitterRatio] = useState<4 | 8 | 16 | 32 | 64>(32);
  const [snapshot, setSnapshot] = useState(() => simRef.current.evaluate());

  const refresh = () => setSnapshot(simRef.current.evaluate());

  const handleTech = (next: PonTech) => {
    setTech(next);
    simRef.current.setTech(next);
    setActiveScenario('healthy');
    refresh();
  };

  const handleSplitter = (ratio: 4 | 8 | 16 | 32 | 64) => {
    setSplitterRatio(ratio);
    simRef.current.port.splitterRatio = ratio;
    refresh();
  };

  const handleScenario = (kind: PonScenarioKind) => {
    setActiveScenario(kind);
    const res = simRef.current.applyScenario(kind);
    setSplitterRatio(simRef.current.port.splitterRatio);
    setSnapshot(res);
  };

  const handleToggleOltPort = () => {
    simRef.current.port.adminEnabled = !simRef.current.port.adminEnabled;
    refresh();
  };

  const cliLines = simRef.current.getOltCliOutput();
  const alarms = [...simRef.current.alarms].slice(-12).reverse();
  const port = simRef.current.port;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs tracking-wider text-[#22D3EE]">
            <Cable className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Phase SIM-3 · Full PON Behavior (GPON / EPON / XGS-PON)</span>
            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-cyan-300">simulated</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
            OLT & ONU Optical Access Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live optical power budgets via <code className="font-mono text-cyan-300">powerBudget()</code>, O1–O7 / MPCP registration, DBA contention scheduling, rogue laser isolation, Dying Gasp alarms, and authentic OLT CLI readouts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['gpon', 'epon', 'xgs-pon'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTech(t)}
              className={`rounded-[10px] border px-3 py-2 text-xs font-semibold cursor-pointer ${
                tech === t
                  ? 'border-[#22D3EE] bg-[#22D3EE]/16 text-[#22D3EE]'
                  : 'border-white/[0.1] bg-[#111827] text-slate-300 hover:bg-[#172033]'
              }`}
            >
              {t === 'gpon' ? 'GPON' : t === 'epon' ? 'EPON' : 'XGS-PON'}
            </button>
          ))}
          <button
            type="button"
            onClick={handleToggleOltPort}
            className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-2 text-xs font-medium cursor-pointer ${
              port.adminEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-500/50 bg-rose-500/20 text-rose-200'
            }`}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            {port.adminEnabled ? `${port.id}: ON` : `${port.id}: OFF`}
          </button>
          <button
            type="button"
            onClick={() => handleScenario('healthy')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/[0.1] bg-[#111827] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#172033] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>

      {/* Splitter & Scenario Bar */}
      <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-300 mr-1">PLC Splitter Ratio:</span>
          {([4, 8, 16, 32, 64] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => handleSplitter(r)}
              className={`rounded-[8px] border px-2.5 py-1 font-mono text-xs cursor-pointer ${
                splitterRatio === r
                  ? 'border-[#34D399] bg-emerald-500/15 text-emerald-200'
                  : 'border-white/[0.08] bg-[#111827] text-slate-400 hover:text-slate-200'
              }`}
            >
              1:{r} ({SPLITTER_TYPICAL_LOSS_DB[r]} dB)
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => handleScenario(sc.id)}
              className={`rounded-[8px] border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                activeScenario === sc.id
                  ? sc.id === 'healthy'
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/50 bg-rose-500/15 text-rose-200'
                  : 'border-white/[0.08] bg-[#111827] text-slate-300 hover:bg-[#172033]'
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Fiber Path Visualization */}
      <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span className="font-mono text-slate-200">
            OLT Class {port.ponClass} · Tx {port.txPowerDbm} dBm · Sens {port.rxSensitivityDbm} dBm · λ {port.downstreamWavelengthNm}/{port.upstreamWavelengthNm} nm · Uplink Trunk VLANs: {port.uplinkVlanTrunk.join(',')}
          </span>
          <span className={`font-mono ${snapshot.dba.congested ? 'text-amber-300' : 'text-emerald-300'}`}>
            DBA {snapshot.dba.totalAllocatedMbps}/{snapshot.dba.ponCapacityMbps} Mbps (req {snapshot.dba.totalRequestedMbps} Mbps)
          </span>
        </div>

        <svg viewBox="0 0 960 240" className="h-[210px] w-full rounded-[12px] bg-[#090E18]">
          {/* Feeder fiber */}
          <line x1="150" y1="120" x2="395" y2="120" stroke={snapshot.fiberVisual.feederColor} strokeWidth="5" />
          <text x="270" y="106" textAnchor="middle" fill={snapshot.fiberVisual.feederColor} fontSize="12" fontFamily="monospace">
            Feeder SMF ({port.downstreamWavelengthNm}↓/{port.upstreamWavelengthNm}↑ nm)
          </text>

          {/* Drop fibers */}
          {snapshot.states.map((s, idx) => {
            const ty = 48 + idx * 72;
            const c = snapshot.fiberVisual.dropColors[s.onuId] ?? '#64748B';
            return (
              <g key={s.onuId}>
                <path d={`M 475 120 Q 560 120 620 ${ty} L 735 ${ty}`} fill="none" stroke={c} strokeWidth="3.5" />
                <text x="655" y={ty - 8} textAnchor="middle" fill={c} fontSize="11" fontFamily="monospace">
                  {s.rxPowerDbm} dBm · {s.distanceKm} km
                </text>
              </g>
            );
          })}

          {/* OLT node */}
          <g transform="translate(80, 120)">
            <rect x="-64" y="-36" width="128" height="72" rx="10" fill="var(--surface-solid)" stroke="var(--accent-primary)" strokeWidth="1.8" />
            <text y="-10" textAnchor="middle" fill="var(--text-primary)" fontSize="13" fontWeight="600" fontFamily="monospace">OLT {port.id}</text>
            <text y="8" textAnchor="middle" fill="var(--accent-primary)" fontSize="11" fontFamily="monospace">{port.tech === 'gpon' ? 'GPON' : port.tech === 'epon' ? 'EPON' : 'XGS-PON'} {port.ponClass}</text>
            <text y="24" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="monospace">Max {port.maxOnus} ONUs</text>
          </g>

          {/* Splitter node */}
          <g transform="translate(435, 120)">
            <rect x="-46" y="-32" width="92" height="64" rx="10" fill="var(--surface-solid)" stroke={snapshot.fiberVisual.splitterStatus === 'fail' ? 'var(--status-red)' : 'var(--status-amber)'} strokeWidth="1.8" />
            <text y="-6" textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontWeight="600" fontFamily="monospace">PLC 1:{port.splitterRatio}</text>
            <text y="12" textAnchor="middle" fill={snapshot.fiberVisual.splitterStatus === 'fail' ? 'var(--status-red)' : 'var(--status-amber)'} fontSize="11" fontFamily="monospace">
              {snapshot.fiberVisual.splitterStatus === 'fail' ? 'FAILED' : `${SPLITTER_TYPICAL_LOSS_DB[port.splitterRatio]} dB`}
            </text>
          </g>

          {/* ONU nodes */}
          {snapshot.states.map((s, idx) => {
            const ty = 48 + idx * 72;
            const c = snapshot.fiberVisual.dropColors[s.onuId] ?? '#64748B';
            const stLabel = tech === 'epon' ? s.eponState : s.gponState;
            return (
              <g key={s.onuId} transform={`translate(835, ${ty})`}>
                <rect x="-100" y="-26" width="200" height="52" rx="10" fill="var(--surface-solid)" stroke={c} strokeWidth="1.5" />
                <text y="-6" textAnchor="middle" fill="var(--text-primary)" fontSize="12" fontWeight="600" fontFamily="monospace">{s.label}</text>
                <text y="13" textAnchor="middle" fill={c} fontSize="11" fontFamily="monospace">{stLabel} · DBA {s.allocatedUpstreamMbps}M · V{s.userVlan}→{s.uplinkVlan}</text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* ONU LED & Status Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {snapshot.states.map((s) => (
          <div key={s.onuId} className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-semibold text-slate-100">{s.label}</div>
                <div className="font-mono text-xs text-slate-400">{s.serialNumber} · RTT {s.rttUs} µs</div>
              </div>
              <span className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                s.online
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/30 bg-rose-500/15 text-rose-300'
              }`}>
                {tech === 'epon' ? s.eponState : s.gponState}
              </span>
            </div>

            {/* 5 Hardware LEDs */}
            <div className="flex flex-wrap gap-3 rounded-[10px] border border-white/[0.06] bg-[#111827] px-3 py-2">
              {(['POWER', 'PON', 'LOS', 'LAN', 'WLAN'] as const).map((ledName) => {
                const l = s.leds[ledName];
                return (
                  <div key={ledName} className="flex items-center gap-1.5" title={l.reason}>
                    <span className={`h-2.5 w-2.5 rounded-full ${ledDotClass(l.color, l.blink)}`} />
                    <span className="font-mono text-xs text-slate-300">{ledName}</span>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-1.5 font-mono text-xs text-slate-300">
              <div>Rx: <span className={s.opticalStatus === 'FAIL' ? 'text-rose-300' : s.opticalStatus === 'WARN' ? 'text-amber-300' : 'text-emerald-300'}>{s.rxPowerDbm} dBm</span></div>
              <div>Margin: {s.marginDb} dB</div>
              <div>DBA: {s.allocatedUpstreamMbps}/{s.requestedUpstreamMbps} M</div>
              <div>BIP/FEC: {s.bipErrors}/{s.fecCorrected}</div>
              <div>PPPoE: {s.pppoeStatus}</div>
              <div>VoIP: {s.voipStatus}</div>
            </div>

            {s.failureReason && (
              <div className="rounded-[8px] border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-200">
                {s.failureReason}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Bottom: OLT CLI & Alarms */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>OLT CLI Output</span>
          </div>
          <pre className="overflow-x-auto rounded-[10px] bg-[#090E18] p-3 font-mono text-xs leading-relaxed text-slate-300">
            {cliLines.join('\n')}
          </pre>
        </div>

        <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Active PON Alarms & Event Log ({alarms.length})</span>
            <Activity className="h-3.5 w-3.5 ml-auto text-slate-500" aria-hidden="true" />
          </div>
          <div className="max-h-[190px] overflow-y-auto space-y-1 font-mono text-xs">
            {alarms.length === 0 ? (
              <p className="font-sans text-slate-400">No active alarms on {port.id}.</p>
            ) : (
              alarms.map((a) => (
                <div key={a.seq} className="border-b border-white/[0.05] py-1">
                  <span className="text-slate-500">[{(a.simTimeMs / 1000).toFixed(0)}s]</span>{' '}
                  <span className={a.severity === 'critical' ? 'text-rose-300' : a.severity === 'warn' ? 'text-amber-300' : 'text-emerald-300'}>
                    {a.code}
                  </span>{' '}
                  <span className="text-slate-300">{a.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Interactive OLT CLI Terminal (Phase SIM-4) */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Terminal className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>Interactive OLT CLI Terminal (BDCOM / VSOL)</span>
        </div>
        <SimTerminalPanel defaultVendor="olt" hostname="BDCOM-OLT" model="GP3600-08" compact />
      </div>

      {/* Shared 17-Fault Injection Panel */}
      <LabFaultDrawer labTitle="PON Fiber Lab" />
    </div>
  );
}

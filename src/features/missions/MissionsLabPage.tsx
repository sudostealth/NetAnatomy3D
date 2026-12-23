import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Gauge,
  HelpCircle,
  Play,
  ShieldAlert,
  Terminal,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  MISSIONS,
  buildMissionInitialState,
  computeMissionScore,
  decodeTeachQueryFaults,
  injectFault,
  injectRandomSurpriseFault,
  loadMissionProgress,
  recomputeTeachMetrics,
  runTeachCommand,
  saveMissionProgress,
  type FaultKind,
  type MissionProgressRecord,
  type TeachSimState,
  type TimelineFrame,
} from '../../sim/teach';
import { FaultPanel } from '../sim-teach/FaultPanel';
import { SimControlsBar } from '../sim-teach/SimControlsBar';
import { LiveDashboardPanel } from '../sim-teach/LiveDashboardPanel';
import type { SimSpeed } from '../../sim/types';

type WorkspaceTab = 'dashboard' | 'faults' | 'cli' | 'instruments' | 'timeline';
type SideTab = 'config' | 'logs' | 'counters' | 'tables';

export function MissionsLabPage() {
  const { i18n } = useTranslation();
  const isBn = i18n.language?.startsWith('bn');

  const [progress, setProgress] = useState<Record<string, MissionProgressRecord>>(() => loadMissionProgress());
  const [missionIdx, setMissionIdx] = useState(0);
  const mission = MISSIONS[missionIdx];

  const [state, setState] = useState<TeachSimState>(() => {
    const base = buildMissionInitialState(MISSIONS[0]);
    if (typeof window !== 'undefined') {
      const encoded = new URLSearchParams(window.location.search).get('s');
      const decoded = encoded ? decodeTeachQueryFaults(encoded) : null;
      if (decoded) {
        let next = base;
        for (const [kind, target] of decoded.faults) {
          next = injectFault(next, kind as FaultKind, target);
        }
        return next;
      }
    }
    return base;
  });

  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState<SimSpeed>(1);
  const [snapshotState, setSnapshotState] = useState<TeachSimState | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [sideTab, setSideTab] = useState<SideTab>('config');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [hintsShown, setHintsShown] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Timeline replay frames
  const [timeline, setTimeline] = useState<TimelineFrame[]>([
    {
      index: 0,
      simTimeMs: 0,
      summary: 'Mission ticket opened',
      alarmCount: state.alarms.length,
      throughputMbps: state.throughputMbps,
      onuRxDbm: state.onuRxDbm,
      onuState: state.onuState,
    },
  ]);
  const [scrubIdx, setScrubIdx] = useState(0);

  // CLI state
  const [cliInput, setCliInput] = useState('');
  const [cliLines, setCliLines] = useState<string[]>([
    'NetAnatomy NOC Troubleshooting Terminal — type "help" for commands.',
  ]);
  const cliEndRef = useRef<HTMLDivElement>(null);

  const validation = useMemo(() => mission.validate(state), [mission, state]);
  const totalScore = useMemo(
    () => Object.values(progress).reduce((sum, r) => sum + (r.completed ? r.bestScore : 0), 0),
    [progress],
  );
  const completedCount = useMemo(
    () => Object.values(progress).filter((r) => r.completed).length,
    [progress],
  );

  const flashToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  };

  const pushTimelineFrame = (next: TeachSimState, summary: string) => {
    setTimeline((prev) => {
      const frame: TimelineFrame = {
        index: prev.length,
        simTimeMs: next.simTimeMs,
        summary,
        alarmCount: next.alarms.length,
        throughputMbps: next.throughputMbps,
        onuRxDbm: next.onuRxDbm,
        onuState: next.onuState,
      };
      const updated = [...prev.slice(-39), frame];
      setScrubIdx(updated.length - 1);
      return updated;
    });
  };

  // Simulation clock loop (Pause / Play / 1x / 2x / 10x)
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsedSec((s) => s + 1);
      setState((prev) => {
        const next = recomputeTeachMetrics({
          ...prev,
          simTimeMs: prev.simTimeMs + 1000 * speed,
          tickCount: prev.tickCount + 1,
        });
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, speed]);

  useEffect(() => {
    cliEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [cliLines]);

  const selectMission = (idx: number) => {
    const nextMission = MISSIONS[idx];
    const init = buildMissionInitialState(nextMission);
    setMissionIdx(idx);
    setState(init);
    setHintsShown(0);
    setElapsedSec(0);
    setRunning(false);
    setCliLines([`Ticket #${100 + nextMission.number}: ${nextMission.title} — type "help" to inspect.`]);
    setTimeline([
      {
        index: 0,
        simTimeMs: 0,
        summary: `Opened #${nextMission.number}: ${nextMission.title}`,
        alarmCount: init.alarms.length,
        throughputMbps: init.throughputMbps,
        onuRxDbm: init.onuRxDbm,
        onuState: init.onuState,
      },
    ]);
    setScrubIdx(0);
  };

  const handleStateChange = (next: TeachSimState, notice?: string) => {
    setState(next);
    if (notice) {
      flashToast(notice);
      pushTimelineFrame(next, notice);
    }
  };

  const handleRunCli = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliInput.trim()) return;
    const cmd = cliInput.trim();
    const res = runTeachCommand(state, cmd);
    setState(res.state);
    setCliLines((prev) => [...prev, `noc@pop-bng# ${cmd}`, ...res.output]);
    setCliInput('');
    pushTimelineFrame(res.state, `CLI: ${cmd}`);
  };

  const handleValidate = () => {
    const res = mission.validate(state);
    if (!res.passed) {
      flashToast(isBn ? 'এখনও সমাধান হয়নি — চেকলিস্ট দেখুন' : 'Not resolved yet — check failing items');
      return;
    }
    const hintCostTotal = mission.hints.slice(0, hintsShown).reduce((s, h) => s + h.cost, 0);
    const score = computeMissionScore({
      basePoints: mission.basePoints,
      elapsedSec,
      hintCostTotal,
      commandsUsed: state.lastCommandCount,
    });
    const nextProgress = saveMissionProgress({
      missionId: mission.id,
      completed: true,
      bestScore: score,
      hintsUsed: hintsShown,
      commandsUsed: state.lastCommandCount,
      elapsedSec,
      completedAt: new Date().toISOString(),
    });
    setProgress(nextProgress);
    flashToast(isBn ? `সমাধান যাচাইকৃত! স্কোর: ${score}` : `Fix verified against live state! Score: ${score}`);
    pushTimelineFrame(state, `Mission passed (+${score} pts)`);
  };

  const handleBreakIt = () => {
    const seed = state.seed + state.activeFaults.length + state.tickCount + 7;
    const { state: next, picked } = injectRandomSurpriseFault(
      state,
      seed,
      state.activeFaults.map((f) => f.kind),
    );
    handleStateChange(next, `Break it! (${isBn ? picked.labelBn : picked.label})`);
  };

  const activeFrame = timeline[Math.min(scrubIdx, timeline.length - 1)];

  const sideInspector = (
    <div className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-3 space-y-3">
      <div className="flex flex-wrap gap-1">
        {(['config', 'logs', 'counters', 'tables'] as SideTab[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setSideTab(st)}
            className={`rounded-[6px] border px-2 py-1 text-xs cursor-pointer ${
              sideTab === st
                ? 'border-[#22D3EE] bg-[#22D3EE]/16 text-[#22D3EE]'
                : 'border-white/[0.08] bg-[#0B0F17] text-slate-400'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {sideTab === 'config' && (
        <div className="space-y-2 text-xs font-mono text-slate-300">
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            BNG default route: {state.nodes['bng-1'].hasDefaultRoute ? '0.0.0.0/0 OK' : 'MISSING'}
          </div>
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            FW rule #1: {state.nodes['fw-1'].firewallAllowInternet ? 'accept established' : 'DROP customer-in'}
          </div>
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            ACC-SW VLANs: {state.nodes['acc-sw'].allowedVlans.join(', ')}
          </div>
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            Core MTU: {state.links['link-core-bng'].mtuBytes}B
          </div>
        </div>
      )}

      {sideTab === 'logs' && (
        <div className="max-h-60 overflow-y-auto space-y-1 font-mono text-xs">
          {[...state.logs].reverse().slice(0, 18).map((l) => (
            <div
              key={l.seq}
              className={l.severity === 'error' ? 'text-rose-300' : l.severity === 'warn' ? 'text-amber-300' : 'text-slate-300'}
            >
              [{(l.simTimeMs / 1000).toFixed(0)}s] {l.message}
            </div>
          ))}
        </div>
      )}

      {sideTab === 'counters' && (
        <div className="space-y-2 font-mono text-xs text-slate-300">
          {Object.values(state.links).map((l) => (
            <div key={l.id} className="rounded-[8px] bg-[#0B0F17] p-2">
              <div className="text-cyan-300">{l.label}</div>
              <div>CRC: {l.crcErrors} · Drops: {l.drops} · Util: {l.utilizationPct}%</div>
            </div>
          ))}
        </div>
      )}

      {sideTab === 'tables' && (
        <div className="space-y-2 font-mono text-xs text-slate-300">
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            ONU State: {state.onuState} | Rx: {state.onuRxDbm} dBm
          </div>
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            DHCP Free Leases: {state.nodes['bng-1'].dhcpFreeLeases}
          </div>
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            CGNAT Free Ports: {state.nodes['bng-1'].cgnatFreePorts}
          </div>
          <div className="rounded-[8px] bg-[#0B0F17] p-2">
            MAC Entries (ACC-SW): {state.nodes['acc-sw'].macCount}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs text-[#22D3EE]">
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Phase SIM-6 · {isBn ? 'মিশন, ফল্ট প্যানেল ও লাইভ ড্যাশবোর্ড' : 'Missions, Fault Panel & Live Dashboard'}</span>
            <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-cyan-300">
              simulated
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
            {isBn ? 'ISP ট্রাবলশুটিং মিশন ল্যাব' : 'ISP Troubleshooting Missions'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isBn
              ? '৩০টি বাস্তবসম্মত টিকিট, আসল সিম স্টেট ভ্যালিডেশন, ৩-লেভেল হিন্ট এবং লাইভ ২D টপোলজি।'
              : '30 ticket-style drills validated against the real simulation state with 3-level hints, CLI, instruments, and live 2D replay.'}
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-[12px] border border-white/[0.08] bg-[#111827] px-4 py-2 text-xs">
          <Award className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span className="text-slate-300">
            {completedCount}/{MISSIONS.length} {isBn ? 'সম্পন্ন' : 'solved'}
          </span>
          <span className="font-mono font-semibold text-amber-300">{totalScore} pts</span>
        </div>
      </div>

      {/* Controls Bar */}
      <SimControlsBar
        running={running}
        speed={speed}
        simTimeMs={state.simTimeMs}
        alarmCount={state.alarms.length}
        hasSnapshot={Boolean(snapshotState)}
        onToggleRun={() => setRunning((r) => !r)}
        onStep={() => {
          const next = recomputeTeachMetrics({
            ...state,
            simTimeMs: state.simTimeMs + 1000 * speed,
            tickCount: state.tickCount + 1,
          });
          setElapsedSec((s) => s + 1);
          handleStateChange(next, `Stepped +${speed}s`);
        }}
        onSpeed={setSpeed}
        onReset={() => selectMission(missionIdx)}
        onSaveSnapshot={() => {
          setSnapshotState(structuredClone(state));
          flashToast('Snapshot saved');
        }}
        onRestoreSnapshot={() => {
          if (!snapshotState) return;
          handleStateChange(structuredClone(snapshotState), 'Snapshot restored');
        }}
        onBreakIt={handleBreakIt}
        onOpenMobileSheet={() => setMobileSheetOpen(true)}
      />

      {toast && (
        <div className="rounded-[10px] border border-cyan-500/40 bg-cyan-500/12 px-3 py-2 text-xs text-cyan-200">
          {toast}
        </div>
      )}

      {/* Main Grid: Ticket List | Active Workspace | Side Inspector */}
      <div className="grid gap-4 lg:grid-cols-[270px_1fr_290px]">
        {/* Left: 30 Ticket Selector */}
        <aside className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-3 space-y-2 max-h-[680px] overflow-y-auto">
          <h2 className="text-xs font-semibold text-slate-200">
            {isBn ? 'টিকিট তালিকা (৩০টি)' : 'Tickets (30 Missions)'}
          </h2>
          <div className="space-y-1.5">
            {MISSIONS.map((m, idx) => {
              const done = progress[m.id]?.completed;
              const active = idx === missionIdx;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMission(idx)}
                  className={`flex w-full items-start justify-between gap-2 rounded-[10px] border px-2.5 py-2 text-left text-xs cursor-pointer ${
                    active
                      ? 'border-[#22D3EE] bg-[#22D3EE]/12 text-slate-100'
                      : 'border-white/[0.06] bg-[#0B0F17] text-slate-300 hover:bg-[#172033]'
                  }`}
                >
                  <span className="leading-snug">
                    <span className="font-mono text-cyan-300 mr-1.5">#{m.number}</span>
                    {isBn ? m.titleBn : m.title}
                  </span>
                  {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center: Ticket + Tools */}
        <main className="space-y-4 min-w-0">
          {/* Active Ticket Card */}
          <section className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-4 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-mono text-amber-300">
                  <span>#{mission.number}</span>
                  <span>·</span>
                  <span>{mission.category}</span>
                  <span>·</span>
                  <span>{mission.difficulty}</span>
                  <span>·</span>
                  <span>{mission.basePoints} pts</span>
                </div>
                <h2 className="text-lg font-semibold text-slate-100">
                  {isBn ? mission.titleBn : mission.title}
                </h2>
                <p className="text-xs text-rose-200">
                  {isBn ? mission.symptomBn : mission.symptom}
                </p>
                <p className="text-xs text-slate-400">
                  {isBn ? mission.contextBn : mission.context}
                </p>
              </div>

              <button
                type="button"
                onClick={handleValidate}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-[#38DFFA] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {isBn ? 'সমাধান যাচাই করুন' : 'Validate Fix'}
              </button>
            </div>

            {/* Real-state validation checklist */}
            <div className="grid gap-2 sm:grid-cols-2">
              {validation.checks.map((c) => (
                <div
                  key={c.label}
                  className={`flex items-start gap-2 rounded-[8px] border p-2 text-xs ${
                    c.passed
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {c.passed ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <div>
                    <div className="font-semibold">{c.label}</div>
                    <div className="font-mono text-xs opacity-90">{c.detail}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* 3-Level Progressive Hints */}
            <div className="space-y-2 border-t border-white/[0.06] pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <HelpCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  {isBn ? 'হিন্ট (৩টি ধাপ)' : 'Hints (3 levels)'}
                </span>
                {hintsShown < 3 && (
                  <button
                    type="button"
                    onClick={() => setHintsShown((h) => Math.min(3, h + 1))}
                    className="rounded-[8px] border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                  >
                    {isBn ? `হিন্ট ${hintsShown + 1} দেখুন (-${mission.hints[hintsShown].cost} pts)` : `Reveal Hint ${hintsShown + 1} (-${mission.hints[hintsShown].cost} pts)`}
                  </button>
                )}
              </div>
              {hintsShown > 0 && (
                <div className="space-y-1.5">
                  {mission.hints.slice(0, hintsShown).map((h, i) => (
                    <div key={i} className="rounded-[8px] border border-amber-500/25 bg-[#0B0F17] px-3 py-2 text-xs text-amber-100">
                      <span className="font-mono text-amber-400 mr-1.5">H{i + 1}:</span>
                      {isBn ? h.textBn : h.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Workspace Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['dashboard', isBn ? 'ড্যাশবোর্ড ও ট্রেস' : 'Dashboard & Trace', Activity],
                ['faults', isBn ? 'ফল্ট প্যানেল' : 'Fault Panel', ShieldAlert],
                ['cli', isBn ? 'CLI টার্মিনাল' : 'CLI Terminal', Terminal],
                ['instruments', isBn ? 'ইন্সট্রুমেন্টস' : 'Instruments', Gauge],
                ['timeline', isBn ? 'টাইমলাইন রিপ্লে' : 'Timeline', Wrench],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-2 text-xs font-medium cursor-pointer ${
                  activeTab === id
                    ? 'border-[#22D3EE] bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'border-white/[0.08] bg-[#111827] text-slate-300 hover:bg-[#172033]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'dashboard' && (
            <LiveDashboardPanel state={state} onShareToast={flashToast} />
          )}

          {activeTab === 'faults' && (
            <FaultPanel state={state} onChange={handleStateChange} />
          )}

          {activeTab === 'cli' && (
            <section className="rounded-[14px] border border-white/[0.08] bg-[#070B12] p-3 space-y-2">
              <div className="h-64 overflow-y-auto space-y-1 font-mono text-xs text-emerald-200 p-1">
                {cliLines.map((line, i) => (
                  <div key={i} className="whitespace-pre-wrap">{line}</div>
                ))}
                <div ref={cliEndRef} />
              </div>
              <form onSubmit={handleRunCli} className="flex gap-2">
                <input
                  type="text"
                  value={cliInput}
                  onChange={(e) => setCliInput(e.target.value)}
                  placeholder='Type command (e.g. "show alarms", "splice fiber", "allow vlan 202")'
                  className="flex-1 rounded-[8px] border border-white/[0.12] bg-[#111827] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#22D3EE]"
                />
                <button
                  type="submit"
                  className="rounded-[8px] bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#0B0F17] cursor-pointer"
                >
                  Run
                </button>
              </form>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['show status', 'show alarms', 'show optical', 'show route', 'show vlan'].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => {
                      const res = runTeachCommand(state, quick);
                      setState(res.state);
                      setCliLines((prev) => [...prev, `noc@pop-bng# ${quick}`, ...res.output]);
                    }}
                    className="rounded-[6px] border border-white/[0.1] bg-[#111827] px-2 py-1 font-mono text-xs text-slate-300 hover:bg-[#172033] cursor-pointer"
                  >
                    {quick}
                  </button>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'instruments' && (
            <section className="grid gap-3 sm:grid-cols-3 rounded-[14px] border border-white/[0.08] bg-[#111827] p-4">
              <div className="rounded-[10px] bg-[#0B0F17] p-3 space-y-1">
                <div className="text-xs text-slate-400">OPM Reading (1490 nm)</div>
                <div className={`font-mono text-xl font-semibold ${state.onuRxDbm < -27 ? 'text-rose-400' : state.onuRxDbm < -24 ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {state.onuRxDbm} dBm
                </div>
                <div className="text-xs text-slate-400">Sensitivity: -27.0 dBm</div>
              </div>
              <div className="rounded-[10px] bg-[#0B0F17] p-3 space-y-1">
                <div className="text-xs text-slate-400">ONU State & Throughput</div>
                <div className="font-mono text-xl font-semibold text-cyan-300">
                  {state.onuState} · {state.throughputMbps} Mbps
                </div>
                <div className="text-xs text-slate-400">PPPoE: {state.pppoeUp ? 'UP' : 'DOWN'}</div>
              </div>
              <div className="rounded-[10px] bg-[#0B0F17] p-3 space-y-1">
                <div className="text-xs text-slate-400">Cat6 Access Link</div>
                <div className="font-mono text-xl font-semibold text-slate-100">
                  {state.links['link-sw-cpe'].speedMbps}M {state.links['link-sw-cpe'].duplex}
                </div>
                <div className="text-xs text-slate-400">CRC Errors: {state.links['link-sw-cpe'].crcErrors}</div>
              </div>
            </section>
          )}

          {activeTab === 'timeline' && (
            <section className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-200">
                <span className="font-semibold">{isBn ? 'ইভেন্ট টাইমলাইন স্ক্রাবার' : 'Event Timeline Scrubber'}</span>
                <span className="font-mono text-cyan-300">
                  Step {scrubIdx + 1} / {timeline.length}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, timeline.length - 1)}
                value={scrubIdx}
                onChange={(e) => setScrubIdx(Number(e.target.value))}
                className="w-full accent-[#22D3EE]"
              />
              {activeFrame && (
                <div className="rounded-[10px] border border-white/[0.08] bg-[#0B0F17] p-3 font-mono text-xs text-slate-200 space-y-1">
                  <div className="text-cyan-300">t={(activeFrame.simTimeMs / 1000).toFixed(1)}s — {activeFrame.summary}</div>
                  <div>ONU: {activeFrame.onuState} ({activeFrame.onuRxDbm} dBm) · Throughput: {activeFrame.throughputMbps} Mbps · Alarms: {activeFrame.alarmCount}</div>
                </div>
              )}
            </section>
          )}
        </main>

        {/* Right: Desktop Side Inspector */}
        <aside className="hidden lg:block">{sideInspector}</aside>
      </div>

      {/* Mobile Bottom Sheet Inspector */}
      {mobileSheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <div
            onClick={() => setMobileSheetOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
          />
          <div className="relative z-10 max-h-[72vh] overflow-y-auto rounded-t-[20px] border-t border-white/[0.1] bg-[#0B0F17] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-100">Inspector</span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="rounded-[8px] border border-white/[0.1] p-1.5 text-slate-300 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {sideInspector}
          </div>
        </div>
      )}
    </div>
  );
}

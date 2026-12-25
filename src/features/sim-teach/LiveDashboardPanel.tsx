import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Download, Search, Share2 } from 'lucide-react';
import { animate, useMotionReduced } from '../../anim';
import type { TeachSimState } from '../../sim/teach/faultCatalog';
import { encodeTeachStateToQuery, traceFlow, type PacketFlowTrace } from '../../sim/teach/traceAndReplay';

interface LiveDashboardPanelProps {
  state: TeachSimState;
  onShareToast?: (msg: string) => void;
}

export function LiveDashboardPanel({ state, onShareToast }: LiveDashboardPanelProps) {
  const { i18n } = useTranslation();
  const isBn = i18n.language?.startsWith('bn');
  const reducedMotion = useMotionReduced();
  const svgRef = useRef<SVGSVGElement>(null);

  const [selectedFlow, setSelectedFlow] = useState<PacketFlowTrace['payloadKind']>('pppoe-session');
  const [logQuery, setLogQuery] = useState('');
  const [sevFilter, setSevFilter] = useState<'all' | 'error' | 'warn' | 'info'>('all');

  const flowTrace = useMemo(() => traceFlow(state, selectedFlow, 1480), [state, selectedFlow]);

  // Anime.js v4 packet dot & LED pulse animation (respects reduced motion)
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || reducedMotion) return;
    const pulses = svg.querySelectorAll<SVGCircleElement>('.sim-led-pulse');
    const anims = Array.from(pulses).map((el) =>
      animate(el, {
        opacity: [1, 0.35, 1],
        duration: 1400,
        loop: true,
        ease: 'inOutQuad',
      }),
    );
    const packets = svg.querySelectorAll<SVGCircleElement>('.sim-pkt-dot');
    const pktAnims = Array.from(packets).map((dot, idx) =>
      animate(dot, {
        translateX: [0, 36],
        opacity: [0.95, 0.25],
        duration: 1100 + idx * 90,
        loop: true,
        ease: 'linear',
      }),
    );
    return () => {
      anims.forEach((a) => a.pause());
      pktAnims.forEach((a) => a.pause());
    };
  }, [reducedMotion, state.activeFaults.length]);

  const filteredLogs = useMemo(() => {
    return [...state.logs]
      .reverse()
      .filter((l) => (sevFilter === 'all' ? true : l.severity === sevFilter))
      .filter((l) =>
        logQuery.trim()
          ? l.message.toLowerCase().includes(logQuery.toLowerCase()) ||
            l.deviceId.toLowerCase().includes(logQuery.toLowerCase())
          : true,
      )
      .slice(0, 25);
  }, [state.logs, sevFilter, logQuery]);

  const sortedAlarms = useMemo(() => {
    const rank = { critical: 0, warn: 1, info: 2 };
    return [...state.alarms].sort((a, b) => rank[a.severity] - rank[b.severity]);
  }, [state.alarms]);

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netanatomy-sim-t${Math.round(state.simTimeMs / 1000)}s.json`;
    a.click();
    URL.revokeObjectURL(url);
    onShareToast?.('Exported simulation scene & log as JSON');
  };

  const handleShareUrl = async () => {
    const encoded = encodeTeachStateToQuery(state);
    const shareUrl = `${window.location.origin}/labs/missions?s=${encodeURIComponent(encoded)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      onShareToast?.('Shareable URL copied to clipboard');
    } catch {
      onShareToast?.(`Share query: ?s=${encoded.slice(0, 24)}...`);
    }
  };

  return (
    <div className="space-y-4">
      {/* 2D Topology Canvas synced with state */}
      <div className="rounded-[14px] border border-white/[0.08] bg-[#0B0F17] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-200">
            {isBn ? 'লাইভ ২D টপোলজি (৩D ও সিম স্টেটের সাথে সিঙ্ক)' : 'Live 2D Topology (synced with sim state)'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#111827] px-2.5 py-1 text-xs text-slate-200 hover:bg-[#172033] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'JSON এক্সপোর্ট' : 'Export JSON'}
            </button>
            <button
              type="button"
              onClick={handleShareUrl}
              className="inline-flex items-center gap-1 rounded-[8px] border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'শেয়ার লিংক' : 'Share URL'}
            </button>
          </div>
        </div>

        <svg ref={svgRef} viewBox="0 0 740 245" className="w-full h-auto rounded-[10px] bg-[#070B12] border border-white/[0.05]">
          {Object.values(state.links).map((l) => {
            const a = state.nodes[l.from];
            const b = state.nodes[l.to];
            if (!a || !b) return null;
            const color = !l.up || l.cut
              ? '#F43F5E'
              : l.hasLoop || l.utilizationPct > 90 || l.duplexMismatch || l.dirtyLossDb > 0 || l.macroBendLossDb > 0 || l.mtuBytes < 1500
                ? '#FBBF24'
                : '#22D3EE';
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            return (
              <g key={l.id}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={color}
                  strokeWidth={l.cut ? 2 : 3}
                  strokeDasharray={l.cut ? '5 5' : undefined}
                  opacity={l.up ? 0.9 : 0.45}
                />
                {l.up && !reducedMotion && (
                  <circle className="sim-pkt-dot" cx={mx - 18} cy={my} r="3.5" fill={color} />
                )}
                <text x={mx} y={my - 8} textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontFamily="monospace">
                  {l.label} ({l.utilizationPct}%)
                </text>
              </g>
            );
          })}

          {Object.values(state.nodes).map((n) => {
            const faulted =
              !n.powerOn ||
              n.fanFailed ||
              !n.sfpOk ||
              n.rogueLaser ||
              !n.pppoeAuthOk ||
              !n.hasDefaultRoute ||
              !n.firewallAllowInternet;
            const ledColor = !n.powerOn ? '#475569' : faulted ? '#F43F5E' : '#34D399';
            return (
              <g key={n.id}>
                <rect
                  x={n.x - 44}
                  y={n.y - 22}
                  width="88"
                  height="44"
                  rx="8"
                  fill="var(--surface-solid)"
                  stroke={faulted ? '#F43F5E' : 'var(--border-strong)'}
                  strokeWidth={faulted ? 2 : 1.2}
                />
                <circle className={faulted ? 'sim-led-pulse' : undefined} cx={n.x + 32} cy={n.y - 10} r="4" fill={ledColor} />
                <text x={n.x} y={n.y - 1} textAnchor="middle" fill="var(--text-primary)" fontSize="10" fontWeight="600" fontFamily="monospace">
                  {n.hostname}
                </text>
                <text x={n.x} y={n.y + 13} textAnchor="middle" fill="var(--text-muted)" fontSize="9" fontFamily="monospace">
                  {n.tempC}°C · {n.cpuPct}%
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hop-by-hop Packet Trace */}
      <div className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-100">
            {isBn ? 'হপ-বাই-হপ প্যাকেট ট্রেস' : 'Hop-by-Hop Packet Trace'}
          </h4>
          <div className="flex flex-wrap gap-1">
            {(['pppoe-session', 'tcp-http', 'icmp', 'vlan-202', 'dhcp'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setSelectedFlow(kind)}
                className={`rounded-[6px] border px-2 py-1 font-mono text-xs cursor-pointer ${
                  selectedFlow === kind
                    ? 'border-[#22D3EE] bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'border-white/[0.08] bg-[#0B0F17] text-slate-400'
                }`}
              >
                {kind}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-xs">
            <thead>
              <tr className="border-b border-white/[0.08] text-slate-400">
                <th className="py-1.5 pr-2">Hop</th>
                <th className="py-1.5 pr-2">Device</th>
                <th className="py-1.5 pr-2">VLAN</th>
                <th className="py-1.5 pr-2">Route</th>
                <th className="py-1.5 pr-2">NAT</th>
                <th className="py-1.5 pr-2">FW Rule</th>
                <th className="py-1.5 pr-2">Queue</th>
                <th className="py-1.5">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {flowTrace.hops.map((h) => (
                <tr key={h.hopIndex} className={h.decision === 'drop' ? 'text-rose-300' : 'text-slate-200'}>
                  <td className="py-1.5 pr-2">#{h.hopIndex}</td>
                  <td className="py-1.5 pr-2">{h.hostname}</td>
                  <td className="py-1.5 pr-2">{h.vlan}</td>
                  <td className="py-1.5 pr-2">{h.routeMatch}</td>
                  <td className="py-1.5 pr-2">{h.natAction}</td>
                  <td className="py-1.5 pr-2">{h.firewallRule}</td>
                  <td className="py-1.5 pr-2">{h.queue}</td>
                  <td className="py-1.5">{h.decision} — {h.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Utilization + Alarms + Searchable Logs */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-3 space-y-2">
          <h4 className="text-xs font-semibold text-slate-100">
            {isBn ? 'লিংক ব্যবহার (Utilization)' : 'Per-Link Utilization'}
          </h4>
          {Object.values(state.links).map((l) => (
            <div key={l.id} className="space-y-1">
              <div className="flex justify-between font-mono text-xs text-slate-300">
                <span>{l.label}</span>
                <span>{l.cut ? 'CUT' : `${l.utilizationPct}%`}</span>
              </div>
              <div className="h-2 rounded-full bg-[#0B0F17] overflow-hidden">
                <div
                  className={`h-full ${l.cut ? 'bg-rose-500' : l.utilizationPct > 85 ? 'bg-amber-400' : 'bg-[#22D3EE]'}`}
                  style={{ width: `${l.cut ? 100 : Math.min(100, l.utilizationPct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-3 space-y-2">
          <h4 className="text-xs font-semibold text-slate-100">
            {isBn ? 'অ্যালার্ম তালিকা' : 'Alarm List'} ({sortedAlarms.length})
          </h4>
          {sortedAlarms.length === 0 ? (
            <p className="text-xs text-emerald-300">{isBn ? 'কোনো অ্যালার্ম নেই — সব স্বাভাবিক।' : 'No active alarms — healthy.'}</p>
          ) : (
            <ul className="space-y-1.5 max-h-48 overflow-y-auto">
              {sortedAlarms.map((a) => (
                <li
                  key={a.id}
                  className={`flex items-start gap-2 rounded-[8px] border p-2 text-xs ${
                    a.severity === 'critical'
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{a.sourceId}: {a.message}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-[14px] border border-white/[0.08] bg-[#111827] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-100">{isBn ? 'ইভেন্ট লগ' : 'Event Log'}</h4>
            <select
              value={sevFilter}
              onChange={(e) => setSevFilter(e.target.value as 'all' | 'error' | 'warn' | 'info')}
              className="rounded-[6px] border border-white/[0.1] bg-[#0B0F17] px-2 py-0.5 text-xs text-slate-200"
            >
              <option value="all">all</option>
              <option value="error">error</option>
              <option value="warn">warn</option>
              <option value="info">info</option>
            </select>
          </div>
          <label className="flex items-center gap-1.5 rounded-[8px] border border-white/[0.08] bg-[#0B0F17] px-2 py-1 text-xs text-slate-400">
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <input
              type="text"
              value={logQuery}
              onChange={(e) => setLogQuery(e.target.value)}
              placeholder={isBn ? 'লগ খুঁজুন...' : 'Filter logs...'}
              className="w-full bg-transparent text-xs text-slate-100 outline-none"
            />
          </label>
          <div className="max-h-40 overflow-y-auto space-y-1 font-mono text-xs">
            {filteredLogs.map((l) => (
              <div
                key={l.seq}
                className={l.severity === 'error' ? 'text-rose-300' : l.severity === 'warn' ? 'text-amber-300' : 'text-slate-300'}
              >
                [{(l.simTimeMs / 1000).toFixed(1)}s] {l.deviceId}: {l.message}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

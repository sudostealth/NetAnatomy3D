import { useState } from 'react';
import type { CliDeviceState } from '../../sim/cli';

type WinBoxTab =
  | 'interfaces'
  | 'bridge'
  | 'ip'
  | 'routes'
  | 'firewall'
  | 'ppp'
  | 'queues'
  | 'log';

interface WinBoxPanelProps {
  state: CliDeviceState;
  onRunCommand: (cmd: string) => void;
}

/**
 * Optional WinBox-style GUI panels for MikroTik RouterOS, bound live to the
 * exact same CliDeviceState mutated by the terminal.
 */
export function WinBoxPanel({ state, onRunCommand }: WinBoxPanelProps) {
  const [tab, setTab] = useState<WinBoxTab>('interfaces');

  const tabs: Array<[WinBoxTab, string]> = [
    ['interfaces', 'Interfaces'],
    ['bridge', 'Bridge Ports'],
    ['ip', 'IP Addresses'],
    ['routes', 'Routes'],
    ['firewall', 'Firewall'],
    ['ppp', 'PPP Active'],
    ['queues', 'Queues'],
    ['log', 'Log'],
  ];

  return (
    <div className="rounded-[12px] border border-white/[0.1] bg-[#0B1018] overflow-hidden">
      <div className="flex flex-wrap gap-1 border-b border-white/[0.08] bg-[#131C2A] p-2">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
              tab === id
                ? 'bg-[#22D3EE]/20 text-[#22D3EE] border border-[#22D3EE]/40'
                : 'text-slate-300 hover:bg-white/5 border border-transparent'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="p-3 text-xs font-mono text-slate-300 max-h-[260px] overflow-y-auto space-y-1.5">
        {tab === 'interfaces' && (
          <table className="w-full text-left">
            <thead className="text-slate-400 border-b border-white/10">
              <tr><th className="py-1">Name</th><th>Type</th><th>State</th><th>Speed</th></tr>
            </thead>
            <tbody>
              {state.interfaces.map((i) => (
                <tr key={i.name} className="border-b border-white/5">
                  <td className="py-1 text-cyan-300">{i.name}</td>
                  <td>{i.type}</td>
                  <td className={i.linkUp ? 'text-emerald-300' : 'text-rose-300'}>{i.linkUp ? 'R' : 'D'}</td>
                  <td>{i.speed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'bridge' && (
          state.bridgePorts.length === 0
            ? <p className="font-sans text-slate-400">No bridge ports configured yet.</p>
            : state.bridgePorts.map((bp) => (
                <div key={bp.id} className="flex justify-between border-b border-white/5 py-1">
                  <span>{bp.iface} → {bp.bridge}</span>
                  <span className="text-amber-300">PVID {bp.pvid}</span>
                </div>
              ))
        )}

        {tab === 'ip' && (
          state.ipAddresses.map((ip) => (
            <div key={ip.id} className="flex justify-between border-b border-white/5 py-1">
              <span className="text-cyan-300">{ip.address}</span>
              <span>{ip.iface}</span>
            </div>
          ))
        )}

        {tab === 'routes' && (
          state.routes.map((r) => (
            <div key={r.id} className="flex justify-between border-b border-white/5 py-1">
              <span>{r.dst}</span>
              <span className="text-emerald-300">via {r.gateway} ({r.protocol})</span>
            </div>
          ))
        )}

        {tab === 'firewall' && (
          state.firewallRules.length === 0
            ? <p className="font-sans text-slate-400">No firewall rules configured yet.</p>
            : state.firewallRules.map((f) => (
                <div key={f.id} className="flex justify-between border-b border-white/5 py-1">
                  <span>[{f.table}/{f.chain}] {f.action}</span>
                  <span className="text-slate-400">{f.comment ?? f.packets + ' pkt'}</span>
                </div>
              ))
        )}

        {tab === 'ppp' && (
          state.pppActive.length === 0
            ? (
                <div className="space-y-2 font-sans text-slate-400">
                  <p>No active PPP sessions.</p>
                  <button
                    type="button"
                    onClick={() => onRunCommand('/ppp active print')}
                    className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200 cursor-pointer"
                  >
                    Refresh from CLI
                  </button>
                </div>
              )
            : state.pppActive.map((a) => (
                <div key={a.id} className="flex justify-between border-b border-white/5 py-1">
                  <span className="text-emerald-300">{a.name} ({a.service})</span>
                  <span>{a.address} · {a.profile}</span>
                </div>
              ))
        )}

        {tab === 'queues' && (
          state.queues.length === 0
            ? <p className="font-sans text-slate-400">No simple queues configured yet.</p>
            : state.queues.map((q) => (
                <div key={q.id} className="flex justify-between border-b border-white/5 py-1">
                  <span>{q.name} ({q.target})</span>
                  <span className="text-amber-300">{q.maxLimit}</span>
                </div>
              ))
        )}

        {tab === 'log' && (
          state.logs.slice(-15).reverse().map((l, idx) => (
            <div key={idx} className="border-b border-white/5 py-1">
              <span className="text-slate-500">{l.time}</span>{' '}
              <span className={l.severity === 'warning' || l.severity === 'error' ? 'text-amber-300' : 'text-cyan-300'}>{l.topic}</span>{' '}
              {l.message}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cpu,
  Network,
  Play,
  RotateCcw,
  ShieldAlert,
  Terminal,
  Users,
  WifiOff,
} from 'lucide-react';
import { SimTerminalPanel } from '../cli/SimTerminalPanel';
import { LabFaultDrawer } from '../sim-teach/LabFaultDrawer';
import {
  ISP_NOC_ACCESS_VLANS,
  ISP_NOC_LAYOUT,
  ISP_NOC_PACKAGES,
  ISP_NOC_STP_BRIDGES,
  ISP_NOC_STP_LINKS,
  NOT_SIMULATED_FEATURES,
  buildIspNocPracticeLab,
  computeStpTopology,
  evaluateL2SwitchFrame,
  lookupL3Route,
  runQueueThroughputTest,
  simulateTraceroute,
  stepBgpPeer,
  stepOspfNeighbor,
  type AnimatedPacketVisual,
  type BgpPeer,
  type OspfNeighbor,
  type StpTopologyResult,
} from '../../sim/network';
import type { SimEvent } from '../../sim/types';

type InspectorTab = 'mac' | 'vlan' | 'stp' | 'l3' | 'firewall' | 'bng' | 'events';

interface EdgeSpec {
  id: string;
  from: string;
  to: string;
  label: string;
}

const TOPOLOGY_EDGES: EdgeSpec[] = [
  { id: 'l-iig-core', from: 'iig', to: 'noc-core', label: '10G BGP' },
  { id: 'l-core-nttn', from: 'noc-core', to: 'nttn', label: '10G OSPF' },
  { id: 'l-nttn-pop', from: 'nttn', to: 'pop-bng', label: '10G DWDM' },
  { id: 'l-pop-acc', from: 'pop-bng', to: 'acc-sw', label: '10G Trunk' },
  { id: 'l-acc-dia', from: 'acc-sw', to: 'cust-dia', label: 'V200 DIA' },
  { id: 'l-acc-pppoe', from: 'acc-sw', to: 'cust-pppoe', label: 'V100 PPPoE' },
  { id: 'l-acc-pptp', from: 'acc-sw', to: 'cust-pptp', label: 'V500 PPTP' },
  { id: 'l-acc-dual', from: 'acc-sw', to: 'cust-dual', label: 'V300+400' },
];

const PACKET_COLORS: Record<AnimatedPacketVisual['kind'], string> = {
  unicast: '#22D3EE',
  broadcast: '#FBBF24',
  flood: '#A78BFA',
  drop: '#F87171',
  pppoe: '#34D399',
  bgp: '#C084FC',
  ospf: '#38BDF8',
};

function Badge({ source }: { source: 'datasheet' | 'typical' | 'simulated' | 'not simulated' }) {
  const styles =
    source === 'not simulated'
      ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
      : source === 'typical'
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
        : 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300';
  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-xs tracking-wider ${styles}`}>
      {source}
    </span>
  );
}

export function NetworkSimLabPage() {
  const labRef = useRef(buildIspNocPracticeLab(2026));
  const [tab, setTab] = useState<InspectorTab>('bng');
  const [revision, setRevision] = useState(0);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [nttnCut, setNttnCut] = useState(false);
  const [statusLine, setStatusLine] = useState('Ready — ISP NOC Engineering Practice Lab (GNS3 CHR topology)');
  const [packets, setPackets] = useState<AnimatedPacketVisual[]>([]);
  const [packetProgress, setPacketProgress] = useState<Record<string, number>>({});
  const [stpState, setStpState] = useState<StpTopologyResult>(() =>
    computeStpTopology(ISP_NOC_STP_BRIDGES, ISP_NOC_STP_LINKS(false)),
  );
  const [ospf, setOspf] = useState<OspfNeighbor>({
    routerId: '10.10.0.2',
    ip: '10.10.0.2',
    area: '0.0.0.0',
    state: 'Down',
    lastHelloMs: 0,
    advertisedPrefixes: ['100.64.10.0/24', '103.84.210.0/24'],
  });
  const [bgp, setBgp] = useState<BgpPeer>({
    peerIp: '103.84.200.1',
    remoteAs: 58717,
    localAs: 139001,
    state: 'Idle',
    prefixesReceived: [{ prefix: '0.0.0.0/0', asPath: [58717], localPref: 200, nextHop: '103.84.200.1' }],
    prefixesAdvertised: ['103.84.210.0/24'],
    keepaliveCount: 0,
  });
  const [events, setEvents] = useState<SimEvent[]>([]);
  const [throughputNote, setThroughputNote] = useState<string>('');
  const [tracerouteNote, setTracerouteNote] = useState<string[]>([]);

  const bump = () => {
    setEvents(labRef.current.sim.getEvents().slice(-30).reverse());
    setRevision((r) => r + 1);
  };

  // Animate active frame packets along SVG edges using requestAnimationFrame
  useEffect(() => {
    if (packets.length === 0) return;
    let raf = 0;
    const tick = () => {
      const now = performance.now();
      const nextProg: Record<string, number> = {};
      const alive: AnimatedPacketVisual[] = [];
      for (const p of packets) {
        const t = (now - p.timestampMs) / 700;
        if (t < 1) {
          nextProg[p.id] = t;
          alive.push(p);
        }
      }
      setPacketProgress(nextProg);
      if (alive.length !== packets.length) setPackets(alive);
      if (alive.length > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [packets]);

  const spawnHopChain = (chain: string[], kind: AnimatedPacketVisual['kind'], label: string) => {
    const base = performance.now();
    const created: AnimatedPacketVisual[] = [];
    for (let i = 0; i < chain.length - 1; i++) {
      created.push({
        id: `pkt-${base}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        flowId: `flow-${base}`,
        fromDeviceId: chain[i],
        toDeviceId: chain[i + 1],
        kind,
        label,
        color: PACKET_COLORS[kind],
        timestampMs: base + i * 260,
      });
    }
    setPackets((prev) => [...prev.slice(-24), ...created]);
  };

  const nodeById = useMemo(() => new Map(ISP_NOC_LAYOUT.map((n) => [n.id, n])), []);

  const handleReset = () => {
    labRef.current = buildIspNocPracticeLab(2026);
    setLoopEnabled(false);
    setNttnCut(false);
    setStpState(computeStpTopology(ISP_NOC_STP_BRIDGES, ISP_NOC_STP_LINKS(false)));
    setOspf({ routerId: '10.10.0.2', ip: '10.10.0.2', area: '0.0.0.0', state: 'Down', lastHelloMs: 0, advertisedPrefixes: ['100.64.10.0/24', '103.84.210.0/24'] });
    setBgp({ peerIp: '103.84.200.1', remoteAs: 58717, localAs: 139001, state: 'Idle', prefixesReceived: [{ prefix: '0.0.0.0/0', asPath: [58717], localPref: 200, nextHop: '103.84.200.1' }], prefixesAdvertised: ['103.84.210.0/24'], keepaliveCount: 0 });
    setThroughputNote('');
    setTracerouteNote([]);
    setPackets([]);
    setStatusLine('Lab reset to clean baseline');
    bump();
  };

  const handlePingChain = () => {
    const { sim, accessMacTable } = labRef.current;
    if (nttnCut) {
      setStatusLine('PING 103.84.200.1 FAILED — NTTN link cut (loss 100%)');
      spawnHopChain(['cust-dia', 'acc-sw', 'pop-bng'], 'drop', 'DROP');
      bump();
      return;
    }
    // Learn customer & uplink MAC on access switch so panel displays live MACs
    accessMacTable.learn('02:aa:00:00:02:00', 'eth1', 200, sim.getSnapshot().clock.simTimeMs);
    accessMacTable.learn('02:aa:00:00:ff:01', 'sfp1', 200, sim.getSnapshot().clock.simTimeMs);
    const res = sim.runCommand('cust-dia', 'ping 103.84.200.1');
    sim.step(300);
    spawnHopChain(['cust-dia', 'acc-sw', 'pop-bng', 'nttn', 'noc-core', 'iig'], 'unicast', 'ICMP');
    setStatusLine(`Ping chain OK: ${res.output[0]}`);
    const hops = simulateTraceroute([
      { deviceId: 'pop-bng', ip: '103.84.210.9', rttMs: 0.9 },
      { deviceId: 'noc-core', ip: '10.10.0.1', rttMs: 2.3 },
      { deviceId: 'iig', ip: '103.84.200.1', rttMs: 4.1 },
    ]);
    setTracerouteNote(hops.map((h) => `TTL ${h.ttl}  ${h.ip.padEnd(15)} ${h.rttMs} ms  (${h.icmpType})`));
    bump();
  };

  const handleBroadcastFlood = () => {
    const { accessMacTable, sim } = labRef.current;
    const decision = evaluateL2SwitchFrame({
      inPort: ISP_NOC_ACCESS_VLANS[1],
      allPorts: ISP_NOC_ACCESS_VLANS,
      upPortIds: new Set(['sfp1', 'eth1', 'eth2', 'eth3', 'eth4']),
      macTable: accessMacTable,
      srcMac: '02:cc:00:00:00:11',
      dstMac: 'ff:ff:ff:ff:ff:ff',
      ingressVlans: [],
      simTimeMs: sim.getSnapshot().clock.simTimeMs,
    });
    spawnHopChain(['cust-dia', 'acc-sw', 'pop-bng'], 'broadcast', 'BCAST');
    setTab('mac');
    setStatusLine(`L2 Flood: ${decision.reason}`);
    bump();
  };

  const handleUnknownUnicastFlood = () => {
    const { accessMacTable, sim } = labRef.current;
    const decision = evaluateL2SwitchFrame({
      inPort: ISP_NOC_ACCESS_VLANS[4],
      allPorts: ISP_NOC_ACCESS_VLANS,
      upPortIds: new Set(['sfp1', 'eth1', 'eth2', 'eth3', 'eth4']),
      macTable: accessMacTable,
      srcMac: '02:dd:00:00:03:00',
      dstMac: '02:99:99:99:99:99',
      ingressVlans: [300],
      simTimeMs: sim.getSnapshot().clock.simTimeMs,
    });
    spawnHopChain(['cust-dual', 'acc-sw', 'pop-bng'], 'flood', 'FLOOD');
    setTab('vlan');
    setStatusLine(`Unknown-unicast: ${decision.reason}`);
    bump();
  };

  const handleToggleStpLoop = () => {
    const next = !loopEnabled;
    setLoopEnabled(next);
    const computed = computeStpTopology(
      ISP_NOC_STP_BRIDGES,
      ISP_NOC_STP_LINKS(next),
      stpState.topologyChanges,
      stpState.blockedPorts.map((p) => `${p.deviceId}:${p.portId}`).sort().join(','),
    );
    setStpState(computed);
    setTab('stp');
    setStatusLine(
      computed.loopDetected
        ? `STP loop detected! Blocked ${computed.blockedPorts.map((p) => `${p.deviceId}:${p.portId}`).join(', ')} (TCN #${computed.topologyChanges})`
        : 'STP loop removed — single loop-free path active',
    );
  };

  const handleRunPppoe = () => {
    const { bng, nat, sim } = labRef.current;
    const now = sim.getSnapshot().clock.simTimeMs;
    const ok1 = bng.connectPppoe({ username: 'dhk-home-101', password: 'secret', callerMac: 'e0:67:b3:9a:1c:04', authMethod: 'chap', simTimeMs: now });
    bng.connectPppoe({ username: 'dhk-plus-202', password: 'secret', callerMac: '74:9d:79:4b:22:d1', authMethod: 'chap', simTimeMs: now });
    bng.connectTunnelSubscriber({ protocol: 'pptp', username: 'branch-pptp', password: 'vpnpass', callerMac: '48:fd:8e:12:67:aa', simTimeMs: now });
    // Rejected RADIUS test
    bng.connectPppoe({ username: 'dhk-pro-303', password: 'wrong', callerMac: 'aa:bb:cc:dd:ee:01', authMethod: 'chap', simTimeMs: now });

    // CGNAT port block allocation for Home 10M subscriber
    if (ok1.session) {
      nat.translate({ proto: 'tcp', srcIp: ok1.session.ip, srcPort: 54321, dstIp: '1.1.1.1', dstPort: 443, simTimeMs: now });
    }
    const qTest = runQueueThroughputTest(10, 45, 2);
    setThroughputNote(`Home 10M queue test (req 45 Mbps) -> achieved ${qTest.achievedMbps} Mbps (dropped ${qTest.droppedPct}%, capped=${qTest.cappedByQueue})`);
    spawnHopChain(['cust-pppoe', 'acc-sw', 'pop-bng'], 'pppoe', 'PPPoE');
    setTab('bng');
    setStatusLine(`PPPoE setup: ${ok1.stages.join(' -> ')} (${ok1.session?.ip ?? 'err'}) + CGNAT port block allocated`);
    bump();
  };

  const handleFirewallTest = () => {
    const { firewall } = labRef.current;
    const custToCust = firewall.evaluate({
      chain: 'forward',
      srcIp: '100.64.10.2',
      dstIp: '172.16.50.10',
      proto: 'icmp',
      connectionState: 'new',
    });
    const bogon = firewall.evaluate({
      chain: 'forward',
      srcIp: '198.18.1.5',
      dstIp: '103.84.200.1',
      proto: 'tcp',
      dstPort: 443,
    });
    const toIig = firewall.evaluate({
      chain: 'forward',
      srcIp: '100.64.10.2',
      dstIp: '8.8.8.8',
      proto: 'udp',
      dstPort: 53,
    });
    spawnHopChain(['cust-pppoe', 'acc-sw', 'pop-bng'], 'drop', 'FW DROP');
    setTab('firewall');
    setStatusLine(`FW test: cust->cust=${custToCust.action} (${custToCust.matchedRuleId}), bogon=${bogon.action} (${bogon.table}), internet=${toIig.action}`);
    bump();
  };

  const handleAdvanceRouting = () => {
    const now = labRef.current.sim.getSnapshot().clock.simTimeMs;
    let o = ospf;
    o = stepOspfNeighbor(o, 'hello-rx', now).neighbor;
    o = stepOspfNeighbor(o, 'bidirectional-hello', now).neighbor;
    o = stepOspfNeighbor(o, 'lsa-sync', now).neighbor;
    setOspf(o);

    let b = bgp;
    b = stepBgpPeer(b, 'start');
    b = stepBgpPeer(b, 'tcp-open');
    b = stepBgpPeer(b, 'keepalive-rx');
    setBgp(b);

    spawnHopChain(['iig', 'noc-core', 'nttn', 'pop-bng'], 'bgp', 'BGP/OSPF');
    setTab('l3');
    setStatusLine(`OSPF=${o.state}, BGP=${b.state} (AS${b.localAs} <-> AS${b.remoteAs})`);
    bump();
  };

  const handleToggleNttnCut = () => {
    const next = !nttnCut;
    setNttnCut(next);
    labRef.current.sim.setLinkState('l-core-nttn', next ? 'down' : 'up');
    setStatusLine(next ? 'NTTN fiber cut injected — POP isolated from NOC-CORE' : 'NTTN fiber restored — POP back online');
    bump();
  };

  // Re-evaluate snapshots when revision bumps
  const macEntries = useMemo(() => labRef.current.accessMacTable.list(), [revision]);
  const bngSessions = useMemo(() => labRef.current.bng.getActiveSessions(), [revision]);
  const radiusLogs = useMemo(() => labRef.current.bng.getRadiusLog(), [revision]);
  const fwRules = useMemo(() => labRef.current.firewall.getRules(), [revision]);
  const cgnatBlocks = useMemo(() => labRef.current.nat.getCgnatBlocks(), [revision]);
  const lpmDemo = useMemo(
    () => lookupL3Route({ dstIp: '100.64.10.55', routes: labRef.current.coreRoutes }),
    [revision],
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono tracking-wider text-[#22D3EE]">
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Phase SIM-2 · ISP NOC Engineering Practice Lab (GNS3 CHR)</span>
            <Badge source="simulated" />
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
            L2 / L3 / Firewall / BNG Subscriber Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Interactive reference chain: IIG → NOC-CORE → NTTN → POP-BNG → Access Switch → Customers with BDT packages, VLAN isolation, STP loop blocking, firewall chains, CGNAT port blocks, and PPPoE token-bucket rate limiting.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-2 self-start rounded-[10px] border border-white/[0.1] bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#172033] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset Lab
        </button>
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={handlePingChain} className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#22D3EE] px-3 py-2 text-xs font-semibold text-[#0B0F17] hover:bg-[#38DFFA] cursor-pointer">
          <Play className="h-3.5 w-3.5" aria-hidden="true" />
          Ping Full Chain
        </button>
        <button type="button" onClick={handleBroadcastFlood} className="rounded-[10px] border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-medium text-amber-200 hover:bg-amber-400/20 cursor-pointer">
          Broadcast Flood
        </button>
        <button type="button" onClick={handleUnknownUnicastFlood} className="rounded-[10px] border border-violet-400/30 bg-violet-400/10 px-3 py-2 text-xs font-medium text-violet-200 hover:bg-violet-400/20 cursor-pointer">
          Unknown-Unicast Flood
        </button>
        <button type="button" onClick={handleToggleStpLoop} className={`rounded-[10px] border px-3 py-2 text-xs font-medium cursor-pointer ${loopEnabled ? 'border-rose-400/50 bg-rose-500/20 text-rose-200' : 'border-white/[0.1] bg-[#111827] text-slate-200 hover:bg-[#172033]'}`}>
          {loopEnabled ? 'Remove STP Loop' : 'Trigger STP Loop'}
        </button>
        <button type="button" onClick={handleAdvanceRouting} className="rounded-[10px] border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200 hover:bg-sky-500/20 cursor-pointer">
          Converge OSPF & BGP
        </button>
        <button type="button" onClick={handleRunPppoe} className="rounded-[10px] border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 cursor-pointer">
          Run PPPoE + Queue Test
        </button>
        <button type="button" onClick={handleFirewallTest} className="rounded-[10px] border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20 cursor-pointer">
          Firewall Isolation Test
        </button>
        <button type="button" onClick={handleToggleNttnCut} className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-2 text-xs font-medium cursor-pointer ${nttnCut ? 'border-rose-500 bg-rose-600/30 text-rose-100' : 'border-white/[0.1] bg-[#111827] text-slate-200 hover:bg-[#172033]'}`}>
          <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
          {nttnCut ? 'Restore NTTN Link' : 'Cut NTTN Link'}
        </button>
      </div>

      {/* Main grid: topology canvas + side inspection panel */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Topology Canvas */}
        <div className="xl:col-span-7 space-y-3">
          <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span className="font-mono">{statusLine}</span>
              <div className="flex items-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#22D3EE]" />Unicast</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#FBBF24]" />Broadcast</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#A78BFA]" />Flood</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#F87171]" />Drop</span>
              </div>
            </div>

            <svg viewBox="0 0 1000 400" className="h-[340px] w-full rounded-[12px] bg-[#090E18]">
              {/* Primary topology links */}
              {TOPOLOGY_EDGES.map((e) => {
                const a = nodeById.get(e.from)!;
                const b = nodeById.get(e.to)!;
                const isCut = e.id === 'l-core-nttn' && nttnCut;
                return (
                  <g key={e.id}>
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={isCut ? 'var(--status-red)' : 'var(--border-strong)'}
                      strokeWidth={isCut ? 3 : 2.5}
                      strokeDasharray={isCut ? '7 6' : undefined}
                    />
                    <text
                      x={(a.x + b.x) / 2}
                      y={(a.y + b.y) / 2 - 8}
                      textAnchor="middle"
                      fill={isCut ? 'var(--status-red)' : 'var(--text-muted)'}
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {isCut ? 'LINK CUT' : e.label}
                    </text>
                  </g>
                );
              })}

              {/* Optional redundant STP loop link */}
              {loopEnabled && (
                <g>
                  <path
                    d="M 250 175 Q 495 30 740 175"
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2.5"
                    strokeDasharray="6 5"
                  />
                  <text x="495" y="92" textAnchor="middle" fill="var(--status-amber)" fontSize="10" fontFamily="monospace">
                    STP BLOCKED (ALT: {stpState.blockedPorts.map((p) => `${p.deviceId}:${p.portId}`).join(', ')})
                  </text>
                </g>
              )}

              {/* Animated frames */}
              {packets.map((p) => {
                const a = nodeById.get(p.fromDeviceId);
                const b = nodeById.get(p.toDeviceId);
                const t = packetProgress[p.id];
                if (!a || !b || t === undefined || t < 0 || t > 1) return null;
                const cx = a.x + (b.x - a.x) * t;
                const cy = a.y + (b.y - a.y) * t;
                return (
                  <g key={p.id}>
                    <circle cx={cx} cy={cy} r="9" fill={p.color} opacity="0.28" />
                    <circle cx={cx} cy={cy} r="5" fill={p.color} />
                    <text x={cx} y={cy - 12} textAnchor="middle" fill={p.color} fontSize="9" fontFamily="monospace">
                      {p.label}
                    </text>
                  </g>
                );
              })}

              {/* Devices */}
              {ISP_NOC_LAYOUT.map((node) => (
                <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                  <rect
                    x="-54"
                    y="-26"
                    width="108"
                    height="52"
                    rx="10"
                    fill="var(--surface-solid)"
                    stroke={node.color}
                    strokeWidth="1.5"
                  />
                  <text y="-6" textAnchor="middle" fill="var(--text-primary)" fontSize="11" fontWeight="600" fontFamily="monospace">
                    {node.label}
                  </text>
                  <text y="9" textAnchor="middle" fill="var(--text-muted)" fontSize="8.5" fontFamily="monospace">
                    {node.ip}
                  </text>
                  <text y="21" textAnchor="middle" fill={node.color} fontSize="8" fontFamily="monospace">
                    {node.role.slice(0, 22)}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          {/* Traceroute + Throughput quick outputs */}
          {(tracerouteNote.length > 0 || throughputNote) && (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {tracerouteNote.length > 0 && (
                <div className="rounded-[12px] border border-white/[0.08] bg-[#0F1623] p-3 font-mono text-xs text-slate-300">
                  <div className="mb-1 flex items-center justify-between text-cyan-300">
                    <span>Traceroute (TTL hops)</span>
                    <Badge source="simulated" />
                  </div>
                  {tracerouteNote.map((line) => (
                    <div key={line}>{line}</div>
                  ))}
                </div>
              )}
              {throughputNote && (
                <div className="rounded-[12px] border border-white/[0.08] bg-[#0F1623] p-3 font-mono text-xs text-emerald-200">
                  <div className="mb-1 flex items-center justify-between text-emerald-300">
                    <span>Token-Bucket Queue Test</span>
                    <Badge source="simulated" />
                  </div>
                  <div>{throughputNote}</div>
                </div>
              )}
            </div>
          )}

          {/* BDT Package Reference */}
          <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">ISP Packages (BDT / Typical BD POP)</h2>
              <Badge source="typical" />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {ISP_NOC_PACKAGES.map((pkg) => (
                <div key={pkg.id} className="rounded-[10px] border border-white/[0.06] bg-[#111827] px-3 py-2 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-100">
                    <span>{pkg.name}</span>
                    <span className="font-mono text-emerald-300">{pkg.monthlyBdt} BDT</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-slate-400">
                    {pkg.service.toUpperCase()} · {pkg.downloadMbps}/{pkg.uploadMbps} Mbps · VLAN {pkg.vlanId}
                    {pkg.dualVlanId ? `+${pkg.dualVlanId}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Inspection Panel */}
        <div className="xl:col-span-5 flex flex-col rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-4">
          <div className="flex flex-wrap gap-1.5 border-b border-white/[0.06] pb-3">
            {([
              ['mac', 'MAC', Cpu],
              ['vlan', 'VLAN', Network],
              ['stp', 'STP', Activity],
              ['l3', 'L3/BGP', Network],
              ['firewall', 'FW/CGNAT', ShieldAlert],
              ['bng', 'PPPoE/BNG', Users],
              ['events', 'Events', Terminal],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                  tab === key
                    ? 'bg-[#22D3EE]/16 text-[#22D3EE] border border-[#22D3EE]/30'
                    : 'bg-[#111827] text-slate-400 hover:text-slate-200 border border-white/[0.05]'
                }`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto text-xs space-y-3 max-h-[430px]">
            {tab === 'mac' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span>ACCESS-SW MAC Table ({macEntries.length})</span>
                  <Badge source="simulated" />
                </div>
                {macEntries.length === 0 ? (
                  <p className="text-slate-400">Run Ping Full Chain or Broadcast Flood to learn MAC entries.</p>
                ) : (
                  <table className="w-full font-mono text-xs text-slate-300">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-left text-slate-400">
                        <th className="py-1">MAC</th>
                        <th>VLAN</th>
                        <th>Port</th>
                      </tr>
                    </thead>
                    <tbody>
                      {macEntries.map((m) => (
                        <tr key={`${m.vlan}-${m.mac}`} className="border-b border-white/[0.04]">
                          <td className="py-1 text-cyan-300">{m.mac}</td>
                          <td>{m.vlan}</td>
                          <td>{m.portId}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {tab === 'vlan' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span>ACCESS-SW VLAN Port Table</span>
                  <Badge source="simulated" />
                </div>
                <table className="w-full font-mono text-xs text-slate-300">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-left text-slate-400">
                      <th className="py-1">Port</th>
                      <th>Mode</th>
                      <th>PVID</th>
                      <th>Allowed</th>
                      <th>Flags</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ISP_NOC_ACCESS_VLANS.map((p) => (
                      <tr key={p.portId} className="border-b border-white/[0.04]">
                        <td className="py-1 text-cyan-300">{p.portId}</td>
                        <td>{p.mode}</td>
                        <td>{p.pvid}</td>
                        <td>{p.allowedVlans ? p.allowedVlans.join(',') : '-'}</td>
                        <td className="text-amber-300">
                          {p.isolated ? 'ISOLATED' : ''}
                          {p.stormLimitFps ? ` STORM:${p.stormLimitFps}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'stp' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span>RSTP State · Root: {stpState.rootBridgeId}</span>
                  <Badge source="simulated" />
                </div>
                <div className="font-mono text-xs text-slate-300">
                  Loop detected: <span className={stpState.loopDetected ? 'text-amber-300' : 'text-emerald-300'}>{String(stpState.loopDetected)}</span> · TCN: {stpState.topologyChanges}
                </div>
                <table className="w-full font-mono text-xs text-slate-300">
                  <thead>
                    <tr className="border-b border-white/[0.08] text-left text-slate-400">
                      <th className="py-1">Bridge:Port</th>
                      <th>Role</th>
                      <th>State</th>
                      <th>Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(stpState.ports).map(([k, pr]) => (
                      <tr key={k} className="border-b border-white/[0.04]">
                        <td className="py-1">{k}</td>
                        <td>{pr.role}</td>
                        <td className={pr.state === 'blocking' ? 'text-rose-300' : pr.state === 'forwarding' ? 'text-emerald-300' : 'text-slate-500'}>
                          {pr.state}
                        </td>
                        <td>{Number.isFinite(pr.costToRoot) ? pr.costToRoot : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'l3' && (
              <div className="space-y-3 font-mono text-xs">
                <div className="flex items-center justify-between font-sans text-xs font-semibold text-slate-200">
                  <span>OSPF & BGP Control Plane</span>
                  <Badge source="simulated" />
                </div>
                <div className="rounded-[10px] border border-white/[0.06] bg-[#111827] p-2.5 text-slate-300">
                  OSPF Neighbor {ospf.routerId} (Area {ospf.area}):{' '}
                  <span className={ospf.state === 'Full' ? 'text-emerald-300' : 'text-amber-300'}>{ospf.state}</span>
                </div>
                <div className="rounded-[10px] border border-white/[0.06] bg-[#111827] p-2.5 text-slate-300">
                  BGP Peer {bgp.peerIp} (AS{bgp.localAs} ↔ AS{bgp.remoteAs}):{' '}
                  <span className={bgp.state === 'Established' ? 'text-emerald-300' : 'text-amber-300'}>{bgp.state}</span>
                </div>
                <div className="rounded-[10px] border border-white/[0.06] bg-[#111827] p-2.5 text-cyan-200">
                  LPM lookup 100.64.10.55 → {lpmDemo.reason}
                </div>
              </div>
            )}

            {tab === 'firewall' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span>Firewall Chains & Rule Counters</span>
                  <Badge source="simulated" />
                </div>
                <div className="space-y-1.5 font-mono text-xs">
                  {fwRules.map((r) => (
                    <div key={r.id} className="flex items-center justify-between rounded-[8px] border border-white/[0.06] bg-[#111827] px-2.5 py-1.5">
                      <div>
                        <span className="text-slate-400">[{r.table ?? 'filter'}/{r.chain}]</span>{' '}
                        <span className={r.action === 'drop' ? 'text-rose-300' : 'text-emerald-300'}>{r.action.toUpperCase()}</span>{' '}
                        <span className="text-slate-200">{r.comment ?? r.id}</span>
                      </div>
                      <span className="text-cyan-300">{r.packets} pkt</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 font-semibold text-slate-200">CGNAT Port Blocks ({cgnatBlocks.length})</div>
                {cgnatBlocks.map((b) => (
                  <div key={b.subscriberIp} className="rounded-[8px] border border-white/[0.06] bg-[#111827] px-2.5 py-1.5 font-mono text-xs text-amber-200">
                    {b.subscriberIp} → {b.publicIp}:{b.portStart}-{b.portEnd} ({b.blockSize} ports)
                  </div>
                ))}
              </div>
            )}

            {tab === 'bng' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between font-semibold text-slate-200">
                  <span>Active PPPoE / PPTP Sessions ({bngSessions.length})</span>
                  <Badge source="simulated" />
                </div>
                {bngSessions.length === 0 ? (
                  <p className="text-slate-400">Click "Run PPPoE + Queue Test" to run PADI/PADO/PADR/PADS + RADIUS auth + token-bucket capping.</p>
                ) : (
                  <div className="space-y-1.5 font-mono text-xs">
                    {bngSessions.map((s) => (
                      <div key={s.sessionId} className="rounded-[8px] border border-white/[0.06] bg-[#111827] px-2.5 py-1.5">
                        <div className="flex justify-between text-emerald-300">
                          <span>{s.username} ({s.service})</span>
                          <span>{s.ip}</span>
                        </div>
                        <div className="text-slate-400">
                          VLAN {s.vlanId} · {s.uploadMbps}M/{s.downloadMbps}M · {s.monthlyBdt} BDT · auth={s.authSource}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {radiusLogs.length > 0 && (
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-200">Simulated RADIUS Accounting</div>
                    {radiusLogs.map((rl, idx) => (
                      <div key={`${rl.username}-${idx}`} className={`font-mono text-xs ${rl.result === 'Access-Accept' ? 'text-emerald-300' : 'text-rose-300'}`}>
                        {rl.result} · {rl.username} · {rl.reason}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'events' && (
              <div className="space-y-1 font-mono text-xs text-slate-300">
                {events.length === 0 ? (
                  <p className="font-sans text-slate-400">No simulation events yet.</p>
                ) : (
                  events.map((ev) => (
                    <div key={ev.seq} className="border-b border-white/[0.04] py-1">
                      <span className="text-slate-500">[{(ev.simTimeMs / 1000).toFixed(2)}s]</span>{' '}
                      <span className={ev.severity === 'warn' || ev.severity === 'error' ? 'text-amber-300' : 'text-cyan-300'}>
                        {ev.kind}
                      </span>{' '}
                      {ev.message}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Transparent "not simulated" disclosure */}
          <div className="border-t border-white/[0.06] pt-3">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-300">
              <span>Unsupported Scope Disclosure</span>
              <Badge source="not simulated" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {NOT_SIMULATED_FEATURES.slice(0, 5).map((f) => (
                <span key={f.feature} className="rounded border border-white/[0.08] bg-[#111827] px-2 py-0.5 text-xs text-slate-400">
                  {f.area}: {f.feature}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Multi-Vendor CLI Terminal + WinBox GUI (Phase SIM-4) */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Terminal className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <span>Live CLI Terminal & WinBox GUI (POP-RTR)</span>
        </div>
        <SimTerminalPanel defaultVendor="routeros" hostname="POP-RTR" model="CCR2116-12G-4S+" />
      </div>

      {/* Shared 17-Fault Injection Panel */}
      <LabFaultDrawer labTitle="ISP NOC Sim Lab" />
    </div>
  );
}

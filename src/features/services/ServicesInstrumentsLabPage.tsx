import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Cpu,
  Gauge,
  Radio,
  Server,
  ShieldCheck,
  Wifi,
} from 'lucide-react';
import { LabFaultDrawer } from '../sim-teach/LabFaultDrawer';
import {
  AaaServer,
  CdnEdgeNode,
  FIVE_G_LOGICAL_INTERFACES,
  SdnController,
  detectChannelOverlap,
  evaluateClientRoaming,
  evaluateCrossDeviceFiberFault,
  evaluatePduPower,
  evaluateRackCooling,
  evaluateUpfUserPlane,
  filterCapturedPackets,
  readFiberIdentifier,
  readOlsOutput,
  runCableTester,
  runVflCheck,
  stepUpsState,
  type AccessPointState,
  type CapturedPacket,
  type UpsState,
  type WifiClientState,
  type WiremapFault,
} from '../../sim/devices';

const SAMPLE_PACKETS: CapturedPacket[] = [
  { no: 1, timeMs: 12, src: '100.64.10.2', dst: '1.1.1.1', proto: 'DNS', bytes: 74, info: 'Standard query A example.com' },
  { no: 2, timeMs: 18, src: 'e0:67:b3:10:00:01', dst: 'ff:ff:ff:ff:ff:ff', proto: 'PPPoE', bytes: 64, info: 'PADI Active Discovery Initiation' },
  { no: 3, timeMs: 25, src: '103.84.210.10', dst: '103.84.200.1', proto: 'ICMP', bytes: 64, info: 'Echo request seq=1 ttl=64' },
  { no: 4, timeMs: 31, src: '100.64.10.2', dst: '203.0.113.50', proto: 'HTTP', bytes: 1420, info: 'GET /cdn/video-chunk.m4s' },
];

export function ServicesInstrumentsLabPage() {
  // Cross-device fiber fault state
  const [dirtyDb, setDirtyDb] = useState(0);
  const [fiberCut, setFiberCut] = useState(false);
  const [cableFault, setCableFault] = useState<WiremapFault>('pass');
  const [protoFilter, setProtoFilter] = useState('all');

  // Wireless AP/WLC state
  const [clientDist, setClientDist] = useState(8);
  const [ap2Channel, setAp2Channel] = useState(6);

  // PDU / UPS / Cooling state
  const [mainsPresent, setMainsPresent] = useState(true);
  const [fanFailed, setFanFailed] = useState(false);
  const [outlet2On, setOutlet2On] = useState(true);

  // Service nodes
  const aaaRef = useRef((() => {
    const a = new AaaServer();
    a.addUser({ username: 'dhk-home-101', password: 'secret', role: 'subscriber-pppoe', rateLimit: '10M/10M' });
    a.addUser({ username: 'noc-admin', password: 'adminpass', role: 'admin' });
    return a;
  })());
  const cdnRef = useRef(new CdnEdgeNode());
  const sdnRef = useRef(new SdnController());
  const [svcLog, setSvcLog] = useState<string[]>([]);
  const [upsTick, setUpsTick] = useState(0);

  const cross = useMemo(
    () =>
      evaluateCrossDeviceFiberFault({
        ponClass: 'B+',
        feederKm: 2.5,
        dropKm: 0.8,
        splitterLossDb: 17.2,
        dirtyConnectorDb: dirtyDb,
        dirtyAtKm: 2.65,
        fiberCut,
      }),
    [dirtyDb, fiberCut],
  );

  const ols = useMemo(() => readOlsOutput(true, 1310, '1kHz'), []);
  const vfl = useMemo(() => runVflCheck(true, fiberCut || dirtyDb >= 5, 2650), [fiberCut, dirtyDb]);
  const fibId = useMemo(
    () => readFiberIdentifier({ rxPowerDbm: cross.opm.powerDbm, direction: 'left-to-right', tone: '1kHz' }),
    [cross.opm.powerDbm],
  );
  const cable = useMemo(() => runCableTester(cableFault, 42), [cableFault]);
  const packets = useMemo(() => filterCapturedPackets(SAMPLE_PACKETS, protoFilter), [protoFilter]);

  const aps: AccessPointState[] = useMemo(
    () => [
      { id: 'ap1', name: 'AP-Lobby', ssid: 'ISP-Corp', security: 'wpa3-sae', band: '2.4GHz', channel: 1, txPowerDbm: 20, maxClients: 64, poeClass: '802.3at', poeDrawW: 16.5, poweredOn: true, adoptionState: 'online', xMeters: 0, yMeters: 0, connectedClients: [] },
      { id: 'ap2', name: 'AP-NOC', ssid: 'ISP-Corp', security: 'wpa3-sae', band: '2.4GHz', channel: ap2Channel, txPowerDbm: 20, maxClients: 64, poeClass: '802.3at', poeDrawW: 15.0, poweredOn: true, adoptionState: 'online', xMeters: 22, yMeters: 0, connectedClients: [] },
    ],
    [ap2Channel],
  );
  const clientRes = useMemo(() => {
    const c: WifiClientState = { id: 'c1', name: 'Engineer-Laptop', xMeters: clientDist, yMeters: 0, associatedApId: 'ap1', rssiDbm: -55, roamCount: 0 };
    return evaluateClientRoaming(c, aps, 1);
  }, [clientDist, aps]);
  const overlaps = useMemo(() => detectChannelOverlap(aps), [aps]);

  const pdu = useMemo(
    () =>
      evaluatePduPower(
        [
          { outletId: 'out1', label: 'CCR2116 Core', on: true, connectedDeviceId: 'noc-core', loadWatts: 72 },
          { outletId: 'out2', label: 'OLT Chassis', on: outlet2On, connectedDeviceId: 'olt-1', loadWatts: 185 },
          { outletId: 'out3', label: 'AAA/CDN Server', on: true, connectedDeviceId: 'srv-1', loadWatts: 240 },
        ],
        1800,
        true,
      ),
    [outlet2On],
  );

  const ups: UpsState = useMemo(() => {
    const base: UpsState = {
      mainsPresent,
      capacityWatts: 2700,
      batteryWh: 1800,
      batteryChargePct: 86,
      efficiency: 0.88,
      loadWatts: pdu.totalLoadWatts,
      runtimeMinutesEstimate: 0,
      status: mainsPresent ? 'online' : 'on-battery',
      source: 'simulated',
    };
    return stepUpsState(base, mainsPresent ? 0 : upsTick * 600);
  }, [mainsPresent, pdu.totalLoadWatts, upsTick]);

  const cooling = useMemo(
    () =>
      evaluateRackCooling({
        currentTempC: fanFailed ? 46 : 31,
        ambientTempC: 24,
        loadPct: 75,
        totalFans: 4,
        failedFans: fanFailed ? 4 : 0,
        deltaSec: fanFailed ? 40 : 10,
      }),
    [fanFailed],
  );

  const otdrPathD = useMemo(() => {
    const pts = cross.otdr.points;
    if (pts.length === 0) return '';
    const maxKm = Math.max(0.5, cross.otdr.totalLengthKm);
    return pts
      .map((p, idx) => {
        const x = 30 + (p.km / maxKm) * 520;
        const clamped = Math.max(-45, Math.min(0, p.dbmRelative));
        const y = 18 + (Math.abs(clamped) / 45) * 115;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [cross.otdr]);

  const pushServiceDemo = (kind: 'aaa-ok' | 'aaa-bad' | 'cdn' | 'sdn' | '5g') => {
    const t = Date.now();
    if (kind === 'aaa-ok') {
      const r = aaaRef.current.authenticate('noc-admin', 'adminpass', 'TACACS+', t);
      setSvcLog((p) => [`AAA ${r.reason}`, ...p.slice(0, 7)]);
    } else if (kind === 'aaa-bad') {
      const r = aaaRef.current.authenticate('dhk-home-101', 'wrong', 'RADIUS', t);
      setSvcLog((p) => [`AAA Reject: ${r.reason}`, ...p.slice(0, 7)]);
    } else if (kind === 'cdn') {
      const r = cdnRef.current.request('/video/chunk-1.m4s');
      setSvcLog((p) => [`CDN ${r.cacheStatus} (${r.latencyMs} ms, hit=${r.hitRatioPct}%) from ${r.servedFrom}`, ...p.slice(0, 7)]);
    } else if (kind === 'sdn') {
      const f = sdnRef.current.pushFlow({ id: `fl-${sdnRef.current.flows.length + 1}`, switchId: 'acc-sw', matchVlan: 100, outPort: 'sfp1', action: 'forward' });
      setSvcLog((p) => [`SDN pushed ${f.id}: VLAN ${f.matchVlan} -> ${f.outPort} (${f.action})`, ...p.slice(0, 7)]);
    } else {
      const u = evaluateUpfUserPlane({ subscriberIp: '10.60.0.5', dstIp: '8.8.8.8', sessionEstablished: true, upfOnline: true });
      setSvcLog((p) => [`5G UPF: ${u.path.join(' → ')}`, ...p.slice(0, 7)]);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 space-y-5">
      <div>
        <div className="flex items-center gap-2 font-mono text-xs tracking-wider text-[#22D3EE]">
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Phase SIM-5 · Remaining Device Classes & Cross-Device Consistency</span>
        </div>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-100">
          Test Instruments, Wireless, Power & Service Nodes Lab
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Inject a single dirty connector or fiber cut and watch OPM, OTDR, SFP DDM, ONU Rx/state, OLT logs, LEDs, and traffic forwarding update from one shared optical source of truth.
        </p>
      </div>

      {/* Cross-Device Fiber Fault Consistency Bar */}
      <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Activity className="h-4 w-4 text-cyan-400" aria-hidden="true" />
            <span>Single-Source-of-Truth Fiber Fault Injector</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[0, 3, 8, 12].map((db) => (
              <button
                key={db}
                type="button"
                onClick={() => {
                  setDirtyDb(db);
                  setFiberCut(false);
                }}
                className={`rounded border px-2.5 py-1 text-xs font-mono cursor-pointer ${
                  !fiberCut && dirtyDb === db
                    ? 'border-cyan-400 bg-cyan-400/20 text-cyan-200'
                    : 'border-white/10 bg-[#111827] text-slate-300'
                }`}
              >
                {db === 0 ? 'Clean (0 dB)' : `Dirty Connector (+${db} dB)`}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setFiberCut(!fiberCut)}
              className={`rounded border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                fiberCut ? 'border-rose-400 bg-rose-500/20 text-rose-200' : 'border-white/10 bg-[#111827] text-slate-300'
              }`}
            >
              {fiberCut ? 'Fiber Cut ACTIVE' : 'Inject Fiber Cut'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7 font-mono text-xs">
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">OPM Meter</div><div className="text-cyan-300 font-semibold">{cross.opm.powerDbm} dBm</div></div>
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">OTDR Loss</div><div className="text-sky-300 font-semibold">{cross.otdr.totalLossDb} dB</div></div>
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">SFP DDM Rx</div><div className={cross.ddmLowAlarm ? 'text-rose-300 font-semibold' : 'text-emerald-300 font-semibold'}>{cross.ddmRxDbm} dBm</div></div>
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">ONU State</div><div className={cross.onuState === 'O5' ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>{cross.onuState}</div></div>
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">LOS / PON LED</div><div className="text-slate-200">{cross.ledLosColor} / {cross.ledPonColor}</div></div>
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">Traffic</div><div className={cross.trafficForwarding ? 'text-emerald-300 font-semibold' : 'text-rose-300 font-semibold'}>{cross.trafficForwarding ? 'FORWARDING' : 'STOPPED'}</div></div>
          <div className="rounded bg-[#111827] p-2.5"><div className="text-slate-400">OLT Log</div><div className={cross.oltAlarm ? 'text-amber-300' : 'text-emerald-300'}>{cross.oltAlarm ?? 'OK'}</div></div>
        </div>
      </div>

      {/* OTDR + Other Instruments */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7 rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-2">
          <div className="flex items-center justify-between text-sm font-semibold text-slate-100">
            <span>OTDR Backscatter Trace (1310 nm)</span>
            <span className="font-mono text-xs text-slate-400">{cross.otdr.events.length} event(s)</span>
          </div>
          <svg viewBox="0 0 580 155" className="h-[155px] w-full rounded bg-[#090E18]">
            <line x1="30" y1="18" x2="30" y2="133" stroke="var(--border-strong)" strokeWidth="1" />
            <line x1="30" y1="133" x2="550" y2="133" stroke="var(--border-strong)" strokeWidth="1" />
            <path d={otdrPathD} fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" />
            <text x="34" y="147" fill="var(--text-muted)" fontSize="11" fontFamily="monospace">0 km</text>
            <text x="515" y="147" fill="var(--text-muted)" fontSize="11" fontFamily="monospace">{cross.otdr.totalLengthKm} km</text>
          </svg>
          <div className="flex flex-wrap gap-2 font-mono text-xs text-slate-300">
            <span className="rounded bg-[#111827] px-2 py-1">OLS: {ols.wavelengthNm} nm ({ols.modulation})</span>
            <span className="rounded bg-[#111827] px-2 py-1">VFL 650nm: {vfl.visibleFaultDetected ? 'FAULT VISIBLE' : 'PASS'}</span>
            <span className="rounded bg-[#111827] px-2 py-1">Identifier: {fibId.liveSignal ? `${fibId.direction} (${fibId.detectedTone})` : 'No signal'}</span>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3">
          <div className="flex items-center justify-between text-sm font-semibold text-slate-100">
            <span>Copper Cable Tester & Tap Capture</span>
            <select
              value={cableFault}
              onChange={(e) => setCableFault(e.target.value as WiremapFault)}
              className="rounded border border-white/10 bg-[#111827] px-2 py-1 text-xs text-slate-200"
            >
              <option value="pass">T568B Pass</option>
              <option value="open-pair">Open Pair (4-5)</option>
              <option value="short">Short Circuit</option>
              <option value="split-pair">Split Pair</option>
              <option value="crossover">Crossover</option>
            </select>
          </div>
          <div className="rounded bg-[#111827] p-2.5 font-mono text-xs text-slate-300">
            <div>Pins: [{cable.pins.join(', ')}] · {cable.lengthMeters} m · <span className={cable.maxSpeedLabel === '1000BASE-T' ? 'text-emerald-300' : 'text-amber-300'}>{cable.maxSpeedLabel}</span></div>
            <div className="text-slate-400 mt-0.5">{cable.note}</div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="font-semibold">Protocol Analyzer (SPAN Tap)</span>
            <select value={protoFilter} onChange={(e) => setProtoFilter(e.target.value)} className="rounded border border-white/10 bg-[#111827] px-2 py-0.5 text-xs">
              <option value="all">All</option>
              <option value="DNS">DNS</option>
              <option value="PPPoE">PPPoE</option>
              <option value="ICMP">ICMP</option>
              <option value="HTTP">HTTP</option>
            </select>
          </div>
          <div className="space-y-1 font-mono text-xs text-slate-300 max-h-[100px] overflow-y-auto">
            {packets.map((p) => (
              <div key={p.no} className="flex justify-between border-b border-white/5 py-0.5">
                <span className="text-cyan-300">{p.proto}</span>
                <span className="truncate px-2 text-slate-400">{p.info}</span>
                <span>{p.bytes}B</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Wireless, PDU/UPS/Cooling, Service Nodes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* AP/WLC */}
        <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Wifi className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>AP / WLC Roaming & Channels</span>
          </div>
          <label className="block space-y-1 text-slate-300">
            <span>Client Distance from AP-Lobby: <strong className="font-mono text-cyan-300">{clientDist} m</strong></span>
            <input type="range" min={1} max={22} value={clientDist} onChange={(e) => setClientDist(Number(e.target.value))} className="w-full" />
          </label>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">AP-NOC ch:</span>
            {[3, 6, 11].map((ch) => (
              <button key={ch} type="button" onClick={() => setAp2Channel(ch)} className={`rounded border px-2 py-0.5 font-mono cursor-pointer ${ap2Channel === ch ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200' : 'border-white/10 bg-[#111827]'}`}>
                ch {ch}
              </button>
            ))}
          </div>
          <div className="rounded bg-[#111827] p-2.5 font-mono text-slate-300 space-y-1">
            <div>Associated AP: <span className="text-emerald-300">{clientRes.client.associatedApId ?? 'none'}</span> ({clientRes.client.rssiDbm} dBm)</div>
            <div>PoE Draw: 16.5W + 15.0W (802.3at)</div>
            {overlaps.length > 0 && <div className="text-amber-300">⚠ {overlaps[0].note}</div>}
          </div>
        </div>

        {/* PDU / UPS / Fan Tray */}
        <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <BatteryCharging className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>PDU, UPS & Fan Tray Cooling</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setOutlet2On(!outlet2On)} className="rounded border border-white/10 bg-[#111827] px-2 py-1 cursor-pointer">
              OLT Outlet: {outlet2On ? 'ON' : 'OFF'}
            </button>
            <button type="button" onClick={() => { setMainsPresent(!mainsPresent); setUpsTick(0); }} className="rounded border border-white/10 bg-[#111827] px-2 py-1 cursor-pointer">
              Mains: {mainsPresent ? 'ON' : 'FAILED'}
            </button>
            {!mainsPresent && (
              <button type="button" onClick={() => setUpsTick((t) => t + 1)} className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-amber-200 cursor-pointer">
                +10 min
              </button>
            )}
            <button type="button" onClick={() => setFanFailed(!fanFailed)} className="rounded border border-white/10 bg-[#111827] px-2 py-1 cursor-pointer">
              Fan Tray: {fanFailed ? 'FAILED' : 'OK'}
            </button>
          </div>
          <div className="rounded bg-[#111827] p-2.5 font-mono text-slate-300 space-y-1">
            <div>PDU Load: {pdu.totalLoadWatts} / {pdu.capacityWatts} W · OLT power={String(pdu.poweredDevices['olt-1'])}</div>
            <div>UPS: {ups.status} · {ups.batteryChargePct}% · ~{ups.runtimeMinutesEstimate} min (estimate)</div>
            <div className={cooling.alarm === 'none' ? 'text-emerald-300' : 'text-rose-300'}>Rack Temp: {cooling.rackTempC}°C ({cooling.alarm})</div>
          </div>
        </div>

        {/* AAA / CDN / SDN / 5G VNF */}
        <div className="rounded-[16px] border border-white/[0.08] bg-[#0F1623] p-4 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Server className="h-4 w-4 text-violet-400" aria-hidden="true" />
            <span>AAA, CDN, SDN & 5G Core VNFs</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => pushServiceDemo('aaa-ok')} className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-emerald-200 cursor-pointer"><ShieldCheck className="h-3 w-3" aria-hidden="true" />AAA Accept</button>
            <button type="button" onClick={() => pushServiceDemo('aaa-bad')} className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-200 cursor-pointer">AAA Reject</button>
            <button type="button" onClick={() => pushServiceDemo('cdn')} className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-cyan-200 cursor-pointer">CDN Fetch</button>
            <button type="button" onClick={() => pushServiceDemo('sdn')} className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-sky-200 cursor-pointer"><Cpu className="h-3 w-3" aria-hidden="true" />SDN Flow</button>
            <button type="button" onClick={() => pushServiceDemo('5g')} className="inline-flex items-center gap-1 rounded border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-violet-200 cursor-pointer"><Radio className="h-3 w-3" aria-hidden="true" />5G UPF Path</button>
          </div>
          <div className="flex flex-wrap gap-1 font-mono text-xs text-violet-300">
            {FIVE_G_LOGICAL_INTERFACES.map((i) => (
              <span key={i.id} className="rounded border border-violet-500/25 bg-violet-500/10 px-1.5 py-0.5" title={i.description}>
                {i.id}: {i.from}→{i.to}
              </span>
            ))}
          </div>
          <div className="max-h-[82px] overflow-y-auto space-y-0.5 font-mono text-xs text-slate-300">
            {svcLog.length === 0 ? <div className="font-sans text-slate-400">Trigger any service node above to inspect logs.</div> : svcLog.map((l, idx) => <div key={idx}>{l}</div>)}
          </div>
        </div>
      </div>

      {/* Shared 17-Fault Injection Panel */}
      <LabFaultDrawer labTitle="Instruments & Services Lab" />
    </div>
  );
}

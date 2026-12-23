import { SeededRng } from '../rng';
import type { SourceBadge } from '../types';

export type FaultKind =
  | 'cable-cut'
  | 'dirty-connector'
  | 'macro-bend'
  | 'wrong-sfp'
  | 'wrong-vlan'
  | 'duplex-mismatch'
  | 'loop'
  | 'power-loss'
  | 'fan-failure'
  | 'rogue-onu'
  | 'wrong-password'
  | 'firewall-block'
  | 'mtu-mismatch'
  | 'route-missing'
  | 'dhcp-exhausted'
  | 'cgnat-exhausted'
  | 'upstream-congestion';

export interface FaultDefinition {
  kind: FaultKind;
  label: string;
  labelBn: string;
  layer: 'physical' | 'optical' | 'l2' | 'l3' | 'pon' | 'service' | 'power';
  severity: 'critical' | 'warn';
  defaultTarget: string;
  description: string;
  descriptionBn: string;
}

export const FAULT_CATALOG: FaultDefinition[] = [
  {
    kind: 'cable-cut',
    label: 'Cable Cut (Fiber / UTP)',
    labelBn: 'কেবল কাটা (ফাইবার / UTP)',
    layer: 'physical',
    severity: 'critical',
    defaultTarget: 'link-olt-onu',
    description: 'Complete physical break causing immediate LOS and link-down.',
    descriptionBn: 'সম্পূর্ণ ফিজিক্যাল সংযোগ বিচ্ছিন্ন, তাৎক্ষণিক LOS ও লিংক ডাউন।',
  },
  {
    kind: 'dirty-connector',
    label: 'Dirty / Damaged Connector',
    labelBn: 'নোংরা / ক্ষতিগ্রস্ত কানেক্টর',
    layer: 'optical',
    severity: 'warn',
    defaultTarget: 'link-olt-onu',
    description: 'Contaminated ferrule adds +8.5 dB attenuation (low Rx / BIP errors).',
    descriptionBn: 'নোংরা ফেরুল +8.5 dB লস যোগ করে (লো Rx / BIP এরর)।',
  },
  {
    kind: 'macro-bend',
    label: 'Fiber Macro-Bend',
    labelBn: 'ফাইবার ম্যাক্রো-বেন্ড',
    layer: 'optical',
    severity: 'warn',
    defaultTarget: 'link-olt-onu',
    description: 'Tight bend radius adds +6 dB loss at 1490/1550 nm.',
    descriptionBn: 'অতিরিক্ত বাঁকের কারণে 1490/1550 nm এ +6 dB লস হয়।',
  },
  {
    kind: 'wrong-sfp',
    label: 'Wrong / Unsupported SFP',
    labelBn: 'ভুল / অসমর্থিত SFP',
    layer: 'optical',
    severity: 'critical',
    defaultTarget: 'olt-1',
    description: 'Vendor-locked or wavelength-mismatched SFP rejected by host cage.',
    descriptionBn: 'ভেন্ডর-লক বা ভুল ওয়েভলেন্থ SFP হোস্ট কেজে গ্রহণ করা হয়নি।',
  },
  {
    kind: 'wrong-vlan',
    label: 'Wrong VLAN Tag / PVID',
    labelBn: 'ভুল VLAN ট্যাগ / PVID',
    layer: 'l2',
    severity: 'critical',
    defaultTarget: 'acc-sw',
    description: 'Access or trunk port missing target VLAN (e.g. VLAN 202 dropped).',
    descriptionBn: 'অ্যাক্সেস বা ট্রাংক পোর্টে সঠিক VLAN নেই (যেমন VLAN 202 ড্রপ)।',
  },
  {
    kind: 'duplex-mismatch',
    label: 'Speed / Duplex Mismatch',
    labelBn: 'স্পিড / ডুপ্লেক্স মিসম্যাচ',
    layer: 'physical',
    severity: 'warn',
    defaultTarget: 'link-sw-cpe',
    description: 'Forced 100M half-duplex vs auto causes collisions and CRC errors.',
    descriptionBn: 'ফোর্সড 100M হাফ-ডুপ্লেক্সে কলিশন ও CRC এরর তৈরি হয়।',
  },
  {
    kind: 'loop',
    label: 'Layer-2 Switching Loop',
    labelBn: 'লেয়ার-২ সুইচিং লুপ',
    layer: 'l2',
    severity: 'critical',
    defaultTarget: 'acc-sw',
    description: 'Redundant unmanaged patch creates broadcast storm & STP block.',
    descriptionBn: 'অতিরিক্ত আনম্যানেজড প্যাচে ব্রডকাস্ট স্টর্ম ও STP ব্লক হয়।',
  },
  {
    kind: 'power-loss',
    label: 'AC / PDU Power Loss',
    labelBn: 'AC / PDU পাওয়ার বিচ্ছিন্ন',
    layer: 'power',
    severity: 'critical',
    defaultTarget: 'onu-1',
    description: 'Outlet or mains loss drops device power (Dying Gasp on ONU).',
    descriptionBn: 'আউটলেট বা মেইনস বন্ধ হওয়ায় ডিভাইস বন্ধ (ONU তে Dying Gasp)।',
  },
  {
    kind: 'fan-failure',
    label: 'Chassis Fan Tray Failure',
    labelBn: 'চ্যাসিস ফ্যান ট্রে বিকল',
    layer: 'power',
    severity: 'warn',
    defaultTarget: 'bng-1',
    description: 'Failed cooling fan spikes chassis temperature above warn/shutdown.',
    descriptionBn: 'কুলিং ফ্যান বিকল হওয়ায় তাপমাত্রা দ্রুত বেড়ে যায়।',
  },
  {
    kind: 'rogue-onu',
    label: 'Rogue ONU (Continuous Laser)',
    labelBn: 'রগ ONU (লাগাতার লেজার)',
    layer: 'pon',
    severity: 'critical',
    defaultTarget: 'onu-1',
    description: 'Faulty ONU transmits continuously, blinding the entire PON port.',
    descriptionBn: 'ত্রুটিপূর্ণ ONU লাগাতার সিগন্যাল পাঠিয়ে পুরো PON পোর্ট ব্লক করে।',
  },
  {
    kind: 'wrong-password',
    label: 'Wrong PPPoE / Auth Password',
    labelBn: 'ভুল PPPoE / অথেনটিকেশন পাসওয়ার্ড',
    layer: 'service',
    severity: 'critical',
    defaultTarget: 'bng-1',
    description: 'AAA/RADIUS rejects subscriber session due to bad credentials.',
    descriptionBn: 'ভুল পাসওয়ার্ডের কারণে AAA/RADIUS সেশন রিজেক্ট করে।',
  },
  {
    kind: 'firewall-block',
    label: 'Firewall Rule Drop',
    labelBn: 'ফায়ারওয়াল রুল ব্লক',
    layer: 'l3',
    severity: 'critical',
    defaultTarget: 'fw-1',
    description: 'Top-down forward rule silently drops customer internet traffic.',
    descriptionBn: 'ফায়ারওয়াল ফরওয়ার্ড রুল কাস্টমার ট্রাফিক ড্রপ করে।',
  },
  {
    kind: 'mtu-mismatch',
    label: 'MTU Mismatch (Fragment Drop)',
    labelBn: 'MTU মিসম্যাচ (প্যাকেট ড্রপ)',
    layer: 'l3',
    severity: 'warn',
    defaultTarget: 'link-core-bng',
    description: 'Path MTU lower than 1500B drops large DF packets (slow/broken HTTPS).',
    descriptionBn: '1500B-এর কম MTU হওয়ায় বড় DF প্যাকেট ড্রপ হয়।',
  },
  {
    kind: 'route-missing',
    label: 'Missing Default / Static Route',
    labelBn: 'ডিফল্ট / স্ট্যাটিক রুট অনুপস্থিত',
    layer: 'l3',
    severity: 'critical',
    defaultTarget: 'bng-1',
    description: 'No route to 0.0.0.0/0 or remote branch subnet causes blackhole.',
    descriptionBn: 'ডিফল্ট বা ব্রাঞ্চ রুট না থাকায় ট্রাফিক ড্রপ হয়।',
  },
  {
    kind: 'dhcp-exhausted',
    label: 'DHCP Pool Exhausted',
    labelBn: 'DHCP পুল শেষ',
    layer: 'service',
    severity: 'critical',
    defaultTarget: 'bng-1',
    description: 'Zero free IP leases remaining; new clients stay disconnected.',
    descriptionBn: 'কোনো ফাঁকা IP লিজ না থাকায় নতুন ক্লায়েন্ট কানেক্ট হয় না।',
  },
  {
    kind: 'cgnat-exhausted',
    label: 'CGNAT Port Block Exhausted',
    labelBn: 'CGNAT পোর্ট ব্লক শেষ',
    layer: 'service',
    severity: 'warn',
    defaultTarget: 'bng-1',
    description: 'Subscriber NAT port block full; new HTTPS/DNS flows fail.',
    descriptionBn: 'CGNAT পোর্ট ব্লক পূর্ণ হওয়ায় নতুন কানেকশন তৈরি হয় না।',
  },
  {
    kind: 'upstream-congestion',
    label: 'Upstream / DBA Congestion',
    labelBn: 'আপস্ট্রিম / DBA কনজেশন',
    layer: 'pon',
    severity: 'warn',
    defaultTarget: 'link-iig-core',
    description: 'Link utilization > 96% causes severe latency spikes and tail drops.',
    descriptionBn: 'লিংক ব্যবহার > 96% হওয়ায় ল্যাটেন্সি ও প্যাকেট লস বেড়ে যায়।',
  },
];

export interface ActiveFault {
  id: string;
  kind: FaultKind;
  target: string;
  injectedAtMs: number;
  note?: string;
}

export interface TeachNode {
  id: string;
  hostname: string;
  role: 'iig' | 'core' | 'firewall' | 'bng' | 'olt' | 'switch' | 'onu' | 'cpe' | 'service' | 'branch';
  x: number;
  y: number;
  powerOn: boolean;
  fanFailed: boolean;
  tempC: number;
  sfpOk: boolean;
  rogueLaser: boolean;
  pppoeAuthOk: boolean;
  hasDefaultRoute: boolean;
  firewallAllowInternet: boolean;
  dhcpFreeLeases: number;
  cgnatFreePorts: number;
  allowedVlans: number[];
  macCount: number;
  cpuPct: number;
  source: SourceBadge;
}

export interface TeachLink {
  id: string;
  label: string;
  from: string;
  to: string;
  medium: 'fiber' | 'copper';
  up: boolean;
  cut: boolean;
  dirtyLossDb: number;
  macroBendLossDb: number;
  speedMbps: 100 | 1000 | 10000;
  duplex: 'full' | 'half';
  duplexMismatch: boolean;
  mtuBytes: number;
  utilizationPct: number;
  hasLoop: boolean;
  vlanTag: number;
  crcErrors: number;
  drops: number;
}

export interface TeachAlarm {
  id: string;
  simTimeMs: number;
  severity: 'critical' | 'warn' | 'info';
  sourceId: string;
  message: string;
}

export interface TeachLogEntry {
  seq: number;
  simTimeMs: number;
  severity: 'info' | 'warn' | 'error';
  deviceId: string;
  message: string;
}

export interface TeachSimState {
  seed: number;
  simTimeMs: number;
  tickCount: number;
  nodes: Record<string, TeachNode>;
  links: Record<string, TeachLink>;
  activeFaults: ActiveFault[];
  alarms: TeachAlarm[];
  logs: TeachLogEntry[];
  onuRxDbm: number;
  onuState: 'O5' | 'O6' | 'O7';
  pppoeUp: boolean;
  vlan202Reachable: boolean;
  throughputMbps: number;
  lastCommandCount: number;
}

/** Canonical ISP topology used by Missions, Fault Panel, Live Dashboard, and CI tests */
export function createBaseTeachState(seed = 2026): TeachSimState {
  const nodes: Record<string, TeachNode> = {
    'iig-1': {
      id: 'iig-1',
      hostname: 'IIG-GW-01',
      role: 'iig',
      x: 70,
      y: 120,
      powerOn: true,
      fanFailed: false,
      tempC: 38,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 120,
      cgnatFreePorts: 4096,
      allowedVlans: [100, 200, 202, 300],
      macCount: 42,
      cpuPct: 18,
      source: 'simulated',
    },
    'fw-1': {
      id: 'fw-1',
      hostname: 'NOC-FW-01',
      role: 'firewall',
      x: 205,
      y: 120,
      powerOn: true,
      fanFailed: false,
      tempC: 41,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 64,
      cgnatFreePorts: 4096,
      allowedVlans: [100, 200, 202, 300],
      macCount: 31,
      cpuPct: 22,
      source: 'simulated',
    },
    'bng-1': {
      id: 'bng-1',
      hostname: 'POP-BNG-01',
      role: 'bng',
      x: 345,
      y: 120,
      powerOn: true,
      fanFailed: false,
      tempC: 43,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 180,
      cgnatFreePorts: 2048,
      allowedVlans: [100, 200, 202, 300],
      macCount: 128,
      cpuPct: 29,
      source: 'simulated',
    },
    'olt-1': {
      id: 'olt-1',
      hostname: 'GPON-OLT-01',
      role: 'olt',
      x: 495,
      y: 80,
      powerOn: true,
      fanFailed: false,
      tempC: 40,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 0,
      cgnatFreePorts: 0,
      allowedVlans: [100, 200, 202],
      macCount: 64,
      cpuPct: 16,
      source: 'simulated',
    },
    'acc-sw': {
      id: 'acc-sw',
      hostname: 'ACC-SW-01',
      role: 'switch',
      x: 495,
      y: 185,
      powerOn: true,
      fanFailed: false,
      tempC: 36,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 0,
      cgnatFreePorts: 0,
      allowedVlans: [100, 200, 202, 300],
      macCount: 84,
      cpuPct: 12,
      source: 'simulated',
    },
    'onu-1': {
      id: 'onu-1',
      hostname: 'CUST-ONU-01',
      role: 'onu',
      x: 655,
      y: 80,
      powerOn: true,
      fanFailed: false,
      tempC: 34,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 0,
      cgnatFreePorts: 0,
      allowedVlans: [100, 202],
      macCount: 4,
      cpuPct: 9,
      source: 'simulated',
    },
    'cpe-1': {
      id: 'cpe-1',
      hostname: 'BRANCH-CPE-01',
      role: 'branch',
      x: 655,
      y: 185,
      powerOn: true,
      fanFailed: false,
      tempC: 33,
      sfpOk: true,
      rogueLaser: false,
      pppoeAuthOk: true,
      hasDefaultRoute: true,
      firewallAllowInternet: true,
      dhcpFreeLeases: 0,
      cgnatFreePorts: 0,
      allowedVlans: [100, 202],
      macCount: 6,
      cpuPct: 11,
      source: 'simulated',
    },
  };

  const links: Record<string, TeachLink> = {
    'link-iig-core': {
      id: 'link-iig-core',
      label: '10G IIG-FW',
      from: 'iig-1',
      to: 'fw-1',
      medium: 'fiber',
      up: true,
      cut: false,
      dirtyLossDb: 0,
      macroBendLossDb: 0,
      speedMbps: 10000,
      duplex: 'full',
      duplexMismatch: false,
      mtuBytes: 1500,
      utilizationPct: 28,
      hasLoop: false,
      vlanTag: 100,
      crcErrors: 0,
      drops: 0,
    },
    'link-core-bng': {
      id: 'link-core-bng',
      label: '10G FW-BNG',
      from: 'fw-1',
      to: 'bng-1',
      medium: 'fiber',
      up: true,
      cut: false,
      dirtyLossDb: 0,
      macroBendLossDb: 0,
      speedMbps: 10000,
      duplex: 'full',
      duplexMismatch: false,
      mtuBytes: 1500,
      utilizationPct: 34,
      hasLoop: false,
      vlanTag: 100,
      crcErrors: 0,
      drops: 0,
    },
    'link-bng-olt': {
      id: 'link-bng-olt',
      label: '10G Trunk',
      from: 'bng-1',
      to: 'olt-1',
      medium: 'fiber',
      up: true,
      cut: false,
      dirtyLossDb: 0,
      macroBendLossDb: 0,
      speedMbps: 10000,
      duplex: 'full',
      duplexMismatch: false,
      mtuBytes: 1500,
      utilizationPct: 41,
      hasLoop: false,
      vlanTag: 100,
      crcErrors: 0,
      drops: 0,
    },
    'link-bng-sw': {
      id: 'link-bng-sw',
      label: '1G VLAN 202',
      from: 'bng-1',
      to: 'acc-sw',
      medium: 'fiber',
      up: true,
      cut: false,
      dirtyLossDb: 0,
      macroBendLossDb: 0,
      speedMbps: 1000,
      duplex: 'full',
      duplexMismatch: false,
      mtuBytes: 1500,
      utilizationPct: 22,
      hasLoop: false,
      vlanTag: 202,
      crcErrors: 0,
      drops: 0,
    },
    'link-olt-onu': {
      id: 'link-olt-onu',
      label: 'GPON 1:32',
      from: 'olt-1',
      to: 'onu-1',
      medium: 'fiber',
      up: true,
      cut: false,
      dirtyLossDb: 0,
      macroBendLossDb: 0,
      speedMbps: 1000,
      duplex: 'full',
      duplexMismatch: false,
      mtuBytes: 1500,
      utilizationPct: 19,
      hasLoop: false,
      vlanTag: 100,
      crcErrors: 0,
      drops: 0,
    },
    'link-sw-cpe': {
      id: 'link-sw-cpe',
      label: 'Cat6 Access',
      from: 'acc-sw',
      to: 'cpe-1',
      medium: 'copper',
      up: true,
      cut: false,
      dirtyLossDb: 0,
      macroBendLossDb: 0,
      speedMbps: 1000,
      duplex: 'full',
      duplexMismatch: false,
      mtuBytes: 1500,
      utilizationPct: 14,
      hasLoop: false,
      vlanTag: 202,
      crcErrors: 0,
      drops: 0,
    },
  };

  return recomputeTeachMetrics({
    seed,
    simTimeMs: 0,
    tickCount: 0,
    nodes,
    links,
    activeFaults: [],
    alarms: [],
    logs: [
      {
        seq: 1,
        simTimeMs: 0,
        severity: 'info',
        deviceId: 'bng-1',
        message: 'Simulation baseline initialized — all links nominal.',
      },
    ],
    onuRxDbm: -19.2,
    onuState: 'O5',
    pppoeUp: true,
    vlan202Reachable: true,
    throughputMbps: 100,
    lastCommandCount: 0,
  });
}

function appendLog(state: TeachSimState, severity: TeachLogEntry['severity'], deviceId: string, message: string): void {
  const seq = state.logs.length > 0 ? state.logs[state.logs.length - 1].seq + 1 : 1;
  state.logs.push({ seq, simTimeMs: state.simTimeMs, severity, deviceId, message });
  if (state.logs.length > 200) state.logs.splice(0, state.logs.length - 200);
}

/** Recompute optical, PON, L2/L3 reachability, alarms, and throughput from raw node/link state */
export function recomputeTeachMetrics(state: TeachSimState): TeachSimState {
  const ponLink = state.links['link-olt-onu'];
  const olt = state.nodes['olt-1'];
  const onu = state.nodes['onu-1'];
  const fw = state.nodes['fw-1'];
  const bng = state.nodes['bng-1'];
  const sw = state.nodes['acc-sw'];
  const cpe = state.nodes['cpe-1'];
  const coreLink = state.links['link-core-bng'];
  const iigLink = state.links['link-iig-core'];
  const swCpe = state.links['link-sw-cpe'];
  const bngSw = state.links['link-bng-sw'];

  // Baseline GPON Class B+ (+3 dBm Tx, 1:32 splitter + fiber ~22.2 dB -> -19.2 dBm)
  const extraLoss = (ponLink?.dirtyLossDb ?? 0) + (ponLink?.macroBendLossDb ?? 0);
  const rawRx = ponLink?.cut || !olt?.powerOn || !olt?.sfpOk ? -40 : Number((-19.2 - extraLoss).toFixed(2));
  state.onuRxDbm = rawRx;

  if (!onu?.powerOn) {
    state.onuState = 'O7';
  } else if (ponLink?.cut || !olt?.powerOn || !olt?.sfpOk || onu.rogueLaser || rawRx < -27) {
    state.onuState = 'O6';
  } else {
    state.onuState = 'O5';
  }

  if (ponLink) {
    ponLink.up = !ponLink.cut && olt?.powerOn && olt?.sfpOk && onu?.powerOn && rawRx >= -27 && !onu.rogueLaser;
    ponLink.crcErrors = extraLoss > 0 ? Math.max(ponLink.crcErrors, Math.round(extraLoss * 14)) : 0;
  }
  if (swCpe) {
    swCpe.up = !swCpe.cut && sw?.powerOn && cpe?.powerOn;
    swCpe.crcErrors = swCpe.duplexMismatch ? Math.max(swCpe.crcErrors, 142) : 0;
  }
  if (bngSw) {
    bngSw.up = !bngSw.cut && bng?.powerOn && sw?.powerOn && !sw.fanFailed;
  }
  if (coreLink) {
    coreLink.up = !coreLink.cut && fw?.powerOn && bng?.powerOn;
  }
  if (iigLink) {
    iigLink.up = !iigLink.cut && state.nodes['iig-1']?.powerOn && fw?.powerOn;
  }

  // PPPoE & internet reachability
  state.pppoeUp = Boolean(
    state.onuState === 'O5' &&
      bng?.powerOn &&
      bng.pppoeAuthOk &&
      bng.dhcpFreeLeases > 0 &&
      state.links['link-bng-olt']?.up,
  );

  // VLAN 202 branch reachability
  state.vlan202Reachable = Boolean(
    bng?.powerOn &&
      sw?.powerOn &&
      cpe?.powerOn &&
      bngSw?.up &&
      swCpe?.up &&
      sw.allowedVlans.includes(202) &&
      !swCpe.hasLoop &&
      bng.hasDefaultRoute,
  );

  // Throughput calculation reflecting bottlenecks
  const congestionFactor = (iigLink?.utilizationPct ?? 0) > 90 ? 0.18 : 1;
  const mtuFactor = (coreLink?.mtuBytes ?? 1500) < 1500 ? 0.45 : 1;
  const duplexFactor = swCpe?.duplexMismatch || swCpe?.speedMbps === 100 ? 0.35 : 1;
  const cgnatFactor = (bng?.cgnatFreePorts ?? 100) <= 0 ? 0.1 : 1;
  const loopFactor = swCpe?.hasLoop || bngSw?.hasLoop ? 0.05 : 1;
  const dirtyFactor = extraLoss >= 5 ? 0.25 : extraLoss > 0 ? 0.72 : 1;
  const fwFactor = fw?.firewallAllowInternet ? 1 : 0;
  const routeFactor = bng?.hasDefaultRoute ? 1 : 0;

  state.throughputMbps = Number(
    (
      100 *
      (state.pppoeUp ? 1 : 0) *
      congestionFactor *
      mtuFactor *
      duplexFactor *
      cgnatFactor *
      loopFactor *
      dirtyFactor *
      fwFactor *
      routeFactor
    ).toFixed(1),
  );

  // Rebuild live alarms deterministically from state
  const alarms: TeachAlarm[] = [];
  if (ponLink?.cut) alarms.push({ id: 'alm-cut', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: ponLink.id, message: 'LOS: Optical fiber cut detected on GPON trunk' });
  if (rawRx < -27 && !ponLink?.cut) alarms.push({ id: 'alm-rx-low', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'onu-1', message: `ONU Rx LOW (${rawRx} dBm < -27 dBm sensitivity)` });
  else if (rawRx < -24) alarms.push({ id: 'alm-rx-warn', simTimeMs: state.simTimeMs, severity: 'warn', sourceId: 'onu-1', message: `ONU Rx thin margin (${rawRx} dBm)` });
  if (onu?.rogueLaser) alarms.push({ id: 'alm-rogue', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'onu-1', message: 'Rogue ONU continuous optical TX blinding PON port' });
  if (!onu?.powerOn) alarms.push({ id: 'alm-dg', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'onu-1', message: 'Dying Gasp: CUST-ONU-01 mains power lost' });
  if (olt && !olt.sfpOk) alarms.push({ id: 'alm-sfp', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'olt-1', message: 'Unsupported / mismatched SFP rejected in cage' });
  if (bng?.fanFailed) alarms.push({ id: 'alm-fan', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'bng-1', message: `Fan tray fault — chassis temperature ${bng.tempC}°C` });
  if (bng && !bng.pppoeAuthOk) alarms.push({ id: 'alm-auth', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'bng-1', message: 'RADIUS Access-Reject: wrong PPPoE password' });
  if (fw && !fw.firewallAllowInternet) alarms.push({ id: 'alm-fw', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'fw-1', message: 'Firewall forward rule #1 dropping customer traffic' });
  if (bng && !bng.hasDefaultRoute) alarms.push({ id: 'alm-route', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'bng-1', message: 'Missing default route 0.0.0.0/0' });
  if (bng && bng.dhcpFreeLeases <= 0) alarms.push({ id: 'alm-dhcp', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'bng-1', message: 'DHCP pool exhausted (0 free leases)' });
  if (bng && bng.cgnatFreePorts <= 0) alarms.push({ id: 'alm-cgnat', simTimeMs: state.simTimeMs, severity: 'warn', sourceId: 'bng-1', message: 'CGNAT port block exhausted (0 free ports)' });
  if (sw && !sw.allowedVlans.includes(202)) alarms.push({ id: 'alm-vlan', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'acc-sw', message: 'VLAN 202 missing on trunk/access port' });
  if (swCpe?.duplexMismatch) alarms.push({ id: 'alm-duplex', simTimeMs: state.simTimeMs, severity: 'warn', sourceId: swCpe.id, message: 'Duplex/speed mismatch (100M half) — CRC rising' });
  if (swCpe?.hasLoop || bngSw?.hasLoop) alarms.push({ id: 'alm-loop', simTimeMs: state.simTimeMs, severity: 'critical', sourceId: 'acc-sw', message: 'L2 loop detected — broadcast storm / STP block' });
  if (coreLink && coreLink.mtuBytes < 1500) alarms.push({ id: 'alm-mtu', simTimeMs: state.simTimeMs, severity: 'warn', sourceId: coreLink.id, message: `MTU mismatch (${coreLink.mtuBytes}B < 1500B)` });
  if (iigLink && iigLink.utilizationPct > 90) alarms.push({ id: 'alm-cong', simTimeMs: state.simTimeMs, severity: 'warn', sourceId: iigLink.id, message: `Upstream congestion (${iigLink.utilizationPct}% utilized)` });

  state.alarms = alarms;
  return state;
}

/** Inject any of the 17 fault types directly into the real simulation state */
export function injectFault(state: TeachSimState, kind: FaultKind, target?: string): TeachSimState {
  const next = structuredClone(state);
  const def = FAULT_CATALOG.find((f) => f.kind === kind)!;
  const tgt = target ?? def.defaultTarget;

  // Replace duplicate of same fault kind+target
  next.activeFaults = next.activeFaults.filter((f) => !(f.kind === kind && f.target === tgt));
  next.activeFaults.push({ id: `flt-${kind}-${tgt}`, kind, target: tgt, injectedAtMs: next.simTimeMs });

  switch (kind) {
    case 'cable-cut': {
      const link = next.links[tgt] ?? next.links['link-olt-onu'];
      link.cut = true;
      link.up = false;
      appendLog(next, 'error', link.from, `Fault injected: cable cut on ${link.id}`);
      break;
    }
    case 'dirty-connector': {
      const link = next.links[tgt] ?? next.links['link-olt-onu'];
      link.dirtyLossDb = 8.5;
      appendLog(next, 'warn', link.from, `Fault injected: dirty connector (+8.5 dB) on ${link.id}`);
      break;
    }
    case 'macro-bend': {
      const link = next.links[tgt] ?? next.links['link-olt-onu'];
      link.macroBendLossDb = 6;
      appendLog(next, 'warn', link.from, `Fault injected: macro-bend (+6 dB) on ${link.id}`);
      break;
    }
    case 'wrong-sfp': {
      const node = next.nodes[tgt] ?? next.nodes['olt-1'];
      node.sfpOk = false;
      appendLog(next, 'error', node.id, `Fault injected: unsupported/wrong SFP in ${node.hostname}`);
      break;
    }
    case 'wrong-vlan': {
      const node = next.nodes[tgt] ?? next.nodes['acc-sw'];
      node.allowedVlans = node.allowedVlans.filter((v) => v !== 202);
      appendLog(next, 'error', node.id, `Fault injected: removed VLAN 202 from ${node.hostname}`);
      break;
    }
    case 'duplex-mismatch': {
      const link = next.links[tgt] ?? next.links['link-sw-cpe'];
      link.speedMbps = 100;
      link.duplex = 'half';
      link.duplexMismatch = true;
      appendLog(next, 'warn', link.from, `Fault injected: forced 100M half-duplex on ${link.id}`);
      break;
    }
    case 'loop': {
      const link = next.links['link-sw-cpe'];
      link.hasLoop = true;
      link.utilizationPct = 99;
      appendLog(next, 'error', 'acc-sw', 'Fault injected: L2 switching loop causing broadcast storm');
      break;
    }
    case 'power-loss': {
      const node = next.nodes[tgt] ?? next.nodes['onu-1'];
      node.powerOn = false;
      appendLog(next, 'error', node.id, `Fault injected: power lost on ${node.hostname}`);
      break;
    }
    case 'fan-failure': {
      const node = next.nodes[tgt] ?? next.nodes['bng-1'];
      node.fanFailed = true;
      node.tempC = 68;
      appendLog(next, 'error', node.id, `Fault injected: fan tray failed on ${node.hostname} (68°C)`);
      break;
    }
    case 'rogue-onu': {
      next.nodes['onu-1'].rogueLaser = true;
      appendLog(next, 'error', 'olt-1', 'Fault injected: rogue ONU continuous laser on PON port');
      break;
    }
    case 'wrong-password': {
      next.nodes['bng-1'].pppoeAuthOk = false;
      appendLog(next, 'error', 'bng-1', 'Fault injected: PPPoE secret mismatch (Access-Reject)');
      break;
    }
    case 'firewall-block': {
      next.nodes['fw-1'].firewallAllowInternet = false;
      appendLog(next, 'error', 'fw-1', 'Fault injected: firewall forward rule #1 drops customer subnet');
      break;
    }
    case 'mtu-mismatch': {
      next.links['link-core-bng'].mtuBytes = 1380;
      appendLog(next, 'warn', 'fw-1', 'Fault injected: MTU set to 1380B on link-core-bng');
      break;
    }
    case 'route-missing': {
      next.nodes['bng-1'].hasDefaultRoute = false;
      appendLog(next, 'error', 'bng-1', 'Fault injected: removed default route 0.0.0.0/0 on POP-BNG-01');
      break;
    }
    case 'dhcp-exhausted': {
      next.nodes['bng-1'].dhcpFreeLeases = 0;
      appendLog(next, 'error', 'bng-1', 'Fault injected: DHCP pool exhausted (0 free IPs)');
      break;
    }
    case 'cgnat-exhausted': {
      next.nodes['bng-1'].cgnatFreePorts = 0;
      appendLog(next, 'warn', 'bng-1', 'Fault injected: CGNAT port block exhausted');
      break;
    }
    case 'upstream-congestion': {
      next.links['link-iig-core'].utilizationPct = 98;
      appendLog(next, 'warn', 'iig-1', 'Fault injected: upstream congestion at 98% utilization');
      break;
    }
  }

  return recomputeTeachMetrics(next);
}

/** Clear a single fault kind from the real simulation state */
export function clearFault(state: TeachSimState, kind: FaultKind, target?: string): TeachSimState {
  const next = structuredClone(state);
  const def = FAULT_CATALOG.find((f) => f.kind === kind)!;
  const tgt = target ?? def.defaultTarget;
  next.activeFaults = next.activeFaults.filter((f) => f.kind !== kind);

  switch (kind) {
    case 'cable-cut': {
      const link = next.links[tgt] ?? next.links['link-olt-onu'];
      link.cut = false;
      break;
    }
    case 'dirty-connector': {
      const link = next.links[tgt] ?? next.links['link-olt-onu'];
      link.dirtyLossDb = 0;
      break;
    }
    case 'macro-bend': {
      const link = next.links[tgt] ?? next.links['link-olt-onu'];
      link.macroBendLossDb = 0;
      break;
    }
    case 'wrong-sfp': {
      const node = next.nodes[tgt] ?? next.nodes['olt-1'];
      node.sfpOk = true;
      break;
    }
    case 'wrong-vlan': {
      const node = next.nodes[tgt] ?? next.nodes['acc-sw'];
      if (!node.allowedVlans.includes(202)) node.allowedVlans.push(202);
      break;
    }
    case 'duplex-mismatch': {
      const link = next.links[tgt] ?? next.links['link-sw-cpe'];
      link.speedMbps = 1000;
      link.duplex = 'full';
      link.duplexMismatch = false;
      break;
    }
    case 'loop': {
      next.links['link-sw-cpe'].hasLoop = false;
      next.links['link-sw-cpe'].utilizationPct = 14;
      break;
    }
    case 'power-loss': {
      const node = next.nodes[tgt] ?? next.nodes['onu-1'];
      node.powerOn = true;
      break;
    }
    case 'fan-failure': {
      const node = next.nodes[tgt] ?? next.nodes['bng-1'];
      node.fanFailed = false;
      node.tempC = 43;
      break;
    }
    case 'rogue-onu':
      next.nodes['onu-1'].rogueLaser = false;
      break;
    case 'wrong-password':
      next.nodes['bng-1'].pppoeAuthOk = true;
      break;
    case 'firewall-block':
      next.nodes['fw-1'].firewallAllowInternet = true;
      break;
    case 'mtu-mismatch':
      next.links['link-core-bng'].mtuBytes = 1500;
      break;
    case 'route-missing':
      next.nodes['bng-1'].hasDefaultRoute = true;
      break;
    case 'dhcp-exhausted':
      next.nodes['bng-1'].dhcpFreeLeases = 180;
      break;
    case 'cgnat-exhausted':
      next.nodes['bng-1'].cgnatFreePorts = 2048;
      break;
    case 'upstream-congestion':
      next.links['link-iig-core'].utilizationPct = 28;
      break;
  }

  appendLog(next, 'info', tgt, `Fault cleared: ${def.label}`);
  return recomputeTeachMetrics(next);
}

export function clearAllFaults(state: TeachSimState): TeachSimState {
  let next = state;
  for (const f of [...state.activeFaults]) {
    next = clearFault(next, f.kind, f.target);
  }
  return next;
}

/** Deterministic "Surprise Fault" mode using seeded RNG */
export function injectRandomSurpriseFault(
  state: TeachSimState,
  seed: number,
  excludeKinds: FaultKind[] = [],
): { state: TeachSimState; picked: FaultDefinition } {
  const rng = new SeededRng(seed);
  const pool = FAULT_CATALOG.filter((f) => !excludeKinds.includes(f.kind));
  const picked = pool[rng.int(0, pool.length - 1)] ?? FAULT_CATALOG[0];
  return { state: injectFault(state, picked.kind, picked.defaultTarget), picked };
}

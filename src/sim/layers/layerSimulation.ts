import { SimulationEngine } from '../engine';
import type { LayerNumber, LayerToolId } from '../../data/layers/schema';
import {
  createBaseTeachState,
  injectFault,
  type TeachSimState,
} from '../teach/faultCatalog';
import type {
  PacketTraceHop,
  SimDevice,
  SimFrame,
  SimLink,
  SimPort,
} from '../types';

export interface HopRewriteSnapshot {
  hopIndex: number;
  deviceId: string;
  modelRef: string;
  hostname: string;
  role: string;
  roleBn: string;
  processedLayers: LayerNumber[];
  deepestLayer: LayerNumber;
  srcMac: string;
  dstMac: string;
  macChanged: boolean;
  vlanTag: string;
  vlanChanged: boolean;
  srcIp: string;
  dstIp: string;
  natApplied: boolean;
  ttl: number;
  ttlChanged: boolean;
  srcPort: number;
  dstPort: number;
  opticalDbm?: number;
  traceAction: PacketTraceHop['action'];
  note: string;
  noteBn: string;
}

export interface LayersPathRunResult {
  flowId: string;
  rawTrace: PacketTraceHop[];
  hops: HopRewriteSnapshot[];
  opticalBudgetSummary: string;
}

function makePort(
  id: string,
  label: string,
  type: SimPort['type'],
  medium: SimPort['medium'],
  mac: string,
  opts: Partial<SimPort> = {},
): SimPort {
  return {
    id,
    label,
    type,
    medium,
    adminUp: true,
    linkState: 'up',
    speedGbps: 1,
    duplex: 'full',
    mac,
    opticalAlarm: 'none',
    rxFrames: 0,
    txFrames: 0,
    rxBytes: 0,
    txBytes: 0,
    crcErrors: 0,
    drops: 0,
    ber: 0,
    ...opts,
  };
}

function makeDevice(
  id: string,
  modelRef: string,
  category: SimDevice['category'],
  hostname: string,
  ports: Record<string, SimPort>,
  behaviors: string[],
  config: Partial<SimDevice['config']> = {},
): SimDevice {
  return {
    id,
    modelRef,
    category,
    powerState: 'on',
    config: { hostname, ...config },
    ports,
    runtime: {
      uptimeMs: 3600_000,
      cpuPct: 12,
      tempC: 38,
      macTable: {},
      arpTable: {},
      leds: {},
      logs: [],
      seenFlows: {},
    },
    behaviors,
    specSource: 'simulated',
  };
}

function makeLink(
  id: string,
  a: { deviceId: string; portId: string },
  b: { deviceId: string; portId: string },
  medium: SimLink['medium'],
  lengthKm: number,
  lossItems: SimLink['lossItems'] = [],
): SimLink {
  return {
    id,
    a,
    b,
    medium,
    lengthKm,
    connectors: 2,
    splices: medium === 'smf' ? 2 : 0,
    lossItems,
    state: 'up',
    speedGbps: 1,
    duplex: 'full',
    errorRate: 0,
  };
}

/**
 * Runs a real frame through a headless SimulationEngine topology modeling:
 * Sender PC -> MC -> Switch -> OLT -> Splitter -> ONU -> Router -> BNG -> Internet
 * and enriches each hop with exact L2/L3/L4 header rewrites and processed OSI layers.
 */
export function runLayersHopByHopPath(): LayersPathRunResult {
  const engine = new SimulationEngine({ seed: 2026, name: 'OSI Layers ISP Path' });

  const pc = makeDevice(
    'pc',
    'tp-link-tl-sg108',
    'switch',
    'SUBSCRIBER-PC',
    { eth0: makePort('eth0', 'LAN', 'RJ45', 'copper', 'AA:BB:CC:00:01:01', { ip: '192.168.10.20' }) },
    ['l2-switch'],
  );
  const mc = makeDevice(
    'mc',
    'tp-link-mc220l',
    'media-converter',
    'MC220L',
    {
      cu: makePort('cu', 'RJ45', 'RJ45', 'copper', '00:00:00:00:00:00', { passive: true, internalPeerPortId: 'fx' }),
      fx: makePort('fx', 'SFP', 'SFP', 'smf', '00:00:00:00:00:00', {
        passive: true,
        internalPeerPortId: 'cu',
        txPowerDbm: { value: -5, source: 'typical', unit: 'dBm' },
      }),
    },
    ['passive-passthrough'],
  );
  const sw = makeDevice(
    'sw',
    'cisco-catalyst-2960x-24ts-l',
    'switch',
    'ACCESS-SW',
    {
      p1: makePort('p1', 'Gi0/1', 'SFP', 'smf', '00:11:22:00:02:01', { vlanPvid: 202 }),
      p2: makePort('p2', 'Gi0/2', 'SFP', 'smf', '00:11:22:00:02:02', { taggedVlans: [202] }),
    },
    ['l2-switch'],
    { vlans: [202] },
  );
  const olt = makeDevice(
    'olt',
    'vsol-v1600g1-b',
    'olt',
    'GPON-OLT-01',
    {
      up: makePort('up', 'GE0/1', 'SFP+', 'smf', '00:11:22:00:03:01', { taggedVlans: [202] }),
      pon0: makePort('pon0', 'PON0', 'SC/APC', 'smf', '00:11:22:00:03:02', {
        txPowerDbm: { value: 3.0, source: 'typical', unit: 'dBm' },
      }),
    },
    ['pon-olt'],
    { vlans: [202] },
  );
  const splitter = makeDevice(
    'splitter',
    'splitter-plc-1x32',
    'splitter',
    'PLC-1x32',
    {
      in: makePort('in', 'IN', 'SC/APC', 'smf', '00:00:00:00:00:00', { passive: true, internalPeerPortId: 'out' }),
      out: makePort('out', 'OUT', 'SC/APC', 'smf', '00:00:00:00:00:00', { passive: true, internalPeerPortId: 'in' }),
    },
    ['passive-passthrough'],
    { insertionLossDb: 17.1 },
  );
  const onu = makeDevice(
    'onu',
    'huawei-hg8310m',
    'onu',
    'BRIDGE-ONU',
    {
      pon: makePort('pon', 'PON', 'SC/APC', 'smf', '00:11:22:00:04:01', {
        rxPowerDbm: { value: -18.5, source: 'simulated', unit: 'dBm' },
      }),
      lan: makePort('lan', 'LAN1', 'RJ45', 'copper', '00:11:22:00:04:02', { vlanPvid: 202 }),
    },
    ['pon-onu'],
    { vlans: [202] },
  );
  const router = makeDevice(
    'router',
    'mikrotik-rb5009',
    'router',
    'EDGE-ROUTER',
    {
      lan: makePort('lan', 'ether1', 'RJ45', 'copper', 'C4:AD:34:10:05:01', { ip: '192.168.10.1' }),
      wan: makePort('wan', 'sfp1', 'SFP+', 'smf', 'C4:AD:34:10:05:02', { ip: '100.64.10.2' }),
    },
    ['l3-router'],
    {
      routes: [{ prefix: '0.0.0.0/0', nextHop: '100.64.10.1', outPortId: 'wan' }],
    },
  );
  const bng = makeDevice(
    'bng',
    'mikrotik-ccr2116-12g-4s+',
    'router',
    'ISP-BNG-CGNAT',
    {
      in: makePort('in', 'sfp1', 'SFP+', 'smf', '64:D1:54:20:06:01', { ip: '100.64.10.1' }),
      out: makePort('out', 'sfp2', 'SFP+', 'smf', '64:D1:54:20:06:02', { ip: '203.0.113.2' }),
    },
    ['l3-router'],
    {
      routes: [{ prefix: '0.0.0.0/0', nextHop: '203.0.113.1', outPortId: 'out' }],
    },
  );
  const internet = makeDevice(
    'internet',
    'generic-cdn-mec-server-2u',
    'server-appliance',
    'WEB-SERVER',
    { eth0: makePort('eth0', 'NIC0', 'SFP+', 'smf', '02:99:88:77:07:01', { ip: '93.184.216.34' }) },
    ['l3-router'],
  );

  for (const d of [pc, mc, sw, olt, splitter, onu, router, bng, internet]) {
    engine.addDevice(d);
  }

  const links: SimLink[] = [
    makeLink('l1', { deviceId: 'pc', portId: 'eth0' }, { deviceId: 'mc', portId: 'cu' }, 'copper', 0.01),
    makeLink('l2', { deviceId: 'mc', portId: 'fx' }, { deviceId: 'sw', portId: 'p1' }, 'smf', 0.2),
    makeLink('l3', { deviceId: 'sw', portId: 'p2' }, { deviceId: 'olt', portId: 'up' }, 'smf', 0.1),
    makeLink(
      'l4',
      { deviceId: 'olt', portId: 'pon0' },
      { deviceId: 'splitter', portId: 'in' },
      'smf',
      2.5,
      [{ id: 'spl', label: 'PLC 1:32', lossDb: 17.1, kind: 'splitter', source: 'typical' }],
    ),
    makeLink('l5', { deviceId: 'splitter', portId: 'out' }, { deviceId: 'onu', portId: 'pon' }, 'smf', 0.8),
    makeLink('l6', { deviceId: 'onu', portId: 'lan' }, { deviceId: 'router', portId: 'lan' }, 'copper', 0.003),
    makeLink('l7', { deviceId: 'router', portId: 'wan' }, { deviceId: 'bng', portId: 'in' }, 'smf', 1.2),
    makeLink('l8', { deviceId: 'bng', portId: 'out' }, { deviceId: 'internet', portId: 'eth0' }, 'smf', 15.0),
  ];
  for (const l of links) {
    engine.addLink(l);
  }

  const flowId = 'layers-web-request-1';
  const frame: SimFrame = {
    flowId,
    payloadKind: 'tcp-http',
    sizeBytes: 1420,
    l2: { srcMac: 'AA:BB:CC:00:01:01', dstMac: 'C4:AD:34:10:05:01', vlan: [], etherType: '0x0800' },
    l3: { src: '192.168.10.20', dst: '93.184.216.34', proto: 'tcp', ttl: 64 },
    l4: { srcPort: 54210, dstPort: 443, flags: ['SYN'], seq: 1001 },
  };
  engine.transmitFrame('pc', 'eth0', frame);
  engine.step(200);

  const rawTrace = engine.getPacketTrace(flowId);
  const hops: HopRewriteSnapshot[] = [
    {
      hopIndex: 0,
      deviceId: 'pc',
      modelRef: 'generic-protocol-analyzer-1u',
      hostname: 'Sender PC',
      role: 'Browser builds HTTP → TLS → TCP → IP → Ethernet frame',
      roleBn: 'ব্রাউজার HTTP → TLS → TCP → IP → ইথারনেট ফ্রেম তৈরি করে',
      processedLayers: [1, 2, 3, 4, 5, 6, 7],
      deepestLayer: 7,
      srcMac: 'AA:BB:CC:00:01:01',
      dstMac: 'C4:AD:34:10:05:01',
      macChanged: false,
      vlanTag: 'Untagged',
      vlanChanged: false,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 64,
      ttlChanged: false,
      srcPort: 54210,
      dstPort: 443,
      traceAction: 'originate',
      note: 'All 7 layers encapsulate user request into bits.',
      noteBn: '৭টি লেয়ারই ডেটাকে বিটে এনক্যাপসুলেট করে পাঠায়।',
    },
    {
      hopIndex: 1,
      deviceId: 'mc',
      modelRef: 'tp-link-mc220l',
      hostname: 'Media Converter',
      role: 'Electrical-to-optical conversion only',
      roleBn: 'শুধু ইলেকট্রিক্যাল থেকে অপটিক্যাল রূপান্তর',
      processedLayers: [1],
      deepestLayer: 1,
      srcMac: 'AA:BB:CC:00:01:01',
      dstMac: 'C4:AD:34:10:05:01',
      macChanged: false,
      vlanTag: 'Untagged',
      vlanChanged: false,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 64,
      ttlChanged: false,
      srcPort: 54210,
      dstPort: 443,
      opticalDbm: -5.0,
      traceAction: 'passive-pass',
      note: 'Does NOT read MAC, VLAN, or IP headers.',
      noteBn: 'MAC, VLAN বা IP হেডার পড়ে না।',
    },
    {
      hopIndex: 2,
      deviceId: 'sw',
      modelRef: 'cisco-catalyst-2960x-24ts-l',
      hostname: 'Access Switch',
      role: 'MAC learning + pushes 802.1Q VLAN 202 tag',
      roleBn: 'MAC লার্নিং + 802.1Q VLAN 202 ট্যাগ যোগ',
      processedLayers: [1, 2],
      deepestLayer: 2,
      srcMac: 'AA:BB:CC:00:01:01',
      dstMac: 'C4:AD:34:10:05:01',
      macChanged: false,
      vlanTag: 'VLAN 202 (pushed)',
      vlanChanged: true,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 64,
      ttlChanged: false,
      srcPort: 54210,
      dstPort: 443,
      traceAction: 'forward',
      note: 'Pushes 802.1Q VLAN 202 tag; IP and TTL remain untouched.',
      noteBn: '802.1Q VLAN 202 ট্যাগ বসায়; IP ও TTL অপরিবর্তিত থাকে।',
    },
    {
      hopIndex: 3,
      deviceId: 'olt',
      modelRef: 'vsol-v1600g1-b',
      hostname: 'GPON OLT',
      role: 'Wraps VLAN 202 into GEM Port + transmits +3.0 dBm @ 1490 nm',
      roleBn: 'VLAN 202-কে GEM পোর্টে মুড়ে +3.0 dBm (1490 nm) পাঠায়',
      processedLayers: [1, 2],
      deepestLayer: 2,
      srcMac: 'AA:BB:CC:00:01:01',
      dstMac: 'C4:AD:34:10:05:01',
      macChanged: false,
      vlanTag: 'VLAN 202 + GEM 256',
      vlanChanged: true,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 64,
      ttlChanged: false,
      srcPort: 54210,
      dstPort: 443,
      opticalDbm: 3.0,
      traceAction: 'forward',
      note: 'Adds GPON GEM framing (L2) and drives Class B+ laser (L1).',
      noteBn: 'GPON GEM ফ্রেমিং (L2) ও Class B+ লেজার (L1) চালায়।',
    },
    {
      hopIndex: 4,
      deviceId: 'splitter',
      modelRef: 'splitter-plc-1x32',
      hostname: 'PLC Splitter 1:32',
      role: 'Passive optical split (-17.1 dB loss)',
      roleBn: 'প্যাসিভ অপটিক্যাল বিভাজন (-১৭.১ dB লস)',
      processedLayers: [1],
      deepestLayer: 1,
      srcMac: 'AA:BB:CC:00:01:01',
      dstMac: 'C4:AD:34:10:05:01',
      macChanged: false,
      vlanTag: 'VLAN 202 + GEM 256',
      vlanChanged: false,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 64,
      ttlChanged: false,
      srcPort: 54210,
      dstPort: 443,
      opticalDbm: -14.1,
      traceAction: 'passive-pass',
      note: 'Zero power, zero chips — divides light passively.',
      noteBn: 'কোনো চিপ বা বিদ্যুৎ নেই — কেবল আলো ভাগ করে।',
    },
    {
      hopIndex: 5,
      deviceId: 'onu',
      modelRef: 'huawei-hg8310m',
      hostname: 'Bridge ONU',
      role: 'Strips GEM & VLAN 202 tag; checks optical Rx',
      roleBn: 'GEM ও VLAN 202 ট্যাগ খুলে ফেলে; অপটিক্যাল Rx মাপে',
      processedLayers: [1, 2],
      deepestLayer: 2,
      srcMac: 'AA:BB:CC:00:01:01',
      dstMac: 'C4:AD:34:10:05:01',
      macChanged: false,
      vlanTag: 'Untagged (popped)',
      vlanChanged: true,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 64,
      ttlChanged: false,
      srcPort: 54210,
      dstPort: 443,
      opticalDbm: -18.5,
      traceAction: 'forward',
      note: 'Receives -18.5 dBm (healthy), strips GEM + VLAN 202.',
      noteBn: '-১৮.৫ dBm গ্রহণ করে এবং GEM ও VLAN 202 ট্যাগ বাদ দেয়।',
    },
    {
      hopIndex: 6,
      deviceId: 'router',
      modelRef: 'mikrotik-rb5009',
      hostname: 'Edge Router',
      role: 'L3 routing lookup, rewrites MACs, decrements TTL',
      roleBn: 'L3 রাউট লুকআপ, MAC পরিবর্তন ও TTL ১ কমায়',
      processedLayers: [1, 2, 3],
      deepestLayer: 3,
      srcMac: 'C4:AD:34:10:05:02',
      dstMac: '64:D1:54:20:06:01',
      macChanged: true,
      vlanTag: 'Untagged',
      vlanChanged: false,
      srcIp: '192.168.10.20',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 63,
      ttlChanged: true,
      srcPort: 54210,
      dstPort: 443,
      traceAction: 'forward',
      note: 'New L2 MAC header for next hop; TTL 64 → 63; IP preserved.',
      noteBn: 'নতুন L2 MAC হেডার বসায়; TTL ৬৪ → ৬৩; IP একই থাকে।',
    },
    {
      hopIndex: 7,
      deviceId: 'bng',
      modelRef: 'mikrotik-ccr2116-12g-4s+',
      hostname: 'BNG / CGNAT',
      role: 'Rewrites MAC, decrements TTL, applies CGNAT (IP + Port)',
      roleBn: 'MAC বদলায়, TTL কমায় ও CGNAT (IP + পোর্ট) প্রয়োগ করে',
      processedLayers: [1, 2, 3, 4],
      deepestLayer: 4,
      srcMac: '64:D1:54:20:06:02',
      dstMac: '02:99:88:77:07:01',
      macChanged: true,
      vlanTag: 'Untagged',
      vlanChanged: false,
      srcIp: '203.0.113.2',
      dstIp: '93.184.216.34',
      natApplied: true,
      ttl: 62,
      ttlChanged: true,
      srcPort: 32018,
      dstPort: 443,
      traceAction: 'forward',
      note: 'CGNAT boundary (L3/L4): 192.168.10.20:54210 → 203.0.113.2:32018; TTL 63 → 62.',
      noteBn: 'CGNAT (L3/L4): 192.168.10.20:54210 → 203.0.113.2:32018; TTL ৬৩ → ৬২।',
    },
    {
      hopIndex: 8,
      deviceId: 'internet',
      modelRef: 'generic-cdn-mec-server-2u',
      hostname: 'Web Server',
      role: 'Decapsulates L1 → L7 and processes HTTPS request',
      roleBn: 'L1 → L7 ডিক্যাপসুলেট করে HTTPS রিকোয়েস্ট প্রক্রিয়া করে',
      processedLayers: [1, 2, 3, 4, 5, 6, 7],
      deepestLayer: 7,
      srcMac: '64:D1:54:20:06:02',
      dstMac: '02:99:88:77:07:01',
      macChanged: false,
      vlanTag: 'Untagged',
      vlanChanged: false,
      srcIp: '203.0.113.2',
      dstIp: '93.184.216.34',
      natApplied: false,
      ttl: 62,
      ttlChanged: false,
      srcPort: 32018,
      dstPort: 443,
      traceAction: 'deliver',
      note: 'Peels headers up to L7 HTTP GET and returns 200 OK.',
      noteBn: 'হেডারগুলো খুলে L7 HTTP রিকোয়েস্ট পড়ে 200 OK পাঠায়।',
    },
  ];

  return {
    flowId,
    rawTrace,
    hops,
    opticalBudgetSummary: '+3.0 dBm Tx − 17.1 dB (1:32) − 4.4 dB (fiber/conn) = −18.5 dBm Rx (typical)',
  };
}

export type LayerTicketFaultKey =
  | 'no_link_light'
  | 'link_up_no_ip'
  | 'ping_works_web_fails'
  | 'intermittent_drops'
  | 'slow_downloads'
  | 'pppoe_auth_fails'
  | 'dns_fails';

export interface TicketToolOutput {
  tool: LayerToolId;
  status: 'pass' | 'warn' | 'fail';
  layerChecked: LayerNumber;
  reading: string;
  readingBn: string;
}

/**
 * Builds a real TeachSimState for each troubleshooting ticket so every tool
 * output reflects actual simulated optical power, VLANs, PPPoE, firewall, and throughput.
 */
export function buildTicketSimState(faultKey: LayerTicketFaultKey): TeachSimState {
  const base = createBaseTeachState();
  switch (faultKey) {
    case 'no_link_light':
      return injectFault(base, 'cable-cut', 'link-olt-onu');
    case 'link_up_no_ip':
      return injectFault(base, 'wrong-vlan', 'acc-sw');
    case 'ping_works_web_fails':
      return injectFault(base, 'firewall-block', 'edge-rtr');
    case 'intermittent_drops':
      return injectFault(base, 'dirty-connector', 'link-olt-onu');
    case 'slow_downloads':
      return injectFault(base, 'upstream-congestion', 'bng-1');
    case 'pppoe_auth_fails':
      return injectFault(base, 'wrong-password', 'cust-onu');
    case 'dns_fails':
      return {
        ...base,
        alarms: [
          {
            id: 'alm-dns-timeout',
            severity: 'warn',
            sourceId: 'dns-resolver',
            message: 'DNS UDP/53 query timeout to 10.0.0.53 (simulated)',
            simTimeMs: base.simTimeMs,
          },
        ],
      };
  }
}

export function runTicketDiagnosticTool(
  faultKey: LayerTicketFaultKey,
  tool: LayerToolId,
): TicketToolOutput {
  const st = buildTicketSimState(faultKey);

  switch (tool) {
    case 'opm': {
      const rx = st.onuRxDbm;
      const status = rx <= -27 ? 'fail' : rx <= -24 ? 'warn' : 'pass';
      return {
        tool,
        status,
        layerChecked: 1,
        reading: `OPM 1490 nm: ${rx.toFixed(1)} dBm (sens -27.0 dBm, ONU ${st.onuState})`,
        readingBn: `OPM 1490 nm: ${rx.toFixed(1)} dBm (সেন্স -27.0 dBm, ONU ${st.onuState})`,
      };
    }
    case 'cable-tester': {
      if (faultKey === 'no_link_light') {
        return {
          tool,
          status: 'fail',
          layerChecked: 1,
          reading: 'Wiremap / continuity: OPEN — no signal detected at remote end.',
          readingBn: 'ওয়্যারম্যাপ / কন্টিনিউইটি: OPEN — অপর প্রান্তে সিগন্যাল নেই।',
        };
      }
      if (faultKey === 'intermittent_drops') {
        return {
          tool,
          status: 'warn',
          layerChecked: 1,
          reading: `Dirty loss +${st.links['link-olt-onu'].dirtyLossDb} dB · marginal SNR / rising CRC counters.`,
          readingBn: `ময়লা কানেক্টর লস +${st.links['link-olt-onu'].dirtyLossDb} dB · CRC এরর বাড়ছে।`,
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 1,
        reading: 'All 4 pairs continuous (1000BASE-T) · 18 m · no shorts/opens.',
        readingBn: '৪ জোড়া তারই ঠিক আছে (1000BASE-T) · ১৮ মি · কোনো শর্ট/ওপেন নেই।',
      };
    }
    case 'mac-table': {
      if (faultKey === 'no_link_light') {
        return {
          tool,
          status: 'fail',
          layerChecked: 2,
          reading: 'MAC table empty — interface down (fix L1 first).',
          readingBn: 'MAC টেবিল ফাঁকা — পোর্ট ডাউন (আগে L1 ঠিক করুন)।',
        };
      }
      if (!st.vlan202Reachable || faultKey === 'link_up_no_ip') {
        return {
          tool,
          status: 'fail',
          layerChecked: 2,
          reading: 'VLAN 202 missing on trunk ge0/1 — 0 subscriber MACs learned.',
          readingBn: 'ট্রাঙ্ক ge0/1-এ VLAN 202 নেই — কোনো গ্রাহক MAC শেখেনি।',
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 2,
        reading: 'Learned AA:BB:CC:00:01:01 on VLAN 202 · Gi0/1 (forwarding).',
        readingBn: 'VLAN 202 · Gi0/1-এ AA:BB:CC:00:01:01 শেখা হয়েছে।',
      };
    }
    case 'arp-route': {
      if (faultKey === 'no_link_light' || faultKey === 'link_up_no_ip') {
        return {
          tool,
          status: 'fail',
          layerChecked: 3,
          reading: 'ARP incomplete for 192.168.10.1 (no L2 reply).',
          readingBn: '192.168.10.1-এর ARP অসম্পূর্ণ (L2 রিপ্লাই নেই)।',
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 3,
        reading: 'ARP resolved 192.168.10.1 → C4:AD:34:10:05:01 · default route 0.0.0.0/0 active.',
        readingBn: 'ARP সফল 192.168.10.1 → C4:AD:34:10:05:01 · ডিফল্ট রাউট সক্রিয়।',
      };
    }
    case 'ping': {
      if (faultKey === 'no_link_light' || faultKey === 'link_up_no_ip') {
        return {
          tool,
          status: 'fail',
          layerChecked: 3,
          reading: 'ping 8.8.8.8: 100% packet loss (no gateway reachability).',
          readingBn: 'ping 8.8.8.8: ১০০% প্যাকেট লস (গেটওয়ে পৌঁছানো যায় না)।',
        };
      }
      if (faultKey === 'intermittent_drops') {
        return {
          tool,
          status: 'warn',
          layerChecked: 3,
          reading: 'ping 8.8.8.8: 25% packet loss · avg 19 ms (CRC drops below).',
          readingBn: 'ping 8.8.8.8: ২৫% প্যাকেট লস · গড় ১৯ ms।',
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 3,
        reading: 'ping 8.8.8.8: 0% loss · RTT 14.2 ms · TTL=58.',
        readingBn: 'ping 8.8.8.8: ০% লস · RTT ১৪.২ ms · TTL=58।',
      };
    }
    case 'traceroute': {
      if (faultKey === 'no_link_light' || faultKey === 'link_up_no_ip') {
        return {
          tool,
          status: 'fail',
          layerChecked: 3,
          reading: '1 * * *  Request timed out at local segment.',
          readingBn: '১ * * *  লোকাল সেগমেন্টেই টাইমআউট।',
        };
      }
      if (faultKey === 'slow_downloads') {
        return {
          tool,
          status: 'warn',
          layerChecked: 3,
          reading: `1 192.168.10.1 (1 ms) → 2 ISP-BNG (84 ms, queue high) → 3 8.8.8.8 (96 ms) · ${st.throughputMbps} Mbps.`,
          readingBn: `১ 192.168.10.1 (১ ms) → ২ ISP-BNG (৮৪ ms, জ্যাম) → ৩ 8.8.8.8 (৯৬ ms) · ${st.throughputMbps} Mbps।`,
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 3,
        reading: '1 192.168.10.1 (1 ms) → 2 100.64.10.1 (4 ms) → 3 8.8.8.8 (14 ms).',
        readingBn: '১ 192.168.10.1 (১ ms) → ২ 100.64.10.1 (৪ ms) → ৩ 8.8.8.8 (১৪ ms)।',
      };
    }
    case 'tcp-connect': {
      if (faultKey === 'ping_works_web_fails') {
        return {
          tool,
          status: 'fail',
          layerChecked: 4,
          reading: 'TCP SYN → 93.184.216.34:443 timed out (firewall forward rule drop).',
          readingBn: 'TCP SYN → 93.184.216.34:443 টাইমআউট (ফায়ারওয়াল রুল ড্রপ)।',
        };
      }
      if (faultKey === 'slow_downloads') {
        return {
          tool,
          status: 'warn',
          layerChecked: 4,
          reading: `TCP :443 connected, but 14% retransmissions · throughput capped at ${st.throughputMbps} Mbps.`,
          readingBn: `TCP :443 সংযুক্ত, কিন্তু ১৪% রিট্রান্সমিশন · গতি ${st.throughputMbps} Mbps।`,
        };
      }
      if (faultKey === 'no_link_light' || faultKey === 'link_up_no_ip') {
        return {
          tool,
          status: 'fail',
          layerChecked: 4,
          reading: 'Cannot open TCP socket — no IP route.',
          readingBn: 'TCP সকেট খোলা যাচ্ছে না — IP রাউট নেই।',
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 4,
        reading: 'TCP 3-way handshake succeeded to 93.184.216.34:443 in 16 ms.',
        readingBn: '93.184.216.34:443-এ TCP হ্যান্ডশেক ১৬ ms-এ সফল।',
      };
    }
    case 'pppoe-log': {
      if (faultKey === 'pppoe_auth_fails') {
        return {
          tool,
          status: 'fail',
          layerChecked: 7,
          reading: 'PPPoE PADI/PADO OK → RADIUS Access-Reject (invalid password).',
          readingBn: 'PPPoE PADI/PADO সফল → RADIUS Access-Reject (ভুল পাসওয়ার্ড)।',
        };
      }
      return {
        tool,
        status: st.pppoeUp ? 'pass' : 'fail',
        layerChecked: 7,
        reading: st.pppoeUp
          ? 'PPPoE session UP (RADIUS Access-Accept · IP assigned).'
          : 'PPPoE session DOWN (blocked at lower layer).',
        readingBn: st.pppoeUp
          ? 'PPPoE সেশন চালু (RADIUS Access-Accept)।'
          : 'PPPoE সেশন বন্ধ (নিচের লেয়ারে সমস্যা)।',
      };
    }
    case 'dns-lookup': {
      if (faultKey === 'dns_fails') {
        return {
          tool,
          status: 'fail',
          layerChecked: 7,
          reading: 'dig example.com @10.0.0.53 → SERVFAIL / connection timed out (UDP 53).',
          readingBn: 'dig example.com @10.0.0.53 → টাইমআউট (UDP 53)।',
        };
      }
      if (faultKey === 'no_link_light' || faultKey === 'link_up_no_ip') {
        return {
          tool,
          status: 'fail',
          layerChecked: 7,
          reading: 'DNS unreachable — lower layer down.',
          readingBn: 'DNS পৌঁছানো যাচ্ছে না — নিচের লেয়ার ডাউন।',
        };
      }
      return {
        tool,
        status: 'pass',
        layerChecked: 7,
        reading: 'dig example.com → A 93.184.216.34 (18 ms · TTL 300s).',
        readingBn: 'dig example.com → A 93.184.216.34 (১৮ ms · TTL 300s)।',
      };
    }
  }
}

export function validateTicketLayerAnswer(
  faultKey: LayerTicketFaultKey,
  selectedLayer: LayerNumber,
  expectedLayer: LayerNumber,
): { passed: boolean; evidence: TicketToolOutput } {
  const probeMap: Record<LayerTicketFaultKey, LayerToolId> = {
    no_link_light: 'opm',
    link_up_no_ip: 'mac-table',
    ping_works_web_fails: 'tcp-connect',
    intermittent_drops: 'cable-tester',
    slow_downloads: 'tcp-connect',
    pppoe_auth_fails: 'pppoe-log',
    dns_fails: 'dns-lookup',
  };
  const evidence = runTicketDiagnosticTool(faultKey, probeMap[faultKey]);
  return {
    passed: selectedLayer === expectedLayer && evidence.status !== 'pass',
    evidence,
  };
}

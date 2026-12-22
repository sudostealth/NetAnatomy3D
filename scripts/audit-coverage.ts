import fs from 'node:fs';
import path from 'node:path';
import type {
  CableData,
  ConnectorData,
  DeviceData,
  LabPartJsonData,
  ModuleData,
} from '../src/data/schemas';
import type { ReferenceDevice } from '../src/data/referenceSchema';

const DATA_ROOT = path.resolve(process.cwd(), 'src/data');
const OUT_FILE = path.resolve(process.cwd(), 'docs/coverage-matrix.md');

interface TargetItem {
  item: string;
  category: 'Active' | 'Passive' | 'Test' | 'Infrastructure' | 'Service';
  schemaCategory: string;
  match: (ctx: DataContext) => { status: 'present' | 'partial' | 'missing'; ids: string[]; notes: string };
}

interface DataContext {
  devices: DeviceData[];
  modules: ModuleData[];
  cables: CableData[];
  connectors: ConnectorData[];
  parts: LabPartJsonData[];
  references: Map<string, ReferenceDevice>;
  partTrees: Set<string>;
}

const FACE_NAMES = ['front', 'rear', 'left', 'right', 'top', 'bottom'] as const;
const LED_SUPPORTED_CATEGORIES = new Set([
  'router',
  'switch',
  'olt',
  'onu',
  'media-converter',
  'access-point',
  'firewall',
  'bras',
  'wlc',
  'load-balancer',
  'modem',
  'hub-repeater-bridge',
  'sdn-controller',
  'test-instrument',
  'rack',
  'pdu',
  'ups',
  'fan-tray',
  'cable-management',
  'iot-gateway',
  'server-appliance',
]);

function readJson<T>(absPath: string): T {
  return JSON.parse(fs.readFileSync(absPath, 'utf-8')) as T;
}

function loadContext(): DataContext {
  const deviceDir = path.join(DATA_ROOT, 'devices');
  const devices: DeviceData[] = [];
  for (const file of fs.readdirSync(deviceDir).filter((f) => f.endsWith('.json')).sort()) {
    const raw = readJson<DeviceData[] | DeviceData>(path.join(deviceDir, file));
    if (Array.isArray(raw)) devices.push(...raw);
    else devices.push(raw);
  }

  const modules = readJson<ModuleData[]>(path.join(DATA_ROOT, 'modules/index.json'));
  const cables = readJson<CableData[]>(path.join(DATA_ROOT, 'cables/index.json'));
  const connectors = readJson<ConnectorData[]>(path.join(DATA_ROOT, 'connectors/index.json'));

  const partsDir = path.join(DATA_ROOT, 'parts');
  const parts = fs
    .readdirSync(partsDir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => readJson<LabPartJsonData>(path.join(partsDir, f)));

  const refDir = path.join(DATA_ROOT, 'reference');
  const references = new Map<string, ReferenceDevice>();
  const partTrees = new Set<string>();
  for (const file of fs.readdirSync(refDir).filter((f) => f.endsWith('.json')).sort()) {
    if (file.endsWith('.parts.json')) {
      partTrees.add(file.replace(/\.parts\.json$/, ''));
    } else {
      const ref = readJson<ReferenceDevice>(path.join(refDir, file));
      references.set(ref.deviceId, ref);
    }
  }

  return { devices, modules, cables, connectors, parts, references, partTrees };
}

function textOf(d: DeviceData): string {
  return `${d.id} ${d.name} ${d.model} ${d.category} ${d.typicalIspRole} ${d.whatIsIt} ${d.useCases.join(' ')}`.toLowerCase();
}

const TARGET_LIST: TargetItem[] = [
  // ACTIVE
  {
    item: 'Hub',
    category: 'Active',
    schemaCategory: 'hub-repeater-bridge',
    match: ({ devices }) => {
      const ids = devices
        .filter((d) => d.category === 'hub-repeater-bridge' && /\bhub\b/i.test(`${d.name} ${d.typicalIspRole}`))
        .map((d) => d.id);
      return ids.length
        ? { status: 'present', ids, notes: 'Active Ethernet hub hardware record found.' }
        : { status: 'missing', ids: [], notes: 'No dedicated Ethernet hub record in catalog.' };
    },
  },
  {
    item: 'Repeater',
    category: 'Active',
    schemaCategory: 'hub-repeater-bridge',
    match: ({ devices }) => {
      const dedicated = devices
        .filter((d) => d.category === 'hub-repeater-bridge' && /\b(repeater|regenerator)\b/i.test(d.name))
        .map((d) => d.id);
      if (dedicated.length) {
        return { status: 'present', ids: dedicated, notes: 'Copper repeater and optical 3R regenerator records present.' };
      }
      const ids = devices
        .filter((d) => d.category === 'hub-repeater-bridge' || /\brepeater\b/i.test(textOf(d)))
        .map((d) => d.id);
      return ids.length
        ? { status: 'partial', ids, notes: 'Referenced in descriptions, no dedicated repeater model.' }
        : { status: 'missing', ids: [], notes: 'No copper/optical/Wi-Fi repeater device record.' };
    },
  },
  {
    item: 'Bridge',
    category: 'Active',
    schemaCategory: 'hub-repeater-bridge',
    match: ({ devices }) => {
      const dedicated = devices
        .filter((d) => d.category === 'hub-repeater-bridge' && /\bbridge\b/i.test(d.name))
        .map((d) => d.id);
      if (dedicated.length) {
        return { status: 'present', ids: dedicated, notes: 'Dedicated Layer-2 bridge hardware record present.' };
      }
      const ids = devices
        .filter((d) => d.category === 'onu' && /\bbridge\b/i.test(`${d.typicalIspRole} ${d.whatIsIt}`))
        .map((d) => d.id);
      return ids.length
        ? { status: 'partial', ids, notes: 'Bridge mode covered via SFU ONUs; no standalone Layer-2 bridge device.' }
        : { status: 'missing', ids: [], notes: 'No standalone Layer-2 bridge hardware record.' };
    },
  },
  {
    item: 'Gateway',
    category: 'Active',
    schemaCategory: 'router',
    match: ({ devices }) => {
      const ids = devices
        .filter((d) => d.category === 'router' || /\bgateway\b/i.test(textOf(d)))
        .map((d) => d.id);
      return ids.length
        ? { status: 'present', ids: ids.slice(0, 8), notes: `${ids.length} router/gateway records in catalog.` }
        : { status: 'missing', ids: [], notes: 'No gateway device record.' };
    },
  },
  {
    item: 'Firewall',
    category: 'Active',
    schemaCategory: 'firewall',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'firewall' || /\bfirewall\b/i.test(`${d.name} ${d.typicalIspRole}`)).map((d) => d.id);
      return ids.length
        ? { status: 'present', ids, notes: 'Dedicated firewall appliance present.' }
        : { status: 'missing', ids: [], notes: 'No dedicated hardware firewall / NGFW appliance.' };
    },
  },
  {
    item: 'BRAS/BNG',
    category: 'Active',
    schemaCategory: 'bras',
    match: ({ devices }) => {
      const dedicated = devices.filter((d) => d.category === 'bras').map((d) => d.id);
      if (dedicated.length) {
        return { status: 'present', ids: dedicated, notes: 'Dedicated carrier BRAS/BNG chassis record present.' };
      }
      const ids = devices
        .filter((d) => /\b(bras|bng|pppoe)\b/i.test(`${d.typicalIspRole} ${d.whatIsIt}`))
        .map((d) => d.id);
      return ids.length
        ? { status: 'partial', ids, notes: 'Covered via MikroTik CCR / Cisco ASR / Juniper MX routers; no dedicated BRAS category record.' }
        : { status: 'missing', ids: [], notes: 'No BRAS/BNG appliance.' };
    },
  },
  {
    item: 'Access Controller / WLC',
    category: 'Active',
    schemaCategory: 'wlc',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'wlc' || /\bwlc\b|wireless.*controller|access controller/i.test(textOf(d))).map((d) => d.id);
      return ids.length
        ? { status: 'present', ids, notes: 'Dedicated WLC record present.' }
        : { status: 'missing', ids: [], notes: 'APs exist (Omada, UniFi), but no WLC / controller appliance.' };
    },
  },
  {
    item: 'Load Balancer',
    category: 'Active',
    schemaCategory: 'load-balancer',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'load-balancer' || /load[- ]?balancer|adc/i.test(`${d.name} ${d.typicalIspRole}`)).map((d) => d.id);
      return ids.length
        ? { status: 'present', ids, notes: 'Dedicated load balancer present.' }
        : { status: 'missing', ids: [], notes: 'No hardware ADC / load balancer appliance.' };
    },
  },
  {
    item: 'Modem / CPE (DSL, Cable, ONT-integrated)',
    category: 'Active',
    schemaCategory: 'modem',
    match: ({ devices }) => {
      const modems = devices.filter((d) => d.category === 'modem' || (d.category !== 'coax-splitter' && /\b(vdsl|adsl|dsl|docsis|cable modem)\b/i.test(`${d.name} ${d.typicalIspRole}`)));
      const hguOnts = devices.filter((d) => d.category === 'onu' && /\b(hgu|gateway|wi-?fi|ont)\b/i.test(textOf(d)));
      if (modems.length) return { status: 'present', ids: [...modems, ...hguOnts].map((d) => d.id), notes: 'DSL/Cable modem and ONT CPE covered.' };
      if (hguOnts.length) return { status: 'partial', ids: hguOnts.map((d) => d.id), notes: 'ONT-integrated CPE present; DSL and DOCSIS cable modems missing.' };
      return { status: 'missing', ids: [], notes: 'No modem/CPE records.' };
    },
  },
  {
    item: 'SDN Controller appliance',
    category: 'Active',
    schemaCategory: 'sdn-controller',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'sdn-controller' || /\bsdn\b/i.test(`${d.name} ${d.typicalIspRole}`)).map((d) => d.id);
      return ids.length
        ? { status: 'present', ids, notes: 'SDN controller appliance present.' }
        : { status: 'missing', ids: [], notes: 'No dedicated SDN controller appliance.' };
    },
  },

  // PASSIVE
  {
    item: 'ODF',
    category: 'Passive',
    schemaCategory: 'odf',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'odf').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Rackmount ODF present.' } : { status: 'missing', ids: [], notes: 'No Optical Distribution Frame (ODF) record.' };
    },
  },
  {
    item: 'Fiber Patch Panel',
    category: 'Passive',
    schemaCategory: 'patch-panel',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'patch-panel' && /\b(fiber|lc|sc|optical|cch)\b/i.test(`${d.name} ${d.typicalIspRole}`)).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Fiber patch panel present.' } : { status: 'missing', ids: [], notes: 'No fiber patch panel record.' };
    },
  },
  {
    item: 'Copper Patch Panel',
    category: 'Passive',
    schemaCategory: 'patch-panel',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'patch-panel' && /copper|rj45|cat6|utp/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Copper patch panel present.' } : { status: 'missing', ids: [], notes: 'No 24/48-port RJ45 patch panel record.' };
    },
  },
  {
    item: 'Optical Attenuator (fixed + variable)',
    category: 'Passive',
    schemaCategory: 'attenuator',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'attenuator').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Attenuator records present.' } : { status: 'missing', ids: [], notes: 'No fixed or variable optical attenuator record.' };
    },
  },
  {
    item: 'WDM Coupler (CWDM, DWDM, PON WDM / triplexer filter)',
    category: 'Passive',
    schemaCategory: 'wdm',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'wdm' || /\b(cwdm|dwdm|triplexer|wdm coupler)\b/i.test(`${d.name} ${d.typicalIspRole}`)).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'WDM coupler records present.' } : { status: 'missing', ids: [], notes: 'No CWDM/DWDM/PON WDM mux or triplexer filter record.' };
    },
  },
  {
    item: 'Splice Closure',
    category: 'Passive',
    schemaCategory: 'splice-closure',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'splice-closure').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Inline/dome splice closure present.' } : { status: 'missing', ids: [], notes: 'No aerial/underground fiber splice closure record.' };
    },
  },
  {
    item: 'FDB / NAP Box',
    category: 'Passive',
    schemaCategory: 'fdb-box',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'fdb-box').map((d) => d.id);
      return ids.length
        ? { status: 'present', ids, notes: 'FDB/NAP distribution box present.' }
        : { status: 'missing', ids: [], notes: 'Splitters exist inside devices, but no wall/pole FDB/NAP enclosure record.' };
    },
  },
  {
    item: 'Coaxial Splitter',
    category: 'Passive',
    schemaCategory: 'coax-splitter',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'coax-splitter').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Coaxial splitter present.' } : { status: 'missing', ids: [], notes: 'No RF/F-type coaxial splitter record.' };
    },
  },
  {
    item: 'Patch cord / pigtail / drop cable',
    category: 'Passive',
    schemaCategory: 'cable',
    match: ({ cables, parts }) => {
      const cableIds = cables.filter((c) => ['fiber-patch', 'pigtail', 'drop-cable', 'utp', 'dac'].includes(c.category)).map((c) => c.id);
      const partIds = parts.filter((p) => p.id === 'patch-cord' || p.id === 'utp-cable').map((p) => p.id);
      return cableIds.length
        ? { status: 'present', ids: [...cableIds, ...partIds], notes: `${cableIds.length} cables + ${partIds.length} 3D lab parts.` }
        : { status: 'missing', ids: [], notes: 'No cable records.' };
    },
  },
  {
    item: 'SFP / SFP+ / QSFP+ transceivers',
    category: 'Passive',
    schemaCategory: 'module',
    match: ({ modules, parts }) => {
      const ids = [
        ...modules.map((m) => m.id),
        ...parts.filter((p) => p.id === 'transceiver-module').map((p) => p.id),
      ];
      return modules.length
        ? { status: 'present', ids: ids.slice(0, 10), notes: `${modules.length} transceiver modules (+1 3D lab part).` }
        : { status: 'missing', ids: [], notes: 'No transceiver modules.' };
    },
  },

  // TEST
  {
    item: 'Optical Power Meter',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /power meter|\bopm\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'OPM instrument present.' } : { status: 'missing', ids: [], notes: 'No Optical Power Meter (OPM) record.' };
    },
  },
  {
    item: 'OTDR',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /\botdr\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'OTDR instrument present.' } : { status: 'missing', ids: [], notes: 'No Optical Time-Domain Reflectometer record.' };
    },
  },
  {
    item: 'Optical Light Source',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /light source|\bols\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Optical light source present.' } : { status: 'missing', ids: [], notes: 'No Optical Light Source (OLS) record.' };
    },
  },
  {
    item: 'Visual Fault Locator',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /visual fault|\bvfl\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'VFL laser pen present.' } : { status: 'missing', ids: [], notes: 'No Visual Fault Locator (650 nm) record.' };
    },
  },
  {
    item: 'Fiber Identifier',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /fiber identifier|\bofi\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Live fiber identifier present.' } : { status: 'missing', ids: [], notes: 'No Optical Fiber Identifier (OFI) record.' };
    },
  },
  {
    item: 'Network Cable Tester',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /cable tester|lan tester|rj45 tester/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Network cable tester present.' } : { status: 'missing', ids: [], notes: 'No twisted-pair / PoE cable tester record.' };
    },
  },
  {
    item: 'Protocol Analyzer / sniffer',
    category: 'Test',
    schemaCategory: 'test-instrument',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'test-instrument' && /protocol analyzer|sniffer|tap/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Protocol analyzer present.' } : { status: 'missing', ids: [], notes: 'No hardware packet capture / protocol analyzer record.' };
    },
  },

  // INFRASTRUCTURE
  {
    item: '19-inch Rack / Cabinet',
    category: 'Infrastructure',
    schemaCategory: 'rack',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'rack').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: '19-inch rack cabinet present.' } : { status: 'missing', ids: [], notes: 'No 19-inch cabinet / open-frame rack record.' };
    },
  },
  {
    item: 'Chassis / Shelf with line cards',
    category: 'Infrastructure',
    schemaCategory: 'olt',
    match: ({ devices }) => {
      const withCards = devices.filter((d) => (d.cardSlots?.length ?? 0) > 0).map((d) => d.id);
      const ids = devices
        .filter((d) => (d.cardSlots?.length ?? 0) > 0 || /ma5608t|c320|an5516/i.test(d.id))
        .map((d) => d.id);
      if (withCards.length) {
        return { status: 'present', ids, notes: 'Modular chassis with populated cardSlots[] metadata present.' };
      }
      return ids.length
        ? { status: 'partial', ids, notes: 'Chassis OLTs exist, but cardSlots[] metadata is not yet populated on them.' }
        : { status: 'missing', ids: [], notes: 'No modular chassis / shelf record.' };
    },
  },
  {
    item: 'PDU',
    category: 'Infrastructure',
    schemaCategory: 'pdu',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'pdu').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Rack PDU present.' } : { status: 'missing', ids: [], notes: 'No rackmount AC/DC Power Distribution Unit record.' };
    },
  },
  {
    item: 'UPS',
    category: 'Infrastructure',
    schemaCategory: 'ups',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'ups').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'UPS record present.' } : { status: 'missing', ids: [], notes: 'No online double-conversion rackmount UPS record.' };
    },
  },
  {
    item: 'Fan Tray',
    category: 'Infrastructure',
    schemaCategory: 'fan-tray',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'fan-tray').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Fan tray record present.' } : { status: 'missing', ids: [], notes: 'No 1U/2U rack fan tray record.' };
    },
  },
  {
    item: 'Cable Management Tray / Brush Panel',
    category: 'Infrastructure',
    schemaCategory: 'cable-management',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'cable-management').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'Cable management record present.' } : { status: 'missing', ids: [], notes: 'No D-ring organizer or brush panel record.' };
    },
  },
  {
    item: 'RAKwireless WisGate IoT gateway',
    category: 'Infrastructure',
    schemaCategory: 'iot-gateway',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'iot-gateway' || /wisgate|rakwireless/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'WisGate IoT gateway present.' } : { status: 'missing', ids: [], notes: 'No LoRaWAN / RAKwireless WisGate gateway record.' };
    },
  },

  // SERVICE
  {
    item: 'WLC (Service / Controller)',
    category: 'Service',
    schemaCategory: 'wlc',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'wlc').map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'WLC appliance present.' } : { status: 'missing', ids: [], notes: 'No wireless LAN controller appliance.' };
    },
  },
  {
    item: 'AAA / RADIUS / TACACS+ server',
    category: 'Service',
    schemaCategory: 'server-appliance',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'server-appliance' && /radius|tacacs|\baaa\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'AAA server appliance present.' } : { status: 'missing', ids: [], notes: 'No RADIUS/TACACS+ server appliance record.' };
    },
  },
  {
    item: 'CDN / MEC server',
    category: 'Service',
    schemaCategory: 'server-appliance',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'server-appliance' && /\b(cdn|mec|cache|edge compute)\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'CDN/MEC appliance present.' } : { status: 'missing', ids: [], notes: 'No CDN / Multi-access Edge Computing server record.' };
    },
  },
  {
    item: 'IDS / IPS',
    category: 'Service',
    schemaCategory: 'server-appliance',
    match: ({ devices }) => {
      const ids = devices.filter((d) => (d.category === 'server-appliance' || d.category === 'firewall') && /\b(ids|ips)\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'IDS/IPS appliance present.' } : { status: 'missing', ids: [], notes: 'No IDS/IPS security appliance record.' };
    },
  },
  {
    item: 'VPN Gateway',
    category: 'Service',
    schemaCategory: 'firewall',
    match: ({ devices }) => {
      const ids = devices.filter((d) => (d.category === 'firewall' || d.category === 'server-appliance') && /\bvpn\b/i.test(`${d.name} ${d.typicalIspRole}`)).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: 'VPN gateway appliance present.' } : { status: 'missing', ids: [], notes: 'No dedicated hardware VPN gateway record (routers mention WireGuard/IPsec).' };
    },
  },
  {
    item: '5G core elements (AMF, SMF, UPF appliances)',
    category: 'Service',
    schemaCategory: 'server-appliance',
    match: ({ devices }) => {
      const ids = devices.filter((d) => d.category === 'server-appliance' && /\b(5g|amf|smf|upf)\b/i.test(textOf(d))).map((d) => d.id);
      return ids.length ? { status: 'present', ids, notes: '5G core server appliance present.' } : { status: 'missing', ids: [], notes: 'No 5G core AMF/SMF/UPF server appliance record.' };
    },
  },
];

function loadBanglaRoleMapKeys(): Set<string> {
  const indexSrc = fs.readFileSync(path.join(DATA_ROOT, 'i18n/index.ts'), 'utf-8');
  const keys = new Set<string>();
  const re = /^\s*'([^']+)'\s*:\s*'[^']*'/gm;
  let m: RegExpExecArray | null;
  while ((m = re.exec(indexSrc)) !== null) {
    keys.add(m[1]);
  }
  return keys;
}

function main() {
  const ctx = loadContext();
  const bnRoleKeys = loadBanglaRoleMapKeys();

  const rows = TARGET_LIST.map((target) => {
    const result = target.match(ctx);
    return {
      item: target.item,
      category: target.category,
      schemaCategory: target.schemaCategory,
      status: result.status,
      ids: result.ids.length ? result.ids.map((id) => `\`${id}\``).join(', ') : '—',
      notes: result.notes,
    };
  });

  const presentCount = rows.filter((r) => r.status === 'present').length;
  const partialCount = rows.filter((r) => r.status === 'partial').length;
  const missingCount = rows.filter((r) => r.status === 'missing').length;

  const deviceGaps = ctx.devices.map((dev) => {
    const ref = ctx.references.get(dev.id);
    const missingFaces = ref
      ? FACE_NAMES.filter((face) => ref.faces[face]?.coverageStatus === 'missing')
      : [...FACE_NAMES];
    const partialFaces = ref
      ? FACE_NAMES.filter((face) => ref.faces[face]?.coverageStatus === 'partial')
      : [];
    const hasAll6Ref = Boolean(ref && missingFaces.length === 0);
    const hasPartsTree = ctx.partTrees.has(dev.id);
    const hasLedBehavior =
      dev.leds.length > 0 && LED_SUPPORTED_CATEGORIES.has(dev.category);
    const hasBanglaRole = bnRoleKeys.has(dev.typicalIspRole);

    const gaps: string[] = [];
    if (!ref) gaps.push('no reference JSON');
    else if (missingFaces.length > 0) gaps.push(`ref faces missing: ${missingFaces.join('/')}`);
    else if (partialFaces.length > 0) gaps.push(`ref faces partial: ${partialFaces.join('/')}`);
    if (!hasPartsTree) gaps.push('no `*.parts.json` (explode)');
    if (!hasLedBehavior) {
      gaps.push(dev.leds.length === 0 ? 'no LEDs defined' : `category \`${dev.category}\` not in LED scenario matrix`);
    }
    if (!hasBanglaRole) gaps.push('no exact Bangla role entry');

    return {
      id: dev.id,
      category: dev.category,
      hasAll6Ref,
      hasPartsTree,
      hasLedBehavior,
      hasBanglaRole,
      gaps,
    };
  });

  const fullRefCount = deviceGaps.filter((d) => d.hasAll6Ref).length;
  const partsTreeCount = deviceGaps.filter((d) => d.hasPartsTree).length;
  const ledCount = deviceGaps.filter((d) => d.hasLedBehavior).length;
  const bnRoleCount = deviceGaps.filter((d) => d.hasBanglaRole).length;

  const lines: string[] = [
    '# NetAnatomy 3D — Hardware Coverage Matrix (ADD-0)',
    '',
    `Generated automatically by \`npm run audit:coverage\` on ${new Date().toISOString().slice(0, 10)}.`,
    '',
    '## Inventory Snapshot',
    `- **Devices:** ${ctx.devices.length}`,
    `- **Modules:** ${ctx.modules.length}`,
    `- **Cables:** ${ctx.cables.length}`,
    `- **Connectors:** ${ctx.connectors.length}`,
    `- **3D Lab Parts:** ${ctx.parts.length}`,
    `- **Target checklist:** ${rows.length} items — **${presentCount} present**, **${partialCount} partial**, **${missingCount} missing**`,
    '',
    '## Target Coverage Matrix',
    '',
    '| Item | Category | Status | Existing IDs | Notes |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map(
      (r) =>
        `| ${r.item} | ${r.category} | **${r.status}** | ${r.ids} | ${r.notes} |`,
    ),
    '',
    '## Existing Device Completeness Gaps',
    '',
    `- **All 6 reference faces present (no \`missing\` face):** ${fullRefCount}/${ctx.devices.length}`,
    `- **Explode tree (\`*.parts.json\`):** ${partsTreeCount}/${ctx.devices.length}`,
    `- **LED scenario behavior:** ${ledCount}/${ctx.devices.length}`,
    `- **Exact Bangla \`typicalIspRole\` overlay:** ${bnRoleCount}/${ctx.devices.length}`,
    '',
    '| Device ID | Category | 6-Face Ref | Parts JSON | LED Behavior | Bangla Role | Gaps |',
    '| --- | --- | :---: | :---: | :---: | :---: | --- |',
    ...deviceGaps.map(
      (d) =>
        `| \`${d.id}\` | \`${d.category}\` | ${d.hasAll6Ref ? '✓' : '✗'} | ${d.hasPartsTree ? '✓' : '✗'} | ${d.hasLedBehavior ? '✓' : '✗'} | ${d.hasBanglaRole ? '✓' : '✗'} | ${d.gaps.length ? d.gaps.join('; ') : '—'} |`,
    ),
    '',
  ];

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, lines.join('\n'), 'utf-8');

  console.log(
    `[audit:coverage] Wrote ${path.relative(process.cwd(), OUT_FILE)} — ${presentCount} present, ${partialCount} partial, ${missingCount} missing (across ${rows.length} targets; ${ctx.devices.length} existing devices audited).`,
  );
  console.log(
    `[audit:coverage] Device completeness — 6-face ref: ${fullRefCount}/${ctx.devices.length}, parts.json: ${partsTreeCount}/${ctx.devices.length}, LED behaviors: ${ledCount}/${ctx.devices.length}, exact BN role: ${bnRoleCount}/${ctx.devices.length}.`,
  );
}

main();

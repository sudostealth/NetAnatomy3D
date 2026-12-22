import {
  ReferenceDeviceSchema,
  type ReferenceDevice,
  type ReferenceElement,
  type ReferenceFace,
} from './referenceSchema';
import type { DeviceData, FaceName } from './schemas';

const rawModules = import.meta.glob('./reference/*.json', { eager: true }) as Record<
  string,
  { default: unknown } | unknown
>;

const referenceMap = new Map<string, ReferenceDevice>();

for (const [path, mod] of Object.entries(rawModules)) {
  if (path.endsWith('.parts.json')) continue;
  const payload =
    mod && typeof mod === 'object' && 'default' in mod ? (mod as { default: unknown }).default : mod;
  const parsed = ReferenceDeviceSchema.parse(payload);
  referenceMap.set(parsed.deviceId, parsed);
}

export function getReferenceDeviceById(deviceId: string): ReferenceDevice | undefined {
  return referenceMap.get(deviceId);
}

export function getAllReferenceDevices(): ReferenceDevice[] {
  return [...referenceMap.values()];
}

export function getEffectiveDimensionsMM(device: DeviceData): {
  width: number;
  height: number;
  depth: number;
  rackUnits?: number;
} {
  const ref = referenceMap.get(device.id);
  return ref ? ref.dimensionsMM : device.dimensionsMM;
}

export type ResolvedPortSubtype =
  | 'rj45'
  | 'console-rj45'
  | 'sfp'
  | 'sfpPlus'
  | 'sfp28'
  | 'qsfpPlus'
  | 'pon-sc'
  | 'scApc'
  | 'scUpc'
  | 'lc'
  | 'pots-rj11'
  | 'usbA'
  | 'usbC'
  | 'dc-barrel'
  | 'dc-terminal'
  | 'iec-c14'
  | 'coax'
  | 'sim-microsd'
  | 'kensington';

export interface ExpandedElementInstance {
  instanceIndex: number;
  /** Local offset in mm from the element's center along face X (right) and face Y (up) */
  dxMm: number;
  dyMm: number;
  cellWidthMM: number;
  cellHeightMM: number;
}

export interface ParsedReferenceElement {
  element: ReferenceElement;
  face: FaceName;
  isLineCardCarrier: boolean;
  subtype: ResolvedPortSubtype;
  count: number;
  rows: number;
  cols: number;
  instances: ExpandedElementInstance[];
  linkedId: string;
}

export function parseBankCountFromElement(el: ReferenceElement): number {
  if (el.kind === 'dc-jack' || el.kind === 'console' || el.kind === 'usb') {
    return 1;
  }
  if (el.notes.includes('Board/card code:')) {
    return 1;
  }
  const bankMatch = el.notes.match(/Bank of (\d+)\s+grouped interfaces/i);
  if (bankMatch) {
    const n = Number(bankMatch[1]);
    if (Number.isFinite(n) && n >= 1) return n;
  }
  return 1;
}

export function resolveElementSubtype(el: ReferenceElement): ResolvedPortSubtype {
  const subMatch = el.notes.match(/Interface subtype:\s*([a-zA-Z0-9-]+)/);
  if (subMatch) {
    const s = subMatch[1];
    if (
      s === 'rj45' ||
      s === 'console-rj45' ||
      s === 'sfp' ||
      s === 'sfpPlus' ||
      s === 'sfp28' ||
      s === 'qsfpPlus' ||
      s === 'pon-sc' ||
      s === 'scApc' ||
      s === 'scUpc' ||
      s === 'lc' ||
      s === 'pots-rj11' ||
      s === 'usbA' ||
      s === 'usbC' ||
      s === 'dc-barrel' ||
      s === 'dc-terminal' ||
      s === 'iec-c14' ||
      s === 'coax'
    ) {
      return s;
    }
  }

  const combined = `${el.id} ${el.label} ${el.material} ${el.color} ${el.notes}`.toLowerCase();

  if (el.kind === 'console') return 'console-rj45';
  if (el.kind === 'usb') return combined.includes('type-c') || combined.includes('usbc') ? 'usbC' : 'usbA';
  if (el.kind === 'dc-jack') {
    if (combined.includes('terminal') || combined.includes('pa66')) return 'dc-terminal';
    if (combined.includes('iec') || combined.includes('c14')) return 'iec-c14';
    return 'dc-barrel';
  }
  if (combined.includes('microsd') || combined.includes('sim')) return 'sim-microsd';
  if (combined.includes('kensington')) return 'kensington';
  if (el.kind === 'sfp-cage') {
    if (combined.includes('qsfp')) return 'qsfpPlus';
    if (combined.includes('sfp28') || combined.includes('25g')) return 'sfp28';
    if (combined.includes('pon') || combined.includes('gpon') || combined.includes('epon')) return 'pon-sc';
    if (combined.includes('sfp+') || combined.includes('sfpplus') || combined.includes('10g') || combined.includes('xge')) {
      return 'sfpPlus';
    }
    return 'sfp';
  }
  if (combined.includes('sc/apc') || combined.includes('scapc') || combined.includes('green')) return 'scApc';
  if (combined.includes('sc/upc') || combined.includes('scupc') || (combined.includes('ceramic sleeve') && combined.includes('blue'))) {
    return 'scUpc';
  }
  if (combined.includes('6p2c') || combined.includes('rj11') || combined.includes('pots') || combined.includes('dsl')) return 'pots-rj11';
  if (combined.includes('coax') || combined.includes('f-connector') || combined.includes('docsis')) return 'coax';
  return 'rj45';
}

export function resolveLinkedInterfaceId(el: ReferenceElement): string {
  const m = el.notes.match(/Linked device port\/LED ID:\s*"([^"]+)"/);
  return m ? m[1] : el.id;
}

export function expandReferenceElement(
  el: ReferenceElement,
  face: FaceName,
): ParsedReferenceElement {
  const isLineCardCarrier = el.notes.includes('Board/card code:');
  const subtype = resolveElementSubtype(el);
  const count = parseBankCountFromElement(el);
  const linkedId = resolveLinkedInterfaceId(el);

  const w = el.size.widthMM;
  const h = el.size.heightMM;

  let rows = 1;
  let cols = count;

  if (count > 1 && el.kind !== 'led') {
    if (h > w * 1.35) {
      // Vertically stacked single column (e.g., mikrotik-hap-ax2 ether2-5: 14x58 mm)
      rows = count;
      cols = 1;
    } else if (h >= 18 && count >= 8 && count % 2 === 0) {
      // Stacked 2-row switch/OLT/splitter bank (e.g., 24-port 2x12, 16-port 2x8, 32-port 2x16)
      rows = 2;
      cols = count / 2;
    }
  }

  const cellWidthMM =
    cols > 1 ? Math.max(2, (w - (cols - 1) * 0.8) / cols) : Math.min(w, el.kind === 'dc-jack' ? 11 : w);
  const cellHeightMM =
    rows > 1 ? Math.max(2, (h - (rows - 1) * 1.0) / rows) : Math.min(h, el.kind === 'dc-jack' ? 11 : h);

  const instances: ExpandedElementInstance[] = [];
  for (let i = 0; i < count; i++) {
    const col = cols > 1 ? (rows > 1 ? Math.floor(i / rows) : i % cols) : 0;
    const row = rows > 1 ? (cols > 1 ? i % rows : i) : 0;
    // Left-to-right for cols; top-to-bottom for stacked rows (+Y is up in bottom-left coords)
    const dxMm = cols > 1 ? ((col + 0.5) / cols - 0.5) * w : 0;
    const dyMm = rows > 1 ? (0.5 - (row + 0.5) / rows) * h : 0;
    instances.push({
      instanceIndex: i,
      dxMm,
      dyMm,
      cellWidthMM,
      cellHeightMM,
    });
  }

  return {
    element: el,
    face,
    isLineCardCarrier,
    subtype,
    count,
    rows,
    cols,
    instances,
    linkedId,
  };
}

export interface ReferencePortCounts {
  totalInterfaces: number;
  copperPorts: number;
  sfpCages: number;
  opticalPorts: number;
  consolePorts: number;
  usbPorts: number;
  dcPowerPorts: number;
  psuModules: number;
  fans: number;
}

export function countReferenceInterfaces(ref: ReferenceDevice): ReferencePortCounts {
  let copperPorts = 0;
  let sfpCages = 0;
  let opticalPorts = 0;
  let consolePorts = 0;
  let usbPorts = 0;
  let dcPowerPorts = 0;
  let psuModules = 0;
  let fans = 0;

  const faceEntries = Object.entries(ref.faces) as Array<[FaceName, ReferenceFace]>;
  for (const [face, faceData] of faceEntries) {
    for (const el of faceData.elements) {
      const parsed = expandReferenceElement(el, face);
      if (parsed.isLineCardCarrier) continue;

      switch (el.kind) {
        case 'sfp-cage':
          sfpCages += parsed.count;
          break;
        case 'port':
          if (
            parsed.subtype === 'scApc' ||
            parsed.subtype === 'scUpc' ||
            parsed.subtype === 'lc' ||
            parsed.subtype === 'pon-sc'
          ) {
            opticalPorts += parsed.count;
          } else {
            copperPorts += parsed.count;
          }
          break;
        case 'console':
          consolePorts += parsed.count;
          break;
        case 'usb':
          usbPorts += parsed.count;
          break;
        case 'dc-jack':
          dcPowerPorts += parsed.count;
          break;
        case 'psu':
          psuModules += 1;
          break;
        case 'fan':
          fans += 1;
          break;
      }
    }
  }

  const totalInterfaces =
    copperPorts + sfpCages + opticalPorts + consolePorts + usbPorts + dcPowerPorts;

  return {
    totalInterfaces,
    copperPorts,
    sfpCages,
    opticalPorts,
    consolePorts,
    usbPorts,
    dcPowerPorts,
    psuModules,
    fans,
  };
}

import fs from 'node:fs';
import path from 'node:path';
import type {
  DeviceData,
  DeviceFaceData,
  DeviceFacesData,
  DeviceShapeData,
  FaceElementData,
  FaceMaterialData,
  FaceName,
  FacePortSubtype,
} from '../src/data/schemas';
import { faceToCenterMm } from '../src/three/builders/chassis/faceCoordinates';

const DEVICES_DIR = path.resolve(process.cwd(), 'src/data/devices');

function emptyFace(
  widthMM: number,
  heightMM: number,
  material: FaceMaterialData,
  elements: FaceElementData[],
  intentionallyEmpty?: boolean,
): DeviceFaceData {
  return {
    widthMM: Number(widthMM.toFixed(2)),
    heightMM: Number(heightMM.toFixed(2)),
    ...(intentionallyEmpty ? { intentionallyEmpty: true } : {}),
    material,
    elements,
  };
}

function cornerScrews(w: number, h: number, insetX = 8, insetY = 8, prefix = 'scr'): FaceElementData[] {
  const x1 = Math.min(w * 0.25, insetX);
  const x2 = Math.max(w * 0.75, w - insetX);
  const y1 = Math.min(h * 0.25, insetY);
  const y2 = Math.max(h * 0.75, h - insetY);
  return [
    { id: `${prefix}-tl`, kind: 'screw', x: Number(x1.toFixed(1)), y: Number(y1.toFixed(1)) },
    { id: `${prefix}-tr`, kind: 'screw', x: Number(x2.toFixed(1)), y: Number(y1.toFixed(1)) },
    { id: `${prefix}-bl`, kind: 'screw', x: Number(x1.toFixed(1)), y: Number(y2.toFixed(1)) },
    { id: `${prefix}-br`, kind: 'screw', x: Number(x2.toFixed(1)), y: Number(y2.toFixed(1)) },
  ];
}

function cornerFeet(w: number, d: number, footW = 10, prefix = 'foot'): FaceElementData[] {
  const ix = Math.min(26, w * 0.16);
  const iy = Math.min(24, d * 0.16);
  return [
    { id: `${prefix}-1`, kind: 'foot', x: Number(ix.toFixed(1)), y: Number(iy.toFixed(1)), w: footW, h: footW },
    { id: `${prefix}-2`, kind: 'foot', x: Number((w - ix).toFixed(1)), y: Number(iy.toFixed(1)), w: footW, h: footW },
    { id: `${prefix}-3`, kind: 'foot', x: Number(ix.toFixed(1)), y: Number((d - iy).toFixed(1)), w: footW, h: footW },
    { id: `${prefix}-4`, kind: 'foot', x: Number((w - ix).toFixed(1)), y: Number((d - iy).toFixed(1)), w: footW, h: footW },
  ];
}

function rackEars(w: number, h: number): FaceElementData[] {
  return [
    {
      id: 'ear-left',
      kind: 'rackEar',
      x: -10,
      y: Number((h / 2).toFixed(2)),
      w: 20,
      h: Number((h - 2).toFixed(2)),
    },
    {
      id: 'ear-right',
      kind: 'rackEar',
      x: Number((w + 10).toFixed(2)),
      y: Number((h / 2).toFixed(2)),
      w: 20,
      h: Number((h - 2).toFixed(2)),
    },
  ];
}

function portSubtypeFromPort(port: DeviceData['ports'][number]): FacePortSubtype {
  switch (port.type) {
    case 'RJ45':
    case 'mgmt':
      return 'rj45';
    case 'console':
      return 'console-rj45';
    case 'SC/APC':
      return 'scApc';
    case 'SC/UPC':
      return 'scUpc';
    case 'LC/APC':
    case 'LC/UPC':
      return 'lc';
    case 'USB':
      return 'usbA';
    case 'DC':
      return 'dc-barrel';
    case 'PON':
      return 'pon-sc';
    case 'SFP':
      return 'sfp';
    case 'SFP+':
      return 'sfpPlus';
    case 'SFP28':
      return 'sfp28';
    case 'QSFP+':
      return 'qsfpPlus';
    default:
      return 'rj45';
  }
}

function slotSubtypeFromSlot(slot: DeviceData['slots'][number]): FacePortSubtype {
  if (slot.acceptedModuleTypes.includes('QSFP+')) return 'qsfpPlus';
  if (slot.acceptedModuleTypes.includes('SFP28')) return 'sfp28';
  if (slot.acceptedModuleTypes.includes('GPON-OLT-SFP') || slot.acceptedModuleTypes.includes('EPON-OLT-SFP')) {
    return 'pon-sc';
  }
  if (slot.acceptedModuleTypes.includes('SFP+') || slot.acceptedModuleTypes.includes('XGS-PON-SFP+')) {
    return 'sfpPlus';
  }
  return 'sfp';
}

function inferMultiPortCount(label: string, id: string): { count: number; rows: number; cols: number } {
  const explicitTimes = label.match(/(\d+)\s*[×x]/i);
  if (explicitTimes) {
    const n = Number(explicitTimes[1]);
    if (n >= 2 && n <= 64) {
      if (n === 24) return { count: 24, rows: 2, cols: 12 };
      if (n === 32) return { count: 32, rows: 2, cols: 16 };
      if (n === 64) return { count: 64, rows: 4, cols: 16 };
      if (n === 16) return { count: 16, rows: 2, cols: 8 };
      return { count: n, rows: 1, cols: n };
    }
  }

  const rangeMatch = `${label} ${id}`.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    if (b > a && b - a < 64) {
      const n = b - a + 1;
      if (n === 24) return { count: 24, rows: 2, cols: 12 };
      if (n === 32) return { count: 32, rows: 2, cols: 16 };
      if (n === 64) return { count: 64, rows: 4, cols: 16 };
      if (n === 16) return { count: 16, rows: 2, cols: 8 };
      return { count: n, rows: 1, cols: n };
    }
  }
  return { count: 1, rows: 1, cols: 1 };
}

function syncHotspotsFromFaces(dev: DeviceData): void {
  if (!dev.faces) return;
  const dims = dev.dimensionsMM;
  const lookup = new Map<string, { face: FaceName; el: FaceElementData }>();

  (['front', 'rear', 'top', 'bottom', 'left', 'right'] as FaceName[]).forEach((face) => {
    for (const el of dev.faces![face].elements) {
      const key = el.portId ?? el.id;
      if (!lookup.has(key)) {
        lookup.set(key, { face, el });
      }
    }
  });

  const normalMap: Record<FaceName, [number, number, number]> = {
    front: [0, 0, 1],
    rear: [0, 0, -1],
    top: [0, 1, 0],
    bottom: [0, -1, 0],
    left: [-1, 0, 0],
    right: [1, 0, 0],
  };

  for (const p of dev.ports) {
    const match = lookup.get(p.id);
    if (match) {
      const [x, y, z] = faceToCenterMm(match.face, match.el.x, match.el.y, 0, dims);
      p.position = [Number(x.toFixed(1)), Number(y.toFixed(1)), Number(z.toFixed(1))];
      p.normal = normalMap[match.face];
    }
  }
  for (const s of dev.slots) {
    const match = lookup.get(s.id);
    if (match) {
      const [x, y, z] = faceToCenterMm(match.face, match.el.x, match.el.y, 0, dims);
      s.position = [Number(x.toFixed(1)), Number(y.toFixed(1)), Number(z.toFixed(1))];
      s.normal = normalMap[match.face];
    }
  }
  for (const l of dev.leds) {
    const match = lookup.get(l.id);
    if (match) {
      const [x, y, z] = faceToCenterMm(match.face, match.el.x, match.el.y, 0, dims);
      l.position = [Number(x.toFixed(1)), Number(y.toFixed(1)), Number(z.toFixed(1))];
      l.normal = normalMap[match.face];
    }
  }
}

function buildHeroDevice(dev: DeviceData): { shape: DeviceShapeData; faces: DeviceFacesData } | null {
  const { width: W, height: H, depth: D } = dev.dimensionsMM;

  if (dev.id === 'mikrotik-ccr2004-1g-12s-2xs') {
    const frontMat: FaceMaterialData = { finish: 'blackAnodized' };
    const bodyMat: FaceMaterialData = { finish: 'slatePowderCoat' };
    return {
      shape: { type: 'box', cornerRadiusMM: 1.5 },
      faces: {
        front: emptyFace(W, H, frontMat, [
          ...rackEars(W, H),
          { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 18, y: 15, w: 12, h: 4, props: { portCount: 3, pitchMM: 5.5, ledColor: 'blue', ledRole: 'pwr', labelText: 'PWR1/2 USR' } },
          { id: 'btn-reset', kind: 'button', x: 18, y: 31, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RES' } },
          { id: 'console', kind: 'port', portId: 'console', x: 44, y: 23, w: 13, h: 13, props: { subtype: 'console-rj45', labelText: 'CONSOLE' } },
          { id: 'ether1', kind: 'port', portId: 'ether1', x: 64, y: 23, w: 13, h: 13, props: { subtype: 'rj45', labelText: 'ether1' } },
          { id: 'sfp-plus-1', kind: 'port', portId: 'sfp-plus-1', x: 134, y: 23, w: 88, h: 11, props: { subtype: 'sfpPlus', portCount: 6, cols: 6, rows: 1, pitchMM: 14.8, withOptic: true, labelText: 'SFP+ 1–6' } },
          { id: 'sfp-plus-2', kind: 'port', portId: 'sfp-plus-2', x: 234, y: 23, w: 88, h: 11, props: { subtype: 'sfpPlus', portCount: 6, cols: 6, rows: 1, pitchMM: 14.8, labelText: 'SFP+ 7–12' } },
          { id: 'sfp28-1', kind: 'port', portId: 'sfp28-1', x: 308, y: 23, w: 15, h: 11, props: { subtype: 'sfp28', withOptic: true, labelText: '25G-1' } },
          { id: 'sfp28-2', kind: 'port', portId: 'sfp28-2', x: 326, y: 23, w: 15, h: 11, props: { subtype: 'sfp28', withOptic: true, labelText: '25G-2' } },
          { id: 'front-vent', kind: 'vent', x: 368, y: 23, w: 34, h: 24, props: { ventPattern: 'honeycomb', cols: 5, rows: 3 } },
          { id: 'front-sn-tab', kind: 'stickerArea', x: 412, y: 23, w: 32, h: 16, props: { labelText: 'CCR2004' } },
        ]),
        rear: emptyFace(W, H, bodyMat, [
          { id: 'psu-1', kind: 'psu-bay', x: 64, y: 22.2, w: 74, h: 32, props: { psuType: 'ac-iec', labelText: 'PSU 1 · AC' } },
          { id: 'fan-1', kind: 'fan', x: 165, y: 22.2, w: 36, h: 36, props: { diameterMM: 34, bladeCount: 7 } },
          { id: 'fan-2', kind: 'fan', x: 215, y: 22.2, w: 36, h: 36, props: { diameterMM: 34, bladeCount: 7 } },
          { id: 'gnd-rear', kind: 'groundStud', x: 274, y: 22.2, w: 8, h: 8, props: { labelText: 'GND' } },
          { id: 'psu-2', kind: 'psu-bay', x: 374, y: 22.2, w: 74, h: 32, props: { psuType: 'ac-iec', labelText: 'PSU 2 · AC' } },
        ]),
        top: emptyFace(W, D, bodyMat, [
          ...cornerScrews(W, D, 14, 14, 'top'),
          { id: 'top-scr-mc', kind: 'screw', x: W / 2, y: 12 },
          { id: 'top-scr-bc', kind: 'screw', x: W / 2, y: D - 12 },
          { id: 'top-model', kind: 'label', x: W / 2, y: D / 2, props: { labelText: 'CCR2004-1G-12S+2XS', subLabel: '1U CLOUD CORE ROUTER · DUAL PSU', fontSizeMM: 5 } },
        ]),
        bottom: emptyFace(W, D, bodyMat, [
          ...cornerFeet(W, D, 12, 'bot'),
          { id: 'bot-sticker', kind: 'stickerArea', x: W / 2, y: D / 2, w: 72, h: 34, props: { labelText: 'CCR2004-1G-12S+2XS' } },
        ]),
        left: emptyFace(D, H, bodyMat, [
          { id: 'vent-l', kind: 'vent', x: D / 2, y: H / 2, w: 138, h: 24, props: { ventPattern: 'honeycomb', cols: 14, rows: 3 } },
          ...cornerScrews(D, H, 14, 8, 'l'),
        ]),
        right: emptyFace(D, H, bodyMat, [
          { id: 'vent-r', kind: 'vent', x: D / 2, y: H / 2, w: 138, h: 24, props: { ventPattern: 'honeycomb', cols: 14, rows: 3 } },
          ...cornerScrews(D, H, 14, 8, 'r'),
        ]),
      },
    };
  }

  if (dev.id === 'huawei-ma5608t') {
    // Update verified 2U chassis dimensions and adjust internal parts/tourStops cleanly
    dev.formFactor = '2U';
    dev.dimensionsMM = { width: 442, height: 88.9, depth: 244.5, rackUnits: 2 };
    const { width: MW, height: MH, depth: MD } = dev.dimensionsMM;
    if (dev.parts) {
      dev.parts = [
        { id: 'part-cover', label: '2U Subrack Top Shield', kind: 'cover', role: 'Carrier subrack top enclosure', position: [0, 42, 0], size: [440, 2.5, 240], explodeOffset: [0, 95, 0] },
        { id: 'part-mcud', label: 'MCUD1 Control & 10G Uplink Card', kind: 'linecard', role: 'Control plane + 4×10G SFP+ NNI uplinks', position: [14, 19, 15], size: [345, 28, 195], explodeOffset: [0, 30, 95], notes: 'Hot-swappable control & switching board running Huawei SmartAX software.' },
        { id: 'part-gpfd', label: 'GPFD 16-Port GPON Service Board', kind: 'linecard', role: '16× GPON MAC & B+/C+ optical cages', position: [-32, -19, 15], size: [262, 28, 195], explodeOffset: [0, -25, 110], notes: 'Serves up to 2,048 subscribers per board at 1:128 split.' },
        { id: 'part-mpwc', label: 'MPWC Dual -48V DC Power Module', kind: 'psu', role: 'Redundant telecom -48V DC rectifier input', position: [152, -19, 10], size: [88, 30, 175], explodeOffset: [95, 0, 75] },
        { id: 'part-fan-tray', label: 'Hot-Swap Fan Tray Assembly', kind: 'fan', role: 'Left side-intake high-CFM cooling tray', position: [-194, 0, 0], size: [36, 76, 200], explodeOffset: [-105, 0, 0] },
      ];
    }
    if (dev.tourStops) {
      dev.tourStops = [
        { id: 'ma5608t-uplink', title: '01. MCUD1 10G SFP+ Uplinks', description: '4× 10G SFP+ NNI ports aggregate subscriber traffic upstream to core BGP/BNG routers.', cameraOffsetMm: [185, 70, 295], targetOffsetMm: [110, 19, 122], hotspotId: 'uplink-0' },
        { id: 'ma5608t-pon', title: '02. GPFD GPON Service Slots', description: 'Carrier GPON Class B+/C+ SFP cages deliver 2.488G DS / 1.244G US over SC/UPC or SC/APC ODN.', cameraOffsetMm: [-55, 45, 290], targetOffsetMm: [-32, -19, 122], hotspotId: 'pon-0-0' },
        { id: 'ma5608t-control', title: '03. Control Plane & OOB Management', description: 'Dedicated ETH management & RS-232 serial console interfaces on the MCUD1 board.', cameraOffsetMm: [-185, 65, 275], targetOffsetMm: [-115, 19, 122], hotspotId: 'eth-mgmt' },
        { id: 'ma5608t-power', title: '04. MPWC Power & Hot-Swap Fan Tray', description: 'Dual -48V DC power modules and left-side hot-swap fan tray for 24/7 telco availability.', cameraOffsetMm: [-280, 145, 210], targetOffsetMm: [0, 0, 0] },
      ];
    }

    const metal: FaceMaterialData = { finish: 'galvanizedSteel' };
    const cardFace: FaceMaterialData = { finish: 'brushedAluminium' };
    return {
      shape: { type: 'box', cornerRadiusMM: 1.5 },
      faces: {
        front: emptyFace(MW, MH, cardFace, [
          ...rackEars(MW, MH),
          { id: 'fan-tray-front', kind: 'vent', x: 28, y: 44.45, w: 32, h: 68, props: { ventPattern: 'honeycomb', cols: 4, rows: 8 } },
          { id: 'led-fan', kind: 'led', x: 28, y: 12, w: 10, h: 4, props: { portCount: 2, pitchMM: 5, ledColor: 'green', ledRole: 'sys', labelText: 'FAN' } },
          { id: 'slot-mcud1', kind: 'line-card-slot', x: 236, y: 24, w: 356, h: 32, props: { cardCode: 'MCUD1', labelText: 'MCUD1 · CTRL / 10G' } },
          { id: 'led-run', kind: 'led', portId: 'led-run', x: 78, y: 20, w: 10, h: 4, props: { portCount: 2, pitchMM: 5, ledColor: 'green', ledRole: 'sys', labelText: 'RUN/ALM' } },
          { id: 'con', kind: 'port', portId: 'con', x: 108, y: 25, w: 13, h: 13, props: { subtype: 'console-rj45', labelText: 'CON' } },
          { id: 'eth-mgmt', kind: 'port', portId: 'eth-mgmt', x: 126, y: 25, w: 13, h: 13, props: { subtype: 'rj45', labelText: 'ETH' } },
          { id: 'uplink-0', kind: 'port', portId: 'uplink-0', x: 332, y: 25, w: 60, h: 11, props: { subtype: 'sfpPlus', portCount: 4, cols: 4, rows: 1, pitchMM: 14.5, withOptic: true, labelText: '10GE UPLINK' } },
          { id: 'slot-gpfd', kind: 'line-card-slot', x: 192, y: 64, w: 266, h: 32, props: { cardCode: 'GPFD', labelText: 'GPFD · 16×GPON' } },
          { id: 'pon-0-0', kind: 'port', portId: 'pon-0-0', x: 196, y: 65, w: 218, h: 11, props: { subtype: 'pon-sc', portCount: 16, cols: 16, rows: 1, pitchMM: 13.5, withOptic: true, labelText: 'PON 0–15' } },
          { id: 'slot-mpwc', kind: 'psu-bay', x: 374, y: 64, w: 86, h: 32, props: { psuType: 'dc-48v', labelText: 'MPWC -48V' } },
        ]),
        rear: emptyFace(MW, MH, metal, [
          ...cornerScrews(MW, MH, 12, 10, 'ma-r'),
          { id: 'ma-r-gnd', kind: 'groundStud', x: 38, y: 44.45, w: 9, h: 9, props: { labelText: 'ESD GND' } },
          { id: 'ma-r-vent', kind: 'vent', x: 221, y: 44.45, w: 240, h: 52, props: { ventPattern: 'slots', cols: 16, rows: 3 } },
          { id: 'ma-r-lbl', kind: 'label', x: 385, y: 44.45, props: { labelText: 'MA5608T 2U', subLabel: 'BACKPLANE', fontSizeMM: 3.4 } },
        ]),
        top: emptyFace(MW, MD, metal, [
          ...cornerScrews(MW, MD, 14, 14, 'ma-t'),
          { id: 'ma-t-lbl', kind: 'label', x: MW / 2, y: MD / 2, props: { labelText: 'SMARTAX MA5608T', subLabel: '2U GPON/XG-PON SUBRACK', fontSizeMM: 5 } },
        ]),
        bottom: emptyFace(MW, MD, metal, [
          ...cornerFeet(MW, MD, 12, 'ma-b'),
          { id: 'ma-b-stk', kind: 'stickerArea', x: MW / 2, y: MD / 2, w: 72, h: 36, props: { labelText: 'MA5608T' } },
        ]),
        left: emptyFace(MD, MH, metal, [
          { id: 'ma-l-vent', kind: 'vent', x: MD / 2, y: MH / 2, w: 170, h: 64, props: { ventPattern: 'honeycomb', cols: 14, rows: 5 } },
          ...cornerScrews(MD, MH, 12, 10, 'ma-l'),
        ]),
        right: emptyFace(MD, MH, metal, [
          { id: 'ma-rside-vent', kind: 'vent', x: MD / 2 - 14, y: MH / 2, w: 140, h: 64, props: { ventPattern: 'honeycomb', cols: 12, rows: 5 } },
          { id: 'ma-rside-gnd', kind: 'groundStud', x: MD - 26, y: MH / 2, w: 8, h: 8, props: { labelText: 'GND' } },
        ]),
      },
    };
  }

  if (dev.id === 'huawei-echolife-hg8145v5') {
    const absWhite: FaceMaterialData = { finish: 'whiteAbsMatte' };
    return {
      shape: { type: 'roundedBox', cornerRadiusMM: 8 },
      faces: {
        front: emptyFace(W, H, absWhite, [
          { id: 'hg-front-lbl', kind: 'label', x: W / 2, y: 12, props: { labelText: 'EchoLife HG8145V5', subLabel: 'AC1200 GPON ONT', fontSizeMM: 2.8 } },
          { id: 'hg-front-vent', kind: 'vent', x: W / 2, y: 24, w: 96, h: 5, props: { ventPattern: 'slots', cols: 12, rows: 1 } },
        ]),
        rear: emptyFace(W, H, absWhite, [
          { id: 'ant-l', kind: 'antenna', x: 12, y: 15, w: 10, h: 10, props: { lengthMM: 132, angleDeg: 20, labelText: 'WLAN ANT 1' } },
          { id: 'btn-pwr', kind: 'button', x: 29, y: 16, w: 7, h: 7, props: { buttonStyle: 'push', labelText: 'ON/OFF' } },
          { id: 'dc', kind: 'port', portId: 'dc', x: 44, y: 16, w: 9, h: 9, props: { subtype: 'dc-barrel', labelText: '12V' } },
          { id: 'usb', kind: 'port', x: 60, y: 16, w: 13, h: 7, props: { subtype: 'usbA', labelText: 'USB' } },
          { id: 'tel', kind: 'port', x: 78, y: 16, w: 10, h: 11, props: { subtype: 'pots-rj11', labelText: 'TEL' } },
          { id: 'lan1-4', kind: 'port', portId: 'lan1-4', x: 120, y: 16, w: 56, h: 13, props: { subtype: 'rj45', portCount: 4, cols: 4, rows: 1, pitchMM: 13.8, labelText: 'LAN 1–4' } },
          { id: 'ant-r', kind: 'antenna', x: 161, y: 15, w: 10, h: 10, props: { lengthMM: 132, angleDeg: 20, labelText: 'WLAN ANT 2' } },
        ]),
        top: emptyFace(W, D, absWhite, [
          { id: 'led-pon', kind: 'led', portId: 'led-pon', x: W / 2, y: 16, w: 128, h: 5, props: { portCount: 10, pitchMM: 12.2, ledColor: 'green', ledRole: 'pon', labelText: 'PWR · PON · LOS · NET · LAN1-4 · WLAN · WPS' } },
          { id: 'hg-top-lbl', kind: 'label', x: W / 2, y: 46, props: { labelText: 'GPON HOME GATEWAY', fontSizeMM: 3.2 } },
          { id: 'hg-top-vent', kind: 'vent', x: W / 2, y: 84, w: 120, h: 36, props: { ventPattern: 'slots', cols: 14, rows: 2 } },
        ]),
        bottom: emptyFace(W, D, absWhite, [
          ...cornerFeet(W, D, 8, 'hg-ft'),
          { id: 'kh-1', kind: 'wallBracket', x: 42, y: 24, w: 10, h: 14, props: { isKeyhole: true } },
          { id: 'kh-2', kind: 'wallBracket', x: 131, y: 24, w: 10, h: 14, props: { isKeyhole: true } },
          { id: 'hg-bot-stk', kind: 'stickerArea', x: 106, y: 58, w: 56, h: 28, props: { labelText: 'HG8145V5' } },
          { id: 'pon', kind: 'port', portId: 'pon', x: 44, y: 82, w: 12, h: 10, props: { subtype: 'scApc', labelText: 'PON SC/APC' } },
          { id: 'hg-bot-vent', kind: 'vent', x: 108, y: 94, w: 68, h: 20, props: { ventPattern: 'slots', cols: 8, rows: 2 } },
        ]),
        left: emptyFace(D, H, absWhite, [
          { id: 'hg-l-vent', kind: 'vent', x: D / 2, y: 15, w: 72, h: 12, props: { ventPattern: 'slots', cols: 9, rows: 1 } },
        ]),
        right: emptyFace(D, H, absWhite, [
          { id: 'btn-wps', kind: 'button', x: 30, y: 15, w: 7, h: 6, props: { buttonStyle: 'push', labelText: 'WPS' } },
          { id: 'btn-wlan', kind: 'button', x: 52, y: 15, w: 7, h: 6, props: { buttonStyle: 'push', labelText: 'WLAN' } },
          { id: 'btn-rst', kind: 'button', x: 74, y: 15, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RESET' } },
          { id: 'hg-r-vent', kind: 'vent', x: 98, y: 15, w: 28, h: 12, props: { ventPattern: 'slots', cols: 4, rows: 1 } },
        ]),
      },
    };
  }

  if (dev.id === 'vsol-v1600d4') {
    const frontMat: FaceMaterialData = { finish: 'blackAnodized' };
    const bodyMat: FaceMaterialData = { finish: 'slatePowderCoat' };
    return {
      shape: { type: 'box', cornerRadiusMM: 1.5 },
      faces: {
        front: emptyFace(W, H, frontMat, [
          ...rackEars(W, H),
          { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 20, y: 14, w: 14, h: 4, props: { portCount: 3, pitchMM: 5, ledColor: 'green', ledRole: 'pwr', labelText: 'PWR SYS ALM' } },
          { id: 'btn-rst', kind: 'button', x: 20, y: 31, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RST' } },
          { id: 'console', kind: 'port', portId: 'console', x: 48, y: 23, w: 13, h: 13, props: { subtype: 'console-rj45', labelText: 'CONSOLE' } },
          { id: 'mgmt', kind: 'port', portId: 'mgmt', x: 66, y: 23, w: 13, h: 13, props: { subtype: 'rj45', labelText: 'AUX' } },
          { id: 'pon1-4', kind: 'port', portId: 'pon1-4', x: 148, y: 23, w: 60, h: 11, props: { subtype: 'pon-sc', portCount: 4, cols: 4, rows: 1, pitchMM: 15.2, withOptic: true, labelText: 'EPON PON1–4' } },
          { id: 'ge-uplink', kind: 'port', portId: 'ge-uplink', x: 254, y: 23, w: 58, h: 13, props: { subtype: 'rj45', portCount: 4, cols: 4, rows: 1, pitchMM: 14.2, labelText: 'GE 1–4' } },
          { id: 'uplink-sfp', kind: 'port', portId: 'uplink-sfp', x: 356, y: 23, w: 60, h: 11, props: { subtype: 'sfp', portCount: 4, cols: 4, rows: 1, pitchMM: 15.2, withOptic: true, labelText: 'UPLINK SFP1–4' } },
        ]),
        rear: emptyFace(W, H, bodyMat, [
          { id: 'vsol-gnd', kind: 'groundStud', x: 36, y: 22.2, w: 8, h: 8, props: { labelText: 'GND' } },
          { id: 'vsol-ac', kind: 'psu-bay', x: 98, y: 22.2, w: 72, h: 32, props: { psuType: 'ac-iec', labelText: 'AC 100–240V' } },
          { id: 'vsol-sw', kind: 'button', x: 148, y: 22.2, w: 12, h: 16, props: { buttonStyle: 'rocker', labelText: 'PWR' } },
          { id: 'vsol-fan1', kind: 'fan', x: 312, y: 22.2, w: 36, h: 36, props: { diameterMM: 34, bladeCount: 7 } },
          { id: 'vsol-fan2', kind: 'fan', x: 366, y: 22.2, w: 36, h: 36, props: { diameterMM: 34, bladeCount: 7 } },
        ]),
        top: emptyFace(W, D, bodyMat, [
          ...cornerScrews(W, D, 14, 14, 'vs-t'),
          { id: 'vs-t-lbl', kind: 'label', x: W / 2, y: D / 2, props: { labelText: 'V1600D4 · 4-PORT EPON OLT', subLabel: 'IEEE 802.3ah · UP TO 256 ONUs', fontSizeMM: 5 } },
        ]),
        bottom: emptyFace(W, D, bodyMat, [
          ...cornerFeet(W, D, 12, 'vs-b'),
          { id: 'vs-b-stk', kind: 'stickerArea', x: W / 2, y: D / 2, w: 70, h: 34, props: { labelText: 'V1600D4' } },
        ]),
        left: emptyFace(D, H, bodyMat, [
          { id: 'vs-l-vent', kind: 'vent', x: D / 2, y: H / 2, w: 120, h: 24, props: { ventPattern: 'slots', cols: 12, rows: 3 } },
          ...cornerScrews(D, H, 12, 8, 'vs-l'),
        ]),
        right: emptyFace(D, H, bodyMat, [
          { id: 'vs-r-vent', kind: 'vent', x: D / 2, y: H / 2, w: 120, h: 24, props: { ventPattern: 'slots', cols: 12, rows: 3 } },
          ...cornerScrews(D, H, 12, 8, 'vs-r'),
        ]),
      },
    };
  }

  if (dev.id === 'ubiquiti-unifi-u6-pro') {
    const polyWhite: FaceMaterialData = { finish: 'whitePolycarbonate' };
    return {
      shape: { type: 'disc', domeHeightMM: 12 },
      faces: {
        front: emptyFace(W, H, polyWhite, [], true),
        rear: emptyFace(W, H, polyWhite, [], true),
        left: emptyFace(D, H, polyWhite, [], true),
        right: emptyFace(D, H, polyWhite, [], true),
        top: emptyFace(W, D, polyWhite, [
          { id: 'led-ring', kind: 'led', portId: 'led-ring', x: W / 2, y: D / 2, w: 40, h: 40, props: { isRing: true, diameterMM: 40, ledColor: 'cyan', ledRole: 'sys', labelText: 'STATUS RING' } },
          { id: 'u6-top-lbl', kind: 'label', x: W / 2, y: D * 0.68, props: { labelText: 'U6-PRO', fontSizeMM: 2.6 } },
        ]),
        bottom: emptyFace(W, D, polyWhite, [
          { id: 'u6-mount', kind: 'wallBracket', x: W / 2, y: D / 2, w: 112, h: 112, props: { isCeilingRing: true, diameterMM: 112 } },
          { id: 'u6-vent', kind: 'vent', x: W / 2, y: 66, w: 68, h: 14, props: { ventPattern: 'circles', cols: 8, rows: 2 } },
          { id: 'u6-stk', kind: 'stickerArea', x: W / 2, y: 92, w: 46, h: 20, props: { labelText: 'U6-PRO' } },
          { id: 'eth0', kind: 'port', portId: 'eth0', x: W / 2, y: 122, w: 14, h: 14, props: { subtype: 'rj45', labelText: 'MAIN PoE+' } },
          { id: 'u6-rst', kind: 'button', x: 74, y: 122, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RST' } },
        ]),
      },
    };
  }

  return null;
}

function buildGenericDeviceFaces(dev: DeviceData): { shape: DeviceShapeData; faces: DeviceFacesData } {
  const { width: W, height: H, depth: D } = dev.dimensionsMM;
  const isRack = dev.formFactor === '1U' || dev.formFactor === '2U' || dev.formFactor === '3U';
  const isTower = dev.id === 'mikrotik-hap-ax2';
  const isCeilDisc = dev.id === 'tp-link-omada-eap610';
  const isPlastic = dev.category === 'onu' || dev.category === 'access-point' || dev.category === 'splitter';
  const isMediaConv = dev.category === 'media-converter';
  const isSplitter = dev.category === 'splitter';

  const shape: DeviceShapeData = isCeilDisc
    ? { type: 'roundedBox', cornerRadiusMM: 22 }
    : isPlastic
      ? { type: 'roundedBox', cornerRadiusMM: isSplitter ? 3 : 6 }
      : { type: 'box', cornerRadiusMM: 1.5 };

  const frontFinish: FaceMaterialData = isPlastic
    ? { finish: dev.brand === 'mikrotik' && isTower ? 'darkAbsMatte' : 'whiteAbsMatte' }
    : isMediaConv
      ? { finish: 'slatePowderCoat' }
      : { finish: 'blackAnodized' };

  const bodyFinish: FaceMaterialData = isCeilDisc
    ? { finish: 'whitePolycarbonate' }
    : isPlastic
      ? { finish: isTower ? 'darkAbsMatte' : 'whiteAbsMatte' }
      : dev.id === 'mikrotik-crs326-24g-2s+'
        ? { finish: 'whiteAbsMatte' }
        : { finish: 'slatePowderCoat' };

  // Special layouts for compact ceiling AP (EAP610), tower AP (hAP ax2), and passive splitters
  if (isCeilDisc) {
    return {
      shape,
      faces: {
        front: emptyFace(W, H, bodyFinish, [], true),
        rear: emptyFace(W, H, bodyFinish, [], true),
        left: emptyFace(D, H, bodyFinish, [], true),
        right: emptyFace(D, H, bodyFinish, [], true),
        top: emptyFace(W, D, bodyFinish, [
          { id: 'led-sys', kind: 'led', portId: 'led-sys', x: W / 2, y: D / 2, w: 6, h: 6, props: { ledColor: 'blue', ledRole: 'sys', labelText: 'SYS' } },
          { id: 'eap-lbl', kind: 'label', x: W / 2, y: D * 0.68, props: { labelText: 'EAP610 · Wi-Fi 6', fontSizeMM: 3.0 } },
        ]),
        bottom: emptyFace(W, D, bodyFinish, [
          { id: 'eap-ring', kind: 'wallBracket', x: W / 2, y: D / 2, w: 96, h: 96, props: { isCeilingRing: true, diameterMM: 96 } },
          { id: 'eap-vent', kind: 'vent', x: W / 2, y: 42, w: 58, h: 14, props: { ventPattern: 'slots', cols: 8, rows: 2 } },
          { id: 'eth-poe', kind: 'port', portId: 'eth-poe', x: W / 2 - 14, y: 112, w: 14, h: 14, props: { subtype: 'rj45', labelText: 'ETH PoE+' } },
          { id: 'eap-dc', kind: 'port', x: W / 2 + 12, y: 112, w: 9, h: 9, props: { subtype: 'dc-barrel', labelText: '12V' } },
          { id: 'eap-rst', kind: 'button', x: W / 2 + 30, y: 112, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RST' } },
          { id: 'eap-stk', kind: 'stickerArea', x: W / 2, y: 74, w: 44, h: 20, props: { labelText: 'EAP610' } },
        ]),
      },
    };
  }

  if (isTower) {
    return {
      shape,
      faces: {
        front: emptyFace(W, H, frontFinish, [
          { id: 'led-usr', kind: 'led', portId: 'led-usr', x: W / 2, y: 36, w: 8, h: 4, props: { ledColor: 'blue', ledRole: 'wlan', labelText: 'PWR / Wi-Fi' } },
          { id: 'hap-lbl', kind: 'label', x: W / 2, y: 60, props: { labelText: 'hAP ax2', subLabel: 'AX1800 Wi-Fi 6', fontSizeMM: 3.4 } },
          { id: 'hap-vent-f', kind: 'vent', x: W / 2, y: 112, w: 72, h: 32, props: { ventPattern: 'slots', cols: 10, rows: 2 } },
        ]),
        rear: emptyFace(W, H, frontFinish, [
          { id: 'ether1', kind: 'port', portId: 'ether1', x: W / 2, y: 36, w: 13, h: 13, props: { subtype: 'rj45', labelText: 'ether1 PoE' } },
          { id: 'ether2-5', kind: 'port', portId: 'ether2-5', x: W / 2, y: 80, w: 14, h: 58, props: { subtype: 'rj45', portCount: 4, cols: 1, rows: 4, pitchMM: 14.2, labelText: 'ether2–5' } },
          { id: 'hap-dc', kind: 'port', x: 34, y: 126, w: 9, h: 9, props: { subtype: 'dc-barrel', labelText: 'DC' } },
          { id: 'hap-rst', kind: 'button', x: 84, y: 126, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RES' } },
        ]),
        top: emptyFace(W, D, frontFinish, [
          { id: 'hap-vent-t', kind: 'vent', x: W / 2, y: D / 2, w: 78, h: 18, props: { ventPattern: 'slots', cols: 12, rows: 2 } },
        ]),
        bottom: emptyFace(W, D, frontFinish, [
          { id: 'hap-f1', kind: 'foot', x: 20, y: 10, w: 8, h: 8 },
          { id: 'hap-f2', kind: 'foot', x: W - 20, y: 10, w: 8, h: 8 },
          { id: 'hap-f3', kind: 'foot', x: 20, y: D - 10, w: 8, h: 8 },
          { id: 'hap-f4', kind: 'foot', x: W - 20, y: D - 10, w: 8, h: 8 },
          { id: 'hap-stk', kind: 'stickerArea', x: W / 2, y: D / 2, w: 44, h: 20, props: { labelText: 'hAP ax2' } },
        ]),
        left: emptyFace(D, H, frontFinish, [
          { id: 'hap-vent-l', kind: 'vent', x: D / 2, y: H / 2, w: 16, h: 90, props: { ventPattern: 'slots', cols: 2, rows: 8 } },
        ]),
        right: emptyFace(D, H, frontFinish, [
          { id: 'hap-vent-r', kind: 'vent', x: D / 2, y: H / 2, w: 16, h: 90, props: { ventPattern: 'slots', cols: 2, rows: 8 } },
        ]),
      },
    };
  }

  if (isSplitter) {
    const frontEls: FaceElementData[] = [];
    if (isRack) frontEls.push(...rackEars(W, H));

    const padX = isRack ? 24 : 12;
    const usableW = Math.max(20, W - padX * 2);
    const items = dev.ports;
    const isDenseRackSplitter = dev.id === 'splitter-plc-1x32' || dev.id === 'splitter-plc-1x64';
    const spacing = usableW / Math.max(1, items.length);

    items.forEach((p, idx) => {
      const inferred = inferMultiPortCount(p.label, p.id);
      const count = isDenseRackSplitter && p.id.startsWith('out') ? (dev.id === 'splitter-plc-1x64' ? 32 : 16) : Math.min(inferred.count, isRack ? 16 : 8);
      const rows = count >= 16 ? 2 : 1;
      const cols = Math.ceil(count / rows);
      const xPos = items.length === 1
        ? W / 2
        : padX + spacing * (idx + 0.5) + (idx === 0 && items.length === 2 ? -usableW * 0.14 : idx === 1 && items.length === 2 ? usableW * 0.04 : 0);
      const safeX = Math.max(12, Math.min(W - 12, xPos));
      frontEls.push({
        id: p.id,
        kind: 'port',
        portId: p.id,
        x: Number(safeX.toFixed(1)),
        y: Number((H / 2).toFixed(1)),
        w: Number(Math.max(11, cols * 11).toFixed(1)),
        h: Number((rows * 9.5).toFixed(1)),
        props: {
          subtype: 'scApc',
          portCount: count,
          cols,
          rows,
          pitchMM: 10.6,
          dustCap: idx > 0 && count > 2,
          labelText: p.id.toUpperCase(),
        },
      });
    });

    return {
      shape,
      faces: {
        front: emptyFace(W, H, frontFinish, frontEls),
        rear: emptyFace(W, H, bodyFinish, [
          ...cornerScrews(W, H, 8, Math.min(6, H * 0.25), 'sp-r'),
          { id: 'sp-r-lbl', kind: 'label', x: W / 2, y: H / 2, props: { labelText: dev.model, fontSizeMM: Math.min(3.4, H * 0.24) } },
        ]),
        top: emptyFace(W, D, bodyFinish, [
          { id: 'sp-t-lbl', kind: 'label', x: W / 2, y: D / 2, props: { labelText: dev.name.slice(0, 26), subLabel: '1260–1650 nm PLC PASSIVE', fontSizeMM: Math.min(4.2, D * 0.08) } },
        ]),
        bottom: emptyFace(W, D, bodyFinish, [
          { id: 'sp-b-stk', kind: 'stickerArea', x: W / 2, y: D / 2, w: Math.min(54, W * 0.65), h: Math.min(26, D * 0.45), props: { labelText: dev.model } },
        ]),
        left: emptyFace(D, H, bodyFinish, [
          { id: 'sp-l-lbl', kind: 'label', x: D / 2, y: H / 2, props: { labelText: 'SMF G.657A', fontSizeMM: Math.min(2.6, H * 0.2) } },
        ]),
        right: emptyFace(D, H, bodyFinish, [
          { id: 'sp-r2-lbl', kind: 'label', x: D / 2, y: H / 2, props: { labelText: 'SC/APC', fontSizeMM: Math.min(2.6, H * 0.2) } },
        ]),
      },
    };
  }

  // Standard 1U / 2U Rack, Compact ONU, Desktop Switch, Media Converter
  const frontElements: FaceElementData[] = [];
  const rearElements: FaceElementData[] = [];
  const topElements: FaceElementData[] = [];
  const bottomElements: FaceElementData[] = [];

  if (isRack) {
    frontElements.push(...rackEars(W, H));
  }

  const isDesktopOnuWithRearPorts =
    dev.category === 'onu' && dev.ports.some((p) => p.normal[2] < -0.5);

  const frontInterfaceItems: Array<{
    kind: 'port' | 'slot';
    id: string;
    label: string;
    subtype: FacePortSubtype;
    count: number;
    rows: number;
    cols: number;
  }> = [];

  const rearInterfaceItems: Array<{
    kind: 'port' | 'slot';
    id: string;
    label: string;
    subtype: FacePortSubtype;
    count: number;
    rows: number;
    cols: number;
  }> = [];

  for (const p of dev.ports) {
    const inferred = inferMultiPortCount(p.label, p.id);
    const entry = {
      kind: 'port' as const,
      id: p.id,
      label: p.id.toUpperCase(),
      subtype: portSubtypeFromPort(p),
      count: inferred.count,
      rows: inferred.rows,
      cols: inferred.cols,
    };
    if (p.normal[2] < -0.5) {
      rearInterfaceItems.push(entry);
    } else {
      frontInterfaceItems.push(entry);
    }
  }

  for (const s of dev.slots) {
    const inferred = inferMultiPortCount(s.label, s.id);
    frontInterfaceItems.push({
      kind: 'slot',
      id: s.id,
      label: s.id.toUpperCase(),
      subtype: slotSubtypeFromSlot(s),
      count: inferred.count,
      rows: inferred.rows,
      cols: inferred.cols,
    });
  }

  // Place LEDs
  for (const l of dev.leds) {
    const ledColor = l.color;
    const isTopLed = l.normal[1] > 0.5;
    if (isTopLed) {
      topElements.push({
        id: l.id,
        kind: 'led',
        portId: l.id,
        x: Number((W / 2).toFixed(1)),
        y: Number(Math.min(20, D * 0.18).toFixed(1)),
        w: Number(Math.min(W * 0.65, 56).toFixed(1)),
        h: 4,
        props: {
          portCount: 4,
          pitchMM: Math.min(12, W * 0.12),
          ledColor,
          ledRole: 'pon',
          labelText: l.label.slice(0, 22),
        },
      });
    } else {
      frontElements.push({
        id: l.id,
        kind: 'led',
        portId: l.id,
        x: Number(Math.min(24, W * 0.12).toFixed(1)),
        y: Number(Math.min(14, H * 0.34).toFixed(1)),
        w: 12,
        h: 4,
        props: {
          portCount: isRack ? 3 : 2,
          pitchMM: 4.5,
          ledColor,
          ledRole: 'pwr',
          labelText: isRack ? 'PWR SYS' : 'PWR',
        },
      });
    }
  }

  // Reset pinhole on front or rear
  if (!isDesktopOnuWithRearPorts && dev.id !== 'test-calibration-cube') {
    frontElements.push({
      id: `${dev.id}-rst`,
      kind: 'button',
      x: Number(Math.min(24, W * 0.12).toFixed(1)),
      y: Number((H * 0.72).toFixed(1)),
      w: 4,
      h: 4,
      props: { buttonStyle: 'recessed-pinhole', labelText: 'RST' },
    });
  }

  // Layout front ports/slots cleanly inside [leftMargin .. W - rightMargin]
  if (frontInterfaceItems.length > 0) {
    const leftReserve = frontElements.some((e) => e.kind === 'led') ? Math.min(42, W * 0.22) : 14;
    const rightReserve = 14;
    const availW = Math.max(24, W - leftReserve - rightReserve);

    const weights = frontInterfaceItems.map((item) => {
      const pitch = item.subtype === 'qsfpPlus' ? 20.5 : item.subtype === 'rj45' || item.subtype === 'console-rj45' ? 14.0 : 14.8;
      return Math.max(14, item.cols * pitch);
    });
    const totalNeeded = weights.reduce((a, b) => a + b, 0);
    const scale = totalNeeded > availW ? availW / totalNeeded : 1;

    let cursorX = leftReserve + (totalNeeded < availW ? (availW - totalNeeded) / 2 : 0);
    frontInterfaceItems.forEach((item, idx) => {
      const blockW = weights[idx] * scale;
      const cx = cursorX + blockW / 2;
      cursorX += blockW;

      const isDualRow = H >= 70 && frontInterfaceItems.length >= 2 && item.kind === 'slot';
      const cy = isDualRow ? (idx % 2 === 0 ? H * 0.32 : H * 0.72) : H / 2;
      const pitchMM = Math.max(10.5, (blockW / Math.max(1, item.cols)) * 0.96);

      frontElements.push({
        id: item.id,
        kind: item.kind === 'slot' ? 'port' : 'port',
        portId: item.id,
        x: Number(cx.toFixed(1)),
        y: Number(cy.toFixed(1)),
        w: Number(Math.max(10, blockW * 0.92).toFixed(1)),
        h: Number((item.rows > 1 ? Math.min(H * 0.72, item.rows * 13.5) : Math.min(13, H * 0.45)).toFixed(1)),
        props: {
          subtype: item.subtype,
          portCount: item.count,
          cols: item.cols,
          rows: item.rows,
          pitchMM: Number(pitchMM.toFixed(2)),
          withOptic: item.kind === 'slot' && idx === 0,
          labelText: item.label.slice(0, 14),
        },
      });
    });
  } else {
    // Desktop ONU clean front bezel with model text + optical groove
    frontElements.push(
      {
        id: `${dev.id}-front-lbl`,
        kind: 'label',
        x: Number((W / 2).toFixed(1)),
        y: Number((H * 0.42).toFixed(1)),
        props: { labelText: dev.model, subLabel: dev.category.toUpperCase(), fontSizeMM: 2.8 },
      },
      {
        id: `${dev.id}-front-vent`,
        kind: 'vent',
        x: Number((W / 2).toFixed(1)),
        y: Number((H * 0.78).toFixed(1)),
        w: Number((W * 0.55).toFixed(1)),
        h: 5,
        props: { ventPattern: 'slots', cols: 10, rows: 1 },
      },
    );
  }

  // Rear interface placement
  if (rearInterfaceItems.length > 0) {
    const padX = isDesktopOnuWithRearPorts ? 18 : 28;
    const availW = Math.max(20, W - padX * 2);
    const weights = rearInterfaceItems.map((it) => Math.max(14, it.cols * 14.0));
    const total = weights.reduce((a, b) => a + b, 0);
    const scale = total > availW ? availW / total : 1;
    let cx = padX + (total < availW ? (availW - total) / 2 : 0);

    rearInterfaceItems.forEach((item, idx) => {
      const bw = weights[idx] * scale;
      const centerX = cx + bw / 2;
      cx += bw;
      rearElements.push({
        id: item.id,
        kind: 'port',
        portId: item.id,
        x: Number(centerX.toFixed(1)),
        y: Number((H * 0.52).toFixed(1)),
        w: Number(Math.max(10, bw * 0.92).toFixed(1)),
        h: Number(Math.min(13, H * 0.5).toFixed(1)),
        props: {
          subtype: item.subtype,
          portCount: item.count,
          cols: item.cols,
          rows: item.rows,
          pitchMM: Number(Math.max(11.5, bw / Math.max(1, item.cols)).toFixed(2)),
          labelText: item.label.slice(0, 12),
        },
      });
    });

    if (isDesktopOnuWithRearPorts) {
      if (!rearInterfaceItems.some((x) => x.subtype === 'dc-barrel')) {
        rearElements.push({
          id: `${dev.id}-dc-rear`,
          kind: 'port',
          x: Number(Math.min(W - 10, W * 0.88).toFixed(1)),
          y: Number((H * 0.52).toFixed(1)),
          w: 9,
          h: 9,
          props: { subtype: 'dc-barrel', labelText: '12V' },
        });
      }
      rearElements.push({
        id: `${dev.id}-rst-rear`,
        kind: 'button',
        x: 10,
        y: Number((H * 0.52).toFixed(1)),
        w: 4,
        h: 4,
        props: { buttonStyle: 'recessed-pinhole', labelText: 'RST' },
      });
      if (W > 140) {
        rearElements.push(
          { id: `${dev.id}-ant-l`, kind: 'antenna', x: 10, y: Number((H * 0.5).toFixed(1)), w: 10, h: 10, props: { lengthMM: 128, angleDeg: 20 } },
          { id: `${dev.id}-ant-r`, kind: 'antenna', x: Number((W - 10).toFixed(1)), y: Number((H * 0.5).toFixed(1)), w: 10, h: 10, props: { lengthMM: 128, angleDeg: 20 } },
        );
      }
    }
  } else if (isRack) {
    // 1U/2U Rackmount rear: PSU bay(s), fans, GND stud
    const isDualPsu = dev.powerInput.toLowerCase().includes('dual') || dev.powerW >= 60;
    const isDc48 = dev.powerInput.toLowerCase().includes('-48v') && !dev.powerInput.toLowerCase().includes('ac');
    const psuType = isDc48 ? 'dc-48v' : 'ac-iec';
    const fanDiam = Math.min(36, Math.max(26, H * 0.78));

    rearElements.push(
      {
        id: `${dev.id}-psu-1`,
        kind: 'psu-bay',
        x: 62,
        y: Number((H / 2).toFixed(1)),
        w: 72,
        h: Number(Math.min(34, H * 0.72).toFixed(1)),
        props: { psuType, labelText: isDc48 ? 'PSU 1 -48V' : 'PSU 1 AC' },
      },
      {
        id: `${dev.id}-fan-1`,
        kind: 'fan',
        x: Number((W * 0.42).toFixed(1)),
        y: Number((H / 2).toFixed(1)),
        w: fanDiam,
        h: fanDiam,
        props: { diameterMM: fanDiam, bladeCount: 7 },
      },
      {
        id: `${dev.id}-fan-2`,
        kind: 'fan',
        x: Number((W * 0.54).toFixed(1)),
        y: Number((H / 2).toFixed(1)),
        w: fanDiam,
        h: fanDiam,
        props: { diameterMM: fanDiam, bladeCount: 7 },
      },
      {
        id: `${dev.id}-gnd`,
        kind: 'groundStud',
        x: Number((W * 0.68).toFixed(1)),
        y: Number((H / 2).toFixed(1)),
        w: 8,
        h: 8,
        props: { labelText: 'GND' },
      },
    );

    if (isDualPsu) {
      rearElements.push({
        id: `${dev.id}-psu-2`,
        kind: 'psu-bay',
        x: Number((W - 62).toFixed(1)),
        y: Number((H / 2).toFixed(1)),
        w: 72,
        h: Number(Math.min(34, H * 0.72).toFixed(1)),
        props: { psuType, labelText: isDc48 ? 'PSU 2 -48V' : 'PSU 2 AC' },
      });
    } else {
      rearElements.push({
        id: `${dev.id}-rear-vent`,
        kind: 'vent',
        x: Number((W - 64).toFixed(1)),
        y: Number((H / 2).toFixed(1)),
        w: 76,
        h: Number(Math.min(28, H * 0.62).toFixed(1)),
        props: { ventPattern: 'honeycomb', cols: 8, rows: 3 },
      });
    }
  } else {
    // Compact switch / router / media converter rear: DC jack + label / ground screw
    rearElements.push(
      {
        id: `${dev.id}-rear-dc`,
        kind: 'port',
        x: Number((W * 0.25).toFixed(1)),
        y: Number((H * 0.52).toFixed(1)),
        w: 9,
        h: 9,
        props: { subtype: 'dc-barrel', labelText: 'DC IN' },
      },
      {
        id: `${dev.id}-rear-lbl`,
        kind: 'label',
        x: Number((W * 0.64).toFixed(1)),
        y: Number((H * 0.52).toFixed(1)),
        props: { labelText: dev.model.slice(0, 16), fontSizeMM: 2.4 },
      },
    );
    if (dev.id === 'mikrotik-rb5009') {
      rearElements.push({
        id: `${dev.id}-rear-term`,
        kind: 'port',
        x: Number((W * 0.45).toFixed(1)),
        y: Number((H * 0.52).toFixed(1)),
        w: 16,
        h: 9,
        props: { subtype: 'dc-terminal', labelText: '24-57V' },
      });
    }
  }

  // Top face
  if (!isPlastic) {
    topElements.push(...cornerScrews(W, D, 12, 12, 't'));
  } else {
    topElements.push({
      id: `${dev.id}-top-vent`,
      kind: 'vent',
      x: Number((W / 2).toFixed(1)),
      y: Number((D * 0.68).toFixed(1)),
      w: Number(Math.min(110, W * 0.68).toFixed(1)),
      h: Number(Math.min(34, D * 0.3).toFixed(1)),
      props: { ventPattern: 'slots', cols: 10, rows: 2 },
    });
  }
  topElements.push({
    id: `${dev.id}-top-model`,
    kind: 'label',
    x: Number((W / 2).toFixed(1)),
    y: Number((D * (topElements.some((e) => e.kind === 'led') ? 0.45 : 0.5)).toFixed(1)),
    props: {
      labelText: dev.model,
      subLabel: dev.category.toUpperCase(),
      fontSizeMM: Math.min(5, Math.max(2.6, W * 0.018)),
    },
  });

  // Bottom face
  bottomElements.push(...cornerFeet(W, D, Math.min(11, W * 0.08), 'b'));
  bottomElements.push({
    id: `${dev.id}-bot-stk`,
    kind: 'stickerArea',
    x: Number((W / 2).toFixed(1)),
    y: Number((D / 2).toFixed(1)),
    w: Number(Math.min(68, W * 0.54).toFixed(1)),
    h: Number(Math.min(32, D * 0.42).toFixed(1)),
    props: { labelText: dev.model },
  });
  if (dev.category === 'onu' || dev.id === 'mikrotik-hex-rb750gr3' || dev.id === 'tp-link-tl-sg108') {
    bottomElements.push(
      { id: `${dev.id}-kh1`, kind: 'wallBracket', x: Number((W * 0.25).toFixed(1)), y: Number((D * 0.22).toFixed(1)), w: 10, h: 14, props: { isKeyhole: true } },
      { id: `${dev.id}-kh2`, kind: 'wallBracket', x: Number((W * 0.75).toFixed(1)), y: Number((D * 0.22).toFixed(1)), w: 10, h: 14, props: { isKeyhole: true } },
    );
  }

  // Left & Right side faces
  const sideVentW = Number(Math.min(160, D * 0.62).toFixed(1));
  const sideVentH = Number(Math.min(48, Math.max(8, H * 0.56)).toFixed(1));
  const leftFace = emptyFace(D, H, bodyFinish, [
    {
      id: `${dev.id}-l-vent`,
      kind: 'vent',
      x: Number((D / 2).toFixed(1)),
      y: Number((H / 2).toFixed(1)),
      w: sideVentW,
      h: sideVentH,
      props: {
        ventPattern: isRack ? 'honeycomb' : 'slots',
        cols: Math.max(4, Math.round(sideVentW / 10)),
        rows: H > 60 ? 4 : H > 34 ? 2 : 1,
      },
    },
    ...(isRack ? cornerScrews(D, H, 12, 8, 'l') : []),
  ]);
  const rightFace = emptyFace(D, H, bodyFinish, [
    {
      id: `${dev.id}-r-vent`,
      kind: 'vent',
      x: Number((D / 2).toFixed(1)),
      y: Number((H / 2).toFixed(1)),
      w: sideVentW,
      h: sideVentH,
      props: {
        ventPattern: isRack ? 'honeycomb' : 'slots',
        cols: Math.max(4, Math.round(sideVentW / 10)),
        rows: H > 60 ? 4 : H > 34 ? 2 : 1,
      },
    },
    ...(isRack ? cornerScrews(D, H, 12, 8, 'r') : []),
  ]);

  return {
    shape,
    faces: {
      front: emptyFace(W, H, frontFinish, frontElements),
      rear: emptyFace(W, H, bodyFinish, rearElements),
      top: emptyFace(W, D, bodyFinish, topElements),
      bottom: emptyFace(W, D, bodyFinish, bottomElements),
      left: leftFace,
      right: rightFace,
    },
  };
}

function main() {
  const files = fs.readdirSync(DEVICES_DIR).filter((f) => f.endsWith('.json'));
  let updatedCount = 0;

  for (const file of files) {
    const fullPath = path.join(DEVICES_DIR, file);
    const raw = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    const isArray = Array.isArray(raw);
    const list: DeviceData[] = isArray ? raw : [raw];

    for (const dev of list) {
      const hero = buildHeroDevice(dev);
      const built = hero ?? buildGenericDeviceFaces(dev);
      dev.shape = built.shape;
      dev.faces = built.faces;
      syncHotspotsFromFaces(dev);
      updatedCount += 1;
    }

    fs.writeFileSync(
      fullPath,
      JSON.stringify(isArray ? list : list[0], null, 2) + '\n',
      'utf-8',
    );
  }

  console.log(`[populate-device-faces] Populated shape + 6 faces for ${updatedCount} devices.`);
}

main();

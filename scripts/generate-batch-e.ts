import fs from 'node:fs';
import path from 'node:path';
import type {
  DeviceData,
  DeviceFacesData,
  FaceElementData,
  FaceName,
  LogicalInterfaceData,
  QuizQuestionData,
  VirtualFunctionData,
} from '../src/data/schemas';
import type { ReferenceDevice, ReferenceElement, ReferenceSource } from '../src/data/referenceSchema';
import type { DevicePartsTree, PartNode } from '../src/data/partsTreeSchema';
import { faceToCenterMm, FACE_NORMAL, getFaceDimensionsMm } from '../src/three/builders/chassis/faceCoordinates';

const OUT_DEVICES_FILE = path.resolve(process.cwd(), 'src/data/devices/batch-e-service.json');
const OUT_REF_DIR = path.resolve(process.cwd(), 'src/data/reference');
const TODAY = '2026-12-22';

function pos3(face: FaceName, x: number, y: number, dims: { width: number; height: number; depth: number }): [number, number, number] {
  const [px, py, pz] = faceToCenterMm(face, x, y, 0.5, dims);
  return [Number(px.toFixed(2)), Number(py.toFixed(2)), Number(pz.toFixed(2))];
}

function emptyFaces(dims: { width: number; height: number; depth: number }, finish: 'blackAnodized' | 'slatePowderCoat', color: string): DeviceFacesData {
  const mk = (face: FaceName) => {
    const fd = getFaceDimensionsMm(face, dims);
    return { widthMM: fd.widthMM, heightMM: fd.heightMM, material: { finish, color }, elements: [] as FaceElementData[] };
  };
  return { front: mk('front'), rear: mk('rear'), left: mk('left'), right: mk('right'), top: mk('top'), bottom: mk('bottom') };
}

function addRackEars(faces: DeviceFacesData, dims: { width: number; height: number; depth: number }) {
  faces.front.elements.push(
    { id: 'rack-ear-l', kind: 'rackEar', x: -9, y: dims.height / 2, w: 20, h: dims.height - 2 },
    { id: 'rack-ear-r', kind: 'rackEar', x: dims.width + 9, y: dims.height / 2, w: 20, h: dims.height - 2 },
  );
}

function toRefEl(face: FaceName, faceH: number, el: FaceElementData, verified: boolean): ReferenceElement {
  const refY = Number((faceH - el.y).toFixed(2));
  const w = el.w ?? 10;
  const h = el.h ?? 10;
  const sub = el.props?.subtype;

  let kind: ReferenceElement['kind'] = 'label';
  let shape: ReferenceElement['shape'] = 'rect';
  let color = 'Slate powder-coated steel';
  let material = 'Steel / anodized aluminum';

  if (el.kind === 'port') {
    if (sub === 'sfpPlus' || sub === 'sfp28' || sub === 'sfp') {
      kind = 'sfp-cage';
      color = 'Brushed nickel SFP+/SFP28 EMI cage';
      material = 'Stainless steel EMI shield';
    } else {
      kind = 'port';
      color = 'Black RJ45 jack + gold pins';
      material = '8P8C polycarbonate + gold-plated bronze pins';
    }
  } else if (el.kind === 'lcd') {
    kind = 'lcd';
    color = 'Backlit status LCD';
    material = 'Glass LCD + dark ABS bezel';
  } else if (el.kind === 'led') {
    kind = 'led';
    shape = 'round';
    color = `${String(el.props?.ledColor ?? 'green')} status LED`;
    material = 'Translucent epoxy dome';
  } else if (el.kind === 'button') {
    kind = 'button';
    color = 'Server appliance sub-assembly';
    material = 'Steel / anodized aluminum / ABS';
  } else if (el.kind === 'psu-bay') {
    kind = 'psu';
    color = 'Redundant hot-swap PSU with IEC C14 inlet';
    material = 'Stamped steel + flame-retardant nylon + brass prongs';
  } else if (el.kind === 'fan') {
    kind = 'fan';
    shape = 'round';
    color = 'Matte black axial cooling fan';
    material = 'PBT fan frame + steel wire guard';
  } else if (el.kind === 'rackEar') {
    kind = 'rack-ear';
    color = 'Slate powder-coated steel';
    material = 'EIA-310 steel bracket';
  } else if (el.kind === 'vent') {
    kind = 'vent';
    color = 'Dark chassis cooling louver';
    material = 'Stamped steel slot';
  }

  const notesParts: string[] = [];
  if (el.portId) notesParts.push(`Linked device port/LED ID: "${el.portId}"`);
  if (sub) notesParts.push(`Interface subtype: ${sub}`);
  if (typeof el.props?.ledColor === 'string') notesParts.push(`LED color: ${el.props.ledColor}`);
  if (Array.isArray(el.props?.lcdLines)) notesParts.push(`LCD lines: ${el.props.lcdLines.join(' | ')}`);
  if (el.props?.buttonTag) notesParts.push(String(el.props.buttonTag));
  if (notesParts.length === 0) notesParts.push(`${el.kind} element on ${face} face.`);

  return {
    id: el.id,
    kind,
    label: typeof el.props?.labelText === 'string' ? el.props.labelText : el.id.toUpperCase(),
    position: { x: Number(el.x.toFixed(2)), y: refY, origin: 'face-bottom-left', anchor: 'element-center' },
    size: { widthMM: Number(Math.max(1, w).toFixed(2)), heightMM: Number(Math.max(1, h).toFixed(2)) },
    shape,
    color,
    material,
    verified,
    confidence: verified ? 'high' : 'medium',
    notes: notesParts.join('; '),
  };
}

function buildRef(device: DeviceData, sources: ReferenceSource[], refVerified: boolean, refNotes: string): ReferenceDevice {
  const dims = device.dimensionsMM;
  const faces = device.faces!;
  const mapFace = (f: FaceName) => {
    const fd = faces[f];
    const elements = fd.elements.map((e) => toRefEl(f, fd.heightMM, e, refVerified));
    return {
      widthMM: fd.widthMM,
      heightMM: fd.heightMM,
      coverageStatus: (refVerified ? 'verified' : 'partial') as 'verified' | 'partial',
      verified: refVerified,
      confidence: (refVerified ? 'high' : 'medium') as 'high' | 'medium',
      ...(elements.length === 0 ? { intentionallyEmpty: true } : {}),
      notes: elements.length > 0 ? `${elements.length} physical element(s) placed from reference spec.` : 'Clean steel/enclosure panel.',
      elements,
    };
  };
  return {
    deviceId: device.id,
    brand: device.brand,
    model: device.model,
    name: device.name,
    priorityGroup: 'standard',
    units: 'mm',
    coordinateSystem: 'mm-bottom-left-front-y-up',
    mediaUsagePolicy: 'diagrams-data-only-no-photo-textures',
    dimensionsMM: { width: dims.width, height: dims.height, depth: dims.depth },
    verified: refVerified,
    confidence: refVerified ? 'high' : 'medium',
    sources,
    notes: refNotes,
    faces: { front: mapFace('front'), rear: mapFace('rear'), left: mapFace('left'), right: mapFace('right'), top: mapFace('top'), bottom: mapFace('bottom') },
  };
}

function makeQuiz(prefix: string, items: Array<[string, string[], number, string]>): QuizQuestionData[] {
  return items.map(([question, options, correctIndex, explanation], i) => ({
    id: `${prefix}-q${i + 1}`,
    question,
    options,
    correctIndex,
    explanation,
  }));
}

function makeServerPartsTree(
  deviceId: string,
  dims: { width: number; height: number; depth: number },
  opts: {
    summary: string;
    ru: '1U' | '2U';
    driveCount: number;
    hasGpu: boolean;
    nicLabel: string;
    coreEn: string;
    coreBn: string;
    coreSpec: string;
  },
): DevicePartsTree {
  const { width: W, height: H, depth: D } = dims;
  const parts: PartNode[] = [
    {
      id: `${deviceId}-chassis-base`,
      order: 1,
      assemblyOrder: 1,
      kind: 'chassis-frame',
      name: { en: `${opts.ru} Rackmount Steel Chassis Base`, bn: `${opts.ru} র‍্যাকমাউন্ট স্টিল চ্যাসিস বেস` },
      function: { en: 'Structural EIA-310 steel enclosure with rail studs and airflow baffles', bn: 'রেল স্টাড ও এয়ারফ্লো বাফলসহ স্টিল কাঠামো' },
      keySpec: `${W}×${H}×${D} mm`,
      material: 'SGCC galvanized steel',
      fasteners: 'Integrated rivets + rack ears',
      tool: 'Phillips #2',
      connections: [],
      sizeMm: [W, Math.max(4, H * 0.14), D],
      offsetMm: [0, -H * 0.42, 0],
      explodeVectorMm: [0, -Math.max(46, H * 0.8), 0],
      documented: false,
      qty: 1,
    },
    {
      id: `${deviceId}-mainboard`,
      order: 2,
      assemblyOrder: 2,
      kind: 'pcb',
      name: { en: opts.coreEn, bn: opts.coreBn },
      function: { en: 'Dual-channel compute board hosting CPUs, ECC DDR5 RAM, and BMC/IPMI chip', bn: 'CPU, ECC RAM এবং BMC/IPMI চিপসমৃদ্ধ মাদারবোর্ড' },
      keySpec: opts.coreSpec,
      material: 'Multi-layer FR-4 PCB + copper planes',
      fasteners: '9× M3 standoff screws',
      tool: 'Phillips #2 + ESD strap',
      connections: [`${deviceId}-chassis-base`],
      sizeMm: [W * 0.78, Math.max(4, H * 0.18), D * 0.62],
      offsetMm: [0, -H * 0.12, -D * 0.04],
      explodeVectorMm: [0, Math.max(8, H * 0.15), 0],
      documented: false,
      qty: 1,
    },
    {
      id: `${deviceId}-psu-redundant`,
      order: 3,
      assemblyOrder: 3,
      kind: 'psu',
      name: { en: 'Dual Redundant Hot-Swap PSU (IEC C14)', bn: 'ডুয়াল রিডান্ডেন্ট হট-সোয়াপ PSU (IEC C14)' },
      function: { en: '1+1 AC-DC power supply modules with pull-latch handles and C14 inlets', bn: 'হ্যান্ডেল ও C14 ইনলেটসহ ১+১ ব্যাকআপ পাওয়ার সাপ্লাই' },
      keySpec: opts.ru === '2U' ? '2× 800W 80+ Platinum' : '2× 450W 80+ Platinum',
      material: 'Stamped steel + nylon C14 shroud',
      fasteners: 'Tool-less snap latch',
      tool: 'None (hot-swap)',
      connections: [`${deviceId}-mainboard`],
      sizeMm: [W * 0.24, Math.max(24, H * 0.72), D * 0.3],
      offsetMm: [-W * 0.32, 0, -D * 0.3],
      explodeVectorMm: [-Math.max(48, W * 0.12), 0, -Math.max(60, D * 0.16)],
      documented: false,
      qty: 2,
    },
    {
      id: `${deviceId}-fan-wall`,
      order: 4,
      assemblyOrder: 4,
      kind: 'fan',
      name: { en: 'Hot-Swap Mid-Chassis Cooling Fan Bank', bn: 'হট-সোয়াপ মিড-চ্যাসিস কুলিং ফ্যান ব্যাংক' },
      function: { en: 'Counter-rotating PWM fans driving front-to-rear high-static-pressure airflow', bn: 'সামনে থেকে পেছনে উচ্চচাপের বাতাস প্রবাহকারী ফ্যান' },
      keySpec: opts.ru === '2U' ? '4× 80 mm PWM Fans' : '5× 40 mm Dual-Rotor Fans',
      material: 'PBT fiberglass frame',
      fasteners: 'Tool-less carrier latch',
      tool: 'None (hot-swap)',
      connections: [`${deviceId}-mainboard`],
      sizeMm: [W * 0.82, Math.max(24, H * 0.65), 34],
      offsetMm: [0, 0, D * 0.16],
      explodeVectorMm: [0, Math.max(38, H * 0.7), Math.max(12, D * 0.06)],
      documented: false,
      qty: opts.ru === '2U' ? 4 : 5,
    },
    {
      id: `${deviceId}-pcie-card`,
      order: 5,
      assemblyOrder: 5,
      kind: 'soc-heatsink',
      name: {
        en: opts.hasGpu ? 'PCIe Riser + GPU/DPU & 25G NIC Cards' : `PCIe Riser + ${opts.nicLabel}`,
        bn: opts.hasGpu ? 'PCIe রাইজার + GPU/DPU ও 25G NIC কার্ড' : `PCIe রাইজার + ${opts.nicLabel}`,
      },
      function: {
        en: opts.hasGpu
          ? 'Hardware packet/AI acceleration card plus dual-port SFP28 optical NIC'
          : 'Dedicated high-throughput fiber NIC with hardware offload',
        bn: opts.hasGpu ? 'হার্ডওয়্যার অ্যাক্সিলারেটর ও ডুয়াল SFP28 অপটিক্যাল NIC' : 'হার্ডওয়্যার অফলোডযুক্ত উচ্চগতির অপটিক্যাল NIC',
      },
      keySpec: opts.hasGpu ? 'PCIe Gen4 x16 GPU + 2× 25G SFP28' : opts.nicLabel,
      material: 'Anodized aluminum heatsink + stainless bracket',
      fasteners: 'Thumbscrew + riser clip',
      tool: 'Phillips #1',
      connections: [`${deviceId}-mainboard`],
      sizeMm: [W * 0.28, Math.max(18, H * 0.56), D * 0.3],
      offsetMm: [W * 0.22, 0, -D * 0.28],
      explodeVectorMm: [Math.max(40, W * 0.1), 0, -Math.max(66, D * 0.16)],
      documented: false,
      qty: opts.hasGpu ? 2 : 1,
    },
    {
      id: `${deviceId}-drive-caddies`,
      order: 6,
      assemblyOrder: 6,
      kind: 'sfp-cages',
      name: { en: `${opts.driveCount}× Hot-Swap NVMe/SSD Drive Caddies`, bn: `${opts.driveCount}× হট-সোয়াপ NVMe/SSD ড্রাইভ ক্যাডি` },
      function: { en: 'Front-accessible tool-less storage trays with activity/fault LEDs', bn: 'LED-সহ সামনে থেকে খোলা যায় এমন ড্রাইভ ট্রে' },
      keySpec: `${opts.driveCount}× 2.5" U.2/NVMe`,
      material: 'Aluminum rail + ABS latch',
      fasteners: 'Quick-release lever',
      tool: 'None (hot-swap)',
      connections: [`${deviceId}-mainboard`],
      sizeMm: [W * 0.5, Math.max(20, H * 0.62), 110],
      offsetMm: [W * 0.12, 0, D * 0.38],
      explodeVectorMm: [0, 0, Math.max(70, D * 0.18)],
      documented: false,
      qty: opts.driveCount,
    },
    {
      id: `${deviceId}-front-bezel`,
      order: 7,
      assemblyOrder: 7,
      kind: 'faceplate',
      name: { en: 'Locking Front Security Bezel + Status LCD', bn: 'লকসহ ফ্রন্ট সিকিউরিটি বেজেল ও স্ট্যাটাস LCD' },
      function: { en: 'Prevents unauthorized physical drive/power pulls; houses key cylinder & OLED', bn: 'অননুমোদিত ড্রাইভ খোলা রোধ করে; কী-লক ও LCD থাকে' },
      keySpec: 'Key-lock cylinder + dust filter',
      material: 'Perforated steel + ABS trim',
      fasteners: 'Tubular key lock + snap tab',
      tool: 'Bezel key',
      connections: [`${deviceId}-chassis-base`],
      sizeMm: [W, H, 14],
      offsetMm: [0, 0, D / 2],
      explodeVectorMm: [0, 0, Math.max(120, D * 0.25)],
      documented: false,
      qty: 1,
    },
    {
      id: `${deviceId}-top-lid`,
      order: 8,
      assemblyOrder: 8,
      kind: 'top-cover',
      name: { en: 'Tool-less Steel Service Lid', bn: 'টুল-লেস স্টিল সার্ভিস কভার' },
      function: { en: 'Pressurized cooling cover with service diagram sticker', bn: 'কুলিং এয়ারফ্লো ধরে রাখার উপরের ঢাকনা' },
      keySpec: 'Sliding latch top panel',
      material: 'Powder-coated steel',
      fasteners: '1× thumbscrew + release latch',
      tool: 'None / Phillips #2',
      connections: [`${deviceId}-chassis-base`],
      sizeMm: [W, 4, D],
      offsetMm: [0, H * 0.48, 0],
      explodeVectorMm: [0, Math.max(85, H * 1.45), 0],
      documented: false,
      qty: 1,
    },
  ];
  return {
    deviceId,
    documentedLayout: false,
    disclaimer: {
      en: 'Illustrative generic internal layout — exact vendor PCB/backplane CAD not published.',
      bn: 'ধারণামূলক অভ্যন্তরীণ লেআউট — ভেন্ডরের প্রকৃত PCB CAD প্রকাশিত নয়।',
    },
    sourceSummary: opts.summary,
    parts,
  };
}

interface Spec {
  device: DeviceData;
  refVerified: boolean;
  refNotes: string;
  sources: ReferenceSource[];
  partsTree: DevicePartsTree;
}

const specs: Spec[] = [];

function addBatchEServer(cfg: {
  id: string;
  model: string;
  name: string;
  role: string;
  ru: '1U' | '2U';
  height: number;
  depth: number;
  weightKg: number;
  powerW: number;
  lcdLines: [string, string];
  whatIsIt: string;
  useCases: string[];
  commonFaults: string[];
  driveBays: number;
  frontPortsMode: 'drives-only' | 'security-io';
  frontRj45Count: number;
  frontSfpCount: number;
  rearRj45Count: number;
  hasGpu: boolean;
  nicLabel: string;
  quiz: Array<[string, string[], number, string]>;
  coreSpec: string;
  coreEn: string;
  coreBn: string;
  sourceUrl: string;
  virtualFunctions?: VirtualFunctionData[];
  logicalInterfaces?: LogicalInterfaceData[];
}) {
  const dims = { width: 438, height: cfg.height, depth: cfg.depth };
  const faces = emptyFaces(dims, 'blackAnodized', '#0f172a');
  addRackEars(faces, dims);
  const midY = cfg.height / 2;

  // Front face: Key-lock bezel strip + LCD + PWR/SYS LEDs
  faces.front.elements.push(
    {
      id: 'front-lock',
      kind: 'button',
      x: 20,
      y: midY,
      w: 22,
      h: Math.min(34, cfg.height - 10),
      props: { buttonTag: 'front-bezel', labelText: 'LOCK' },
    },
    {
      id: 'lcd',
      kind: 'lcd',
      x: 84,
      y: midY,
      w: 88,
      h: Math.min(34, cfg.height - 14),
      props: { lcdLines: cfg.lcdLines, labelText: 'STATUS LCD' },
    },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 142, y: midY - 8, w: 5, h: 5, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'alm-led', kind: 'led', portId: 'led-alm', x: 142, y: midY + 8, w: 5, h: 5, props: { ledColor: 'amber', labelText: 'SYS' } },
  );

  const ports: DeviceData['ports'] = [];
  const slots: DeviceData['slots'] = [];

  if (cfg.frontPortsMode === 'drives-only') {
    if (cfg.height >= 80) {
      // 2U: two neat rows of hot-swap 2.5" NVMe drive caddies
      const perRow = Math.ceil(cfg.driveBays / 2);
      for (let i = 0; i < cfg.driveBays; i++) {
        const col = i % perRow;
        const row = Math.floor(i / perRow);
        faces.front.elements.push({
          id: `nvme-${i + 1}`,
          kind: 'button',
          x: 194 + col * 58,
          y: row === 0 ? 27 : 60,
          w: 50,
          h: 24,
          props: { buttonTag: 'drive-bay', labelText: `NVMe${i}` },
        });
      }
    } else {
      // 1U: single horizontal row of hot-swap drive caddies
      for (let i = 0; i < cfg.driveBays; i++) {
        faces.front.elements.push({
          id: `nvme-${i + 1}`,
          kind: 'button',
          x: 198 + i * 58,
          y: midY,
          w: 52,
          h: 28,
          props: { buttonTag: 'drive-bay', labelText: `SSD${i}` },
        });
      }
    }
  } else {
    // 1U Security appliances (IDS/IPS, VPN): front RJ45/SFP+ I/O + compact drive caddies
    let cursorX = 166;
    for (let i = 0; i < cfg.frontRj45Count; i++) {
      const id = i === 0 ? 'mgmt-1' : `eth-${i}`;
      faces.front.elements.push({ id, kind: 'port', portId: id, x: cursorX, y: midY, w: 15, h: 13, props: { subtype: 'rj45', labelText: i === 0 ? 'MGMT' : `E${i}` } });
      ports.push({ id, label: i === 0 ? 'MGMT RJ45' : `ETH${i} (1G/2.5G)`, type: 'RJ45', position: pos3('front', cursorX, midY, dims), normal: FACE_NORMAL.front, speed: ['1G'], medium: 'copper', polish: 'N/A', role: i === 0 ? 'mgmt' : 'access', passive: false, notes: 'Front copper service interface.', unverified: true });
      cursorX += 22;
    }
    cursorX += 8;
    for (let i = 0; i < cfg.frontSfpCount; i++) {
      const id = `sfp-${i + 1}`;
      faces.front.elements.push({ id, kind: 'port', portId: id, x: cursorX, y: midY, w: 16, h: 12, props: { subtype: 'sfpPlus', labelText: `S${i + 1}` } });
      slots.push({ id, label: `S${i + 1} (10G SFP+)`, acceptedModuleTypes: ['SFP+', 'SFP'], position: pos3('front', cursorX, midY, dims), normal: FACE_NORMAL.front, notes: '10G fiber interface.' });
      cursorX += 22;
    }
    for (let i = 0; i < cfg.driveBays; i++) {
      faces.front.elements.push({
        id: `nvme-${i + 1}`,
        kind: 'button',
        x: 342 + i * 48,
        y: midY,
        w: 42,
        h: 26,
        props: { buttonTag: 'drive-bay', labelText: `SSD${i}` },
      });
    }
  }

  // Rear face: Dual Redundant C14 PSUs + Dedicated IPMI/iDRAC + Data RJ45 + PCIe NIC / GPU + Cooling Fans
  const psuH = Math.min(36, cfg.height - 10);
  faces.rear.elements.push(
    { id: 'psu-1', kind: 'psu-bay', x: 46, y: midY, w: 58, h: psuH, props: { buttonTag: 'psu-c14', labelText: 'PSU 1 (C14)' } },
    { id: 'psu-2', kind: 'psu-bay', x: 112, y: midY, w: 58, h: psuH, props: { buttonTag: 'psu-c14', labelText: 'PSU 2 (C14)' } },
    { id: 'ipmi-1', kind: 'port', portId: 'ipmi-1', x: 166, y: midY, w: 16, h: 14, props: { subtype: 'rj45', buttonTag: 'ipmi-port', labelText: 'IPMI' } },
  );
  ports.push({
    id: 'ipmi-1',
    label: 'IPMI / iDRAC OOB MGMT',
    type: 'RJ45',
    position: pos3('rear', 166, midY, dims),
    normal: FACE_NORMAL.rear,
    speed: ['1G'],
    medium: 'copper',
    polish: 'N/A',
    role: 'mgmt',
    passive: false,
    notes: 'Dedicated out-of-band BMC / IPMI / iDRAC management interface (power control, KVM, sensors).',
    unverified: true,
  });

  for (let i = 0; i < cfg.rearRj45Count; i++) {
    const id = `rear-eth-${i + 1}`;
    const rx = 194 + i * 22;
    faces.rear.elements.push({ id, kind: 'port', portId: id, x: rx, y: midY, w: 15, h: 13, props: { subtype: 'rj45', labelText: `L${i + 1}` } });
    ports.push({
      id,
      label: `LAN${i + 1} (1G/10GBASE-T)`,
      type: 'RJ45',
      position: pos3('rear', rx, midY, dims),
      normal: FACE_NORMAL.rear,
      speed: ['1G', '10G'],
      medium: 'copper',
      polish: 'N/A',
      role: 'access',
      passive: false,
      notes: 'Rear onboard copper data port.',
      unverified: true,
    });
  }

  // PCIe expansion cards (NIC + optional GPU/DPU)
  const pcieBaseX = cfg.hasGpu ? 268 : 292;
  const pcieH = Math.min(28, cfg.height - 14);
  if (cfg.hasGpu) {
    faces.rear.elements.push({
      id: 'pcie-gpu-1',
      kind: 'button',
      x: pcieBaseX,
      y: cfg.height >= 80 ? midY - 14 : midY,
      w: 58,
      h: pcieH,
      props: { buttonTag: 'pcie-gpu', labelText: 'PCIe GPU/DPU' },
    });
    faces.rear.elements.push({
      id: 'pcie-nic-1',
      kind: 'button',
      x: pcieBaseX,
      y: cfg.height >= 80 ? midY + 18 : midY,
      w: 58,
      h: pcieH,
      props: { buttonTag: 'pcie-nic', labelText: cfg.nicLabel },
    });
  } else {
    faces.rear.elements.push({
      id: 'pcie-nic-1',
      kind: 'button',
      x: pcieBaseX,
      y: midY,
      w: 64,
      h: pcieH,
      props: { buttonTag: 'pcie-nic', labelText: cfg.nicLabel },
    });
  }

  // Expose matching logical slot entries for the rear PCIe NIC's 2× SFP28 cages
  slots.push(
    { id: 'pcie-sfp28-1', label: 'PCIe NIC1 (25G SFP28)', acceptedModuleTypes: ['SFP28', 'SFP+'], position: pos3('rear', pcieBaseX - 10, cfg.height >= 80 && cfg.hasGpu ? midY + 18 : midY, dims), normal: FACE_NORMAL.rear, notes: 'PCIe dual-port 25G/10G optical NIC slot 1.' },
    { id: 'pcie-sfp28-2', label: 'PCIe NIC2 (25G SFP28)', acceptedModuleTypes: ['SFP28', 'SFP+'], position: pos3('rear', pcieBaseX + 10, cfg.height >= 80 && cfg.hasGpu ? midY + 18 : midY, dims), normal: FACE_NORMAL.rear, notes: 'PCIe dual-port 25G/10G optical NIC slot 2.' },
  );

  // Rear cooling fans
  const fanSize = Math.min(34, cfg.height - 12);
  faces.rear.elements.push(
    { id: 'fan-1', kind: 'fan', x: 368, y: midY, w: fanSize, h: fanSize, props: { labelText: 'FAN 1' } },
    { id: 'fan-2', kind: 'fan', x: 408, y: midY, w: fanSize, h: fanSize, props: { labelText: 'FAN 2' } },
  );

  const device: DeviceData = {
    id: cfg.id,
    brand: 'netanatomy-lab',
    model: cfg.model,
    name: cfg.name,
    category: 'server-appliance',
    formFactor: cfg.ru,
    ruSize: cfg.ru,
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: cfg.weightKg,
    powerInput: 'Dual AC 100–240V (1+1 Redundant C14 PSU)',
    powerW: cfg.powerW,
    typicalIspRole: cfg.role,
    datasheetNote: `Generic ${cfg.ru} service appliance reference design (${dims.width}×${dims.height}×${dims.depth} mm) — front locking bezel, hot-swap drive caddies, rear IPMI/iDRAC, dual C14 redundant PSUs, and PCIe expansion cards.`,
    whatIsIt: cfg.whatIsIt,
    useCases: cfg.useCases,
    commonFaults: cfg.commonFaults,
    unverified: true,
    ports,
    slots,
    ...(cfg.virtualFunctions ? { virtualFunctions: cfg.virtualFunctions } : {}),
    ...(cfg.logicalInterfaces ? { logicalInterfaces: cfg.logicalInterfaces } : {}),
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 142, midY - 8, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = redundant 1+1 power healthy.', faultMeaning: 'Amber = single PSU feed lost or fault.' },
      { id: 'led-alm', label: 'SYS', color: 'amber', position: pos3('front', 142, midY + 8, dims), normal: FACE_NORMAL.front, meaning: 'Blinking = service traffic active.', faultMeaning: 'Red = critical hardware/service alert.' },
    ],
    quiz: makeQuiz(cfg.id, cfg.quiz),
    faces,
    shape: { type: 'box' },
  };

  specs.push({
    device,
    refVerified: false,
    refNotes: `Generic ${cfg.ru} Batch E service appliance reference design with front bezel lock, hot-swap drive caddies, IPMI/iDRAC, dual C14 PSUs, and PCIe cards.`,
    sources: [{ title: `${cfg.name} Architecture Reference`, url: cfg.sourceUrl, retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeServerPartsTree(device.id, dims, {
      summary: `${cfg.name} (${cfg.ru})`,
      ru: cfg.ru,
      driveCount: cfg.driveBays,
      hasGpu: cfg.hasGpu,
      nicLabel: cfg.nicLabel,
      coreEn: cfg.coreEn,
      coreBn: cfg.coreBn,
      coreSpec: cfg.coreSpec,
    }),
  });
}

// 1. AAA / RADIUS / TACACS+ Server (1U)
addBatchEServer({
  id: 'generic-aaa-radius-server-1u',
  model: 'REF-AAA-1U',
  name: 'Generic 1U AAA / RADIUS / TACACS+ Server',
  role: 'ISP AAA / RADIUS / TACACS+ Subscriber Authentication Appliance',
  ru: '1U', height: 43.2, depth: 480, weightKg: 7.4, powerW: 95,
  lcdLines: ['AAA: ONLINE', 'REQ: 2,410/s'],
  whatIsIt: 'A dedicated 1U rack server hosting AAA services (RADIUS for PPPoE/IPoE subscriber authentication, accounting, and CoA bandwidth updates; TACACS+ for NOC admin command logging), equipped with front hot-swap RAID drives, locking bezel, rear IPMI/iDRAC, and dual redundant C14 PSUs.',
  useCases: [
    'Authenticating 50,000+ PPPoE broadband subscribers from MikroTik/Huawei BRAS routers',
    'Centralized RBAC & per-command auditing for NOC engineers via TACACS+',
  ],
  commonFaults: [
    'Mismatched shared secret between BRAS and RADIUS rejects every subscriber login attempt.',
    'Clock drift breaks accounting timestamps and billing reconciliation (always enforce NTP sync).',
    'Degraded RAID1 boot SSD leaves the server vulnerable to silent total outage on the next reboot.',
    'Leaving IPMI/iDRAC exposed on a public subnet invites brute-force firmware compromise.',
  ],
  driveBays: 4, frontPortsMode: 'drives-only', frontRj45Count: 0, frontSfpCount: 0, rearRj45Count: 2, hasGpu: false,
  nicLabel: '2× 25G SFP28 NIC',
  coreSpec: 'FreeRADIUS / TACACS+ · RAID1 SSD · IPMI',
  coreEn: 'Dual-PSU Server Motherboard + RAID1 NVMe Backplane',
  coreBn: 'সার্ভার মাদারবোর্ড ও RAID1 NVMe ব্যাকপ্লেন',
  sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc2865',
  quiz: [
    ['What do the three "A"s in AAA (RADIUS / TACACS+) stand for?', ['Authentication, Authorization, Accounting', 'Access, Address, ARP', 'Async, Analog, Active', 'Backup, Mirror, Reset'], 0, 'AAA verifies identity (Authentication), sets speed/VLAN (Authorization), and logs usage (Accounting).'],
    ['Which protocol typically handles PPPoE ISP subscriber auth + CoA speed limits?', ['RADIUS', 'SMTP', 'SNMP', 'DHCPv6'], 0, 'RADIUS (UDP 1812/1813, CoA 3799) is universal across ISP BRAS platforms.'],
    ['Why do NOC teams wire the rear blue IPMI/iDRAC port to a dedicated out-of-band VLAN?', ['Allows remote KVM and power cycling even if the OS crashes, isolated from public internet', 'Boosts PPPoE speed', 'Replaces fiber optics', 'Acts as a DHCP server'], 0, 'OOB management separates hardware recovery control from subscriber traffic and threats.'],
  ],
});

// 2. CDN Cache / MEC Edge Compute Server (2U with GPU + NIC PCIe cards)
addBatchEServer({
  id: 'generic-cdn-mec-server-2u',
  model: 'REF-CDN-MEC-2U',
  name: 'Generic 2U CDN Cache / MEC Edge Compute Server',
  role: 'ISP Local CDN Cache & Multi-Access Edge Computing (MEC) Node',
  ru: '2U', height: 87, depth: 650, weightKg: 19.2, powerW: 360,
  lcdLines: ['CDN: 34.2 Gbps', 'HIT RATE: 94%'],
  whatIsIt: 'A high-throughput 2U NVMe edge server placed inside an ISP POP to cache video, OS updates, and gaming downloads locally—with 8 front hot-swap NVMe drive caddies, optional PCIe GPU/DPU compute card, dual 25G SFP28 NIC, IPMI/iDRAC, and dual redundant C14 PSUs.',
  useCases: [
    'Local POP video streaming & CDN caching (reducing international transit cost and RTT <3 ms)',
    'Multi-access Edge Computing (MEC) hosting GPU-accelerated transcoding, AR/VR, and IoT analytics',
  ],
  commonFaults: [
    'Missing BGP peering/route advertisement silently bypasses the cache node entirely.',
    'Failing NVMe drives in cache pools degrade hit rate and cause sudden origin-bandwidth spikes.',
    'GPU/CPU thermal throttling when front bezel dust filters clog in non-AC POP rooms.',
    'Single C14 PSU plugged into a non-UPS wall socket drops cache traffic on utility sag.',
  ],
  driveBays: 8, frontPortsMode: 'drives-only', frontRj45Count: 0, frontSfpCount: 0, rearRj45Count: 2, hasGpu: true,
  nicLabel: '2× 25G SFP28 NIC',
  coreSpec: '8× NVMe · PCIe GPU/DPU · 2× 25G SFP28',
  coreEn: 'Dual-Socket Compute Board + 8× NVMe Backplane',
  coreBn: 'কম্পিউট বোর্ড ও ৮× NVMe ব্যাকপ্লেন',
  sourceUrl: 'https://www.etsi.org/technologies/multi-access-edge-computing',
  quiz: [
    ['Why do ISPs install CDN cache servers directly inside their POPs?', ['Serves popular content locally, saving upstream transit bandwidth and cutting latency', 'Replaces the OLT', 'Generates IPv4 space', 'Powers subscriber ONUs'], 0, 'Cache hits deliver content at multi-gigabit LAN speed without paying international transit costs.'],
    ['Why is a PCIe GPU/DPU option installed in MEC edge servers?', ['Accelerates video transcoding, AI inference, and low-latency edge workloads locally', 'Replaces the rack ears', 'Powers PoE cameras', 'Cools the PSU'], 0, 'Edge accelerators offload parallel compute close to end users.'],
    ['What does MEC stand for in modern telecom networks?', ['Multi-access Edge Computing', 'Managed Ethernet Cable', 'Maximum Energy Control', 'Modular Error Code'], 0, 'MEC places compute/storage close to subscribers at the metro/cell edge.'],
  ],
});

// 3. Inline IDS / IPS Security Appliance (1U)
addBatchEServer({
  id: 'generic-ids-ips-1u',
  model: 'REF-IPS-1U',
  name: 'Generic 1U Inline IDS / IPS Security Appliance',
  role: '1U Inline Intrusion Detection & Prevention System (IDS/IPS)',
  ru: '1U', height: 44, depth: 460, weightKg: 7.1, powerW: 120,
  lcdLines: ['IPS: INLINE', 'BLOCKS: 1,284/h'],
  whatIsIt: 'A 1U deep-packet inspection (DPI) security appliance supporting passive IDS mirroring and inline hardware-bypass IPS blocking—complete with locking front bezel, dual hot-swap SSDs, rear IPMI/iDRAC, PCIe capture NIC, and dual redundant C14 PSUs.',
  useCases: [
    'Blocking known CVE exploits and botnet C2 traffic ahead of enterprise/bank server farms',
    'Passive IDS visibility inside ISP SOC monitoring zones via SPAN/TAP feeds',
  ],
  commonFaults: [
    'Deploying inline IPS without a hardware fail-open bypass relay cuts traffic if power fails.',
    'Outdated signature feeds miss active zero-day exploits and newly registered C2 beacons.',
    'Full TLS inspection without proper certificate pinning breaks banking/mobile apps.',
    'High packet drops during volumetric DDoS when CPU/DPI inspection rings saturate.',
  ],
  driveBays: 2, frontPortsMode: 'security-io', frontRj45Count: 3, frontSfpCount: 4, rearRj45Count: 1, hasGpu: false,
  nicLabel: '2× 25G Bypass NIC',
  coreSpec: 'Inline DPI · Bypass NIC · Dual C14 PSU',
  coreEn: 'Packet Inspection ASIC + Hardware Bypass NIC',
  coreBn: 'DPI অ্যাসিক ও বাইপাস রিলে কার্ড',
  sourceUrl: 'https://www.nist.gov/publications/guide-intrusion-detection-and-prevention-systems-idps',
  quiz: [
    ['What is the core difference between IDS and IPS?', ['IDS passively alerts on threats; IPS sits inline and actively drops malicious packets', 'IDS blocks traffic', 'IPS uses fiber only', 'They are identical'], 0, 'Prevention (IPS) requires inline placement to drop attacks in real time.'],
    ['Why do inline IPS appliances include hardware fail-open bypass relays?', ['So legitimate traffic keeps flowing even if the IPS power supply or OS crashes', 'To boost Wi-Fi signal', 'To reduce VLAN tags', 'For PoE output'], 0, 'Physical optical/relay bypass preserves network availability during maintenance or failure.'],
    ['Which attack type does signature-based IPS excel at catching?', ['Known CVEs, SQL injection, exploit payloads, and C2 beacons', 'A cut underground fiber', 'Bad RJ45 crimp', 'Overheated UPS'], 0, 'Deep packet inspection matches L4–L7 byte patterns against threat signatures.'],
  ],
});

// 4. Hardware IPsec / WireGuard VPN Gateway (1U)
addBatchEServer({
  id: 'generic-vpn-gateway-1u',
  model: 'REF-VPN-GW-1U',
  name: 'Generic 1U Hardware VPN Gateway (IPsec / WireGuard)',
  role: '1U Dedicated Hardware IPsec / WireGuard VPN Gateway Appliance',
  ru: '1U', height: 44, depth: 320, weightKg: 5.2, powerW: 65,
  lcdLines: ['VPN: 412 TUNS', 'IPSEC: 14.2 Gbps'],
  whatIsIt: 'A dedicated 1U cryptographic VPN concentrator accelerating site-to-site IPsec/IKEv2 and WireGuard tunnels across public WAN links—with locking front bezel, hot-swap SSD caddies, rear IPMI/iDRAC, PCIe crypto/SFP28 NIC, and dual redundant C14 PSUs.',
  useCases: [
    'Connecting bank branches, corporate offices, and remote POP NOCs via encrypted tunnels',
    'Hardware crypto offload for high-throughput multi-site peering links',
  ],
  commonFaults: [
    'MTU/MSS clamping mismatches silently hang HTTPS downloads inside encrypted tunnels.',
    'Expired X.509 certificates or mismatched Phase-1/2 lifetimes drop site-to-site links.',
    'Symmetric NAT/CGNAT on a branch WAN blocks inbound UDP 500/4500/51820 handshakes.',
    'Unbalanced routing between redundant C14-backed gateways causes asymmetric packet drops.',
  ],
  driveBays: 2, frontPortsMode: 'security-io', frontRj45Count: 3, frontSfpCount: 2, rearRj45Count: 1, hasGpu: false,
  nicLabel: '2× 25G Crypto NIC',
  coreSpec: 'AES-GCM / ChaCha20 · IPMI · Dual C14 PSU',
  coreEn: 'Hardware Crypto Accelerator & Routing Board',
  coreBn: 'ক্রিপ্টো অ্যাক্সিলারেটর ও রাউটিং বোর্ড',
  sourceUrl: 'https://datatracker.ietf.org/doc/html/rfc7296',
  quiz: [
    ['Why do encrypted VPN tunnels often require TCP MSS clamping (e.g., 1360–1400 bytes)?', ['IPsec/WireGuard headers add overhead that shrinks usable payload below 1500 bytes', 'To compress JPEGs', 'To save battery', 'Required for BGP'], 0, 'Without MSS clamping, oversized packets fragment or black-hole when PMTUD is blocked.'],
    ['Which modern VPN protocol uses minimal code, UDP, and Curve25519/ChaCha20 cryptography?', ['WireGuard', 'Telnet', 'PPTP', 'HTTP'], 0, 'WireGuard delivers lower handshake latency and higher throughput than legacy tunnels.'],
    ['What does IKEv2 negotiate in a site-to-site IPsec VPN?', ['Authenticated keys and encryption parameters (SA)', 'Fiber attenuation', 'MAC addresses', 'PoE wattage'], 0, 'IKEv2 establishes mutual peer identity and rotates symmetric session keys automatically.'],
  ],
});

// 5. Dedicated 5G Core AMF (Access & Mobility Management Function) — 1U
addBatchEServer({
  id: 'generic-5g-core-amf-1u',
  model: 'REF-5GC-AMF-1U',
  name: 'Generic 1U 5G Core AMF Appliance (Control Plane)',
  role: '5G Standalone Core AMF Server Appliance (Control Plane)',
  ru: '1U', height: 43.2, depth: 540, weightKg: 9.8, powerW: 165,
  lcdLines: ['5GC: AMF VNF', 'N2: NGAP/SCTP'],
  whatIsIt: 'A 1U telco-cloud server hosting the containerized 5G Core AMF (Access and Mobility Management Function). Handles UE registration, security authentication, and mobility over logical interfaces N2 (from gNB radio nodes) and N11 (to SMF). Logical 3GPP interfaces run over standard Ethernet/SFP28 NICs—they are NOT separate physical connectors.',
  useCases: [
    'Centralized 5G Standalone (SA) subscriber registration and handover control across regional gNBs',
    'Control-plane termination for private 5G campus and ISP FWA networks',
  ],
  commonFaults: [
    'SCTP multi-homing firewall drops break N2 signaling associations to gNB cell sites.',
    'Misconfigured NRF discovery URLs prevent AMF from locating SMF peers over N11.',
    'NTP/PTP clock skew rejects mutual TLS certificates across the Service-Based Interface (SBI).',
    'Overloaded control-plane worker threads cause registration storms after mass cell recovery.',
  ],
  driveBays: 4, frontPortsMode: 'drives-only', frontRj45Count: 0, frontSfpCount: 0, rearRj45Count: 2, hasGpu: false,
  nicLabel: '2× 25G SFP28 NIC',
  coreSpec: 'AMF VNF · N2/N11 SBI · IPMI · Dual C14',
  coreEn: 'Telco Cloud Control-Plane Board + SyncE NIC',
  coreBn: 'টেলকো ক্লাউড কন্ট্রোল বোর্ড ও SyncE NIC',
  sourceUrl: 'https://www.3gpp.org/technologies/5g-system-overview',
  virtualFunctions: [
    { code: 'AMF', name: 'Access & Mobility Mgmt', plane: 'control', description: 'Handles UE registration, authentication, and mobility state.' },
    { code: 'AUSF', name: 'Auth Server Function', plane: 'control', description: 'Validates 5G-AKA subscriber credentials from UDM.' },
  ],
  logicalInterfaces: [
    { name: 'N2', protocol: 'NGAP / SCTP', from: 'gNB', to: 'AMF', plane: 'control', description: 'Radio-to-core control-plane signaling.' },
    { name: 'N11', protocol: 'HTTP/2 SBI', from: 'AMF', to: 'SMF', plane: 'control', description: 'PDU session setup & modification control.' },
  ],
  quiz: [
    ['Which 3GPP logical reference point connects a 5G gNB radio node to the AMF?', ['N2 (NGAP over SCTP)', 'N6', 'SC/APC', 'RS-232'], 0, 'N2 carries control-plane signaling between gNB and AMF over standard IP/Ethernet links.'],
    ['Are N2 and N11 separate physical hardware connectors on the back of a 5G server?', ['No — they are logical software interfaces running over standard SFP28/Ethernet NICs', 'Yes, circular coax jacks', 'Yes, USB-C ports', 'Yes, RJ11 jacks'], 0, 'In 5GC cloud-native servers, 3GPP interfaces are virtualized protocols sharing redundant NICs.'],
    ['What is the primary role of the AMF in 5G Standalone?', ['UE registration, security signaling, and mobility/handover control', 'Forwarding YouTube video packets', 'Powering optical splitters', 'Terminating DSL lines'], 0, 'AMF is strictly a control-plane function; UPF carries subscriber IP payloads.'],
  ],
});

// 6. Dedicated 5G Core SMF (Session Management Function) — 1U
addBatchEServer({
  id: 'generic-5g-core-smf-1u',
  model: 'REF-5GC-SMF-1U',
  name: 'Generic 1U 5G Core SMF Appliance (Session Control)',
  role: '5G Standalone Core SMF Server Appliance (Session Management)',
  ru: '1U', height: 43.2, depth: 540, weightKg: 9.8, powerW: 160,
  lcdLines: ['5GC: SMF VNF', 'N4: PFCP UP'],
  whatIsIt: 'A 1U telco-cloud server hosting the containerized 5G Core SMF (Session Management Function). Allocates subscriber IP addresses, enforces QoS policies, and programs distributed UPFs via the logical N4 (PFCP) interface.',
  useCases: [
    'Controlling multiple edge UPF user-plane nodes centrally using CUPS separation',
    'Dynamic IPv4/IPv6 PDU session allocation and QoS slicing for broadband FWA subscribers',
  ],
  commonFaults: [
    'Blocked UDP port 8805 (PFCP) breaks N4 heartbeats and drops active subscriber data sessions.',
    'Exhausted IPv4/IPv6 pool subnets prevent new UEs from establishing PDU sessions.',
    'Mismatched DNN/APN slice parameters reject enterprise private-network devices.',
    'Unpatched SBI HTTP/2 proxy leaks stale session contexts in memory.',
  ],
  driveBays: 4, frontPortsMode: 'drives-only', frontRj45Count: 0, frontSfpCount: 0, rearRj45Count: 2, hasGpu: false,
  nicLabel: '2× 25G SFP28 NIC',
  coreSpec: 'SMF VNF · N4 PFCP · IPMI · Dual C14',
  coreEn: 'Telco Cloud Control-Plane Board + NVMe RAID1',
  coreBn: 'টেলকো ক্লাউড সেশন কন্ট্রোল বোর্ড',
  sourceUrl: 'https://www.3gpp.org/technologies/5g-system-overview',
  virtualFunctions: [
    { code: 'SMF', name: 'Session Mgmt Function', plane: 'control', description: 'Manages UE IP allocation, PDU sessions, and UPF steering.' },
    { code: 'PCF', name: 'Policy Control', plane: 'control', description: 'Applies QoS bitrate rules and network slice policies.' },
  ],
  logicalInterfaces: [
    { name: 'N4', protocol: 'PFCP / UDP', from: 'SMF', to: 'UPF', plane: 'control', description: 'Programs forwarding & QoS rules into UPF.' },
    { name: 'N11', protocol: 'HTTP/2 SBI', from: 'AMF', to: 'SMF', plane: 'control', description: 'Receives session lifecycle requests from AMF.' },
  ],
  quiz: [
    ['Which logical protocol does SMF use over N4 to program forwarding rules into the UPF?', ['PFCP (Packet Forwarding Control Protocol, UDP 8805)', 'BGP', 'OSPF', 'SNMP'], 0, 'N4 PFCP is the core control-to-user-plane interface enabling 5G CUPS architecture.'],
    ['Which 5G Core function allocates IPv4/IPv6 addresses to subscriber handsets/CPEs?', ['SMF (Session Management Function)', 'UPF', 'ODF', 'UPS'], 0, 'SMF owns PDU session state, IP pools, and QoS policy enforcement.'],
    ['Why do redundant C14 power feeds matter on SMF control-plane nodes?', ['Losing SMF halts new session setups and N4 rule updates for thousands of subscribers', 'Boosts fiber distance', 'Replaces radio antennas', 'Increases MTU'], 0, '1+1 PSU redundancy keeps critical signaling online across rack PDU maintenance.'],
  ],
});

// 7. Upgraded 5G Core UPF / Combined Edge Node (2U with GPU/DPU + NVMe + full N2/N3/N4/N6 logical overlay)
addBatchEServer({
  id: 'generic-5g-core-upf-2u',
  model: 'REF-5GC-UPF-2U',
  name: 'Generic 2U 5G Core Appliance (AMF / SMF / UPF)',
  role: '5G Standalone Core Server Appliance (AMF, SMF, UPF Functions)',
  ru: '2U', height: 87, depth: 680, weightKg: 19.8, powerW: 410,
  lcdLines: ['5GC: AMF/SMF/UPF', 'UPF: 88.4 Gbps'],
  whatIsIt: 'A carrier-grade 2U telco cloud server hosting containerized 5G Standalone (5GC) network functions—showcasing the flagship DPDK-accelerated UPF (User Plane Function) alongside co-located AMF/SMF VNFs for compact edge/private-5G deployments. Logical 3GPP interfaces (N2, N3, N4, N6) are shown strictly in the logical layer overlay, NOT as fake hardware jacks.',
  useCases: [
    'Terminating N3 (gNB GTP-U) and N6 (ISP Data Network) 5G subscriber data at 100G+ line rates',
    'All-in-one private 5G edge POP hosting AMF, SMF, and UPF VNFs with network slicing',
  ],
  commonFaults: [
    'Missing PTP/SyncE grandmaster clock timing causes radio handover drops.',
    'Misconfigured SR-IOV/DPDK NIC pinning starves UPF packet forwarding throughput.',
    'Broken N4 PFCP heartbeats cause UPF to flush active subscriber GTP-U tunnels.',
    'Oversized inner GTP-U encapsulation over N3 fragments packets without Jumbo MTU (>=1600 B).',
  ],
  driveBays: 6, frontPortsMode: 'drives-only', frontRj45Count: 0, frontSfpCount: 0, rearRj45Count: 2, hasGpu: true,
  nicLabel: '2× 25G DPDK NIC',
  coreSpec: 'DPDK/SR-IOV · GPU/DPU · 6× NVMe · IPMI',
  coreEn: 'Telco Cloud Dual-Socket Board + SmartNIC/SyncE',
  coreBn: 'টেলকো ক্লাউড বোর্ড ও SmartNIC',
  sourceUrl: 'https://www.3gpp.org/technologies/5g-system-overview',
  virtualFunctions: [
    { code: 'AMF', name: 'Access & Mobility', plane: 'control', description: 'Control-plane UE registration & mobility.' },
    { code: 'SMF', name: 'Session Mgmt', plane: 'control', description: 'PDU session & IP pool control.' },
    { code: 'UPF', name: 'User Plane Function', plane: 'user', description: 'DPDK-accelerated subscriber IP forwarding.' },
  ],
  logicalInterfaces: [
    { name: 'N2', protocol: 'NGAP / SCTP', from: 'gNB', to: 'AMF', plane: 'control', description: 'Control signaling from 5G radio node.' },
    { name: 'N3', protocol: 'GTP-U / UDP', from: 'gNB', to: 'UPF', plane: 'user', description: 'Encapsulated subscriber user-plane tunnel.' },
    { name: 'N4', protocol: 'PFCP / UDP', from: 'SMF', to: 'UPF', plane: 'control', description: 'Rule programming from SMF to UPF.' },
    { name: 'N6', protocol: 'IPv4 / IPv6', from: 'UPF', to: 'DN', plane: 'user', description: 'Decapsulated traffic to Internet / ISP core.' },
  ],
  quiz: [
    ['Which 5G Core element forwards actual subscriber user-plane IP packets (like a mobile data gateway)?', ['UPF (User Plane Function)', 'AMF', 'SMTP', 'ODF'], 0, 'UPF sits on the N3/N6 user-plane path while AMF/SMF handle control-plane signaling.'],
    ['What does CUPS (Control and User Plane Separation) enable in 5G networks?', ['Placing lightweight UPFs closer to subscribers at the edge while keeping AMF/SMF centralized', 'Combining fiber and coax', 'Disabling encryption', 'Removing antennas'], 0, 'Decoupling user plane from control plane slashes latency for edge services and FWA.'],
    ['Which NIC technology bypasses the Linux kernel to achieve 100G+ UPF packet forwarding?', ['DPDK / SR-IOV', 'Dial-up PPP', 'USB 2.0', 'Bluetooth'], 0, 'DPDK polls NIC queues directly in user space for deterministic telco-grade packet rates.'],
  ],
});

// Write outputs
const devicesOut = specs.map((s) => s.device);
fs.writeFileSync(OUT_DEVICES_FILE, JSON.stringify(devicesOut, null, 2) + '\n', 'utf-8');
for (const s of specs) {
  const ref = buildRef(s.device, s.sources, s.refVerified, s.refNotes);
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.json`), JSON.stringify(ref, null, 2) + '\n', 'utf-8');
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.parts.json`), JSON.stringify(s.partsTree, null, 2) + '\n', 'utf-8');
}
console.log(`[generate-batch-e] Wrote ${specs.length} service node appliances, ${specs.length} 6-face refs, and ${specs.length} parts trees.`);

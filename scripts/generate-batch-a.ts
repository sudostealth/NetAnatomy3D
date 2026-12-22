import fs from 'node:fs';
import path from 'node:path';
import type {
  DeviceData,
  DeviceFacesData,
  FaceElementData,
  FaceName,
  LedData,
  PortData,
  QuizQuestionData,
  SlotData,
} from '../src/data/schemas';
import type { ReferenceDevice, ReferenceElement, ReferenceFace, ReferenceSource } from '../src/data/referenceSchema';
import type { DevicePartsTree, PartNode } from '../src/data/partsTreeSchema';
import { faceToCenterMm, FACE_NORMAL, getFaceDimensionsMm } from '../src/three/builders/chassis/faceCoordinates';

const OUT_DEVICES_FILE = path.resolve(process.cwd(), 'src/data/devices/batch-a-network-security.json');
const OUT_REF_DIR = path.resolve(process.cwd(), 'src/data/reference');
const TODAY = '2026-12-21';

function toRefEl(
  face: FaceName,
  faceH: number,
  el: FaceElementData,
  verified: boolean,
  notesOverride?: string,
): ReferenceElement {
  const refY = Number((faceH - el.y).toFixed(2));
  const w = el.w ?? (el.kind === 'led' ? 3 : el.kind === 'port' ? 14 : 10);
  const h = el.h ?? (el.kind === 'led' ? 3 : el.kind === 'port' ? 11 : 10);

  let kind: ReferenceElement['kind'] = 'label';
  let shape: ReferenceElement['shape'] = 'rect';
  let color = 'Brushed aluminum / dark slate';
  let material = 'Anodized aluminum or powder-coated steel';

  const sub = el.props?.subtype;
  if (el.kind === 'port') {
    if (sub === 'sfp' || sub === 'sfpPlus' || sub === 'sfp28' || sub === 'qsfpPlus' || sub === 'pon-sc') {
      kind = 'sfp-cage';
      color = 'Nickel-plated cage + dark interior';
      material = 'EMI-shielded zinc/copper alloy';
    } else if (sub === 'console-rj45') {
      kind = 'console';
      color = 'Light blue/silver shield + 8P8C interior';
      material = 'Nickel-plated shield + polycarbonate';
    } else if (sub === 'usbA' || sub === 'usbC') {
      kind = 'usb';
      color = 'Silver shield + black/blue tongue';
      material = 'Stainless steel shield + PBT';
    } else if (sub === 'dc-barrel' || sub === 'dc-terminal' || sub === 'iec-c14') {
      kind = 'dc-jack';
      color = 'Black ABS / brass contacts';
      material = 'PA66 nylon / brass pins';
    } else if (sub === 'coax') {
      kind = 'port';
      shape = 'round';
      color = 'Nickel-plated threaded barrel + white PTFE';
      material = 'Nickel-plated brass + PTFE dielectric';
    } else {
      kind = 'port';
      color = 'Silver shield + dark interior + gold pins';
      material = 'Nickel-plated shield + 8P8C polycarbonate + gold contacts';
    }
  } else if (el.kind === 'led') {
    kind = 'led';
    shape = 'round';
    color = `Translucent ${el.props?.ledColor ?? 'green'}`;
    material = 'Polycarbonate light-pipe / SMD LED';
  } else if (el.kind === 'button') {
    kind = el.id.toLowerCase().includes('rst') || el.id.toLowerCase().includes('reset') ? 'reset' : 'button';
    shape = 'round';
    color = 'Matte dark grey';
    material = 'ABS tactile actuator';
  } else if (el.kind === 'vent') {
    kind = 'vent';
    shape = 'slot';
    color = 'Dark ventilation aperture';
    material = 'Stamped chassis steel / ABS';
  } else if (el.kind === 'fan') {
    kind = 'fan';
    shape = 'round';
    color = 'Black PBT impeller + nickel wire guard';
    material = 'Glass-filled PBT + steel guard';
  } else if (el.kind === 'psu-bay') {
    kind = 'psu';
    color = 'Galvanized steel + blue pull latch';
    material = 'Galvanized steel cartridge';
  } else if (el.kind === 'line-card-slot') {
    kind = 'sfp-cage';
    color = 'Brushed aluminum faceplate + black ejectors';
    material = 'Aluminum extrusion + ABS levers';
  } else if (el.kind === 'blank-panel') {
    kind = 'blank-panel';
    color = 'Slate powder-coated filler plate';
    material = 'Stamped steel + captive thumbscrews';
  } else if (el.kind === 'lcd') {
    kind = 'lcd';
    color = 'Dark bezel + backlit cyan status readout';
    material = 'ABS bezel + backlit STN LCD';
  } else if (el.kind === 'rackEar') {
    kind = 'rack-ear';
    color = 'Slate powder-coated steel';
    material = 'EIA-310 steel bracket';
  } else if (el.kind === 'foot') {
    kind = 'mounting-hole';
    shape = 'round';
    color = 'Matte black rubber';
    material = 'Neoprene rubber foot';
  } else if (el.kind === 'antenna') {
    kind = 'antenna';
    color = el.props?.antennaColor === 'dark' ? 'Matte black ABS' : 'Matte white ABS';
    material = 'ABS dipole radome';
  } else if (el.kind === 'groundStud') {
    kind = 'ground-lug';
    shape = 'round';
    color = 'Brass hex stud';
    material = 'Brass / nickel plating';
  } else if (el.kind === 'screw') {
    kind = 'screw';
    shape = 'round';
    color = 'Nickel silver';
    material = 'Steel M3 fastener';
  } else if (el.kind === 'stickerArea') {
    kind = 'sticker';
    color = 'Off-white label area';
    material = 'Thermal-transfer polyester label';
  } else {
    kind = 'label';
  }

  const notesParts: string[] = [];
  if (el.portId) notesParts.push(`Linked device port/LED ID: "${el.portId}"`);
  if (el.kind === 'line-card-slot' && el.props?.cardCode) notesParts.push(`Board/card code: ${String(el.props.cardCode)}`);
  if (el.kind === 'lcd' && Array.isArray(el.props?.lcdLines)) notesParts.push(`LCD lines: ${el.props.lcdLines.join(' | ')}`);
  if (el.props?.portCount && Number(el.props.portCount) > 1) {
    notesParts.push(`Bank of ${el.props.portCount} grouped interfaces`);
  }
  if (sub) notesParts.push(`Interface subtype: ${sub}`);
  if (notesOverride) notesParts.push(notesOverride);
  if (notesParts.length === 0) notesParts.push(`${el.kind} element positioned on ${face} face.`);

  return {
    id: el.id,
    kind,
    label: typeof el.props?.labelText === 'string' ? el.props.labelText : el.id.toUpperCase(),
    position: {
      x: Number(el.x.toFixed(2)),
      y: refY,
      origin: 'face-bottom-left',
      anchor: 'element-center',
    },
    size: {
      widthMM: Number(Math.max(1, w).toFixed(2)),
      heightMM: Number(Math.max(1, h).toFixed(2)),
    },
    shape,
    color,
    material,
    verified,
    confidence: verified ? 'high' : 'medium',
    notes: notesParts.join('; '),
  };
}

function emptyFaces(
  dims: { width: number; height: number; depth: number },
  finish: NonNullable<DeviceFacesData['front']['material']>['finish'],
  color: string,
): DeviceFacesData {
  const mat = { finish, color };
  return {
    front: { widthMM: dims.width, heightMM: dims.height, material: mat, elements: [] },
    rear: { widthMM: dims.width, heightMM: dims.height, material: mat, elements: [] },
    left: { widthMM: dims.depth, heightMM: dims.height, material: mat, elements: [] },
    right: { widthMM: dims.depth, heightMM: dims.height, material: mat, elements: [] },
    top: { widthMM: dims.width, heightMM: dims.depth, material: mat, elements: [] },
    bottom: { widthMM: dims.width, heightMM: dims.depth, material: mat, elements: [] },
  };
}

function addFeetAndSticker(faces: DeviceFacesData, dims: { width: number; height: number; depth: number }, footR = 10) {
  const mx = Math.min(18, dims.width * 0.14);
  const my = Math.min(18, dims.depth * 0.16);
  const corners: Array<[string, number, number]> = [
    ['foot-fl', mx, my],
    ['foot-fr', dims.width - mx, my],
    ['foot-rl', mx, dims.depth - my],
    ['foot-rr', dims.width - mx, dims.depth - my],
  ];
  for (const [id, x, y] of corners) {
    faces.bottom.elements.push({ id, kind: 'foot', x, y, w: footR, h: footR });
  }
  faces.bottom.elements.push({
    id: 'serial-sticker',
    kind: 'stickerArea',
    x: dims.width / 2,
    y: dims.depth / 2,
    w: Math.min(82, dims.width * 0.45),
    h: Math.min(42, dims.depth * 0.36),
    props: { labelText: 'S/N · MAC' },
  });
}

function addRackEars(faces: DeviceFacesData, dims: { width: number; height: number; depth: number }) {
  const earW = 20;
  faces.front.elements.push(
    { id: 'rack-ear-l', kind: 'rackEar', x: -earW / 2 + 1, y: dims.height / 2, w: earW, h: Math.min(dims.height - 2, 130) },
    { id: 'rack-ear-r', kind: 'rackEar', x: dims.width + earW / 2 - 1, y: dims.height / 2, w: earW, h: Math.min(dims.height - 2, 130) },
  );
}

function pos3(face: FaceName, x: number, y: number, dims: { width: number; height: number; depth: number }): [number, number, number] {
  const [px, py, pz] = faceToCenterMm(face, x, y, 0.5, dims);
  return [Number(px.toFixed(2)), Number(py.toFixed(2)), Number(pz.toFixed(2))];
}

function buildRef(
  dev: DeviceData,
  sources: ReferenceSource[],
  verified: boolean,
  notes: string,
): ReferenceDevice {
  const facesOut = {} as ReferenceDevice['faces'];
  const faceOrder: FaceName[] = ['front', 'rear', 'left', 'right', 'top', 'bottom'];
  for (const face of faceOrder) {
    const fd = dev.faces![face];
    const { widthMM, heightMM } = getFaceDimensionsMm(face, dev.dimensionsMM);
    facesOut[face] = {
      widthMM,
      heightMM,
      coverageStatus: verified ? 'verified' : 'partial',
      verified,
      confidence: verified ? 'high' : 'medium',
      intentionallyEmpty: fd.elements.length === 0 ? true : undefined,
      notes: fd.elements.length === 0
        ? 'Clean enclosure face with no active external interfaces.'
        : 'Port/LED order and physical layout derived from reference specification; minor fastener pitches are illustrative.',
      elements: fd.elements.map((el) => toRefEl(face, heightMM, el, verified)),
    };
  }
  return {
    deviceId: dev.id,
    brand: dev.brand,
    model: dev.model,
    name: dev.name,
    priorityGroup: 'standard',
    units: 'mm',
    coordinateSystem: 'mm-bottom-left-front-y-up',
    mediaUsagePolicy: 'diagrams-data-only-no-photo-textures',
    dimensionsMM: { ...dev.dimensionsMM },
    verified,
    confidence: verified ? 'high' : 'medium',
    sources,
    notes,
    faces: facesOut,
  };
}

function makeStandardPartsTree(
  deviceId: string,
  dims: { width: number; height: number; depth: number },
  opts: {
    documentedLayout: boolean;
    sourceSummary: string;
    chassisLabelEn: string;
    chassisLabelBn: string;
    pcbLabelEn: string;
    pcbLabelBn: string;
    cpuSpec: string;
    psuLabelEn: string;
    psuLabelBn: string;
    psuSpec: string;
    hasFans?: boolean;
    hasRackEars?: boolean;
    hasSfp?: boolean;
    hasAntenna?: boolean;
    isModular?: boolean;
  },
): DevicePartsTree {
  const { width: W, height: H, depth: D } = dims;
  const parts: PartNode[] = [
    {
      id: 'bottom-plate',
      order: 1,
      name: { en: opts.chassisLabelEn, bn: opts.chassisLabelBn },
      function: {
        en: 'Structural lower enclosure supporting PCB standoffs, grounding, and EMI shielding.',
        bn: 'PCB স্ট্যান্ডঅফ, গ্রাউন্ডিং এবং EMI শিল্ডিংয়ের জন্য নিচের মূল কাঠামো।',
      },
      keySpec: `${W} × ${D} × ${H} mm`,
      material: opts.hasRackEars ? 'Powder-coated steel' : 'ABS / stamped steel base',
      fasteners: 'M3 standoffs',
      tool: 'ESD Wrist Strap',
      connections: ['pcb', 'psu'],
      kind: 'bottom-plate',
      sizeMm: [Math.max(10, W - 4), Math.max(2, Math.min(8, H * 0.08)), Math.max(10, D - 4)],
      offsetMm: [0, -H * 0.45, 0],
      explodeVectorMm: [0, -Math.max(26, H * 0.45), 0],
      assemblyOrder: 1,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'pcb',
      order: 2,
      name: { en: opts.pcbLabelEn, bn: opts.pcbLabelBn },
      function: {
        en: 'Main multi-layer circuit board integrating switching/routing logic, PHYs, and power regulation.',
        bn: 'সুইচিং/রাউটিং লজিক, PHY এবং পাওয়ার রেগুলেশন ধারণকারী মূল সার্কিট বোর্ড।',
      },
      keySpec: opts.cpuSpec,
      material: 'FR-4 multi-layer PCB',
      fasteners: 'M3 mounting screws',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate', 'soc-heatsink', 'psu'],
      kind: 'pcb',
      sizeMm: [Math.max(12, W * 0.88), Math.max(1.8, Math.min(4, H * 0.05)), Math.max(12, D * 0.8)],
      offsetMm: [0, -H * 0.2, 0],
      explodeVectorMm: [0, Math.max(8, H * 0.08), 0],
      assemblyOrder: 2,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'soc-heatsink',
      order: 3,
      name: { en: 'Main Processor & Heatsink', bn: 'মূল প্রসেসর ও হিটসিঙ্ক' },
      function: {
        en: 'Extruded aluminum cooling block dissipating heat from the control/forwarding silicon.',
        bn: 'প্রসেসর ও ফরওয়ার্ডিং চিপের তাপ নির্গমনের জন্য অ্যালুমিনিয়াম হিটসিঙ্ক।',
      },
      keySpec: opts.cpuSpec,
      material: 'Extruded aluminum 6063',
      fasteners: 'Spring clips / thermal pad',
      tool: 'ESD Tweezers',
      connections: ['pcb'],
      kind: 'soc-heatsink',
      sizeMm: [Math.min(78, W * 0.26), Math.max(6, Math.min(26, H * 0.36)), Math.min(74, D * 0.34)],
      offsetMm: [-W * 0.14, 0, -D * 0.05],
      explodeVectorMm: [-W * 0.1, Math.max(36, H * 0.45), 0],
      assemblyOrder: 3,
      documented: false,
      qty: 1,
    },
    {
      id: 'psu',
      order: 4,
      name: { en: opts.psuLabelEn, bn: opts.psuLabelBn },
      function: {
        en: 'Converts incoming mains/DC power into regulated internal voltage rails.',
        bn: 'ইনপুট AC/DC পাওয়ারকে অভ্যন্তরীণ নিয়ন্ত্রিত ভোল্টেজে রূপান্তর করে।',
      },
      keySpec: opts.psuSpec,
      material: 'Galvanized steel cage / SMPS PCB',
      fasteners: 'Captive latch or screws',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate', 'pcb'],
      kind: 'psu',
      sizeMm: [Math.min(130, W * 0.28), Math.max(10, Math.min(H * 0.55, 85)), Math.min(140, D * 0.52)],
      offsetMm: [W * 0.28, -H * 0.1, -D * 0.18],
      explodeVectorMm: [Math.max(42, W * 0.22), Math.max(18, H * 0.15), -Math.max(24, D * 0.2)],
      assemblyOrder: 4,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: opts.isModular ? 2 : 1,
    },
  ];

  let nextOrder = 5;
  if (opts.hasSfp) {
    parts.push({
      id: 'sfp-cages',
      order: nextOrder,
      name: { en: 'Optical SFP/SFP28 Cage Bank', bn: 'অপটিক্যাল SFP/SFP28 কেজ ব্যাংক' },
      function: {
        en: 'EMI-shielded cages accepting pluggable optical and DAC transceivers.',
        bn: 'প্লাগেবল অপটিক্যাল ও DAC মডিউল ধারণ করার EMI-শিল্ডেড কেজ।',
      },
      keySpec: 'MSA compliant pluggable cages',
      material: 'Nickel-plated zinc alloy',
      fasteners: 'Press-fit EMI pins',
      tool: 'Factory press fixture',
      connections: ['pcb', 'faceplate'],
      kind: 'sfp-cages',
      sizeMm: [Math.min(120, W * 0.34), Math.max(10, Math.min(18, H * 0.3)), Math.min(48, D * 0.24)],
      offsetMm: [W * 0.14, 0, D * 0.34],
      explodeVectorMm: [0, 12, Math.max(38, D * 0.25)],
      assemblyOrder: nextOrder,
      documented: false,
      qty: 1,
    });
    nextOrder++;
  }

  if (opts.hasFans) {
    parts.push({
      id: 'fan',
      order: nextOrder,
      name: { en: 'PWM Cooling Fan Assembly', bn: 'PWM কুলিং ফ্যান অ্যাসেম্বলি' },
      function: {
        en: 'Provides front-to-back or side forced-air cooling across heatsinks and optics.',
        bn: 'হিটসিঙ্ক ও অপটিক্যাল মডিউলের ভেতর দিয়ে বায়ু প্রবাহ নিশ্চিত করে।',
      },
      keySpec: 'Hot-swap / internal DC fan tray',
      material: 'Glass-filled PBT',
      fasteners: 'M3 screws / slide tray',
      tool: '#2 Phillips Driver',
      connections: ['bottom-plate', 'pcb'],
      kind: 'fan',
      sizeMm: [Math.min(120, W * 0.24), Math.max(18, Math.min(60, H * 0.72)), Math.min(36, D * 0.18)],
      offsetMm: [-W * 0.32, 0, -D * 0.34],
      explodeVectorMm: [-Math.max(34, W * 0.15), 14, -Math.max(42, D * 0.24)],
      assemblyOrder: nextOrder,
      documented: false,
      qty: opts.isModular ? 2 : 1,
    });
    nextOrder++;
  }

  if (opts.hasAntenna) {
    parts.push({
      id: 'antennas',
      order: nextOrder,
      name: { en: 'External Dipole Antennas', bn: 'বাহ্যিক ডাইপোল অ্যান্টেনা' },
      function: {
        en: 'Articulated dual-band Wi-Fi antennas connected via internal U.FL pigtails.',
        bn: 'ডুয়াল-ব্যান্ড Wi-Fi সিগন্যাল প্রেরণ ও গ্রহণের জন্য অ্যান্টেনা।',
      },
      keySpec: 'Dual 5 dBi dipole',
      material: 'ABS radome + brass knuckle',
      fasteners: 'Swivel hinge',
      tool: 'None',
      connections: ['pcb'],
      kind: 'antenna',
      sizeMm: [14, 130, 12],
      offsetMm: [0, H * 0.5, -D * 0.48],
      explodeVectorMm: [0, 32, -48],
      assemblyOrder: nextOrder,
      documented: false,
      qty: 2,
    });
    nextOrder++;
  }

  if (opts.hasRackEars) {
    parts.push({
      id: 'rack-ears',
      order: nextOrder,
      name: { en: '19-inch Rack Mount Ears', bn: '১৯-ইঞ্চি র‍্যাক মাউন্ট ইয়ার' },
      function: {
        en: 'EIA-310 steel L-brackets for mounting in standard ISP cabinets.',
        bn: '১৯-ইঞ্চি ISP র‍্যাকে মাউন্ট করার EIA-310 ব্র্যাকেট।',
      },
      keySpec: 'EIA-310 · 465.1 mm hole center',
      material: 'Powder-coated steel',
      fasteners: 'M4 countersunk screws',
      tool: '#2 Phillips Driver',
      connections: ['bottom-plate'],
      kind: 'rack-ears',
      sizeMm: [20, Math.min(H - 2, 88), 28],
      offsetMm: [-W / 2 - 10, 0, D * 0.42],
      explodeVectorMm: [-Math.max(40, W * 0.14), 0, 20],
      assemblyOrder: nextOrder,
      documented: true,
      qty: 2,
    });
    nextOrder++;
  }

  parts.push(
    {
      id: 'faceplate',
      order: nextOrder,
      name: { en: 'Front Silkscreen Faceplate', bn: 'সামনের ফেসপ্লেট' },
      function: {
        en: 'Provides port labeling, LED light pipes, and EMI front bezel framing.',
        bn: 'পোর্ট লেবেল, LED লাইট পাইপ এবং সামনের EMI ফ্রেম।',
      },
      keySpec: `${W} × ${H} mm front bezel`,
      material: opts.hasRackEars ? 'Anodized aluminum' : 'ABS bezel',
      fasteners: 'Clip tabs / side screws',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate'],
      kind: 'faceplate',
      sizeMm: [W, Math.max(12, H - 2), 4.5],
      offsetMm: [0, 0, D / 2],
      explodeVectorMm: [0, 0, Math.max(46, D * 0.35)],
      assemblyOrder: nextOrder,
      documented: false,
      qty: 1,
    },
    {
      id: 'top-cover',
      order: nextOrder + 1,
      name: { en: 'Top Enclosure Lid', bn: 'উপরের ঢাকনা' },
      function: {
        en: 'Protects internal electronics from dust/ESD and directs cooling airflow.',
        bn: 'ভেতরের যন্ত্রাংশকে ধুলাবালি ও ESD থেকে রক্ষা করে।',
      },
      keySpec: `${W} × ${D} mm vented lid`,
      material: opts.hasRackEars ? 'Powder-coated steel' : 'Matte ABS shell',
      fasteners: 'M3 perimeter screws',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate', 'faceplate'],
      kind: 'top-cover',
      sizeMm: [Math.max(10, W - 4), Math.max(2, Math.min(6, H * 0.08)), Math.max(10, D - 4)],
      offsetMm: [0, H * 0.45, 0],
      explodeVectorMm: [0, Math.max(48, H * 0.55), 0],
      assemblyOrder: nextOrder + 1,
      documented: false,
      qty: 1,
    },
  );

  return {
    deviceId,
    documentedLayout: opts.documentedLayout,
    disclaimer: {
      en: 'Illustrative internal assembly layout based on published hardware specs. Screw positions and PCB routing are generic.',
      bn: 'প্রকাশিত স্পেসিফিকেশনের ওপর ভিত্তি করে উদাহরণস্বরূপ অভ্যন্তরীণ লেআউট। স্ক্রু ও PCB রাউটিং সাধারণীকৃত।',
    },
    sourceSummary: opts.sourceSummary,
    parts,
  };
}

function makeQuiz(idPrefix: string, items: Array<[string, string[], number, string]>): QuizQuestionData[] {
  return items.map(([question, options, correctIndex, explanation], i) => ({
    id: `${idPrefix}-q${i + 1}`,
    question,
    options,
    correctIndex,
    explanation,
  }));
}

interface BatchSpec {
  device: DeviceData;
  sources: ReferenceSource[];
  refVerified: boolean;
  refNotes: string;
  partsTree: DevicePartsTree;
}

const specs: BatchSpec[] = [];

// 1. Generic 8-Port 10/100 Ethernet Hub
{
  const dims = { width: 175, height: 30, depth: 102 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  const ports: PortData[] = [];
  const leds: LedData[] = [];

  // PWR + COL LEDs left
  faces.front.elements.push(
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 14, y: 10, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-col', kind: 'led', portId: 'led-col', x: 14, y: 20, w: 3, h: 3, props: { ledColor: 'amber', ledRole: 'alm', labelText: 'COL' } },
  );
  leds.push(
    { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 14, 10, dims), normal: FACE_NORMAL.front, meaning: 'Solid green when DC power is nominal.', faultMeaning: 'Off indicates failed adapter.' },
    { id: 'led-col', label: 'COL (Collision)', color: 'amber', position: pos3('front', 14, 20, dims), normal: FACE_NORMAL.front, meaning: 'Flashes amber whenever CSMA/CD packet collisions occur on the shared bus.', faultMeaning: 'Rapid amber indicates duplex mismatch or broadcast storm.' },
  );

  for (let i = 0; i < 8; i++) {
    const x = 36 + i * 17.5;
    const pid = `eth${i + 1}`;
    faces.front.elements.push(
      { id: pid, kind: 'port', portId: pid, x, y: 16.5, w: 14.5, h: 12, props: { subtype: 'rj45', labelText: `${i + 1}` } },
      { id: `led-${pid}`, kind: 'led', portId: `led-${pid}`, x, y: 6.5, w: 2.6, h: 2.6, props: { ledColor: 'green', ledRole: 'link', labelText: `L${i + 1}` } },
    );
    ports.push({
      id: pid,
      label: `Port ${i + 1} · 10/100M Shared`,
      type: 'RJ45',
      position: pos3('front', x, 16.5, dims),
      normal: FACE_NORMAL.front,
      speed: ['10M', '100M'],
      medium: 'copper',
      polish: 'N/A',
      role: 'access',
      notes: 'Half-duplex Layer-1 repeater port; all 8 ports share a single collision domain.',
      unverified: true,
    });
    leds.push({
      id: `led-${pid}`,
      label: `LINK ${i + 1}`,
      color: 'green',
      position: pos3('front', x, 6.5, dims),
      normal: FACE_NORMAL.front,
      meaning: 'Solid when connected; flickers on shared bus frames.',
    });
  }
  faces.rear.elements.push(
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 24, y: 15, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '9V DC' } },
  );
  ports.push({
    id: 'dc-in',
    label: 'DC Power Input (9V)',
    type: 'DC',
    position: pos3('rear', 24, 15, dims),
    normal: FACE_NORMAL.rear,
    speed: ['Power'],
    medium: 'power',
    polish: 'N/A',
    role: 'power',
    notes: 'External 9V DC adapter barrel jack.',
    unverified: true,
  });
  faces.left.elements.push({ id: 'vent-l', kind: 'vent', x: 51, y: 15, w: 68, h: 12, props: { ventPattern: 'slots', rows: 1, cols: 10 } });
  faces.right.elements.push({ id: 'vent-r', kind: 'vent', x: 51, y: 15, w: 68, h: 12, props: { ventPattern: 'slots', rows: 1, cols: 10 } });
  faces.top.elements.push({ id: 'label-top', kind: 'label', x: dims.width / 2, y: dims.depth / 2, w: 110, h: 20, props: { labelText: '8-PORT 10/100 HUB' } });
  addFeetAndSticker(faces, dims, 9);

  const device: DeviceData = {
    id: 'generic-hub-8p-100m',
    brand: 'netanatomy-lab',
    model: 'REF-HUB-8P100',
    name: 'Generic 8-Port 10/100 Ethernet Hub',
    category: 'hub-repeater-bridge',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.42,
    powerInput: 'External 9V DC Adapter',
    powerW: 5,
    typicalIspRole: 'Legacy Layer-1 Ethernet Hub (Shared Collision Domain)',
    datasheetNote: 'Reference design: 8× 10BASE-T/100BASE-TX half-duplex ports repeating every frame out all other ports.',
    whatIsIt: 'A generic Layer-1 Ethernet hub reference design that electrically regenerates and floods every incoming bit to all 7 other ports, placing all attached hosts in one shared collision domain.',
    useCases: [
      'Teaching CSMA/CD collisions and why switches replaced hubs',
      'Legacy passive inline traffic tapping in lab training environments',
    ],
    commonFaults: [
      'Excessive COL LED flashing when more than 3–4 hosts transmit simultaneously.',
      'Duplex mismatch if connected to a switch port forced to 100M full-duplex.',
      'No VLAN, MAC learning, or PoE capability — broadcasts flood every port.',
    ],
    unverified: true,
    ports,
    slots: [],
    leds,
    quiz: makeQuiz('generic-hub-8p-100m', [
      ['How many collision domains exist on an 8-port Ethernet hub?', ['1 shared collision domain', '8 separate collision domains', '2 collision domains', '0'], 0, 'A hub operates at Layer 1 and repeats electrical signals to all ports simultaneously.'],
      ['What does the amber COL LED indicate?', ['Normal 1G link', 'CSMA/CD collision detected', 'PoE delivery', 'VLAN trunk active'], 1, 'Simultaneous transmissions cause signal collisions reported by the COL indicator.'],
      ['What modern device replaced hubs in production networks?', ['Layer-2 Ethernet switch', 'Passive splitter', 'Coax tap', 'Repeater'], 0, 'Switches learn MAC addresses and isolate each port into its own collision domain.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout). Illustrates legacy Layer-1 8-port 10/100 hub hardware.',
    sources: [{ title: 'IEEE 802.3 Ethernet Repeater Reference', url: 'https://standards.ieee.org/ieee/802.3/10422/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic 8-port 10/100 hub reference design',
      chassisLabelEn: 'Stamped Steel Base',
      chassisLabelBn: 'স্টিল বেস প্লেট',
      pcbLabelEn: 'Repeater ASIC PCB',
      pcbLabelBn: 'রিপিটার ASIC PCB',
      cpuSpec: '8-port 10/100BASE-TX repeater IC',
      psuLabelEn: '9V DC Regulator Stage',
      psuLabelBn: '৯V DC রেগুলেটর',
      psuSpec: '9V DC input · 5 W max',
    }),
  });
}

// 2. Generic 2-Port Inline Copper Repeater
{
  const dims = { width: 98, height: 26, depth: 62 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#1e293b');
  faces.front.elements.push(
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 24, y: 13, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-in', kind: 'led', portId: 'led-in', x: 48, y: 13, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'link', labelText: 'IN' } },
    { id: 'led-out', kind: 'led', portId: 'led-out', x: 72, y: 13, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'link', labelText: 'OUT' } },
  );
  faces.left.elements.push(
    { id: 'eth-in', kind: 'port', portId: 'eth-in', x: 31, y: 13, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'IN' } },
  );
  faces.right.elements.push(
    { id: 'eth-out', kind: 'port', portId: 'eth-out', x: 31, y: 13, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'OUT' } },
  );
  faces.rear.elements.push(
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 49, y: 13, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '12V DC' } },
  );
  faces.top.elements.push({ id: 'label-top', kind: 'label', x: dims.width / 2, y: dims.depth / 2, w: 72, h: 16, props: { labelText: 'COPPER REPEATER' } });
  addFeetAndSticker(faces, dims, 8);

  const device: DeviceData = {
    id: 'generic-copper-repeater-2p',
    brand: 'netanatomy-lab',
    model: 'REF-RPT-CU2',
    name: 'Generic 2-Port Inline Copper Repeater',
    category: 'hub-repeater-bridge',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'wall',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.18,
    powerInput: 'External 12V DC / Inline PoE Pass-Through',
    powerW: 4,
    typicalIspRole: 'Inline Ethernet Copper Repeater / Extender',
    datasheetNote: 'Generic reference design extending Cat5e/Cat6 runs past the 100 m IEEE 802.3 copper limit.',
    whatIsIt: 'A compact 2-port inline copper repeater that re-times and amplifies Ethernet electrical signals to bridge two 100 m copper segments into a 200 m run.',
    useCases: [
      'Extending CCTV/AP copper drops beyond 100 m in warehouses or long corridors',
      'Layer-1 signal regeneration training model',
    ],
    commonFaults: [
      'Exceeding 100 m on either side of the repeater causes CRC errors and link drops.',
      'High attenuation on CCA (copper-clad aluminum) cable prevents gigabit sync.',
      'Missing moisture protection when placed in outdoor junction boxes.',
    ],
    unverified: true,
    ports: [
      { id: 'eth-in', label: 'IN · 1G RJ45', type: 'RJ45', position: pos3('left', 31, 13, dims), normal: FACE_NORMAL.left, speed: ['10M', '100M', '1G'], medium: 'copper', polish: 'N/A', role: 'uplink', notes: 'Upstream segment input (max 100 m).', unverified: true },
      { id: 'eth-out', label: 'OUT · 1G RJ45', type: 'RJ45', position: pos3('right', 31, 13, dims), normal: FACE_NORMAL.right, speed: ['10M', '100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Regenerated downstream segment (max 100 m).', unverified: true },
      { id: 'dc-in', label: '12V DC Input', type: 'DC', position: pos3('rear', 49, 13, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: 'Local 12V DC supply barrel jack.', unverified: true },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 24, 13, dims), normal: FACE_NORMAL.front, meaning: 'Solid green when powered.' },
      { id: 'led-in', label: 'LINK IN', color: 'green', position: pos3('front', 48, 13, dims), normal: FACE_NORMAL.front, meaning: 'Upstream copper carrier locked.' },
      { id: 'led-out', label: 'LINK OUT', color: 'green', position: pos3('front', 72, 13, dims), normal: FACE_NORMAL.front, meaning: 'Downstream copper carrier locked.' },
    ],
    quiz: makeQuiz('generic-copper-repeater-2p', [
      ['Why is a copper repeater placed at ~100 m on a 180 m Cat6 run?', ['To assign IP addresses', 'To overcome the 100 m IEEE 802.3 attenuation limit', 'To add fiber optics', 'To block ARP'], 1, 'Twisted-pair Ethernet limits passive copper channels to 100 m per segment.'],
      ['Which OSI layer does a pure repeater operate at?', ['Layer 1 (Physical)', 'Layer 2 (Data Link)', 'Layer 3 (Network)', 'Layer 4 (Transport)'], 0, 'Repeaters regenerate signals without inspecting MAC or IP headers.'],
      ['What cable type can cut gigabit repeater reach prematurely?', ['Solid pure copper Cat6', 'Copper-clad aluminum (CCA)', 'Shielded Cat6A', 'OS2 SMF'], 1, 'CCA has higher DC resistance and attenuation than solid bare copper.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 4 },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for a 2-port inline Ethernet copper repeater.',
    sources: [{ title: 'IEEE 802.3 Twisted-Pair Channel Limit Reference', url: 'https://standards.ieee.org/ieee/802.3/10422/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic 2-port inline copper repeater',
      chassisLabelEn: 'Compact ABS Lower Shell',
      chassisLabelBn: 'কমপ্যাক্ট ABS নিচের শেল',
      pcbLabelEn: 'Dual-PHY Retimer PCB',
      pcbLabelBn: 'ডুয়াল-PHY রিটাইমার PCB',
      cpuSpec: 'Dual 1GBASE-T PHY + magnetics',
      psuLabelEn: '12V DC Buck Stage',
      psuLabelBn: '১২V DC বাক স্টেজ',
      psuSpec: '12V DC · 4 W max',
    }),
  });
}

// 3. Generic 2-Port Optical 3R Regenerator
{
  const dims = { width: 110, height: 26, depth: 74 };
  const faces = emptyFaces(dims, 'blackAnodized', '#1e293b');
  faces.front.elements.push(
    { id: 'sfp-rx', kind: 'port', portId: 'sfp-rx', x: 26, y: 13, w: 14, h: 10.5, props: { subtype: 'sfpPlus', labelText: 'FX1' } },
    { id: 'sfp-tx', kind: 'port', portId: 'sfp-tx', x: 46, y: 13, w: 14, h: 10.5, props: { subtype: 'sfpPlus', labelText: 'FX2' } },
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 70, y: 13, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-fx1', kind: 'led', portId: 'led-fx1', x: 80, y: 13, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'link', labelText: 'FX1' } },
    { id: 'led-fx2', kind: 'led', portId: 'led-fx2', x: 90, y: 13, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'link', labelText: 'FX2' } },
    { id: 'led-los', kind: 'led', portId: 'led-los', x: 100, y: 13, w: 3, h: 3, props: { ledColor: 'red', ledRole: 'los', labelText: 'LOS' } },
  );
  faces.rear.elements.push(
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 26, y: 13, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '5V DC' } },
  );
  faces.left.elements.push({ id: 'vent-l', kind: 'vent', x: 37, y: 13, w: 46, h: 10, props: { ventPattern: 'slots', rows: 1, cols: 7 } });
  faces.right.elements.push({ id: 'vent-r', kind: 'vent', x: 37, y: 13, w: 46, h: 10, props: { ventPattern: 'slots', rows: 1, cols: 7 } });
  addFeetAndSticker(faces, dims, 8);

  const device: DeviceData = {
    id: 'generic-optical-regenerator-2p',
    brand: 'netanatomy-lab',
    model: 'REF-OEO-3R',
    name: 'Generic 2-Port Optical 3R Regenerator',
    category: 'hub-repeater-bridge',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'wall',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.24,
    powerInput: 'External 5V/12V DC Adapter',
    powerW: 6,
    typicalIspRole: 'Inline Optical Repeater / O-E-O 3R Regenerator',
    datasheetNote: 'Generic reference design with 2× SFP/SFP+ cages performing Re-amplification, Re-shaping, and Re-timing (3R).',
    whatIsIt: 'An Optical-Electrical-Optical (O-E-O) 3R regenerator that accepts weak optical signals in cage FX1, cleans jitter and noise electronically, and re-transmits at full laser launch power out FX2.',
    useCases: [
      'Extending long-haul metro fiber spans beyond 40–80 km transceiver budgets',
      'Wavelength or connector conversion between CWDM/DWDM/BiDi trunks',
    ],
    commonFaults: [
      'Rx overload if plugged directly into a high-power ZR/80 km optic without an attenuator.',
      'LOS alarm triggered by contaminated LC ferrules or mismatched BiDi Tx/Rx wavelengths.',
      'Rate mismatch when inserting a 1G SFP alongside a 10G SFP+ transceiver.',
    ],
    unverified: true,
    ports: [
      { id: 'dc-in', label: 'DC Power Input', type: 'DC', position: pos3('rear', 26, 13, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: 'Regulated external DC power input.', unverified: true },
    ],
    slots: [
      { id: 'sfp-rx', label: 'FX1 · SFP/SFP+ Optical In/Out', acceptedModuleTypes: ['SFP', 'SFP+'], position: pos3('front', 26, 13, dims), normal: FACE_NORMAL.front, defaultModuleId: 'sfp-plus-10g-lr', notes: 'Primary optical line cage.' },
      { id: 'sfp-tx', label: 'FX2 · SFP/SFP+ Optical In/Out', acceptedModuleTypes: ['SFP', 'SFP+'], position: pos3('front', 46, 13, dims), normal: FACE_NORMAL.front, defaultModuleId: 'sfp-plus-10g-lr', notes: 'Regenerated optical span cage.' },
    ],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 70, 13, dims), normal: FACE_NORMAL.front, meaning: 'Solid green when DC rail is healthy.' },
      { id: 'led-fx1', label: 'FX1', color: 'green', position: pos3('front', 80, 13, dims), normal: FACE_NORMAL.front, meaning: 'Optical carrier locked on FX1.' },
      { id: 'led-fx2', label: 'FX2', color: 'green', position: pos3('front', 90, 13, dims), normal: FACE_NORMAL.front, meaning: 'Optical carrier locked on FX2.' },
      { id: 'led-los', label: 'LOS', color: 'red', position: pos3('front', 100, 13, dims), normal: FACE_NORMAL.front, meaning: 'Loss of optical signal on FX1 or FX2.', faultMeaning: 'Clean ferrules or check upstream laser power.' },
    ],
    quiz: makeQuiz('generic-optical-regenerator-2p', [
      ['What do the 3 R’s in a 3R optical regenerator stand for?', ['Re-route, Re-address, Re-encrypt', 'Re-amplify, Re-shape, Re-time', 'Repeat, Restore, Reset', 'Receive, Reflect, Relay'], 1, '3R O-E-O regeneration cleans dispersion, attenuation, and timing jitter.'],
      ['What hazard occurs if a high-power long-haul optic is connected across a short patch cord?', ['Optical receiver overload', 'VLAN loop', 'PoE short', 'Duplex mismatch'], 0, 'Short spans with high-launch lasers need optical attenuators to protect the Rx photodiode.'],
      ['Which LED turns red on a broken fiber splice feeding FX1?', ['PWR', 'LOS', 'FX2 only', 'SYS'], 1, 'LOS indicates loss of incoming optical signal.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for an O-E-O 3R optical regenerator.',
    sources: [{ title: 'ITU-T G.959.1 Optical Interface Reference', url: 'https://www.itu.int/rec/T-REC-G.959.1', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic 2-port optical 3R regenerator',
      chassisLabelEn: 'Anodized Aluminum Base',
      chassisLabelBn: 'অ্যানোডাইজড অ্যালুমিনিয়াম বেস',
      pcbLabelEn: 'CDR / 3R Retimer PCB',
      pcbLabelBn: 'CDR / 3R রিটাইমার PCB',
      cpuSpec: 'Dual-rate 1G/10G CDR IC',
      psuLabelEn: '5V/12V DC Regulator',
      psuLabelBn: '৫V/১২V DC রেগুলেটর',
      psuSpec: 'DC input · 6 W max',
      hasSfp: true,
    }),
  });
}

// 4. Generic 2-Port L2 Ethernet Bridge
{
  const dims = { width: 124, height: 28, depth: 84 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  faces.front.elements.push(
    { id: 'eth1', kind: 'port', portId: 'eth1', x: 26, y: 15, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'SEG A' } },
    { id: 'eth2', kind: 'port', portId: 'eth2', x: 48, y: 15, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'SEG B' } },
    { id: 'console', kind: 'port', portId: 'console', x: 70, y: 15, w: 10, h: 4.5, props: { subtype: 'usbC', labelText: 'CON' } },
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 92, y: 10, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-sys', kind: 'led', portId: 'led-sys', x: 104, y: 10, w: 3, h: 3, props: { ledColor: 'blue', ledRole: 'sys', labelText: 'SYS' } },
    { id: 'led-a', kind: 'led', portId: 'led-a', x: 92, y: 19, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'link', labelText: 'A' } },
    { id: 'led-b', kind: 'led', portId: 'led-b', x: 104, y: 19, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'link', labelText: 'B' } },
  );
  faces.rear.elements.push(
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 24, y: 14, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '12V DC' } },
  );
  faces.top.elements.push({ id: 'label-top', kind: 'label', x: dims.width / 2, y: dims.depth / 2, w: 78, h: 18, props: { labelText: 'L2 BRIDGE · 2P' } });
  addFeetAndSticker(faces, dims, 8);

  const device: DeviceData = {
    id: 'generic-l2-bridge-2p',
    brand: 'netanatomy-lab',
    model: 'REF-BRG-L2',
    name: 'Generic 2-Port L2 Ethernet Bridge',
    category: 'hub-repeater-bridge',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.28,
    powerInput: 'External 12V DC Adapter',
    powerW: 5,
    typicalIspRole: 'Transparent Layer-2 Bridge (Collision-Domain Separator)',
    datasheetNote: 'Generic reference design learning source MAC addresses to segment Layer-2 traffic into 2 collision domains.',
    whatIsIt: 'A transparent 2-port Layer-2 bridge reference design that builds a MAC forwarding table, keeping local traffic inside Segment A or Segment B while forwarding broadcasts across both.',
    useCases: [
      'Demonstrating how Layer-2 bridges split collision domains vs hubs',
      'Connecting legacy industrial or lab segments transparently with USB-C console monitoring',
    ],
    commonFaults: [
      'Broadcast storms still cross a bridge because it creates only one broadcast domain.',
      'Spanning-tree (STP) loop if two parallel bridges connect the same two segments.',
      'MAC table aging issues when hosts move rapidly across segments.',
    ],
    unverified: true,
    ports: [
      { id: 'eth1', label: 'SEG A · 1G RJ45', type: 'RJ45', position: pos3('front', 26, 15, dims), normal: FACE_NORMAL.front, speed: ['10M', '100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Collision domain A.', unverified: true },
      { id: 'eth2', label: 'SEG B · 1G RJ45', type: 'RJ45', position: pos3('front', 48, 15, dims), normal: FACE_NORMAL.front, speed: ['10M', '100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Collision domain B.', unverified: true },
      { id: 'console', label: 'Console · USB-C', type: 'console', position: pos3('front', 70, 15, dims), normal: FACE_NORMAL.front, speed: ['115200 bps'], medium: 'serial', polish: 'N/A', role: 'console', notes: 'Serial console management port (USB-C).', unverified: true },
      { id: 'dc-in', label: '12V DC Input', type: 'DC', position: pos3('rear', 24, 14, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: 'External 12V DC power adapter.', unverified: true },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 92, 10, dims), normal: FACE_NORMAL.front, meaning: 'Power rail active.' },
      { id: 'led-sys', label: 'SYS', color: 'blue', position: pos3('front', 104, 10, dims), normal: FACE_NORMAL.front, meaning: 'Bridge learning engine running.' },
      { id: 'led-a', label: 'SEG A', color: 'green', position: pos3('front', 92, 19, dims), normal: FACE_NORMAL.front, meaning: 'Segment A link active.' },
      { id: 'led-b', label: 'SEG B', color: 'green', position: pos3('front', 104, 19, dims), normal: FACE_NORMAL.front, meaning: 'Segment B link active.' },
    ],
    quiz: makeQuiz('generic-l2-bridge-2p', [
      ['How many collision domains and broadcast domains does a 2-port L2 bridge create?', ['2 collision, 1 broadcast', '1 collision, 2 broadcast', '2 collision, 2 broadcast', '1 collision, 1 broadcast'], 0, 'Bridges separate collision domains per port but forward broadcasts across all ports.'],
      ['What address does a bridge inspect to decide whether to filter or forward a frame?', ['IPv4 address', 'Destination MAC address', 'TCP port', 'DNS name'], 1, 'Layer-2 forwarding tables map MAC addresses to bridge ports.'],
      ['Which protocol prevents loops when two bridges link the same segments?', ['BGP', 'OSPF', 'STP (Spanning Tree)', 'DHCP'], 2, 'STP blocks redundant Layer-2 paths to eliminate broadcast loops.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for a 2-port Layer-2 Ethernet bridge.',
    sources: [{ title: 'IEEE 802.1D MAC Bridging Reference', url: 'https://standards.ieee.org/ieee/802.1D/2122/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic 2-port L2 Ethernet bridge',
      chassisLabelEn: 'Powder-Coated Base',
      chassisLabelBn: 'পাউডার-কোটেড বেস',
      pcbLabelEn: 'L2 Bridge PCB',
      pcbLabelBn: 'L2 ব্রিজ PCB',
      cpuSpec: 'Embedded L2 bridging SoC',
      psuLabelEn: '12V DC Regulator',
      psuLabelBn: '১২V DC রেগুলেটর',
      psuSpec: '12V DC · 5 W max',
    }),
  });
}

// 5. Generic Residential/SME Gigabit Gateway
{
  const dims = { width: 200, height: 36, depth: 132 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#1e293b');
  const ports: PortData[] = [];
  const leds: LedData[] = [];

  const ledSpecs: Array<[string, string, LedData['color'], 'pwr' | 'pon' | 'los' | 'usr' | 'alm' | 'link' | 'wlan' | 'sys']> = [
    ['led-pwr', 'PWR', 'green', 'pwr'],
    ['led-inet', 'INET', 'green', 'sys'],
    ['led-wlan', 'WIFI', 'blue', 'wlan'],
    ['led-lan', 'LAN', 'green', 'link'],
  ];
  ledSpecs.forEach(([id, label, color, role], idx) => {
    const x = 40 + idx * 18;
    faces.front.elements.push({ id, kind: 'led', portId: id, x, y: 18, w: 3.2, h: 3.2, props: { ledColor: color, ledRole: role, labelText: label } });
    leds.push({ id, label, color, position: pos3('front', x, 18, dims), normal: FACE_NORMAL.front, meaning: `${label} indicator.` });
  });

  // Rear: 2 dark antennas, WAN, 4 LAN, USB-A, DC
  faces.rear.elements.push(
    { id: 'ant-l', kind: 'antenna', x: 14, y: 18, w: 11, h: 12, props: { lengthMM: 135, angleDeg: 14, antennaColor: 'dark', labelText: 'ANT1' } },
    { id: 'ant-r', kind: 'antenna', x: 186, y: 18, w: 11, h: 12, props: { lengthMM: 135, angleDeg: 14, antennaColor: 'dark', labelText: 'ANT2' } },
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 34, y: 18, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '12V' } },
    { id: 'usb1', kind: 'port', portId: 'usb1', x: 56, y: 18, w: 14, h: 7, props: { subtype: 'usbA', labelText: 'USB 3.0' } },
    { id: 'wan', kind: 'port', portId: 'wan', x: 80, y: 18, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'WAN' } },
  );
  ports.push(
    { id: 'dc-in', label: '12V DC Input', type: 'DC', position: pos3('rear', 34, 18, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: '12V DC barrel adapter.', unverified: true },
    { id: 'usb1', label: 'USB 3.0 Type-A', type: 'USB', position: pos3('rear', 56, 18, dims), normal: FACE_NORMAL.rear, speed: ['5G'], medium: 'usb', polish: 'N/A', role: 'usb', notes: '4G/5G failover dongle or local storage.', unverified: true },
    { id: 'wan', label: 'WAN · 1G RJ45', type: 'RJ45', position: pos3('rear', 80, 18, dims), normal: FACE_NORMAL.rear, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'uplink', notes: 'ISP PPPoE/DHCP Ethernet WAN uplink.', unverified: true },
  );
  for (let i = 0; i < 4; i++) {
    const x = 104 + i * 18;
    const pid = `lan${i + 1}`;
    faces.rear.elements.push({ id: pid, kind: 'port', portId: pid, x, y: 18, w: 15, h: 12, props: { subtype: 'rj45', labelText: `L${i + 1}` } });
    ports.push({ id: pid, label: `LAN ${i + 1} · 1G RJ45`, type: 'RJ45', position: pos3('rear', x, 18, dims), normal: FACE_NORMAL.rear, speed: ['10M', '100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Switched gigabit LAN access port.', unverified: true });
  }
  faces.top.elements.push({ id: 'vent-t', kind: 'vent', x: 100, y: 66, w: 130, h: 48, props: { ventPattern: 'slots', rows: 2, cols: 12 } });
  addFeetAndSticker(faces, dims, 10);

  const device: DeviceData = {
    id: 'generic-sme-gateway',
    brand: 'netanatomy-lab',
    model: 'REF-GW-SME',
    name: 'Generic Residential / SME Gigabit Gateway',
    category: 'router',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.45,
    powerInput: 'External 12V DC 1.5A Adapter',
    powerW: 15,
    typicalIspRole: 'Residential / SME Edge Gateway (NAT + DHCP + Wi-Fi)',
    datasheetNote: 'Generic reference gateway: 1× GE WAN, 4× GE LAN, 1× USB 3.0, dual external dipole antennas.',
    whatIsIt: 'A standard residential and small-office broadband gateway combining NAT routing, DHCP, basic stateful firewalling, 4-port gigabit switching, and dual-band Wi-Fi.',
    useCases: [
      'Home or small office broadband CPE behind an SFU ONU or cable/DSL modem',
      'PPPoE client terminating subscriber IPv4/IPv6 sessions with NAT',
    ],
    commonFaults: [
      'Double-NAT issues when plugged behind an ISP router ONU already performing NAT.',
      'Overheating inside closed cabinets without top vent clearance.',
      'Incorrect PPPoE MTU (>1492) causing web pages to stall while ping works.',
    ],
    unverified: true,
    ports,
    slots: [],
    leds,
    quiz: makeQuiz('generic-sme-gateway', [
      ['What problem occurs when a gateway runs NAT behind another NAT router?', ['Double NAT breaking inbound port-forwards/gaming', 'Zero Wi-Fi range', '100M copper fallback', 'LOS alarm'], 0, 'Two consecutive NAT layers prevent straightforward inbound session mapping.'],
      ['What MTU is typical for standard PPPoE over Ethernet?', ['1500 bytes', '1492 bytes', '9000 bytes', '576 bytes'], 1, 'PPPoE adds an 8-byte header inside the 1500-byte Ethernet payload.'],
      ['Which port connects to the upstream ISP bridge ONU?', ['LAN 1', 'USB 3.0', 'WAN', 'DC'], 2, 'The WAN port faces the untrusted ISP uplink and terminates PPPoE/DHCP.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 6 },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for a residential/SME gigabit gateway.',
    sources: [{ title: 'Residential Gateway Architecture Reference', url: 'https://www.broadband-forum.org/technical/download/TR-181.pdf', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic residential/SME gigabit gateway',
      chassisLabelEn: 'Vented ABS Lower Base',
      chassisLabelBn: 'ABS নিচের শেল',
      pcbLabelEn: 'Gateway Router + Wi-Fi PCB',
      pcbLabelBn: 'গেটওয়ে রাউটার PCB',
      cpuSpec: 'Dual-core NAT SoC + Wi-Fi radio',
      psuLabelEn: '12V DC Regulator',
      psuLabelBn: '১২V DC রেগুলেটর',
      psuSpec: '12V DC 1.5A · 15 W max',
      hasAntenna: true,
    }),
  });
}

// 6. Fortinet FortiGate 60F (VERIFIED datasheet specs)
{
  const dims = { width: 216, height: 38.5, depth: 160 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#e5e7eb');
  const ports: PortData[] = [];
  const leds: LedData[] = [];

  // Front LEDs (PWR, STATUS, HA, ALARM)
  const fLeds: Array<[string, string, LedData['color'], 'pwr' | 'pon' | 'los' | 'usr' | 'alm' | 'link' | 'wlan' | 'sys']> = [
    ['led-pwr', 'PWR', 'green', 'pwr'],
    ['led-status', 'STATUS', 'green', 'sys'],
    ['led-ha', 'HA', 'green', 'usr'],
    ['led-alarm', 'ALARM', 'red', 'alm'],
  ];
  fLeds.forEach(([id, label, color, role], idx) => {
    const x = 34 + idx * 24;
    faces.front.elements.push({ id, kind: 'led', portId: id, x, y: 19, w: 3, h: 3, props: { ledColor: color, ledRole: role, labelText: label } });
    leds.push({ id, label, color, position: pos3('front', x, 19, dims), normal: FACE_NORMAL.front, meaning: `${label} indicator per Fortinet FortiGate 60F quick start.` });
  });
  faces.front.elements.push(
    { id: 'fg-label', kind: 'label', x: 160, y: 19, w: 80, h: 12, props: { labelText: 'FORTIGATE 60F' } },
  );

  // Rear: DC, USB-A, Console RJ45, DMZ, WAN1, WAN2, A, B, Internal 1-5 (10× GE RJ45 total)
  faces.rear.elements.push(
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 14, y: 20, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '12V' } },
    { id: 'usb1', kind: 'port', portId: 'usb1', x: 29, y: 20, w: 13.5, h: 6.5, props: { subtype: 'usbA', labelText: 'USB' } },
    { id: 'console', kind: 'port', portId: 'console', x: 46, y: 20, w: 14.5, h: 12, props: { subtype: 'console-rj45', labelText: 'CON' } },
  );
  ports.push(
    { id: 'dc-in', label: '12V DC Power (3A)', type: 'DC', position: pos3('rear', 14, 20, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: 'External 12V DC 3A adapter (12.43–17.0 W avg, 18.5 W max).' },
    { id: 'usb1', label: 'USB-A Management/Modem', type: 'USB', position: pos3('rear', 29, 20, dims), normal: FACE_NORMAL.rear, speed: ['480M'], medium: 'usb', polish: 'N/A', role: 'usb', notes: 'USB port for config backup or 3G/4G WAN backup.' },
    { id: 'console', label: 'CONSOLE · RJ45 Serial', type: 'console', position: pos3('rear', 46, 20, dims), normal: FACE_NORMAL.rear, speed: ['9600 bps'], medium: 'serial', polish: 'N/A', role: 'console', notes: 'RS-232 serial console port (9600 8N1).' },
  );

  const fgPorts: Array<[string, string, PortData['role'], number]> = [
    ['dmz', 'DMZ', 'access', 66],
    ['wan1', 'WAN1', 'uplink', 82],
    ['wan2', 'WAN2', 'uplink', 98],
    ['fortilink-a', 'A (FortiLink)', 'uplink', 114],
    ['fortilink-b', 'B (FortiLink)', 'uplink', 130],
    ['internal1', '1', 'access', 146],
    ['internal2', '2', 'access', 162],
    ['internal3', '3', 'access', 178],
    ['internal4', '4', 'access', 194],
    ['internal5', '5', 'access', 208],
  ];
  for (const [id, label, role, x] of fgPorts) {
    faces.rear.elements.push({ id, kind: 'port', portId: id, x, y: 20, w: 14, h: 11.5, props: { subtype: 'rj45', labelText: label.split(' ')[0] } });
    ports.push({
      id,
      label: `${label} · 1G RJ45`,
      type: 'RJ45',
      position: pos3('rear', x, 20, dims),
      normal: FACE_NORMAL.rear,
      speed: ['10M', '100M', '1G'],
      medium: 'copper',
      polish: 'N/A',
      role,
      notes: `FortiGate 60F gigabit Ethernet interface (${label}).`,
    });
  }
  faces.left.elements.push({ id: 'vent-l', kind: 'vent', x: 80, y: 19, w: 100, h: 14, props: { ventPattern: 'slots', rows: 1, cols: 14 } });
  faces.right.elements.push({ id: 'vent-r', kind: 'vent', x: 80, y: 19, w: 100, h: 14, props: { ventPattern: 'slots', rows: 1, cols: 14 } });
  addFeetAndSticker(faces, dims, 10);

  const device: DeviceData = {
    id: 'fortinet-fortigate-60f',
    brand: 'fortinet',
    model: 'FortiGate 60F',
    name: 'Fortinet FortiGate 60F',
    category: 'firewall',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 1.01,
    powerInput: 'External 12V DC 3A (100–240V AC Adapter)',
    powerW: 18.5,
    typicalIspRole: 'Branch / Enterprise Next-Generation Firewall (NGFW) & SD-WAN Edge',
    datasheetNote: '216 × 38.5 × 160 mm, 1.01 kg, 10× GE RJ45 (WAN1/WAN2, DMZ, A/B FortiLink, Internal 1–5), 1× USB, 1× RJ45 Console, fanless chassis, 18.5 W max.',
    whatIsIt: 'A compact fanless desktop Next-Generation Firewall powered by Fortinet SoC4 security ASIC, featuring 10 Gigabit RJ45 ports for dual-WAN SD-WAN failover, DMZ isolation, FortiLink switch control, and internal LAN.',
    useCases: [
      'Corporate bank/branch WAN firewall terminating ISP fiber/copper handoffs with IPsec VPN',
      'Dual-WAN SD-WAN appliance balancing primary and backup ISP circuits',
      'DMZ segmentation for public-facing mail or web servers',
    ],
    commonFaults: [
      'Forgetting an outbound NAT policy rule prevents LAN subnets from reaching WAN1/WAN2.',
      'Plugging an unshielded passive PoE cable into non-PoE RJ45 ports damages the PHY.',
      'Console appears blank if terminal baud rate is set to 115200 instead of FortiOS default 9600.',
    ],
    unverified: false,
    ports,
    slots: [],
    leds,
    quiz: makeQuiz('fortinet-fortigate-60f', [
      ['How many GE RJ45 Ethernet ports are on the FortiGate 60F rear panel?', ['5', '8', '10', '16'], 2, 'FortiGate 60F provides 10× GE RJ45: WAN1, WAN2, DMZ, A/B FortiLink, and Internal 1–5.'],
      ['What is the default serial console baud rate for FortiGate 60F?', ['9600 bps', '19200 bps', '38400 bps', '115200 bps'], 0, 'FortiOS serial consoles default to 9600 8N1.'],
      ['Which ports are pre-designated for managing downstream switches via FortiLink?', ['WAN1 & WAN2', 'A & B', 'DMZ & Console', 'USB'], 1, 'Ports A and B are labeled as FortiLink switch-controller ports.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (216 × 38.5 × 160 mm), weight (1.01 kg), port counts (10× GE RJ45, 1× USB, 1× Console), and power (18.5 W max) match Fortinet FortiGate 60F datasheet. Minor vent pitch illustrative.',
    sources: [{ title: 'Fortinet FortiGate / FortiWiFi 60F Series Datasheet', url: 'https://www.fortinet.com/content/dam/fortinet/assets/data-sheets/fortigate-fortiwifi-60f-series.pdf', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Fortinet FortiGate 60F datasheet (SoC4, 10× GE RJ45, fanless 18.5 W)',
      chassisLabelEn: 'Fanless Metal Lower Tray',
      chassisLabelBn: 'ফ্যানলেস মেটাল বেস ট্রে',
      pcbLabelEn: 'FortiSoC4 Mainboard PCB',
      pcbLabelBn: 'FortiSoC4 মেইনবোর্ড PCB',
      cpuSpec: 'Fortinet SoC4 ASIC · fanless',
      psuLabelEn: '12V DC Power Input Stage',
      psuLabelBn: '১২V DC পাওয়ার স্টেজ',
      psuSpec: '12V DC 3A · 18.5 W max',
    }),
  });
}

// 7. Huawei ME60-X8 (VERIFIED datasheet specs — 14U modular BRAS/BNG)
{
  const dims = { width: 442, height: 620, depth: 650, rackUnits: 14 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#cbd5e1');
  const ports: PortData[] = [];
  const leds: LedData[] = [];
  const cardSlots: NonNullable<DeviceData['cardSlots']> = [];

  // Top header zone: LCD + Fan Tray + Alarms
  faces.front.elements.push(
    { id: 'me60-lcd', kind: 'lcd', x: 96, y: 42, w: 120, h: 34, props: { hasLcd: true, lcdLines: ['ME60-X8 BNG', 'TEMP 36C · OK'], labelText: 'LCD' } },
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 186, y: 34, w: 5, h: 5, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-run', kind: 'led', portId: 'led-run', x: 206, y: 34, w: 5, h: 5, props: { ledColor: 'green', ledRole: 'sys', labelText: 'RUN' } },
    { id: 'led-alm', kind: 'led', portId: 'led-alm', x: 226, y: 34, w: 5, h: 5, props: { ledColor: 'red', ledRole: 'alm', labelText: 'ALM' } },
    { id: 'mgmt-eth', kind: 'port', portId: 'mgmt-eth', x: 290, y: 42, w: 16, h: 13, props: { subtype: 'rj45', labelText: 'MGMT' } },
    { id: 'con-rj45', kind: 'port', portId: 'con-rj45', x: 318, y: 42, w: 16, h: 13, props: { subtype: 'console-rj45', labelText: 'CON' } },
  );
  ports.push(
    { id: 'mgmt-eth', label: 'MGMT · 1G RJ45', type: 'mgmt', position: pos3('front', 290, 42, dims), normal: FACE_NORMAL.front, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'mgmt', notes: 'Out-of-band management interface on active SRU.' },
    { id: 'con-rj45', label: 'CONSOLE · RJ45 Serial', type: 'console', position: pos3('front', 318, 42, dims), normal: FACE_NORMAL.front, speed: ['9600 bps'], medium: 'serial', polish: 'N/A', role: 'console', notes: 'RS-232 serial console port.' },
  );
  leds.push(
    { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 186, 34, dims), normal: FACE_NORMAL.front, meaning: 'Redundant -48V DC power modules healthy.' },
    { id: 'led-run', label: 'RUN', color: 'green', position: pos3('front', 206, 34, dims), normal: FACE_NORMAL.front, meaning: 'System control plane running normally.' },
    { id: 'led-alm', label: 'ALM', color: 'red', position: pos3('front', 226, 34, dims), normal: FACE_NORMAL.front, meaning: 'Major/critical chassis fault alarm.' },
  );

  // 11 vertical modular slots: 4× LPU (left), 2× SRU + 1× SFU (center), 4× LPU (right)
  const slotX = [42, 78, 114, 150, 186, 222, 258, 294, 330, 366, 402];
  const slotDefs: Array<{ id: string; label: string; kind: 'line-card-slot' | 'blank-panel'; cardCode: string; accepted: string[] }> = [
    { id: 'lpu-1', label: 'LPU Slot 1', kind: 'line-card-slot', cardCode: 'LPU-1', accepted: ['LPU', 'BSUF'] },
    { id: 'lpu-2', label: 'LPU Slot 2', kind: 'line-card-slot', cardCode: 'LPU-2', accepted: ['LPU', 'BSUF'] },
    { id: 'lpu-3', label: 'LPU Slot 3', kind: 'line-card-slot', cardCode: 'LPU-3', accepted: ['LPU', 'BSUF'] },
    { id: 'lpu-4', label: 'LPU Slot 4', kind: 'blank-panel', cardCode: 'BLANK-4', accepted: ['LPU', 'BSUF'] },
    { id: 'sru-9', label: 'SRU Slot 9', kind: 'line-card-slot', cardCode: 'SRUA', accepted: ['SRU'] },
    { id: 'sfu-11', label: 'SFU Slot 11', kind: 'line-card-slot', cardCode: 'SFU', accepted: ['SFU'] },
    { id: 'sru-10', label: 'SRU Slot 10', kind: 'line-card-slot', cardCode: 'SRUB', accepted: ['SRU'] },
    { id: 'lpu-5', label: 'LPU Slot 5', kind: 'line-card-slot', cardCode: 'LPU-5', accepted: ['LPU', 'BSUF'] },
    { id: 'lpu-6', label: 'LPU Slot 6', kind: 'line-card-slot', cardCode: 'LPU-6', accepted: ['LPU', 'BSUF'] },
    { id: 'lpu-7', label: 'LPU Slot 7', kind: 'blank-panel', cardCode: 'BLANK-7', accepted: ['LPU', 'BSUF'] },
    { id: 'lpu-8', label: 'LPU Slot 8', kind: 'blank-panel', cardCode: 'BLANK-8', accepted: ['LPU', 'BSUF'] },
  ];

  slotDefs.forEach((s, idx) => {
    const x = slotX[idx];
    const y = 308;
    const w = 31;
    const h = 415;
    faces.front.elements.push(
      s.kind === 'blank-panel'
        ? { id: s.id, kind: 'blank-panel', x, y, w, h, props: { orientation: 'vertical', isBlank: true, labelText: s.cardCode } }
        : { id: s.id, kind: 'line-card-slot', x, y, w, h, props: { orientation: 'vertical', cardCode: s.cardCode, labelText: s.cardCode } },
    );
    cardSlots.push({
      id: s.id,
      label: s.label,
      acceptedCardTypes: s.accepted,
      position: pos3('front', x, y, dims),
      sizeMm: [w, h, 380],
      installedCardId: s.kind === 'blank-panel' ? undefined : s.cardCode,
      notes: s.kind === 'blank-panel' ? 'Empty slot fitted with blank filler panel for airflow integrity.' : `Active ${s.cardCode} modular board.`,
    });
  });

  // Bottom zone: Dual redundant -48V DC power bays
  faces.front.elements.push(
    { id: 'psu-bay-ab', kind: 'psu-bay', x: 140, y: 568, w: 196, h: 66, props: { psuType: 'dual-ac-dc', labelText: 'PSU A/B -48V' } },
    { id: 'psu-bay-cd', kind: 'psu-bay', x: 344, y: 568, w: 164, h: 66, props: { psuType: 'dc-48v', labelText: 'PSU C/D -48V' } },
    { id: 'gnd-stud', kind: 'groundStud', x: 40, y: 568, w: 12, h: 12, props: { labelText: 'GND' } },
  );

  // Rear cooling fan trays
  faces.rear.elements.push(
    { id: 'fan-tray-1', kind: 'fan', x: 132, y: 240, w: 110, h: 110, props: { diameterMM: 108, bladeCount: 7, labelText: 'FAN 1' } },
    { id: 'fan-tray-2', kind: 'fan', x: 310, y: 240, w: 110, h: 110, props: { diameterMM: 108, bladeCount: 7, labelText: 'FAN 2' } },
    { id: 'vent-rear', kind: 'vent', x: 221, y: 460, w: 320, h: 130, props: { ventPattern: 'honeycomb', rows: 4, cols: 12 } },
  );
  faces.left.elements.push({ id: 'vent-l', kind: 'vent', x: 325, y: 310, w: 420, h: 360, props: { ventPattern: 'honeycomb', rows: 6, cols: 12 } });
  faces.right.elements.push({ id: 'vent-r', kind: 'vent', x: 325, y: 310, w: 420, h: 360, props: { ventPattern: 'honeycomb', rows: 6, cols: 12 } });
  addRackEars(faces, dims);

  const device: DeviceData = {
    id: 'huawei-me60-x8',
    brand: 'huawei',
    model: 'ME60-X8',
    name: 'Huawei ME60-X8 (BRAS/BNG)',
    category: 'bras',
    formFactor: 'rack',
    ruSize: '14U',
    railType: 'rack',
    powerSource: 'DC -48V',
    dimensionsMM: dims,
    weightKg: 43.2,
    powerInput: '2+2 Redundant -48V DC Power Modules',
    powerW: 2340,
    typicalIspRole: 'Carrier BRAS / BNG Chassis (PPPoE / IPoE Subscriber Termination)',
    datasheetNote: '442 × 620 × 650 mm (14U), empty chassis ~43.2 kg, 11 vertical slots (8× LPU + 2× SRU + 1× SFU), 2+2 redundant -48V DC power.',
    whatIsIt: 'A 14U modular multi-service control gateway (BRAS/BNG) chassis hosting 8 line-processing unit (LPU) slots, dual active/standby SRU control boards, a switch fabric unit (SFU), and redundant -48V DC power shelves.',
    useCases: [
      'Terminating tens of thousands of PPPoE/IPoE FTTH subscribers with RADIUS AAA accounting',
      'Nationwide/tier-1 ISP BNG aggregation upstream of OLTs',
      'Carrier-grade QoS policing, HQoS shaping, and CGNAT edge',
    ],
    commonFaults: [
      'Removing blank filler panels leaves open vertical slots, disrupting chassis cooling airflow.',
      'Single-feed -48V DC breaker trips cause PSU redundancy alarms on the LCD/ALM LED.',
      'SRU active/standby mismatch during hitless ISSU software upgrades.',
    ],
    unverified: false,
    ports,
    slots: [],
    cardSlots,
    leds,
    quiz: makeQuiz('huawei-me60-x8', [
      ['How many total vertical card slots does the Huawei ME60-X8 provide?', ['4', '8', '11 (8 LPU + 2 SRU + 1 SFU)', '16'], 2, 'The ME60-X8 uses 8 LPU slots, 2 SRU control slots, and 1 SFU switch-fabric slot.'],
      ['Why must unused LPU slots be covered with blank filler panels?', ['Decoration', 'To preserve forced-air cooling pressure across populated cards', 'To block Wi-Fi', 'To lower voltage'], 1, 'Open slots short-circuit airflow so active line cards overheat.'],
      ['What power feed type is standard on carrier ME60-X8 deployments?', ['-48V DC (2+2 redundant)', '12V DC barrel', 'PoE+', 'USB-C'], 0, 'Telecom CO racks feed dual redundant -48V DC battery plants into carrier BNG chassis.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Chassis dims (442 × 620 × 650 mm, 14U), empty weight (43.2 kg), 11-slot topology (8× LPU, 2× SRU, 1× SFU), and -48V DC power match Huawei ME60 hardware description.',
    sources: [{ title: 'Huawei ME60 Hardware Description (ME60-X8)', url: 'https://support.huawei.com/enterprise/en/doc/EDOC1100064352', retrievedAt: TODAY, sourceType: 'installation-manual' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: true,
      sourceSummary: 'Huawei ME60-X8 hardware description (14U, 8× LPU, 2× SRU, 1× SFU, -48V DC)',
      chassisLabelEn: '14U Subrack Frame & Backplane',
      chassisLabelBn: '14U সাবর‍্যাক ফ্রেম ও ব্যাকপ্লেন',
      pcbLabelEn: 'High-Speed Passive Backplane',
      pcbLabelBn: 'হাই-স্পিড প্যাসিভ ব্যাকপ্লেন',
      cpuSpec: 'Dual SRU + SFU + 8× LPU slots',
      psuLabelEn: '2+2 Redundant -48V DC Shelves',
      psuLabelBn: '২+২ রিডানডেন্ট -৪৮V DC শেলফ',
      psuSpec: '-48V DC · ~2340 W typical max',
      hasFans: true,
      hasRackEars: true,
      hasSfp: true,
      isModular: true,
    }),
  });
}

// 8. TP-Link Omada OC200 (VERIFIED datasheet specs)
{
  const dims = { width: 100, height: 25, depth: 98 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#111827');
  faces.front.elements.push(
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 16, y: 12.5, w: 3, h: 3, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-cloud', kind: 'led', portId: 'led-cloud', x: 30, y: 12.5, w: 3, h: 3, props: { ledColor: 'blue', ledRole: 'sys', labelText: 'CLOUD' } },
    { id: 'eth1', kind: 'port', portId: 'eth1', x: 52, y: 12.5, w: 14.5, h: 11.5, props: { subtype: 'rj45', labelText: 'ETH1 PoE' } },
    { id: 'eth2', kind: 'port', portId: 'eth2', x: 70, y: 12.5, w: 14.5, h: 11.5, props: { subtype: 'rj45', labelText: 'ETH2' } },
    { id: 'usb1', kind: 'port', portId: 'usb1', x: 88, y: 12.5, w: 13, h: 6.2, props: { subtype: 'usbA', labelText: 'USB 2.0' } },
  );
  faces.rear.elements.push(
    { id: 'micro-usb', kind: 'port', portId: 'micro-usb', x: 30, y: 12.5, w: 9.5, h: 4.2, props: { subtype: 'usbC', labelText: '5V IN' } },
    { id: 'rst-btn', kind: 'button', x: 52, y: 12.5, w: 4, h: 4, props: { buttonStyle: 'recessed-pinhole', labelText: 'RST' } },
  );
  faces.top.elements.push({ id: 'label-top', kind: 'label', x: dims.width / 2, y: dims.depth / 2, w: 68, h: 16, props: { labelText: 'OMADA OC200' } });
  addFeetAndSticker(faces, dims, 8);

  const device: DeviceData = {
    id: 'tp-link-omada-oc200',
    brand: 'tp-link',
    model: 'Omada OC200',
    name: 'TP-Link Omada OC200 (WLC)',
    category: 'wlc',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'PoE',
    dimensionsMM: dims,
    weightKg: 0.25,
    powerInput: '802.3af/at PoE (ETH1) or 5V/1A USB',
    powerW: 11.3,
    typicalIspRole: 'Hardware Wireless LAN Controller (WLC) for Managed APs',
    datasheetNote: '100 × 25 × 98 mm, 2× 10/100 RJ45 (PoE-in on ETH1), 1× USB 2.0 Type-A (backup), 5V/1A USB backup power, 11.3 W max w/ USB.',
    whatIsIt: 'A compact metal-cased hardware wireless controller (WLC) providing centralized provisioning, roaming, captive portal, and firmware orchestration for up to 100 Omada EAP access points.',
    useCases: [
      'Centralized Wi-Fi controller for hotels, campuses, cafes, and managed ISP hotspots',
      'Zero-touch provisioning and fast roaming (802.11k/v/r) across multi-floor APs',
    ],
    commonFaults: [
      'Connecting a non-PoE switch port without supplying 5V USB power leaves the controller dead.',
      'Controller unreachable across VLANs without DHCP Option 138 or inform URL.',
      'Database corruption after abrupt power cuts without USB autobackup drive installed.',
    ],
    unverified: false,
    ports: [
      { id: 'eth1', label: 'ETH1 · 10/100 PoE In', type: 'RJ45', position: pos3('front', 52, 12.5, dims), normal: FACE_NORMAL.front, speed: ['10M', '100M'], medium: 'copper', polish: 'N/A', poe: 'af', role: 'uplink', notes: 'Accepts IEEE 802.3af/at PoE power.' },
      { id: 'eth2', label: 'ETH2 · 10/100 RJ45', type: 'RJ45', position: pos3('front', 70, 12.5, dims), normal: FACE_NORMAL.front, speed: ['10M', '100M'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Secondary Ethernet port.' },
      { id: 'usb1', label: 'USB 2.0 Type-A', type: 'USB', position: pos3('front', 88, 12.5, dims), normal: FACE_NORMAL.front, speed: ['480M'], medium: 'usb', polish: 'N/A', role: 'usb', notes: 'Automatic backup storage port.' },
      { id: 'micro-usb', label: '5V/1A USB Power', type: 'DC', position: pos3('rear', 30, 12.5, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: 'Alternative 5V/1A Micro-USB power inlet (drawn as compact recessed USB shell).' },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 16, 12.5, dims), normal: FACE_NORMAL.front, meaning: 'Solid green when powered via PoE or 5V USB.' },
      { id: 'led-cloud', label: 'CLOUD', color: 'blue', position: pos3('front', 30, 12.5, dims), normal: FACE_NORMAL.front, meaning: 'Blinking/solid when cloud management link is active.' },
    ],
    quiz: makeQuiz('tp-link-omada-oc200', [
      ['Which Ethernet port on the Omada OC200 accepts 802.3af PoE power?', ['ETH1', 'ETH2', 'USB 2.0', 'Reset'], 0, 'ETH1 is the PoE-in uplink port.'],
      ['What is the maximum power draw when powering a USB backup device?', ['2.1 W', '4.3 W', '11.3 W', '65 W'], 2, 'Datasheet rates 11.3 W max with USB load via PoE (4.3 W without).'],
      ['What is the primary role of a WLC in an ISP campus Wi-Fi deployment?', ['Optic splicing', 'Centralized AP provisioning & roaming control', 'Coax splitting', 'AC/DC conversion'], 1, 'A WLC manages SSIDs, VLANs, firmware, and roaming across many APs.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (100 × 25 × 98 mm), ports (2× 10/100 RJ45, USB 2.0, Micro-USB power), and 11.3 W max power match TP-Link OC200 product page.',
    sources: [{ title: 'TP-Link Omada OC200 Product Page', url: 'https://www.tp-link.com/en/business-networking/omada-sdn-controller/oc200/', retrievedAt: TODAY, sourceType: 'product-page' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'TP-Link Omada OC200 specs (100 × 25 × 98 mm, PoE 802.3af/at)',
      chassisLabelEn: 'Metal Compact Base',
      chassisLabelBn: 'মেটাল কমপ্যাক্ট বেস',
      pcbLabelEn: 'Controller SoC PCB',
      pcbLabelBn: 'কন্ট্রোলার SoC PCB',
      cpuSpec: 'Dual-core ARM controller SoC',
      psuLabelEn: 'PoE PD / 5V Power Stage',
      psuLabelBn: 'PoE PD / ৫V পাওয়ার স্টেজ',
      psuSpec: '802.3af/at PoE · 11.3 W max',
    }),
  });
}

// 9. F5 BIG-IP rSeries r2600 (VERIFIED datasheet specs)
{
  const dims = { width: 434, height: 43.7, depth: 429, rackUnits: 1 };
  const faces = emptyFaces(dims, 'brushedAluminium', '#cbd5e1');
  const ports: PortData[] = [];
  const leds: LedData[] = [];

  // Front: LCD, LEDs, USB 3.0, Console, Mgmt, 4× 10G RJ45, 4× 25G SFP28
  faces.front.elements.push(
    { id: 'f5-lcd', kind: 'lcd', x: 56, y: 22, w: 68, h: 22, props: { hasLcd: true, lcdLines: ['BIG-IP r2600', 'ACTIVE · 100%'], labelText: 'LCD' } },
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 106, y: 15, w: 3.2, h: 3.2, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-status', kind: 'led', portId: 'led-status', x: 106, y: 28, w: 3.2, h: 3.2, props: { ledColor: 'green', ledRole: 'sys', labelText: 'SYS' } },
    { id: 'led-alm', kind: 'led', portId: 'led-alm', x: 120, y: 22, w: 3.2, h: 3.2, props: { ledColor: 'amber', ledRole: 'alm', labelText: 'ALM' } },
    { id: 'usb1', kind: 'port', portId: 'usb1', x: 146, y: 22, w: 14, h: 7, props: { subtype: 'usbA', labelText: 'USB 3.0' } },
    { id: 'console', kind: 'port', portId: 'console', x: 170, y: 22, w: 15, h: 12, props: { subtype: 'console-rj45', labelText: 'CON' } },
    { id: 'mgmt', kind: 'port', portId: 'mgmt', x: 194, y: 22, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'MGMT' } },
  );
  ports.push(
    { id: 'usb1', label: 'USB 3.0 Type-A', type: 'USB', position: pos3('front', 146, 22, dims), normal: FACE_NORMAL.front, speed: ['5G'], medium: 'usb', polish: 'N/A', role: 'usb', notes: 'Front USB 3.0 diagnostic/recovery port.' },
    { id: 'console', label: 'CONSOLE · RJ45 Serial', type: 'console', position: pos3('front', 170, 22, dims), normal: FACE_NORMAL.front, speed: ['115200 bps'], medium: 'serial', polish: 'N/A', role: 'console', notes: 'RS-232 serial console port.' },
    { id: 'mgmt', label: 'MGMT · 1G RJ45', type: 'mgmt', position: pos3('front', 194, 22, dims), normal: FACE_NORMAL.front, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'mgmt', notes: 'Out-of-band F5OS / TMOS management port.' },
  );
  leds.push(
    { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 106, 15, dims), normal: FACE_NORMAL.front, meaning: 'Solid green when AC PSU rail is nominal.' },
    { id: 'led-status', label: 'STATUS', color: 'green', position: pos3('front', 106, 28, dims), normal: FACE_NORMAL.front, meaning: 'HA active appliance healthy.' },
    { id: 'led-alm', label: 'ALARM', color: 'amber', position: pos3('front', 120, 22, dims), normal: FACE_NORMAL.front, meaning: 'Fan, PSU, or HA failover warning.' },
  );

  for (let i = 0; i < 4; i++) {
    const x = 232 + i * 22;
    const id = `eth10g-${i + 1}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 22, w: 16, h: 12.5, props: { subtype: 'rj45', labelText: `1.${i + 1}` } });
    ports.push({ id, label: `Interface 1.${i + 1} · 10G/1G RJ45`, type: 'RJ45', position: pos3('front', x, 22, dims), normal: FACE_NORMAL.front, speed: ['1G', '10G'], medium: 'copper', polish: 'N/A', role: 'uplink', notes: '10GBASE-T high-speed copper ADC data-plane interface.' });
  }

  const slots: SlotData[] = [];
  for (let i = 0; i < 4; i++) {
    const x = 336 + i * 22;
    const id = `sfp28-${i + 1}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 22, w: 14.5, h: 11, props: { subtype: 'sfp28', labelText: `2.${i + 1}` } });
    slots.push({ id, label: `Interface 2.${i + 1} · 25G SFP28`, acceptedModuleTypes: ['SFP', 'SFP+', 'SFP28'], position: pos3('front', x, 22, dims), normal: FACE_NORMAL.front, defaultModuleId: 'sfp-plus-10g-lr', notes: '25G/10G/1G pluggable optical cage.' });
  }

  faces.rear.elements.push(
    { id: 'psu-bay', kind: 'psu-bay', x: 356, y: 22, w: 86, h: 32, props: { psuType: 'ac-iec', labelText: 'PSU 250W AC' } },
    { id: 'fan-1', kind: 'fan', x: 80, y: 22, w: 32, h: 32, props: { diameterMM: 30, bladeCount: 7, labelText: 'FAN1' } },
    { id: 'fan-2', kind: 'fan', x: 130, y: 22, w: 32, h: 32, props: { diameterMM: 30, bladeCount: 7, labelText: 'FAN2' } },
    { id: 'fan-3', kind: 'fan', x: 180, y: 22, w: 32, h: 32, props: { diameterMM: 30, bladeCount: 7, labelText: 'FAN3' } },
  );
  addRackEars(faces, dims);

  const device: DeviceData = {
    id: 'f5-bigip-r2600',
    brand: 'f5',
    model: 'BIG-IP r2600',
    name: 'F5 BIG-IP rSeries r2600 (Load Balancer)',
    category: 'load-balancer',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 6.4,
    powerInput: '250W AC PSU (~85 W typical)',
    powerW: 85,
    typicalIspRole: 'Hardware Application Delivery Controller (L4–L7 Load Balancer)',
    datasheetNote: '434 × 43.7 × 429 mm (1U), 4× 10G/1G RJ45, 4× 25G/10G/1G SFP28, 1× GE Mgmt, 1× RJ45 Console, 1× USB 3.0, LCD panel, 250W AC PSU.',
    whatIsIt: 'A 1U carrier-grade Application Delivery Controller (ADC) and load balancer performing L4–L7 traffic distribution, TLS/SSL hardware offload, health checks, and DDoS mitigation.',
    useCases: [
      'Load-balancing banking, DNS, RADIUS, and telecom web portals across redundant servers',
      'Hardware SSL/TLS termination and reverse-proxy WAF protection',
    ],
    commonFaults: [
      'SFP28 port link-down when mixing 25G FEC settings across switches.',
      'Asymmetric routing breaks stateful load balancing if SNAT automap is omitted.',
      'Exhaust fan failures trigger amber ALARM and thermal throttling.',
    ],
    unverified: false,
    ports,
    slots,
    leds,
    quiz: makeQuiz('f5-bigip-r2600', [
      ['What optical cage standard provides the four 25G data ports on the BIG-IP r2600?', ['SFP', 'SFP28', 'SC/APC', 'QSFP28'], 1, 'r2600 includes 4× 25G/10G/1G SFP28 cages alongside 4× 10G RJ45 ports.'],
      ['What is the purpose of the front LCD status panel?', ['Displays system status, HA mode & alerts', 'Configures Wi-Fi', 'Measures fiber dBm', 'Outputs PoE'], 0, 'The front LCD reports appliance health, HA active/standby status, and alarms.'],
      ['Why is SNAT commonly enabled on L7 load balancers?', ['To prevent asymmetric return paths bypassing the ADC', 'To increase SFP28 speed', 'To lower power draw', 'To replace DNS'], 0, 'SNAT forces backend servers to send return traffic back through the BIG-IP.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (434 × 43.7 × 429 mm, 1U), ports (4× 10G RJ45, 4× 25G SFP28, Mgmt, Console, USB 3.0), LCD, and 250W AC PSU match F5 BIG-IP r2600 datasheet.',
    sources: [{ title: 'F5 BIG-IP rSeries r2000/r4000 Datasheet', url: 'https://www.f5.com/products/big-ip-services/rseries-appliances', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'F5 BIG-IP r2600 datasheet (1U, 4× 10G RJ45, 4× 25G SFP28, 250W AC)',
      chassisLabelEn: '1U Brushed Steel Tray',
      chassisLabelBn: '1U স্টিল বেস ট্রে',
      pcbLabelEn: 'F5OS ADC Mainboard PCB',
      pcbLabelBn: 'F5OS ADC মেইনবোর্ড PCB',
      cpuSpec: 'Multi-core x86 + FPGA offload',
      psuLabelEn: '250W AC Power Supply',
      psuLabelBn: '২৫০W AC পাওয়ার সাপ্লাই',
      psuSpec: '100–240V AC · 250 W max (~85 W typ)',
      hasFans: true,
      hasRackEars: true,
      hasSfp: true,
    }),
  });
}

// 10. Generic VDSL2+ DSL Modem
{
  const dims = { width: 168, height: 32, depth: 118 };
  const faces = emptyFaces(dims, 'whiteAbsMatte', '#f1f5f9');
  const dslLeds: Array<[string, string, LedData['color'], 'pwr' | 'pon' | 'los' | 'usr' | 'alm' | 'link' | 'wlan' | 'sys']> = [
    ['led-pwr', 'PWR', 'green', 'pwr'],
    ['led-dsl', 'DSL', 'green', 'pon'],
    ['led-inet', 'INET', 'green', 'sys'],
    ['led-lan', 'LAN', 'green', 'link'],
  ];
  const leds: LedData[] = [];
  dslLeds.forEach(([id, label, color, role], idx) => {
    const x = 38 + idx * 30;
    faces.front.elements.push({ id, kind: 'led', portId: id, x, y: 16, w: 3.2, h: 3.2, props: { ledColor: color, ledRole: role, labelText: label } });
    leds.push({ id, label, color, position: pos3('front', x, 16, dims), normal: FACE_NORMAL.front, meaning: `${label} status indicator.` });
  });
  faces.rear.elements.push(
    { id: 'dsl-line', kind: 'port', portId: 'dsl-line', x: 34, y: 16, w: 11, h: 11, props: { subtype: 'pots-rj11', labelText: 'DSL' } },
    { id: 'lan1', kind: 'port', portId: 'lan1', x: 64, y: 16, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'LAN' } },
    { id: 'usb1', kind: 'port', portId: 'usb1', x: 92, y: 16, w: 13.5, h: 6.5, props: { subtype: 'usbA', labelText: 'USB' } },
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 134, y: 16, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '12V' } },
  );
  faces.top.elements.push({ id: 'vent-t', kind: 'vent', x: 84, y: 59, w: 110, h: 42, props: { ventPattern: 'slots', rows: 2, cols: 10 } });
  addFeetAndSticker(faces, dims, 9);

  const device: DeviceData = {
    id: 'generic-vdsl2-modem',
    brand: 'netanatomy-lab',
    model: 'REF-VDSL2-CPE',
    name: 'Generic VDSL2+ DSL Modem (RJ11)',
    category: 'modem',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.29,
    powerInput: 'External 12V DC 1A Adapter',
    powerW: 9,
    typicalIspRole: 'Legacy Copper Broadband VDSL2+ Modem / Bridge CPE',
    datasheetNote: 'Generic reference design: 1× RJ11 (6P2C/6P4C) DSL line port, 1× GE RJ45 LAN, 1× USB-A, 12V DC.',
    whatIsIt: 'A generic VDSL2+ customer modem that demodulates high-frequency DSL signals carried over existing copper telephone twisted-pair lines (RJ11) and bridges them to Gigabit Ethernet.',
    useCases: [
      'Legacy telco FTTC (Fiber-to-the-Cabinet) last-mile copper delivery',
      'Teaching RJ11 vs RJ45 pinouts and DSL line attenuation/SNR margins',
    ],
    commonFaults: [
      'Missing micro-filter splitter on analog voice phones causes DSL retrains when ringing.',
      'Oxidized copper wall jacks reduce SNR margin below 6 dB.',
      'Plugging an RJ11 patch cord centered inside an RJ45 port damages outer pins 1 and 8.',
    ],
    unverified: true,
    ports: [
      { id: 'dsl-line', label: 'DSL · RJ11 (6P4C)', type: 'RJ11', position: pos3('rear', 34, 16, dims), normal: FACE_NORMAL.rear, speed: ['100M VDSL2'], medium: 'copper', polish: 'N/A', role: 'uplink', notes: 'Analog twisted-pair DSL subscriber loop input.', unverified: true },
      { id: 'lan1', label: 'LAN · 1G RJ45', type: 'RJ45', position: pos3('rear', 64, 16, dims), normal: FACE_NORMAL.rear, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Bridged or routed Ethernet output to subscriber router.', unverified: true },
      { id: 'usb1', label: 'USB-A Service Port', type: 'USB', position: pos3('rear', 92, 16, dims), normal: FACE_NORMAL.rear, speed: ['480M'], medium: 'usb', polish: 'N/A', role: 'usb', notes: 'Optional diagnostic or cellular backup port.', unverified: true },
      { id: 'dc-in', label: '12V DC Input', type: 'DC', position: pos3('rear', 134, 16, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: '12V DC external adapter.', unverified: true },
    ],
    slots: [],
    leds,
    quiz: makeQuiz('generic-vdsl2-modem', [
      ['Which connector carries the upstream VDSL2 telephone loop into the modem?', ['RJ45', 'RJ11', 'SC/APC', 'F-type coax'], 1, 'DSL uses compact 6-position RJ11 copper telephone jacks.'],
      ['What happens if an analog landline phone shares the line without a DSL filter?', ['Higher speed', 'DSL link drops when the phone rings', 'PoE outage', 'Nothing'], 1, 'Voice/ringing voltage spikes interfere with high-frequency DSL carriers unless filtered.'],
      ['Why should you never jam an RJ11 plug repeatedly into an RJ45 jack?', ['It bends the outer pins 1 and 8 of the RJ45 socket', 'It melts fiber', 'It erases firmware', 'It disables DHCP'], 0, 'The narrower RJ11 body pushes down and deforms outer RJ45 gold contacts.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 5 },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for a VDSL2+ RJ11 modem.',
    sources: [{ title: 'ITU-T G.993.2 VDSL2 Standard', url: 'https://www.itu.int/rec/T-REC-G.993.2', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic VDSL2+ DSL modem reference design',
      chassisLabelEn: 'Matte White ABS Base',
      chassisLabelBn: 'সাদা ABS নিচের বেস',
      pcbLabelEn: 'VDSL2 AFE & Modem PCB',
      pcbLabelBn: 'VDSL2 AFE ও মডেম PCB',
      cpuSpec: 'VDSL2+ G.993.2 transceiver SoC',
      psuLabelEn: '12V DC Input Stage',
      psuLabelBn: '১২V DC পাওয়ার স্টেজ',
      psuSpec: '12V DC 1A · 9 W max',
    }),
  });
}

// 11. Generic DOCSIS 3.1 Cable Modem (Coax F-connector)
{
  const dims = { width: 68, height: 186, depth: 155 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#18181b');
  const leds: LedData[] = [];
  const docLeds: Array<[string, string, LedData['color'], 'pwr' | 'pon' | 'los' | 'usr' | 'alm' | 'link' | 'wlan' | 'sys']> = [
    ['led-pwr', 'PWR', 'green', 'pwr'],
    ['led-ds', 'DS', 'blue', 'pon'],
    ['led-us', 'US', 'blue', 'link'],
    ['led-online', 'ONLINE', 'green', 'sys'],
  ];
  docLeds.forEach(([id, label, color, role], idx) => {
    const y = 38 + idx * 24;
    faces.front.elements.push({ id, kind: 'led', portId: id, x: 34, y, w: 4, h: 4, props: { ledColor: color, ledRole: role, labelText: label } });
    leds.push({ id, label, color, position: pos3('front', 34, y, dims), normal: FACE_NORMAL.front, meaning: `${label} DOCSIS 3.1 channel lock indicator.` });
  });

  // Rear: Coax F-connector, 2.5GE LAN, 1GE LAN, DC 12V
  faces.rear.elements.push(
    { id: 'eth-25g', kind: 'port', portId: 'eth-25g', x: 34, y: 46, w: 16, h: 12.5, props: { subtype: 'rj45', labelText: '2.5G' } },
    { id: 'eth-1g', kind: 'port', portId: 'eth-1g', x: 34, y: 74, w: 15, h: 12, props: { subtype: 'rj45', labelText: '1G' } },
    { id: 'coax-rf', kind: 'port', portId: 'coax-rf', x: 34, y: 112, w: 13, h: 13, props: { subtype: 'coax', labelText: 'RF IN' } },
    { id: 'dc-in', kind: 'port', portId: 'dc-in', x: 34, y: 146, w: 10, h: 10, props: { subtype: 'dc-barrel', labelText: '12V' } },
  );
  faces.left.elements.push({ id: 'vent-l', kind: 'vent', x: 77.5, y: 93, w: 92, h: 110, props: { ventPattern: 'honeycomb', rows: 5, cols: 8 } });
  faces.right.elements.push({ id: 'vent-r', kind: 'vent', x: 77.5, y: 93, w: 92, h: 110, props: { ventPattern: 'honeycomb', rows: 5, cols: 8 } });
  addFeetAndSticker(faces, dims, 9);

  const device: DeviceData = {
    id: 'generic-docsis31-modem',
    brand: 'netanatomy-lab',
    model: 'REF-DOCSIS31',
    name: 'Generic DOCSIS 3.1 Cable Modem (Coax)',
    category: 'modem',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 0.48,
    powerInput: 'External 12V DC 2A Adapter',
    powerW: 16,
    typicalIspRole: 'HFC Coaxial Cable Broadband Modem (DOCSIS 3.1)',
    datasheetNote: 'Generic reference design: 1× 75Ω F-type threaded coaxial port, 1× 2.5GE RJ45, 1× 1GE RJ45, 12V DC.',
    whatIsIt: 'An upright DOCSIS 3.1 cable modem connecting a 75-ohm hybrid fiber-coax (HFC) cable TV drop via a threaded F-type connector to a 2.5 Gigabit Ethernet subscriber router handoff.',
    useCases: [
      'Residential/SME HFC broadband service over RG6 coaxial drops',
      'Teaching F-type RF connectors, downstream/upstream bonding, and coax splitters',
    ],
    commonFaults: [
      'Loose F-connector barrel allows ingress noise, causing upstream timeouts.',
      'Excessive daisy-chained coax splitters attenuate signal below DOCSIS lock threshold.',
      'Unbonded coax ground block causes hum-bar interference and surge damage.',
    ],
    unverified: true,
    ports: [
      { id: 'coax-rf', label: 'RF IN · F-Type Coax (75Ω)', type: 'coax', position: pos3('rear', 34, 112, dims), normal: FACE_NORMAL.rear, speed: ['1G+ DOCSIS 3.1'], medium: 'copper', polish: 'N/A', role: 'uplink', notes: 'Threaded 3/8-32 UNEF F-connector coaxial cable input.', unverified: true },
      { id: 'eth-25g', label: 'LAN · 2.5G RJ45', type: 'RJ45', position: pos3('rear', 34, 46, dims), normal: FACE_NORMAL.rear, speed: ['100M', '1G', '2.5G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Primary multi-gigabit handoff to customer router.', unverified: true },
      { id: 'eth-1g', label: 'LAN · 1G RJ45', type: 'RJ45', position: pos3('rear', 34, 74, dims), normal: FACE_NORMAL.rear, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Secondary Ethernet port.', unverified: true },
      { id: 'dc-in', label: '12V DC Input', type: 'DC', position: pos3('rear', 34, 146, dims), normal: FACE_NORMAL.rear, speed: ['Power'], medium: 'power', polish: 'N/A', role: 'power', notes: 'External 12V DC 2A supply.', unverified: true },
    ],
    slots: [],
    leds,
    quiz: makeQuiz('generic-docsis31-modem', [
      ['What impedance and connector style are used on DOCSIS 3.1 cable modems?', ['50Ω BNC', '75Ω threaded F-connector', 'RJ11', 'SC/APC'], 1, 'Cable broadband uses 75-ohm RG6 coaxial drops terminated with F-type connectors.'],
      ['What do the DS and US LEDs signify?', ['Downstream & Upstream channel lock', 'Disk & USB', 'DHCP & SSH', 'Dual Supply'], 0, 'Both downstream (DS) and upstream (US) channels must bond before ONLINE turns green.'],
      ['How do excessive passive coax splitters affect a cable modem?', ['Increase attenuation and lower SNR', 'Double bandwidth', 'Enable PoE', 'Fix noise'], 0, 'Each 2-way splitter adds ~3.5 dB insertion loss.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 8 },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for an upright DOCSIS 3.1 cable modem.',
    sources: [{ title: 'CableLabs DOCSIS 3.1 Specification Reference', url: 'https://www.cablelabs.com/technologies/docsis-3-1', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic DOCSIS 3.1 cable modem reference design',
      chassisLabelEn: 'Upright Vented ABS Frame',
      chassisLabelBn: 'খাড়া ABS ফ্রেম',
      pcbLabelEn: 'RF Tuner + DOCSIS 3.1 PCB',
      pcbLabelBn: 'RF টিউনার ও DOCSIS PCB',
      cpuSpec: 'DOCSIS 3.1 OFDM modem SoC',
      psuLabelEn: '12V DC Regulator',
      psuLabelBn: '১২V DC রেগুলেটর',
      psuSpec: '12V DC 2A · 16 W max',
    }),
  });
}

// 12. Generic 1U SDN Controller Server Appliance
{
  const dims = { width: 438, height: 44, depth: 450, rackUnits: 1 };
  const faces = emptyFaces(dims, 'blackAnodized', '#1e293b');
  const ports: PortData[] = [];
  const slots: SlotData[] = [];
  const leds: LedData[] = [];

  faces.front.elements.push(
    { id: 'sdn-lcd', kind: 'lcd', x: 54, y: 22, w: 68, h: 22, props: { hasLcd: true, lcdLines: ['SDN CTRL 1U', 'CLUSTER: OK'], labelText: 'LCD' } },
    { id: 'led-pwr', kind: 'led', portId: 'led-pwr', x: 102, y: 15, w: 3.2, h: 3.2, props: { ledColor: 'green', ledRole: 'pwr', labelText: 'PWR' } },
    { id: 'led-sys', kind: 'led', portId: 'led-sys', x: 102, y: 29, w: 3.2, h: 3.2, props: { ledColor: 'blue', ledRole: 'sys', labelText: 'SYS' } },
    { id: 'led-alm', kind: 'led', portId: 'led-alm', x: 116, y: 22, w: 3.2, h: 3.2, props: { ledColor: 'red', ledRole: 'alm', labelText: 'ALM' } },
    { id: 'ipmi', kind: 'port', portId: 'ipmi', x: 142, y: 22, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'IPMI' } },
    { id: 'eth1', kind: 'port', portId: 'eth1', x: 164, y: 22, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'GE1' } },
    { id: 'eth2', kind: 'port', portId: 'eth2', x: 186, y: 22, w: 15, h: 12, props: { subtype: 'rj45', labelText: 'GE2' } },
    { id: 'sfp1', kind: 'port', portId: 'sfp1', x: 214, y: 22, w: 14.5, h: 11, props: { subtype: 'sfpPlus', labelText: 'SFP+1' } },
    { id: 'sfp2', kind: 'port', portId: 'sfp2', x: 236, y: 22, w: 14.5, h: 11, props: { subtype: 'sfpPlus', labelText: 'SFP+2' } },
    { id: 'console', kind: 'port', portId: 'console', x: 262, y: 22, w: 14.5, h: 12, props: { subtype: 'console-rj45', labelText: 'CON' } },
    { id: 'usb1', kind: 'port', portId: 'usb1', x: 286, y: 22, w: 14, h: 7, props: { subtype: 'usbA', labelText: 'USB 3.0' } },
    { id: 'exp-blank', kind: 'blank-panel', x: 368, y: 22, w: 108, h: 30, props: { isBlank: true, labelText: 'NIC BAY' } },
  );
  ports.push(
    { id: 'ipmi', label: 'IPMI / BMC · 1G RJ45', type: 'mgmt', position: pos3('front', 142, 22, dims), normal: FACE_NORMAL.front, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'mgmt', notes: 'Dedicated out-of-band server BMC management port.', unverified: true },
    { id: 'eth1', label: 'GE1 · 1G RJ45', type: 'RJ45', position: pos3('front', 164, 22, dims), normal: FACE_NORMAL.front, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Control-plane cluster heartbeat link.', unverified: true },
    { id: 'eth2', label: 'GE2 · 1G RJ45', type: 'RJ45', position: pos3('front', 186, 22, dims), normal: FACE_NORMAL.front, speed: ['100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', notes: 'Secondary management/telemetry link.', unverified: true },
    { id: 'console', label: 'CONSOLE · RJ45 Serial', type: 'console', position: pos3('front', 262, 22, dims), normal: FACE_NORMAL.front, speed: ['115200 bps'], medium: 'serial', polish: 'N/A', role: 'console', notes: 'RS-232 serial console.', unverified: true },
    { id: 'usb1', label: 'USB 3.0 Type-A', type: 'USB', position: pos3('front', 286, 22, dims), normal: FACE_NORMAL.front, speed: ['5G'], medium: 'usb', polish: 'N/A', role: 'usb', notes: 'OS install / diagnostics.', unverified: true },
  );
  slots.push(
    { id: 'sfp1', label: 'SFP+1 · 10G Telemetry', acceptedModuleTypes: ['SFP', 'SFP+'], position: pos3('front', 214, 22, dims), normal: FACE_NORMAL.front, defaultModuleId: 'sfp-plus-10g-lr', notes: 'Primary SDN southbound/OpenFlow/gNMI link.' },
    { id: 'sfp2', label: 'SFP+2 · 10G Telemetry', acceptedModuleTypes: ['SFP', 'SFP+'], position: pos3('front', 236, 22, dims), normal: FACE_NORMAL.front, defaultModuleId: 'sfp-plus-10g-lr', notes: 'Redundant SDN southbound link.' },
  );
  leds.push(
    { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 102, 15, dims), normal: FACE_NORMAL.front, meaning: 'Dual PSU rails nominal.' },
    { id: 'led-sys', label: 'SYS', color: 'blue', position: pos3('front', 102, 29, dims), normal: FACE_NORMAL.front, meaning: 'SDN controller cluster synchronized.' },
    { id: 'led-alm', label: 'ALM', color: 'red', position: pos3('front', 116, 22, dims), normal: FACE_NORMAL.front, meaning: 'PSU, fan, or cluster quorum alert.' },
  );

  faces.rear.elements.push(
    { id: 'psu-dual', kind: 'psu-bay', x: 344, y: 22, w: 152, h: 34, props: { psuType: 'dual-ac-dc', labelText: 'DUAL PSU A/B' } },
    { id: 'fan-1', kind: 'fan', x: 64, y: 22, w: 34, h: 34, props: { diameterMM: 32, bladeCount: 7, labelText: 'FAN1' } },
    { id: 'fan-2', kind: 'fan', x: 112, y: 22, w: 34, h: 34, props: { diameterMM: 32, bladeCount: 7, labelText: 'FAN2' } },
    { id: 'fan-3', kind: 'fan', x: 160, y: 22, w: 34, h: 34, props: { diameterMM: 32, bladeCount: 7, labelText: 'FAN3' } },
  );
  addRackEars(faces, dims);

  const device: DeviceData = {
    id: 'generic-sdn-controller-1u',
    brand: 'netanatomy-lab',
    model: 'REF-SDN-1U',
    name: 'Generic 1U SDN Controller Appliance',
    category: 'sdn-controller',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 7.2,
    powerInput: 'Dual Redundant AC 100–240V',
    powerW: 120,
    typicalIspRole: '1U SDN Controller & Network Automation Appliance',
    datasheetNote: 'Generic reference 1U server appliance: IPMI/BMC, 2× GE, 2× 10G SFP+, Console, USB 3.0, LCD, dual redundant AC PSUs.',
    whatIsIt: 'A generic 1U rackmount server appliance dedicated to Software-Defined Networking (SDN) control, running OpenFlow/NETCONF/gNMI telemetry, automated path computation, and multi-vendor orchestration.',
    useCases: [
      'Centralized SDN control plane steering carrier MPLS/SRv6 traffic engineering',
      'Automated config backup, telemetry collection, and zero-touch provisioning',
    ],
    commonFaults: [
      'Split-brain cluster quorum if GE1/GE2 cluster heartbeat latency spikes.',
      'IPMI/BMC left on default credentials or exposed outside management VRF.',
      'Single AC PSU feed triggers redundant PSU alarm on ALM LED.',
    ],
    unverified: true,
    ports,
    slots,
    leds,
    quiz: makeQuiz('generic-sdn-controller-1u', [
      ['What is the purpose of the dedicated IPMI / BMC Ethernet port?', ['Subscriber PPPoE traffic', 'Out-of-band power, BIOS, and console management', 'RF coax input', 'PoE output'], 1, 'IPMI/BMC allows admins to reboot or view BIOS even when the host OS is down.'],
      ['Why do SDN controllers commonly deploy in 3-node clusters?', ['To maintain consensus quorum during single-node failures', 'To double optical power', 'To replace switches', 'To avoid using TCP'], 0, 'An odd-number cluster (3 or 5 nodes) prevents split-brain decisions.'],
      ['Which interfaces carry high-rate telemetry/southbound flows to core routers?', ['USB 3.0', '10G SFP+ cages', 'Console', 'Ground stud'], 1, 'The dual 10G SFP+ links carry streaming telemetry and controller protocols.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic reference design (unverified dimensions/layout) for a 1U SDN controller server appliance.',
    sources: [{ title: 'Open Networking Foundation SDN Architecture', url: 'https://opennetworking.org/sdn-definition/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeStandardPartsTree(device.id, dims, {
      documentedLayout: false,
      sourceSummary: 'Generic 1U SDN controller appliance',
      chassisLabelEn: '1U Server Chassis Base',
      chassisLabelBn: '1U সার্ভার চ্যাসিস বেস',
      pcbLabelEn: 'Server Motherboard + BMC',
      pcbLabelBn: 'সার্ভার মাদারবোর্ড ও BMC',
      cpuSpec: '8-core x86 server CPU · ECC RAM',
      psuLabelEn: 'Dual Redundant AC PSU Bay',
      psuLabelBn: 'ডুয়াল রিডানডেন্ট AC PSU',
      psuSpec: '1+1 AC 100–240V · 120 W typ',
      hasFans: true,
      hasRackEars: true,
      hasSfp: true,
      isModular: true,
    }),
  });
}

// Write outputs
const devicesOut = specs.map((s) => s.device);
fs.writeFileSync(OUT_DEVICES_FILE, JSON.stringify(devicesOut, null, 2) + '\n', 'utf-8');

for (const s of specs) {
  const ref = buildRef(s.device, s.sources, s.refVerified, s.refNotes);
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.json`), JSON.stringify(ref, null, 2) + '\n', 'utf-8');
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.parts.json`), JSON.stringify(s.partsTree, null, 2) + '\n', 'utf-8');
}

console.log(`[generate-batch-a] Wrote ${devicesOut.length} devices, ${devicesOut.length} 6-face refs, and ${devicesOut.length} parts trees.`);

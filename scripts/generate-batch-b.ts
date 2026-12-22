import fs from 'node:fs';
import path from 'node:path';
import type {
  DeviceData,
  DeviceFacesData,
  FaceElementData,
  FaceName,
  PortData,
  QuizQuestionData,
} from '../src/data/schemas';
import type { ReferenceDevice, ReferenceElement, ReferenceSource } from '../src/data/referenceSchema';
import type { DevicePartsTree, PartNode } from '../src/data/partsTreeSchema';
import { faceToCenterMm, FACE_NORMAL, getFaceDimensionsMm } from '../src/three/builders/chassis/faceCoordinates';

const OUT_DEVICES_FILE = path.resolve(process.cwd(), 'src/data/devices/batch-b-passive.json');
const OUT_REF_DIR = path.resolve(process.cwd(), 'src/data/reference');
const TODAY = '2026-12-21';

function toRefEl(
  face: FaceName,
  faceH: number,
  el: FaceElementData,
  verified: boolean,
): ReferenceElement {
  const refY = Number((faceH - el.y).toFixed(2));
  const w = el.w ?? 10;
  const h = el.h ?? 10;
  const sub = el.props?.subtype;

  let kind: ReferenceElement['kind'] = 'label';
  let shape: ReferenceElement['shape'] = 'rect';
  let color = 'Slate powder-coated steel';
  let material = 'Steel / ABS enclosure hardware';

  if (el.kind === 'port') {
    if (sub === 'coax') {
      kind = 'port';
      shape = 'round';
      color = 'Nickel-plated threaded barrel + white PTFE';
      material = 'Nickel-plated zinc/brass + PTFE';
    } else if (sub === 'scApc') {
      kind = 'port';
      color = 'Green SC/APC bulkhead adapter';
      material = 'PBT green housing + zirconia ceramic sleeve';
    } else if (sub === 'scUpc') {
      kind = 'port';
      color = 'Blue SC/UPC bulkhead adapter';
      material = 'PBT blue housing + zirconia ceramic sleeve';
    } else if (sub === 'lc') {
      kind = 'port';
      color = 'Blue LC/UPC duplex adapter';
      material = 'PBT blue housing + 1.25 mm ceramic sleeve';
    } else {
      kind = 'port';
      color = 'Black keystone / silver shield + gold pins';
      material = '8P8C polycarbonate + gold-plated bronze pins';
    }
  } else if (el.kind === 'button') {
    kind = 'button';
    shape = el.props?.buttonTag === 'voa-dial' ? 'round' : 'rect';
    color = el.props?.buttonTag === 'voa-dial' ? 'Brass collar + matte black dial' : 'Dark ABS latch + nickel clip';
    material = 'ABS / brass mechanical hardware';
  } else if (el.kind === 'groundStud') {
    kind = 'ground-lug';
    shape = 'round';
    color = el.props?.gland ? 'Black rubber cable gland' : 'Brass grounding stud';
    material = el.props?.gland ? 'EPDM rubber + nylon locknut' : 'Brass hex stud';
  } else if (el.kind === 'rackEar') {
    kind = 'rack-ear';
    color = 'Slate powder-coated steel';
    material = 'EIA-310 steel bracket';
  } else if (el.kind === 'foot') {
    kind = 'mounting-hole';
    shape = 'round';
    color = 'Matte black rubber';
    material = 'Neoprene rubber';
  } else if (el.kind === 'stickerArea') {
    kind = 'sticker';
    color = 'Off-white label area';
    material = 'Polyester thermal label';
  }

  const notesParts: string[] = [];
  if (el.portId) notesParts.push(`Linked device port/LED ID: "${el.portId}"`);
  if (el.props?.portCount && Number(el.props.portCount) > 1) {
    notesParts.push(`Bank of ${el.props.portCount} grouped interfaces`);
  }
  if (sub) notesParts.push(`Interface subtype: ${sub}`);
  if (el.props?.gland) notesParts.push('cable-gland');
  if (el.props?.buttonTag === 'voa-dial') notesParts.push('voa-dial');
  if (el.props?.buttonTag === 'enclosure-latch') notesParts.push('enclosure-latch');
  if (notesParts.length === 0) notesParts.push(`${el.kind} element on ${face} face.`);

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

function addRackEars(faces: DeviceFacesData, dims: { width: number; height: number; depth: number }) {
  const earW = 20;
  faces.front.elements.push(
    { id: 'rack-ear-l', kind: 'rackEar', x: -earW / 2 + 1, y: dims.height / 2, w: earW, h: Math.min(dims.height - 2, 43) },
    { id: 'rack-ear-r', kind: 'rackEar', x: dims.width + earW / 2 - 1, y: dims.height / 2, w: earW, h: Math.min(dims.height - 2, 43) },
  );
}

function pos3(face: FaceName, x: number, y: number, dims: { width: number; height: number; depth: number }): [number, number, number] {
  const [px, py, pz] = faceToCenterMm(face, x, y, 0.5, dims);
  return [Number(px.toFixed(2)), Number(py.toFixed(2)), Number(pz.toFixed(2))];
}

function buildRef(dev: DeviceData, sources: ReferenceSource[], verified: boolean, notes: string): ReferenceDevice {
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
        ? 'Clean passive enclosure surface.'
        : 'Passive adapter/enclosure layout derived from datasheet/industry reference.',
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

function makePassivePartsTree(
  deviceId: string,
  dims: { width: number; height: number; depth: number },
  opts: {
    documentedLayout: boolean;
    sourceSummary: string;
    baseEn: string;
    baseBn: string;
    coreEn: string;
    coreBn: string;
    coreSpec: string;
    faceEn: string;
    faceBn: string;
    coverEn: string;
    coverBn: string;
    hasRackEars?: boolean;
  },
): DevicePartsTree {
  const { width: W, height: H, depth: D } = dims;
  const parts: PartNode[] = [
    {
      id: 'bottom-plate',
      order: 1,
      name: { en: opts.baseEn, bn: opts.baseBn },
      function: { en: 'Structural lower housing providing protection and cable anchoring.', bn: 'সুরক্ষা ও কেবল অ্যাঙ্করিংয়ের জন্য নিচের মূল কাঠামো।' },
      keySpec: `${W} × ${D} × ${H} mm`,
      material: opts.hasRackEars ? 'Powder-coated steel' : 'UV-stabilized PC/ABS or die-cast zinc',
      fasteners: 'Integrated ribs / bosses',
      tool: 'None',
      connections: ['pcb', 'faceplate'],
      kind: 'bottom-plate',
      sizeMm: [Math.max(8, W - 2), Math.max(2, Math.min(8, H * 0.14)), Math.max(8, D - 2)],
      offsetMm: [0, -H * 0.42, 0],
      explodeVectorMm: [0, -Math.max(18, H * 0.45), 0],
      assemblyOrder: 1,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'pcb',
      order: 2,
      name: { en: opts.coreEn, bn: opts.coreBn },
      function: { en: 'Passive optical splice tray, filter bank, or RF splitting network.', bn: 'প্যাসিভ স্প্লাইস ট্রে, ফিল্টার ব্যাংক বা RF স্প্লিটিং নেটওয়ার্ক।' },
      keySpec: opts.coreSpec,
      material: 'ABS tray / optical glass / RF PCB',
      fasteners: 'Clips or center screw',
      tool: 'None',
      connections: ['bottom-plate', 'faceplate'],
      kind: 'pcb',
      sizeMm: [Math.max(8, W * 0.84), Math.max(2, Math.min(12, H * 0.25)), Math.max(8, D * 0.72)],
      offsetMm: [0, -H * 0.08, 0],
      explodeVectorMm: [0, Math.max(10, H * 0.18), 0],
      assemblyOrder: 2,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'faceplate',
      order: 3,
      name: { en: opts.faceEn, bn: opts.faceBn },
      function: { en: 'Holds bulkhead adapters, F-connectors, or sealing cable glands in exact pitch.', bn: 'নির্দিষ্ট দূরত্বে অ্যাডাপ্টার, F-কানেক্টর বা কেবল গ্ল্যান্ড ধারণ করে।' },
      keySpec: `${W} × ${H} mm adapter plate`,
      material: opts.hasRackEars ? 'Cold-rolled steel' : 'Molded PC/ABS',
      fasteners: 'Captive latches / screws',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate'],
      kind: 'faceplate',
      sizeMm: [Math.max(8, W), Math.max(6, Math.min(H, 80)), Math.max(3, Math.min(8, D * 0.12))],
      offsetMm: [0, 0, D * 0.48],
      explodeVectorMm: [0, 0, Math.max(22, D * 0.4)],
      assemblyOrder: 3,
      documented: false,
      qty: 1,
    },
    {
      id: 'top-cover',
      order: 4,
      name: { en: opts.coverEn, bn: opts.coverBn },
      function: { en: 'Protects passive fiber/copper terminations from dust, bend abuse, and moisture.', bn: 'ধুলাবালি, আর্দ্রতা ও বাঁকানো চাপ থেকে সংযোগ রক্ষা করে।' },
      keySpec: `${W} × ${D} mm cover`,
      material: opts.hasRackEars ? 'Powder-coated steel' : 'Sealed PC/ABS dome or cover',
      fasteners: 'Slide latch / clamp ring',
      tool: 'None',
      connections: ['bottom-plate'],
      kind: 'top-cover',
      sizeMm: [Math.max(8, W - 2), Math.max(2, Math.min(8, H * 0.14)), Math.max(8, D - 2)],
      offsetMm: [0, H * 0.42, 0],
      explodeVectorMm: [0, Math.max(24, H * 0.55), 0],
      assemblyOrder: 4,
      documented: false,
      qty: 1,
    },
  ];
  return {
    deviceId,
    documentedLayout: opts.documentedLayout,
    disclaimer: {
      en: 'Illustrative passive internal assembly (splice trays, cassettes, or RF PCB).',
      bn: 'উদাহরণস্বরূপ প্যাসিভ অভ্যন্তরীণ লেআউট (স্প্লাইস ট্রে, ক্যাসেট বা RF PCB)।',
    },
    sourceSummary: opts.sourceSummary,
    parts,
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

interface Spec {
  device: DeviceData;
  sources: ReferenceSource[];
  refVerified: boolean;
  refNotes: string;
  partsTree: DevicePartsTree;
}

const specs: Spec[] = [];

// 1. Generic 1U 24-Fiber SC/APC ODF
{
  const dims = { width: 482.6, height: 44.45, depth: 280, rackUnits: 1 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  const ports: PortData[] = [];
  for (let i = 0; i < 12; i++) {
    const x = 62 + i * 32;
    const id = `sc-pair-${i + 1}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 22.2, w: 26, h: 12, props: { subtype: 'scApc', portCount: 2, labelText: `${i * 2 + 1}-${i * 2 + 2}` } });
    ports.push({ id, label: `SC/APC Ports ${i * 2 + 1}–${i * 2 + 2}`, type: 'SC/APC', position: pos3('front', x, 22.2, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, insertionLossDb: 0.2, notes: '2× green SC/APC simplex bulkhead adapters (1310/1490/1550 nm).', unverified: true });
  }
  faces.rear.elements.push(
    { id: 'gland-l', kind: 'groundStud', x: 80, y: 22.2, w: 18, h: 18, props: { gland: true, labelText: 'FEEDER 1' } },
    { id: 'gland-r', kind: 'groundStud', x: 402, y: 22.2, w: 18, h: 18, props: { gland: true, labelText: 'FEEDER 2' } },
  );
  addRackEars(faces, dims);
  const device: DeviceData = {
    id: 'generic-odf-24f-sc-apc',
    brand: 'netanatomy-lab',
    model: 'REF-ODF-24SCAPC',
    name: 'Generic 1U 24-Fiber SC/APC ODF',
    category: 'odf',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 3.1,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: 'Rackmount Optical Distribution Frame (ODF · 24F SC/APC)',
    datasheetNote: 'Generic 1U 19-inch sliding ODF: 24× SC/APC simplex adapters, internal fusion splice tray, rear rubber cable glands.',
    whatIsIt: 'A passive 1U Optical Distribution Frame that terminates armored feeder/backbone optical fibers via fusion splicing to SC/APC pigtails, exposing organized front patch adapters for OLTs and splitters.',
    useCases: ['Terminating 12/24-core NTTN backbone fiber inside ISP POP racks', 'Providing safe bend-radius slack storage and patchable ports'],
    commonFaults: ['Mating a blue SC/UPC patch cord into a green SC/APC bulkhead causes high return loss and permanent ferrule damage.', 'Crushed splice sleeves when sliding drawer closes on slack fiber loops.', 'Contaminated ferrule sleeves adding >1.5 dB unexpected loss.'],
    unverified: true,
    ports,
    slots: [],
    leds: [],
    trays: [{ id: 'tray-1', label: '24F Fusion Splice Tray', kind: 'splice-tray', capacityFibers: 24, adapterType: 'SC/APC', portCount: 24 }],
    quiz: makeQuiz('generic-odf-24f-sc-apc', [
      ['Why are SC/APC ODF adapters colored green?', ['8° angled polish to minimize back-reflection', 'Multimode fiber', 'PoE support', 'High voltage'], 0, 'Green denotes APC (8° angled physical contact) ferrules with ≥60 dB return loss.'],
      ['What happens if a blue UPC plug is forced into a green APC adapter?', ['Air-gap loss, high reflection, and scratched end-faces', 'Faster speed', 'Zero loss', 'Automatic conversion'], 0, 'Mixing 0° flat UPC and 8° angled APC end-faces degrades return loss severely.'],
      ['What is the typical insertion loss of a single clean mated SC/APC adapter pair?', ['~0.2 dB', '~3.5 dB', '~10 dB', '~20 dB'], 0, 'Clean single-mode bulkhead adapters average ≤0.2–0.3 dB loss.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 1U 24-fiber SC/APC ODF reference design (unverified exact hole pitches).',
    sources: [{ title: 'TIA-568 / ITU-T Fiber Distribution Frame Reference', url: 'https://www.itu.int/rec/T-REC-L.201', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Generic 1U 24F SC/APC ODF', baseEn: '1U Sliding Steel Drawer', baseBn: '1U স্লাইডিং স্টিল ড্রয়ার', coreEn: '24-Core Fusion Splice Tray', coreBn: '২৪-কোর ফিউশন স্প্লাইস ট্রে', coreSpec: '24× heat-shrink splice sleeves', faceEn: '24× SC/APC Adapter Plate', faceBn: '২৪× SC/APC অ্যাডাপ্টার প্লেট', coverEn: 'Top Dust Cover', coverBn: 'উপরের ডাস্ট কভার', hasRackEars: true }),
  });
}

// 2. Corning CCH-01U Fiber Patch Panel (VERIFIED datasheet dims)
{
  const dims = { width: 496.5, height: 47.11, depth: 433.0, rackUnits: 1 };
  const faces = emptyFaces(dims, 'blackAnodized', '#111827');
  const ports: PortData[] = [];
  for (let i = 0; i < 6; i++) {
    const x = 90 + i * 28;
    const id = `lc-a-${i + 1}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 23.5, w: 14, h: 10.5, props: { subtype: 'lc', labelText: `A${i + 1}` } });
    ports.push({ id, label: `Panel A · LC/UPC Duplex ${i + 1}`, type: 'LC/UPC', position: pos3('front', x, 23.5, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'access', passive: true, insertionLossDb: 0.2, notes: 'Blue LC/UPC duplex optical adapter (2 fibers).' });
  }
  for (let i = 0; i < 6; i++) {
    const x = 278 + i * 28;
    const id = `lc-b-${i + 1}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 23.5, w: 14, h: 10.5, props: { subtype: 'lc', labelText: `B${i + 1}` } });
    ports.push({ id, label: `Panel B · LC/UPC Duplex ${i + 1}`, type: 'LC/UPC', position: pos3('front', x, 23.5, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'access', passive: true, insertionLossDb: 0.2, notes: 'Blue LC/UPC duplex optical adapter (2 fibers).' });
  }
  faces.rear.elements.push(
    { id: 'gland-l', kind: 'groundStud', x: 70, y: 23.5, w: 16, h: 16, props: { gland: true, labelText: 'TRUNK L' } },
    { id: 'gland-r', kind: 'groundStud', x: 426, y: 23.5, w: 16, h: 16, props: { gland: true, labelText: 'TRUNK R' } },
  );
  addRackEars(faces, dims);
  const device: DeviceData = {
    id: 'corning-cch-01u',
    brand: 'corning',
    model: 'CCH-01U',
    name: 'Corning CCH-01U Fiber Patch Panel',
    category: 'patch-panel',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 4.5,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: '1U Slidable Fiber Patch Panel (LC/UPC · 2× CCH Panels)',
    datasheetNote: '496.5 × 47.11 × 433.0 mm (1U), accepts 2 CCH connector panels/cassettes (up to 48F max), front/rear sliding access.',
    whatIsIt: 'A 1U rack-mounted Closet Connector Housing (fiber patch panel) with a sliding tray accommodating two snap-in CCH panels—shown here populated with 12 duplex LC/UPC adapters (24 fibers).',
    useCases: ['Cross-connecting optical trunk cables to core switches and routers', 'High-density telecom POP and data center interconnect patching'],
    commonFaults: ['Uncapped unused LC adapters collect dust causing attenuation when later patched.', 'Tight bend radius (<30 mm) inside the rear tray raises 1550 nm macrobend loss.', 'Mixing OM3/OM4 multimode and OS2 single-mode patch cords on the same panel.'],
    unverified: false,
    ports,
    slots: [],
    leds: [],
    trays: [{ id: 'cch-cassette', label: '2× CCH Connector Panels (24F LC/UPC)', kind: 'cassette', capacityFibers: 24, adapterType: 'LC/UPC', portCount: 12 }],
    quiz: makeQuiz('corning-cch-01u', [
      ['How many CCH connector panels or cassettes fit inside the Corning CCH-01U?', ['1', '2', '4', '8'], 1, 'The 1U CCH housing holds 2 panels/cassettes (up to 48 fibers max).'],
      ['Why is a blue LC/UPC adapter used for standard switch SFP+ trunks?', ['Flat 0° UPC contact matches standard SFP+ LC transceivers', 'It carries power', 'It blocks 1310 nm', 'It converts copper'], 0, 'Most duplex Ethernet SFP/SFP+ transceivers use flat LC/UPC optics.'],
      ['Why must unused optical adapter dust caps remain installed?', ['Prevent dust contamination and accidental laser exposure', 'Hold rack ears together', 'Lower impedance', 'Increase bandwidth'], 0, 'Dust particles on 9 µm SM cores are the #1 cause of dirty link faults.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Overall dims (496.5 × 47.11 × 433.0 mm) and 2-panel CCH architecture match Corning CCH-01U datasheet.',
    sources: [{ title: 'Corning CCH-01U Spec Sheet', url: 'https://www.corning.com/optical-communications/worldwide/en/home/products/cables-and-hardware/housings/closet-connector-housings.html', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'Corning CCH-01U datasheet (496.5 × 47.11 × 433.0 mm)', baseEn: '1U Slide-Out Aluminum Housing', baseBn: '1U স্লাইড-আউট অ্যালুমিনিয়াম হাউজিং', coreEn: 'Dual CCH Cassette / Splice Module', coreBn: 'ডুয়াল CCH ক্যাসেট / স্প্লাইস মডিউল', coreSpec: '2× CCH panel bays (up to 48F)', faceEn: '12× LC/UPC Duplex Adapter Faceplate', faceBn: '১২× LC/UPC ডুপ্লেক্স ফেসপ্লেট', coverEn: 'Removable Top Access Lid', coverBn: 'খোলারযোগ্য উপরের ঢাকনা', hasRackEars: true }),
  });
}

// 3. CommScope CPP-UDDM-SL-1U-24 (760237040) Copper Patch Panel (VERIFIED datasheet dims)
{
  const dims = { width: 482.6, height: 44.45, depth: 119.38, rackUnits: 1 };
  const faces = emptyFaces(dims, 'blackAnodized', '#0f172a');
  const ports: PortData[] = [];
  for (let i = 0; i < 24; i++) {
    const x = 36 + i * 17.8;
    const id = `rj45-${i + 1}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 24, w: 14.2, h: 11.5, props: { subtype: 'rj45', labelText: `${i + 1}` } });
    ports.push({ id, label: `Port ${i + 1} · Cat6 RJ45`, type: 'RJ45', position: pos3('front', x, 24, dims), normal: FACE_NORMAL.front, speed: ['100M', '1G', '2.5G', '10G'], medium: 'copper', polish: 'N/A', role: 'access', passive: true, notes: 'Modular SL-series unshielded Cat6 keystone jack.' });
  }
  addRackEars(faces, dims);
  const device: DeviceData = {
    id: 'commscope-760237040',
    brand: 'commscope',
    model: '760237040 (CPP-UDDM-SL-1U-24)',
    name: 'CommScope 24-Port Cat6 Copper Patch Panel',
    category: 'patch-panel',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 1.15,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: '1U 24-Port Cat6 Unshielded RJ45 Patch Panel',
    datasheetNote: '482.6 × 44.45 × 119.38 mm (1U), 24× straight SL-series Cat6 modular ports, rear cable management bar.',
    whatIsIt: 'A 1U 19-inch straight copper patch panel accepting 24 unshielded Cat6 SL-series RJ45 keystone modules, terminating permanent horizontal building cabling cleanly in the rack.',
    useCases: ['Structured cabling termination for office/NOC switch racks', 'Organizing wall-drop runs separately from short flexible switch patch cords'],
    commonFaults: ['Untwisting twisted pairs >13 mm at the rear 110 IDC punch-down increases NEXT crosstalk.', 'Mixing T568A and T568B wiring causes crossed pairs.', 'Overtightening zip-ties on bundled Cat6 impairs alien crosstalk performance.'],
    unverified: false,
    ports,
    slots: [],
    leds: [],
    quiz: makeQuiz('commscope-760237040', [
      ['What is the maximum recommended untwist length at a Cat6 punch-down jack?', ['13 mm (0.5 in)', '50 mm', '100 mm', '150 mm'], 0, 'TIA-568 limits Cat6 pair untwisting to 13 mm to control near-end crosstalk (NEXT).'],
      ['Why use a patch panel instead of crimping RJ45 plugs straight onto solid wall cables?', ['Solid cable work-hardens and cracks when bent repeatedly', 'Patch panels boost speed', 'Keystones add PoE', 'No reason'], 0, 'Solid-conductor horizontal runs belong in fixed IDC terminations connected via stranded patch cords.'],
      ['What height in mm is a standard 1U rack patch panel?', ['44.45 mm (1.75 in)', '22 mm', '88.9 mm', '100 mm'], 0, '1 EIA-310 rack unit (1U) equals 1.75 inches / 44.45 mm.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (482.6 × 44.45 × 119.38 mm) and 24-port SL straight panel layout match CommScope 760237040 datasheet.',
    sources: [{ title: 'CommScope CPP-UDDM-SL-1U-24 (760237040) Datasheet', url: 'https://www.commscope.com/product-type/structured-cabling/copper-systems/panels/item760237040/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'CommScope 760237040 datasheet (482.6 × 44.45 × 119.38 mm)', baseEn: 'Rear Cable Management Support Bar', baseBn: 'পেছনের কেবল ম্যানেজমেন্ট বার', coreEn: '24× SL Series Cat6 IDC Jacks', coreBn: '২৪× SL সিরিজ Cat6 জ্যাক', coreSpec: 'T568A/B color-coded 110 IDC', faceEn: '1U 24-Port Powder-Coated Frame', faceBn: '1U ২৪-পোর্ট স্টিল ফ্রেম', coverEn: 'Port Designation Label Strip', coverBn: 'পোর্ট লেবেল স্ট্রিপ', hasRackEars: true }),
  });
}

// 4 & 5. Fixed SC/APC Optical Attenuators (5 dB and 10 dB)
for (const db of [5, 10] as const) {
  const dims = { width: 39, height: 12.7, depth: 10 };
  const faces = emptyFaces(dims, 'whiteAbsMatte', '#15803d');
  faces.left.elements.push({ id: 'sc-in', kind: 'port', portId: 'sc-in', x: 5, y: 6.35, w: 9, h: 8, props: { subtype: 'scApc', labelText: 'IN' } });
  faces.right.elements.push({ id: 'sc-out', kind: 'port', portId: 'sc-out', x: 5, y: 6.35, w: 9, h: 8, props: { subtype: 'scApc', labelText: 'OUT' } });
  faces.front.elements.push({ id: 'lbl', kind: 'label', x: 19.5, y: 6.35, w: 28, h: 7, props: { labelText: `${db} dB APC` } });

  const device: DeviceData = {
    id: `generic-attenuator-sc-apc-${db}db`,
    brand: 'netanatomy-lab',
    model: `REF-ATT-SCAPC-${db}DB`,
    name: `Generic SC/APC Fixed Optical Attenuator (${db} dB)`,
    category: 'attenuator',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 0.01,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: `Fixed ${db} dB Inline SC/APC Optical Attenuator`,
    datasheetNote: `Generic reference: 39 × 12.7 × 10 mm male-to-female SC/APC plug, ${db} dB ±0.5 dB attenuation (1260–1650 nm), ≥60 dB return loss.`,
    whatIsIt: `A passive single-mode inline SC/APC optical attenuator using doped fiber to drop optical signal power by exactly ${db} dB, protecting sensitive OLT/ONU/CATV photodiodes from receiver overload on short spans.`,
    useCases: [`Dropping hot Rx power on short FTTH test benches by ${db} dB`, 'Balancing signal levels across ODF links using high-power optics'],
    commonFaults: ['Forgetting an attenuator when using an 80 km ZR optic on a 2 m lab patch cord saturates or damages the receiver.', 'Inserting into a flat SC/UPC bulkhead scratches both ferrules.', 'Dirty ferrule tip adds extra loss on top of rated attenuation.'],
    unverified: true,
    ports: [
      { id: 'sc-in', label: 'SC/APC Male Input', type: 'SC/APC', position: pos3('left', 5, 6.35, dims), normal: FACE_NORMAL.left, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'uplink', passive: true, insertionLossDb: db, notes: `Inline doped-fiber attenuator plug (${db} dB).`, unverified: true },
      { id: 'sc-out', label: 'SC/APC Female Output', type: 'SC/APC', position: pos3('right', 5, 6.35, dims), normal: FACE_NORMAL.right, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, notes: 'Accepts SC/APC patch cord.', unverified: true },
    ],
    slots: [],
    leds: [],
    simulation: { mode: 'optical-attenuation', insertionLossDb: db, returnLossDb: 60, wavelengthsNm: [1310, 1490, 1550] },
    quiz: makeQuiz(`generic-attenuator-sc-apc-${db}db`, [
      [`When should you install a ${db} dB fixed optical attenuator?`, ['When incoming Rx optical power is too hot near overload', 'When fiber is broken', 'To boost weak signals', 'To split 1×8'], 0, 'Attenuators intentionally reduce excess optical power to keep receivers inside their dynamic range.'],
      ['What internal mechanism provides clean, low-reflection attenuation?', ['Ion-doped single-mode fiber stub', 'Loose air gap', 'Bent cable knot', 'Copper resistor'], 0, 'Doped fiber absorbs optical power evenly across wavelengths without modal reflection.'],
      ['Which ferrule polish matches a green attenuator housing?', ['APC (8° angled)', 'UPC (0° flat)', 'PC', 'Coax'], 0, 'Green SC housings always denote 8° angled APC polish.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: `Generic inline ${db} dB SC/APC fixed optical attenuator reference dimensions (~39 × 12.7 × 10 mm).`,
    sources: [{ title: 'Telcordia GR-910-CORE Optical Attenuator Reference', url: 'https://www.corning.com/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: `Fixed SC/APC ${db} dB optical attenuator`, baseEn: 'Green PBT Housing Half', baseBn: 'সবুজ PBT হাউজিং', coreEn: `Doped Fiber ${db} dB Element`, coreBn: `ডোপড ফাইবার ${db} dB উপাদান`, coreSpec: `${db} dB ±0.5 dB · ≥60 dB RL`, faceEn: 'Zirconia Split Sleeve', faceBn: 'জিরকোনিয়া স্প্লিট স্লিভ', coverEn: 'Latching Cap & Dust Plug', coverBn: 'ল্যাচিং ক্যাপ ও ডাস্ট প্লাগ' }),
  });
}

// 6. Generic Variable Optical Attenuator (VOA · LC/UPC)
{
  const dims = { width: 68, height: 14, depth: 26 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  faces.left.elements.push({ id: 'lc-in', kind: 'port', portId: 'lc-in', x: 13, y: 7, w: 12, h: 9, props: { subtype: 'lc', labelText: 'IN' } });
  faces.right.elements.push({ id: 'lc-out', kind: 'port', portId: 'lc-out', x: 13, y: 7, w: 12, h: 9, props: { subtype: 'lc', labelText: 'OUT' } });
  faces.top.elements.push({ id: 'voa-dial', kind: 'button', x: 34, y: 13, w: 18, h: 18, props: { buttonTag: 'voa-dial', labelText: '0-30dB' } });
  const device: DeviceData = {
    id: 'generic-voa-lc-upc',
    brand: 'netanatomy-lab',
    model: 'REF-VOA-LCUPC',
    name: 'Generic Variable Optical Attenuator (VOA · 0–30 dB)',
    category: 'attenuator',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'desktop',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 0.04,
    powerInput: 'Passive (Manual Dial)',
    powerW: 0,
    typicalIspRole: 'Variable Optical Attenuator (0–30 dB Manual Dial · LC/UPC)',
    datasheetNote: 'Generic reference design: inline LC/UPC manual screw/dial VOA adjustable across 0–30 dB for bench/lab receiver stress testing.',
    whatIsIt: 'A passive inline Variable Optical Attenuator with a knurled thumbwheel dial that smoothly adjusts optical loss from ~1 dB up to 30 dB—used by engineers to verify receiver sensitivity and optical alarm thresholds.',
    useCases: ['Testing ONU/SFP LOS alarm drop-off threshold in NOC labs', 'Simulating long-haul fiber attenuation on a short desk jumper'],
    commonFaults: ['Forgetting VOA dial left cranked to 25 dB causes mystery link-down on next test.', 'Dust contamination inside open bulkhead during frequent test swaps.', 'Exceeding max optical power rating damages the internal variable filter.'],
    unverified: true,
    ports: [
      { id: 'lc-in', label: 'LC/UPC Input', type: 'LC/UPC', position: pos3('left', 13, 7, dims), normal: FACE_NORMAL.left, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'uplink', passive: true, notes: 'Optical input port.', unverified: true },
      { id: 'lc-out', label: 'LC/UPC Output', type: 'LC/UPC', position: pos3('right', 13, 7, dims), normal: FACE_NORMAL.right, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'access', passive: true, notes: 'Attenuated optical output port.', unverified: true },
    ],
    slots: [],
    leds: [],
    simulation: { mode: 'variable-optical-attenuation', insertionLossDb: 1.5, returnLossDb: 50, wavelengthsNm: [1310, 1550] },
    quiz: makeQuiz('generic-voa-lc-upc', [
      ['What is the key lab advantage of a VOA over a fixed attenuator?', ['Continuously dialable loss (e.g., 1–30 dB) for threshold testing', 'Amplifies weak lasers', 'Converts LC to RJ45', 'Powered by PoE'], 0, 'VOAs let engineers sweep attenuation smoothly to find exact LOS/BER thresholds.'],
      ['What mistake commonly causes surprise low Rx power after lab work?', ['Leaving the VOA dial turned up high', 'Using OS2 fiber', 'Using LC/UPC', 'Capping unused ports'], 0, 'Always verify VOA dial position with an optical power meter before trusting a reading.'],
      ['Typical minimum insertion loss when a manual VOA is dialed to minimum?', ['~0.8–1.5 dB', '0.00 dB exactly', '10 dB', '25 dB'], 0, 'Internal optics add a baseline minimum insertion loss even at the lowest setting.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic inline manual LC/UPC Variable Optical Attenuator reference design.',
    sources: [{ title: 'Variable Optical Attenuator Test Bench Reference', url: 'https://www.itu.int/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Manual inline LC/UPC VOA (0–30 dB)', baseEn: 'Anodized Body Base', baseBn: 'অ্যানোডাইজড বেস', coreEn: 'Neutral-Density Variable Filter', coreBn: 'ভেরিয়েবল অপটিক্যাল ফিল্টার', coreSpec: '0–30 dB adjustable · 1310/1550 nm', faceEn: 'LC/UPC Bulkhead Sleeves', faceBn: 'LC/UPC বাল্কহেড স্লিভ', coverEn: 'Knurled Adjustment Dial & Lid', coverBn: 'ঘূর্ণায়মান ডায়াল ও ঢাকনা' }),
  });
}

// 7. Generic 1U 8-Ch CWDM Mux/Demux
{
  const dims = { width: 440, height: 44, depth: 150, rackUnits: 1 };
  const faces = emptyFaces(dims, 'blackAnodized', '#1e293b');
  const ports: PortData[] = [];
  const wavelengths = [1470, 1490, 1510, 1530, 1550, 1570, 1590, 1610];
  wavelengths.forEach((wl, i) => {
    const x = 66 + i * 32;
    const id = `ch-${wl}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 22, w: 14, h: 10.5, props: { subtype: 'lc', labelText: `${wl}` } });
    ports.push({ id, label: `CH ${wl} nm · LC/UPC Duplex`, type: 'LC/UPC', position: pos3('front', x, 22, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'access', passive: true, wavelengthNm: [wl], insertionLossDb: 2.5, notes: `ITU-T G.694.2 CWDM channel (${wl} nm ±6.5 nm).`, unverified: true });
  });
  faces.front.elements.push(
    { id: 'mon', kind: 'port', portId: 'mon', x: 356, y: 22, w: 14, h: 10.5, props: { subtype: 'lc', labelText: 'MON' } },
    { id: 'com', kind: 'port', portId: 'com', x: 392, y: 22, w: 14, h: 10.5, props: { subtype: 'lc', labelText: 'COM' } },
  );
  ports.push(
    { id: 'mon', label: 'MON (20 dB Tap) · LC/UPC', type: 'LC/UPC', position: pos3('front', 356, 22, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'monitor', passive: true, insertionLossDb: 20, notes: '2% optical monitor tap for OSA/OPM without cutting live traffic.', unverified: true },
    { id: 'com', label: 'COM Line Port · LC/UPC', type: 'LC/UPC', position: pos3('front', 392, 22, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'uplink', passive: true, wavelengthNm: wavelengths, insertionLossDb: 2.5, notes: 'Common trunk fiber carrying all 8 multiplexed CWDM wavelengths.', unverified: true },
  );
  addRackEars(faces, dims);
  const device: DeviceData = {
    id: 'generic-cwdm-mux-8ch-1u',
    brand: 'netanatomy-lab',
    model: 'REF-CWDM-8CH-1U',
    name: 'Generic 1U 8-Ch CWDM Mux/Demux (1470–1610 nm)',
    category: 'wdm',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 2.1,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: 'Passive 8-Channel CWDM Optical Multiplexer / Demultiplexer',
    datasheetNote: 'Generic 1U rack chassis: ITU-T G.694.2 20 nm grid (1470–1610 nm), LC/UPC duplex, ~2.5 dB typ IL, 20 dB MON tap.',
    whatIsIt: 'A passive Coarse Wavelength Division Multiplexer (CWDM) combining up to 8 independent 1G/10G colored SFP/SFP+ wavelengths onto a single duplex single-mode fiber trunk.',
    useCases: ['Multiplying fiber capacity 8× on leased dark-fiber metro rings', 'Separating enterprise customer circuits over shared backbone cores'],
    commonFaults: ['Plugging an uncolored grey 1310 nm optic into a 1550 nm CWDM filter port blocks light entirely.', 'Mismatched channel wavelengths between East and West mux units.', 'Confusing the 20 dB MON port with the COM line trunk.'],
    unverified: true,
    ports,
    slots: [],
    leds: [],
    simulation: { mode: 'wdm-mux', insertionLossDb: 2.5, returnLossDb: 45, wavelengthsNm: wavelengths },
    quiz: makeQuiz('generic-cwdm-mux-8ch-1u', [
      ['What is the standard channel spacing of ITU-T G.694.2 CWDM?', ['20 nm', '0.8 nm (100 GHz)', '200 nm', '5 nm'], 0, 'CWDM spaces channels widely at 20 nm so low-cost uncooled lasers stay inside passbands.'],
      ['What happens if you plug a standard 1310 nm optic into the 1550 nm port?', ['Thin-film filter rejects the wavelength (no link)', 'Converts to 1550 nm', 'Burns the laser', 'Adds 1 dB only'], 0, 'Each CWDM port passes only its rated wavelength ±6.5 nm.'],
      ['What is the purpose of the MON port on a WDM chassis?', ['Non-intrusive optical power / spectrum monitoring (~20 dB tap)', 'AC power input', 'Management Ethernet', 'Extra customer port'], 0, 'The MON port taps ~1–2% of line power for live troubleshooting.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 1U 8-ch CWDM Mux/Demux reference design (1470–1610 nm, 20 nm spacing).',
    sources: [{ title: 'ITU-T G.694.2 CWDM Spectral Grid', url: 'https://www.itu.int/rec/T-REC-G.694.2', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: '8-Ch CWDM Mux/Demux (1470–1610 nm)', baseEn: '1U Rack Tray Base', baseBn: '1U র‍্যাক ট্রে বেস', coreEn: 'Thin-Film Filter (TFF) Array', coreBn: 'থিন-ফিল্ম ফিল্টার (TFF) অ্যারে', coreSpec: '8× 20 nm passband filters · ~2.5 dB IL', faceEn: 'LC/UPC Mux/COM/MON Panel', faceBn: 'LC/UPC প্যানেল', coverEn: 'Sealed Dust Cover', coverBn: 'সিলড ডাস্ট কভার', hasRackEars: true }),
  });
}

// 8. Generic LGX 8-Ch DWDM Mux/Demux Cassette
{
  const dims = { width: 130, height: 29, depth: 100 };
  const faces = emptyFaces(dims, 'brushedAluminium', '#cbd5e1');
  const ports: PortData[] = [];
  const dwdmChs = ['C21', 'C22', 'C23', 'C24', 'C25', 'C26', 'C27', 'C28'];
  dwdmChs.forEach((ch, i) => {
    const x = 14 + i * 12;
    const id = `dwdm-${ch.toLowerCase()}`;
    faces.front.elements.push({ id, kind: 'port', portId: id, x, y: 14.5, w: 9.5, h: 8.5, props: { subtype: 'lc', labelText: ch } });
    ports.push({ id, label: `${ch} · 100 GHz DWDM`, type: 'LC/UPC', position: pos3('front', x, 14.5, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'access', passive: true, insertionLossDb: 2.5, notes: `ITU-T G.694.1 100 GHz C-band DWDM channel ${ch}.`, unverified: true });
  });
  faces.front.elements.push({ id: 'com', kind: 'port', portId: 'com', x: 116, y: 14.5, w: 9.5, h: 8.5, props: { subtype: 'lc', labelText: 'COM' } });
  ports.push({ id: 'com', label: 'COM Line · LC/UPC', type: 'LC/UPC', position: pos3('front', 116, 14.5, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'uplink', passive: true, insertionLossDb: 2.5, notes: 'Multiplexed DWDM trunk line.', unverified: true });
  const device: DeviceData = {
    id: 'generic-dwdm-mux-8ch-lgx',
    brand: 'netanatomy-lab',
    model: 'REF-DWDM-8CH-LGX',
    name: 'Generic 8-Ch DWDM Mux/Demux (LGX Cassette)',
    category: 'wdm',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 0.45,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: 'Dense WDM (100 GHz C-Band) LGX Mux/Demux Module',
    datasheetNote: 'Compact LGX cassette (130 × 29 × 100 mm), ITU 100 GHz C21–C28 channels (~0.8 nm spacing), ≤2.5 dB IL.',
    whatIsIt: 'A compact LGX optical cassette that densely packs 8 C-band channels (0.8 nm / 100 GHz spacing) around 1550 nm onto one trunk—ideal for EDFA-amplified long-haul ISP backbones.',
    useCases: ['Long-haul nationwide backbone links paired with EDFA optical amplifiers', 'Scaling beyond 8/18 CWDM channels on scarce fiber routes'],
    commonFaults: ['Uncooled lasers drift off the tight 0.8 nm DWDM passband.', 'Connecting a C21 optic into a C22 slot causes total signal loss.', 'Missing optical dispersion compensation on >40 km 10G NRZ links.'],
    unverified: true,
    ports,
    slots: [],
    leds: [],
    simulation: { mode: 'dwdm-mux', insertionLossDb: 2.5, returnLossDb: 45, wavelengthsNm: [1560.6, 1559.8, 1559.0, 1558.2, 1557.4, 1556.6, 1555.8, 1555.0] },
    quiz: makeQuiz('generic-dwdm-mux-8ch-lgx', [
      ['How tightly spaced are ITU 100 GHz DWDM channels in nanometers?', ['~0.8 nm', '20 nm', '50 nm', '100 nm'], 0, 'DWDM packs dozens of wavelengths tightly inside the 1530–1565 nm C-band (~0.8 nm apart).'],
      ['Why can DWDM spans travel much farther than CWDM spans?', ['C-band DWDM signals can be boosted by EDFA amplifiers', 'CWDM cannot use SMF', 'DWDM uses copper', 'DWDM needs no lasers'], 0, 'EDFAs amplify the entire 1530–1565 nm C-band simultaneously without O-E-O regeneration.'],
      ['What laser feature is required for DWDM transceivers?', ['Temperature-stabilized (cooled) wavelength lock', 'LED light source', 'Uncooled FP laser', '850 nm VCSEL'], 0, 'Precise TEC cooling holds the laser strictly inside its narrow 100 GHz filter passband.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic compact LGX 8-ch DWDM Mux/Demux cassette reference design.',
    sources: [{ title: 'ITU-T G.694.1 DWDM Spectral Grid', url: 'https://www.itu.int/rec/T-REC-G.694.1', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: '8-Ch DWDM LGX cassette', baseEn: 'LGX Aluminum Cassette Base', baseBn: 'LGX অ্যালুমিনিয়াম ক্যাসেট বেস', coreEn: 'AWG / TFF C-Band Filter', coreBn: 'AWG / TFF C-ব্যান্ড ফিল্টার', coreSpec: '100 GHz spacing · C21–C28', faceEn: 'LC/UPC Adapter Plate', faceBn: 'LC/UPC অ্যাডাপ্টার প্লেট', coverEn: 'Cassette Shield Cover', coverBn: 'ক্যাসেট শিল্ড কভার' }),
  });
}

// 9. Generic PON WDM / Triplexer Filter
{
  const dims = { width: 100, height: 24, depth: 80 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  faces.front.elements.push(
    { id: 'pon-in', kind: 'port', portId: 'pon-in', x: 24, y: 12, w: 12, h: 10, props: { subtype: 'scApc', labelText: '1310/1490' } },
    { id: 'catv-in', kind: 'port', portId: 'catv-in', x: 50, y: 12, w: 12, h: 10, props: { subtype: 'scApc', labelText: '1550 CATV' } },
    { id: 'com-out', kind: 'port', portId: 'com-out', x: 76, y: 12, w: 12, h: 10, props: { subtype: 'scApc', labelText: 'COM ODN' } },
  );
  faces.top.elements.push({ id: 'lbl', kind: 'label', x: 50, y: 40, w: 72, h: 14, props: { labelText: 'PON WDM FILTER' } });
  const device: DeviceData = {
    id: 'generic-pon-wdm-triplexer',
    brand: 'netanatomy-lab',
    model: 'REF-PON-WDM-1550',
    name: 'Generic PON WDM / Triplexer Filter (1310/1490 + 1550 nm)',
    category: 'wdm',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'wall',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 0.14,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: 'Passive PON + CATV Overlay WDM Filter (FWDM)',
    datasheetNote: 'Generic passive FWDM coupler: combines GPON (1310/1490 nm) and CATV RF video (1550 nm) onto a single SC/APC ODN fiber.',
    whatIsIt: 'A passive three-port filter WDM coupler combining bidirectional GPON/EPON data (1310 nm up / 1490 nm down) with high-power 1550 nm CATV overlay onto one subscriber fiber.',
    useCases: ['Triple-play FTTH combining Internet + Voice + analog/DVB-C RF video', 'Injecting 1550 nm EDFA video downstream of an OLT PON port'],
    commonFaults: ['Connecting 1550 nm EDFA straight into an OLT PON port without the WDM filter damages the OLT receiver.', 'Using SC/UPC instead of green SC/APC degrades CATV CNR due to back-reflection.'],
    unverified: true,
    ports: [
      { id: 'pon-in', label: 'GPON/EPON (1310/1490 nm)', type: 'SC/APC', position: pos3('front', 24, 12, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'uplink', passive: true, wavelengthNm: [1310, 1490], insertionLossDb: 0.8, notes: 'Pass port for OLT data wavelengths.', unverified: true },
      { id: 'catv-in', label: 'CATV Overlay (1550 nm)', type: 'SC/APC', position: pos3('front', 50, 12, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'uplink', passive: true, wavelengthNm: [1550], insertionLossDb: 0.8, notes: 'Reflect port for 1550 nm video overlay.', unverified: true },
      { id: 'com-out', label: 'COM ODN Line · SC/APC', type: 'SC/APC', position: pos3('front', 76, 12, dims), normal: FACE_NORMAL.front, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, wavelengthNm: [1310, 1490, 1550], insertionLossDb: 0.9, notes: 'Combined triple-play output to splitter/subscribers.', unverified: true },
    ],
    slots: [],
    leds: [],
    simulation: { mode: 'fw-wdm', insertionLossDb: 0.8, returnLossDb: 55, wavelengthsNm: [1310, 1490, 1550] },
    quiz: makeQuiz('generic-pon-wdm-triplexer', [
      ['Which wavelengths are combined by a classic GPON + CATV WDM coupler?', ['1310/1490 nm data + 1550 nm video', '850 nm + 1310 nm', '1270/1577 only', '2.4 GHz + 5 GHz'], 0, 'GPON uses 1310/1490 nm while CATV video overlays cleanly at 1550 nm.'],
      ['Why is SC/APC mandatory on CATV 1550 nm overlay networks?', ['Minimizes optical back-reflection that ruins video SNR/CNR', 'Increases voltage', 'Reduces diameter', 'Required by PoE'], 0, 'RF video lasers are extremely sensitive to Fresnel reflections; 8° APC keeps RL ≥60 dB.'],
      ['Is power required to operate a passive FWDM coupler?', ['No (fully passive optical filter)', '12V DC', '-48V DC', 'PoE+'], 0, 'Dichroic thin-film glass filters separate wavelengths without electricity.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 3-port PON WDM / triplexer filter reference design.',
    sources: [{ title: 'ITU-T G.984.5 Enhancement Band Filter Reference', url: 'https://www.itu.int/rec/T-REC-G.984.5', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'PON WDM 1310/1490 + 1550 nm filter', baseEn: 'ABS Module Base', baseBn: 'ABS মডিউল বেস', coreEn: 'Dichroic FWDM Glass Filter', coreBn: 'ডাইক্রোইক FWDM গ্লাস ফিল্টার', coreSpec: '1310/1490 pass · 1550 reflect · ≤0.9 dB', faceEn: '3× SC/APC Bulkhead Plate', faceBn: '৩× SC/APC প্লেট', coverEn: 'Protective Lid', coverBn: 'সুরক্ষা ঢাকনা' }),
  });
}

// 10. CommScope FOSC 400 B2 Dome Splice Closure (VERIFIED datasheet dims)
{
  const dims = { width: 150, height: 540, depth: 150 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#111827');
  faces.bottom.elements.push(
    { id: 'oval-port', kind: 'groundStud', x: 52, y: 75, w: 32, h: 24, props: { gland: true, labelText: 'OVAL MAIN' } },
    { id: 'round-1', kind: 'groundStud', x: 102, y: 52, w: 22, h: 22, props: { gland: true, labelText: 'DROP 1' } },
    { id: 'round-2', kind: 'groundStud', x: 102, y: 98, w: 22, h: 22, props: { gland: true, labelText: 'DROP 2' } },
  );
  faces.front.elements.push(
    { id: 'clamp-lbl', kind: 'label', x: 75, y: 470, w: 92, h: 18, props: { labelText: 'FOSC 400 B2' } },
  );
  const device: DeviceData = {
    id: 'commscope-fosc-400-b2',
    brand: 'commscope',
    model: 'FOSC 400 B2',
    name: 'CommScope FOSC 400 B2 Dome Splice Closure',
    category: 'splice-closure',
    formFactor: 'outdoor',
    ruSize: '0U',
    railType: 'pole',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 2.3,
    powerInput: 'Passive (Weather-Sealed IP68)',
    powerW: 0,
    typicalIspRole: 'Outdoor Aerial / Manhole Fiber Optic Splice Closure (96F)',
    datasheetNote: '540 mm length × 150 mm body diameter (180 mm w/ clamp), 1 oval main port + 2 round branch ports, 96 single-fusion splice capacity.',
    whatIsIt: 'A rugged weather-sealed dome fiber optic splice closure protecting fusion splices underground, in handholes, or on aerial poles. Heat-shrink sleeves seal 1 uncut oval feeder port and 2 round branch ports.',
    useCases: ['Straight-through or mid-span branching of 48–96F backbone fibers', 'Outdoor aerial/underground restoration after fiber cuts'],
    commonFaults: ['Poorly heated shrink sleeves allow water ingress into splice trays, causing freezing/macrobend loss.', 'Missing armored cable central strength-member grounding causes lightning damage.', 'Pinched O-ring gasket during clamp re-closure breaks IP68 seal.'],
    unverified: false,
    ports: [],
    slots: [],
    leds: [],
    trays: [{ id: 'fosc-tray-b', label: 'FOSC B-Size Hinged Splice Trays (up to 4×)', kind: 'splice-tray', capacityFibers: 96 }],
    quiz: makeQuiz('commscope-fosc-400-b2', [
      ['What is the maximum single-fusion splice capacity of the CommScope FOSC 400 B2?', ['24 splices', '48 splices', '96 splices', '288 splices'], 2, 'The FOSC 400 B2 supports up to 96 single-fusion (or 144 mass-fusion) splices.'],
      ['What cable entry ports are molded into the FOSC 400 B2 base?', ['1 oval main + 2 round branch ports', '16 SC/APC ports', '24 RJ45 ports', '1 coax port'], 0, 'The oval port lets uncut looped feeder cables enter and exit while round ports branch off.'],
      ['What is the #1 field failure after re-opening a dome closure?', ['Pinched O-ring or poorly shrunk port sleeve allowing water ingress', 'Wi-Fi interference', 'Overheating', 'Low voltage'], 0, 'Always inspect/clean the base O-ring before latching the clamp ring.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (540 mm H × 150 mm body dia), port layout (1 oval + 2 round), and 96-splice rating match CommScope FOSC 400 B2 datasheet.',
    sources: [{ title: 'CommScope FOSC 400 B2 Datasheet', url: 'https://www.commscope.com/product-type/cabinets-panels-enclosures/closures-terminals/fiber-optic-splice-closures/itemfosc-400-b2/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'CommScope FOSC 400 B2 (540 × 150 mm dome, 96F)', baseEn: 'Port Base & O-Ring Collar', baseBn: 'পোর্ট বেস ও O-রিং কলার', coreEn: '4× Hinged Fusion Splice Trays', coreBn: '৪× ফিউশন স্প্লাইস ট্রে', coreSpec: 'Up to 96 single-fusion splices', faceEn: 'Heat-Shrink Entry Ports (1 Oval + 2 Round)', faceBn: 'হিট-শ্রিঙ্ক কেবল পোর্ট', coverEn: 'IP68 Molded Dome Cap + Clamp Ring', coverBn: 'IP68 ডোম ক্যাপ ও ক্ল্যাম্প রিং' }),
  });
}

// 11. Generic Outdoor 16-Port FDB / NAP Box
{
  const dims = { width: 260, height: 310, depth: 92 };
  const faces = emptyFaces(dims, 'whiteAbsMatte', '#e2e8f0');
  faces.front.elements.push(
    { id: 'latch-t', kind: 'button', x: 248, y: 100, w: 14, h: 32, props: { buttonTag: 'enclosure-latch', labelText: 'LATCH 1' } },
    { id: 'latch-b', kind: 'button', x: 248, y: 210, w: 14, h: 32, props: { buttonTag: 'enclosure-latch', labelText: 'LATCH 2' } },
    { id: 'lbl', kind: 'label', x: 130, y: 120, w: 120, h: 22, props: { labelText: 'FDB / NAP · 16P' } },
  );
  const ports: PortData[] = [];
  for (let i = 0; i < 8; i++) {
    const x = 32 + i * 26;
    const id = `nap-drop-${i + 1}`;
    faces.bottom.elements.push({ id, kind: 'port', portId: id, x, y: 46, w: 12, h: 10, props: { subtype: 'scApc', portCount: 2, labelText: `${i * 2 + 1}-${i * 2 + 2}` } });
    ports.push({ id, label: `Drop Ports ${i * 2 + 1}–${i * 2 + 2} · SC/APC`, type: 'SC/APC', position: pos3('bottom', x, 46, dims), normal: FACE_NORMAL.bottom, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, insertionLossDb: 0.2, notes: '2× bottom-exiting weather-booted FTTH drop adapters.', unverified: true });
  }
  faces.bottom.elements.push(
    { id: 'feeder-gland', kind: 'groundStud', x: 238, y: 46, w: 20, h: 20, props: { gland: true, labelText: 'FEEDER' } },
  );
  const device: DeviceData = {
    id: 'generic-fdb-nap-16p',
    brand: 'netanatomy-lab',
    model: 'REF-FDB-NAP16',
    name: 'Generic 16-Port Outdoor FDB / NAP Box (IP65)',
    category: 'fdb-box',
    formFactor: 'outdoor',
    ruSize: '0U',
    railType: 'pole',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 1.45,
    powerInput: 'Passive (IP65 Outdoor)',
    powerW: 0,
    typicalIspRole: 'Last-Mile FTTH Fiber Distribution Box / NAP (1×16 Splitter)',
    datasheetNote: 'Generic wall/pole IP65 PC/ABS enclosure (260 × 310 × 92 mm): houses 1×16 PLC splitter + 16× bottom SC/APC subscriber drop exits.',
    whatIsIt: 'An outdoor pole- or wall-mounted Fiber Distribution Box (also called NAP/FAT/TJ box) positioned near subscriber homes, holding a 1×16 PLC splitter and weatherproof exits for up to 16 customer drop cables.',
    useCases: ['Final FTTH distribution node serving 8–16 residential ONU drops', 'Neighborhood pole-mounted fiber access point across ISP networks'],
    commonFaults: ['Door latch left unfastened allows rainwater and ants/insects to foul adapters.', 'Excessively bent GJXH drop cables exiting bottom grommets raise loss.', 'Unlabeled subscriber drops complicate fault tracing during outages.'],
    unverified: true,
    ports,
    slots: [],
    leds: [],
    trays: [{ id: 'nap-tray', label: '1×16 PLC Splitter + Splice Tray', kind: 'splice-tray', capacityFibers: 16, adapterType: 'SC/APC', portCount: 16 }],
    quiz: makeQuiz('generic-fdb-nap-16p', [
      ['What passive device normally sits inside a 16-port NAP/FDB box?', ['1×16 PLC optical splitter', '24-port Ethernet switch', 'PoE injector', 'Coax amplifier'], 0, 'A 1×16 PLC splitter divides the feeder fiber evenly to feed 16 customer drops.'],
      ['Why do drop ports exit from the BOTTOM of an outdoor FDB box?', ['Prevents rain from dripping straight into adapters', 'Easier to see from the sky', 'Higher speed', 'Cooling'], 0, 'Bottom cable exits with drip loops prevent gravity-fed rainwater ingress.'],
      ['Typical insertion loss of an internal 1×16 PLC splitter?', ['~13.8 dB', '~3.5 dB', '~0.2 dB', '~28 dB'], 0, 'A balanced 1×16 PLC splitter introduces ~13.7–14.0 dB nominal loss per port.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 8 },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic outdoor IP65 16-port FDB/NAP distribution box reference design.',
    sources: [{ title: 'FTTH Distribution Terminal Reference (IEC 61753)', url: 'https://www.iec.ch/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Outdoor IP65 16P FDB/NAP box', baseEn: 'Wall/Pole Rear Enclosure Box', baseBn: 'ওয়াল/পোল পেছনের বক্স', coreEn: '1×16 PLC Splitter & Flip Tray', coreBn: '১×১৬ PLC স্প্লিটার ও ট্রে', coreSpec: '1×16 PLC (~13.8 dB) + splice slots', faceEn: '16× SC/APC Drop Exit Plate', faceBn: '১৬× SC/APC ড্রপ প্লেট', coverEn: 'IP65 Hinged Door + Dual Latches', coverBn: 'IP65 কব্জাযুক্ত দরজা ও ল্যাচ' }),
  });
}

// 12. Generic 4-Way 75Ω Coaxial RF Splitter
{
  const dims = { width: 86, height: 49, depth: 16.5 };
  const faces = emptyFaces(dims, 'brushedAluminium', '#94a3b8');
  faces.top.elements.push(
    { id: 'rf-in', kind: 'port', portId: 'rf-in', x: 43, y: 8.25, w: 12, h: 12, props: { subtype: 'coax', labelText: 'IN' } },
  );
  const ports: PortData[] = [
    { id: 'rf-in', label: 'RF IN · F-Type Coax (75Ω)', type: 'coax', position: pos3('top', 43, 8.25, dims), normal: FACE_NORMAL.top, speed: ['5–1002 MHz'], medium: 'copper', polish: 'N/A', role: 'uplink', passive: true, insertionLossDb: 7.5, notes: 'Incoming HFC RG6 coaxial input port.', unverified: true },
  ];
  for (let i = 0; i < 4; i++) {
    const x = 14 + i * 19.3;
    const id = `rf-out-${i + 1}`;
    faces.bottom.elements.push({ id, kind: 'port', portId: id, x, y: 8.25, w: 12, h: 12, props: { subtype: 'coax', labelText: `OUT ${i + 1}` } });
    ports.push({ id, label: `OUT ${i + 1} · -7.5 dB F-Type`, type: 'coax', position: pos3('bottom', x, 8.25, dims), normal: FACE_NORMAL.bottom, speed: ['5–1002 MHz'], medium: 'copper', polish: 'N/A', role: 'access', passive: true, insertionLossDb: 7.5, notes: 'Balanced 4-way split output (-7.5 dB nominal).', unverified: true });
  }
  faces.front.elements.push(
    { id: 'lbl', kind: 'label', x: 43, y: 24.5, w: 66, h: 16, props: { labelText: '4-WAY · 5-1002 MHz' } },
    { id: 'gnd', kind: 'groundStud', x: 74, y: 12, w: 7, h: 7, props: { labelText: 'GND' } },
  );
  const device: DeviceData = {
    id: 'generic-coax-splitter-4way',
    brand: 'netanatomy-lab',
    model: 'REF-COAX-1X4',
    name: 'Generic 4-Way Coaxial RF Splitter (5–1002 MHz)',
    category: 'coax-splitter',
    formFactor: 'compact',
    ruSize: '0U',
    railType: 'wall',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 0.08,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: '75Ω F-Type 4-Way CATV / DOCSIS Coaxial Splitter',
    datasheetNote: '86 × 49 × 16.5 mm zinc die-cast housing, 1× IN + 4× OUT 75Ω F-type threaded ports, 5–1002 MHz, ~7.5 dB nominal loss per port.',
    whatIsIt: 'A passive die-cast zinc 4-way RF splitter dividing one 75-ohm coaxial broadband/CATV cable drop into four balanced outputs (~7.5 dB insertion loss per output).',
    useCases: ['Distributing CATV / DOCSIS cable drops to multiple rooms', 'RF signal level budgeting alongside DOCSIS 3.1 cable modems'],
    commonFaults: ['Uncapped unused output ports act as antennas pulling ingress noise into the upstream return path.', 'Loose F-connector barrel nut causes intermittent SNR dips.', 'Missing grounding screw exposes subscriber gear to surge damage.'],
    unverified: true,
    ports,
    slots: [],
    leds: [],
    simulation: { mode: 'rf-splitter', insertionLossDb: 7.5, returnLossDb: 18 },
    quiz: makeQuiz('generic-coax-splitter-4way', [
      ['What is the nominal insertion loss per output of a balanced 4-way coax splitter?', ['~7.0–7.5 dB', '~3.5 dB', '~1.0 dB', '~14 dB'], 0, 'Splitting power 4 ways drops signal by 6 dB theoretically plus ~1–1.5 dB internal transformer loss.'],
      ['Why should unused ports on a coax splitter be capped with 75Ω terminators?', ['Prevents RF reflections and ingress noise', 'Increases voltage', 'Reduces loss to 0 dB', 'Blocks DC'], 0, 'Open coaxial ports reflect energy and admit stray wireless interference.'],
      ['What happens if you daisy-chain two 4-way splitters in series?', ['Total ~15 dB drop (can drop modem offline)', 'Signal doubles', 'Zero extra loss', 'Higher SNR'], 0, 'Insertion losses add together directly in decibels (~7.5 + ~7.5 = ~15 dB).'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 4-way 5–1002 MHz F-type coaxial splitter matching standard zinc die-cast enclosure (~86 × 49 × 16.5 mm).',
    sources: [{ title: 'SCTE Coaxial RF Splitter Reference', url: 'https://www.scte.org/', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makePassivePartsTree(device.id, dims, { documentedLayout: false, sourceSummary: '4-way 5–1002 MHz coaxial RF splitter', baseEn: 'Zinc Die-Cast Housing', baseBn: 'জিঙ্ক ডাই-কাস্ট বডি', coreEn: 'Ferrite RF Transformer PCB', coreBn: 'ফেরাইট RF ট্রান্সফরমার PCB', coreSpec: '5–1002 MHz · ~7.5 dB nominal', faceEn: '5× 75Ω F-Type Bulkhead Collars', faceBn: '৫× ৭৫Ω F-টাইপ কানেক্টর', coverEn: 'Soldered EMI Shield Plate', coverBn: 'সোল্ডার্ড EMI শিল্ড প্লেট' }),
  });
}

fs.writeFileSync(OUT_DEVICES_FILE, JSON.stringify(specs.map((s) => s.device), null, 2) + '\n', 'utf-8');
for (const s of specs) {
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.json`), JSON.stringify(buildRef(s.device, s.sources, s.refVerified, s.refNotes), null, 2) + '\n', 'utf-8');
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.parts.json`), JSON.stringify(s.partsTree, null, 2) + '\n', 'utf-8');
}
console.log(`[generate-batch-b] Wrote ${specs.length} passive devices, ${specs.length} 6-face refs, and ${specs.length} parts trees.`);

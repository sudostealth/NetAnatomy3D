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

const OUT_DEVICES_FILE = path.resolve(process.cwd(), 'src/data/devices/batch-c-test.json');
const OUT_REF_DIR = path.resolve(process.cwd(), 'src/data/reference');
const TODAY = '2026-12-22';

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
  let color = 'Slate powder-coated enclosure';
  let material = 'ABS / anodized aluminum';

  if (el.kind === 'port') {
    if (sub === 'coax') {
      kind = 'port';
      shape = 'round';
      color = 'Nickel-plated F-type barrel + white PTFE';
      material = 'Nickel-plated zinc/brass + PTFE';
    } else if (sub === 'scApc') {
      kind = 'port';
      color = 'Green SC/APC test adapter';
      material = 'PBT green housing + zirconia ferrule sleeve';
    } else if (sub === 'scUpc') {
      kind = 'port';
      color = 'Blue SC/UPC test adapter';
      material = 'PBT blue housing + zirconia ferrule sleeve';
    } else if (sub === 'lc') {
      kind = 'port';
      color = 'Blue LC/UPC duplex adapter';
      material = 'PBT blue housing + 1.25 mm ceramic sleeve';
    } else if (sub === 'sfpPlus') {
      kind = 'sfp-cage';
      color = 'Brushed nickel SFP+ EMI cage';
      material = 'Stainless steel EMI shield';
    } else if (sub === 'usbA' || sub === 'usbC') {
      kind = 'usb';
      color = 'Silver USB shell';
      material = 'Nickel-plated steel shell';
    } else if (sub === 'dc-barrel') {
      kind = 'dc-jack';
      shape = 'round';
      color = 'Black DC barrel jack';
      material = 'Molded thermoplastic + brass pin';
    } else {
      kind = 'port';
      color = 'Black RJ45 / shielded jack + gold pins';
      material = '8P8C polycarbonate + gold-plated bronze pins';
    }
  } else if (el.kind === 'lcd') {
    kind = 'lcd';
    color = 'Backlit instrument LCD display';
    material = 'Glass LCD + dark ABS bezel';
  } else if (el.kind === 'led') {
    kind = 'led';
    shape = 'round';
    color = `${String(el.props?.ledColor ?? 'green')} status LED`;
    material = 'Translucent epoxy dome';
  } else if (el.kind === 'button') {
    kind = 'button';
    color = 'Rubberized tactile keypad button';
    material = 'Silicone elastomer / ABS';
  } else if (el.kind === 'psu-bay') {
    kind = 'psu';
    color = 'Black IEC C14 AC inlet';
    material = 'Flame-retardant nylon + brass blades';
  } else if (el.kind === 'fan') {
    kind = 'fan';
    shape = 'round';
    color = 'Matte black axial fan grille';
    material = 'PBT fan frame + steel wire guard';
  } else if (el.kind === 'rackEar') {
    kind = 'rack-ear';
    color = 'Slate powder-coated steel';
    material = 'EIA-310 steel bracket';
  } else if (el.kind === 'vent') {
    kind = 'vent';
    color = 'Dark chassis cooling slot';
    material = 'Stamped steel / ABS louver';
  }

  const notesParts: string[] = [];
  if (el.portId) notesParts.push(`Linked device port/LED ID: "${el.portId}"`);
  if (el.props?.portCount && Number(el.props.portCount) > 1) {
    notesParts.push(`Bank of ${el.props.portCount} grouped interfaces`);
  }
  if (sub) notesParts.push(`Interface subtype: ${sub}`);
  if (typeof el.props?.ledColor === 'string') notesParts.push(`LED color: ${el.props.ledColor}`);
  if (typeof el.props?.screenMode === 'string') notesParts.push(`screen:${el.props.screenMode}`);
  if (Array.isArray(el.props?.lcdLines)) {
    notesParts.push(`LCD lines: ${el.props.lcdLines.join(' | ')}`);
  }
  if (el.props?.buttonTag === 'vfl-emitter') notesParts.push('vfl-emitter');
  if (el.props?.buttonTag === 'ofi-clamp') notesParts.push('ofi-clamp');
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
        ? 'Clean protective test instrument surface.'
        : `${fd.elements.length} physical element(s) placed from ${verified ? 'datasheet/guide' : 'reference layout'}.`,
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

function makeInstrumentPartsTree(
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
    isRack?: boolean;
  },
): DevicePartsTree {
  const { width: W, height: H, depth: D } = dims;
  const parts: PartNode[] = [
    {
      id: 'bottom-plate',
      order: 1,
      name: { en: opts.baseEn, bn: opts.baseBn },
      function: { en: 'Structural rear/lower shell and battery bay housing.', bn: 'পিছনের মূল কাঠামো ও ব্যাটারি চেম্বার।' },
      keySpec: `${W} × ${H} × ${D} mm`,
      material: opts.isRack ? 'Powder-coated steel' : 'Rubber-overmolded PC/ABS',
      fasteners: 'Captive hex/Phillips screws',
      tool: '#1 Phillips Driver',
      connections: ['pcb', 'faceplate'],
      kind: 'bottom-plate',
      sizeMm: [Math.max(8, W - 2), Math.max(4, Math.min(12, H * 0.14)), Math.max(8, D - 2)],
      offsetMm: [0, -H * 0.4, 0],
      explodeVectorMm: [0, -Math.max(20, H * 0.35), 0],
      assemblyOrder: 1,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'pcb',
      order: 2,
      name: { en: opts.coreEn, bn: opts.coreBn },
      function: { en: 'Measurement ADC/photodiode front-end, laser driver, or FPGA packet capture engine.', bn: 'পরিমাপের সেন্সর/ফটোডায়োড, লেজার ড্রাইভার বা প্যাকেট ক্যাপচার বোর্ড।' },
      keySpec: opts.coreSpec,
      material: 'Multi-layer FR-4 PCB + shielded optical/RF module',
      fasteners: 'Brass standoffs',
      tool: 'ESD Wrist Strap',
      connections: ['bottom-plate', 'faceplate'],
      kind: 'pcb',
      sizeMm: [Math.max(8, W * 0.8), Math.max(4, Math.min(16, H * 0.25)), Math.max(8, D * 0.65)],
      offsetMm: [0, -H * 0.05, 0],
      explodeVectorMm: [0, Math.max(12, H * 0.16), 0],
      assemblyOrder: 2,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'faceplate',
      order: 3,
      name: { en: opts.faceEn, bn: opts.faceBn },
      function: { en: 'Front display bezel, sealed keypad membrane, and test port bulkhead.', bn: 'ডিসপ্লে বেজেল, কি-প্যাড ও টেস্ট পোর্ট প্যানেল।' },
      keySpec: `${W} × ${H} mm instrument front`,
      material: opts.isRack ? 'Anodized steel bezel' : 'ABS + silicone keypad',
      fasteners: 'Snap clips / screws',
      tool: 'Plastic Spudger',
      connections: ['bottom-plate'],
      kind: 'faceplate',
      sizeMm: [Math.max(8, W * 0.96), Math.max(8, Math.min(H * 0.72, 110)), Math.max(3, Math.min(10, D * 0.14))],
      offsetMm: [0, 0, D * 0.45],
      explodeVectorMm: [0, 0, Math.max(24, D * 0.42)],
      assemblyOrder: 3,
      documented: false,
      qty: 1,
    },
    {
      id: 'top-cover',
      order: 4,
      name: { en: opts.coverEn, bn: opts.coverBn },
      function: { en: 'Protective outer boot, dust cap, or rack chassis lid.', bn: 'বাইরের সুরক্ষা কভার, ডাস্ট ক্যাপ বা র‍্যাক লিড।' },
      keySpec: `${W} × ${D} mm shell`,
      material: opts.isRack ? 'Powder-coated steel' : 'TPU rubber boot / anodized aluminum',
      fasteners: 'Friction fit / screws',
      tool: 'None',
      connections: ['bottom-plate'],
      kind: 'top-cover',
      sizeMm: [Math.max(8, W - 2), Math.max(4, Math.min(12, H * 0.14)), Math.max(8, D - 2)],
      offsetMm: [0, H * 0.42, 0],
      explodeVectorMm: [0, Math.max(24, H * 0.45), 0],
      assemblyOrder: 4,
      documented: false,
      qty: 1,
    },
  ];
  return {
    deviceId,
    documentedLayout: opts.documentedLayout,
    disclaimer: {
      en: 'Illustrative internal assembly (measurement PCB, battery pack, optical detector/laser bench).',
      bn: 'উদাহরণস্বরূপ অভ্যন্তরীণ লেআউট (মেজারমেন্ট PCB, ব্যাটারি ও অপটিক্যাল মডিউল)।',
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

// 1. EXFO FPM-300 Optical Power Meter (VERIFIED datasheet dims)
{
  const dims = { width: 100, height: 185, depth: 55 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#1e293b');
  faces.top.elements.push(
    { id: 'opm-in', kind: 'port', portId: 'opm-in', x: 50, y: 27, w: 18, h: 18, props: { subtype: 'scApc', labelText: 'OPTICAL IN' } },
  );
  faces.front.elements.push(
    { id: 'opm-lcd', kind: 'lcd', x: 50, y: 62, w: 76, h: 52, props: { screenMode: 'opm', labelText: 'OPM DISPLAY' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 20, y: 102, w: 5, h: 5, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'ref-led', kind: 'led', portId: 'led-ref', x: 80, y: 102, w: 5, h: 5, props: { ledColor: 'amber', labelText: 'REF' } },
    { id: 'btn-pwr', kind: 'button', x: 24, y: 132, w: 16, h: 12, props: { labelText: 'PWR' } },
    { id: 'btn-lam', kind: 'button', x: 50, y: 132, w: 20, h: 12, props: { labelText: 'λ' } },
    { id: 'btn-ref', kind: 'button', x: 76, y: 132, w: 16, h: 12, props: { labelText: 'dB/REF' } },
    { id: 'btn-dbm', kind: 'button', x: 35, y: 154, w: 22, h: 12, props: { labelText: 'dBm/W' } },
    { id: 'btn-zero', kind: 'button', x: 65, y: 154, w: 22, h: 12, props: { labelText: 'ZERO' } },
  );
  faces.right.elements.push(
    { id: 'usb-port', kind: 'port', portId: 'usb-data', x: 28, y: 150, w: 14, h: 8, props: { subtype: 'usbA', labelText: 'USB' } },
  );
  const device: DeviceData = {
    id: 'exfo-fpm-300',
    brand: 'exfo',
    model: 'FPM-300',
    name: 'EXFO FPM-300 Optical Power Meter (OPM)',
    category: 'test-instrument',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'handheld',
    powerSource: 'battery',
    dimensionsMM: dims,
    weightKg: 0.4,
    powerInput: '3× AA Batteries / AC Adapter',
    powerW: 0.5,
    typicalIspRole: 'Handheld FTTH Optical Power Meter (OPM)',
    datasheetNote: '185 × 100 × 55 mm (H×W×D), 0.4 kg, 10 calibrated wavelengths (830–1625 nm) per EXFO FPM-300 datasheet.',
    whatIsIt: 'A rugged handheld Optical Power Meter (OPM) that measures absolute optical power (dBm) or insertion loss (dB) across 10 calibrated wavelengths including GPON 1310/1490/1550/1625 nm.',
    useCases: ['Measuring ONU/ONT received optical power at subscriber NAP/drop', 'Pair with FLS-300 light source for end-to-end fiber loss certification'],
    commonFaults: ['Dirty detector adapter causes artificially low dBm readings (clean before every test).', 'Wrong wavelength selected (e.g., testing 1490 nm GPON while meter is set to 1310 nm) shifts readings by ~0.5–1 dB.', 'Forgetting to zero/reference a patch cord inflates insertion loss measurements.'],
    unverified: false,
    ports: [
      { id: 'opm-in', label: 'OPTICAL IN (Universal 2.5 mm)', type: 'SC/APC', position: pos3('top', 50, 27, dims), normal: FACE_NORMAL.top, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, wavelengthNm: [850, 1300, 1310, 1490, 1550, 1625], notes: 'InGaAs / Ge photodiode detector port with interchangeable adapter.', unverified: false },
      { id: 'usb-data', label: 'USB Data', type: 'USB', position: pos3('right', 28, 150, dims), normal: FACE_NORMAL.right, speed: ['USB 2.0'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'Downloads stored test results.', unverified: true },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 20, 102, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = powered on / battery OK.', faultMeaning: 'Blink = low battery.' },
      { id: 'led-ref', label: 'REF', color: 'amber', position: pos3('front', 80, 102, dims), normal: FACE_NORMAL.front, meaning: 'Amber = relative dB reference active.', faultMeaning: 'Off = absolute dBm mode.' },
    ],
    quiz: makeQuiz('exfo-fpm-300', [
      ['What unit does an OPM display for absolute received optical signal strength?', ['dBm', 'Mbps', 'Ohms', 'dBi'], 0, 'Absolute optical power relative to 1 mW is displayed in dBm (e.g., -18.42 dBm).'],
      ['Why must the OPM wavelength match the laser wavelength being measured?', ['Photodiode responsivity varies strongly with wavelength', 'To prevent overheating', 'For PoE safety', 'Only 1550 nm fits SC/APC'], 0, 'Measuring 1490 nm while calibrated for 850/1310 nm gives incorrect dBm values.'],
      ['Which unit expresses relative insertion loss between two points?', ['dB', 'dBm', 'mW/Hz', 'Volts'], 0, 'Insertion loss is a relative ratio measured in dB after setting a 0.00 dB reference.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 8 },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (185×100×55 mm), weight (0.4 kg), and 10 calibrated wavelengths match EXFO FPM-300 datasheet.',
    sources: [{ title: 'EXFO FPM-300 Optical Power Meter Datasheet', url: 'https://www.exfo.com/en/products/field-network-testing/optical-loss-test-sets/fpm-300/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'EXFO FPM-300 (185×100×55 mm, 0.4 kg)', baseEn: 'Rear Shell & Battery Bay', baseBn: 'পিছনের শেল ও ব্যাটারি চেম্বার', coreEn: 'InGaAs Photodiode & ADC Board', coreBn: 'ফটোডায়োড ও ADC বোর্ড', coreSpec: '10 calibrated λ (830–1625 nm)', faceEn: 'LCD Bezel & Sealed Keypad', faceBn: 'LCD বেজেল ও কি-প্যাড', coverEn: 'Top Optical Dust Cap & Boot', coverBn: 'ডাস্ট ক্যাপ ও প্রটেক্টিভ বুট' }),
  });
}

// 2. EXFO FLS-300 Optical Light Source (VERIFIED datasheet dims)
{
  const dims = { width: 100, height: 185, depth: 55 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#1e293b');
  faces.top.elements.push(
    { id: 'ols-sm', kind: 'port', portId: 'ols-sm', x: 50, y: 27, w: 18, h: 18, props: { subtype: 'scApc', labelText: '1310/1550 OUT' } },
  );
  faces.front.elements.push(
    { id: 'ols-lcd', kind: 'lcd', x: 50, y: 62, w: 76, h: 52, props: { screenMode: 'ols', labelText: 'OLS DISPLAY' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 20, y: 102, w: 5, h: 5, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'tx-led', kind: 'led', portId: 'led-tx', x: 80, y: 102, w: 5, h: 5, props: { ledColor: 'red', labelText: 'LASER' } },
    { id: 'btn-pwr', kind: 'button', x: 24, y: 132, w: 16, h: 12, props: { labelText: 'PWR' } },
    { id: 'btn-lam', kind: 'button', x: 50, y: 132, w: 20, h: 12, props: { labelText: 'λ' } },
    { id: 'btn-mod', kind: 'button', x: 76, y: 132, w: 16, h: 12, props: { labelText: 'MOD' } },
    { id: 'btn-auto', kind: 'button', x: 50, y: 154, w: 36, h: 12, props: { labelText: 'AUTO-λ' } },
  );
  const device: DeviceData = {
    id: 'exfo-fls-300',
    brand: 'exfo',
    model: 'FLS-300',
    name: 'EXFO FLS-300 Optical Light Source (OLS)',
    category: 'test-instrument',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'handheld',
    powerSource: 'battery',
    dimensionsMM: dims,
    weightKg: 0.4,
    powerInput: '3× AA Batteries / AC Adapter',
    powerW: 0.6,
    typicalIspRole: 'Handheld Stabilized Optical Light Source (OLS)',
    datasheetNote: '185 × 100 × 55 mm (H×W×D), 0.4 kg, stabilized SM 1310/1550 nm laser (CW, 270 Hz, 1 kHz, 2 kHz) per EXFO FLS-300 datasheet.',
    whatIsIt: 'A stabilized handheld Optical Light Source (OLS) emitting calibrated laser power (1310/1550 nm SM) with optional tone modulation (270 Hz / 1 kHz / 2 kHz) for fiber tracing and end-to-end insertion loss testing.',
    useCases: ['Paired with FPM-300 OPM to measure exact link attenuation (dB)', 'Sending 2 kHz tone so a Fiber Identifier can locate the right dark fiber in a tray'],
    commonFaults: ['Never look directly into an active OLS port—Class 1/1M infrared laser is invisible to the human eye.', 'Using a flat UPC jumper on an APC-keyed source damages both ferrules.', 'Weak battery or unstabilized warm-up causes ±0.2 dB power drift.'],
    unverified: false,
    ports: [
      { id: 'ols-sm', label: 'SM 1310/1550 nm Laser Out', type: 'SC/APC', position: pos3('top', 50, 27, dims), normal: FACE_NORMAL.top, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, wavelengthNm: [1310, 1550], notes: 'Stabilized dual-wavelength single-mode laser output.', unverified: false },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 20, 102, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = instrument powered.', faultMeaning: 'Blink = low battery.' },
      { id: 'led-tx', label: 'LASER', color: 'red', position: pos3('front', 80, 102, dims), normal: FACE_NORMAL.front, meaning: 'Solid/blinking red = invisible IR laser active.', faultMeaning: 'Off = emitter disabled.' },
    ],
    quiz: makeQuiz('exfo-fls-300', [
      ['Which instrument pairs with an Optical Light Source (OLS) to measure total fiber loss?', ['Optical Power Meter (OPM)', 'Cable Crimper', 'PoE Injector', 'Hub'], 0, 'An OLS transmits a known stable wavelength while the OPM receives and measures loss in dB.'],
      ['Why do OLS units offer 270 Hz, 1 kHz, or 2 kHz modulation tones?', ['So a Fiber Identifier (OFI) can identify the fiber without disconnecting it', 'To increase Ethernet speed', 'To lower optical loss', 'To charge the battery'], 0, 'Modulated tones let an OFI confirm which exact strand belongs to the technician.'],
      ['Can you see 1310 nm or 1550 nm laser light with the naked eye?', ['No — both are invisible infrared wavelengths', 'Yes, bright green', 'Yes, bright blue', 'Only in daylight'], 0, 'Infrared telecom lasers are invisible and can silently damage your retina—never view live ports.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 8 },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (185×100×55 mm), weight (0.4 kg), and 1310/1550 nm SM outputs match EXFO FLS-300 datasheet.',
    sources: [{ title: 'EXFO FLS-300 Optical Light Source Datasheet', url: 'https://www.exfo.com/en/products/field-network-testing/optical-loss-test-sets/fls-300/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'EXFO FLS-300 (185×100×55 mm, 0.4 kg)', baseEn: 'Rear Shell & Battery Bay', baseBn: 'পিছনের শেল ও ব্যাটারি চেম্বার', coreEn: 'Dual-λ Laser Diode Driver PCB', coreBn: 'ডুয়াল-λ লেজার ড্রাইভার PCB', coreSpec: '1310/1550 nm CW / 270 Hz–2 kHz', faceEn: 'LCD Bezel & Laser Safety Panel', faceBn: 'LCD বেজেল ও কি-প্যাড', coverEn: 'Top Dust Shutter & Boot', coverBn: 'ডাস্ট শাটার ও প্রটেক্টিভ বুট' }),
  });
}

// 3. EXFO MaxTester 730D OTDR (VERIFIED datasheet dims)
{
  const dims = { width: 200, height: 166, depth: 68 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#1e293b');
  faces.top.elements.push(
    { id: 'otdr-sm', kind: 'port', portId: 'otdr-port', x: 52, y: 34, w: 20, h: 20, props: { subtype: 'scApc', labelText: 'OTDR SM' } },
    { id: 'otdr-lan', kind: 'port', portId: 'lan-mgmt', x: 100, y: 34, w: 16, h: 14, props: { subtype: 'rj45', labelText: 'LAN' } },
    { id: 'otdr-usb1', kind: 'port', portId: 'usb-1', x: 132, y: 34, w: 14, h: 8, props: { subtype: 'usbA', labelText: 'USB1' } },
    { id: 'otdr-usb2', kind: 'port', portId: 'usb-2', x: 158, y: 34, w: 14, h: 8, props: { subtype: 'usbA', labelText: 'USB2' } },
  );
  faces.front.elements.push(
    { id: 'otdr-lcd', kind: 'lcd', x: 100, y: 74, w: 162, h: 102, props: { screenMode: 'otdr', labelText: '7" TOUCHSCREEN' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 26, y: 144, w: 6, h: 6, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'chg-led', kind: 'led', portId: 'led-chg', x: 48, y: 144, w: 6, h: 6, props: { ledColor: 'amber', labelText: 'CHG' } },
    { id: 'btn-pwr', kind: 'button', x: 82, y: 144, w: 20, h: 12, props: { labelText: 'PWR' } },
    { id: 'btn-home', kind: 'button', x: 114, y: 144, w: 20, h: 12, props: { labelText: 'HOME' } },
    { id: 'btn-shot', kind: 'button', x: 152, y: 144, w: 32, h: 14, props: { labelText: 'TEST' } },
  );
  const device: DeviceData = {
    id: 'exfo-max-730d',
    brand: 'exfo',
    model: 'MaxTester 730D',
    name: 'EXFO MaxTester 730D PON/FTTH OTDR',
    category: 'test-instrument',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'handheld',
    powerSource: 'battery',
    dimensionsMM: dims,
    weightKg: 1.5,
    powerInput: 'Li-Ion Battery / 24V DC Adapter',
    powerW: 12,
    typicalIspRole: 'Handheld FTTH / PON OTDR (Optical Time-Domain Reflectometer)',
    datasheetNote: '166 × 200 × 68 mm (H×W×D), 1.5 kg w/ battery, 2× USB 2.0, 1× RJ45 10/100M, Swap-Out SM OTDR port per EXFO MaxTester 730D datasheet.',
    whatIsIt: 'A tablet-style FTTH/PON Optical Time-Domain Reflectometer (OTDR) that fires short laser pulses down a fiber and plots Rayleigh backscatter vs. distance to pinpoint splices, connectors, macrobends, splitters, and fiber breaks.',
    useCases: ['Locating exact distance (km/m) to an underground or aerial fiber cut', 'Characterizing optical splitter losses across live 1625 nm PON networks'],
    commonFaults: ['Testing short drops without a launch fiber hides the first connector inside the OTDR dead zone.', 'Connecting a dirty launch cable damages the expensive Swap-Out bulkhead ferrule.', 'Shooting 1310/1550 nm into an active live PON OLT can disrupt traffic or damage detectors (use filtered 1625 nm live port).'],
    unverified: false,
    ports: [
      { id: 'otdr-port', label: 'OTDR SM Swap-Out Port', type: 'SC/APC', position: pos3('top', 52, 34, dims), normal: FACE_NORMAL.top, speed: ['Passive'], medium: 'smf', polish: 'APC', role: 'access', passive: true, wavelengthNm: [1310, 1550, 1625], notes: 'Field-replaceable Swap-Out SC/APC OTDR port (live-filtered 1625 nm optional).', unverified: false },
      { id: 'lan-mgmt', label: 'RJ45 LAN (10/100M)', type: 'RJ45', position: pos3('top', 100, 34, dims), normal: FACE_NORMAL.top, speed: ['10M', '100M'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'Remote control and SOR trace upload.', unverified: false },
      { id: 'usb-1', label: 'USB 2.0 #1', type: 'USB', position: pos3('top', 132, 34, dims), normal: FACE_NORMAL.top, speed: ['USB 2.0'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'USB drive or fiber inspection probe.', unverified: false },
      { id: 'usb-2', label: 'USB 2.0 #2', type: 'USB', position: pos3('top', 158, 34, dims), normal: FACE_NORMAL.top, speed: ['USB 2.0'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'Peripheral / report export.', unverified: false },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 26, 144, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = instrument ready.', faultMeaning: 'Off = powered down.' },
      { id: 'led-chg', label: 'CHG', color: 'amber', position: pos3('front', 48, 144, dims), normal: FACE_NORMAL.front, meaning: 'Amber = charging Li-Ion pack.', faultMeaning: 'Red blink = battery fault.' },
    ],
    quiz: makeQuiz('exfo-max-730d', [
      ['Why do technicians always connect a 150–500 m launch fiber before testing with an OTDR?', ['To move the initial connector reflection out of the OTDR dead zone', 'To boost laser voltage', 'To convert SM to MM', 'To reduce trace noise to zero'], 0, 'Launch cables allow accurate measurement of the very first connector loss and reflectance.'],
      ['On an OTDR trace, what does a downward step WITH NO upward spike indicate?', ['A fusion splice or macrobend (non-reflective loss)', 'A bad open break', 'A clean APC end-face', 'An Ethernet port'], 0, 'Non-reflective drops are typical of fusion splices or sharp fiber bends.'],
      ['Which wavelength allows safe live testing through active GPON splitters?', ['Filtered 1625/1650 nm', '850 nm', '1310 nm unfiltered', '1490 nm'], 0, 'Live PON OTDR ports transmit out-of-band 1625/1650 nm while blocking 1310/1490/1550 nm data.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 10 },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (166×200×68 mm), weight (1.5 kg), 2× USB 2.0, RJ45 LAN, and Swap-Out optical port match EXFO MaxTester 730D datasheet.',
    sources: [{ title: 'EXFO MaxTester 730D OTDR Datasheet', url: 'https://www.exfo.com/en/products/field-network-testing/otdr-iolm/maxtester-730d/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'EXFO MaxTester 730D (166×200×68 mm, 1.5 kg)', baseEn: 'Rear Chassis & Li-Ion Pack', baseBn: 'পিছনের চেসিস ও ব্যাটারি প্যাক', coreEn: 'OTDR Pulse Laser & APD Receiver', coreBn: 'OTDR লেজার ও APD রিসিভার', coreSpec: '1310/1550/1625 nm · 39 dB DR', faceEn: '7" Touchscreen & Control Deck', faceBn: '৭" টাচস্ক্রিন ও বাটন প্যানেল', coverEn: 'Rugged Bumper Frame & Stand', coverBn: 'রাগেড বাম্পার ও স্ট্যান্ড' }),
  });
}

// 4. Generic 650 nm Visual Fault Locator (VFL) Pen (unverified generic reference)
{
  const dims = { width: 26, height: 175, depth: 26 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  faces.top.elements.push(
    { id: 'vfl-tip', kind: 'button', x: 13, y: 13, w: 12, h: 12, props: { buttonTag: 'vfl-emitter', labelText: '650 nm OUT' } },
  );
  faces.front.elements.push(
    { id: 'vfl-led', kind: 'led', portId: 'led-pwr', x: 13, y: 65, w: 4, h: 4, props: { ledColor: 'red', labelText: 'ON' } },
    { id: 'vfl-sw', kind: 'button', x: 13, y: 92, w: 10, h: 16, props: { labelText: 'CW/2Hz' } },
  );
  const device: DeviceData = {
    id: 'generic-vfl-pen-650nm',
    brand: 'netanatomy-lab',
    model: 'REF-VFL-650',
    name: 'Generic 650 nm Visual Fault Locator Pen (10 mW)',
    category: 'test-instrument',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'handheld',
    powerSource: 'battery',
    dimensionsMM: dims,
    weightKg: 0.16,
    powerInput: '2× AA Batteries',
    powerW: 0.2,
    typicalIspRole: 'Handheld 650 nm Red Laser Visual Fault Locator (VFL)',
    datasheetNote: 'Reference design: 175 mm × Ø26 mm anodized aluminum pen body, 2.5 mm universal ferrule port (SC/ST/FC), CW / 2 Hz blink.',
    whatIsIt: 'A pocket-sized red laser pen (650 nm visible light) injected into dark fiber so breaks, tight macrobends, cracked ferrules, and mismatched patch cords glow bright red right through yellow/white jackets.',
    useCases: ['Quickly identifying the right patch cord end inside a crowded ODF', 'Spotting sharp macrobends or broken pigtails inside splice trays'],
    commonFaults: ['Never point the visible Class 2/3R 650 nm laser directly at eyes.', 'Inserting dirty adapters into the 2.5 mm ferrule sleeve scratches the internal ceramic tip.', 'Weak AA batteries dim the laser dramatically past 3–5 km.'],
    unverified: true,
    ports: [
      { id: 'vfl-out', label: '2.5 mm Universal (650 nm)', type: 'SC/UPC', position: pos3('top', 13, 13, dims), normal: FACE_NORMAL.top, speed: ['Passive'], medium: 'smf', polish: 'UPC', role: 'access', passive: true, wavelengthNm: [650], notes: 'Accepts SC, FC, and ST 2.5 mm ferrules (LC needs 1.25 mm adapter).', unverified: true },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'ON', color: 'red', position: pos3('front', 13, 65, dims), normal: FACE_NORMAL.front, meaning: 'Red = 650 nm emitter active (CW or 2 Hz glint).', faultMeaning: 'Off = battery empty or switch off.' },
    ],
    quiz: makeQuiz('generic-vfl-pen-650nm', [
      ['What visible wavelength does a standard Visual Fault Locator (VFL) emit?', ['650 nm (bright red)', '1310 nm (infrared)', '1550 nm (infrared)', '400 nm (UV)'], 0, '650 nm red visible light leaks cleanly out of breaks and sharp bends.'],
      ['Why is 2 Hz glint (blinking) mode useful on a VFL?', ['Easier to spot through crowded patch cords and saves battery', 'Doubles range to 100 km', 'Measures dBm automatically', 'Clears dust'], 0, 'A pulsing red flash stands out sharply against ambient room lighting.'],
      ['What adapter is needed to test an LC connector with a 2.5 mm VFL?', ['2.5 mm male to 1.25 mm female LC hybrid adapter', 'RJ45 coupler', 'Coax barrel', 'No adapter needed'], 0, 'LC ferrules are 1.25 mm diameter vs. 2.5 mm for SC/FC/ST.'],
    ]),
    faces,
    shape: { type: 'custom' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic pocket-pen VFL reference design (26×175×26 mm aluminum cylinder).',
    sources: [{ title: 'Typical 10 mW 650 nm VFL Reference', url: 'https://www.itu.int/rec/T-REC-G.652', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Generic 650 nm VFL pen (26×175 mm)', baseEn: 'Tail Cap & AA Battery Tube', baseBn: 'টেইল ক্যাপ ও ব্যাটারি টিউব', coreEn: '650 nm Laser Diode & Driver', coreBn: '650 nm লেজার ডায়োড ও ড্রাইভার', coreSpec: '10 mW visible red · CW / 2 Hz', faceEn: 'Knurled Grip & Slide Switch', faceBn: 'গ্রিপ ও স্লাইড সুইচ', coverEn: '2.5 mm Ferrule Head & Dust Cap', coverBn: '২.৫ mm ফেরুল হেড ও ক্যাপ' }),
  });
}

// 5. Generic Live Optical Fiber Identifier (OFI) (unverified generic reference)
{
  const dims = { width: 42, height: 195, depth: 30 };
  const faces = emptyFaces(dims, 'darkAbsMatte', '#1e293b');
  faces.top.elements.push(
    { id: 'ofi-head', kind: 'button', x: 21, y: 15, w: 36, h: 20, props: { buttonTag: 'ofi-clamp', labelText: 'CLAMP HEAD' } },
  );
  faces.front.elements.push(
    { id: 'ofi-lcd', kind: 'lcd', x: 21, y: 60, w: 32, h: 28, props: { lcdLines: ['-22 dBm', '2 kHz'], labelText: 'OFI READOUT' } },
    { id: 'dir-l', kind: 'led', portId: 'led-left', x: 10, y: 92, w: 5, h: 5, props: { ledColor: 'green', labelText: '←' } },
    { id: 'dir-r', kind: 'led', portId: 'led-right', x: 32, y: 92, w: 5, h: 5, props: { ledColor: 'green', labelText: '→' } },
    { id: 'tone-led', kind: 'led', portId: 'led-tone', x: 21, y: 112, w: 5, h: 5, props: { ledColor: 'amber', labelText: 'TONE' } },
    { id: 'btn-trig', kind: 'button', x: 21, y: 145, w: 28, h: 28, props: { labelText: 'CLAMP' } },
  );
  const device: DeviceData = {
    id: 'generic-fiber-identifier',
    brand: 'netanatomy-lab',
    model: 'REF-OFI-1700',
    name: 'Generic Live Optical Fiber Identifier (OFI)',
    category: 'test-instrument',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'handheld',
    powerSource: 'battery',
    dimensionsMM: dims,
    weightKg: 0.23,
    powerInput: '9V Battery',
    powerW: 0.3,
    typicalIspRole: 'Non-Intrusive Live Optical Fiber Identifier (800–1700 nm)',
    datasheetNote: 'Reference design: 195 × 42 × 30 mm handheld clamp instrument detecting traffic direction and 270/1k/2k Hz tones via gentle macrobend.',
    whatIsIt: 'A handheld Optical Fiber Identifier (OFI) that clamps gently around a jacketed fiber to create a tiny calibrated macrobend, showing whether live traffic is present, which direction light travels, and any 270 Hz/1 kHz/2 kHz tone.',
    useCases: ['Confirming a fiber is dark (no traffic) before cutting inside a live splice closure', 'Identifying which strand carries an OLS test tone without unplugging subscribers'],
    commonFaults: ['Clamping G.652D fiber too hard on older closures can cause brief packet loss if already near power budget limit.', 'Using the wrong groove adapter (e.g., 250 µm vs. 3 mm jacket) leaks stray light and gives false direction readings.'],
    unverified: true,
    ports: [],
    slots: [],
    leds: [
      { id: 'led-left', label: '←', color: 'green', position: pos3('front', 10, 92, dims), normal: FACE_NORMAL.front, meaning: 'Green = optical power flowing left.', faultMeaning: 'Off = no signal in that direction.' },
      { id: 'led-right', label: '→', color: 'green', position: pos3('front', 32, 92, dims), normal: FACE_NORMAL.front, meaning: 'Green = optical power flowing right.', faultMeaning: 'Off = no signal in that direction.' },
      { id: 'led-tone', label: 'TONE', color: 'amber', position: pos3('front', 21, 112, dims), normal: FACE_NORMAL.front, meaning: 'Amber = 270/1k/2k Hz modulation tone detected.', faultMeaning: 'Off = continuous traffic.' },
    ],
    quiz: makeQuiz('generic-fiber-identifier', [
      ['How does an Optical Fiber Identifier (OFI) read light without cutting the fiber?', ['Creates a tiny non-destructive macrobend to tap leaked light onto dual photodiodes', 'Uses X-ray', 'Requires stripping to bare glass', 'Measures capacitance'], 0, 'Two opposing photodiodes detect leaked macrobend light to determine both presence and direction.'],
      ['Which tone frequencies are standard for OFI fiber tracing?', ['270 Hz, 1 kHz, and 2 kHz', '50 Hz and 60 Hz', '2.4 GHz and 5 GHz', '10 MHz'], 0, 'Matched OLS transmitters inject 270 Hz, 1 kHz, or 2 kHz tones that OFIs beep on immediately.'],
      ['Why must technicians verify jacket size (250 µm, 900 µm, 2/3 mm) on the clamp head?', ['Ensures proper bend radius without snapping the fiber or losing detection', 'For color matching', 'Changes wavelength', 'Prevents PoE shock'], 0, 'Using the matching rubber groove adapter protects live strands and yields reliable dBm estimates.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 6 },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic handheld macrobend OFI reference design (42×195×30 mm).',
    sources: [{ title: 'Typical Telecom Live Fiber Identifier Reference', url: 'https://www.itu.int/rec/T-REC-G.657', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Generic live OFI (42×195×30 mm)', baseEn: 'Ergonomic Rear Handle & 9V Bay', baseBn: 'হ্যান্ডেল ও ৯V ব্যাটারি চেম্বার', coreEn: 'Dual-Photodiode Macrobend Sensor', coreBn: 'ডুয়াল-ফটোডায়োড সেন্সর বোর্ড', coreSpec: '800–1700 nm · 270/1k/2k Hz', faceEn: 'LED Direction Array & LCD', faceBn: 'দিকনির্দেশক LED ও LCD', coverEn: 'Macrobend Clamp Head & Trigger', coverBn: 'ক্ল্যাম্প হেড ও ট্রিগার' }),
  });
}

// 6. Fluke Networks MicroScanner2 Network Cable Tester (VERIFIED datasheet dims)
{
  const dims = { width: 76, height: 163, depth: 36 };
  const faces = emptyFaces(dims, 'slatePowderCoat', '#334155');
  faces.top.elements.push(
    { id: 'ms-rj45', kind: 'port', portId: 'test-rj45', x: 26, y: 18, w: 16, h: 14, props: { subtype: 'rj45', labelText: 'RJ45' } },
    { id: 'ms-coax', kind: 'port', portId: 'test-coax', x: 56, y: 18, w: 12, h: 12, props: { subtype: 'coax', labelText: 'COAX' } },
  );
  faces.front.elements.push(
    { id: 'ms-lcd', kind: 'lcd', x: 38, y: 58, w: 60, h: 52, props: { screenMode: 'cable', labelText: 'WIREMAP LCD' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 18, y: 98, w: 5, h: 5, props: { ledColor: 'green', labelText: 'OK' } },
    { id: 'btn-pwr', kind: 'button', x: 22, y: 120, w: 16, h: 12, props: { labelText: 'PWR' } },
    { id: 'btn-mode', kind: 'button', x: 54, y: 120, w: 20, h: 12, props: { labelText: 'MODE' } },
    { id: 'btn-tone', kind: 'button', x: 38, y: 142, w: 30, h: 12, props: { labelText: 'TONE' } },
  );
  const device: DeviceData = {
    id: 'fluke-microscanner2',
    brand: 'fluke-networks',
    model: 'MicroScanner2',
    name: 'Fluke Networks MicroScanner2 Cable Tester',
    category: 'test-instrument',
    formFactor: 'desktop',
    ruSize: '0U',
    railType: 'handheld',
    powerSource: 'battery',
    dimensionsMM: dims,
    weightKg: 0.36,
    powerInput: '2× AA Batteries',
    powerW: 0.4,
    typicalIspRole: 'Handheld Copper / PoE / Coax Network Cable Tester',
    datasheetNote: '163 × 76 × 36 mm (H×W×D), 363 g w/ batteries & adapter, RJ45 + RJ11 + F-type coax testing per Fluke Networks datasheet.',
    whatIsIt: 'A rugged handheld LAN cable verifier that checks twisted-pair wiremaps (opens, shorts, crossed/split pairs), measures cable length by TDR, detects active switch speed and PoE voltage, and tests 75 Ω coaxial drops.',
    useCases: ['Verifying newly crimped Cat6 patch cords and structured wall runs', 'Confirming live PoE voltage (802.3af/at) and 10/100/1000M link at AP drops'],
    commonFaults: ['Testing a split pair with a cheap LED continuity checker looks "PASS" while MicroScanner2 catches the crosstalk fault.', 'Leaving an active PoE line connected to non-PoE tester accessories can skew TDR length accuracy.'],
    unverified: false,
    ports: [
      { id: 'test-rj45', label: 'RJ45 / RJ11 Test Jack', type: 'RJ45', position: pos3('top', 26, 18, dims), normal: FACE_NORMAL.top, speed: ['10M', '100M', '1G'], medium: 'copper', polish: 'N/A', role: 'access', passive: false, poe: 'at', notes: 'Tests 8-pin T568A/B wiremap, PoE detection, and switch link speed.', unverified: false },
      { id: 'test-coax', label: 'F-Type Coax (75Ω)', type: 'coax', position: pos3('top', 56, 18, dims), normal: FACE_NORMAL.top, speed: ['5-1002 MHz'], medium: 'copper', polish: 'N/A', role: 'access', passive: true, notes: 'Tests 75-ohm coax length and shorts.', unverified: false },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'OK', color: 'green', position: pos3('front', 18, 98, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = powered / wiremap pass.', faultMeaning: 'Off = fault or powered down.' },
    ],
    quiz: makeQuiz('fluke-microscanner2', [
      ['What cable fault does a TDR-based cable tester catch that a simple DC continuity LED tester misses?', ['Split pairs and exact distance to an open/short', 'Wire color', 'Cable brand', 'Room temperature'], 0, 'TDR measures reflection timing to find exact fault distance and capacitive coupling detects split pairs.'],
      ['Which copper ports are built into the top of the MicroScanner2?', ['RJ45 (twisted-pair/RJ11) and F-type coax', 'SC/APC and LC/UPC', 'SFP+ and QSFP+', 'HDMI only'], 0, 'MicroScanner2 tests both Ethernet/telephone copper and 75Ω coaxial cable directly.'],
      ['Can MicroScanner2 verify whether a ceiling drop receives active PoE voltage?', ['Yes — detects active PoE voltage and switch service speed', 'No, passive cables only', 'Only fiber drops', 'Requires AC wall power'], 0, 'It reports PoE availability and advertised Ethernet speed (10/100/1000M).'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 7 },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (163×76×36 mm), weight (363 g), RJ45/RJ11/coax ports, and PoE/wiremap testing match Fluke Networks MicroScanner2 datasheet.',
    sources: [{ title: 'Fluke Networks MicroScanner2 Datasheet', url: 'https://www.flukenetworks.com/datacom-cabling/copper-testing/microscanner-cable-verifier', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'Fluke MicroScanner2 (163×76×36 mm, 363 g)', baseEn: 'Rear Case & Wiremap Adapter Bay', baseBn: 'পিছনের কেস ও অ্যাডাপ্টার বে', coreEn: 'TDR Pulser & PoE Detection PCB', coreBn: 'TDR পালসার ও PoE সেন্সর PCB', coreSpec: 'T568A/B · TDR length · 802.3af/at', faceEn: 'Backlit LCD & Rubber Keypad', faceBn: 'ব্যাকলিট LCD ও কি-প্যাড', coverEn: 'Protective Yellow/Slate Bumper', coverBn: 'প্রটেক্টিভ বাম্পার' }),
  });
}

// 7. Generic 1U Dual-10G Protocol Analyzer / Packet Capture Appliance (unverified generic reference)
{
  const dims = { width: 440, height: 44, depth: 450 };
  const faces = emptyFaces(dims, 'blackAnodized', '#0f172a');
  addRackEars(faces, dims);
  faces.front.elements.push(
    { id: 'lcd-cap', kind: 'lcd', x: 76, y: 22, w: 92, h: 24, props: { lcdLines: ['CAP: 18.4 Gbps', 'DROP: 0  PKT OK'], labelText: 'STATUS LCD' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 142, y: 15, w: 4, h: 4, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'cap-led', kind: 'led', portId: 'led-cap', x: 142, y: 29, w: 4, h: 4, props: { ledColor: 'amber', labelText: 'CAP' } },
    { id: 'mgmt', kind: 'port', portId: 'mgmt-1', x: 178, y: 22, w: 15, h: 13, props: { subtype: 'rj45', labelText: 'MGMT' } },
    { id: 'tap-a1', kind: 'port', portId: 'cap-sfp-1', x: 226, y: 22, w: 16, h: 12, props: { subtype: 'sfpPlus', labelText: 'CAP1' } },
    { id: 'tap-a2', kind: 'port', portId: 'cap-sfp-2', x: 248, y: 22, w: 16, h: 12, props: { subtype: 'sfpPlus', labelText: 'CAP2' } },
    { id: 'tap-b1', kind: 'port', portId: 'cap-sfp-3', x: 278, y: 22, w: 16, h: 12, props: { subtype: 'sfpPlus', labelText: 'CAP3' } },
    { id: 'tap-b2', kind: 'port', portId: 'cap-sfp-4', x: 300, y: 22, w: 16, h: 12, props: { subtype: 'sfpPlus', labelText: 'CAP4' } },
    { id: 'usb-front', kind: 'port', portId: 'usb-1', x: 344, y: 22, w: 14, h: 8, props: { subtype: 'usbA', labelText: 'USB' } },
    { id: 'vent-f', kind: 'vent', x: 400, y: 22, w: 50, h: 24 },
  );
  faces.rear.elements.push(
    { id: 'psu-1', kind: 'psu-bay', x: 56, y: 22, w: 46, h: 28, props: { labelText: 'PSU 1 AC' } },
    { id: 'psu-2', kind: 'psu-bay', x: 112, y: 22, w: 46, h: 28, props: { labelText: 'PSU 2 AC' } },
    { id: 'fan-1', kind: 'fan', x: 260, y: 22, w: 32, h: 32, props: { labelText: 'FAN 1' } },
    { id: 'fan-2', kind: 'fan', x: 310, y: 22, w: 32, h: 32, props: { labelText: 'FAN 2' } },
    { id: 'fan-3', kind: 'fan', x: 360, y: 22, w: 32, h: 32, props: { labelText: 'FAN 3' } },
  );
  const device: DeviceData = {
    id: 'generic-protocol-analyzer-1u',
    brand: 'netanatomy-lab',
    model: 'REF-PCAP-4X10G',
    name: 'Generic 1U Protocol Analyzer / Packet Sniffer (4× 10G)',
    category: 'test-instrument',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 6.4,
    powerInput: 'Dual AC 100–240V (Redundant)',
    powerW: 110,
    typicalIspRole: '1U Hardware Protocol Analyzer / Inline Packet Capture Sniffer',
    datasheetNote: 'Generic 1U rack reference design: 4× 10G SFP+ passive capture/TAP interfaces, 1× RJ45 MGMT, NVMe ring buffer, LCD telemetry.',
    whatIsIt: 'A dedicated 1U hardware packet capture and protocol analyzer appliance that captures full line-rate 10G Ethernet traffic without packet drops via FPGA timestamping, fed from a SPAN mirror port or passive optical TAP.',
    useCases: ['Deep troubleshooting of BGP flaps, PPPoE drops, VoIP jitter, and DDoS bursts', 'Saving hardware-timestamped PCAP files for Wireshark root-cause analysis'],
    commonFaults: ['Oversubscribing a single switch SPAN mirror port drops packets before they even reach the analyzer (prefer passive optical TAPs).', 'Connecting a TX-enabled fiber to a live span receiver causes link contention.'],
    unverified: true,
    ports: [
      { id: 'mgmt-1', label: 'MGMT RJ45', type: 'RJ45', position: pos3('front', 178, 22, dims), normal: FACE_NORMAL.front, speed: ['1G'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'Dedicated SSH / Web UI PCAP download port.', unverified: true },
      { id: 'usb-1', label: 'USB 3.0 Export', type: 'USB', position: pos3('front', 344, 22, dims), normal: FACE_NORMAL.front, speed: ['USB 3.0'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'External PCAP drive export.', unverified: true },
    ],
    slots: [
      { id: 'cap-sfp-1', label: 'CAP1 (10G SFP+)', acceptedModuleTypes: ['SFP+', 'SFP'], position: pos3('front', 226, 22, dims), normal: FACE_NORMAL.front, notes: 'Promiscuous RX capture port A (10G).' },
      { id: 'cap-sfp-2', label: 'CAP2 (10G SFP+)', acceptedModuleTypes: ['SFP+', 'SFP'], position: pos3('front', 248, 22, dims), normal: FACE_NORMAL.front, notes: 'Promiscuous RX capture port B (10G).' },
      { id: 'cap-sfp-3', label: 'CAP3 (10G SFP+)', acceptedModuleTypes: ['SFP+', 'SFP'], position: pos3('front', 278, 22, dims), normal: FACE_NORMAL.front, notes: 'Promiscuous RX capture port C (10G).' },
      { id: 'cap-sfp-4', label: 'CAP4 (10G SFP+)', acceptedModuleTypes: ['SFP+', 'SFP'], position: pos3('front', 300, 22, dims), normal: FACE_NORMAL.front, notes: 'Promiscuous RX capture port D (10G).' },
    ],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 142, 15, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = power healthy.', faultMeaning: 'Amber = single PSU fault.' },
      { id: 'led-cap', label: 'CAP', color: 'amber', position: pos3('front', 142, 29, dims), normal: FACE_NORMAL.front, meaning: 'Fast blink = line-rate capture active.', faultMeaning: 'Red = ring buffer drop.' },
    ],
    quiz: makeQuiz('generic-protocol-analyzer-1u', [
      ['Why do NOC engineers prefer a passive optical TAP over a switch SPAN port for 10G packet capture?', ['SPAN can drop packets or reorder timestamps under high load; a TAP copies light passively with zero impact', 'TAPs add Wi-Fi', 'SPAN blocks ARP', 'TAPs require PoE'], 0, 'Passive splitters mirror 100% of physical frames including CRC errors without burdening the switch CPU.'],
      ['What file format do hardware protocol analyzers export for Wireshark inspection?', ['PCAP / PCAPNG', 'JPEG', 'CSV only', 'BIN ROM'], 0, 'Hardware-timestamped PCAP/PCAPNG files open natively in Wireshark or tshark.'],
      ['Why is the MGMT port separated from the 4× SFP+ capture ports?', ['So downloading gigabytes of PCAPs never interferes with live packet capture', 'For PoE output', 'Different voltage', 'No reason'], 0, 'Out-of-band management guarantees clean capture throughput on the SFP+ array.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 1U 4×10G hardware protocol analyzer / packet sniffer reference design.',
    sources: [{ title: 'Typical 1U 10G Packet Capture Appliance Reference', url: 'https://wiki.wireshark.org/CaptureSetup/Ethernet', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeInstrumentPartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Generic 1U 4×10G Protocol Analyzer', baseEn: '1U Steel Chassis Base', baseBn: '1U স্টিল চ্যাসিস বেস', coreEn: 'FPGA Timestamping Capture NIC & NVMe Array', coreBn: 'FPGA ক্যাপচার কার্ড ও NVMe অ্যারে', coreSpec: '4× 10G SFP+ · Zero-drop PCAP', faceEn: 'Front LCD & SFP+ Capture Bezel', faceBn: 'LCD ও SFP+ ক্যাপচার প্যানেল', coverEn: 'Top Steel Lid', coverBn: 'টপ স্টিল কভার', isRack: true }),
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
console.log(`[generate-batch-c] Wrote ${specs.length} test instruments, ${specs.length} 6-face refs, and ${specs.length} parts trees.`);

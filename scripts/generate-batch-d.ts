import fs from 'node:fs';
import path from 'node:path';
import type {
  DeviceData,
  DeviceFacesData,
  FaceElementData,
  FaceName,
  QuizQuestionData,
} from '../src/data/schemas';
import type { ReferenceDevice, ReferenceElement, ReferenceSource } from '../src/data/referenceSchema';
import type { DevicePartsTree, PartNode } from '../src/data/partsTreeSchema';
import { faceToCenterMm, FACE_NORMAL, getFaceDimensionsMm } from '../src/three/builders/chassis/faceCoordinates';

const OUT_DEVICES_FILE = path.resolve(process.cwd(), 'src/data/devices/batch-d-infra-service.json');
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
  let color = 'Slate powder-coated steel';
  let material = 'Steel / anodized aluminum';

  if (el.kind === 'port') {
    if (sub === 'sfpPlus' || sub === 'sfp28' || sub === 'sfp') {
      kind = 'sfp-cage';
      color = 'Brushed nickel SFP/SFP+/SFP28 EMI cage';
      material = 'Stainless steel EMI shield';
    } else if (sub === 'usbA' || sub === 'usbC') {
      kind = 'usb';
      color = 'Silver USB shell';
      material = 'Nickel-plated steel shell';
    } else if (sub === 'dc-barrel') {
      kind = 'dc-jack';
      shape = 'round';
      color = 'Black DC jack';
      material = 'Thermoplastic + brass pin';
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
    color = 'Industrial hardware sub-assembly';
    material = 'Steel / ABS / elastomer';
  } else if (el.kind === 'psu-bay') {
    kind = 'psu';
    color = 'Black IEC C14/C20 AC power inlet';
    material = 'Flame-retardant nylon + brass blades';
  } else if (el.kind === 'fan') {
    kind = 'fan';
    shape = 'round';
    color = 'Matte black axial cooling fan';
    material = 'PBT fan frame + steel wire guard';
  } else if (el.kind === 'antenna') {
    kind = 'antenna';
    shape = 'round';
    color = 'Dark outdoor N-type LoRa/LTE antenna';
    material = 'Fiberglass radome + nickel N-type';
  } else if (el.kind === 'rackEar') {
    kind = 'rack-ear';
    color = 'Slate powder-coated steel';
    material = 'EIA-310 steel bracket';
  } else if (el.kind === 'vent') {
    kind = 'vent';
    color = 'Dark chassis cooling louver';
    material = 'Stamped steel slot';
  } else if (el.kind === 'groundStud') {
    kind = 'ground-lug';
    shape = 'round';
    color = el.props?.gland ? 'Black rubber cable gland' : 'Brass grounding stud';
    material = 'EPDM / brass';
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
  if (el.props?.buttonTag) notesParts.push(String(el.props.buttonTag));
  if (el.props?.gland) notesParts.push('cable-gland');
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
    { id: 'rack-ear-l', kind: 'rackEar', x: -earW / 2 + 1, y: dims.height / 2, w: earW, h: Math.min(dims.height - 2, 85) },
    { id: 'rack-ear-r', kind: 'rackEar', x: dims.width + earW / 2 - 1, y: dims.height / 2, w: earW, h: Math.min(dims.height - 2, 85) },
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
        ? 'Clean steel/enclosure panel.'
        : `${fd.elements.length} physical element(s) placed from ${verified ? 'datasheet' : 'reference design'}.`,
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

function makeInfraPartsTree(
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
  },
): DevicePartsTree {
  const { width: W, height: H, depth: D } = dims;
  const parts: PartNode[] = [
    {
      id: 'bottom-plate',
      order: 1,
      name: { en: opts.baseEn, bn: opts.baseBn },
      function: { en: 'Structural lower base plate / mounting chassis frame.', bn: 'নিচের মূল স্টিল ফ্রেম ও মাউন্টিং বেস।' },
      keySpec: `${W} × ${H} × ${D} mm`,
      material: 'Powder-coated steel / die-cast aluminum',
      fasteners: 'M6 cage nuts / hex screws',
      tool: '#2 Phillips Driver',
      connections: ['pcb', 'faceplate'],
      kind: 'bottom-plate',
      sizeMm: [Math.max(8, W - 4), Math.max(3, Math.min(18, H * 0.14)), Math.max(8, D - 4)],
      offsetMm: [0, -H * 0.42, 0],
      explodeVectorMm: [0, -Math.max(20, Math.min(180, H * 0.28)), 0],
      assemblyOrder: 1,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'pcb',
      order: 2,
      name: { en: opts.coreEn, bn: opts.coreBn },
      function: { en: 'Primary internal assembly (motherboard, battery pack, busbar, fans, or rails).', bn: 'অভ্যন্তরীণ মূল অ্যাসেম্বলি (মাদারবোর্ড, ব্যাটারি, বাসবার, ফ্যান বা রেল)।' },
      keySpec: opts.coreSpec,
      material: 'Steel / FR-4 / copper busbar / Li-Ion or VRLA',
      fasteners: 'Standoffs / slide brackets',
      tool: 'ESD Wrist Strap',
      connections: ['bottom-plate', 'faceplate'],
      kind: 'pcb',
      sizeMm: [Math.max(8, W * 0.84), Math.max(3, Math.min(28, H * 0.24)), Math.max(8, D * 0.72)],
      offsetMm: [0, -H * 0.05, 0],
      explodeVectorMm: [0, Math.max(12, Math.min(120, H * 0.15)), 0],
      assemblyOrder: 2,
      documented: opts.documentedLayout,
      source: opts.sourceSummary,
      qty: 1,
    },
    {
      id: 'faceplate',
      order: 3,
      name: { en: opts.faceEn, bn: opts.faceBn },
      function: { en: 'Front interface door, outlet panel, drive sled array, or brush bezel.', bn: 'সামনের ডোর, আউটলেট প্যানেল, ড্রাইভ বে বা ব্রাশ ফ্রেম।' },
      keySpec: `${W} × ${H} mm front panel`,
      material: 'Perforated steel / ABS bezel',
      fasteners: 'Thumbscrews / hinges',
      tool: 'None',
      connections: ['bottom-plate'],
      kind: 'faceplate',
      sizeMm: [Math.max(8, W * 0.96), Math.max(6, Math.min(H * 0.8, 180)), Math.max(3, Math.min(14, D * 0.1))],
      offsetMm: [0, 0, D * 0.46],
      explodeVectorMm: [0, 0, Math.max(24, Math.min(180, D * 0.36))],
      assemblyOrder: 3,
      documented: false,
      qty: 1,
    },
    {
      id: 'top-cover',
      order: 4,
      name: { en: opts.coverEn, bn: opts.coverBn },
      function: { en: 'Removable top roof / steel service lid.', bn: 'উপরের অপসারণযোগ্য স্টিল কভার / রুফ প্যানেল।' },
      keySpec: `${W} × ${D} mm cover`,
      material: 'Powder-coated steel',
      fasteners: 'Latches / screws',
      tool: '#2 Phillips Driver',
      connections: ['bottom-plate'],
      kind: 'top-cover',
      sizeMm: [Math.max(8, W - 4), Math.max(3, Math.min(18, H * 0.14)), Math.max(8, D - 4)],
      offsetMm: [0, H * 0.42, 0],
      explodeVectorMm: [0, Math.max(24, Math.min(200, H * 0.32)), 0],
      assemblyOrder: 4,
      documented: false,
      qty: 1,
    },
  ];
  return {
    deviceId,
    documentedLayout: opts.documentedLayout,
    disclaimer: {
      en: 'Illustrative internal assembly for infrastructure/server education.',
      bn: 'অবকাঠামো ও সার্ভার শিক্ষার জন্য উদাহরণস্বরূপ অভ্যন্তরীণ লেআউট।',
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

// 1. APC NetShelter SX 42U Server Rack Cabinet (VERIFIED datasheet dims)
{
  const dims = { width: 600, height: 1991, depth: 1070 };
  const faces = emptyFaces(dims, 'blackAnodized', '#0f131a');
  faces.front.elements.push(
    { id: 'front-mesh', kind: 'button', x: 300, y: 995, w: 560, h: 1920, props: { buttonTag: 'rack-door', labelText: '42U PERF DOOR' } },
  );
  faces.rear.elements.push(
    { id: 'rear-mesh', kind: 'button', x: 300, y: 995, w: 560, h: 1920, props: { buttonTag: 'rack-door', labelText: 'SPLIT REAR DOOR' } },
  );
  const device: DeviceData = {
    id: 'apc-netshelter-ar3100',
    brand: 'apc',
    model: 'AR3100',
    name: 'APC NetShelter SX 42U 19-Inch Rack Cabinet',
    category: 'rack',
    formFactor: 'rack',
    ruSize: '42U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 125.1,
    powerInput: 'Passive Enclosure (Fits PDUs & UPS)',
    powerW: 0,
    typicalIspRole: '42U 19-Inch Data Center / ISP POP Server Rack Cabinet',
    datasheetNote: '1991 × 600 × 1070 mm (H×W×D), 125.1 kg net, 1701 kg static load rating per APC AR3100 datasheet.',
    whatIsIt: 'A standard 42U 19-inch enclosed server cabinet with perforated front/rear doors supporting front-to-back hot/cold aisle airflow, vertical 0U PDU mounting brackets, and heavy-duty casters/leveling feet.',
    useCases: ['Housing ISP OLTs, core routers, aggregation switches, ODFs, servers, PDUs, and UPS units', 'Enforcing hot-aisle/cold-aisle cooling separation in NOC/POP rooms'],
    commonFaults: ['Blocking empty U spaces without blanking panels recirculates hot exhaust air into cold intake.', 'Mounting heavy UPS units near the top of the rack risks tipping—always place batteries at the bottom (U1–U6).'],
    unverified: false,
    ports: [],
    slots: [],
    leds: [],
    quiz: makeQuiz('apc-netshelter-ar3100', [
      ['Where should the heaviest equipment (like 2U/3U UPS batteries) always be mounted in a 42U rack?', ['At the very bottom (U1–U6)', 'At the very top (U38–U42)', 'Sideways on the door', 'On the roof'], 0, 'Bottom mounting lowers the center of gravity and prevents rack tip-over.'],
      ['Why is 1 rack unit (1U) standardized to 44.45 mm (1.75 in)?', ['So routers, switches, ODFs, and servers from any vendor mount interchangeably', 'For Wi-Fi resonance', 'To fit AA batteries', 'No standard exists'], 0, 'EIA-310 defines 19-inch mounting width and 1.75 in (44.45 mm) vertical pitch.'],
      ['Why should empty rack spaces be covered with blanking panels?', ['To prevent hot exhaust air from recirculating back to the cold intake', 'For RF shielding', 'To increase weight', 'Required by SNMP'], 0, 'Blanking panels isolate cold intake air from hot rear exhaust airflow.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (1991×600×1070 mm) and 125.1 kg net weight match APC NetShelter SX AR3100 datasheet.',
    sources: [{ title: 'APC NetShelter SX 42U AR3100 Datasheet', url: 'https://www.apc.com/us/en/product/AR3100/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'APC AR3100 (1991×600×1070 mm, 42U)', baseEn: 'Heavy-Duty Base Frame & Casters', baseBn: 'হেভি-ডিউটি বেস ফ্রেম ও কাস্টার', coreEn: '4× Adjustable 19-Inch Vertical Rails', coreBn: '৪× ১৯-ইঞ্চি ভার্টিক্যাল রেল', coreSpec: '42U · 191–915 mm mounting depth', faceEn: 'Perforated Front Mesh Door + Lock', faceBn: 'পারফোরেটেড ফ্রন্ট মেশ ডোর', coverEn: 'Top Roof w/ Cable Entry Brush Slots', coverBn: 'রুফ প্যানেল ও কেবল এন্ট্রি স্লট' }),
  });
}

// 2. APC AP9565 1U Horizontal Basic Rack PDU (VERIFIED datasheet dims)
{
  const dims = { width: 447, height: 44, depth: 57 };
  const faces = emptyFaces(dims, 'blackAnodized', '#111827');
  addRackEars(faces, dims);
  for (let i = 0; i < 12; i++) {
    faces.front.elements.push({
      id: `c13-${i + 1}`,
      kind: 'button',
      x: 42 + i * 33,
      y: 22,
      w: 24,
      h: 20,
      props: { buttonTag: 'iec-c13', labelText: `${i + 1}` },
    });
  }
  faces.rear.elements.push(
    { id: 'c20-in', kind: 'psu-bay', x: 52, y: 22, w: 36, h: 24, props: { labelText: 'IEC C20 IN' } },
  );
  const device: DeviceData = {
    id: 'apc-ap9565-pdu',
    brand: 'apc',
    model: 'AP9565',
    name: 'APC Basic 1U 12-Outlet Rack PDU (AP9565)',
    category: 'pdu',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 2.05,
    powerInput: '200–230V AC · 16A (3680 VA) IEC C20',
    powerW: 0,
    typicalIspRole: '1U Horizontal Rack Power Distribution Unit (12× IEC C13)',
    datasheetNote: '44 × 447 × 57 mm (1U), 2.05 kg, 12× IEC 320 C13 outlets, 1× IEC 320 C20 inlet (16A / 3680 VA) per APC AP9565 datasheet.',
    whatIsIt: 'A 1U horizontal rack Power Distribution Unit (PDU) that splits a single 16A/230V IEC C20 feed into 12 IEC C13 sockets for routers, switches, OLTs, and patch appliances inside a 19-inch cabinet.',
    useCases: ['Distributing A-feed and B-feed redundant UPS power inside ISP POP racks', 'Replacing messy household power strips with locking rackmount distribution'],
    commonFaults: ['Plugging BOTH dual PSUs of a core router into the same single PDU creates a single point of failure (always wire PSU-A to PDU-A and PSU-B to PDU-B).', 'Overloading total draw past 80% of 16A trips upstream breaker.'],
    unverified: false,
    ports: [],
    slots: [],
    leds: [],
    quiz: makeQuiz('apc-ap9565-pdu', [
      ['In a dual-PDU cabinet, how should you cable a router that has two redundant AC power supplies?', ['PSU 1 to PDU A (UPS A), PSU 2 to PDU B (UPS B)', 'Both PSUs to PDU A', 'Only plug in PSU 1', 'Series daisy-chain'], 0, 'Splitting A/B feeds keeps equipment alive if either PDU or UPS fails or undergoes maintenance.'],
      ['Which outlet connector type does the APC AP9565 provide 12× across the front?', ['IEC 320 C13', 'RJ45', 'SC/APC', 'NEMA L6-30'], 0, 'Twelve standard IEC C13 outlets connect C14 server/switch power cords cleanly.'],
      ['What is the maximum continuous load rating of the APC AP9565 at 230V?', ['16A / 3680 VA', '1A / 100 W', '100A / 23 kW', '5V USB'], 0, 'The C20 input supports up to 16A single-phase (3680 VA at 230V).'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (44×447×57 mm), 2.05 kg weight, 12× IEC C13 outlets, and C20 input match APC AP9565 datasheet.',
    sources: [{ title: 'APC Basic Rack PDU AP9565 Datasheet', url: 'https://www.apc.com/us/en/product/AP9565/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'APC AP9565 (44×447×57 mm, 12× C13)', baseEn: 'Steel U-Channel Housing', baseBn: 'স্টিল চ্যানেল হাউজিং', coreEn: 'Copper L/N/PE Distribution Busbars', coreBn: 'কপার বাসবার অ্যাসেম্বলি', coreSpec: '16A · 230V AC · 3680 VA', faceEn: '12× IEC C13 Outlet Strip', faceBn: '১২× IEC C13 আউটলেট প্যানেল', coverEn: 'Rear Steel Enclosure Cover', coverBn: 'পিছনের স্টিল কভার' }),
  });
}

// 3. APC Smart-UPS On-Line SRT3000RMXLI 2U (VERIFIED datasheet dims)
{
  const dims = { width: 432, height: 85, depth: 635 };
  const faces = emptyFaces(dims, 'blackAnodized', '#0f172a');
  addRackEars(faces, dims);
  faces.front.elements.push(
    { id: 'ups-lcd', kind: 'lcd', x: 108, y: 42, w: 120, h: 46, props: { screenMode: 'ups', labelText: 'UPS TELEMETRY' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-on', x: 188, y: 28, w: 6, h: 6, props: { ledColor: 'green', labelText: 'ONLINE' } },
    { id: 'bat-led', kind: 'led', portId: 'led-batt', x: 188, y: 54, w: 6, h: 6, props: { ledColor: 'amber', labelText: 'ON BATT' } },
    { id: 'btn-nav', kind: 'button', x: 224, y: 42, w: 32, h: 28, props: { labelText: 'MENU' } },
    { id: 'vent-l', kind: 'vent', x: 332, y: 42, w: 140, h: 52 },
  );
  faces.rear.elements.push(
    { id: 'out-1', kind: 'button', x: 70, y: 28, w: 24, h: 20, props: { buttonTag: 'iec-c13', labelText: 'C13-1' } },
    { id: 'out-2', kind: 'button', x: 102, y: 28, w: 24, h: 20, props: { buttonTag: 'iec-c13', labelText: 'C13-2' } },
    { id: 'out-3', kind: 'button', x: 134, y: 28, w: 24, h: 20, props: { buttonTag: 'iec-c13', labelText: 'C13-3' } },
    { id: 'out-4', kind: 'button', x: 166, y: 28, w: 24, h: 20, props: { buttonTag: 'iec-c13', labelText: 'C13-4' } },
    { id: 'out-5', kind: 'button', x: 70, y: 56, w: 24, h: 20, props: { buttonTag: 'iec-c13', labelText: 'C13-5' } },
    { id: 'out-6', kind: 'button', x: 102, y: 56, w: 24, h: 20, props: { buttonTag: 'iec-c13', labelText: 'C13-6' } },
    { id: 'ups-in', kind: 'psu-bay', x: 360, y: 42, w: 50, h: 32, props: { labelText: 'AC IN C20' } },
    { id: 'nmc-rj45', kind: 'port', portId: 'mgmt-1', x: 260, y: 42, w: 16, h: 14, props: { subtype: 'rj45', labelText: 'NMC' } },
  );
  const device: DeviceData = {
    id: 'apc-srt3000rmxli-ups',
    brand: 'apc',
    model: 'SRT3000RMXLI',
    name: 'APC Smart-UPS On-Line 3000VA 2U (SRT3000RMXLI)',
    category: 'ups',
    formFactor: '2U',
    ruSize: '2U',
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 31.3,
    powerInput: '230V AC Online Double-Conversion (3000 VA / 2700 W)',
    powerW: 2700,
    typicalIspRole: '2U Online Double-Conversion Rackmount UPS (Zero Transfer Time)',
    datasheetNote: '85 × 432 × 635 mm (2U), 31.3 kg net, 3000 VA / 2700 W online double-conversion topology per APC SRT3000RMXLI datasheet.',
    whatIsIt: 'A 2U online double-conversion UPS that continuously rectifies AC to DC and inverts back to pure sine-wave AC—delivering zero-millisecond failover during utility blackouts and complete isolation from grid sags and surges.',
    useCases: ['Protecting ISP core routers, OLTs, and DNS/RADIUS servers against blackouts and brownouts', 'Monitoring battery health and load remotely via SNMP Network Management Card (NMC)'],
    commonFaults: ['Swollen VRLA batteries in hot POP rooms (>30 °C) lose capacity in 18–24 months.', 'Plugging laser printers into UPS outlets causes instant overload bypass.'],
    unverified: false,
    ports: [
      { id: 'mgmt-1', label: 'NMC Management RJ45', type: 'RJ45', position: pos3('rear', 260, 42, dims), normal: FACE_NORMAL.rear, speed: ['100M'], medium: 'copper', polish: 'N/A', role: 'mgmt', passive: false, notes: 'Optional SNMP/Web Network Management Card.', unverified: false },
    ],
    slots: [],
    leds: [
      { id: 'led-on', label: 'ONLINE', color: 'green', position: pos3('front', 188, 28, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = pure sine-wave online inverter active.', faultMeaning: 'Off = bypass or fault.' },
      { id: 'led-batt', label: 'ON BATT', color: 'amber', position: pos3('front', 188, 54, dims), normal: FACE_NORMAL.front, meaning: 'Amber = utility failed, running on internal batteries.', faultMeaning: 'Red = replace battery / overload.' },
    ],
    quiz: makeQuiz('apc-srt3000rmxli-ups', [
      ['What is the key advantage of Online Double-Conversion UPS over line-interactive UPS?', ['Zero-millisecond transfer time and clean regenerated sine-wave output', 'Lower cost', 'No batteries required', 'Built-in Wi-Fi'], 0, 'Online UPS constantly runs off its inverter so blackouts cause zero glitch to sensitive OLTs and routers.'],
      ['Which environmental factor shortens VRLA UPS battery life most dramatically?', ['High ambient temperature (>30 °C)', 'Cool air (20 °C)', 'Fiber cables', 'Humidity at 40%'], 0, 'Every ~10 °C rise above 25 °C roughly halves lead-acid battery service life.'],
      ['How much real power (Watts) does the SRT3000RMXLI deliver at 3000 VA?', ['2700 W (0.9 power factor)', '300 W', '10,000 W', '50 W'], 0, 'Its 2700 W rating supports 0.9 PF modern switching power supplies cleanly.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (85×432×635 mm), 31.3 kg net weight, and 3000 VA / 2700 W specs match APC SRT3000RMXLI datasheet.',
    sources: [{ title: 'APC Smart-UPS On-Line SRT3000RMXLI Datasheet', url: 'https://www.apc.com/us/en/product/SRT3000RMXLI/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'APC SRT3000RMXLI (85×432×635 mm, 2U)', baseEn: 'Heavy 2U Steel Tray', baseBn: 'হেভি 2U স্টিল ট্রে', coreEn: 'Hot-Swap Battery Pack + Inverter PCB', coreBn: 'ব্যাটারি প্যাক ও ইনভার্টার বোর্ড', coreSpec: '3000 VA / 2700 W · Double-Conversion', faceEn: 'Removable LCD Bezel & Air Filter', faceBn: 'LCD বেজেল ও এয়ার ফিল্টার', coverEn: 'Top Steel Lid', coverBn: 'টপ স্টিল কভার' }),
  });
}

// 4. Generic 1U 4-Fan Rack Cooling Tray (unverified)
{
  const dims = { width: 482.6, height: 44.45, depth: 200 };
  const faces = emptyFaces(dims, 'blackAnodized', '#111827');
  addRackEars(faces, dims);
  faces.front.elements.push(
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 46, y: 22, w: 5, h: 5, props: { ledColor: 'green', labelText: 'RUN' } },
    { id: 'alm-led', kind: 'led', portId: 'led-alm', x: 74, y: 22, w: 5, h: 5, props: { ledColor: 'red', labelText: 'ALM' } },
    { id: 'vent-f', kind: 'vent', x: 260, y: 22, w: 300, h: 28 },
  );
  [90, 190, 290, 390].forEach((fx, i) => {
    faces.top.elements.push({ id: `fan-${i + 1}`, kind: 'fan', x: fx, y: 100, w: 80, h: 80, props: { labelText: `FAN ${i + 1}` } });
  });
  faces.rear.elements.push(
    { id: 'ac-in', kind: 'psu-bay', x: 64, y: 22, w: 42, h: 26, props: { labelText: 'AC IN' } },
  );
  const device: DeviceData = {
    id: 'generic-fan-tray-1u-4f',
    brand: 'netanatomy-lab',
    model: 'REF-FAN-1U4',
    name: 'Generic 1U 4-Fan Rack Cooling Tray',
    category: 'fan-tray',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'AC',
    dimensionsMM: dims,
    weightKg: 3.6,
    powerInput: '230V AC 50/60 Hz (4× 120 mm / 80 mm Axial)',
    powerW: 58,
    typicalIspRole: '1U Active Exhaust / Rack Cabinet Fan Tray',
    datasheetNote: 'Generic 1U reference design: 482.6 × 44.45 × 200 mm, 4× ball-bearing fans pulling warm air upward or out of shallow POP cabinets.',
    whatIsIt: 'A 1U rack-mounted cooling fan tray holding four axial ball-bearing fans to force convection airflow across densely stacked OLTs, switches, and servers inside enclosed cabinets.',
    useCases: ['Relieving hot spots directly above high-power chassis routers or OLTs', 'Exhausting warm air inside wall-mounted 6U/9U POP boxes'],
    commonFaults: ['Clogged dust intake filters choke airflow and shorten fan bearings.', 'Blowing exhaust downward fights natural thermal convection.'],
    unverified: true,
    ports: [],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'RUN', color: 'green', position: pos3('front', 46, 22, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = all fans spinning.', faultMeaning: 'Off = power lost.' },
      { id: 'led-alm', label: 'ALM', color: 'red', position: pos3('front', 74, 22, dims), normal: FACE_NORMAL.front, meaning: 'Off = healthy.', faultMeaning: 'Red = fan stall or overheat.' },
    ],
    quiz: makeQuiz('generic-fan-tray-1u-4f', [
      ['Which direction should a horizontal rack fan tray exhaust hot air?', ['Upward / out the rear (following natural convection)', 'Straight down into the floor', 'Sideways into blanking panels', 'Blocked off'], 0, 'Warm air rises naturally—working with convection maximizes cooling efficiency.'],
      ['What is the #1 maintenance task for rack fan trays in dusty POP rooms?', ['Regularly cleaning dust filters and listening for worn bearings', 'Painting the blades', 'Turning off 2 fans', 'Spraying water'], 0, 'Dust buildup silently raises internal chassis temperatures by 10–15 °C.'],
      ['Why are dual ball-bearing fans preferred over cheap sleeve bearings?', ['Longer MTBF (50,000+ hrs) at elevated 24/7 temperatures', 'Lower noise at 0 RPM', 'Zero power draw', 'Blue color'], 0, 'Telecom POPs run 24/7/365; ball bearings resist heat drying.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 1U 4-fan rack cooling tray reference design (482.6×44.45×200 mm).',
    sources: [{ title: 'TIA-942 Rack Airflow Management Reference', url: 'https://www.tiaonline.org', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Generic 1U 4-Fan Tray', baseEn: '1U Vent Frame Base', baseBn: '1U ভেন্ট ফ্রেম বেস', coreEn: '4× Axial Ball-Bearing Fan Bank', coreBn: '৪× অ্যাক্সিয়াল ফ্যান ব্যাংক', coreSpec: '4× AC/DC fans · ~220 CFM', faceEn: 'Front Status & Vent Bezel', faceBn: 'স্ট্যাটাস ও ভেন্ট প্যানেল', coverEn: 'Top Finger-Guard Grille', coverBn: 'টপ ফ্যান গার্ড গ্রিল' }),
  });
}

// 5. Generic 1U Brush Strip Cable Management Panel (unverified)
{
  const dims = { width: 482.6, height: 44.45, depth: 12 };
  const faces = emptyFaces(dims, 'blackAnodized', '#111827');
  addRackEars(faces, dims);
  faces.front.elements.push(
    { id: 'brush', kind: 'button', x: 241.3, y: 22.2, w: 432, h: 32, props: { buttonTag: 'brush-strip', labelText: 'BRUSH PANEL' } },
  );
  const device: DeviceData = {
    id: 'generic-brush-panel-1u',
    brand: 'netanatomy-lab',
    model: 'REF-BRUSH-1U',
    name: 'Generic 1U Brush Strip Cable Management Panel',
    category: 'cable-management',
    formFactor: '1U',
    ruSize: '1U',
    railType: 'rack',
    powerSource: 'none',
    dimensionsMM: dims,
    weightKg: 0.35,
    powerInput: 'Passive (No Power)',
    powerW: 0,
    typicalIspRole: '1U Horizontal Brush Cable Management & Airflow Seal Panel',
    datasheetNote: 'Generic 1U reference design: 482.6 × 44.45 × 12 mm steel frame with dense split nylon bristles.',
    whatIsIt: 'A 1U horizontal pass-through panel filled with dense black nylon bristles that lets patch cords route cleanly front-to-back inside a 19-inch rack while blocking dust and hot-air recirculation.',
    useCases: ['Routing Cat6 and LC/SC fiber jumpers cleanly behind patch panels and switches', 'Maintaining hot/cold aisle airflow separation where cables enter the rack'],
    commonFaults: ['Pulling fiber jumpers too tightly around bare steel edges causes microbend loss (always respect min bend radius).'],
    unverified: true,
    ports: [],
    slots: [],
    leds: [],
    quiz: makeQuiz('generic-brush-panel-1u', [
      ['What dual purpose do the nylon bristles on a 1U brush panel serve?', ['Clean front-to-back cable pass-through AND airflow/dust sealing', 'Power distribution', 'Optical amplification', 'PoE grounding'], 0, 'Bristles hug around cables so cold intake air does not leak into the rear hot aisle.'],
      ['Can fiber patch cords pass through a brush panel safely?', ['Yes — bristles cushion the jacket without crushing bend radius', 'No, only copper', 'Only power cords', 'Requires cutting the bristles'], 0, 'Soft nylon bristles protect both fiber and copper jackets while keeping racks tidy.'],
      ['How much vertical rack space does a standard horizontal brush panel occupy?', ['1U (44.45 mm)', '4U', '10U', '0U'], 0, 'Standard horizontal organizers mount in 1U or 2U EIA-310 rack slots.'],
    ]),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: 'Generic 1U brush strip cable organizer panel reference design.',
    sources: [{ title: 'EIA-310 1U Brush Panel Reference', url: 'https://www.tiaonline.org', retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: false, sourceSummary: 'Generic 1U Brush Panel', baseEn: 'Steel Mounting Frame', baseBn: 'স্টিল মাউন্টিং ফ্রেম', coreEn: 'Split Nylon Bristle Strip', coreBn: 'নাইলন ব্রাশ স্ট্রিপ', coreSpec: '432 mm pass-through width', faceEn: 'Front Retaining Bezel', faceBn: 'ফ্রন্ট রিটেনিং বেজেল', coverEn: 'Rear Clamping Bar', coverBn: 'পিছনের ক্ল্যাম্প বার' }),
  });
}

// 6. RAKwireless WisGate Edge Pro (RAK7289V2) LoRaWAN IoT Gateway (VERIFIED datasheet dims)
{
  const dims = { width: 240, height: 240, depth: 89.5 };
  const faces = emptyFaces(dims, 'whiteAbsMatte', '#e2e8f0');
  faces.top.elements.push(
    { id: 'ant-lora-1', kind: 'antenna', x: 60, y: 45, w: 18, h: 18, props: { labelText: 'LoRa 1' } },
    { id: 'ant-lora-2', kind: 'antenna', x: 180, y: 45, w: 18, h: 18, props: { labelText: 'LoRa 2' } },
    { id: 'ant-gps', kind: 'antenna', x: 120, y: 45, w: 16, h: 16, props: { labelText: 'GPS' } },
  );
  faces.bottom.elements.push(
    { id: 'eth-poe', kind: 'port', portId: 'eth-1', x: 80, y: 45, w: 18, h: 18, props: { subtype: 'rj45', labelText: 'PoE ETH' } },
    { id: 'gland-dc', kind: 'groundStud', x: 160, y: 45, w: 20, h: 20, props: { gland: true, labelText: '12V/GLAND' } },
  );
  faces.front.elements.push(
    { id: 'lbl', kind: 'label', x: 120, y: 120, w: 140, h: 28, props: { labelText: 'WisGate Edge Pro' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 100, y: 205, w: 6, h: 6, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'lora-led', kind: 'led', portId: 'led-lora', x: 140, y: 205, w: 6, h: 6, props: { ledColor: 'blue', labelText: 'LoRa' } },
  );
  const device: DeviceData = {
    id: 'rakwireless-rak7289v2',
    brand: 'rakwireless',
    model: 'RAK7289V2',
    name: 'RAKwireless WisGate Edge Pro (RAK7289V2) LoRaWAN Gateway',
    category: 'iot-gateway',
    formFactor: 'outdoor',
    ruSize: '0U',
    railType: 'pole',
    powerSource: 'PoE',
    dimensionsMM: dims,
    weightKg: 4.6,
    powerInput: 'IEEE 802.3at PoE+ / 12V DC / Solar',
    powerW: 12,
    typicalIspRole: 'Outdoor IP67 LoRaWAN IoT Backhaul Gateway (8/16-Ch)',
    datasheetNote: '240 × 240 × 89.5 mm, 4.6 kg (gateway only), IP67 aluminum/plastic enclosure per RAKwireless RAK7289V2 datasheet.',
    whatIsIt: 'An industrial IP67 outdoor LoRaWAN gateway that bridges thousands of long-range battery IoT sensors (water/power meters, weather, smart city) back over Ethernet PoE+, Wi-Fi, or optional LTE backhaul.',
    useCases: ['Deploying municipal smart utility metering across kilometers from an ISP tower', 'Solar-powered remote agriculture & environmental monitoring'],
    commonFaults: ['Operating LoRa N-type radio ports without an antenna attached damages the RF front-end.', 'Forgetting weatherproof tape/gland sealing around the outdoor PoE cable lets rainwater wick in.'],
    unverified: false,
    ports: [
      { id: 'eth-1', label: 'PoE+ Ethernet (IP67 Gland)', type: 'RJ45', position: pos3('bottom', 80, 45, dims), normal: FACE_NORMAL.bottom, speed: ['100M'], medium: 'copper', polish: 'N/A', role: 'uplink', passive: false, poe: 'at', notes: 'Waterproof Ethernet backhaul + 802.3at PoE+ input.', unverified: false },
    ],
    slots: [],
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 100, 205, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = gateway booted.', faultMeaning: 'Off = no PoE/DC power.' },
      { id: 'led-lora', label: 'LoRa', color: 'blue', position: pos3('front', 140, 205, dims), normal: FACE_NORMAL.front, meaning: 'Blue = LoRa packet concentrator active.', faultMeaning: 'Red = radio init error.' },
    ],
    quiz: makeQuiz('rakwireless-rak7289v2', [
      ['What IP rating protects the RAK7289V2 enclosure outdoors on telecom towers?', ['IP67 (dust-tight & water immersion protected)', 'IP20 indoor', 'IP00 open', 'IPX1 drip'], 0, 'IP67 aluminum+PC enclosures withstand monsoon rain, dust, and UV exposure.'],
      ['What happens if you power up a LoRaWAN gateway WITHOUT an antenna screwed into the RF port?', ['Reflected RF energy can burn out the transmit amplifier', 'Faster speed', 'Longer range', 'Auto-switches to fiber'], 0, 'Never transmit into an open unloaded N-type RF connector.'],
      ['How does the WisGate Edge Pro typically receive both power and network backhaul?', ['A single weatherproof 802.3at PoE+ Ethernet cable', 'SC/APC fiber only', 'USB 2.0', 'HDMI'], 0, 'PoE+ simplifies tower installation with one surge-protected outdoor Cat6 run.'],
    ]),
    faces,
    shape: { type: 'roundedBox', cornerRadiusMM: 12 },
  };
  specs.push({
    device,
    refVerified: true,
    refNotes: 'Dimensions (240×240×89.5 mm), 4.6 kg weight, and IP67 rating match RAKwireless WisGate Edge Pro RAK7289V2 datasheet.',
    sources: [{ title: 'RAKwireless WisGate Edge Pro RAK7289V2 Datasheet', url: 'https://docs.rakwireless.com/Product-Categories/WisGate/RAK7289-V2/Datasheet/', retrievedAt: TODAY, sourceType: 'datasheet-pdf' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: true, sourceSummary: 'RAKwireless RAK7289V2 (240×240×89.5 mm, IP67)', baseEn: 'Aluminum Alloy Heatsink Base', baseBn: 'অ্যালুমিনিয়াম হিটসিঙ্ক বেস', coreEn: 'LoRaWAN Concentrator & PoE Mainboard', coreBn: 'LoRaWAN কনসেনট্রেটর বোর্ড', coreSpec: '8/16-ch LoRa · GPS · PoE+ IP67', faceEn: 'Sealed IP67 Top Radome Cover', faceBn: 'IP67 সিলড কভার', coverEn: 'N-Type Arrestor & Gland Deck', coverBn: 'N-টাইপ অ্যারেস্টর ও গ্ল্যান্ড ডেক' }),
  });
}

// Helper for 1U/2U Service Appliance racks (AAA, CDN/MEC, IDS/IPS, VPN, 5G Core)
function addServiceServer(cfg: {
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
  driveBays?: number;
  rj45Count: number;
  sfp28Count: number;
  quiz: Array<[string, string[], number, string]>;
  coreSpec: string;
  coreEn: string;
  coreBn: string;
  sourceUrl: string;
}) {
  const dims = { width: 438, height: cfg.height, depth: cfg.depth };
  const faces = emptyFaces(dims, 'blackAnodized', '#0f172a');
  addRackEars(faces, dims);
  const midY = cfg.height / 2;

  faces.front.elements.push(
    { id: 'lcd', kind: 'lcd', x: 74, y: midY, w: 94, h: Math.min(34, cfg.height - 14), props: { lcdLines: cfg.lcdLines, labelText: 'STATUS LCD' } },
    { id: 'pwr-led', kind: 'led', portId: 'led-pwr', x: 138, y: midY - 8, w: 5, h: 5, props: { ledColor: 'green', labelText: 'PWR' } },
    { id: 'alm-led', kind: 'led', portId: 'led-alm', x: 138, y: midY + 8, w: 5, h: 5, props: { ledColor: 'amber', labelText: 'SYS' } },
  );

  const ports: DeviceData['ports'] = [];
  const slots: DeviceData['slots'] = [];
  let cursorX = 172;
  if (cfg.driveBays && cfg.height >= 80) {
    // Two rows of hot-swap 2.5" NVMe drive bays on right half
    const perRow = Math.ceil(cfg.driveBays / 2);
    for (let i = 0; i < cfg.driveBays; i++) {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      faces.front.elements.push({
        id: `nvme-${i + 1}`,
        kind: 'button',
        x: 200 + col * 52,
        y: row === 0 ? 28 : 60,
        w: 44,
        h: 22,
        props: { buttonTag: 'drive-bay', labelText: `NVMe${i}` },
      });
    }
    // Put network ports on rear for 2U storage/compute servers
    for (let i = 0; i < cfg.rj45Count; i++) {
      const id = i === 0 ? 'mgmt-1' : `eth-${i}`;
      faces.rear.elements.push({ id, kind: 'port', portId: id, x: 150 + i * 22, y: midY, w: 15, h: 13, props: { subtype: 'rj45', labelText: i === 0 ? 'BMC' : `ETH${i}` } });
      ports.push({ id, label: i === 0 ? 'BMC / IPMI MGMT' : `ETH${i} (1G/10G)`, type: 'RJ45', position: pos3('rear', 150 + i * 22, midY, dims), normal: FACE_NORMAL.rear, speed: ['1G'], medium: 'copper', polish: 'N/A', role: i === 0 ? 'mgmt' : 'access', passive: false, notes: 'Management or LAN port.', unverified: true });
    }
    for (let i = 0; i < cfg.sfp28Count; i++) {
      const id = `sfp28-${i + 1}`;
      faces.rear.elements.push({ id, kind: 'port', portId: id, x: 240 + i * 24, y: midY, w: 16, h: 12, props: { subtype: 'sfp28', labelText: `OPT${i + 1}` } });
      slots.push({ id, label: `OPT${i + 1} (25G SFP28)`, acceptedModuleTypes: ['SFP28', 'SFP+'], position: pos3('rear', 240 + i * 24, midY, dims), normal: FACE_NORMAL.rear, notes: 'High-speed 25G/10G fiber uplink.' });
    }
  } else {
    for (let i = 0; i < cfg.rj45Count; i++) {
      const id = i === 0 ? 'mgmt-1' : `eth-${i}`;
      faces.front.elements.push({ id, kind: 'port', portId: id, x: cursorX, y: midY, w: 15, h: 13, props: { subtype: 'rj45', labelText: i === 0 ? 'MGMT' : `E${i}` } });
      ports.push({ id, label: i === 0 ? 'MGMT RJ45' : `ETH${i} RJ45`, type: 'RJ45', position: pos3('front', cursorX, midY, dims), normal: FACE_NORMAL.front, speed: ['1G'], medium: 'copper', polish: 'N/A', role: i === 0 ? 'mgmt' : 'access', passive: false, notes: 'Copper interface.', unverified: true });
      cursorX += 24;
    }
    cursorX += 10;
    for (let i = 0; i < cfg.sfp28Count; i++) {
      const id = `sfp-${i + 1}`;
      faces.front.elements.push({ id, kind: 'port', portId: id, x: cursorX, y: midY, w: 16, h: 12, props: { subtype: 'sfpPlus', labelText: `S${i + 1}` } });
      slots.push({ id, label: `S${i + 1} (10G SFP+)`, acceptedModuleTypes: ['SFP+', 'SFP'], position: pos3('front', cursorX, midY, dims), normal: FACE_NORMAL.front, notes: '10G fiber interface.' });
      cursorX += 24;
    }
    faces.front.elements.push({ id: 'vent-f', kind: 'vent', x: 392, y: midY, w: 56, h: 24 });
  }

  faces.rear.elements.push(
    { id: 'psu-1', kind: 'psu-bay', x: 54, y: midY, w: 46, h: Math.min(36, cfg.height - 12), props: { labelText: 'PSU 1' } },
    { id: 'psu-2', kind: 'psu-bay', x: 108, y: midY, w: 46, h: Math.min(36, cfg.height - 12), props: { labelText: 'PSU 2' } },
    { id: 'fan-1', kind: 'fan', x: 368, y: midY, w: Math.min(36, cfg.height - 14), h: Math.min(36, cfg.height - 14), props: { labelText: 'FAN 1' } },
    { id: 'fan-2', kind: 'fan', x: 410, y: midY, w: Math.min(36, cfg.height - 14), h: Math.min(36, cfg.height - 14), props: { labelText: 'FAN 2' } },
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
    powerInput: 'Dual AC 100–240V (Redundant PSU)',
    powerW: cfg.powerW,
    typicalIspRole: cfg.role,
    datasheetNote: `Generic ${cfg.ru} server appliance reference design (${dims.width}×${dims.height}×${dims.depth} mm).`,
    whatIsIt: cfg.whatIsIt,
    useCases: cfg.useCases,
    commonFaults: cfg.commonFaults,
    unverified: true,
    ports,
    slots,
    leds: [
      { id: 'led-pwr', label: 'PWR', color: 'green', position: pos3('front', 138, midY - 8, dims), normal: FACE_NORMAL.front, meaning: 'Solid green = redundant power OK.', faultMeaning: 'Amber = PSU fault.' },
      { id: 'led-alm', label: 'SYS', color: 'amber', position: pos3('front', 138, midY + 8, dims), normal: FACE_NORMAL.front, meaning: 'Blink = service traffic active.', faultMeaning: 'Red = critical service alert.' },
    ],
    quiz: makeQuiz(cfg.id, cfg.quiz),
    faces,
    shape: { type: 'box' },
  };
  specs.push({
    device,
    refVerified: false,
    refNotes: `Generic ${cfg.ru} service appliance reference design.`,
    sources: [{ title: `${cfg.name} Architecture Reference`, url: cfg.sourceUrl, retrievedAt: TODAY, sourceType: 'catalog-spec' }],
    partsTree: makeInfraPartsTree(device.id, dims, { documentedLayout: false, sourceSummary: `${cfg.name} (${cfg.ru})`, baseEn: `${cfg.ru} Steel Server Chassis`, baseBn: `${cfg.ru} স্টিল সার্ভার চ্যাসিস`, coreEn: cfg.coreEn, coreBn: cfg.coreBn, coreSpec: cfg.coreSpec, faceEn: 'Front LCD & I/O / Drive Bay Bezel', faceBn: 'LCD ও পোর্ট/ড্রাইভ বে প্যানেল', coverEn: 'Tool-less Steel Service Lid', coverBn: 'স্টিল সার্ভিস কভার' }),
  });
}

// Note: Service nodes (AAA/RADIUS, CDN/MEC, IDS/IPS, VPN Gateway, and 5G Core AMF/SMF/UPF)
// are generated with full Batch E primitives, rear I/O, IPMI, redundant C14 PSUs, PCIe cards,
// front bezel locks, and VNF logical overlays by scripts/generate-batch-e.ts.

// Write outputs
const devicesOut = specs.map((s) => s.device);
fs.writeFileSync(OUT_DEVICES_FILE, JSON.stringify(devicesOut, null, 2) + '\n', 'utf-8');
for (const s of specs) {
  const ref = buildRef(s.device, s.sources, s.refVerified, s.refNotes);
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.json`), JSON.stringify(ref, null, 2) + '\n', 'utf-8');
  fs.writeFileSync(path.join(OUT_REF_DIR, `${s.device.id}.parts.json`), JSON.stringify(s.partsTree, null, 2) + '\n', 'utf-8');
}
console.log(`[generate-batch-d] Wrote ${specs.length} infrastructure & service devices, ${specs.length} 6-face refs, and ${specs.length} parts trees.`);

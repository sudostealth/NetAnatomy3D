import type { DeviceData } from './schemas';
import {
  DevicePartsTreeSchema,
  type DevicePartsTree,
  type PartNode,
} from './partsTreeSchema';

const rawPartModules = import.meta.glob('./reference/*.parts.json', {
  eager: true,
}) as Record<string, { default: unknown } | unknown>;

const partsTreeMap = new Map<string, DevicePartsTree>();

for (const mod of Object.values(rawPartModules)) {
  const payload =
    mod && typeof mod === 'object' && 'default' in mod
      ? (mod as { default: unknown }).default
      : mod;
  const parsed = DevicePartsTreeSchema.parse(payload);
  partsTreeMap.set(parsed.deviceId, parsed);
}

export const GENERIC_INTERNAL_DISCLAIMER = {
  en: 'Generic internal layout (illustrative). Exact PCB layout, silicon placement, and fastener counts are not publicly documented for this model.',
  bn: 'সাধারণ অভ্যন্তরীণ লেআউট (উদাহরণস্বরূপ)। এই মডেলের সঠিক PCB নকশা, চিপের অবস্থান ও স্ক্রু সংখ্যা প্রকাশিত নয়।',
};

export function hasDocumentedPartsTree(deviceId: string): boolean {
  return partsTreeMap.has(deviceId);
}

export function buildGenericPartsTree(device: DeviceData): DevicePartsTree {
  const { width: w, height: h, depth: d } = device.dimensionsMM;
  const isRack =
    device.formFactor === '1U' || device.formFactor === '2U' || device.formFactor === '3U';
  const isPlastic =
    device.category === 'onu' ||
    device.category === 'access-point' ||
    device.category === 'splitter';
  const isDisc = device.category === 'access-point';
  const isPassive = device.category === 'splitter';

  const liftY = Math.max(46, h * 1.45);
  const spreadX = Math.max(40, w * 0.24);
  const spreadZ = Math.max(42, d * 0.28);

  const parts: PartNode[] = [
    {
      id: 'bottom-plate',
      order: 1,
      name: { en: 'Base Enclosure Tray', bn: 'নিচের চ্যাসিস ট্রে' },
      function: {
        en: 'Structural lower shell supporting standoffs, mainboard, and grounding path.',
        bn: 'মূল কাঠামো যা স্ট্যান্ডঅফ, মাদারবোর্ড এবং গ্রাউন্ডিং পথ ধরে রাখে।',
      },
      keySpec: `${w} × ${d} mm base`,
      material: isPlastic ? 'Flame-retardant ABS/PC' : 'Powder-coated steel',
      fasteners: 'Integrated standoffs',
      tool: 'ESD Wrist Strap',
      connections: ['pcb'],
      kind: 'bottom-plate',
      sizeMm: [w * 0.94, Math.max(1.8, h * 0.06), d * 0.92],
      offsetMm: [0, -h * 0.42, 0],
      explodeVectorMm: [0, -Math.max(26, h * 0.72), 0],
      assemblyOrder: 1,
      instruction: {
        en: 'Place the base tray on an ESD-safe mat with the front edge facing you.',
        bn: 'ESD ম্যাটের ওপর সামনের দিক নিজের দিকে রেখে নিচের চ্যাসিস ট্রেটি বসান।',
      },
      documented: false,
      qty: 1,
    },
    {
      id: 'rubber-feet',
      order: 2,
      name: { en: 'Elastomer Isolation Feet', bn: 'রাবার আইসোলেশন পায়া' },
      function: {
        en: 'Dampens vibration and lifts the chassis for bottom convection clearance.',
        bn: 'কম্পন কমায় এবং নিচে বাতাস চলাচলের জন্য ফাঁকা জায়গা রাখে।',
      },
      keySpec: 'Set of 4 pads',
      material: 'EPDM Silicone Rubber',
      fasteners: 'Pressure-sensitive adhesive',
      tool: 'None',
      connections: ['bottom-plate'],
      kind: 'rubber-feet',
      sizeMm: [Math.min(18, w * 0.08), 3, Math.min(18, d * 0.08)],
      offsetMm: [0, -h * 0.49, 0],
      explodeVectorMm: [0, -Math.max(48, h * 1.18), 0],
      assemblyOrder: 2,
      documented: false,
      qty: 4,
    },
    {
      id: 'pcb',
      order: 3,
      name: { en: 'Main System PCB', bn: 'মূল সিস্টেম PCB' },
      function: {
        en: isPassive
          ? 'Optical waveguide carrier board (illustrative passive mounting block).'
          : 'Carries forwarding SoC/ASIC, PHY traces, power regulation, and I/O headers.',
        bn: isPassive
          ? 'অপটিক্যাল ওয়েভগাইড ক্যারিয়ার ব্লক (প্যাসিভ)।'
          : 'প্রসেসর, PHY ট্রেস, পাওয়ার রেগুলেশন এবং পোর্ট কানেক্টর ধারণ করে।',
      },
      keySpec: `${Math.round(w * 0.84)} × ${Math.round(d * 0.78)} mm multi-layer`,
      material: isPassive ? 'Quartz silica substrate' : 'FR-4 Tg170 PCB',
      fasteners: 'M3 brass standoffs (typical)',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate', 'soc-heatsink', 'psu'],
      kind: isPassive ? 'optical-bosa' : 'pcb',
      sizeMm: [w * 0.84, Math.max(1.8, isPassive ? h * 0.35 : 2.0), d * 0.78],
      offsetMm: [0, -h * 0.24, 0],
      explodeVectorMm: [0, Math.max(6, h * 0.16), 0],
      assemblyOrder: 3,
      instruction: {
        en: 'Align the main PCB onto the chassis standoffs and snug standoffs diagonally.',
        bn: 'স্ট্যান্ডঅফের সাথে PCB মিলিয়ে বসান এবং কোণাকুণিভাবে হালকা টাইট দিন।',
      },
      documented: false,
      qty: 1,
    },
  ];

  if (!isPassive) {
    parts.push(
      {
        id: 'soc-heatsink',
        order: 4,
        name: { en: 'SoC / ASIC Heatsink', bn: 'SoC / ASIC হিটসিঙ্ক' },
        function: {
          en: 'Pulls thermal load from the main processor / switch chip into airflow.',
          bn: 'প্রসেসর ও সুইচ চিপের তাপ শোষণ করে বাতাসে ছড়িয়ে দেয়।',
        },
        keySpec: 'Extruded finned block (illustrative)',
        material: 'Anodized Aluminum 6063',
        fasteners: 'Spring-loaded push pins',
        tool: 'None / Thermal paste',
        connections: ['pcb'],
        kind: 'soc-heatsink',
        sizeMm: [Math.min(64, w * 0.28), Math.min(20, h * 0.42), Math.min(64, d * 0.28)],
        offsetMm: [-w * 0.08, -h * 0.02, 0],
        explodeVectorMm: [-spreadX * 0.22, liftY * 0.56, 0],
        assemblyOrder: 4,
        instruction: {
          en: 'Apply fresh thermal interface pad and seat the finned heatsink evenly on the SoC.',
          bn: 'থার্মাল প্যাড বসিয়ে চিপের ওপর হিটসিঙ্কটি সমানভাবে চাপ দিয়ে আটকান।',
        },
        documented: false,
        qty: 1,
      },
      {
        id: 'memory-ic',
        order: 5,
        name: { en: 'RAM / Flash Package', bn: 'RAM / ফ্ল্যাশ চিপ' },
        function: {
          en: 'Stores firmware OS image, config database, and packet buffers.',
          bn: 'ফার্মওয়্যার OS, কনফিগারেশন এবং প্যাকেট বাফার সংরক্ষণ করে।',
        },
        keySpec: 'On-board soldered BGA/SOP (typical)',
        material: 'Epoxy IC mold',
        fasteners: 'Reflow soldered',
        tool: 'Hot-air rework (factory)',
        connections: ['pcb'],
        kind: 'memory-ic',
        sizeMm: [Math.min(28, w * 0.14), 3.0, Math.min(20, d * 0.12)],
        offsetMm: [w * 0.16, -h * 0.15, d * 0.14],
        explodeVectorMm: [spreadX * 0.3, liftY * 0.4, spreadZ * 0.2],
        assemblyOrder: 5,
        documented: false,
        qty: 1,
      },
      {
        id: 'psu',
        order: 6,
        name: { en: 'Power Regulation Stage', bn: 'পাওয়ার সাপ্লাই স্টেজ' },
        function: {
          en: `Converts ${device.powerInput} to clean internal DC logic rails (~${device.powerW} W max).`,
          bn: `${device.powerInput} ইনপুটকে নিরাপদ DC ভোল্টেজে রূপান্তর করে (সর্বোচ্চ ~${device.powerW} W)।`,
        },
        keySpec: `${device.powerInput} · ${device.powerW} W`,
        material: 'FR-4 + transformer coils',
        fasteners: 'M3 screws (4x typical)',
        tool: '#1 Phillips Driver',
        connections: ['pcb', 'power-cable'],
        kind: 'psu',
        sizeMm: [Math.min(96, w * 0.28), Math.max(12, h * 0.44), Math.min(82, d * 0.34)],
        offsetMm: [w * 0.24, -h * 0.12, -d * 0.14],
        explodeVectorMm: [spreadX * 0.65, liftY * 0.32, -spreadZ * 0.4],
        assemblyOrder: 6,
        documented: false,
        qty: 1,
      },
      {
        id: 'power-cable',
        order: 7,
        name: { en: 'Internal DC Power Harness', bn: 'অভ্যন্তরীণ DC পাওয়ার কেবল' },
        function: {
          en: 'Routes regulated DC rails between the PSU module and mainboard header.',
          bn: 'PSU থেকে মাদারবোর্ডে DC পাওয়ার সরবরাহ করে।',
        },
        keySpec: 'Keyed multi-pin harness',
        material: '18 AWG PVC insulated copper',
        fasteners: 'Locking Molex/JST latch',
        tool: 'None',
        connections: ['psu', 'pcb'],
        kind: 'power-cable',
        sizeMm: [Math.min(54, w * 0.2), 5, Math.min(28, d * 0.16)],
        offsetMm: [w * 0.08, -h * 0.06, -d * 0.1],
        explodeVectorMm: [spreadX * 0.42, liftY * 0.72, -spreadZ * 0.22],
        assemblyOrder: 7,
        documented: false,
        qty: 1,
      },
    );
  }

  if (isRack) {
    parts.push(
      {
        id: 'fan',
        order: 8,
        name: { en: 'Chassis Cooling Fan', bn: 'কুলিং ফ্যান মডিউল' },
        function: {
          en: 'Maintains forced front-to-back or side-to-side airflow across heatsinks.',
          bn: 'হিটসিঙ্কের ওপর দিয়ে নিরবচ্ছিন্ন বাতাস প্রবাহ বজায় রাখে।',
        },
        keySpec: '40 mm PWM axial fan (typical)',
        material: 'Glass-filled PBT impeller',
        fasteners: 'M3/M4 fan screws (4x)',
        tool: '#2 Phillips Driver',
        connections: ['pcb'],
        kind: 'fan',
        sizeMm: [36, Math.max(24, h * 0.72), 20],
        offsetMm: [w * 0.34, 0, -d * 0.32],
        explodeVectorMm: [spreadX * 0.48, liftY * 0.14, -spreadZ * 0.9],
        assemblyOrder: 8,
        documented: false,
        qty: 1,
      },
      {
        id: 'rack-ears',
        order: 9,
        name: { en: '19-inch Rack Mount Ears', bn: '১৯-ইঞ্চি র‍্যাক মাউন্ট ইয়ার' },
        function: {
          en: 'Secures the chassis into standard EIA-310 19-inch telecom racks.',
          bn: 'স্ট্যান্ডার্ড ১৯-ইঞ্চি সার্ভার র‍্যাকে ডিভাইসটি শক্তভাবে আটকায়।',
        },
        keySpec: 'EIA-310 465.1 mm hole span',
        material: 'Powder-coated steel',
        fasteners: 'M4 countersunk screws (8x)',
        tool: '#2 Phillips Driver',
        connections: ['bottom-plate'],
        kind: 'rack-ears',
        sizeMm: [22, Math.max(36, h * 0.92), 24],
        offsetMm: [-w * 0.51, 0, d * 0.42],
        explodeVectorMm: [-spreadX * 0.95, 0, spreadZ * 0.32],
        assemblyOrder: 9,
        documented: false,
        qty: 2,
      },
    );
  }

  if (!isDisc) {
    parts.push({
      id: 'faceplate',
      order: 10,
      name: { en: 'Front Bezel / Faceplate', bn: 'সামনের ফেসপ্লেট' },
      function: {
        en: 'Labels port silkscreen, guides LED light pipes, and protects port cages.',
        bn: 'পোর্টের নাম দেখায়, LED আলো সামনে আনে এবং পোর্ট কেজ সুরক্ষিত রাখে।',
      },
      keySpec: `${w} × ${h} mm silkscreen panel`,
      material: isPlastic ? 'Molded ABS/PC' : 'Anodized Aluminum',
      fasteners: 'Snap clips / side screws',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate', 'pcb'],
      kind: 'faceplate',
      sizeMm: [w * 0.98, h * 0.92, 4.0],
      offsetMm: [0, 0, d * 0.47],
      explodeVectorMm: [0, 0, spreadZ * 1.15],
      assemblyOrder: 10,
      documented: false,
      qty: 1,
    });
  }

  parts.push(
    {
      id: 'top-cover',
      order: 11,
      name: { en: isDisc ? 'Top Radome Dome' : 'Top Enclosure Cover', bn: isDisc ? 'উপরের ডোম কভার' : 'উপরের মেটাল ঢাকনা' },
      function: {
        en: 'Seals internal electronics from dust, EMI leakage, and accidental contact.',
        bn: 'ধূলাবালি, EMI লিকেজ এবং সরাসরি স্পর্শ থেকে অভ্যন্তরীণ সার্কিট রক্ষা করে।',
      },
      keySpec: isDisc ? `Ø${w} mm dome` : `${w} × ${d} mm lid`,
      material: isPlastic ? 'UV-stabilized polycarbonate' : 'Powder-coated steel',
      fasteners: 'Perimeter screws / bayonet ring',
      tool: '#1 Phillips Driver',
      connections: ['bottom-plate'],
      kind: 'top-cover',
      sizeMm: [w * 0.96, Math.max(2.0, h * 0.08), d * 0.94],
      offsetMm: [0, h * 0.46, 0],
      explodeVectorMm: [0, liftY * 1.18, 0],
      assemblyOrder: 11,
      instruction: {
        en: 'Slide the top cover straight down over the chassis rails until flush with the bezel.',
        bn: 'উপরের ঢাকনাটি ফেসপ্লেটের সাথে সমান না হওয়া পর্যন্ত সোজা নিচে নামিয়ে বসান।',
      },
      documented: false,
      qty: 1,
    },
    {
      id: 'screws',
      order: 12,
      name: { en: 'Chassis Fastener Screws', bn: 'চ্যাসিস ফাস্টেনার স্ক্রু' },
      function: {
        en: 'Locks the top enclosure lid and keeps electrical ground continuity intact.',
        bn: 'ঢাকনা শক্তভাবে আটকে রাখে এবং গ্রাউন্ডিং সংযোগ নিশ্চিত করে।',
      },
      keySpec: 'M3 × 6 mm Phillips (set)',
      material: 'Nickel-plated steel',
      fasteners: '6× machine screws (typical)',
      tool: '#1 Phillips Driver',
      connections: ['top-cover', 'bottom-plate'],
      kind: 'screws',
      sizeMm: [6, 6, 6],
      offsetMm: [0, h * 0.5, 0],
      explodeVectorMm: [0, liftY * 1.62, 0],
      assemblyOrder: 12,
      instruction: {
        en: 'Tighten all perimeter screws evenly in a criss-cross pattern — do not over-torque.',
        bn: 'সব স্ক্রু আড়াআড়ি ক্রমে সমানভাবে টাইট দিন — অতিরিক্ত জোর দেবেন না।',
      },
      documented: false,
      qty: 6,
    },
  );

  return {
    deviceId: device.id,
    documentedLayout: false,
    disclaimer: GENERIC_INTERNAL_DISCLAIMER,
    sourceSummary: 'Generic internal layout (illustrative)',
    parts: parts.sort((a, b) => a.assemblyOrder - b.assemblyOrder),
  };
}

export function getDevicePartsTree(device: DeviceData): DevicePartsTree {
  const existing = partsTreeMap.get(device.id);
  if (existing) return existing;
  return buildGenericPartsTree(device);
}

/**
 * Formats BOM rows for Copy Text and Copy CSV actions.
 */
export function formatPartsBomAsText(deviceName: string, tree: DevicePartsTree): string {
  const header = `BOM — ${deviceName} (${tree.documentedLayout ? 'Documented reference' : 'Generic internal layout (illustrative)'})`;
  const lines = tree.parts.map(
    (p, idx) =>
      `${idx + 1}. ${p.name.en} (×${p.qty}) | ${p.keySpec} | ${p.material} | Fasteners: ${p.fasteners} | Tool: ${p.tool}`,
  );
  return [header, '----------------------------------------', ...lines].join('\n');
}

export function formatPartsBomAsCsv(tree: DevicePartsTree): string {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [
    ['Order', 'ID', 'Part (EN)', 'Part (BN)', 'Qty', 'Key Spec', 'Material', 'Fasteners', 'Tool', 'Documented', 'Source'].join(','),
    ...tree.parts.map((p) =>
      [
        p.assemblyOrder,
        esc(p.id),
        esc(p.name.en),
        esc(p.name.bn),
        p.qty,
        esc(p.keySpec),
        esc(p.material),
        esc(p.fasteners),
        esc(p.tool),
        p.documented ? 'Yes' : 'Generic',
        esc(p.source ?? 'Generic illustrative layout'),
      ].join(','),
    ),
  ];
  return rows.join('\n');
}

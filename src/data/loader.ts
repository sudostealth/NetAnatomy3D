import { z } from 'zod';
import brandsRaw from './brands/brands.json';
import testCubeRaw from './devices/test-cube.json';
import mikrotikRaw from './devices/mikrotik.json';
import ciscoJuniperRaw from './devices/cisco-juniper.json';
import huaweiZteRaw from './devices/huawei-zte.json';
import bangladeshOltOnuRaw from './devices/bangladesh-olt-onu.json';
import accessMcSplittersRaw from './devices/access-mc-splitters.json';
import batchANetworkSecurityRaw from './devices/batch-a-network-security.json';
import batchBPassiveRaw from './devices/batch-b-passive.json';
import batchCTestRaw from './devices/batch-c-test.json';
import batchDInfraServiceRaw from './devices/batch-d-infra-service.json';
import batchEServiceRaw from './devices/batch-e-service.json';
import modulesRaw from './modules/index.json';
import cablesRaw from './cables/index.json';
import connectorsRaw from './connectors/index.json';
import rulesRaw from './rules/index.json';
import lessonsRaw from './education/lessons.json';
import faultsRaw from './education/faults.json';
import glossaryRaw from './education/glossary.json';
import {
  BrandSchema,
  CableSchema,
  CompatibilityRuleSchema,
  ConnectorSchema,
  DeviceSchema,
  FaultScenarioSchema,
  GlossaryEntrySchema,
  LabPartDefinitionSchema,
  LessonSchema,
  ModuleSchema,
  type BrandData,
  type CableData,
  type CompatibilityRuleData,
  type ConnectorData,
  type DeviceData,
  type FaceName,
  type FaultScenarioData,
  type GlossaryEntryData,
  type LabPartJsonData,
  type LessonData,
  type ModuleData,
} from './schemas';
import {
  expandReferenceElement,
  getReferenceDeviceById,
  type ParsedReferenceElement,
} from './referenceLoader';
import { REF_FACE_NAMES, REF_FACE_NORMAL, refFaceToCenterMm } from '../three/parts/coords';

const brands: BrandData[] = z.array(BrandSchema).parse(brandsRaw);

const rawDeviceList: unknown[] = [
  ...mikrotikRaw,
  ...ciscoJuniperRaw,
  ...huaweiZteRaw,
  ...bangladeshOltOnuRaw,
  ...accessMcSplittersRaw,
  ...batchANetworkSecurityRaw,
  ...batchBPassiveRaw,
  ...batchCTestRaw,
  ...batchDInfraServiceRaw,
  ...batchEServiceRaw,
  testCubeRaw,
];
const devices: DeviceData[] = z.array(DeviceSchema).parse(rawDeviceList);

const modules: ModuleData[] = z.array(ModuleSchema).parse(modulesRaw);
const cables: CableData[] = z.array(CableSchema).parse(cablesRaw);
const connectors: ConnectorData[] = z.array(ConnectorSchema).parse(connectorsRaw);
const rules: CompatibilityRuleData[] = z.array(CompatibilityRuleSchema).parse(rulesRaw);
const lessons: LessonData[] = z.array(LessonSchema).parse(lessonsRaw).sort((a, b) => a.order - b.order);
const faultScenarios: FaultScenarioData[] = z.array(FaultScenarioSchema).parse(faultsRaw);
const glossaryEntries: GlossaryEntryData[] = z.array(GlossaryEntrySchema).parse(glossaryRaw);

const CANONICAL_PART_ORDER: string[] = [
  'rj45-assembly',
  'utp-cable',
  'fiber-cross-section',
  'fiber-connector',
  'patch-cord',
  'transceiver-module',
  'plc-splitter',
  'onu-stick-pcb',
];

const partModulesGlob = import.meta.glob('./parts/*.json', { eager: true }) as Record<
  string,
  { default?: unknown } | unknown
>;

const labParts: LabPartJsonData[] = Object.values(partModulesGlob)
  .map((mod) => {
    const raw =
      typeof mod === 'object' && mod !== null && 'default' in mod
        ? (mod as { default: unknown }).default
        : mod;
    return LabPartDefinitionSchema.parse(raw);
  })
  .sort((a, b) => {
    const ia = CANONICAL_PART_ORDER.indexOf(a.id);
    const ib = CANONICAL_PART_ORDER.indexOf(b.id);
    const pa = ia === -1 ? 999 : ia;
    const pb = ib === -1 ? 999 : ib;
    return pa !== pb ? pa - pb : a.title.localeCompare(b.title);
  });

export interface DeviceHotspotView {
  id: string;
  label: string;
  kind: 'port' | 'slot' | 'led' | 'hardware';
  position: [number, number, number];
  normal: [number, number, number];
  whatIsIt: string;
  whereUsedInIsp: string;
  specs: Record<string, string | number | boolean>;
  commonFaults: string[];
  ledColor?: 'green' | 'amber' | 'red' | 'blue' | 'cyan';
  unverified?: boolean;
}

export function getBrands(): BrandData[] {
  return brands;
}

export function getBrandById(id: string): BrandData | undefined {
  return brands.find((b) => b.id === id);
}

export function getDevices(): DeviceData[] {
  return devices;
}

export function getDeviceById(id: string): DeviceData | undefined {
  return devices.find((d) => d.id === id);
}

export function getModules(): ModuleData[] {
  return modules;
}

export function getModuleById(id: string): ModuleData | undefined {
  return modules.find((m) => m.id === id);
}

export function getCables(): CableData[] {
  return cables;
}

export function getConnectors(): ConnectorData[] {
  return connectors;
}

export function getCompatibilityRules(): CompatibilityRuleData[] {
  return rules;
}

export function getLessons(): LessonData[] {
  return lessons;
}

export function getFaultScenarios(): FaultScenarioData[] {
  return faultScenarios;
}

export function getGlossaryEntries(): GlossaryEntryData[] {
  return glossaryEntries;
}

export function getParts(): LabPartJsonData[] {
  return labParts;
}

export function getPartById(id: string): LabPartJsonData | undefined {
  return labParts.find((p) => p.id === id);
}

export function getDeviceHotspots(device: DeviceData): DeviceHotspotView[] {
  const ref = getReferenceDeviceById(device.id);
  const refPlacementByLinkedId = new Map<
    string,
    { face: FaceName; parsed: ParsedReferenceElement; position: [number, number, number]; normal: [number, number, number] }
  >();
  const hardwareExtras: Array<{
    face: FaceName;
    parsed: ParsedReferenceElement;
    position: [number, number, number];
    normal: [number, number, number];
  }> = [];

  if (ref) {
    for (const face of REF_FACE_NAMES) {
      const fd = ref.faces[face];
      if (fd.coverageStatus === 'missing') continue;
      for (const el of fd.elements) {
        const parsed = expandReferenceElement(el, face);
        if (parsed.isLineCardCarrier) continue;
        const pos = refFaceToCenterMm(face, el.position.x, el.position.y, 1.8, ref.dimensionsMM);
        const normal = REF_FACE_NORMAL[face];
        if (!refPlacementByLinkedId.has(parsed.linkedId)) {
          refPlacementByLinkedId.set(parsed.linkedId, { face, parsed, position: pos, normal });
        }
        if (!refPlacementByLinkedId.has(el.id)) {
          refPlacementByLinkedId.set(el.id, { face, parsed, position: pos, normal });
        }
        if (
          el.kind === 'psu' ||
          el.kind === 'fan' ||
          el.kind === 'reset' ||
          el.kind === 'switch' ||
          el.kind === 'ground-lug'
        ) {
          hardwareExtras.push({ face, parsed, position: pos, normal });
        }
      }
    }
  }

  const coveredIds = new Set<string>();

  const portHotspots: DeviceHotspotView[] = device.ports.map((p) => {
    coveredIds.add(p.id);
    const matched = refPlacementByLinkedId.get(p.id);
    return {
      id: p.id,
      label: p.label,
      kind: 'port',
      position: matched ? matched.position : p.position,
      normal: matched ? matched.normal : p.normal,
      whatIsIt: p.whatIsIt ?? p.notes,
      whereUsedInIsp: p.whereUsedInIsp ?? device.typicalIspRole,
      specs: {
        Type: p.type,
        Medium: p.medium.toUpperCase(),
        Speeds: p.speed.join(', '),
        Polish: p.polish,
        ...(p.ponType && p.ponType !== 'N/A' ? { 'PON Mode': p.ponType } : {}),
        ...(p.poe && p.poe !== 'none' ? { PoE: p.poe } : {}),
        ...(p.wavelengthNm ? { 'Wavelength (nm)': p.wavelengthNm.join(' / ') } : {}),
        ...(p.insertionLossDb !== undefined ? { 'Insertion Loss': `${p.insertionLossDb} dB` } : {}),
      },
      commonFaults: p.commonFaults ?? device.commonFaults,
      unverified: p.unverified ?? device.unverified,
    };
  });

  const slotHotspots: DeviceHotspotView[] = device.slots.map((s) => {
    coveredIds.add(s.id);
    const defaultMod = s.defaultModuleId ? getModuleById(s.defaultModuleId) : undefined;
    const matched = refPlacementByLinkedId.get(s.id);
    return {
      id: s.id,
      label: s.label,
      kind: 'slot',
      position: matched ? matched.position : s.position,
      normal: matched ? matched.normal : s.normal,
      whatIsIt:
        s.notes ??
        `Pluggable transceiver cage accepting ${s.acceptedModuleTypes.join(', ')} modules.`,
      whereUsedInIsp: device.typicalIspRole,
      specs: {
        'Accepted Modules': s.acceptedModuleTypes.join(', '),
        ...(defaultMod ? { 'Default Optic': defaultMod.name } : {}),
        ...(defaultMod ? { Connector: defaultMod.connector } : {}),
        ...(defaultMod?.ponClass && defaultMod.ponClass !== 'N/A'
          ? { 'PON Class': defaultMod.ponClass }
          : {}),
      },
      commonFaults: defaultMod?.commonFaults ?? device.commonFaults,
    };
  });

  const ledHotspots: DeviceHotspotView[] = device.leds.map((l) => {
    coveredIds.add(l.id);
    const matched = refPlacementByLinkedId.get(l.id);
    return {
      id: l.id,
      label: l.label,
      kind: 'led',
      position: matched ? matched.position : l.position,
      normal: matched ? matched.normal : l.normal,
      ledColor: l.color,
      whatIsIt: l.meaning,
      whereUsedInIsp: 'Front-panel visual diagnostic indicator for NOC and field troubleshooting.',
      specs: {
        Color: l.color,
        'Normal State': l.meaning,
        ...(l.faultMeaning ? { 'Fault State': l.faultMeaning } : {}),
      },
      commonFaults: l.faultMeaning ? [l.faultMeaning] : device.commonFaults,
    };
  });

  const hardwareHotspots: DeviceHotspotView[] = hardwareExtras
    .filter((item) => !coveredIds.has(item.parsed.linkedId) && !coveredIds.has(item.parsed.element.id))
    .map(({ face, parsed, position, normal }) => {
      const el = parsed.element;
      coveredIds.add(el.id);
      return {
        id: parsed.linkedId,
        label: el.label || `${el.kind.toUpperCase()} (${face})`,
        kind: 'hardware',
        position,
        normal,
        whatIsIt:
          el.notes ||
          `${el.kind} hardware sub-assembly mounted on the ${face} face (${el.material}).`,
        whereUsedInIsp: device.typicalIspRole,
        specs: {
          Face: face.toUpperCase(),
          Material: el.material,
          'Dimensions (mm)': `${el.size.widthMM} × ${el.size.heightMM}`,
        },
        commonFaults: device.commonFaults,
      };
    });

  return [...portHotspots, ...slotHotspots, ...ledHotspots, ...hardwareHotspots];
}

export function parseSpeedGbps(speedLabel: string): number {
  const upper = speedLabel.toUpperCase();
  if (upper.includes('40G')) return 40;
  if (upper.includes('25G')) return 25;
  if (upper.includes('10G')) return 10;
  if (upper.includes('2.5G')) return 2.5;
  if (upper.includes('1.25G') || upper.includes('1G')) return 1;
  if (upper.includes('100M')) return 0.1;
  if (upper.includes('10M')) return 0.01;
  return 0;
}

export function getDeviceMaxSpeedGbps(device: DeviceData): number {
  let max = 0;
  for (const p of device.ports) {
    for (const s of p.speed) {
      max = Math.max(max, parseSpeedGbps(s));
    }
  }
  for (const slot of device.slots) {
    if (slot.acceptedModuleTypes.includes('QSFP+')) max = Math.max(max, 40);
    if (slot.acceptedModuleTypes.includes('SFP28')) max = Math.max(max, 25);
    if (slot.acceptedModuleTypes.includes('SFP+') || slot.acceptedModuleTypes.includes('XGS-PON-SFP+')) {
      max = Math.max(max, 10);
    }
    if (slot.acceptedModuleTypes.includes('GPON-OLT-SFP')) max = Math.max(max, 2.5);
    if (
      slot.acceptedModuleTypes.includes('SFP') ||
      slot.acceptedModuleTypes.includes('EPON-OLT-SFP')
    ) {
      max = Math.max(max, 1);
    }
  }
  return max;
}

import type { ReferenceDevice, ReferenceElement, ReferenceSource } from '../data/referenceSchema';
import type { DeviceData, FaceName, ModuleData, PortData, SlotData } from '../data/schemas';
import { expandReferenceElement, type ParsedReferenceElement } from '../data/referenceLoader';
import { REF_FACE_NAMES } from '../three/parts/coords';
import type { LedScenario } from '../store/useAppStore';
import { inferPortUse, LED_SCENARIO_GUIDES } from './deviceInsights';

export type ProvenanceKind = 'verified' | 'typical' | 'unverified';

export interface ProvenanceInfo {
  kind: ProvenanceKind;
  label: string;
  sourceTitle?: string;
  sourceUrl?: string;
  note?: string;
}

export interface PhysicalPortRow {
  id: string;
  hotspotId: string;
  face: FaceName;
  silkscreenLabel: string;
  osName: string;
  speedList: string[];
  connector: string;
  medium: string;
  poe: string;
  ledBehavior: string;
  acceptedModules: string[];
  typicalUse: 'uplink' | 'downlink' | 'mgmt' | 'console' | 'pon' | 'power' | 'usb' | 'optical-split';
  provenance: ProvenanceInfo;
}

export interface LedLegendRow {
  id: string;
  ledName: string;
  hotspotId?: string;
  color: string;
  solidMeaning: string;
  blinkMeaning: string;
  offMeaning: string;
  currentStateLabel: string;
  currentStateTone: 'ok' | 'warn' | 'fail' | 'off';
  nocAction: string;
  provenance: ProvenanceInfo;
}

export interface InternalBlockItem {
  id: 'cpu' | 'switchChip' | 'ram' | 'flash' | 'phys' | 'psu' | 'fans';
  title: string;
  value: string;
  role: string;
  documented: boolean;
  partKind?: string;
  provenance: ProvenanceInfo;
}

export interface DeviceInternalsSpec {
  hasOpenCaseView: boolean;
  blocks: InternalBlockItem[];
  architectureSummary: string;
}

export interface CliCommandEntry {
  id: string;
  vendorFamily: string;
  tool: string;
  command: string;
  purpose: string;
  expectedOutput: string;
  howToRead: string[];
  provenance: ProvenanceInfo;
}

export interface FaultPlaybookItem {
  id: string;
  title: string;
  categoryTag: string;
  severity: 'critical' | 'warning';
  symptoms: string;
  cause: string;
  testStep: string;
  cliCommand?: string;
  fix: string;
  ledScenario?: LedScenario;
  provenance: ProvenanceInfo;
}

function pickPrimarySource(reference?: ReferenceDevice): ReferenceSource | undefined {
  if (!reference?.sources || reference.sources.length === 0) return undefined;
  return (
    reference.sources.find(
      (s) =>
        s.sourceType === 'product-page' ||
        s.sourceType === 'datasheet-pdf' ||
        s.sourceType === 'quick-guide',
    ) ?? reference.sources[0]
  );
}

export function getDeviceProvenance(
  device: DeviceData,
  reference?: ReferenceDevice,
  isItemVerified?: boolean,
  customNote?: string,
): ProvenanceInfo {
  const src = pickPrimarySource(reference);
  if (isItemVerified === false) {
    return {
      kind: 'unverified',
      label: 'Unverified',
      sourceTitle: src?.title,
      sourceUrl: src?.url,
      note: customNote ?? 'Estimated from vendor product imagery or partial datasheet; see /docs/unverified.md.',
    };
  }
  if ((isItemVerified === true || (reference?.verified && !device.unverified)) && src) {
    return {
      kind: 'verified',
      label: 'Verified',
      sourceTitle: src.title,
      sourceUrl: src.url,
      note: customNote ?? `Confirmed in ${src.title} (${src.retrievedAt}).`,
    };
  }
  if (src && !device.unverified) {
    return {
      kind: 'verified',
      label: 'Verified',
      sourceTitle: src.title,
      sourceUrl: src.url,
      note: customNote ?? `Sourced from ${src.title}.`,
    };
  }
  return {
    kind: 'unverified',
    label: 'Unverified',
    sourceTitle: src?.title,
    sourceUrl: src?.url,
    note: customNote ?? 'Some mechanical or electrical details await official CAD/teardown confirmation.',
  };
}

export function typicalProvenance(note: string): ProvenanceInfo {
  return {
    kind: 'typical',
    label: 'Typical',
    note,
  };
}

function formatPoe(poe?: PortData['poe'], budgetW?: number): string {
  if (!poe || poe === 'none') return 'No PoE';
  const base =
    poe === 'af'
      ? '802.3af (15.4 W)'
      : poe === 'at'
        ? '802.3at (30 W)'
        : poe === 'bt'
          ? '802.3bt (60–90 W)'
          : 'Passive 24V';
  return budgetW ? `${base} · ${budgetW}W pool` : base;
}

function inferOsPortName(
  device: DeviceData,
  silkscreen: string,
  subtype: ParsedReferenceElement['subtype'],
  index1Based: number,
  fallbackId: string,
): string {
  const brand = device.brand.toLowerCase();
  const cleanLabel = silkscreen.trim();

  if (subtype === 'console-rj45') {
    if (brand === 'mikrotik') return 'serial0';
    if (brand === 'cisco') return 'con 0';
    return cleanLabel.toLowerCase() || 'console0';
  }
  if (subtype === 'usbA' || subtype === 'usbC') {
    if (brand === 'mikrotik') return `usb${index1Based}`;
    return `usb${index1Based - 1}`;
  }
  if (subtype === 'dc-barrel' || subtype === 'dc-terminal' || subtype === 'iec-c14') {
    return `pwr-in${index1Based > 1 ? index1Based : ''}`;
  }
  if (subtype === 'pon-sc' || subtype === 'scApc' || subtype === 'scUpc') {
    if (device.category === 'olt') {
      if (brand === 'huawei') return `gpon 0/1/${index1Based - 1}`;
      if (brand === 'zte') return `gpon-olt_1/1/${index1Based}`;
      if (brand === 'vsol' || brand === 'bdcom' || brand === 'cdata') {
        const isEpon = device.model.toLowerCase().includes('p') || device.whatIsIt.toLowerCase().includes('epon');
        return `${isEpon ? 'epon' : 'gpon'} 0/${index1Based}`;
      }
      return `pon0/${index1Based}`;
    }
    if (device.category === 'splitter') {
      return /in|com/i.test(cleanLabel) ? 'COM-IN' : `OUT-${index1Based}`;
    }
    return 'pon0';
  }

  if (brand === 'mikrotik') {
    if (subtype === 'sfp28') return `sfp28-${index1Based}`;
    if (subtype === 'qsfpPlus') return `qsfpplus${index1Based}-1`;
    if (subtype === 'sfpPlus') return `sfp-sfpplus${index1Based}`;
    if (subtype === 'sfp') return `sfp${index1Based}`;
    if (/ether\d+/i.test(cleanLabel)) return cleanLabel.toLowerCase();
    return `ether${index1Based}`;
  }

  if (brand === 'huawei') {
    if (device.category === 'olt') {
      if (/mgmt|eth|mng/i.test(cleanLabel)) return 'meth0';
      if (subtype === 'sfpPlus') return `XGigabitEthernet0/1/${index1Based - 1}`;
      return `GigabitEthernet0/1/${index1Based - 1}`;
    }
    if (device.category === 'onu') {
      return /lan/i.test(cleanLabel) ? `lan${index1Based}` : `eth${index1Based}`;
    }
    if (subtype === 'sfpPlus') return `XGigabitEthernet0/0/${index1Based}`;
    return `GigabitEthernet0/0/${index1Based}`;
  }

  if (brand === 'cisco') {
    if (subtype === 'sfpPlus') return `TenGigabitEthernet0/1/${index1Based}`;
    if (/mgmt/i.test(cleanLabel)) return 'MgmtEth0/RP0/CPU0/0';
    return `GigabitEthernet0/${index1Based}`;
  }

  if (brand === 'juniper') {
    if (subtype === 'qsfpPlus') return `et-0/0/${index1Based - 1}`;
    if (subtype === 'sfpPlus') return `xe-0/1/${index1Based - 1}`;
    if (/fxp|mgmt/i.test(cleanLabel)) return 'fxp0';
    return `ge-0/0/${index1Based - 1}`;
  }

  if (device.category === 'olt') {
    if (/aux|mgmt/i.test(cleanLabel)) return 'mgmt0';
    if (subtype === 'sfpPlus') return `tgigaethernet 0/${index1Based}`;
    return `gigaethernet 0/${index1Based}`;
  }

  if (device.category === 'onu') {
    if (/tel|pots|fx/i.test(cleanLabel) || subtype === 'pots-rj11') return `pots${index1Based}`;
    return `lan${index1Based}`;
  }

  return fallbackId;
}

function buildIndividualPortLabel(baseLabel: string, indexInGroup: number, count: number): string {
  if (count <= 1) return baseLabel || 'Port';
  const rangeMatch = baseLabel.match(/^(.*?)(\d+)\s*[-–..]+\s*(\d+)(.*)$/);
  if (rangeMatch) {
    const prefix = rangeMatch[1].trim();
    const startNum = Number(rangeMatch[2]);
    const suffix = rangeMatch[4].trim();
    return `${prefix}${prefix ? ' ' : ''}${startNum + indexInGroup}${suffix ? ` ${suffix}` : ''}`.trim();
  }
  return `${baseLabel} #${indexInGroup + 1}`;
}

function mapPortLedBehavior(
  subtype: ParsedReferenceElement['subtype'],
  typicalUse: PhysicalPortRow['typicalUse'],
): string {
  if (typicalUse === 'console') return 'No link LED; TX/RX via terminal UART (8N1)';
  if (typicalUse === 'power') return 'Chassis PWR green when input voltage nominal';
  if (typicalUse === 'usb') return 'Flash drive activity LED or no external bezel LED';
  if (typicalUse === 'optical-split') return '100% passive fused/PLC quartz; no LEDs';
  if (subtype === 'pon-sc' || typicalUse === 'pon') {
    return 'Green solid = ONUs/OMCI synced · Blink = traffic · Red LOS = <-28 dBm';
  }
  if (subtype === 'sfp' || subtype === 'sfpPlus' || subtype === 'sfp28' || subtype === 'qsfpPlus') {
    return 'Green = 10G/25G/40G link · Amber = 1G/downshift or PoE · Off = no Rx light';
  }
  return 'Green = 1G/2.5G link · Amber = 10/100M or PoE active · Blink = TX/RX activity';
}

function mapSubtypeToConnector(subtype: ParsedReferenceElement['subtype']): string {
  switch (subtype) {
    case 'rj45':
      return 'RJ45 (8P8C)';
    case 'console-rj45':
      return 'RJ45 RS-232';
    case 'sfp':
      return 'SFP Cage';
    case 'sfpPlus':
      return 'SFP+ Cage';
    case 'sfp28':
      return 'SFP28 Cage';
    case 'qsfpPlus':
      return 'QSFP+ Cage';
    case 'pon-sc':
      return 'OLT PON SFP Cage';
    case 'scApc':
      return 'SC/APC (Green 8°)';
    case 'scUpc':
      return 'SC/UPC (Blue 0°)';
    case 'lc':
      return 'LC/UPC Duplex';
    case 'pots-rj11':
      return 'RJ11 (6P2C)';
    case 'usbA':
      return 'USB 2.0/3.0 Type-A';
    case 'usbC':
      return 'USB Type-C';
    case 'dc-barrel':
      return 'DC Barrel Jack';
    case 'dc-terminal':
      return '2-Pin DC Terminal';
    case 'iec-c14':
      return 'IEC C14 AC Inlet';
    case 'sim-microsd':
      return 'microSD / SIM Slot';
    case 'kensington':
      return 'Kensington Lock';
  }
}

export function buildExpandedPortInventory(
  device: DeviceData,
  reference: ReferenceDevice | undefined,
  allModules: ModuleData[],
): PhysicalPortRow[] {
  const rows: PhysicalPortRow[] = [];
  const src = pickPrimarySource(reference);

  const portById = new Map<string, PortData>(device.ports.map((p) => [p.id, p]));
  const slotById = new Map<string, SlotData>(device.slots.map((s) => [s.id, s]));

  // Track running interface counters per OS prefix so e.g. SFP+ 1-6 + SFP+ 7-12 number 1..12 sequentially
  const prefixCounters = new Map<string, number>();
  const nextCountFor = (key: string) => {
    const next = (prefixCounters.get(key) ?? 0) + 1;
    prefixCounters.set(key, next);
    return next;
  };

  if (reference) {
    for (const face of REF_FACE_NAMES) {
      const fd = reference.faces[face];
      if (fd.coverageStatus === 'missing') continue;

      for (const el of fd.elements) {
        if (
          el.kind !== 'port' &&
          el.kind !== 'sfp-cage' &&
          el.kind !== 'console' &&
          el.kind !== 'usb' &&
          el.kind !== 'dc-jack'
        ) {
          continue;
        }
        const parsed = expandReferenceElement(el, face);
        if (parsed.isLineCardCarrier) continue;

        const linkedPort = portById.get(parsed.linkedId);
        const linkedSlot = slotById.get(parsed.linkedId);
        const hotspotId = linkedPort?.id ?? linkedSlot?.id ?? el.id;

        const acceptedModules = linkedSlot
          ? allModules
              .filter((m) => linkedSlot.acceptedModuleTypes.includes(m.type))
              .map((m) => m.type)
              .filter((v, i, arr) => arr.indexOf(v) === i)
          : linkedPort?.type === 'SFP+' || linkedPort?.type === 'SFP' || linkedPort?.type === 'PON'
            ? [linkedPort.type]
            : ['Fixed (no pluggable optic)'];

        const typicalUse: PhysicalPortRow['typicalUse'] =
          device.category === 'splitter'
            ? 'optical-split'
            : linkedPort
              ? (() => {
                  const u = inferPortUse(linkedPort, device);
                  return u === 'access' ? 'downlink' : u;
                })()
              : parsed.subtype === 'pon-sc'
                ? 'pon'
                : parsed.subtype === 'console-rj45'
                  ? 'console'
                  : parsed.subtype === 'dc-barrel' || parsed.subtype === 'dc-terminal' || parsed.subtype === 'iec-c14'
                    ? 'power'
                    : parsed.subtype === 'usbA' || parsed.subtype === 'usbC'
                      ? 'usb'
                      : parsed.subtype === 'sfpPlus' || parsed.subtype === 'sfp28' || parsed.subtype === 'qsfpPlus'
                        ? 'uplink'
                        : 'downlink';

        const counterKey = `${parsed.subtype}-${typicalUse}`;
        const defaultSpeeds =
          linkedPort?.speed ??
          (parsed.subtype === 'qsfpPlus'
            ? ['40G']
            : parsed.subtype === 'sfp28'
              ? ['25G', '10G']
              : parsed.subtype === 'sfpPlus'
                ? ['10G', '1G']
                : parsed.subtype === 'pon-sc'
                  ? ['2.5G DS / 1.25G US']
                  : parsed.subtype === 'sfp'
                    ? ['1G']
                    : parsed.subtype === 'console-rj45'
                      ? ['9600/115200 bps']
                      : parsed.subtype === 'dc-barrel' || parsed.subtype === 'dc-terminal' || parsed.subtype === 'iec-c14'
                        ? [device.powerInput]
                        : ['10M', '100M', '1G']);

        const defaultMedium =
          linkedPort?.medium.toUpperCase() ??
          (parsed.subtype === 'rj45'
            ? 'COPPER'
            : parsed.subtype === 'console-rj45'
              ? 'SERIAL'
              : parsed.subtype === 'dc-barrel' || parsed.subtype === 'dc-terminal' || parsed.subtype === 'iec-c14'
                ? 'POWER'
                : parsed.subtype === 'usbA' || parsed.subtype === 'usbC'
                  ? 'USB'
                  : 'SMF / DAC');

        for (let i = 0; i < parsed.count; i++) {
          const seqIdx = nextCountFor(counterKey);
          const silk = buildIndividualPortLabel(el.label || el.id, i, parsed.count);
          const osName = inferOsPortName(device, silk, parsed.subtype, seqIdx, `${hotspotId}-${i + 1}`);

          rows.push({
            id: `${el.id}::${i + 1}`,
            hotspotId,
            face,
            silkscreenLabel: silk,
            osName,
            speedList: defaultSpeeds,
            connector: mapSubtypeToConnector(parsed.subtype),
            medium: defaultMedium,
            poe: formatPoe(linkedPort?.poe, linkedPort?.poeBudgetW),
            ledBehavior: mapPortLedBehavior(parsed.subtype, typicalUse),
            acceptedModules,
            typicalUse,
            provenance: {
              kind: el.verified ? 'verified' : 'unverified',
              label: el.verified ? 'Verified' : 'Unverified',
              sourceTitle: src?.title,
              sourceUrl: src?.url,
              note: el.notes,
            },
          });
        }
      }
    }
  }

  // Fallback for any port/slot not covered in reference elements
  if (rows.length === 0) {
    device.ports.forEach((p, idx) => {
      const u = inferPortUse(p, device);
      rows.push({
        id: p.id,
        hotspotId: p.id,
        face: p.normal[2] < -0.5 ? 'rear' : p.normal[1] < -0.5 ? 'bottom' : 'front',
        silkscreenLabel: p.label,
        osName: inferOsPortName(device, p.label, 'rj45', idx + 1, p.id),
        speedList: p.speed,
        connector: p.type,
        medium: p.medium.toUpperCase(),
        poe: formatPoe(p.poe, p.poeBudgetW),
        ledBehavior: mapPortLedBehavior('rj45', u === 'access' ? 'downlink' : u),
        acceptedModules: ['Fixed port'],
        typicalUse: u === 'access' ? 'downlink' : u,
        provenance: getDeviceProvenance(device, reference, !p.unverified, p.notes),
      });
    });

    device.slots.forEach((s, idx) => {
      const isPon = s.acceptedModuleTypes.some((t) => t.includes('PON'));
      rows.push({
        id: s.id,
        hotspotId: s.id,
        face: s.normal[2] < -0.5 ? 'rear' : 'front',
        silkscreenLabel: s.label,
        osName: inferOsPortName(device, s.label, isPon ? 'pon-sc' : 'sfpPlus', idx + 1, s.id),
        speedList: isPon ? ['2.5G DS / 1.25G US'] : ['1G', '10G'],
        connector: s.acceptedModuleTypes.join(' / '),
        medium: 'Optical / DAC',
        poe: 'No PoE',
        ledBehavior: mapPortLedBehavior(isPon ? 'pon-sc' : 'sfpPlus', isPon ? 'pon' : 'uplink'),
        acceptedModules: s.acceptedModuleTypes,
        typicalUse: isPon ? 'pon' : 'uplink',
        provenance: getDeviceProvenance(device, reference, !device.unverified, s.notes),
      });
    });
  }

  return rows;
}

export function buildDeviceLedLegend(
  device: DeviceData,
  reference: ReferenceDevice | undefined,
  scenario: LedScenario,
  powerOn: boolean,
): LedLegendRow[] {
  const src = pickPrimarySource(reference);
  const rows: LedLegendRow[] = [];

  const addLed = (
    id: string,
    ledName: string,
    color: string,
    meaning: string,
    faultMeaning: string | undefined,
    hotspotId?: string,
    verified?: boolean,
  ) => {
    const upper = ledName.toUpperCase();
    const isLos = upper.includes('LOS') || upper.includes('ALM') || upper.includes('FAULT');
    const isPon = upper.includes('PON');
    const isPwr = upper.includes('PWR') || upper.includes('POWER');

    let solidMeaning = meaning;
    let blinkMeaning = 'Active traffic / boot handshake in progress';
    let offMeaning = 'Rail unpowered or link not present';
    let nocAction = 'Verify chassis power and inspect DDM / interface status.';
    let currentStateLabel = 'Normal';
    let currentStateTone: LedLegendRow['currentStateTone'] = 'ok';

    if (isLos) {
      solidMeaning = 'Critical hardware fault, laser LOS, or runaway optical contention';
      blinkMeaning = 'LOS alarm (Rx optical power below sensitivity <-28 dBm) or rogue ONU';
      offMeaning = 'Normal — optical carrier present with zero active LOS alarm';
      nocAction = 'Check drop patch cord for macro-bends, APC/UPC mismatch, and run OLT Rx diagnosis.';
    } else if (isPon) {
      solidMeaning = 'ONT/OLT PON optical registration & OMCI/OAM ranging healthy';
      blinkMeaning = 'Downstream/upstream burst discovery or firmware sync active';
      offMeaning = 'Optical feeder disconnected or PON port administratively shutdown';
      nocAction = 'Check OLT PON port admin state and optical budget (-16 to -25 dBm target).';
    } else if (isPwr) {
      solidMeaning = 'Primary AC or -48V/12V DC power rail nominal';
      blinkMeaning = 'Secondary PSU feed missing, PSU under-voltage, or boot self-test';
      offMeaning = 'Power adapter unplugged, tripped breaker, or failed internal PSU stage';
      nocAction = 'Inspect breaker / IEC C14 / DC rectifier feed and confirm secondary redundant PSU.';
    }

    if (!powerOn) {
      currentStateLabel = 'Off (Dark)';
      currentStateTone = 'off';
    } else if (scenario === 'los') {
      if (isLos) {
        currentStateLabel = 'Red Fast Blink';
        currentStateTone = 'fail';
      } else if (isPon) {
        currentStateLabel = 'Off (No Carrier)';
        currentStateTone = 'fail';
      } else if (isPwr) {
        currentStateLabel = 'Solid Green';
        currentStateTone = 'ok';
      } else {
        currentStateLabel = 'Solid (No Link)';
        currentStateTone = 'warn';
      }
    } else if (scenario === 'link-down') {
      if (isPwr) {
        currentStateLabel = 'Solid Green';
        currentStateTone = 'ok';
      } else if (isLos) {
        currentStateLabel = 'Off';
        currentStateTone = 'ok';
      } else {
        currentStateLabel = 'Off (Link Down)';
        currentStateTone = 'warn';
      }
    } else if (scenario === 'flapping') {
      if (isPwr) {
        currentStateLabel = 'Solid Green';
        currentStateTone = 'ok';
      } else if (!isLos) {
        currentStateLabel = 'Amber Fast Blink';
        currentStateTone = 'warn';
      } else {
        currentStateLabel = 'Off';
        currentStateTone = 'ok';
      }
    } else if (scenario === 'rogue-onu') {
      if (isLos || isPon) {
        currentStateLabel = 'Red / Amber Contention';
        currentStateTone = 'fail';
      } else if (isPwr) {
        currentStateLabel = 'Solid Green';
        currentStateTone = 'ok';
      } else {
        currentStateLabel = 'Alert Blink';
        currentStateTone = 'warn';
      }
    } else if (scenario === 'overheating') {
      if (isLos || upper.includes('USR') || upper.includes('SYS') || upper.includes('STATUS')) {
        currentStateLabel = 'Red/Amber Thermal Alert';
        currentStateTone = 'fail';
      } else {
        currentStateLabel = 'Solid (Fans 100%)';
        currentStateTone = 'warn';
      }
    } else if (scenario === 'psu-fail') {
      if (isPwr || isLos) {
        currentStateLabel = 'Amber PSU Warning';
        currentStateTone = 'fail';
      } else {
        currentStateLabel = 'Amber Degraded';
        currentStateTone = 'warn';
      }
    } else {
      if (isLos) {
        currentStateLabel = 'Off (Healthy)';
        currentStateTone = 'ok';
      } else if (isPwr) {
        currentStateLabel = 'Solid';
        currentStateTone = 'ok';
      } else {
        currentStateLabel = 'Green Solid / Slow Blink';
        currentStateTone = 'ok';
      }
    }

    if (faultMeaning && !nocAction.includes(faultMeaning)) {
      nocAction = `${faultMeaning}. ${nocAction}`;
    }

    rows.push({
      id,
      ledName,
      hotspotId,
      color,
      solidMeaning,
      blinkMeaning,
      offMeaning,
      currentStateLabel,
      currentStateTone,
      nocAction,
      provenance:
        verified && src
          ? { kind: 'verified', label: 'Verified', sourceTitle: src.title, sourceUrl: src.url }
          : typicalProvenance(`Standard hardware status convention (${LED_SCENARIO_GUIDES[scenario].label}).`),
    });
  };

  device.leds.forEach((l) => {
    addLed(l.id, l.label, l.color, l.meaning, l.faultMeaning, l.id, !device.unverified);
  });

  if (reference) {
    for (const face of REF_FACE_NAMES) {
      if (reference.faces[face].coverageStatus === 'missing') continue;
      for (const el of reference.faces[face].elements) {
        if (el.kind !== 'led') continue;
        const already = rows.some(
          (r) => r.hotspotId === el.id || r.ledName.toLowerCase() === el.label.toLowerCase(),
        );
        if (!already && el.label) {
          addLed(el.id, el.label, el.color, el.notes || 'Front panel indicator', undefined, el.id, el.verified);
        }
      }
    }
  }

  if (rows.length === 0) {
    rows.push({
      id: 'passive-status',
      ledName: 'No Active LEDs',
      color: 'none',
      solidMeaning: 'Passive mechanical/optical assembly with zero electronic LEDs.',
      blinkMeaning: 'N/A',
      offMeaning: 'Normal state (unpowered glass/copper passive component).',
      currentStateLabel: 'Passive Hardware',
      currentStateTone: 'ok',
      nocAction: 'Measure light via Optical Power Meter (OPM) or trace break with a Visual Fault Locator (VFL).',
      provenance: typicalProvenance('Passive optical/mechanical equipment has no powered LED indicators.'),
    });
  }

  return rows;
}

export function buildDeviceInternalsSpec(
  device: DeviceData,
  reference?: ReferenceDevice,
): DeviceInternalsSpec {
  const src = pickPrimarySource(reference);
  const ds = device.datasheetNote;
  const parts = device.parts ?? [];

  if (device.category === 'splitter') {
    return {
      hasOpenCaseView: parts.length > 0,
      architectureSummary:
        'Passive Planar Lightwave Circuit (PLC) fused silica waveguide splitter housed inside ABS/LGX cassette. No CPU, RAM, or power supply.',
      blocks: [
        {
          id: 'phys',
          title: 'PLC Quartz Split Chip',
          value: `${device.model} passive waveguide array`,
          role: 'Divides 1260–1650 nm light uniformly without external power',
          documented: true,
          partKind: 'bosa',
          provenance: getDeviceProvenance(device, reference, true, ds),
        },
        {
          id: 'psu',
          title: 'Power Supply Stage',
          value: 'None (100% passive optical)',
          role: 'No electrical power required',
          documented: true,
          provenance: typicalProvenance('Passive PLC/FBT splitters operate purely optically.'),
        },
        {
          id: 'fans',
          title: 'Thermal Cooling',
          value: 'Passive convection only (-40 to +85 °C optical block)',
          role: 'Zero fans or heat-producing ASICs',
          documented: true,
          provenance: typicalProvenance('Standard outside-plant optical splitter thermal spec.'),
        },
      ],
    };
  }

  const cpuMatch = ds.match(
    /([A-Z0-9][A-Za-z0-9\-\s/+]*?(?:CPU|SoC|ARM(?:v\d)?|TILE-Gx|MIPS|MT\d+|IPQ\d+|QCA\d+|AL\d+|88F\d+|BCM\d+)[^,;.]*)/i,
  );
  const switchMatch = ds.match(
    /(Marvell\s+[^,;.]+|Switch\s+ASIC[^,;.]+|Prestera\s+[^,;.]+|Trident[^,;.]+|broadcom[^,;.]+|88E\d+[^,;.]+)/i,
  );
  const ramMatch = ds.match(/(\d+(?:\.\d+)?\s*(?:GB|MB)\s*(?:DDR\d?|SDRAM|ECC|RAM)[^,;.]*)/i);
  const flashMatch = ds.match(/(\d+(?:\.\d+)?\s*(?:GB|MB)\s*(?:NAND|SPI|NOR|eMMC|Flash)[^,;.]*)/i);

  const mainboardPart = parts.find((p) => p.kind === 'mainboard');
  const heatsinkPart = parts.find((p) => p.kind === 'heatsink');
  const psuPart = parts.find((p) => p.kind === 'psu');
  const fanPart = parts.find((p) => p.kind === 'fan');

  const undocumentedProv: ProvenanceInfo = {
    kind: 'unverified',
    label: 'Not Publicly Documented',
    sourceTitle: src?.title,
    sourceUrl: src?.url,
    note: 'Vendor datasheet does not publicly confirm the exact IC/capacity; deliberately omitted rather than guessed.',
  };

  const fanRefEl = reference
    ? REF_FACE_NAMES.flatMap((f) => reference.faces[f].elements).filter((el) => el.kind === 'fan')
    : [];

  const hasSwitchRole = Boolean(switchMatch || mainboardPart?.role.match(/ASIC|switch|fabric/i));
  const hasCoolingDoc = Boolean(
    fanRefEl.length > 0 ||
      fanPart ||
      device.formFactor === 'desktop' ||
      device.formFactor === 'wall',
  );

  const blocks: InternalBlockItem[] = [
    {
      id: 'cpu',
      title: 'CPU / Control SoC',
      value: cpuMatch ? cpuMatch[1].trim() : 'Not publicly documented',
      role: 'Control plane OS routing tables, CLI/SNMP/OMCI management, PPPoE/BGP daemon',
      documented: Boolean(cpuMatch),
      partKind: heatsinkPart?.kind ?? mainboardPart?.kind,
      provenance: cpuMatch
        ? getDeviceProvenance(device, reference, !device.unverified, ds)
        : undocumentedProv,
    },
    {
      id: 'switchChip',
      title: 'Switch / Forwarding Chip',
      value: switchMatch
        ? switchMatch[1].trim()
        : mainboardPart?.role.match(/ASIC|switch|fabric/i)
          ? mainboardPart.role
          : 'Not publicly documented',
      role: 'Wire-speed L2/L3 hardware packet forwarding, VLAN tagging, ACL offload',
      documented: hasSwitchRole,
      partKind: mainboardPart?.kind,
      provenance: hasSwitchRole
        ? getDeviceProvenance(device, reference, !device.unverified, ds)
        : undocumentedProv,
    },
    {
      id: 'ram',
      title: 'System RAM',
      value: ramMatch ? ramMatch[1].trim() : 'Not publicly documented',
      role: 'Runtime BGP RIB/FIB tables, PPPoE session state, and packet descriptor rings',
      documented: Boolean(ramMatch),
      partKind: mainboardPart?.kind,
      provenance: ramMatch
        ? getDeviceProvenance(device, reference, !device.unverified, ds)
        : undocumentedProv,
    },
    {
      id: 'flash',
      title: 'Non-Volatile Flash',
      value: flashMatch ? flashMatch[1].trim() : 'Not publicly documented',
      role: 'Firmware images, RouterOS/VRP/IOS startup-config, and syslog storage',
      documented: Boolean(flashMatch),
      partKind: mainboardPart?.kind,
      provenance: flashMatch
        ? getDeviceProvenance(device, reference, !device.unverified, ds)
        : undocumentedProv,
    },
    {
      id: 'phys',
      title: 'PHYs, SerDes & Optical Cages',
      value:
        `${device.ports.length} copper/serial/optical endpoints` +
        (device.slots.length > 0 ? ` + ${device.slots.length} pluggable cage banks` : ''),
      role: 'Copper 10/100/1000/2.5G magnetics and high-speed SFP/SFP+/PON BOSA SerDes lanes',
      documented: true,
      partKind: parts.find((p) => p.kind === 'sfp-cage' || p.kind === 'bosa')?.kind ?? 'sfp-cage',
      provenance: getDeviceProvenance(device, reference, !device.unverified, 'Front/rear panel interface topology.'),
    },
    {
      id: 'psu',
      title: 'PSU / Power Conversion Stage',
      value: `${device.powerInput} · max ${device.powerW} W` + (psuPart ? ` (${psuPart.label})` : ''),
      role: psuPart?.role ?? 'Regulates mains AC or DC input into isolated 12V / 3.3V / 1.0V ASIC rails',
      documented: true,
      partKind: psuPart?.kind ?? 'psu',
      provenance: getDeviceProvenance(device, reference, !device.unverified, device.powerInput),
    },
    {
      id: 'fans',
      title: 'Cooling & Airflow Path',
      value:
        fanRefEl.length > 0
          ? `${fanRefEl.length}× active chassis fan(s)` + (fanPart ? ` · ${fanPart.label}` : '')
          : fanPart
            ? fanPart.label
            : hasCoolingDoc
              ? 'Passive heatsink / chassis vent convection'
              : 'Not publicly documented',
      role: fanPart?.role ?? 'Maintains SoC/SFP+ junction temperatures below thermal throttling limit',
      documented: hasCoolingDoc,
      partKind: fanPart?.kind ?? heatsinkPart?.kind,
      provenance:
        fanRefEl.length > 0 || fanPart
          ? getDeviceProvenance(device, reference, true)
          : hasCoolingDoc
            ? typicalProvenance('Inferred from fanless desktop/wall enclosure spec.')
            : undocumentedProv,
    },
  ];

  return {
    hasOpenCaseView: true,
    blocks,
    architectureSummary: parts.length > 0
      ? `3D open-case X-ray renders ${parts.length} documented internal sub-assemblies (${parts.map((p) => p.label).join(', ')}).`
      : '3D X-ray/explode reveals generic internal mainboard PCB, SoC heatsink, and PSU bay boundaries.',
  };
}

export function buildVendorCliPlaybook(device: DeviceData): {
  primaryFamily: string;
  families: string[];
  commands: CliCommandEntry[];
} {
  const brand = device.brand.toLowerCase();

  const mikrotikCmds: CliCommandEntry[] = [
    {
      id: 'mt-mon',
      vendorFamily: 'MikroTik RouterOS',
      tool: 'RouterOS CLI',
      command: '/interface ethernet monitor sfp-sfpplus1 once',
      purpose: 'Inspect live negotiated rate, auto-neg, SFP vendor EEPROM, DDM temp, Tx/Rx dBm.',
      expectedOutput: `name: sfp-sfpplus1\nstatus: link-ok\nauto-negotiation: done\nrate: 10Gbps\nsfp-module-present: yes\nsfp-vendor-name: MIKROTIK\nsfp-wavelength: 1310nm\nsfp-temperature: 44C\nsfp-tx-power: -2.18dBm\nsfp-rx-power: -14.20dBm`,
      howToRead: [
        'status: link-ok confirms physical carrier; no-link with valid rx-power indicates speed/auto-neg mismatch.',
        'sfp-temperature above 70C risks thermal shutdown or optic degradation.',
        'Compare sfp-rx-power (-14.20 dBm) against optic sensitivity (-18 to -28 dBm) and overload (-1 to -8 dBm).',
      ],
      provenance: typicalProvenance('Standard RouterOS v6/v7 SFP diagnostics command (matches NetAnatomy fault labs).'),
    },
    {
      id: 'mt-cable',
      vendorFamily: 'MikroTik RouterOS',
      tool: 'RouterOS TDR',
      command: '/interface ethernet cable-test ether1 once',
      purpose: 'Detect broken RJ45 pairs forcing a Gigabit link down to 100M.',
      expectedOutput: `name: ether1\nstatus: link-ok\ncable-pairs: ok:18,ok:18,open:18,open:18`,
      howToRead: [
        '1000BASE-T requires all 4 twisted pairs to report ok.',
        'Pairs 3 (pins 4-5) or 4 (pins 7-8) reading open causes silent 100M fallback.',
      ],
      provenance: typicalProvenance('RouterOS copper PHY Time-Domain Reflectometer test.'),
    },
    {
      id: 'mt-force-1g',
      vendorFamily: 'MikroTik RouterOS',
      tool: 'RouterOS CLI',
      command: '/interface ethernet set sfp-sfpplus1 auto-negotiation=no speed=1G-baseX',
      purpose: 'Lock a 1.25G SFP transceiver inside a 10G SFP+ cage when auto-neg stalls.',
      expectedOutput: `[no stdout on success; verify with /interface ethernet monitor]`,
      howToRead: [
        'Apply only when inserting a 1G SFP module into an SFP+/SFP28 port facing a fixed 1G peer.',
        'Check both ends match auto-negotiation settings so clause-37 handshake settles.',
      ],
      provenance: typicalProvenance('Documented MikroTik CCR2004/CRS3xx SFP+ compatibility procedure.'),
    },
    {
      id: 'mt-health',
      vendorFamily: 'MikroTik RouterOS',
      tool: 'RouterOS System',
      command: '/system health print && /ppp active print count-only',
      purpose: 'Check dual PSU voltage rails, fan RPM, board temperature, and live PPPoE subscriber count.',
      expectedOutput: `psu1-state: ok  psu2-state: ok\nfan1-speed: 4200RPM  board-temperature: 46C\n2841`,
      howToRead: [
        'psu1-state/psu2-state fail indicates tripped breaker or missing AC IEC C14 feed.',
        'Zero RPM on active rack fan requires immediate fan replacement.',
      ],
      provenance: typicalProvenance('RouterOS v7 chassis telemetry & PPPoE BRAS counter.'),
    },
  ];

  const oltCliCmds: CliCommandEntry[] = [
    {
      id: 'olt-huawei-opt',
      vendorFamily: 'Huawei / ZTE / VSOL / BDCOM OLT CLI',
      tool: 'Huawei MA5600/5800 VRP',
      command: 'display ont optical-info 0 all',
      purpose: 'Audit OLT PON Tx launch power alongside every subscriber ONT Rx dBm & laser temp.',
      expectedOutput: `ONT-ID  Rx power(dBm)  Tx power(dBm)  OLT Rx ONT(dBm)  Temp(C)  Bias(mA)\n0       -19.42         +2.14          -22.10           41       14\n1       -29.85         +1.98          -31.20           44       19`,
      howToRead: [
        'Healthy GPON B+/C+ ONT Rx power sits between -16.0 dBm and -25.0 dBm.',
        'ONT-ID 1 at -29.85 dBm is near LOS cutoff—check drop bend radius or APC/UPC mix.',
        'Laser Bias > 60 mA signals an aging ONU transmitter close to end-of-life.',
      ],
      provenance: typicalProvenance('Huawei SmartAX MA5608T/MA5800 GPON diagnostics syntax.'),
    },
    {
      id: 'olt-vsol-diag',
      vendorFamily: 'Huawei / ZTE / VSOL / BDCOM OLT CLI',
      tool: 'VSOL / BDCOM / ZTE OLT',
      command: 'show gpon onu-optical-transceiver-diagnosis',
      purpose: 'List real-time OLT SFP Tx/Rx, voltage, and ONU optical power across active PON ports.',
      expectedOutput: `OnuId  RxPower(dBm)  TxPower(dBm)  Temp(C)  Volt(V)  Status\n1/1    -18.80        +2.31         39.2     3.28     working\n1/2    -36.40        --            --       --       LOS`,
      howToRead: [
        'Status LOS with -- TxPower confirms the ONU receives no downstream 1490 nm light.',
        'Volt(V) outside 3.0–3.6 V warns of failing transceiver or power rail.',
      ],
      provenance: typicalProvenance('Standard Bangladesh ISP GPON OLT optical diagnosis command.'),
    },
    {
      id: 'olt-rogue',
      vendorFamily: 'Huawei / ZTE / VSOL / BDCOM OLT CLI',
      tool: 'OLT Rogue Laser Check',
      command: 'show pon rogue-onu / show gpon onu detail-info | include BIP',
      purpose: 'Detect rogue continuous-wave ONU lasers or rising BIP8 optical bit errors.',
      expectedOutput: `gpon 0/1: BIP8_err_sec=142  FEC_uncorrected=18  RogueCheck=ALERT (SN: ZTEG1A2B3C4D)`,
      howToRead: [
        'Climbing BIP8 errors on 1 ONU points to dirty SC/APC ferrule or APC/UPC mismatch.',
        'Multiple ONUs dropping simultaneously under burst alarms identifies a Rogue ONU jamming 1310 nm.',
      ],
      provenance: typicalProvenance('ITU-T G.984 OMCI/PLOAM BIP8 and rogue ONT isolation command.'),
    },
  ];

  const ciscoCmds: CliCommandEntry[] = [
    {
      id: 'cisco-dom',
      vendorFamily: 'Cisco IOS / IOS-XE',
      tool: 'Cisco IOS CLI',
      command: 'show interfaces GigabitEthernet0/1 transceiver detail',
      purpose: 'Inspect DOM/DDM temperature, Vcc, Tx dBm, Rx dBm, and alarm flags per port.',
      expectedOutput: `Optical   Optical\nTemp (C)  Voltage (V)  Current (mA)  Tx Power (dBm)  Rx Power (dBm)\n42.1      3.29         18.4          -2.5            -15.8`,
      howToRead: [
        'Check `--` or `++` alarm markers next to any sensor reading for high/low threshold violations.',
        'If Cisco rejects third-party EEPROM, check `show inventory` & `service unsupported-transceiver`.',
      ],
      provenance: typicalProvenance('Standard Cisco IOS/IOS-XE DOM diagnostic command.'),
    },
    {
      id: 'cisco-status',
      vendorFamily: 'Cisco IOS / IOS-XE',
      tool: 'Cisco IOS CLI',
      command: 'show interfaces status && show power inline',
      purpose: 'Verify link speed/duplex/VLAN and total PoE/PoE+ wattage drawn across ports.',
      expectedOutput: `Port    Name       Status     Vlan  Duplex  Speed   Type\nGi0/1   AP-North   connected  10    a-full  a-1000  10/100/1000BaseTX`,
      howToRead: [
        'Watch for `half` or `100` instead of `a-full a-1000` (indicates duplex mismatch or broken pair).',
        'Ensure `Remaining` power in `show power inline` stays above PD startup peak.',
      ],
      provenance: typicalProvenance('Cisco Catalyst / ISR L2 switchport and PoE status command.'),
    },
  ];

  const juniperCmds: CliCommandEntry[] = [
    {
      id: 'jun-optics',
      vendorFamily: 'Juniper Junos',
      tool: 'Junos Operational',
      command: 'show interfaces diagnostics optics xe-0/1/0',
      purpose: 'Display SFP+/QSFP+ laser bias, wavelength, temperature, and Rx power per lane.',
      expectedOutput: `Physical interface: xe-0/1/0\n  Laser bias current: 24.5 mA\n  Laser output power: 0.62 mW / -2.08 dBm\n  Receiver signal average optical power: 0.041 mW / -13.87 dBm`,
      howToRead: [
        'Receiver signal average below sensitivity alarm causes immediate link-down.',
        'For 40G QSFP+, inspect all 4 lanes independently for single-lane MPO contamination.',
      ],
      provenance: typicalProvenance('Juniper MX/QFX/EX optics diagnostic CLI.'),
    },
  ];

  const edgeCmds: CliCommandEntry[] = [
    {
      id: 'edge-eth',
      vendorFamily: 'CPE / Access Point / Optical Bench',
      tool: 'ONU / AP Diagnostics',
      command: 'display optical info   (or SSH: ethtool eth0 && swconfig dev switch0 show)',
      purpose: 'Check subscriber ONT optical Rx power or AP uplink Ethernet speed & PoE negotiation.',
      expectedOutput: `Settings for eth0: Speed: 1000Mb/s  Duplex: Full  Auto-negotiation: on  Link detected: yes`,
      howToRead: [
        'If AP uplink shows 100Mb/s on Cat6, inspect RJ45 crimp pins 4-5/7-8 or PoE injector rating.',
        'On ONUs, verify Rx power sits between -16 and -25 dBm before debugging PPPoE/Wi-Fi.',
      ],
      provenance: typicalProvenance('Standard ONT/OpenWrt/Linux access-device interface check.'),
    },
  ];

  let primaryFamily = 'MikroTik RouterOS';
  if (brand === 'huawei' || brand === 'zte' || brand === 'vsol' || brand === 'bdcom' || brand === 'cdata' || brand === 'fiberhome') {
    primaryFamily = 'Huawei / ZTE / VSOL / BDCOM OLT CLI';
  } else if (brand === 'cisco') {
    primaryFamily = 'Cisco IOS / IOS-XE';
  } else if (brand === 'juniper') {
    primaryFamily = 'Juniper Junos';
  } else if (device.category === 'onu' || device.category === 'access-point' || device.category === 'media-converter' || device.category === 'splitter') {
    primaryFamily = 'CPE / Access Point / Optical Bench';
  }

  const allCmds = [...mikrotikCmds, ...oltCliCmds, ...ciscoCmds, ...juniperCmds, ...edgeCmds];
  const families = Array.from(new Set(allCmds.map((c) => c.vendorFamily)));
  // Move primaryFamily first
  const orderedFamilies = [primaryFamily, ...families.filter((f) => f !== primaryFamily)];

  return {
    primaryFamily,
    families: orderedFamilies,
    commands: allCmds,
  };
}

export function buildCategoryFaultPlaybook(device: DeviceData): FaultPlaybookItem[] {
  const hasSfp = device.slots.length > 0 || device.ports.some((p) => p.type.includes('SFP'));
  const hasPon =
    device.category === 'olt' ||
    device.category === 'onu' ||
    device.category === 'splitter' ||
    device.ports.some((p) => p.ponType && p.ponType !== 'N/A');
  const hasCopper = device.ports.some((p) => p.type === 'RJ45');
  const hasPoe = device.ports.some((p) => p.poe && p.poe !== 'none') || device.category === 'access-point';

  const coreFaults: FaultPlaybookItem[] = [
    {
      id: 'flt-sfp-unrecognized',
      title: 'SFP / SFP+ Module Not Recognized or Stays No-Link',
      categoryTag: 'Optics & EEPROM',
      severity: 'warning',
      symptoms: 'Inserted module stays down (`no-link`), DDM readings are empty, or port stays err-disabled.',
      cause: 'Vendor EEPROM lock (Cisco/Aruba), 1G SFP inside 10G SFP+ cage waiting on clause-37 auto-negotiation, or unseated 20-pin gold PCB edge.',
      testStep: 'Run optic monitor/transceiver diagnostic CLI to verify whether EEPROM vendor ID and 3.3V supply are detected.',
      cliCommand: device.brand === 'mikrotik'
        ? '/interface ethernet monitor sfp-sfpplus1 once'
        : device.brand === 'cisco'
          ? 'show interfaces transceiver detail'
          : 'show interfaces status',
      fix: 'Push module firmly until bail latch clicks; on MikroTik 10G cages with 1G optics set `auto-negotiation=no speed=1G-baseX` on both ends.',
      ledScenario: 'link-down',
      provenance: typicalProvenance('Standard SFP MSA SFF-8472 / RouterOS / IOS compatibility resolution.'),
    },
    {
      id: 'flt-speed-100m',
      title: 'Link Up But Negotiated Speed Stuck at 100 Mbps',
      categoryTag: 'Copper PHY / Wiring',
      severity: 'warning',
      symptoms: 'Port shows UP cleanly, yet throughput tops out near ~94 Mbps instead of 1000 Mbps / 2.5 Gbps.',
      cause: 'Gigabit (1000BASE-T) uses all 4 twisted pairs. An open conductor on blue (4-5) or brown (7-8) forces silent fallback to 2-pair 100BASE-TX.',
      testStep: 'Execute built-in TDR cable-test or attach a 8-pin wiremap tester to inspect pairs 1-2, 3-6, 4-5, and 7-8.',
      cliCommand: device.brand === 'mikrotik'
        ? '/interface ethernet cable-test ether1 once'
        : 'show interfaces GigabitEthernet0/1 status',
      fix: 'Re-terminate damaged RJ45 plugs to T568B using Cat6-rated plugs/keystones; verify all 8 conductors read OK.',
      ledScenario: 'flapping',
      provenance: typicalProvenance('IEEE 802.3u / 802.3ab auto-negotiation fallback behavior.'),
    },
    {
      id: 'flt-high-rx-overload',
      title: 'High Optical Rx Power Overload (> -8 dBm / BOSA Saturation)',
      categoryTag: 'Optical Budget',
      severity: 'critical',
      symptoms: 'Direct patch or tiny split (1:2) produces severe CRC/BIP8 packet loss despite full laser power, or burns out ONU receiver.',
      cause: 'Class C+ (+5 to +7 dBm) OLT optic or 20–40 km LR/ER transceiver patched across a short jumper without attenuation.',
      testStep: 'Compare live DDM/OPM Rx reading against module overload threshold (`-8 dBm` typical GPON, `-1 dBm` 10G-LR, `-3 dBm` 1G-LX).',
      cliCommand: hasPon
        ? 'show gpon onu-optical-transceiver-diagnosis'
        : '/interface ethernet monitor sfp-sfpplus1 once',
      fix: 'Never test C+ or ER/ZR optics back-to-back without an inline 5–10 dB optical attenuator or full PLC splitter distribution.',
      ledScenario: 'flapping',
      provenance: typicalProvenance('ITU-T G.984.2 Class B+/C+ receiver overload specification.'),
    },
    {
      id: 'flt-dirty-connector',
      title: 'Dirty Fiber Ferrule Causing High Loss & Flapping',
      categoryTag: 'Fiber Hygiene',
      severity: 'warning',
      symptoms: 'Unexpected 3–8 dB extra path loss, random link flaps when patch rack vibrates, or scorched connector end-face.',
      cause: 'Finger skin oils, construction dust, or uncleaned dust caps trapped inside 1.25 mm LC or 2.5 mm SC ceramic sleeves.',
      testStep: 'Inspect ceramic core under a 200×/400× fiber inspection scope or measure return loss / DDM Rx fluctuation.',
      cliCommand: hasPon ? 'display ont optical-info 0 all' : 'show interfaces diagnostics optics',
      fix: 'Swab both patch plug and bulkhead port sleeve with a dry 1.25 mm / 2.5 mm One-Click fiber cleaner before every mate.',
      ledScenario: 'flapping',
      provenance: typicalProvenance('IEC 61300-3-35 fiber end-face cleanliness guideline.'),
    },
    {
      id: 'flt-apc-upc-mix',
      title: 'Green SC/APC Mated to Blue SC/UPC (Air Wedge Loss)',
      categoryTag: 'Connector Polish',
      severity: 'critical',
      symptoms: 'Link registers intermittently at -27 dBm over a short 100 m run with spiking BIP8 errors and high optical reflectance.',
      cause: '8° angled green APC ferrule pressed against flat 0° blue UPC ferrule leaves an air gap at the 9 µm core.',
      testStep: 'Visually confirm matching housing/boot colors on both sides of coupler; OTDR shows large reflective spike + 4 dB step.',
      cliCommand: 'show gpon onu detail-info | include BIP',
      fix: 'Separate immediately, inspect for chipped ceramic edges, and standardize green SC/APC-to-SC/APC (or use an APC↔UPC hybrid cord).',
      ledScenario: 'los',
      provenance: typicalProvenance('TIA/EIA-568 optical ferrule geometry compatibility rule.'),
    },
    {
      id: 'flt-duplex-mismatch',
      title: 'Half/Full Duplex Mismatch Causing Late Collisions',
      categoryTag: 'Ethernet Framing',
      severity: 'warning',
      symptoms: 'Uploads crawl below 5 Mbps with high ping jitter while downloads appear normal; FCS/late-collision counters climb.',
      cause: 'One side hard-forced to `100M-full` (`auto-negotiation=off`) while the remote port remains in IEEE 802.3 auto-neg (falls back to half duplex).',
      testStep: 'Check interface error statistics (`late-collisions`, `fcs-errors`) and verify speed/duplex mode on BOTH link partners.',
      cliCommand: device.brand === 'mikrotik'
        ? '/interface ethernet print stats where name="ether1"'
        : 'show interfaces status',
      fix: 'Enable auto-negotiation on both sides (mandatory for 1000BASE-T) or lock identical speed/duplex on legacy 100M peers.',
      ledScenario: 'flapping',
      provenance: typicalProvenance('IEEE 802.3 Clause 28 parallel-detection duplex mismatch mechanism.'),
    },
    {
      id: 'flt-poe-budget',
      title: 'PoE Power Budget Exceeded or PSE Class Mismatch',
      categoryTag: 'Power Over Ethernet',
      severity: 'critical',
      symptoms: 'Access points or IP cameras boot-loop continuously at Wi-Fi radio peak or port power cycles every few seconds.',
      cause: 'Total connected PD wattage exceeds switch PoE pool, or Passive 24V / 802.3at (30W) AP connected to an 802.3af (15.4W) port.',
      testStep: 'Verify per-port PoE allocation vs total switch PoE pool and confirm PD standard (`af` vs `at` vs `bt`).',
      cliCommand: device.brand === 'cisco'
        ? 'show power inline'
        : '/interface ethernet poe monitor [find]',
      fix: 'Distribute high-draw APs across multiple PoE switches, use an 802.3at injector, or upgrade PSE budget.',
      ledScenario: 'psu-fail',
      provenance: typicalProvenance('IEEE 802.3af/at/bt PSE power negotiation & inrush limits.'),
    },
  ];

  // Add category-specific high-value ISP faults
  if (hasPon) {
    coreFaults.unshift(
      {
        id: 'flt-pon-los',
        title: 'Subscriber ONU Shows Red LOS (< -28 dBm Receiver Cutoff)',
        categoryTag: 'FTTH / PON',
        severity: 'critical',
        symptoms: 'Red blinking LOS LED on ONU and immediate PPPoE timeout while neighbor ONUs remain online.',
        cause: 'Tight macro-bend (< 30 mm) on yellow indoor drop cable, fractured fusion splice in FDB box, or severed street drop.',
        testStep: 'Check OLT ONU optical diagnosis (`RxPower`) and compare against sibling ONUs on the same PON splitter port.',
        cliCommand: 'show gpon onu-optical-transceiver-diagnosis',
        fix: 'Test FDB splitter port with Optical Power Meter, use VFL red laser to pinpoint kink/break, and replace with bend-insensitive G.657A2 cord.',
        ledScenario: 'los',
        provenance: typicalProvenance('Standard GPON/EPON field LOS fault isolation workflow.'),
      },
      {
        id: 'flt-rogue-onu',
        title: 'Rogue ONU Continuous-Wave Laser Jamming Entire PON Port',
        categoryTag: 'FTTH / PON',
        severity: 'critical',
        symptoms: 'All 32–128 ONUs on a single OLT PON port drop simultaneously or flap wildly during upstream bursts.',
        cause: 'Failing ONU BOSA keeps 1310 nm upstream laser powered outside its assigned TDMA window.',
        testStep: 'Check OLT rogue-ONU detector or sequentially deactivate ONU serials until remaining ONUs stabilize.',
        cliCommand: 'show pon rogue-onu',
        fix: 'Disable the offending ONU serial on the OLT and dispatch technician to swap the hardware terminal.',
        ledScenario: 'rogue-onu',
        provenance: typicalProvenance('ITU-T G.984 TDMA upstream collision troubleshooting.'),
      },
    );
  }

  if (device.category === 'media-converter') {
    coreFaults.unshift({
      id: 'flt-bidi-swap',
      title: 'BiDi Media Converter Same-Wavelength Pairing Failure (A+A)',
      categoryTag: 'WDM BiDi Optics',
      severity: 'critical',
      symptoms: 'Both media converters power on cleanly with FX LINK dark over an intact single-mode patch cord.',
      cause: 'Both ends use `1310Tx/1550Rx` (Type A + Type A) instead of mirrored `1310Tx/1550Rx ↔ 1550Tx/1310Rx` (A + B).',
      testStep: 'Check chassis sticker/datasheet wavelength labels at POP side and client side.',
      fix: 'Always deploy matched WDM complementary pairs: Side A (1310/1550) facing Side B (1550/1310).',
      ledScenario: 'link-down',
      provenance: typicalProvenance('Single-fiber WDM complementary wavelength pairing rule.'),
    });
  }

  // Keep relevant subset of >= 6 faults for any device while preserving all prompt-required fault types
  const filtered = coreFaults.filter((f) => {
    if (f.id === 'flt-sfp-unrecognized' && !hasSfp && device.category !== 'router' && device.category !== 'switch') {
      return true; // still valuable NOC knowledge if upstream link uses SFP
    }
    if (f.id === 'flt-poe-budget' && !hasPoe && device.category === 'splitter') return false;
    if (f.id === 'flt-speed-100m' && !hasCopper && device.category === 'splitter') return false;
    return true;
  });

  // Always return at least 6 faults (covering all requested fault types on active devices)
  return filtered.length >= 5 ? filtered : coreFaults.slice(0, 6);
}

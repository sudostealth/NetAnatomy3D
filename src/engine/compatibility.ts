import type { CableData, DeviceCategory, ModuleData, PoeType, PonType, PortData, PortType, SlotData } from '../data/schemas';
import { powerBudget, type OpticalBudgetResult, type PonClass } from './powerBudget';

export interface PortConnectionEndpoint {
  port: PortData;
  slot?: SlotData;
  module?: ModuleData;
  deviceCategory?: DeviceCategory;
  /** Optional PoE budget remaining on a PSE switch port (Watts) */
  poeBudgetRemainingW?: number;
  /** Optional PoE draw requested by a PD (Watts) */
  poeDrawW?: number;
  /** Optional role hint when evaluating PoE direction */
  poeRole?: 'pse' | 'pd';
}

export interface ConnectOptions {
  distanceKm?: number;
  distanceM?: number;
  targetSpeedGbps?: number;
  splitterLossDb?: number;
  connectorCount?: number;
  spliceCount?: number;
  ponClass?: PonClass;
  /** Allow evaluating a bare OLT<->ONU pair without explicit splitter simulation (still flags overload if 0 dB) */
  requireSplitterForPon?: boolean;
}

export interface CompatibilityResult {
  ok: boolean;
  severity: 'ok' | 'warn' | 'fail';
  reason: string;
  whyItMatters: string;
  fix: string;
  /** Legacy alias kept for existing callers */
  fixSuggestion?: string;
  negotiatedSpeedGbps?: number;
  budget?: OpticalBudgetResult;
}

function isEndpoint(v: PortData | PortConnectionEndpoint | undefined): v is PortConnectionEndpoint {
  return Boolean(v && typeof v === 'object' && 'port' in v);
}

function normalizeEndpoint(v: PortData | PortConnectionEndpoint | undefined): PortConnectionEndpoint | undefined {
  if (!v) return undefined;
  return isEndpoint(v) ? v : { port: v };
}

function mapConnectorToPortType(connector: string): PortType {
  const upper = connector.toUpperCase();
  if (upper.includes('SC/APC')) return 'SC/APC';
  if (upper.includes('SC/UPC')) return 'SC/UPC';
  if (upper.includes('LC/APC')) return 'LC/APC';
  if (upper.includes('LC/UPC')) return 'LC/UPC';
  if (upper.includes('MPO')) return 'MPO';
  if (upper.includes('FC')) return 'FC';
  if (upper.includes('ST')) return 'ST';
  if (upper.includes('RJ45')) return 'RJ45';
  return 'LC/UPC';
}

export function resolveSlotToPort(slot: SlotData, module?: ModuleData): PortData {
  if (module) {
    let ponType: PonType = 'N/A';
    if (module.type === 'GPON-OLT-SFP' || module.type === 'GPON-ONU-STICK') ponType = 'GPON';
    else if (module.type === 'EPON-OLT-SFP') ponType = 'EPON';
    else if (module.type === 'XGS-PON-SFP+') ponType = 'XGS-PON';

    const wavelengths =
      typeof module.wavelengthTx === 'number' && typeof module.wavelengthRx === 'number'
        ? [module.wavelengthTx, module.wavelengthRx]
        : undefined;

    return {
      id: slot.id,
      label: `${slot.label} · ${module.name}`,
      type: mapConnectorToPortType(module.connector),
      position: slot.position,
      normal: slot.normal,
      speed: [module.speed],
      medium: module.medium,
      polish: module.polish,
      ponType,
      wavelengthNm: wavelengths,
      notes: module.whatIsIt,
    };
  }

  const accepted = slot.acceptedModuleTypes;
  let cageType: PortType = 'SFP';
  const speeds: string[] = [];

  if (accepted.includes('QSFP+')) {
    cageType = 'QSFP+';
    speeds.push('40G', '100G');
  } else if (accepted.includes('SFP28')) {
    cageType = 'SFP28';
    speeds.push('1G', '10G', '25G');
  } else if (accepted.includes('SFP+') || accepted.includes('XGS-PON-SFP+')) {
    cageType = 'SFP+';
    speeds.push('1G', '10G');
  } else if (accepted.includes('GPON-OLT-SFP') || accepted.includes('EPON-OLT-SFP')) {
    cageType = 'PON';
    speeds.push(accepted.includes('GPON-OLT-SFP') ? '2.5G' : '1.25G');
  } else {
    cageType = 'SFP';
    speeds.push('1G');
  }

  return {
    id: slot.id,
    label: `${slot.label} (Empty Cage)`,
    type: cageType,
    position: slot.position,
    normal: slot.normal,
    speed: speeds,
    medium: 'dac',
    polish: 'N/A',
    ponType: accepted.includes('GPON-OLT-SFP')
      ? 'GPON'
      : accepted.includes('EPON-OLT-SFP')
        ? 'EPON'
        : accepted.includes('XGS-PON-SFP+')
          ? 'XGS-PON'
          : 'N/A',
    notes: slot.notes ?? `Empty ${cageType} cage`,
  };
}

export function parseSpeedListGbps(speeds: string[]): number[] {
  const out = new Set<number>();
  for (const raw of speeds) {
    const u = raw.toUpperCase();
    if (u.includes('100G')) out.add(100);
    if (u.includes('40G')) out.add(40);
    if (u.includes('25G')) out.add(25);
    if (u.includes('10G') || u.includes('XG')) out.add(10);
    if (u.includes('5G')) out.add(5);
    if (u.includes('2.5G') || u.includes('2.488G')) out.add(2.5);
    if (u.includes('1.25G')) out.add(1.25);
    if (/\b1G\b|1000M|1\.25G|1\.244G/.test(u)) out.add(1);
    if (u.includes('100M')) out.add(0.1);
    if (u.includes('10M')) out.add(0.01);
  }
  return Array.from(out).sort((a, b) => a - b);
}

function baseConnectorShape(connector: string): string {
  const u = connector.toUpperCase();
  if (u.startsWith('SC') || u === 'PON') return 'SC';
  if (u.startsWith('LC')) return 'LC';
  if (u === 'RJ45' || u === 'MGMT') return 'RJ45';
  if (u === 'FC') return 'FC';
  if (u === 'ST') return 'ST';
  if (u === 'MPO') return 'MPO';
  if (u === 'SFP+' || u === 'SFP28' || u === 'QSFP+' || u === 'SFP') return u;
  return u;
}

function isEmptyOpticalCage(ep: PortConnectionEndpoint): boolean {
  const isCageType = ['SFP', 'SFP+', 'SFP28', 'QSFP+', 'PON'].includes(ep.port.type);
  return isCageType && !ep.module && ep.port.medium === 'dac';
}

function poeMaxWatts(poe?: PoeType): number {
  if (poe === 'af') return 15.4;
  if (poe === 'at') return 30;
  if (poe === 'bt') return 90;
  if (poe === 'passive-24v') return 24;
  return 0;
}

function failResult(
  reason: string,
  whyItMatters: string,
  fix: string,
  extra?: Partial<CompatibilityResult>,
): CompatibilityResult {
  return {
    ok: false,
    severity: 'fail',
    reason,
    whyItMatters,
    fix,
    fixSuggestion: fix,
    ...extra,
  };
}

function warnResult(
  ok: boolean,
  reason: string,
  whyItMatters: string,
  fix: string,
  extra?: Partial<CompatibilityResult>,
): CompatibilityResult {
  return {
    ok,
    severity: 'warn',
    reason,
    whyItMatters,
    fix,
    fixSuggestion: fix,
    ...extra,
  };
}

/**
 * Pure port-to-port and cable compatibility engine for copper, SMF/MMF fiber,
 * SFP/SFP+/SFP28/QSFP+ transceivers, DAC twinax, PoE, and GPON/EPON/XGS-PON.
 */
export function canConnect(
  inputA: PortData | PortConnectionEndpoint | undefined,
  inputB: PortData | PortConnectionEndpoint | undefined,
  cable?: CableData,
  options?: ConnectOptions,
): CompatibilityResult {
  const epA = normalizeEndpoint(inputA);
  const epB = normalizeEndpoint(inputB);

  if (!epA || !epB) {
    return failResult(
      'Select physical ports on both endpoints to check compatibility.',
      'A link requires two terminated interfaces to evaluate medium, speed, polarity, and power constraints.',
      'Choose a copper, optical, or PON port on both Device A and Device B.',
    );
  }

  // 1. Validate inserted module against slot cage acceptance
  for (const [label, ep] of [
    ['Endpoint A', epA],
    ['Endpoint B', epB],
  ] as const) {
    if (ep.slot && ep.module && !ep.slot.acceptedModuleTypes.includes(ep.module.type)) {
      return failResult(
        `${label}: ${ep.module.name} (${ep.module.type}) is unsupported in ${ep.slot.label} (accepts ${ep.slot.acceptedModuleTypes.join(', ')}).`,
        'Optical cages enforce electrical SerDes clocking and protocol framing; a 10G SFP+ optic in a 1G SFP slot or an EPON optic in a GPON slot will fail initialization.',
        `Install a module matching [${ep.slot.acceptedModuleTypes.join(', ')}] in ${ep.slot.label}.`,
      );
    }
  }

  const portA = epA.slot ? resolveSlotToPort(epA.slot, epA.module) : epA.port;
  const portB = epB.slot ? resolveSlotToPort(epB.slot, epB.module) : epB.port;

  // 2. Non-network special ports (serial console, DC power, USB)
  const specialMedia = new Set(['serial', 'power', 'usb']);
  if (specialMedia.has(portA.medium) || specialMedia.has(portB.medium)) {
    if (portA.medium !== portB.medium) {
      return failResult(
        `Non-network interface mismatch: ${portA.label} (${portA.medium}) cannot link to ${portB.label} (${portB.medium}).`,
        'RJ45 serial console ports carry ±12V RS-232 UART signals—plugging Ethernet or PoE into them prevents link and can damage UART transceivers.',
        'Connect Ethernet ports only to RJ45 Ethernet ports, and reserve CONSOLE ports for serial rollover adapters.',
      );
    }
    return warnResult(
      false,
      `${portA.medium.toUpperCase()} ports (${portA.label} ↔ ${portB.label}) are management/utility interfaces, not packet network links.`,
      'Serial console and DC/USB ports do not pass Ethernet or IP frames between devices.',
      'Use an Ethernet RJ45 or SFP/SFP+ uplink port for network traffic.',
    );
  }

  // 3. Empty transceiver cage handling (optical patch vs Twinax DAC)
  const emptyCageA = isEmptyOpticalCage(epA);
  const emptyCageB = isEmptyOpticalCage(epB);

  if (cable?.medium === 'dac') {
    const cageTypes = new Set(['SFP', 'SFP+', 'SFP28', 'QSFP+']);
    if (!cageTypes.has(portA.type) || !cageTypes.has(portB.type)) {
      return failResult(
        `DAC twinax cable cannot plug into ${!cageTypes.has(portA.type) ? portA.type : portB.type} port.`,
        'Direct Attach Copper (DAC) cables have permanently bonded SFP+/QSFP+ housings on both ends and only mate with open transceiver cages.',
        'Use empty SFP+/SFP28 cages on both ends or switch to RJ45 UTP / fiber patch cables.',
      );
    }
    if (epA.module || epB.module) {
      return failResult(
        'Cannot insert a DAC cable while an optical transceiver module occupies the SFP+ cage.',
        'DAC assemblies integrate their own pluggable SFP+ heads directly into the switch cage.',
        'Remove the optical SFP/SFP+ module first or switch to an LC fiber patch cord.',
      );
    }
    const maxLen = Math.min(cable.maxReachM, 5);
    const reqDistM = options?.distanceM ?? cable.maxReachM;
    if (reqDistM > maxLen || cable.maxReachM > 7) {
      return failResult(
        `Passive DAC reach exceeded (${reqDistM} m > ${maxLen} m reliable limit).`,
        'Passive twinax copper suffers severe high-frequency skin-effect attenuation above 5 meters at 10G/25G.',
        'Keep passive DAC runs <= 5 m inside the same rack, or use 10GBASE-SR/LR optical modules with fiber.',
      );
    }
    return {
      ok: true,
      severity: 'ok',
      reason: `Compatible 10G/1G Twinax DAC link (${portA.type} ↔ ${portB.type}, ${reqDistM} m).`,
      whyItMatters: 'Passive DAC gives ultra-low latency (<0.1 µs) and <0.5 W power draw for intra-rack POP links.',
      fix: 'Ensure both ports run the same manual rate (10G or 1G) if vendor auto-negotiation stalls.',
      negotiatedSpeedGbps: Math.min(
        Math.max(...parseSpeedListGbps(portA.speed)),
        Math.max(...parseSpeedListGbps(portB.speed)),
        cable.maxSpeedGbps,
      ),
    };
  }

  if (emptyCageA || emptyCageB) {
    const missing = emptyCageA ? portA.label : portB.label;
    return failResult(
      `Empty optical cage on ${missing}: no SFP/SFP+/QSFP+ module inserted.`,
      'An empty SFP cage has no laser or photodiode—a fiber patch cord cannot latch or transmit light into a bare cage.',
      'Insert a matching transceiver module into the cage first, or use a Twinax DAC cable between two cages.',
    );
  }

  // 4. Medium mismatch (copper vs smf vs mmf)
  if (portA.medium !== portB.medium) {
    return failResult(
      `Medium mismatch: ${portA.medium.toUpperCase()} (${portA.type}) cannot connect directly to ${portB.medium.toUpperCase()} (${portB.type}).`,
      'Single-mode (9 µm), Multi-mode (50 µm), and Copper (UTP) use incompatible physical signaling and core geometries.',
      portA.medium === 'copper' || portB.medium === 'copper'
        ? 'Bridge copper and optical fiber with a Media Converter or matching SFP transceiver.'
        : 'Match Single-Mode (OS2) optics on both ends or Multi-Mode (OM3/OM4) optics on both ends.',
    );
  }

  if (cable) {
    if (portA.medium === 'copper' && cable.medium !== 'copper') {
      return failResult(
        `Copper RJ45 ports require twisted-pair UTP/STP cable, not ${cable.fiberStandard}.`,
        'RJ45 electrical Ethernet carries differential voltage pairs, not optical pulses.',
        'Select a Cat5e, Cat6, or Cat6a RJ45 patch cable.',
      );
    }
    if (portA.medium === 'smf' && cable.medium !== 'smf') {
      return failResult(
        `Single-mode optics (${portA.label}) cannot use ${cable.fiberStandard} (${cable.medium.toUpperCase()}) fiber.`,
        'Launching a 1310 nm single-mode laser into a 50/62.5 µm multi-mode core excites Differential Mode Delay (DMD), causing severe packet loss.',
        'Use yellow OS2 single-mode (G.652D or G.657A2) fiber.',
      );
    }
    if (portA.medium === 'mmf' && cable.medium !== 'mmf') {
      return failResult(
        `Multi-mode optics (${portA.label}) cannot use ${cable.fiberStandard} (${cable.medium.toUpperCase()}) fiber.`,
        'An 850 nm multi-mode VCSEL overfills a 9 µm single-mode core, losing 15–20 dB of optical power at the launch junction.',
        'Use aqua OM3 or OM4 (50/125 µm) multi-mode patch cords.',
      );
    }
  }

  // 5. Hard connector incompatibilities (copper vs optical, or mismatched cable ends)
  const shapeA = baseConnectorShape(portA.type);
  const shapeB = baseConnectorShape(portB.type);

  if (cable) {
    if (cable.category !== 'pigtail' && cable.connectorB !== 'Bare Fiber') {
      const cShapeA = baseConnectorShape(cable.connectorA);
      const cShapeB = baseConnectorShape(cable.connectorB);
      const directMatch = shapeA === cShapeA && shapeB === cShapeB;
      const flippedMatch = shapeA === cShapeB && shapeB === cShapeA;

      if (!directMatch && !flippedMatch) {
        return failResult(
          `Connector shape mismatch: endpoints (${shapeA} ↔ ${shapeB}) do not fit cable (${cable.connectorA} ↔ ${cable.connectorB}).`,
          'SC (2.5 mm ferrule) and LC (1.25 mm ferrule) housings have different dimensions and keying; forcing mismatched plugs damages alignment sleeves.',
          `Select a ${shapeA}-to-${shapeB} patch cord matching both ports.`,
        );
      }
    }
  } else if (shapeA !== shapeB && (shapeA === 'RJ45' || shapeB === 'RJ45')) {
    return failResult(
      `Incompatible connectors: ${portA.type} cannot mate with ${portB.type}.`,
      'Electrical RJ45 jacks and optical ferrules share zero mechanical or electrical compatibility.',
      'Insert an optical SFP or deploy a copper-to-fiber Media Converter.',
    );
  }

  // 6. Speed negotiation & Copper / Fiber reach rules
  const isPassiveA = portA.speed.some((s) => s.toLowerCase().includes('passive'));
  const isPassiveB = portB.speed.some((s) => s.toLowerCase().includes('passive'));
  const speedsA = parseSpeedListGbps(portA.speed);
  const speedsB = parseSpeedListGbps(portB.speed);
  let negotiatedSpeedGbps: number | undefined;

  if (!isPassiveA && !isPassiveB && speedsA.length > 0 && speedsB.length > 0) {
    const common = speedsA.filter((s) => speedsB.includes(s));
    if (common.length === 0) {
      return failResult(
        `Speed mismatch: ${portA.label} (${portA.speed.join('/')}) and ${portB.label} (${portB.speed.join('/')}) share no common rate.`,
        'Unlike copper Ethernet, standard 1G SFP and 10G SFP+ optical transceivers operate at fixed symbol rates and will not auto-negotiate down to match each other.',
        'Match optic speeds on both ends (e.g., 1G SFP to 1G SFP, or 10G SFP+ to 10G SFP+).',
      );
    }
    negotiatedSpeedGbps = Math.max(...common);

    if (options?.targetSpeedGbps && !common.includes(options.targetSpeedGbps)) {
      return failResult(
        `Requested ${options.targetSpeedGbps}G link rate is unsupported by both endpoints (common: ${common.join('/')}G).`,
        'Both transceivers and host cages must support the target link rate.',
        `Operate at ${negotiatedSpeedGbps}G or upgrade the slower endpoint.`,
      );
    }
  }

  let cat5eWarning: CompatibilityResult | undefined;
  if (cable) {
    const distM = options?.distanceM ?? (options?.distanceKm ? options.distanceKm * 1000 : undefined);
    if (distM !== undefined && distM > cable.maxReachM) {
      return failResult(
        `Cable distance (${distM} m) exceeds ${cable.name} limit (${cable.maxReachM} m).`,
        'Exceeding standard cable attenuation/dispersion length limits causes CRC errors, flapping, or complete loss of signal.',
        `Shorten run under ${cable.maxReachM} m or upgrade to fiber/higher-category cabling.`,
      );
    }

    // Cat5e / Cat6 speed vs distance checks
    if (cable.medium === 'copper') {
      const desiredSpeed = options?.targetSpeedGbps ?? negotiatedSpeedGbps ?? 1;
      if (desiredSpeed > cable.maxSpeedGbps) {
        const canFallbackToCable =
          speedsA.some((s) => s <= cable.maxSpeedGbps) &&
          speedsB.some((s) => s <= cable.maxSpeedGbps) &&
          !options?.targetSpeedGbps;
        if (canFallbackToCable) {
          cat5eWarning = warnResult(
            true,
            `${cable.name} caps link at ${cable.maxSpeedGbps}G despite higher port capability (${desiredSpeed}G).`,
            'Cat5e (100 MHz) cannot reliably carry 10GBASE-T signal bandwidth and forces auto-negotiation down to 1G (or fails with high alien crosstalk).',
            'Upgrade to Cat6a (500 MHz) for full 10GBASE-T up to 100 m.',
            { negotiatedSpeedGbps: cable.maxSpeedGbps },
          );
        } else {
          return failResult(
            `${cable.name} (max ${cable.maxSpeedGbps}G) cannot sustain a ${desiredSpeed}G Ethernet link.`,
            '10GBASE-T requires 500 MHz bandwidth (Cat6a) or short-run Cat6; Cat5e suffers severe FEXT/NEXT crosstalk above 1 Gbps.',
            'Replace Cat5e with Cat6a S/FTP (100 m) or Cat6 (<= 55 m) for 10G copper.',
          );
        }
      }

      if (cable.id === 'utp-cat6' && desiredSpeed >= 10 && distM !== undefined && distM > 55) {
        return failResult(
          `Cat6 UTP supports 10GBASE-T only up to 55 m (requested ${distM} m).`,
          'Beyond 55 meters, unshielded Cat6 suffers Alien Crosstalk (ANEXT) at 250–500 MHz.',
          'Upgrade to Cat6a S/FTP for 10G copper runs between 55 m and 100 m.',
        );
      }
    }

    // Duplex optics cannot run over simplex 1-core patch cords
    const isDuplexOptic = epA.module
      ? !epA.module.bidi
      : Boolean(
          portA.wavelengthNm &&
            portA.wavelengthNm.length === 2 &&
            portA.wavelengthNm[0] === portA.wavelengthNm[1],
        );
    if (cable.strands === 'simplex' && portA.medium !== 'copper' && isDuplexOptic) {
      return failResult(
        `Duplex optic (${epA.module?.name ?? portA.label}) requires a 2-fiber duplex cable, not a 1-core simplex cord.`,
        'Non-BiDi transceivers use separate Tx and Rx LC ferrules at the same wavelength (e.g. 1310/1310 nm) and cannot share one glass strand.',
        'Use a duplex LC/UPC patch cord or switch both ends to paired BiDi (1310/1550) transceivers.',
      );
    }
  }

  // 7. Wavelength & BiDi Tx/Rx pairing
  if (
    portA.wavelengthNm &&
    portB.wavelengthNm &&
    portA.wavelengthNm.length === 2 &&
    portB.wavelengthNm.length === 2
  ) {
    const [txA, rxA] = portA.wavelengthNm;
    const [txB, rxB] = portB.wavelengthNm;

    if (txA !== rxB || rxA !== txB) {
      const samePairCollision = txA === txB && rxA === rxB && txA !== rxA;
      const duplexVsBidi = (txA === rxA && txB !== rxB) || (txA !== rxA && txB === rxB);

      return failResult(
        samePairCollision
          ? `BiDi wavelength collision: both ends transmit at ${txA} nm and receive at ${rxA} nm.`
          : duplexVsBidi
            ? `Duplex vs BiDi mismatch: ${txA}/${rxA} nm cannot pair with ${txB}/${rxB} nm.`
            : `Wavelength mismatch: Port A (Tx ${txA}/Rx ${rxA} nm) vs Port B (Tx ${txB}/Rx ${rxB} nm).`,
        'Single-fiber WDM optics use split optical filters—Side A Tx must equal Side B Rx and vice versa, otherwise each laser strikes the remote Tx filter.',
        `Pair Tx ${txA}/Rx ${rxA} nm on Side A with Tx ${rxA}/Rx ${txA} nm on Side B.`,
      );
    }
  }

  // 8. PON protocol check (fatal protocol mismatch runs before soft polish warnings!)
  const ponA = portA.ponType ?? 'N/A';
  const ponB = portB.ponType ?? 'N/A';

  if (ponA !== 'N/A' && ponB !== 'N/A') {
    const compatPon =
      ponA === ponB ||
      (ponA === 'XPON' && (ponB === 'GPON' || ponB === 'EPON')) ||
      (ponB === 'XPON' && (ponA === 'GPON' || ponA === 'EPON'));

    if (!compatPon) {
      return failResult(
        `PON protocol mismatch: ${ponA} cannot register with ${ponB}.`,
        'GPON (ITU-T G.984, GEM/OMCI), EPON (IEEE 802.3ah, Ethernet/OAM), and XGS-PON (10G) use incompatible line rates, framing, and wavelengths.',
        'Match OLT and ONU PON standard or deploy a dual-mode XPON ONU.',
      );
    }
  }

  // 9. Pigtail / hybrid connector shape / APC vs UPC Polish checks (bridgeable warnings)
  if (cable && (cable.category === 'pigtail' || cable.connectorB === 'Bare Fiber')) {
    return warnResult(
      false,
      `${cable.name} has a bare 250/900 µm fiber end requiring fusion splicing.`,
      'A pigtail cannot plug directly into two bulkhead ports—the bare glass end must be cleaved and fusion-spliced inside an ODF or TJ box.',
      'Use a factory-terminated dual-connector patch cord, or splice the pigtail onto a trunk fiber.',
    );
  }

  if (!cable && shapeA !== shapeB) {
    return warnResult(
      false,
      `Connector shape mismatch (${shapeA} vs ${shapeB}): requires a hybrid ${shapeA}-to-${shapeB} patch cord.`,
      'SFP modules almost always use 1.25 mm LC duplex receptacles whereas OLTs, splitters, and ONUs commonly use 2.5 mm SC.',
      `Add an ${shapeA}-to-${shapeB} hybrid optical patch cord.`,
    );
  }

  if (portA.polish !== 'N/A' && portB.polish !== 'N/A') {
    if (cable) {
      const cablePolishOk =
        (cable.polishA === portA.polish && cable.polishB === portB.polish) ||
        (cable.polishA === portB.polish && cable.polishB === portA.polish);
      const singleSidedConflict =
        !cablePolishOk &&
        (portA.polish !== cable.polishA || portB.polish !== cable.polishB);

      if (singleSidedConflict) {
        return warnResult(
          false,
          `APC ↔ UPC polish mismatch (${portA.polish} / ${cable.polishA}–${cable.polishB} / ${portB.polish}): physically mates but causes high return loss & 3–5 dB attenuation.`,
          'Mating an 8° angled green APC ferrule against a flat 0° blue UPC ferrule leaves an air gap that reflects laser light back into the transmitter and chips ceramic edges.',
          `Use matching ${portA.polish} polish on both ports or a dedicated ${portA.polish}-to-${portB.polish} hybrid patch cord.`,
        );
      }
    } else if (portA.polish !== portB.polish) {
      return warnResult(
        false,
        `APC ↔ UPC polish mismatch (${portA.polish} vs ${portB.polish}): physically mates but introduces ~3–5 dB loss and severe back-reflection.`,
        'Angled 8° APC ferrules (green) do not seat flush against flat 0° UPC ferrules (blue), degrading GPON/analog optics and risking permanent ferrule chipping.',
        `Match ${portA.polish} polish on both ends or bridge with a ${portA.polish}-to-${portB.polish} hybrid patch cord.`,
      );
    }
  }

  if (cat5eWarning) {
    return cat5eWarning;
  }

  // 9. PoE standard & switch power budget checks
  const poeA = portA.poe ?? 'none';
  const poeB = portB.poe ?? 'none';
  if (poeA !== 'none' || poeB !== 'none') {
    const isPassiveA2 = poeA === 'passive-24v';
    const isPassiveB2 = poeB === 'passive-24v';
    const isActiveA = poeA === 'af' || poeA === 'at' || poeA === 'bt';
    const isActiveB = poeB === 'af' || poeB === 'at' || poeB === 'bt';

    if ((isPassiveA2 && isActiveB) || (isPassiveB2 && isActiveA)) {
      return failResult(
        `PoE voltage/standard mismatch: passive 24V PoE vs IEEE 802.3${isActiveA ? poeA : poeB} (48V active).`,
        '24V passive PoE applies continuous un-negotiated DC voltage that fails to power 48V 802.3af/at devices (and can damage non-PoE hardware).',
        'Use an 802.3at/af 48V active PoE switch/injector or an instant 802.3af-to-24V converter.',
      );
    }

    const pseEp =
      epA.poeRole === 'pse' || epA.deviceCategory === 'switch'
        ? epA
        : epB.poeRole === 'pse' || epB.deviceCategory === 'switch'
          ? epB
          : undefined;
    const pdEp = pseEp === epA ? epB : pseEp === epB ? epA : undefined;

    if (pseEp && pdEp) {
      const pseW = poeMaxWatts(pseEp.port.poe);
      const pdMinW =
        pdEp.poeDrawW ??
        (pdEp.port.poe === 'bt' ? 60 : pdEp.port.poe === 'at' ? 25.5 : pdEp.port.poe === 'af' ? 12.95 : 0);

      if (pdEp.port.poe && pdEp.port.poe !== 'none' && pseEp.port.poe === 'none') {
        return failResult(
          `Target ${pdEp.port.label} requires PoE (${pdEp.port.poe}), but ${pseEp.port.label} provides no PoE power.`,
          'Without PoE power or a local DC adapter, the remote AP/CPE will remain powered off.',
          'Connect to a PoE+ switch port or insert an inline 802.3at PoE injector.',
        );
      }
      if (pseW > 0 && pdMinW > pseW) {
        return failResult(
          `PoE class deficit: switch port delivers max ${pseW} W (${pseEp.port.poe}), but device requires ${pdMinW} W (${pdEp.port.poe}).`,
          'Under-powered 802.3at/bt APs bootloop or disable 5 GHz radios under load when fed by 15.4 W 802.3af ports.',
          `Move device to an 802.3${pdEp.port.poe} PoE port.`,
        );
      }
      if (
        pseEp.poeBudgetRemainingW !== undefined &&
        pdMinW > pseEp.poeBudgetRemainingW
      ) {
        return failResult(
          `Switch PoE budget exceeded: ${pdMinW} W needed, only ${pseEp.poeBudgetRemainingW} W remaining.`,
          'Exceeding total switch PoE supply shuts down lower-priority ports.',
          'Offload high-draw APs to a secondary PoE switch or midspan injector.',
        );
      }
    }
  }

  // 10. PON 20 km reach & optical power budget checks
  if (ponA !== 'N/A' && ponB !== 'N/A') {
    const hasSplitterOrBudget = options?.splitterLossDb !== undefined || options?.distanceKm !== undefined;
    const isOltToOnu =
      (epA.deviceCategory === 'olt' && epB.deviceCategory === 'onu') ||
      (epB.deviceCategory === 'olt' && epA.deviceCategory === 'onu') ||
      (epA.module?.type.includes('OLT') && !epB.module?.type.includes('OLT')) ||
      (epB.module?.type.includes('OLT') && !epA.module?.type.includes('OLT'));

    if (isOltToOnu && !hasSplitterOrBudget && options?.requireSplitterForPon !== false) {
      return warnResult(
        false,
        'Direct OLT-to-ONU PON patch without a passive splitter causes optical receiver overload (> -8 dBm).',
        'OLT Class B+/C+ SFPs transmit +3 to +7 dBm; feeding that straight into an ONU BOSA photodiode saturates or damages the receiver.',
        'Insert a PLC splitter (1:8 to 1:64, 10.5–20.5 dB loss) or optical attenuator between OLT and ONU.',
      );
    }

    if (hasSplitterOrBudget) {
      const ponClass: PonClass =
        options?.ponClass ??
        (epA.module?.ponClass === 'C+' || epB.module?.ponClass === 'C+'
          ? 'C+'
          : epA.module?.ponClass === 'PX20+' || epB.module?.ponClass === 'PX20+'
            ? 'PX20+'
            : epA.module?.ponClass === 'N1' || epB.module?.ponClass === 'N1'
              ? 'N1'
              : 'B+');

      const txPowerDbm =
        epA.module?.txPowerDbm?.[0] ??
        epB.module?.txPowerDbm?.[0] ??
        (ponClass === 'C+' ? 3 : 1.5);

      const budget = powerBudget({
        txPowerDbm,
        splitterLossDb: options?.splitterLossDb ?? 0,
        fiberLengthKm: options?.distanceKm ?? 1,
        wavelengthNm: ponA === 'XGS-PON' || ponB === 'XGS-PON' ? 1577 : 1490,
        connectorCount: options?.connectorCount ?? 4,
        spliceCount: options?.spliceCount ?? 2,
        ponClass,
        isPonLink: true,
      });

      if (budget.status === 'FAIL') {
        return failResult(budget.reason, 'PON links must stay within class dB loss, <= 20 km reach, and receiver sensitivity/overload limits.', budget.fix, {
          negotiatedSpeedGbps,
          budget,
        });
      }
      if (budget.status === 'WARN') {
        return warnResult(
          true,
          budget.reason,
          'Marginal optical budget leaves < 3 dB headroom against connector dust, splices, or drop bends.',
          budget.fix,
          { negotiatedSpeedGbps, budget },
        );
      }

      return {
        ok: true,
        severity: 'ok',
        reason: `Compatible ${ponA}/${ponB} link · ${budget.reason}`,
        whyItMatters: 'Matching PON framing, polish, and optical loss keeps ONU ranging stable without LOS alarms.',
        fix: budget.fix,
        negotiatedSpeedGbps,
        budget,
      };
    }
  }

  return {
    ok: true,
    severity: 'ok',
    reason: `Compatible ${portA.medium.toUpperCase()} link (${portA.type} ↔ ${portB.type}${negotiatedSpeedGbps ? ` @ ${negotiatedSpeedGbps}G` : ''}).`,
    whyItMatters: 'Medium, connector geometry, polish, wavelength pairing, and speed capabilities align cleanly.',
    fix: 'Clean all ferrules before mating and verify link/DDM Rx power once powered up.',
    negotiatedSpeedGbps,
  };
}

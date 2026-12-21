import type { CableData } from '../data/schemas';
import {
  canConnect,
  parseSpeedListGbps,
  resolveSlotToPort,
  type CompatibilityResult,
  type ConnectOptions,
  type PortConnectionEndpoint,
} from './compatibility';

export type CompatibilityLayerId =
  | 'connector'
  | 'medium'
  | 'speed'
  | 'wavelength'
  | 'polish'
  | 'poe'
  | 'budget';

export type LayerStatus = 'pass' | 'warn' | 'fail' | 'na' | 'not-evaluated';

export interface FixActionDescriptor {
  id: string;
  labelKey: string;
  action:
    | { kind: 'setCable'; cableId: string }
    | { kind: 'clearCable' }
    | { kind: 'setModuleA'; moduleId: string }
    | { kind: 'setModuleB'; moduleId: string }
    | { kind: 'setDeviceB'; deviceId: string; portOrSlotKind: 'port' | 'slot'; targetId: string; moduleId?: string }
    | { kind: 'openPonBudget' }
    | { kind: 'openDrawer' };
}

export interface CompatibilityLayerRow {
  id: CompatibilityLayerId;
  status: LayerStatus;
  titleKey: string;
  summaryKey: string;
  whyKey: string;
  params?: Record<string, string | number>;
  detail?: string;
  learnLink: string;
  partsLabLink: string;
  focusTarget: 'both' | 'portA' | 'portB' | 'cable' | 'ferrule';
}

export interface LayeredCompatibilityReport {
  result: CompatibilityResult;
  verdict: 'PASS' | 'WARN' | 'FAIL';
  failingLayerId: CompatibilityLayerId | null;
  activeLayerId: CompatibilityLayerId;
  headlineKey: string;
  oneSentenceKey: string;
  realLifeKey: string;
  whyKey: string;
  fixKey: string;
  params: Record<string, string | number>;
  layers: CompatibilityLayerRow[];
  fixActions: FixActionDescriptor[];
  learnLink: string;
  partsLabLink: string;
  reasonCode: EngineReasonCode;
}

export type EngineReasonCode =
  | 'missing-endpoint'
  | 'slot-module-unsupported'
  | 'special-port-mismatch'
  | 'special-port-utility'
  | 'dac-wrong-port'
  | 'dac-module-installed'
  | 'dac-reach-exceeded'
  | 'dac-ok'
  | 'empty-cage'
  | 'medium-mismatch'
  | 'copper-wrong-cable'
  | 'smf-wrong-cable'
  | 'mmf-wrong-cable'
  | 'connector-cable-mismatch'
  | 'connector-rj45-optical'
  | 'speed-mismatch'
  | 'speed-target-unsupported'
  | 'cable-distance-exceeded'
  | 'cat5e-speed-cap-warn'
  | 'cat5e-speed-fail'
  | 'cat6-10g-distance'
  | 'duplex-on-simplex'
  | 'bidi-collision'
  | 'duplex-vs-bidi'
  | 'wavelength-mismatch'
  | 'pon-protocol-mismatch'
  | 'pigtail-bare-end'
  | 'connector-hybrid-needed'
  | 'polish-mismatch-cable'
  | 'polish-mismatch-direct'
  | 'poe-voltage-mismatch'
  | 'poe-missing-pse'
  | 'poe-class-deficit'
  | 'poe-budget-exceeded'
  | 'pon-direct-overload-warn'
  | 'pon-reach-exceeded'
  | 'pon-overload-fail'
  | 'pon-los-fail'
  | 'pon-budget-warn'
  | 'pon-ok'
  | 'compatible-ok';

const LAYER_ORDER: readonly CompatibilityLayerId[] = [
  'connector',
  'medium',
  'speed',
  'wavelength',
  'polish',
  'poe',
  'budget',
] as const;

const LAYER_META: Record<
  CompatibilityLayerId,
  {
    titleKey: string;
    learnLink: string;
    partsLabLink: string;
    focusTarget: CompatibilityLayerRow['focusTarget'];
  }
> = {
  connector: {
    titleKey: 'connect.layers.connector.title',
    learnLink: '/learn?lesson=cables-connectors',
    partsLabLink: '/parts?part=fiber-connector',
    focusTarget: 'both',
  },
  medium: {
    titleKey: 'connect.layers.medium.title',
    learnLink: '/learn?lesson=cables-connectors',
    partsLabLink: '/parts?part=fiber-cross-section',
    focusTarget: 'cable',
  },
  speed: {
    titleKey: 'connect.layers.speed.title',
    learnLink: '/learn?lesson=optics-sfp',
    partsLabLink: '/parts?part=transceiver-module',
    focusTarget: 'both',
  },
  wavelength: {
    titleKey: 'connect.layers.wavelength.title',
    learnLink: '/learn?lesson=optics-sfp',
    partsLabLink: '/parts?part=transceiver-module',
    focusTarget: 'cable',
  },
  polish: {
    titleKey: 'connect.layers.polish.title',
    learnLink: '/learn?lesson=cables-connectors',
    partsLabLink: '/parts?part=fiber-connector',
    focusTarget: 'ferrule',
  },
  poe: {
    titleKey: 'connect.layers.poe.title',
    learnLink: '/learn?lesson=mc-access-points',
    partsLabLink: '/parts?part=rj45-assembly',
    focusTarget: 'both',
  },
  budget: {
    titleKey: 'connect.layers.budget.title',
    learnLink: '/learn?lesson=pon-architecture',
    partsLabLink: '/parts?part=plc-splitter',
    focusTarget: 'cable',
  },
};

export function classifyEngineReason(
  result: CompatibilityResult,
): { code: EngineReasonCode; layer: CompatibilityLayerId } {
  const r = result.reason;
  if (r.startsWith('Select physical ports')) {
    return { code: 'missing-endpoint', layer: 'connector' };
  }
  if (r.includes('is unsupported in')) {
    return { code: 'slot-module-unsupported', layer: 'connector' };
  }
  if (r.startsWith('Non-network interface mismatch')) {
    return { code: 'special-port-mismatch', layer: 'connector' };
  }
  if (r.includes('are management/utility interfaces')) {
    return { code: 'special-port-utility', layer: 'connector' };
  }
  if (r.startsWith('DAC twinax cable cannot plug into')) {
    return { code: 'dac-wrong-port', layer: 'connector' };
  }
  if (r.startsWith('Cannot insert a DAC cable while an optical transceiver')) {
    return { code: 'dac-module-installed', layer: 'connector' };
  }
  if (r.startsWith('Passive DAC reach exceeded')) {
    return { code: 'dac-reach-exceeded', layer: 'speed' };
  }
  if (r.startsWith('Compatible 10G/1G Twinax DAC link')) {
    return { code: 'dac-ok', layer: 'speed' };
  }
  if (r.startsWith('Empty optical cage on')) {
    return { code: 'empty-cage', layer: 'connector' };
  }
  if (r.startsWith('Medium mismatch:')) {
    return { code: 'medium-mismatch', layer: 'medium' };
  }
  if (r.startsWith('Copper RJ45 ports require twisted-pair')) {
    return { code: 'copper-wrong-cable', layer: 'medium' };
  }
  if (r.startsWith('Single-mode optics')) {
    return { code: 'smf-wrong-cable', layer: 'medium' };
  }
  if (r.startsWith('Multi-mode optics')) {
    return { code: 'mmf-wrong-cable', layer: 'medium' };
  }
  if (r.startsWith('Connector shape mismatch: endpoints')) {
    return { code: 'connector-cable-mismatch', layer: 'connector' };
  }
  if (r.startsWith('Incompatible connectors:')) {
    return { code: 'connector-rj45-optical', layer: 'connector' };
  }
  if (r.startsWith('Speed mismatch:')) {
    return { code: 'speed-mismatch', layer: 'speed' };
  }
  if (r.startsWith('Requested ') && r.includes('link rate is unsupported')) {
    return { code: 'speed-target-unsupported', layer: 'speed' };
  }
  if (r.startsWith('Cable distance (')) {
    return { code: 'cable-distance-exceeded', layer: 'speed' };
  }
  if (r.includes('caps link at') && r.includes('despite higher port capability')) {
    return { code: 'cat5e-speed-cap-warn', layer: 'speed' };
  }
  if (r.includes('cannot sustain a') && r.includes('Ethernet link')) {
    return { code: 'cat5e-speed-fail', layer: 'speed' };
  }
  if (r.startsWith('Cat6 UTP supports 10GBASE-T only up to 55 m')) {
    return { code: 'cat6-10g-distance', layer: 'speed' };
  }
  if (r.startsWith('Duplex optic (')) {
    return { code: 'duplex-on-simplex', layer: 'wavelength' };
  }
  if (r.startsWith('BiDi wavelength collision:')) {
    return { code: 'bidi-collision', layer: 'wavelength' };
  }
  if (r.startsWith('Duplex vs BiDi mismatch:')) {
    return { code: 'duplex-vs-bidi', layer: 'wavelength' };
  }
  if (r.startsWith('Wavelength mismatch:')) {
    return { code: 'wavelength-mismatch', layer: 'wavelength' };
  }
  if (r.startsWith('PON protocol mismatch:')) {
    return { code: 'pon-protocol-mismatch', layer: 'wavelength' };
  }
  if (r.includes('bare 250/900 µm fiber end requiring fusion splicing')) {
    return { code: 'pigtail-bare-end', layer: 'connector' };
  }
  if (r.startsWith('Connector shape mismatch (')) {
    return { code: 'connector-hybrid-needed', layer: 'connector' };
  }
  if (r.startsWith('APC ↔ UPC polish mismatch') && r.includes(' / ')) {
    return { code: 'polish-mismatch-cable', layer: 'polish' };
  }
  if (r.startsWith('APC ↔ UPC polish mismatch')) {
    return { code: 'polish-mismatch-direct', layer: 'polish' };
  }
  if (r.startsWith('PoE voltage/standard mismatch:')) {
    return { code: 'poe-voltage-mismatch', layer: 'poe' };
  }
  if (r.includes('requires PoE (')) {
    return { code: 'poe-missing-pse', layer: 'poe' };
  }
  if (r.startsWith('PoE class deficit:')) {
    return { code: 'poe-class-deficit', layer: 'poe' };
  }
  if (r.startsWith('Switch PoE budget exceeded:')) {
    return { code: 'poe-budget-exceeded', layer: 'poe' };
  }
  if (r.startsWith('Direct OLT-to-ONU PON patch without a passive splitter')) {
    return { code: 'pon-direct-overload-warn', layer: 'budget' };
  }
  if (r.startsWith('Logical PON reach exceeded')) {
    return { code: 'pon-reach-exceeded', layer: 'budget' };
  }
  if (r.startsWith('Optical receiver overload:')) {
    return { code: 'pon-overload-fail', layer: 'budget' };
  }
  if (r.startsWith('Optical LOS:') || r.startsWith('ODN loss (')) {
    return { code: 'pon-los-fail', layer: 'budget' };
  }
  if (r.startsWith('Thin optical margin')) {
    return { code: 'pon-budget-warn', layer: 'budget' };
  }
  if (r.startsWith('Compatible ') && r.includes(' · Healthy optical budget')) {
    return { code: 'pon-ok', layer: 'budget' };
  }
  return { code: 'compatible-ok', layer: 'connector' };
}

function buildFixActions(
  code: EngineReasonCode,
  epA?: PortConnectionEndpoint | null,
  epB?: PortConnectionEndpoint | null,
): FixActionDescriptor[] {
  const actions: FixActionDescriptor[] = [];
  const portA = epA ? (epA.slot ? resolveSlotToPort(epA.slot, epA.module) : epA.port) : undefined;
  const portB = epB ? (epB.slot ? resolveSlotToPort(epB.slot, epB.module) : epB.port) : undefined;

  switch (code) {
    case 'empty-cage':
      if (epA?.slot && !epA.module) {
        const modId = epA.slot.acceptedModuleTypes.includes('SFP+')
          ? 'sfp-plus-10g-lr'
          : epA.slot.acceptedModuleTypes.includes('GPON-OLT-SFP')
            ? 'gpon-olt-sfp-c-plus'
            : epA.slot.acceptedModuleTypes.includes('EPON-OLT-SFP')
              ? 'epon-olt-sfp-px20-plus'
              : 'sfp-1g-lx';
        actions.push({ id: 'insert-mod-a', labelKey: 'connect.actions.insertOpticA', action: { kind: 'setModuleA', moduleId: modId } });
      }
      if (epB?.slot && !epB.module) {
        const modId = epB.slot.acceptedModuleTypes.includes('SFP+')
          ? 'sfp-plus-10g-lr'
          : epB.slot.acceptedModuleTypes.includes('GPON-OLT-SFP')
            ? 'gpon-olt-sfp-c-plus'
            : epB.slot.acceptedModuleTypes.includes('EPON-OLT-SFP')
              ? 'epon-olt-sfp-px20-plus'
              : 'sfp-1g-lx';
        actions.push({ id: 'insert-mod-b', labelKey: 'connect.actions.insertOpticB', action: { kind: 'setModuleB', moduleId: modId } });
      }
      break;
    case 'copper-wrong-cable':
    case 'cat5e-speed-cap-warn':
    case 'cat5e-speed-fail':
    case 'cat6-10g-distance':
      actions.push({ id: 'use-cat6a', labelKey: 'connect.actions.switchCat6a', action: { kind: 'setCable', cableId: 'utp-cat6a' } });
      break;
    case 'smf-wrong-cable':
      actions.push({
        id: 'use-smf',
        labelKey: 'connect.actions.switchSmfCable',
        action: {
          kind: 'setCable',
          cableId: portA?.type.startsWith('SC') ? 'fiber-sm-g657a2-sc-apc-patch' : 'fiber-sm-g652d-lc-upc-duplex',
        },
      });
      break;
    case 'mmf-wrong-cable':
      actions.push({ id: 'use-om4', labelKey: 'connect.actions.switchOm4Cable', action: { kind: 'setCable', cableId: 'fiber-mm-om4-lc-upc-duplex' } });
      break;
    case 'connector-cable-mismatch':
    case 'pigtail-bare-end':
      if (portA?.medium === 'copper' && portB?.medium === 'copper') {
        actions.push({ id: 'use-cat6', labelKey: 'connect.actions.switchCat6', action: { kind: 'setCable', cableId: 'utp-cat6' } });
      } else if (portA?.type.startsWith('SC') && portB?.type.startsWith('SC')) {
        actions.push({ id: 'use-sc-apc', labelKey: 'connect.actions.switchScCable', action: { kind: 'setCable', cableId: 'fiber-sm-g657a2-sc-apc-patch' } });
      } else if (portA?.type.startsWith('LC') && portB?.type.startsWith('LC')) {
        actions.push({
          id: 'use-lc',
          labelKey: 'connect.actions.switchLcCable',
          action: { kind: 'setCable', cableId: portA.medium === 'mmf' ? 'fiber-mm-om3-lc-upc-duplex' : 'fiber-sm-g652d-lc-upc-duplex' },
        });
      } else {
        actions.push({ id: 'clear-cable', labelKey: 'connect.actions.autoCable', action: { kind: 'clearCable' } });
      }
      break;
    case 'duplex-on-simplex':
      actions.push({ id: 'use-duplex', labelKey: 'connect.actions.switchDuplexLc', action: { kind: 'setCable', cableId: 'fiber-sm-g652d-lc-upc-duplex' } });
      break;
    case 'speed-mismatch':
      if (epA?.slot && epA.module?.id === 'sfp-plus-10g-lr') {
        actions.push({ id: 'match-1g-a', labelKey: 'connect.actions.match1gOpticA', action: { kind: 'setModuleA', moduleId: 'sfp-1g-lx' } });
      } else if (epB?.slot && epB.module?.id === 'sfp-1g-lx') {
        actions.push({ id: 'match-10g-b', labelKey: 'connect.actions.match10gOpticB', action: { kind: 'setModuleB', moduleId: 'sfp-plus-10g-lr' } });
      } else if (epA?.slot) {
        actions.push({ id: 'match-1g-a', labelKey: 'connect.actions.match1gOpticA', action: { kind: 'setModuleA', moduleId: 'sfp-1g-lx' } });
      }
      break;
    case 'bidi-collision':
      if (epB?.slot && epB.module?.bidi) {
        const pairId =
          epA?.module?.id === 'sfp-plus-10g-bidi-1270-1330'
            ? 'sfp-plus-10g-bidi-1330-1270'
            : epA?.module?.id === 'sfp-plus-10g-bidi-1330-1270'
              ? 'sfp-plus-10g-bidi-1270-1330'
              : epA?.module?.id === 'sfp-1g-bidi-1310-1550'
                ? 'sfp-1g-bidi-1550-1310'
                : 'sfp-1g-bidi-1310-1550';
        actions.push({ id: 'pair-bidi-b', labelKey: 'connect.actions.pairBidiB', action: { kind: 'setModuleB', moduleId: pairId } });
      } else {
        actions.push({
          id: 'switch-bidi-b-dev',
          labelKey: 'connect.actions.switchMcBidiB',
          action: { kind: 'setDeviceB', deviceId: 'mc-1000-sc-sm-bidi-b', portOrSlotKind: 'port', targetId: 'fx' },
        });
      }
      break;
    case 'pon-protocol-mismatch':
      actions.push({
        id: 'switch-gpon-olt',
        labelKey: 'connect.actions.switchGponOlt',
        action: { kind: 'setDeviceB', deviceId: 'huawei-echolife-hg8145v5', portOrSlotKind: 'port', targetId: 'pon' },
      });
      if (epA?.slot && epA.slot.acceptedModuleTypes.includes('GPON-OLT-SFP')) {
        actions.push({ id: 'use-gpon-sfp', labelKey: 'connect.actions.insertGponSfp', action: { kind: 'setModuleA', moduleId: 'gpon-olt-sfp-c-plus' } });
      }
      break;
    case 'polish-mismatch-cable':
    case 'polish-mismatch-direct':
      actions.push({
        id: 'clear-cable-polish',
        labelKey: 'connect.actions.switchApcCable',
        action: { kind: 'setCable', cableId: 'fiber-sm-g657a2-sc-apc-patch' },
      });
      break;
    case 'pon-direct-overload-warn':
    case 'pon-overload-fail':
    case 'pon-los-fail':
    case 'pon-reach-exceeded':
    case 'pon-budget-warn':
      actions.push({ id: 'open-pon-budget', labelKey: 'connect.actions.openPonBudget', action: { kind: 'openPonBudget' } });
      break;
    case 'dac-module-installed':
      actions.push({ id: 'use-lc-instead', labelKey: 'connect.actions.switchLcCable', action: { kind: 'setCable', cableId: 'fiber-sm-g652d-lc-upc-duplex' } });
      break;
    default:
      break;
  }

  if (code !== 'compatible-ok' && code !== 'dac-ok' && code !== 'pon-ok') {
    actions.push({ id: 'what-can-connect', labelKey: 'connect.actions.findCompatible', action: { kind: 'openDrawer' } });
  }
  return actions.slice(0, 2);
}

/**
 * Pure wrapper around canConnect() that maps every engine verdict and reason
 * to the 7 ordered compatibility layers, stopping at the first FAIL layer.
 * Zero compatibility rules or numbers are invented here — everything comes from canConnect().
 */
export function evaluateLayeredCompatibility(
  epA: PortConnectionEndpoint | null | undefined,
  epB: PortConnectionEndpoint | null | undefined,
  cable?: CableData,
  options?: ConnectOptions,
): LayeredCompatibilityReport {
  const result = canConnect(epA ?? undefined, epB ?? undefined, cable, options);
  const { code, layer: hitLayer } = classifyEngineReason(result);

  const portA = epA ? (epA.slot ? resolveSlotToPort(epA.slot, epA.module) : epA.port) : undefined;
  const portB = epB ? (epB.slot ? resolveSlotToPort(epB.slot, epB.module) : epB.port) : undefined;

  const isCopper = portA?.medium === 'copper' && portB?.medium === 'copper';
  const isFiber = portA?.medium === 'smf' || portA?.medium === 'mmf' || portB?.medium === 'smf' || portB?.medium === 'mmf';
  const hasPoe =
    Boolean(portA?.poe && portA.poe !== 'none') ||
    Boolean(portB?.poe && portB.poe !== 'none') ||
    hitLayer === 'poe';
  const isPon =
    Boolean(portA?.ponType && portA.ponType !== 'N/A') ||
    Boolean(portB?.ponType && portB.ponType !== 'N/A') ||
    Boolean(result.budget) ||
    hitLayer === 'budget';

  const speedsA = portA ? parseSpeedListGbps(portA.speed) : [];
  const speedsB = portB ? parseSpeedListGbps(portB.speed) : [];
  const commonSpeed = result.negotiatedSpeedGbps;

  const params: Record<string, string | number> = {
    portA: portA?.label ?? '—',
    portB: portB?.label ?? '—',
    typeA: portA?.type ?? '—',
    typeB: portB?.type ?? '—',
    mediumA: (portA?.medium ?? '—').toUpperCase(),
    mediumB: (portB?.medium ?? '—').toUpperCase(),
    polishA: portA?.polish ?? 'N/A',
    polishB: portB?.polish ?? 'N/A',
    cable: cable?.name ?? 'Direct Mate',
    speed: commonSpeed ?? (speedsA[speedsA.length - 1] ?? speedsB[speedsB.length - 1] ?? ''),
    txA: portA?.wavelengthNm?.[0] ?? '',
    rxA: portA?.wavelengthNm?.[1] ?? '',
    txB: portB?.wavelengthNm?.[0] ?? '',
    rxB: portB?.wavelengthNm?.[1] ?? '',
    ponA: portA?.ponType ?? 'N/A',
    ponB: portB?.ponType ?? 'N/A',
    rxDbm: result.budget?.rxDbm ?? '',
    marginDb: result.budget?.marginDb ?? '',
  };

  const verdict: LayeredCompatibilityReport['verdict'] =
    result.severity === 'ok' ? 'PASS' : result.severity === 'warn' ? 'WARN' : 'FAIL';

  const hitIdx = LAYER_ORDER.indexOf(hitLayer);
  let stoppedAtFail = false;

  const layers: CompatibilityLayerRow[] = LAYER_ORDER.map((layerId, idx) => {
    const meta = LAYER_META[layerId];

    if (stoppedAtFail) {
      return {
        id: layerId,
        status: 'not-evaluated',
        titleKey: meta.titleKey,
        summaryKey: 'connect.layers.notEvaluated',
        whyKey: `connect.layers.${layerId}.why`,
        params,
        learnLink: meta.learnLink,
        partsLabLink: meta.partsLabLink,
        focusTarget: meta.focusTarget,
      };
    }

    // If the engine returned a FAIL or WARN on this exact layer
    if (verdict !== 'PASS' && idx === hitIdx) {
      if (verdict === 'FAIL') stoppedAtFail = true;
      return {
        id: layerId,
        status: verdict === 'FAIL' ? 'fail' : 'warn',
        titleKey: meta.titleKey,
        summaryKey: `connect.reasons.${code}.oneSentence`,
        whyKey: `connect.reasons.${code}.why`,
        params,
        detail: result.reason,
        learnLink: meta.learnLink,
        partsLabLink: meta.partsLabLink,
        focusTarget: meta.focusTarget,
      };
    }

    // Layers not applicable to this medium/protocol
    if (layerId === 'wavelength' && isCopper && !portA?.wavelengthNm && !portB?.wavelengthNm) {
      return {
        id: layerId,
        status: 'na',
        titleKey: meta.titleKey,
        summaryKey: 'connect.layers.wavelength.naCopper',
        whyKey: `connect.layers.${layerId}.why`,
        params,
        learnLink: meta.learnLink,
        partsLabLink: meta.partsLabLink,
        focusTarget: meta.focusTarget,
      };
    }
    if (layerId === 'polish' && !isFiber && portA?.polish === 'N/A' && portB?.polish === 'N/A') {
      return {
        id: layerId,
        status: 'na',
        titleKey: meta.titleKey,
        summaryKey: 'connect.layers.polish.naCopper',
        whyKey: `connect.layers.${layerId}.why`,
        params,
        learnLink: meta.learnLink,
        partsLabLink: meta.partsLabLink,
        focusTarget: meta.focusTarget,
      };
    }
    if (layerId === 'poe' && !hasPoe) {
      return {
        id: layerId,
        status: 'na',
        titleKey: meta.titleKey,
        summaryKey: 'connect.layers.poe.na',
        whyKey: `connect.layers.${layerId}.why`,
        params,
        learnLink: meta.learnLink,
        partsLabLink: meta.partsLabLink,
        focusTarget: meta.focusTarget,
      };
    }
    if (layerId === 'budget' && !isPon) {
      return {
        id: layerId,
        status: 'na',
        titleKey: meta.titleKey,
        summaryKey: 'connect.layers.budget.na',
        whyKey: `connect.layers.${layerId}.why`,
        params,
        learnLink: meta.learnLink,
        partsLabLink: meta.partsLabLink,
        focusTarget: meta.focusTarget,
      };
    }

    return {
      id: layerId,
      status: 'pass',
      titleKey: meta.titleKey,
      summaryKey: `connect.layers.${layerId}.pass`,
      whyKey: `connect.layers.${layerId}.why`,
      params,
      learnLink: meta.learnLink,
      partsLabLink: meta.partsLabLink,
      focusTarget: meta.focusTarget,
    };
  });

  const activeMeta = LAYER_META[hitLayer];
  const headlineKey =
    verdict === 'PASS'
      ? 'connect.passLabel'
      : verdict === 'WARN'
        ? 'connect.warnLabel'
        : 'connect.failLabel';

  return {
    result,
    verdict,
    failingLayerId: verdict === 'FAIL' ? hitLayer : null,
    activeLayerId: hitLayer,
    headlineKey,
    oneSentenceKey: `connect.reasons.${code}.oneSentence`,
    realLifeKey: `connect.reasons.${code}.realLife`,
    whyKey: `connect.reasons.${code}.why`,
    fixKey: `connect.reasons.${code}.fix`,
    params,
    layers,
    fixActions: buildFixActions(code, epA, epB),
    learnLink: activeMeta.learnLink,
    partsLabLink: activeMeta.partsLabLink,
    reasonCode: code,
  };
}

export type ScenarioTheme = 'Copper' | 'Optics/BiDi' | 'PON' | 'Polish';
export type ScenarioDifficulty = 'Basic' | 'Intermediate' | 'Advanced';

export interface ConnectScenarioDef {
  id: string;
  theme: ScenarioTheme;
  difficulty: ScenarioDifficulty;
  titleKey: string;
  lessonKey: string;
  expectedVerdict: 'PASS' | 'WARN' | 'FAIL';
  deviceAId: string;
  kindA: 'port' | 'slot';
  targetAId?: string;
  modAId?: string;
  deviceBId: string;
  kindB: 'port' | 'slot';
  targetBId?: string;
  modBId?: string;
  cableId?: string;
}

/**
 * Real hardware scenarios using verified IDs from /src/data/*.
 */
export const CONNECT_SCENARIOS: readonly ConnectScenarioDef[] = [
  {
    id: 'cat5e-10g',
    theme: 'Copper',
    difficulty: 'Basic',
    titleKey: 'connect.scenarios.cat5e10g.title',
    lessonKey: 'connect.scenarios.cat5e10g.lesson',
    expectedVerdict: 'PASS',
    deviceAId: 'mikrotik-ccr2116-12g-4s+',
    kindA: 'port',
    targetAId: 'ether1',
    deviceBId: 'ubiquiti-unifi-u6-pro',
    kindB: 'port',
    targetBId: 'eth0',
    cableId: 'utp-cat5e',
  },
  {
    id: 'console-vs-eth',
    theme: 'Copper',
    difficulty: 'Basic',
    titleKey: 'connect.scenarios.consoleVsEth.title',
    lessonKey: 'connect.scenarios.consoleVsEth.lesson',
    expectedVerdict: 'FAIL',
    deviceAId: 'mikrotik-ccr2004-1g-12s-2xs',
    kindA: 'port',
    targetAId: 'console',
    deviceBId: 'huawei-s5720-28p-li-ac',
    kindB: 'port',
    targetBId: 'ge-1-24',
  },
  {
    id: 'bidi-match',
    theme: 'Optics/BiDi',
    difficulty: 'Intermediate',
    titleKey: 'connect.scenarios.bidiMatch.title',
    lessonKey: 'connect.scenarios.bidiMatch.lesson',
    expectedVerdict: 'PASS',
    deviceAId: 'mc-1000-sc-sm-bidi-a',
    kindA: 'port',
    targetAId: 'fx',
    deviceBId: 'mc-1000-sc-sm-bidi-b',
    kindB: 'port',
    targetBId: 'fx',
    cableId: 'fiber-sm-g652d-sc-upc-simplex',
  },
  {
    id: 'bidi-collision',
    theme: 'Optics/BiDi',
    difficulty: 'Intermediate',
    titleKey: 'connect.scenarios.bidiCollision.title',
    lessonKey: 'connect.scenarios.bidiCollision.lesson',
    expectedVerdict: 'FAIL',
    deviceAId: 'mc-1000-sc-sm-bidi-a',
    kindA: 'port',
    targetAId: 'fx',
    deviceBId: 'mc-1000-sc-sm-bidi-a',
    kindB: 'port',
    targetBId: 'fx',
    cableId: 'fiber-sm-g652d-sc-upc-simplex',
  },
  {
    id: 'sfp-mismatch',
    theme: 'Optics/BiDi',
    difficulty: 'Intermediate',
    titleKey: 'connect.scenarios.sfpMismatch.title',
    lessonKey: 'connect.scenarios.sfpMismatch.lesson',
    expectedVerdict: 'FAIL',
    deviceAId: 'mikrotik-ccr2004-1g-12s-2xs',
    kindA: 'slot',
    targetAId: 'sfp-plus-1',
    modAId: 'sfp-plus-10g-lr',
    deviceBId: 'cisco-catalyst-2960x-24ts-l',
    kindB: 'slot',
    targetBId: 'sfp1',
    modBId: 'sfp-1g-lx',
    cableId: 'fiber-sm-g652d-lc-upc-duplex',
  },
  {
    id: 'gpon-epon',
    theme: 'PON',
    difficulty: 'Advanced',
    titleKey: 'connect.scenarios.gponEpon.title',
    lessonKey: 'connect.scenarios.gponEpon.lesson',
    expectedVerdict: 'FAIL',
    deviceAId: 'vsol-v1600d4',
    kindA: 'slot',
    targetAId: 'pon1-4',
    modAId: 'epon-olt-sfp-px20-plus',
    deviceBId: 'huawei-echolife-hg8145v5',
    kindB: 'port',
    targetBId: 'pon',
  },
  {
    id: 'olt-onu-direct',
    theme: 'PON',
    difficulty: 'Basic',
    titleKey: 'connect.scenarios.oltOnuDirect.title',
    lessonKey: 'connect.scenarios.oltOnuDirect.lesson',
    expectedVerdict: 'WARN',
    deviceAId: 'vsol-v1600g1-b',
    kindA: 'slot',
    targetAId: 'pon1-8',
    modAId: 'gpon-olt-sfp-c-plus',
    deviceBId: 'huawei-echolife-hg8145v5',
    kindB: 'port',
    targetBId: 'pon',
  },
  {
    id: 'apc-upc-mismatch',
    theme: 'Polish',
    difficulty: 'Advanced',
    titleKey: 'connect.scenarios.apcUpcMismatch.title',
    lessonKey: 'connect.scenarios.apcUpcMismatch.lesson',
    expectedVerdict: 'WARN',
    deviceAId: 'vsol-v1600g1-b',
    kindA: 'slot',
    targetAId: 'pon1-8',
    modAId: 'gpon-olt-sfp-c-plus',
    deviceBId: 'huawei-echolife-hg8145v5',
    kindB: 'port',
    targetBId: 'pon',
    cableId: 'fiber-sm-g652d-sc-upc-simplex',
  },
];

export function buildConnectShareQuery(state: {
  labMode: 'port-to-port' | 'build-a-link';
  deviceAId: string;
  kindA?: 'port' | 'slot';
  targetAId?: string;
  modAId?: string;
  deviceBId: string;
  kindB?: 'port' | 'slot';
  targetBId?: string;
  modBId?: string;
  cableId?: string;
  scenarioId?: string;
}): string {
  const sp = new URLSearchParams();
  if (state.labMode === 'build-a-link') {
    sp.set('mode', 'pon');
    return sp.toString();
  }
  if (state.scenarioId) sp.set('scenario', state.scenarioId);
  sp.set('deviceA', state.deviceAId);
  if (state.kindA) sp.set('kindA', state.kindA);
  if (state.targetAId) sp.set('targetA', state.targetAId);
  if (state.modAId) sp.set('modA', state.modAId);
  sp.set('deviceB', state.deviceBId);
  if (state.kindB) sp.set('kindB', state.kindB);
  if (state.targetBId) sp.set('targetB', state.targetBId);
  if (state.modBId) sp.set('modB', state.modBId);
  if (state.cableId) sp.set('cable', state.cableId);
  return sp.toString();
}

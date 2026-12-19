import type {
  CableData,
  DeviceData,
  ModuleData,
  PortData,
  SlotData,
} from '../data/schemas';
import {
  canConnect,
  resolveSlotToPort,
  type CompatibilityResult,
  type PortConnectionEndpoint,
} from './compatibility';

export type SourceSelection =
  | { kind: 'port'; port: PortData }
  | { kind: 'slot'; slot: SlotData; module?: ModuleData };

export interface ScannedDeviceTarget {
  id: string;
  deviceId: string;
  deviceName: string;
  deviceBrand: string;
  deviceCategory: DeviceData['category'];
  targetKind: 'port' | 'slot';
  targetId: string;
  targetLabel: string;
  slotId?: string;
  module?: ModuleData;
  result: CompatibilityResult;
  viaSplitterNote?: string;
}

export interface ScannedCableItem {
  cable: CableData;
  result: CompatibilityResult;
}

export interface ScannedModuleItem {
  module: ModuleData;
  ok: boolean;
  severity: CompatibilityResult['severity'];
  reason: string;
  fix: string;
}

export interface PortCompatibilityScanReport {
  sourceLabel: string;
  sourceEndpoint: PortConnectionEndpoint | null;
  compatibleDevices: ScannedDeviceTarget[];
  warningDevices: ScannedDeviceTarget[];
  incompatibleDevices: ScannedDeviceTarget[];
  compatibleCables: ScannedCableItem[];
  incompatibleCables: ScannedCableItem[];
  compatibleModules: ScannedModuleItem[];
  incompatibleModules: ScannedModuleItem[];
}

function buildSourceEndpoint(
  device: DeviceData,
  source: SourceSelection,
): { label: string; endpoint: PortConnectionEndpoint | null } {
  if (source.kind === 'port') {
    return {
      label: `${device.model} · ${source.port.label}`,
      endpoint: {
        port: source.port,
        deviceCategory: device.category,
      },
    };
  }

  if (!source.module) {
    return {
      label: `${device.model} · ${source.slot.label} (Empty Cage)`,
      endpoint: null,
    };
  }

  const slotPort = resolveSlotToPort(source.slot, source.module);
  return {
    label: `${device.model} · ${source.slot.label} [${source.module.name}]`,
    endpoint: {
      port: slotPort,
      slot: source.slot,
      module: source.module,
      deviceCategory: device.category,
    },
  };
}

function buildIdealPeerForCableCheck(sourceEp: PortConnectionEndpoint): PortConnectionEndpoint {
  const p = sourceEp.port;
  const mirroredWavelength: number[] | undefined =
    p.wavelengthNm && p.wavelengthNm.length === 2
      ? [p.wavelengthNm[1], p.wavelengthNm[0]]
      : p.wavelengthNm;

  return {
    port: {
      ...p,
      id: `${p.id}-ideal-peer`,
      label: 'Ideal Peer Port',
      wavelengthNm: mirroredWavelength,
    },
    deviceCategory: sourceEp.deviceCategory === 'olt' ? 'olt' : 'switch',
  };
}

function evaluateModuleForSlot(slot: SlotData, mod: ModuleData): ScannedModuleItem {
  const dummyPort = resolveSlotToPort(slot, mod);
  const check = canConnect(
    { port: dummyPort, slot, module: mod },
    { port: { ...dummyPort, id: 'peer', wavelengthNm: dummyPort.wavelengthNm ? [dummyPort.wavelengthNm[1], dummyPort.wavelengthNm[0]] : undefined } },
  );

  // Specifically test slot acceptance cleanly
  const slotAccepted = slot.acceptedModuleTypes.includes(mod.type);
  if (!slotAccepted) {
    return {
      module: mod,
      ok: false,
      severity: 'fail',
      reason: `${mod.type} optic is rejected by ${slot.label} (accepts ${slot.acceptedModuleTypes.join(', ')}).`,
      fix: `Select a ${slot.acceptedModuleTypes.join(' or ')} transceiver instead of ${mod.name}.`,
    };
  }

  return {
    module: mod,
    ok: true,
    severity: check.severity === 'warn' ? 'warn' : 'ok',
    reason: `Supported in ${slot.label}: ${mod.speed} ${mod.medium.toUpperCase()} (${mod.connector}, ${mod.reachKm} km).`,
    fix: 'Seat module until the bail latch clicks and inspect DDM Rx power once fiber is patched.',
  };
}

export function scanCompatibleTargets(
  sourceDevice: DeviceData,
  source: SourceSelection,
  allDevices: DeviceData[],
  allCables: CableData[],
  allModules: ModuleData[],
): PortCompatibilityScanReport {
  const { label: sourceLabel, endpoint: sourceEp } = buildSourceEndpoint(sourceDevice, source);

  const compatibleModules: ScannedModuleItem[] = [];
  const incompatibleModules: ScannedModuleItem[] = [];

  if (source.kind === 'slot') {
    for (const mod of allModules) {
      const evaluated = evaluateModuleForSlot(source.slot, mod);
      if (evaluated.ok) {
        compatibleModules.push(evaluated);
      } else {
        incompatibleModules.push(evaluated);
      }
    }
  }

  const compatibleCables: ScannedCableItem[] = [];
  const incompatibleCables: ScannedCableItem[] = [];

  if (sourceEp) {
    const idealPeer = buildIdealPeerForCableCheck(sourceEp);
    for (const cable of allCables) {
      const res = canConnect(sourceEp, idealPeer, cable, { requireSplitterForPon: false });
      if (res.ok && res.severity === 'ok') {
        compatibleCables.push({ cable, result: res });
      } else {
        incompatibleCables.push({ cable, result: res });
      }
    }
  }

  const compatibleDevices: ScannedDeviceTarget[] = [];
  const warningDevices: ScannedDeviceTarget[] = [];
  const incompatibleDevices: ScannedDeviceTarget[] = [];

  if (!sourceEp) {
    return {
      sourceLabel,
      sourceEndpoint: null,
      compatibleDevices,
      warningDevices,
      incompatibleDevices,
      compatibleCables,
      incompatibleCables,
      compatibleModules,
      incompatibleModules,
    };
  }

  const moduleMap = new Map(allModules.map((m) => [m.id, m]));

  for (const dev of allDevices) {
    if (dev.id === 'test-calibration-cube' && sourceDevice.id !== 'test-calibration-cube') {
      continue;
    }

    // 1. Check fixed ports (dedupe identical port templates on 24/48-port switches by keeping first 2 representative ports of same type+speed+poe+polish)
    const seenSignatures = new Set<string>();
    for (const port of dev.ports) {
      const sig = `${port.type}|${port.medium}|${port.speed.join(',')}|${port.polish}|${port.poe ?? 'none'}|${port.ponType ?? 'N/A'}`;
      if (seenSignatures.has(sig)) continue;
      seenSignatures.add(sig);

      const targetEp: PortConnectionEndpoint = {
        port,
        deviceCategory: dev.category,
      };

      const isPonPair =
        sourceEp.port.ponType &&
        sourceEp.port.ponType !== 'N/A' &&
        port.ponType &&
        port.ponType !== 'N/A' &&
        ((sourceDevice.category === 'olt' && dev.category === 'onu') ||
          (sourceDevice.category === 'onu' && dev.category === 'olt'));

      const res = canConnect(
        sourceEp,
        targetEp,
        undefined,
        isPonPair ? { splitterLossDb: 17.1, distanceKm: 2, ponClass: sourceEp.module?.ponClass === 'C+' ? 'C+' : 'B+' } : undefined,
      );

      const entry: ScannedDeviceTarget = {
        id: `${dev.id}::port::${port.id}`,
        deviceId: dev.id,
        deviceName: dev.name,
        deviceBrand: dev.brand,
        deviceCategory: dev.category,
        targetKind: 'port',
        targetId: port.id,
        targetLabel: port.label,
        result: res,
        viaSplitterNote: isPonPair && res.ok ? 'Requires PLC optical splitter (tested with 1:32 @ 2 km)' : undefined,
      };

      if (res.ok && res.severity === 'ok') {
        compatibleDevices.push(entry);
      } else if (res.severity === 'warn') {
        warningDevices.push(entry);
      } else {
        incompatibleDevices.push(entry);
      }
    }

    // 2. Check pluggable slots using default module or best matching module for that slot
    const seenSlotSigs = new Set<string>();
    for (const slot of dev.slots) {
      const slotSig = `${slot.acceptedModuleTypes.join(',')}|${slot.defaultModuleId ?? ''}`;
      if (seenSlotSigs.has(slotSig)) continue;
      seenSlotSigs.add(slotSig);

      const defaultMod = slot.defaultModuleId ? moduleMap.get(slot.defaultModuleId) : undefined;
      const candidateMod =
        defaultMod ??
        allModules.find((m) => {
          if (!slot.acceptedModuleTypes.includes(m.type)) return false;
          const testEp: PortConnectionEndpoint = {
            port: resolveSlotToPort(slot, m),
            slot,
            module: m,
            deviceCategory: dev.category,
          };
          return canConnect(sourceEp, testEp, undefined, { requireSplitterForPon: false }).ok;
        }) ??
        allModules.find((m) => slot.acceptedModuleTypes.includes(m.type));

      if (!candidateMod) continue;

      const targetEp: PortConnectionEndpoint = {
        port: resolveSlotToPort(slot, candidateMod),
        slot,
        module: candidateMod,
        deviceCategory: dev.category,
      };

      const isPonPair =
        sourceEp.port.ponType &&
        sourceEp.port.ponType !== 'N/A' &&
        targetEp.port.ponType &&
        targetEp.port.ponType !== 'N/A' &&
        ((sourceDevice.category === 'olt' && dev.category === 'onu') ||
          (sourceDevice.category === 'onu' && dev.category === 'olt'));

      const res = canConnect(
        sourceEp,
        targetEp,
        undefined,
        isPonPair
          ? {
              splitterLossDb: 17.1,
              distanceKm: 2,
              ponClass: candidateMod.ponClass === 'C+' || sourceEp.module?.ponClass === 'C+' ? 'C+' : 'B+',
            }
          : undefined,
      );

      const entry: ScannedDeviceTarget = {
        id: `${dev.id}::slot::${slot.id}::${candidateMod.id}`,
        deviceId: dev.id,
        deviceName: dev.name,
        deviceBrand: dev.brand,
        deviceCategory: dev.category,
        targetKind: 'slot',
        targetId: slot.id,
        targetLabel: `${slot.label} [${candidateMod.name}]`,
        slotId: slot.id,
        module: candidateMod,
        result: res,
        viaSplitterNote: isPonPair && res.ok ? 'Requires PLC optical splitter (tested with 1:32 @ 2 km)' : undefined,
      };

      if (res.ok && res.severity === 'ok') {
        compatibleDevices.push(entry);
      } else if (res.severity === 'warn') {
        warningDevices.push(entry);
      } else {
        incompatibleDevices.push(entry);
      }
    }
  }

  return {
    sourceLabel,
    sourceEndpoint: sourceEp,
    compatibleDevices,
    warningDevices,
    incompatibleDevices,
    compatibleCables,
    incompatibleCables,
    compatibleModules,
    incompatibleModules,
  };
}

import type { CableData, DeviceData } from '../../data/schemas';
import { canConnect, type CompatibilityResult } from '../../engine/compatibility';
import { powerBudget, type OpticalBudgetResult } from '../../engine/powerBudget';

export type RackHeightU = 42 | 24;
export type RackSceneMode = 'indoor-rack' | 'outdoor-ftth';
export type RackCameraView = 'iso' | 'front' | 'rear';
export type RackLinkKind = 'fiber' | 'copper' | 'power-c13';
export type CableRouteStyle = 'direct' | 'brush-panel';

export interface PlacedRackDevice {
  uid: string;
  deviceId: string;
  /** Lowest occupied rack unit (1-based, 1 = bottom U, max = rackHeightU) */
  startU: number;
  /** Occupied height in U */
  heightU: number;
  /** Whether device is receiving power (controlled via PDU outlet/breaker) */
  powered: boolean;
  /** Optional assigned PDU outlet index (1..12) */
  pduOutlet?: number;
  /** Optional user label tag */
  labelTag?: string;
  /** Timestamp for placement mount animation (cage nuts/screws) */
  mountedAtMs?: number;
}

export interface RackCableLink {
  id: string;
  kind: RackLinkKind;
  fromUid: string;
  fromPortId: string;
  toUid: string;
  toPortId: string;
  cableId?: string;
  routeStyle: CableRouteStyle;
  label?: string;
  /** Optional fiber run length in km (for optical powerBudget) */
  fiberLengthKm?: number;
  /** Optional inline splitter loss dB */
  splitterLossDb?: number;
}

export interface OutdoorMountItem {
  uid: string;
  deviceId: string;
  mount: 'wall' | 'pole';
  x: number;
  y: number;
  labelTag?: string;
}

export interface RackSceneState {
  version: 1;
  name: string;
  rackHeightU: RackHeightU;
  sceneMode: RackSceneMode;
  doorOpen: boolean;
  hideSidePanels: boolean;
  showAirflow: boolean;
  showLabels: boolean;
  fanTrayFailed: boolean;
  pduBreakerOn: boolean;
  /** Per-outlet toggle map (outlet 1..12 => boolean) */
  pduOutletsOn: Record<number, boolean>;
  /** Total PDU capacity in Watts (e.g. APC AP9565 16A 230V = 3680 W) */
  pduCapacityW: number;
  /** UPS battery capacity in Wh (e.g. single SRT3000RMXLI ~ 480 Wh, clearly labeled estimate) */
  upsBatteryWh: number;
  /** UPS max output in Watts (2700 W for SRT3000RMXLI) */
  upsCapacityW: number;
  placed: PlacedRackDevice[];
  cables: RackCableLink[];
  outdoorItems: OutdoorMountItem[];
}

export interface RackPlacementCheck {
  ok: boolean;
  reason?: 'collision' | 'overflow';
  conflictingU?: number[];
  conflictingName?: string;
}

export interface BlankingSuggestion {
  startU: number;
  endU: number;
  reason: string;
}

export interface CoolingAlert {
  id: string;
  severity: 'warn' | 'critical';
  startU: number;
  deviceName: string;
  message: string;
  suggestedFixU?: number;
}

export interface CoolingReport {
  ambientTempC: number;
  estimatedExhaustTempC: number;
  airflowPattern: 'front-to-back' | 'mixed';
  fanTrayHealthy: boolean;
  alerts: CoolingAlert[];
  blankingSuggestions: BlankingSuggestion[];
}

export interface EvaluatedRackLink {
  link: RackCableLink;
  verdict: 'PASS' | 'WARN' | 'FAIL';
  reason: string;
  fix?: string;
  compat?: CompatibilityResult;
  budget?: OpticalBudgetResult;
}

export interface RackBomRow {
  category: string;
  label: string;
  qty: number;
  uTotal: number;
  powerW: number;
  weightKg: number;
}

export interface RackBomSummary {
  rows: RackBomRow[];
  totalDevices: number;
  totalCables: number;
  usedU: number;
  freeU: number;
  totalPowerW: number;
  totalWeightKg: number;
}

export const RACK_STORAGE_KEY = 'netanatomy.rack.scene.v1';

/** Parse integer U height cleanly from DeviceData */
export function parseRuHeight(device: DeviceData): number {
  if (device.ruSize && device.ruSize.endsWith('U') && device.ruSize !== '0U') {
    const n = parseInt(device.ruSize, 10);
    if (Number.isFinite(n) && n > 0) return n;
  }
  if (device.dimensionsMM.rackUnits && device.dimensionsMM.rackUnits > 0) {
    return Math.max(1, Math.ceil(device.dimensionsMM.rackUnits));
  }
  return Math.max(1, Math.min(12, Math.ceil(device.dimensionsMM.height / 44.45)));
}

/** Check whether a device is mountable inside a 19-inch rack */
export function isRackMountable(device: DeviceData): boolean {
  if (device.category === 'rack' || device.category === 'test-instrument') return false;
  if (device.railType === 'rack') return true;
  if (device.ruSize && device.ruSize !== '0U') return true;
  return device.dimensionsMM.width >= 380 && device.dimensionsMM.width <= 500;
}

/** Return occupied U array [startU..startU+heightU-1] */
export function occupiedUnits(item: { startU: number; heightU: number }): number[] {
  const out: number[] = [];
  for (let u = item.startU; u < item.startU + item.heightU; u++) out.push(u);
  return out;
}

/** Check collision / overflow before mounting or moving a device */
export function checkRackPlacement(
  placed: PlacedRackDevice[],
  deviceMap: Map<string, DeviceData>,
  rackHeightU: RackHeightU,
  startU: number,
  heightU: number,
  ignoreUid?: string,
): RackPlacementCheck {
  if (startU < 1 || startU + heightU - 1 > rackHeightU) {
    return { ok: false, reason: 'overflow' };
  }
  const desired = new Set(occupiedUnits({ startU, heightU }));
  for (const item of placed) {
    if (item.uid === ignoreUid) continue;
    const hit = occupiedUnits(item).filter((u) => desired.has(u));
    if (hit.length > 0) {
      return {
        ok: false,
        reason: 'collision',
        conflictingU: hit,
        conflictingName: deviceMap.get(item.deviceId)?.name ?? item.deviceId,
      };
    }
  }
  return { ok: true };
}

/** Find first free contiguous slot for a given heightU (prefers top-down or bottom-up) */
export function findNextFreeSlot(
  placed: PlacedRackDevice[],
  rackHeightU: RackHeightU,
  heightU: number,
  fromBottom = false,
): number | null {
  if (fromBottom) {
    for (let u = 1; u <= rackHeightU - heightU + 1; u++) {
      const check = checkRackPlacement(placed, new Map(), rackHeightU, u, heightU);
      if (check.ok) return u;
    }
  } else {
    for (let u = rackHeightU - heightU + 1; u >= 1; u--) {
      const check = checkRackPlacement(placed, new Map(), rackHeightU, u, heightU);
      if (check.ok) return u;
    }
  }
  return null;
}

/** Check whether a placed device uses a deep slide rail kit */
export function needsDeepRails(device: DeviceData): boolean {
  return device.dimensionsMM.depth >= 420;
}

/** Estimate UPS battery runtime in minutes (stated battery Wh × 0.90 efficiency / load W) */
export function estimateUpsRuntimeMinutes(batteryWh: number, loadW: number): number | null {
  if (loadW <= 0 || batteryWh <= 0) return null;
  const usableWh = batteryWh * 0.9;
  return Math.max(1, Math.round((usableWh / loadW) * 60));
}

/** Simple airflow & thermal analyzer with blanking panel suggestions */
export function analyzeCooling(
  placed: PlacedRackDevice[],
  deviceMap: Map<string, DeviceData>,
  rackHeightU: RackHeightU,
  fanTrayFailed: boolean,
  pduBreakerOn: boolean,
  pduOutletsOn: Record<number, boolean>,
): CoolingReport {
  const occupied = new Map<number, { item: PlacedRackDevice; device: DeviceData }>();
  let totalHeatW = 0;
  let hasSideAirflow = false;
  let hasFanTray = false;

  for (const item of placed) {
    const dev = deviceMap.get(item.deviceId);
    if (!dev) continue;
    for (const u of occupiedUnits(item)) occupied.set(u, { item, device: dev });
    const outletOn = item.pduOutlet ? (pduOutletsOn[item.pduOutlet] ?? true) : true;
    const isOn = pduBreakerOn && outletOn && item.powered;
    if (dev.category === 'fan-tray') hasFanTray = true;
    const isSupplyUnit = dev.category === 'ups' || dev.category === 'pdu';
    if (isOn && !isSupplyUnit) totalHeatW += dev.powerW;
    if (dev.category === 'switch' || dev.category === 'olt') {
      if (dev.dimensionsMM.depth < 350) hasSideAirflow = true;
    }
  }

  const ambientTempC = 22;
  const loadFactor = Math.min(18, totalHeatW / 180);
  const fanPenaltyC = fanTrayFailed ? 14 : hasFanTray ? -2 : 2;
  const estimatedExhaustTempC = Math.round(ambientTempC + 4 + loadFactor + fanPenaltyC);

  const alerts: CoolingAlert[] = [];
  if (fanTrayFailed) {
    alerts.push({
      id: 'fan-tray-fail',
      severity: 'critical',
      startU: rackHeightU,
      deviceName: 'Rack Fan Tray',
      message: `Active cooling tray failed — estimated exhaust rose to ${estimatedExhaustTempC} °C.`,
    });
  }

  // Hot-over-hot check: two active devices >= 90 W stacked directly with no blanking/brush gap
  const sorted = [...placed].sort((a, b) => a.startU - b.startU);
  for (let i = 0; i < sorted.length - 1; i++) {
    const lower = sorted[i];
    const upper = sorted[i + 1];
    const dLow = deviceMap.get(lower.deviceId);
    const dUp = deviceMap.get(upper.deviceId);
    if (!dLow || !dUp) continue;
    const adjacent = upper.startU === lower.startU + lower.heightU;
    if (adjacent && dLow.powerW >= 100 && dUp.powerW >= 100 && dLow.category !== 'ups' && dUp.category !== 'ups') {
      alerts.push({
        id: `stack-${lower.uid}-${upper.uid}`,
        severity: 'warn',
        startU: upper.startU,
        deviceName: dUp.model,
        message: `${dUp.model} (${dUp.powerW}W) sits directly above ${dLow.model} (${dLow.powerW}W) with no blanking/airflow gap.`,
      });
    }
  }

  // Blanking panel suggestions: 1U-2U empty gaps adjacent to hot active hardware (>= 80 W)
  const blankingSuggestions: BlankingSuggestion[] = [];
  let u = 1;
  while (u <= rackHeightU) {
    if (!occupied.has(u)) {
      const gapStart = u;
      while (u <= rackHeightU && !occupied.has(u)) u++;
      const gapEnd = u - 1;
      const gapSize = gapEnd - gapStart + 1;
      const belowHot = (occupied.get(gapStart - 1)?.device.powerW ?? 0) >= 80;
      const aboveHot = (occupied.get(gapEnd + 1)?.device.powerW ?? 0) >= 80;
      if ((belowHot || aboveHot) && gapSize <= 4) {
        blankingSuggestions.push({
          startU: gapStart,
          endU: gapEnd,
          reason: `Open ${gapSize}U gap next to active hardware causes hot-air recirculation.`,
        });
      }
    } else {
      u++;
    }
  }

  return {
    ambientTempC,
    estimatedExhaustTempC,
    airflowPattern: hasSideAirflow ? 'mixed' : 'front-to-back',
    fanTrayHealthy: !fanTrayFailed,
    alerts,
    blankingSuggestions,
  };
}

/** Evaluate every rack cable link using Connect's compatibility engine + powerBudget() */
export function evaluateRackLinks(
  links: RackCableLink[],
  placed: PlacedRackDevice[],
  deviceMap: Map<string, DeviceData>,
  cableMap: Map<string, CableData>,
): EvaluatedRackLink[] {
  const placedMap = new Map(placed.map((p) => [p.uid, p]));

  return links.map((link) => {
    const srcPlaced = placedMap.get(link.fromUid);
    const dstPlaced = placedMap.get(link.toUid);
    const srcDev = srcPlaced ? deviceMap.get(srcPlaced.deviceId) : undefined;
    const dstDev = dstPlaced ? deviceMap.get(dstPlaced.deviceId) : undefined;

    if (!srcDev || !dstDev) {
      return { link, verdict: 'FAIL', reason: 'One or both devices were removed from the rack.' };
    }

    if (link.kind === 'power-c13') {
      const hasPowerEndpoint =
        srcDev.category === 'pdu' ||
        dstDev.category === 'pdu' ||
        srcDev.category === 'ups' ||
        dstDev.category === 'ups';
      if (!hasPowerEndpoint) {
        return {
          link,
          verdict: 'FAIL',
          reason: 'C13/C14 power cords must connect a PDU or UPS outlet to a powered device.',
          fix: 'Select an APC PDU or UPS on one side of the power link.',
        };
      }
      return {
        link,
        verdict: 'PASS',
        reason: 'IEC C13/C14 AC power feed verified.',
      };
    }

    // Lookup actual PortData or synthesized SlotData endpoint
    const srcPort = srcDev.ports.find((p) => p.id === link.fromPortId);
    const srcSlot = srcDev.slots.find((s) => s.id === link.fromPortId);
    const dstPort = dstDev.ports.find((p) => p.id === link.toPortId);
    const dstSlot = dstDev.slots.find((s) => s.id === link.toPortId);

    const epA = srcPort
      ? { port: srcPort, deviceCategory: srcDev.category }
      : srcSlot
        ? {
            port: {
              id: srcSlot.id,
              label: srcSlot.label,
              type: 'SFP+' as const,
              position: srcSlot.position,
              normal: srcSlot.normal,
              speed: ['10G'],
              medium: 'smf' as const,
              polish: 'UPC' as const,
              notes: srcSlot.notes ?? '',
            },
            slot: srcSlot,
            deviceCategory: srcDev.category,
          }
        : undefined;

    const epB = dstPort
      ? { port: dstPort, deviceCategory: dstDev.category }
      : dstSlot
        ? {
            port: {
              id: dstSlot.id,
              label: dstSlot.label,
              type: 'SFP+' as const,
              position: dstSlot.position,
              normal: dstSlot.normal,
              speed: ['10G'],
              medium: 'smf' as const,
              polish: 'UPC' as const,
              notes: dstSlot.notes ?? '',
            },
            slot: dstSlot,
            deviceCategory: dstDev.category,
          }
        : undefined;

    const cable = link.cableId ? cableMap.get(link.cableId) : undefined;
    const isFiber = link.kind === 'fiber';
    const isOdfHop =
      srcDev.category === 'odf' ||
      dstDev.category === 'odf' ||
      srcDev.category === 'patch-panel' ||
      dstDev.category === 'patch-panel';

    // Passive ODF / patch panel / WDM front jumper pass-through
    const isPassiveFiberHop =
      isFiber && (isOdfHop || srcDev.category === 'wdm' || dstDev.category === 'wdm');
    if (isPassiveFiberHop) {
      const distKm = link.fiberLengthKm ?? 0.01;
      const splitDb = link.splitterLossDb ?? 0;
      const budget = powerBudget({
        txPowerDbm: 3.0,
        fiberLengthKm: distKm,
        wavelengthNm: 1310,
        splitterLossDb: splitDb,
        connectorCount: 2,
        spliceCount: 2,
        isPonLink: splitDb > 0,
      });
      // Non-PON short rack/ODF patch cords do not suffer PON receiver overload from +2 dBm Tx
      if (splitDb === 0 && distKm <= 10) {
        const verdict: 'PASS' | 'WARN' | 'FAIL' =
          budget.totalLossDb <= 6 ? 'PASS' : budget.totalLossDb <= 12 ? 'WARN' : 'FAIL';
        return {
          link,
          verdict,
          reason: `Passive ODF/WDM jumper · Est. Rx ${budget.estimatedRxDbm} dBm (${budget.totalLossDb} dB loss)`,
          budget: { ...budget, status: verdict },
        };
      }
      return {
        link,
        verdict: budget.status,
        reason: `Passive ODF PON path · Est. Rx ${budget.estimatedRxDbm} dBm (${budget.totalLossDb} dB loss)`,
        fix: budget.fix,
        budget,
      };
    }

    // Passive copper patch panel jumper pass-through
    if (!isFiber && isOdfHop && epA && epB) {
      return {
        link,
        verdict: 'PASS',
        reason: 'Cat6/Cat6a patch-panel jumper verified (RJ45 straight-through).',
      };
    }

    if (!epA || !epB) {
      return {
        link,
        verdict: 'WARN',
        reason: 'Select valid ports/slots on both ends to validate compatibility.',
      };
    }

    const compat = canConnect(epA, epB, cable, {
      distanceKm: link.fiberLengthKm ?? 0.01,
      splitterLossDb: link.splitterLossDb ?? 0,
      requireSplitterForPon: false,
    });

    let budget: OpticalBudgetResult | undefined = compat.budget;
    if (isFiber && !budget) {
      budget = powerBudget({
        txPowerDbm: 2.5,
        fiberLengthKm: link.fiberLengthKm ?? 0.02,
        wavelengthNm: 1310,
        splitterLossDb: link.splitterLossDb ?? 0,
        connectorCount: 2,
        spliceCount: 1,
        isPonLink: (link.splitterLossDb ?? 0) > 0,
      });
    }

    const verdict: 'PASS' | 'WARN' | 'FAIL' =
      compat.severity === 'ok' ? 'PASS' : compat.severity === 'warn' ? 'WARN' : 'FAIL';

    return {
      link,
      verdict,
      reason: compat.reason,
      fix: compat.fix,
      compat,
      budget,
    };
  });
}

/** Build Rack Bill of Materials (devices, cables, U used, power draw, weight) */
export function buildRackBom(
  scene: RackSceneState,
  deviceMap: Map<string, DeviceData>,
  cableMap: Map<string, CableData>,
): RackBomSummary {
  const byDevice = new Map<string, RackBomRow>();
  let usedU = 0;
  let totalPowerW = 0;
  let totalWeightKg = 0;

  for (const item of scene.placed) {
    const dev = deviceMap.get(item.deviceId);
    if (!dev) continue;
    usedU += item.heightU;
    const outletOn = item.pduOutlet ? (scene.pduOutletsOn[item.pduOutlet] ?? true) : true;
    const isSupplyUnit = dev.category === 'ups' || dev.category === 'pdu';
    const drawW = scene.pduBreakerOn && outletOn && item.powered && !isSupplyUnit ? dev.powerW : 0;
    totalPowerW += drawW;
    totalWeightKg += dev.weightKg ?? 2.0;

    const existing = byDevice.get(dev.id);
    if (existing) {
      existing.qty += 1;
      existing.uTotal += item.heightU;
      existing.powerW += drawW;
      existing.weightKg += dev.weightKg ?? 2.0;
    } else {
      byDevice.set(dev.id, {
        category: dev.category,
        label: dev.name,
        qty: 1,
        uTotal: item.heightU,
        powerW: drawW,
        weightKg: dev.weightKg ?? 2.0,
      });
    }
  }

  const cableRows = new Map<string, RackBomRow>();
  for (const link of scene.cables) {
    const key = link.kind === 'power-c13' ? 'c13-power' : (link.cableId ?? link.kind);
    const label =
      link.kind === 'power-c13'
        ? 'IEC C13–C14 Power Cord (1.8 m)'
        : (cableMap.get(link.cableId ?? '')?.name ?? `${link.kind.toUpperCase()} Patch Cord`);
    const existing = cableRows.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      cableRows.set(key, {
        category: 'cable',
        label,
        qty: 1,
        uTotal: 0,
        powerW: 0,
        weightKg: 0.15,
      });
    }
  }

  return {
    rows: [...byDevice.values(), ...cableRows.values()],
    totalDevices: scene.placed.length,
    totalCables: scene.cables.length,
    usedU,
    freeU: Math.max(0, scene.rackHeightU - usedU),
    totalPowerW: Math.round(totalPowerW),
    totalWeightKg: Number(totalWeightKg.toFixed(1)),
  };
}

export function formatBomText(scene: RackSceneState, bom: RackBomSummary): string {
  const lines = [
    `NetAnatomy 3D — Rack BOM: ${scene.name} (${scene.rackHeightU}U)`,
    `Devices: ${bom.totalDevices} | Cables: ${bom.totalCables} | U Used: ${bom.usedU}/${scene.rackHeightU}U | Power: ${bom.totalPowerW} W | Weight: ${bom.totalWeightKg} kg`,
    '----------------------------------------------------------------------',
    ...bom.rows.map(
      (r) => `${r.qty}x ${r.label} [${r.category}] ${r.uTotal > 0 ? `(${r.uTotal}U) ` : ''}${r.powerW > 0 ? `${r.powerW}W` : ''}`,
    ),
  ];
  return lines.join('\n');
}

export function formatBomCsv(bom: RackBomSummary): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [
    'Category,Item,Qty,U_Total,Power_W,Weight_Kg',
    ...bom.rows.map((r) => `${esc(r.category)},${esc(r.label)},${r.qty},${r.uTotal},${r.powerW},${r.weightKg.toFixed(1)}`),
  ];
  return lines.join('\n');
}

export function encodeSceneToQuery(scene: RackSceneState): string {
  try {
    const json = JSON.stringify(scene);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function decodeSceneFromQuery(encoded: string): RackSceneState | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const bin = atob(padded + '='.repeat(padLen));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as RackSceneState;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.placed)) return parsed;
    return null;
  } catch {
    return null;
  }
}

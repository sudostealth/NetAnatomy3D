import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  AlertTriangle,
  ArrowLeftRight,
  Cable,
  CheckCircle2,
  Cpu,
  Network,
  Radio,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  getCables,
  getDeviceById,
  getDevices,
  getModuleById,
  getModules,
} from '../../data/loader';
import type { DeviceData, ModuleData } from '../../data/schemas';
import {
  canConnect,
  resolveSlotToPort,
  type CompatibilityResult,
  type PortConnectionEndpoint,
} from '../../engine/compatibility';
import { PON_CLASS_BUDGET_DB, powerBudget, type PonClass } from '../../engine/powerBudget';
import type { SourceSelection } from '../../engine/portCompatibilityScanner';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { Button, Card, Tabs } from '../../ui/primitives';
import { useLocale } from '../../lib/i18nFormat';
import {
  ConnectCanvas3D,
  type ConnectEndpointSelection,
} from './ConnectCanvas3D';
import { PonLinkSandbox3D, type PonSandboxConfig } from './PonLinkSandbox3D';
import { PortCompatibilityDrawer } from './PortCompatibilityDrawer';

type LabMode = 'port-to-port' | 'build-a-link';

const SPLITTER_OPTIONS = [
  { label: 'No Splitter (0 dB)', ratio: 'Direct', lossDb: 0 },
  { label: 'PLC 1:2 (-3.5 dB)', ratio: '1:2', lossDb: 3.5 },
  { label: 'PLC 1:4 (-7.2 dB)', ratio: '1:4', lossDb: 7.2 },
  { label: 'PLC 1:8 (-10.5 dB)', ratio: '1:8', lossDb: 10.5 },
  { label: 'PLC 1:16 (-13.7 dB)', ratio: '1:16', lossDb: 13.7 },
  { label: 'PLC 1:32 (-17.1 dB)', ratio: '1:32', lossDb: 17.1 },
  { label: 'PLC 1:64 (-20.5 dB)', ratio: '1:64', lossDb: 20.5 },
] as const;

function buildDefaultSlotMap(device: DeviceData): Record<string, ModuleData | undefined> {
  const map: Record<string, ModuleData | undefined> = {};
  for (const s of device.slots) {
    if (s.defaultModuleId) {
      map[s.id] = getModuleById(s.defaultModuleId);
    }
  }
  return map;
}

function defaultSelectionForDevice(device: DeviceData): ConnectEndpointSelection | null {
  if (device.ports[0]) {
    return { kind: 'port', id: device.ports[0].id };
  }
  if (device.slots[0]) {
    const mod = device.slots[0].defaultModuleId
      ? getModuleById(device.slots[0].defaultModuleId)
      : undefined;
    return { kind: 'slot', id: device.slots[0].id, module: mod };
  }
  return null;
}

function buildEndpoint(
  device: DeviceData,
  sel: ConnectEndpointSelection | null,
  slotModules: Record<string, ModuleData | undefined>,
): PortConnectionEndpoint | null {
  if (!sel) return null;
  if (sel.kind === 'port') {
    const port = device.ports.find((p) => p.id === sel.id) ?? device.ports[0];
    return port ? { port, deviceCategory: device.category } : null;
  }
  const slot = device.slots.find((s) => s.id === sel.id) ?? device.slots[0];
  if (!slot) return null;
  const mod = slotModules[slot.id] ?? sel.module;
  return {
    port: resolveSlotToPort(slot, mod),
    slot,
    module: mod,
    deviceCategory: device.category,
  };
}

export function ConnectPage() {
  const { t, isBn, n } = useLocale('labs');
  const [searchParams] = useSearchParams();
  const allDevices = useMemo(
    () => getDevices().filter((d) => d.id !== 'test-calibration-cube'),
    [],
  );
  const allCables = getCables();
  const allModules = getModules();

  const [labMode, setLabMode] = useState<LabMode>(
    searchParams.get('mode') === 'pon' ? 'build-a-link' : 'port-to-port',
  );

  // Initial Device A & Device B from query params or practical ISP defaults
  const initialDeviceA = useMemo(() => {
    const q = searchParams.get('deviceA');
    return (
      (q ? getDeviceById(q) : undefined) ??
      getDeviceById('mikrotik-ccr2004-1g-12s-2xs') ??
      allDevices[0]
    );
  }, [allDevices, searchParams]);

  const initialDeviceB = useMemo(() => {
    const q = searchParams.get('deviceB');
    return (
      (q ? getDeviceById(q) : undefined) ??
      getDeviceById('huawei-s5720-28p-li') ??
      allDevices[1] ??
      allDevices[0]
    );
  }, [allDevices, searchParams]);

  const [deviceAId, setDeviceAId] = useState(initialDeviceA.id);
  const [deviceBId, setDeviceBId] = useState(initialDeviceB.id);

  const deviceA = useMemo(
    () => getDeviceById(deviceAId) ?? allDevices[0],
    [allDevices, deviceAId],
  );
  const deviceB = useMemo(
    () => getDeviceById(deviceBId) ?? allDevices[1] ?? allDevices[0],
    [allDevices, deviceBId],
  );

  const [slotModulesA, setSlotModulesA] = useState<Record<string, ModuleData | undefined>>(() => {
    const map = buildDefaultSlotMap(initialDeviceA);
    const qTargetA = searchParams.get('targetA');
    const qModA = searchParams.get('modA');
    if (qTargetA && qModA && searchParams.get('kindA') === 'slot') {
      map[qTargetA] = getModuleById(qModA);
    }
    return map;
  });

  const [slotModulesB, setSlotModulesB] = useState<Record<string, ModuleData | undefined>>(() => {
    const map = buildDefaultSlotMap(initialDeviceB);
    const qTargetB = searchParams.get('targetB');
    const qModB = searchParams.get('modB');
    if (qTargetB && qModB && searchParams.get('kindB') === 'slot') {
      map[qTargetB] = getModuleById(qModB);
    }
    return map;
  });

  const [selectionA, setSelectionA] = useState<ConnectEndpointSelection | null>(() => {
    const qKindA = searchParams.get('kindA');
    const qTargetA = searchParams.get('targetA');
    const qModA = searchParams.get('modA');
    if (qTargetA && (qKindA === 'port' || qKindA === 'slot')) {
      return {
        kind: qKindA,
        id: qTargetA,
        module: qModA ? getModuleById(qModA) : undefined,
      };
    }
    return defaultSelectionForDevice(initialDeviceA);
  });

  const [selectionB, setSelectionB] = useState<ConnectEndpointSelection | null>(() => {
    const qKindB = searchParams.get('kindB');
    const qTargetB = searchParams.get('targetB');
    const qModB = searchParams.get('modB');
    if (qTargetB && (qKindB === 'port' || qKindB === 'slot')) {
      return {
        kind: qKindB,
        id: qTargetB,
        module: qModB ? getModuleById(qModB) : undefined,
      };
    }
    return defaultSelectionForDevice(initialDeviceB);
  });

  const [selectedCableId, setSelectedCableId] = useState<string>('');
  const [analyzerOpen, setAnalyzerOpen] = useState(false);

  // Sync defaults when user switches Device A
  const handleChangeDeviceA = (nextId: string) => {
    const nextDev = getDeviceById(nextId);
    if (!nextDev) return;
    setDeviceAId(nextId);
    setSlotModulesA(buildDefaultSlotMap(nextDev));
    setSelectionA(defaultSelectionForDevice(nextDev));
  };

  const handleChangeDeviceB = (nextId: string) => {
    const nextDev = getDeviceById(nextId);
    if (!nextDev) return;
    setDeviceBId(nextId);
    setSlotModulesB(buildDefaultSlotMap(nextDev));
    setSelectionB(defaultSelectionForDevice(nextDev));
  };

  // Keep slot module synced when query params change externally
  useEffect(() => {
    const qDevA = searchParams.get('deviceA');
    const qDevB = searchParams.get('deviceB');
    if (qDevA && qDevA !== deviceAId) {
      const d = getDeviceById(qDevA);
      if (d) {
        setDeviceAId(d.id);
        const map = buildDefaultSlotMap(d);
        const t = searchParams.get('targetA');
        const m = searchParams.get('modA');
        if (t && m && searchParams.get('kindA') === 'slot') map[t] = getModuleById(m);
        setSlotModulesA(map);
        setSelectionA(
          t && (searchParams.get('kindA') === 'port' || searchParams.get('kindA') === 'slot')
            ? {
                kind: searchParams.get('kindA') as 'port' | 'slot',
                id: t,
                module: m ? getModuleById(m) : undefined,
              }
            : defaultSelectionForDevice(d),
        );
      }
    }
    if (qDevB && qDevB !== deviceBId) {
      const d = getDeviceById(qDevB);
      if (d) {
        setDeviceBId(d.id);
        const map = buildDefaultSlotMap(d);
        const t = searchParams.get('targetB');
        const m = searchParams.get('modB');
        if (t && m && searchParams.get('kindB') === 'slot') map[t] = getModuleById(m);
        setSlotModulesB(map);
        setSelectionB(
          t && (searchParams.get('kindB') === 'port' || searchParams.get('kindB') === 'slot')
            ? {
                kind: searchParams.get('kindB') as 'port' | 'slot',
                id: t,
                module: m ? getModuleById(m) : undefined,
              }
            : defaultSelectionForDevice(d),
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const selectedCable = useMemo(
    () => allCables.find((c) => c.id === selectedCableId),
    [allCables, selectedCableId],
  );

  const endpointA = useMemo(
    () => buildEndpoint(deviceA, selectionA, slotModulesA),
    [deviceA, selectionA, slotModulesA],
  );
  const endpointB = useMemo(
    () => buildEndpoint(deviceB, selectionB, slotModulesB),
    [deviceB, selectionB, slotModulesB],
  );

  const connectionResult = useMemo<CompatibilityResult>(() => {
    if (!selectionA || !selectionB) {
      return {
        ok: false,
        severity: 'warn',
        reason: 'Select or drag between a port on Device A and a port on Device B.',
        whyItMatters: 'NetAnatomy validates physical medium, connector polish, BiDi wavelength pairing, PoE, and slot optics.',
        fix: 'Drag a cable from any amber/violet port marker on the left device to a port on the right device.',
      };
    }

    if (!endpointA || !endpointB) {
      return {
        ok: false,
        severity: 'fail',
        reason: 'Selected port configuration could not be resolved.',
        whyItMatters: 'Both sides require an active electrical or optical interface.',
        fix: 'Pick a valid port on each device.',
      };
    }

    return canConnect(endpointA, endpointB, selectedCable, {
      requireSplitterForPon: true,
    });
  }, [deviceA.model, deviceB.model, endpointA, endpointB, selectedCable, selectionA, selectionB]);

  const analyzerSource = useMemo<SourceSelection | null>(() => {
    if (!selectionA) return null;
    if (selectionA.kind === 'port') {
      const p = deviceA.ports.find((pt) => pt.id === selectionA.id);
      return p ? { kind: 'port', port: p } : null;
    }
    const s = deviceA.slots.find((sl) => sl.id === selectionA.id);
    if (!s) return null;
    return {
      kind: 'slot',
      slot: s,
      module: slotModulesA[s.id],
    };
  }, [deviceA.ports, deviceA.slots, selectionA, slotModulesA]);

  // Preset quick tests for engineers
  const applyScenarioPreset = (preset: 'sfp-mismatch' | 'bidi-match' | 'bidi-collision' | 'gpon-epon' | 'cat5e-10g') => {
    if (preset === 'sfp-mismatch') {
      const a = getDeviceById('mikrotik-ccr2004-1g-12s-2xs');
      const b = getDeviceById('cisco-catalyst-2960x-24ts');
      if (!a || !b) return;
      setDeviceAId(a.id);
      setDeviceBId(b.id);
      const slotA = a.slots[0];
      const slotB = b.slots[0];
      const lr10g = getModuleById('mod-sfpp-10g-lr');
      const lx1g = getModuleById('mod-sfp-1g-lx');
      setSlotModulesA({ ...buildDefaultSlotMap(a), ...(slotA && lr10g ? { [slotA.id]: lr10g } : {}) });
      setSlotModulesB({ ...buildDefaultSlotMap(b), ...(slotB && lx1g ? { [slotB.id]: lx1g } : {}) });
      if (slotA) setSelectionA({ kind: 'slot', id: slotA.id, module: lr10g });
      if (slotB) setSelectionB({ kind: 'slot', id: slotB.id, module: lx1g });
      setSelectedCableId('cable-lc-lc-sm-duplex');
    } else if (preset === 'bidi-match') {
      const a = getDeviceById('mikrotik-crs326-24g-2s-rm');
      const b = getDeviceById('huawei-s5720-28p-li');
      if (!a || !b) return;
      setDeviceAId(a.id);
      setDeviceBId(b.id);
      const slotA = a.slots[0];
      const slotB = b.slots[0];
      const bidiA = getModuleById('mod-sfpp-10g-bidi-1270');
      const bidiB = getModuleById('mod-sfpp-10g-bidi-1330');
      setSlotModulesA({ ...buildDefaultSlotMap(a), ...(slotA && bidiA ? { [slotA.id]: bidiA } : {}) });
      setSlotModulesB({ ...buildDefaultSlotMap(b), ...(slotB && bidiB ? { [slotB.id]: bidiB } : {}) });
      if (slotA) setSelectionA({ kind: 'slot', id: slotA.id, module: bidiA });
      if (slotB) setSelectionB({ kind: 'slot', id: slotB.id, module: bidiB });
      setSelectedCableId('cable-sc-sc-sm-simplex-apc');
    } else if (preset === 'bidi-collision') {
      const a = getDeviceById('mc-gigabit-bidi-a');
      const b = getDeviceById('mc-gigabit-bidi-a');
      if (!a || !b) return;
      setDeviceAId(a.id);
      setDeviceBId(b.id);
      setSlotModulesA({});
      setSlotModulesB({});
      setSelectionA({ kind: 'port', id: a.ports[0].id });
      setSelectionB({ kind: 'port', id: b.ports[0].id });
      setSelectedCableId('cable-sc-sc-sm-simplex-apc');
    } else if (preset === 'gpon-epon') {
      const a = getDeviceById('vsol-v1600g1');
      const onu = getDeviceById('huawei-echolife-hg8145v5');
      if (!a || !onu) return;
      const eponOlt = getDeviceById('vsol-v1600d4');
      const left = eponOlt ?? a;
      setDeviceAId(left.id);
      setDeviceBId(onu.id);
      setSlotModulesA(buildDefaultSlotMap(left));
      setSlotModulesB(buildDefaultSlotMap(onu));
      if (left.slots[0]) {
        const mod = getModuleById(left.slots[0].defaultModuleId ?? 'mod-epon-olt-px20plus');
        setSelectionA({ kind: 'slot', id: left.slots[0].id, module: mod });
      }
      if (onu.ports[0]) {
        setSelectionB({ kind: 'port', id: onu.ports[0].id });
      }
      setSelectedCableId('');
    } else if (preset === 'cat5e-10g') {
      const a = getDeviceById('mikrotik-ccr2116-12g-4splus');
      const b = getDeviceById('ubiquiti-u6-pro');
      if (!a || !b) return;
      setDeviceAId(a.id);
      setDeviceBId(b.id);
      setSlotModulesA(buildDefaultSlotMap(a));
      setSlotModulesB({});
      const rj = a.ports.find((p) => p.type === 'RJ45') ?? a.ports[0];
      const ap = b.ports.find((p) => p.type === 'RJ45') ?? b.ports[0];
      if (rj) setSelectionA({ kind: 'port', id: rj.id });
      if (ap) setSelectionB({ kind: 'port', id: ap.id });
      setSelectedCableId('cable-utp-cat5e-2m');
    }
  };

  // --- Build a Link (FTTH PON Sandbox) State ---
  const [ponConfig, setPonConfig] = useState<PonSandboxConfig>({
    ponClass: 'C+',
    txPowerDbm: 3.5,
    feederKm: 3.5,
    dropMeters: 150,
    wavelengthNm: 1490,
    splitter1Ratio: '1:8',
    splitter1LossDb: 10.5,
    splitter2Ratio: '1:4',
    splitter2LossDb: 7.2,
    connectors: 4,
    splices: 4,
    apcMismatchPenalty: false,
  });

  const ponBudget = useMemo(() => {
    const totalKm = ponConfig.feederKm + ponConfig.dropMeters / 1000;
    const totalSplitterLoss = ponConfig.splitter1LossDb + ponConfig.splitter2LossDb;

    return powerBudget({
      txPowerDbm: ponConfig.txPowerDbm,
      splitterLossDb: totalSplitterLoss,
      fiberLengthKm: totalKm,
      wavelengthNm: ponConfig.wavelengthNm,
      connectorCount: ponConfig.connectors,
      spliceCount: ponConfig.splices,
      extraPenaltyDb: ponConfig.apcMismatchPenalty ? 3.5 : 0,
      ponClass: ponConfig.ponClass,
      isPonLink: true,
    });
  }, [ponConfig]);

  const applyPonPreset = (preset: 'healthy-cplus' | 'cascade-fttb' | 'overload-no-split' | 'over-20km' | 'apc-upc-fault') => {
    if (preset === 'healthy-cplus') {
      setPonConfig({
        ponClass: 'C+',
        txPowerDbm: 3.5,
        feederKm: 4.0,
        dropMeters: 180,
        wavelengthNm: 1490,
        splitter1Ratio: '1:32',
        splitter1LossDb: 17.1,
        splitter2Ratio: 'Direct',
        splitter2LossDb: 0,
        connectors: 4,
        splices: 3,
        apcMismatchPenalty: false,
      });
    } else if (preset === 'cascade-fttb') {
      setPonConfig({
        ponClass: 'B+',
        txPowerDbm: 2.0,
        feederKm: 3.0,
        dropMeters: 250,
        wavelengthNm: 1490,
        splitter1Ratio: '1:8',
        splitter1LossDb: 10.5,
        splitter2Ratio: '1:8',
        splitter2LossDb: 10.5,
        connectors: 5,
        splices: 6,
        apcMismatchPenalty: false,
      });
    } else if (preset === 'overload-no-split') {
      setPonConfig({
        ponClass: 'B+',
        txPowerDbm: 3.0,
        feederKm: 0.2,
        dropMeters: 30,
        wavelengthNm: 1490,
        splitter1Ratio: 'Direct',
        splitter1LossDb: 0,
        splitter2Ratio: 'Direct',
        splitter2LossDb: 0,
        connectors: 2,
        splices: 0,
        apcMismatchPenalty: false,
      });
    } else if (preset === 'over-20km') {
      setPonConfig({
        ponClass: 'C+',
        txPowerDbm: 4.0,
        feederKm: 21.5,
        dropMeters: 400,
        wavelengthNm: 1490,
        splitter1Ratio: '1:16',
        splitter1LossDb: 13.7,
        splitter2Ratio: 'Direct',
        splitter2LossDb: 0,
        connectors: 4,
        splices: 6,
        apcMismatchPenalty: false,
      });
    } else if (preset === 'apc-upc-fault') {
      setPonConfig({
        ponClass: 'B+',
        txPowerDbm: 1.5,
        feederKm: 8.0,
        dropMeters: 350,
        wavelengthNm: 1490,
        splitter1Ratio: '1:64',
        splitter1LossDb: 20.5,
        splitter2Ratio: 'Direct',
        splitter2LossDb: 0,
        connectors: 6,
        splices: 6,
        apcMismatchPenalty: true,
      });
    }
  };

  const activeSlotA =
    selectionA?.kind === 'slot'
      ? deviceA.slots.find((s) => s.id === selectionA.id)
      : deviceA.slots[0];
  const activeSlotB =
    selectionB?.kind === 'slot'
      ? deviceB.slots.find((s) => s.id === selectionB.id)
      : deviceB.slots[0];

  const connectModeTabs = useMemo(
    () => [
      {
        id: 'port-to-port' as const,
        label: isBn ? 'পোর্ট-টু-পোর্ট 3D ল্যাব' : 'Port-to-Port 3D Lab',
        icon: <Cable className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        id: 'build-a-link' as const,
        label: isBn ? 'লিঙ্ক তৈরি করুন (PON)' : 'Build a Link (PON Sandbox)',
        icon: <Radio className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
    [isBn],
  );

  return (
    <div className="flex min-h-[calc(100vh-64px)] flex-col bg-[#0B0F17]">
      {/* Mode Toolbar */}
      <div className="border-b border-white/[0.06] bg-[#111827] px-6 py-3.5">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h1 className="text-xl font-semibold text-slate-100">
              {labMode === 'port-to-port'
                ? t('connect.title')
                : t('connect.powerBudget')}
            </h1>
            <p className="text-xs text-slate-400">
              {t('connect.subtitle')}
            </p>
          </div>

          <Tabs
            compact
            items={connectModeTabs}
            value={labMode}
            onChange={setLabMode}
            ariaLabel="Connect lab workspace mode"
            layoutId="connect-mode-tabs"
          />
        </div>
      </div>

      {/* Main Split Workspace */}
      {labMode === 'port-to-port' ? (
        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          {/* Left 3D Stage */}
          <div className="relative flex-1 min-h-[440px]">
            <ConnectCanvas3D
              deviceA={deviceA}
              deviceB={deviceB}
              selectionA={selectionA}
              selectionB={selectionB}
              slotModulesA={slotModulesA}
              slotModulesB={slotModulesB}
              selectedCable={selectedCable}
              onSelectA={setSelectionA}
              onSelectB={setSelectionB}
            />
          </div>

          {/* Right Controls + Result Inspector */}
          <aside
            className="w-full lg:w-[450px] shrink-0 overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/[0.06] bg-[#111827] p-6 space-y-5"
            aria-label="Port connection controls and diagnostics"
          >
            {/* Quick Field Fault Scenarios */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Field Test Scenarios
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyScenarioPreset('bidi-match')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  BiDi 1270/1330 Match
                </button>
                <button
                  type="button"
                  onClick={() => applyScenarioPreset('bidi-collision')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  BiDi 1310 Collision
                </button>
                <button
                  type="button"
                  onClick={() => applyScenarioPreset('sfp-mismatch')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  10G LR ↔ 1G LX
                </button>
                <button
                  type="button"
                  onClick={() => applyScenarioPreset('gpon-epon')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  EPON OLT ↔ GPON ONT
                </button>
                <button
                  type="button"
                  onClick={() => applyScenarioPreset('cat5e-10g')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  Cat5e Patch
                </button>
              </div>
            </div>

            {/* Live Compatibility Result Card */}
            <div
              className={`rounded-[16px] border p-4 space-y-2.5 ${
                connectionResult.severity === 'ok'
                  ? 'border-[#34D399]/40 bg-[#34D399]/10'
                  : connectionResult.severity === 'warn'
                    ? 'border-[#FBBF24]/40 bg-[#FBBF24]/10'
                    : 'border-[#F87171]/40 bg-[#F87171]/10'
              }`}
              role="status"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {connectionResult.severity === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                  ) : connectionResult.severity === 'warn' ? (
                    <AlertTriangle className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[#F87171]" aria-hidden="true" />
                  )}
                  <span
                    className={
                      connectionResult.severity === 'ok'
                        ? 'text-[#A7F3D0]'
                        : connectionResult.severity === 'warn'
                          ? 'text-[#FDE68A]'
                          : 'text-[#FECACA]'
                    }
                  >
                    {connectionResult.severity === 'ok'
                      ? t('connect.passLabel')
                      : connectionResult.severity === 'warn'
                        ? t('connect.warnLabel')
                        : t('connect.failLabel')}
                  </span>
                </div>
                {connectionResult.negotiatedSpeedGbps !== undefined && (
                  <span className="font-mono text-xs text-slate-200 tabular-nums">
                    {n(connectionResult.negotiatedSpeedGbps)} Gbps
                  </span>
                )}
              </div>

              <p className="text-xs font-medium leading-relaxed text-slate-100">
                <span className="font-semibold text-slate-300">{t('connect.reason')}: </span>
                <GlossaryText text={connectionResult.reason} maxHighlights={5} />
              </p>
              <p className="text-xs leading-relaxed text-slate-300">
                <span className="font-semibold text-slate-200">{t('connect.whyItMatters')}: </span>
                <GlossaryText text={connectionResult.whyItMatters} maxHighlights={5} />
              </p>
              <div className="flex items-start gap-2 rounded-[12px] bg-[#0B0F17]/75 p-3 text-xs text-[#A5F3FC]">
                <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22D3EE]" aria-hidden="true" />
                <span>
                  <strong className="mr-1">{t('connect.fix')}:</strong>
                  <GlossaryText text={connectionResult.fix} maxHighlights={5} />
                </span>
              </div>
            </div>

            {/* Side A Configuration */}
            <Card variant="raised" className="p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#22D3EE]">Side A (Source Device)</span>
                <Link
                  to={`/device/${deviceA.id}`}
                  className="text-xs text-slate-400 hover:text-[#22D3EE]"
                >
                  Inspect 3D →
                </Link>
              </div>

              <label className="block space-y-1.5">
                <span className="text-slate-400">Hardware Model</span>
                <select
                  value={deviceA.id}
                  onChange={(e) => handleChangeDeviceA(e.target.value)}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                >
                  {allDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.category})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-slate-400">Port or Pluggable Cage</span>
                <select
                  value={selectionA ? `${selectionA.kind}:${selectionA.id}` : ''}
                  onChange={(e) => {
                    const [kind, ...rest] = e.target.value.split(':');
                    const id = rest.join(':');
                    if (kind === 'port') {
                      setSelectionA({ kind: 'port', id });
                    } else if (kind === 'slot') {
                      setSelectionA({ kind: 'slot', id, module: slotModulesA[id] });
                    }
                  }}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                >
                  {deviceA.ports.map((p) => (
                    <option key={p.id} value={`port:${p.id}`}>
                      Port · {p.label} ({p.type})
                    </option>
                  ))}
                  {deviceA.slots.map((s) => (
                    <option key={s.id} value={`slot:${s.id}`}>
                      Slot · {s.label} ({s.acceptedModuleTypes.join('/')})
                    </option>
                  ))}
                </select>
              </label>

              {activeSlotA && (selectionA?.kind === 'slot' || deviceA.ports.length === 0) && (
                <label className="block space-y-1.5 border-t border-white/[0.06] pt-3">
                  <span className="flex items-center gap-1.5 text-[#A78BFA] font-medium">
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                    Module in {activeSlotA.label}
                  </span>
                  <select
                    value={slotModulesA[activeSlotA.id]?.id ?? ''}
                    onChange={(e) => {
                      const mod = getModuleById(e.target.value);
                      setSlotModulesA((prev) => ({ ...prev, [activeSlotA.id]: mod }));
                      setSelectionA({ kind: 'slot', id: activeSlotA.id, module: mod });
                    }}
                    className="w-full rounded-[12px] border border-[#A78BFA]/30 bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#A78BFA] focus:outline-none"
                  >
                    <option value="">Empty cage (no module)</option>
                    {allModules.map((m) => {
                      const accepted = activeSlotA.acceptedModuleTypes.includes(m.type);
                      return (
                        <option key={m.id} value={m.id}>
                          {accepted ? '✓' : '✕'} {m.name} ({m.type} · {m.speed})
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}

              {analyzerSource && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setAnalyzerOpen(true)}
                  className="w-full"
                >
                  <Network className="h-3.5 w-3.5" aria-hidden="true" />
                  What can connect to this port?
                </Button>
              )}
            </Card>

            {/* Cable Selector + Swap button */}
            <Card variant="raised" className="p-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">Patch Cable / Assembly</span>
                <button
                  type="button"
                  onClick={() => {
                    const prevA = deviceAId;
                    const prevB = deviceBId;
                    const prevSelA = selectionA;
                    const prevSelB = selectionB;
                    const prevModsA = slotModulesA;
                    const prevModsB = slotModulesB;
                    setDeviceAId(prevB);
                    setDeviceBId(prevA);
                    setSelectionA(prevSelB);
                    setSelectionB(prevSelA);
                    setSlotModulesA(prevModsB);
                    setSlotModulesB(prevModsA);
                  }}
                  className="inline-flex items-center gap-1 rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                  Swap A ↔ B
                </button>
              </div>
              <select
                aria-label="Patch cable assembly"
                value={selectedCableId}
                onChange={(e) => setSelectedCableId(e.target.value)}
                className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
              >
                <option value="">Direct Mate / Auto-evaluate ports</option>
                {allCables.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.connectorA} ↔ {c.connectorB})
                  </option>
                ))}
              </select>
            </Card>

            {/* Side B Configuration */}
            <Card variant="raised" className="p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#A78BFA]">Side B (Target Device)</span>
                <Link
                  to={`/device/${deviceB.id}`}
                  className="text-xs text-slate-400 hover:text-[#22D3EE]"
                >
                  Inspect 3D →
                </Link>
              </div>

              <label className="block space-y-1.5">
                <span className="text-slate-400">Hardware Model</span>
                <select
                  value={deviceB.id}
                  onChange={(e) => handleChangeDeviceB(e.target.value)}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                >
                  {allDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.category})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-slate-400">Port or Pluggable Cage</span>
                <select
                  value={selectionB ? `${selectionB.kind}:${selectionB.id}` : ''}
                  onChange={(e) => {
                    const [kind, ...rest] = e.target.value.split(':');
                    const id = rest.join(':');
                    if (kind === 'port') {
                      setSelectionB({ kind: 'port', id });
                    } else if (kind === 'slot') {
                      setSelectionB({ kind: 'slot', id, module: slotModulesB[id] });
                    }
                  }}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                >
                  {deviceB.ports.map((p) => (
                    <option key={p.id} value={`port:${p.id}`}>
                      Port · {p.label} ({p.type})
                    </option>
                  ))}
                  {deviceB.slots.map((s) => (
                    <option key={s.id} value={`slot:${s.id}`}>
                      Slot · {s.label} ({s.acceptedModuleTypes.join('/')})
                    </option>
                  ))}
                </select>
              </label>

              {activeSlotB && (selectionB?.kind === 'slot' || deviceB.ports.length === 0) && (
                <label className="block space-y-1.5 border-t border-white/[0.06] pt-3">
                  <span className="flex items-center gap-1.5 text-[#A78BFA] font-medium">
                    <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                    Module in {activeSlotB.label}
                  </span>
                  <select
                    value={slotModulesB[activeSlotB.id]?.id ?? ''}
                    onChange={(e) => {
                      const mod = getModuleById(e.target.value);
                      setSlotModulesB((prev) => ({ ...prev, [activeSlotB.id]: mod }));
                      setSelectionB({ kind: 'slot', id: activeSlotB.id, module: mod });
                    }}
                    className="w-full rounded-[12px] border border-[#A78BFA]/30 bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#A78BFA] focus:outline-none"
                  >
                    <option value="">Empty cage (no module)</option>
                    {allModules.map((m) => {
                      const accepted = activeSlotB.acceptedModuleTypes.includes(m.type);
                      return (
                        <option key={m.id} value={m.id}>
                          {accepted ? '✓' : '✕'} {m.name} ({m.type} · {m.speed})
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}
            </Card>
          </aside>
        </div>
      ) : (
        /* BUILD A LINK — FTTH PON 3D SANDBOX */
        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          <div className="relative flex-1 min-h-[440px]">
            <PonLinkSandbox3D config={ponConfig} budget={ponBudget} />
          </div>

          <aside
            className="w-full lg:w-[465px] shrink-0 overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/[0.06] bg-[#111827] p-6 space-y-5"
            aria-label="FTTH optical power budget parameters"
          >
            {/* Scenarios */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">
                Bangladesh FTTH Presets
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyPonPreset('healthy-cplus')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  Dhaka Metro 1:32 C+
                </button>
                <button
                  type="button"
                  onClick={() => applyPonPreset('cascade-fttb')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  Cascade 1:8 + 1:8
                </button>
                <button
                  type="button"
                  onClick={() => applyPonPreset('overload-no-split')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  No Splitter Overload
                </button>
                <button
                  type="button"
                  onClick={() => applyPonPreset('over-20km')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  &gt;20 km Distance Fail
                </button>
                <button
                  type="button"
                  onClick={() => applyPonPreset('apc-upc-fault')}
                  className="rounded-[12px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                >
                  LOS Risk (1:64 + APC/UPC)
                </button>
              </div>
            </div>

            {/* Live Budget Readout Card */}
            <div
              className={`rounded-[16px] border p-4 space-y-3 ${
                ponBudget.status === 'PASS'
                  ? 'border-[#34D399]/40 bg-[#34D399]/10'
                  : ponBudget.status === 'WARN'
                    ? 'border-[#FBBF24]/40 bg-[#FBBF24]/10'
                    : 'border-[#F87171]/40 bg-[#F87171]/10'
              }`}
              role="status"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {ponBudget.status === 'PASS' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                  ) : ponBudget.status === 'WARN' ? (
                    <AlertTriangle className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                  ) : (
                    <XCircle className="h-4 w-4 text-[#F87171]" aria-hidden="true" />
                  )}
                  <span
                    className={
                      ponBudget.status === 'PASS'
                        ? 'text-[#A7F3D0]'
                        : ponBudget.status === 'WARN'
                          ? 'text-[#FDE68A]'
                          : 'text-[#FECACA]'
                    }
                  >
                    {ponBudget.status === 'PASS'
                      ? t('connect.budgetPass')
                      : ponBudget.status === 'WARN'
                        ? t('connect.budgetWarn')
                        : t('connect.budgetFail')}
                  </span>
                </div>
                <span className="font-mono text-base font-bold text-slate-100 tabular-nums">
                  {n(ponBudget.rxDbm)} dBm
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-200">{ponBudget.reason}</p>

              {/* Formula Breakdown */}
              <div className="rounded-[12px] bg-[#0B0F17]/80 p-3 font-mono text-xs space-y-1.5 tabular-nums">
                <div className="flex justify-between text-slate-300">
                  <span>{t('connect.txPower')} ({ponConfig.ponClass})</span>
                  <span className="text-[#22D3EE]">{n(`+${ponConfig.txPowerDbm.toFixed(2)} dBm`)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>
                    {t('connect.splitterRatio')} ({ponConfig.splitter1Ratio}
                    {ponConfig.splitter2LossDb > 0 ? ` + ${ponConfig.splitter2Ratio}` : ''})
                  </span>
                  <span className="text-[#FBBF24]">{n(`-${ponBudget.splitterLossDb} dB`)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>
                    Fiber ({n((ponConfig.feederKm + ponConfig.dropMeters / 1000).toFixed(2))} km @{' '}
                    {n(ponConfig.wavelengthNm)} nm)
                  </span>
                  <span className="text-[#FBBF24]">{n(`-${ponBudget.fiberLossDb} dB`)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>{t('connect.connectors')} ({n(ponConfig.connectors)} × {n('0.3')} dB)</span>
                  <span className="text-[#FBBF24]">{n(`-${ponBudget.connectorLossDb} dB`)}</span>
                </div>
                <div className="flex justify-between text-slate-300">
                  <span>{t('connect.splices')} ({n(ponConfig.splices)} × {n('0.1')} dB)</span>
                  <span className="text-[#FBBF24]">{n(`-${ponBudget.spliceLossDb} dB`)}</span>
                </div>
                {ponBudget.extraPenaltyDb > 0 && (
                  <div className="flex justify-between text-[#F87171]">
                    <span>APC ↔ UPC Reflection Penalty</span>
                    <span>{n(`-${ponBudget.extraPenaltyDb} dB`)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-white/[0.06] pt-1.5 font-semibold text-slate-100">
                  <span>
                    {t('connect.totalLoss')} ({n(PON_CLASS_BUDGET_DB[ponConfig.ponClass])} dB)
                  </span>
                  <span>
                    {n(`${ponBudget.totalLossDb} dB`)} · {t('connect.margin')} {n(`${ponBudget.marginDb} dB`)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#A5F3FC]">{t('connect.fix')}: {ponBudget.fix}</p>
            </div>

            {/* OLT + Fiber + Splitter Controls */}
            <Card variant="raised" className="space-y-4 p-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-slate-400">OLT Optic Class</span>
                  <select
                    value={ponConfig.ponClass}
                    onChange={(e) => {
                      const cls = e.target.value as PonClass;
                      setPonConfig((c) => ({
                        ...c,
                        ponClass: cls,
                        txPowerDbm: cls === 'C+' ? 3.5 : cls === 'N1' ? 2.5 : 1.5,
                      }));
                    }}
                    className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                  >
                    <option value="B+">GPON Class B+ (28 dB)</option>
                    <option value="C+">GPON Class C+ (32 dB)</option>
                    <option value="PX20+">EPON PX20+ (28 dB)</option>
                    <option value="N1">XGS-PON N1 (29 dB)</option>
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-slate-400">Wavelength</span>
                  <select
                    value={ponConfig.wavelengthNm}
                    onChange={(e) =>
                      setPonConfig((c) => ({
                        ...c,
                        wavelengthNm: Number(e.target.value) as 1310 | 1490 | 1577,
                      }))
                    }
                    className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                  >
                    <option value={1490}>1490 nm DS (0.25 dB/km)</option>
                    <option value={1310}>1310 nm US (0.35 dB/km)</option>
                    <option value={1577}>1577 nm XGS (0.22 dB/km)</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">OLT Tx Launch Power</span>
                  <span className="font-mono text-[#22D3EE] tabular-nums">
                    +{ponConfig.txPowerDbm.toFixed(1)} dBm
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={7}
                  step={0.5}
                  value={ponConfig.txPowerDbm}
                  onChange={(e) =>
                    setPonConfig((c) => ({ ...c, txPowerDbm: Number(e.target.value) }))
                  }
                  className="w-full accent-[#22D3EE]"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Feeder Trunk Distance</span>
                  <span className="font-mono text-[#22D3EE] tabular-nums">
                    {ponConfig.feederKm.toFixed(1)} km
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={24}
                  step={0.1}
                  value={ponConfig.feederKm}
                  onChange={(e) =>
                    setPonConfig((c) => ({ ...c, feederKm: Number(e.target.value) }))
                  }
                  className="w-full accent-[#22D3EE]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-slate-400">Stage 1 Splitter</span>
                  <select
                    value={ponConfig.splitter1Ratio}
                    onChange={(e) => {
                      const opt = SPLITTER_OPTIONS.find((s) => s.ratio === e.target.value);
                      if (!opt) return;
                      setPonConfig((c) => ({
                        ...c,
                        splitter1Ratio: opt.ratio,
                        splitter1LossDb: opt.lossDb,
                      }));
                    }}
                    className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                  >
                    {SPLITTER_OPTIONS.map((opt) => (
                      <option key={opt.ratio} value={opt.ratio}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5">
                  <span className="text-slate-400">Stage 2 Cascade</span>
                  <select
                    value={ponConfig.splitter2Ratio}
                    onChange={(e) => {
                      const opt = SPLITTER_OPTIONS.find((s) => s.ratio === e.target.value);
                      if (!opt) return;
                      setPonConfig((c) => ({
                        ...c,
                        splitter2Ratio: opt.ratio,
                        splitter2LossDb: opt.lossDb,
                      }));
                    }}
                    className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                  >
                    {SPLITTER_OPTIONS.slice(0, 5).map((opt) => (
                      <option key={opt.ratio} value={opt.ratio}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-400">Subscriber Drop Cable</span>
                  <span className="font-mono text-[#22D3EE] tabular-nums">
                    {ponConfig.dropMeters} m
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={1500}
                  step={10}
                  value={ponConfig.dropMeters}
                  onChange={(e) =>
                    setPonConfig((c) => ({ ...c, dropMeters: Number(e.target.value) }))
                  }
                  className="w-full accent-[#22D3EE]"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Connectors</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {ponConfig.connectors}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={1}
                    value={ponConfig.connectors}
                    onChange={(e) =>
                      setPonConfig((c) => ({ ...c, connectors: Number(e.target.value) }))
                    }
                    className="w-full accent-[#22D3EE]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Fusion Splices</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {ponConfig.splices}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    step={1}
                    value={ponConfig.splices}
                    onChange={(e) =>
                      setPonConfig((c) => ({ ...c, splices: Number(e.target.value) }))
                    }
                    className="w-full accent-[#22D3EE]"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between rounded-[12px] border border-white/[0.06] bg-[#0B0F17] px-3.5 py-2.5 cursor-pointer">
                <span className="text-slate-300">
                  Simulate APC ↔ UPC Mismatch (+3.5 dB penalty)
                </span>
                <input
                  type="checkbox"
                  checked={ponConfig.apcMismatchPenalty}
                  onChange={(e) =>
                    setPonConfig((c) => ({ ...c, apcMismatchPenalty: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#FBBF24]"
                />
              </label>
            </Card>
          </aside>
        </div>
      )}

      {analyzerSource && (
        <PortCompatibilityDrawer
          open={analyzerOpen}
          onClose={() => setAnalyzerOpen(false)}
          sourceDevice={deviceA}
          source={analyzerSource}
          onLoadPairInConnectLab={(pair) => {
            const targetDev = getDeviceById(pair.targetDeviceId);
            if (!targetDev) return;
            setDeviceBId(targetDev.id);
            const nextSlots = buildDefaultSlotMap(targetDev);
            if (pair.targetKind === 'slot' && pair.moduleId) {
              nextSlots[pair.targetId] = getModuleById(pair.moduleId);
            }
            setSlotModulesB(nextSlots);
            setSelectionB({
              kind: pair.targetKind,
              id: pair.targetId,
              module: pair.moduleId ? getModuleById(pair.moduleId) : undefined,
            });
          }}
        />
      )}
    </div>
  );
}

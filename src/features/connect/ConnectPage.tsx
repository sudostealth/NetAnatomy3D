import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Cable,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  ExternalLink,
  HelpCircle,
  MinusCircle,
  Network,
  Radio,
  Share2,
  Sparkles,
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
  resolveSlotToPort,
  type PortConnectionEndpoint,
} from '../../engine/compatibility';
import {
  buildConnectShareQuery,
  CONNECT_SCENARIOS,
  evaluateLayeredCompatibility,
  type CompatibilityLayerRow,
  type ConnectScenarioDef,
  type FixActionDescriptor,
  type ScenarioTheme,
} from '../../engine/layeredCompatibility';
import {
  PON_CLASS_BUDGET_DB,
  PON_CLASS_DEFAULTS,
  powerBudget,
  type PonClass,
} from '../../engine/powerBudget';
import type { SourceSelection } from '../../engine/portCompatibilityScanner';
import { animate, ANIME_EASES, useMotionReduced } from '../../anim';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { Tabs } from '../../ui/primitives';
import { useLocale } from '../../lib/i18nFormat';
import { useLearnStore } from '../../store/useLearnStore';
import {
  ConnectCanvas3D,
  type ConnectEndpointSelection,
  type ConnectFocusTarget,
} from './ConnectCanvas3D';
import { OpticalWaterfallChart } from './OpticalWaterfallChart';
import { PonLinkSandbox3D, type PonSandboxConfig } from './PonLinkSandbox3D';
import { PortCompatibilityDrawer } from './PortCompatibilityDrawer';

type LabTab = 'port-to-port' | 'build-a-link';
type FlowMode = 'learn' | 'test';
type FlowStep = 1 | 2 | 3 | 4;

const SPLITTER_OPTIONS = [
  { label: 'Direct (0\u00A0dB)', ratio: 'Direct', lossDb: 0 },
  { label: 'PLC 1:2 (-3.5\u00A0dB)', ratio: '1:2', lossDb: 3.5 },
  { label: 'PLC 1:4 (-7.2\u00A0dB)', ratio: '1:4', lossDb: 7.2 },
  { label: 'PLC 1:8 (-10.5\u00A0dB)', ratio: '1:8', lossDb: 10.5 },
  { label: 'PLC 1:16 (-13.7\u00A0dB)', ratio: '1:16', lossDb: 13.7 },
  { label: 'PLC 1:32 (-17.1\u00A0dB)', ratio: '1:32', lossDb: 17.1 },
  { label: 'PLC 1:64 (-20.5\u00A0dB)', ratio: '1:64', lossDb: 20.5 },
] as const;

const ATTEN_RATE_BY_WL: Record<number, number> = {
  1310: 0.35,
  1490: 0.25,
  1577: 0.25,
};

function buildDefaultSlotMap(device: DeviceData): Record<string, ModuleData | undefined> {
  const map: Record<string, ModuleData | undefined> = {};
  for (const s of device.slots) {
    if (s.defaultModuleId) {
      map[s.id] = getModuleById(s.defaultModuleId);
    }
  }
  return map;
}

/**
 * Prefer a data port over a console/serial port so initial load showcases a real network port.
 */
function defaultSelectionForDevice(device: DeviceData): ConnectEndpointSelection | null {
  const dataPort = device.ports.find(
    (p) => p.medium === 'copper' || p.medium === 'smf' || p.medium === 'mmf',
  );
  if (dataPort) {
    return { kind: 'port', id: dataPort.id };
  }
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
  const { t, n } = useLocale('labs');
  const reducedMotion = useMotionReduced();
  const [searchParams, setSearchParams] = useSearchParams();

  const predictStreak = useLearnStore((s) => s.predictStreak);
  const predictCorrectCount = useLearnStore((s) => s.predictCorrectCount);
  const predictTotalCount = useLearnStore((s) => s.predictTotalCount);
  const recordPrediction = useLearnStore((s) => s.recordPrediction);

  const allDevices = useMemo(
    () => getDevices().filter((d) => d.id !== 'test-calibration-cube'),
    [],
  );
  const allCables = useMemo(() => getCables(), []);
  const allModules = useMemo(() => getModules(), []);

  const [labTab, setLabTab] = useState<LabTab>(
    searchParams.get('mode') === 'pon' ? 'build-a-link' : 'port-to-port',
  );
  const [flowMode, setFlowMode] = useState<FlowMode>('learn');
  const [activeStep, setActiveStep] = useState<FlowStep>(4);
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(
    searchParams.get('scenario'),
  );
  const [themeFilter, setThemeFilter] = useState<'All' | ScenarioTheme>('All');

  // Initial Device A & B from query params or practical ISP defaults (starts with a clean PASS!)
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
      getDeviceById('huawei-s5720-28p-li-ac') ??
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

  const [selectedCableId, setSelectedCableId] = useState<string>(
    searchParams.get('cable') ?? '',
  );
  const [analyzerOpen, setAnalyzerOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [expandedWhyId, setExpandedWhyId] = useState<string | null>(null);
  const [techWhyOpen, setTechWhyOpen] = useState(false);

  // Predict-first mode state
  const [predictMode, setPredictMode] = useState(false);
  const [predictionChoice, setPredictionChoice] = useState<'PASS' | 'WARN' | 'FAIL' | null>(null);

  // 3D Camera focus request from clicking a layer row
  const [focusRequest, setFocusRequest] = useState<{
    target: ConnectFocusTarget;
    nonce: number;
  } | null>(null);

  // Shake failing layer row once via Anime.js v4
  const failingRowRef = useRef<HTMLDivElement | null>(null);
  const lastShakeKeyRef = useRef<string>('');

  const handleChangeDeviceA = (nextId: string) => {
    const nextDev = getDeviceById(nextId);
    if (!nextDev) return;
    setActiveScenarioId(null);
    setPredictionChoice(null);
    setDeviceAId(nextId);
    setSlotModulesA(buildDefaultSlotMap(nextDev));
    setSelectionA(defaultSelectionForDevice(nextDev));
  };

  const handleChangeDeviceB = (nextId: string) => {
    const nextDev = getDeviceById(nextId);
    if (!nextDev) return;
    setActiveScenarioId(null);
    setPredictionChoice(null);
    setDeviceBId(nextId);
    setSlotModulesB(buildDefaultSlotMap(nextDev));
    setSelectionB(defaultSelectionForDevice(nextDev));
  };

  const applyScenario = (sc: ConnectScenarioDef) => {
    const a = getDeviceById(sc.deviceAId);
    const b = getDeviceById(sc.deviceBId);
    if (!a || !b) return;

    const mapA = buildDefaultSlotMap(a);
    const mapB = buildDefaultSlotMap(b);
    const modA = sc.modAId ? getModuleById(sc.modAId) : undefined;
    const modB = sc.modBId ? getModuleById(sc.modBId) : undefined;

    const targetAId =
      sc.targetAId ??
      (sc.kindA === 'slot' ? a.slots[0]?.id : a.ports[0]?.id) ??
      '';
    const targetBId =
      sc.targetBId ??
      (sc.kindB === 'slot' ? b.slots[0]?.id : b.ports[0]?.id) ??
      '';

    if (sc.kindA === 'slot' && modA && targetAId) mapA[targetAId] = modA;
    if (sc.kindB === 'slot' && modB && targetBId) mapB[targetBId] = modB;

    setDeviceAId(a.id);
    setDeviceBId(b.id);
    setSlotModulesA(mapA);
    setSlotModulesB(mapB);
    setSelectionA({ kind: sc.kindA, id: targetAId, module: modA });
    setSelectionB({ kind: sc.kindB, id: targetBId, module: modB });
    setSelectedCableId(sc.cableId ?? '');
    setActiveScenarioId(sc.id);
    setPredictionChoice(null);
    setExpandedWhyId(null);
    setTechWhyOpen(false);
    setActiveStep(4);
    setFocusRequest({ target: 'both', nonce: Date.now() });
  };

  // Apply URL ?scenario=... on mount if present
  useEffect(() => {
    const qSc = searchParams.get('scenario');
    if (qSc) {
      const found = CONNECT_SCENARIOS.find((s) => s.id === qSc);
      if (found) applyScenario(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const report = useMemo(
    () =>
      evaluateLayeredCompatibility(endpointA, endpointB, selectedCable, {
        requireSplitterForPon: true,
      }),
    [endpointA, endpointB, selectedCable],
  );

  // Shake failing layer row once when failure state changes
  useEffect(() => {
    if (reducedMotion || report.verdict !== 'FAIL' || !report.failingLayerId) return;
    if (predictMode && !predictionChoice) return;
    const key = `${deviceAId}:${deviceBId}:${selectionA?.id}:${selectionB?.id}:${selectedCableId}:${report.failingLayerId}`;
    if (lastShakeKeyRef.current === key) return;
    lastShakeKeyRef.current = key;

    const el = failingRowRef.current;
    if (!el) return;
    animate(el, {
      translateX: [0, -6, 6, -4, 4, 0],
      duration: 380,
      ease: ANIME_EASES.outQuad,
    });
  }, [
    deviceAId,
    deviceBId,
    predictMode,
    predictionChoice,
    reducedMotion,
    report.failingLayerId,
    report.verdict,
    selectedCableId,
    selectionA?.id,
    selectionB?.id,
  ]);

  const handleFixAction = (desc: FixActionDescriptor) => {
    setPredictionChoice(null);
    const act = desc.action;
    if (act.kind === 'setCable') {
      setSelectedCableId(act.cableId);
    } else if (act.kind === 'clearCable') {
      setSelectedCableId('');
    } else if (act.kind === 'setModuleA' && selectionA?.kind === 'slot') {
      const mod = getModuleById(act.moduleId);
      setSlotModulesA((prev) => ({ ...prev, [selectionA.id]: mod }));
      setSelectionA({ ...selectionA, module: mod });
    } else if (act.kind === 'setModuleB' && selectionB?.kind === 'slot') {
      const mod = getModuleById(act.moduleId);
      setSlotModulesB((prev) => ({ ...prev, [selectionB.id]: mod }));
      setSelectionB({ ...selectionB, module: mod });
    } else if (act.kind === 'setDeviceB') {
      const dev = getDeviceById(act.deviceId);
      if (dev) {
        setDeviceBId(dev.id);
        const map = buildDefaultSlotMap(dev);
        const mod = act.moduleId ? getModuleById(act.moduleId) : undefined;
        if (act.portOrSlotKind === 'slot' && mod) map[act.targetId] = mod;
        setSlotModulesB(map);
        setSelectionB({ kind: act.portOrSlotKind, id: act.targetId, module: mod });
      }
    } else if (act.kind === 'openPonBudget') {
      setLabTab('build-a-link');
    } else if (act.kind === 'openDrawer') {
      setAnalyzerOpen(true);
    }
  };

  const handleShareLink = () => {
    const query = buildConnectShareQuery({
      labMode: labTab,
      deviceAId,
      kindA: selectionA?.kind,
      targetAId: selectionA?.id,
      modAId: selectionA?.kind === 'slot' ? slotModulesA[selectionA.id]?.id : undefined,
      deviceBId,
      kindB: selectionB?.kind,
      targetBId: selectionB?.id,
      modBId: selectionB?.kind === 'slot' ? slotModulesB[selectionB.id]?.id : undefined,
      cableId: selectedCableId || undefined,
      scenarioId: activeScenarioId ?? undefined,
    });
    const url = `${window.location.origin}/connect?${query}`;
    setSearchParams(new URLSearchParams(query), { replace: true });
    void navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedShare(true);
    window.setTimeout(() => setCopiedShare(false), 1800);
  };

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

  // --- Fiber Link Budget (PON Sandbox) State ---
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
    dirtyConnectorFault: false,
    macroBendFault: false,
  });

  const ponBudget = useMemo(() => {
    const totalKm = ponConfig.feederKm + ponConfig.dropMeters / 1000;
    const totalSplitterLoss = ponConfig.splitter1LossDb + ponConfig.splitter2LossDb;
    const extraPenalty =
      (ponConfig.apcMismatchPenalty ? 3.5 : 0) +
      (ponConfig.dirtyConnectorFault ? 1.5 : 0) +
      (ponConfig.macroBendFault ? 2.5 : 0);

    return powerBudget({
      txPowerDbm: ponConfig.txPowerDbm,
      splitterLossDb: totalSplitterLoss,
      fiberLengthKm: totalKm,
      wavelengthNm: ponConfig.wavelengthNm,
      connectorCount: ponConfig.connectors,
      spliceCount: ponConfig.splices,
      extraPenaltyDb: extraPenalty,
      ponClass: ponConfig.ponClass,
      isPonLink: true,
    });
  }, [ponConfig]);

  const applyPonPreset = (
    preset: 'healthy-cplus' | 'cascade-fttb' | 'overload-no-split' | 'over-20km' | 'apc-upc-fault',
  ) => {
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
        dirtyConnectorFault: false,
        macroBendFault: false,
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
        dirtyConnectorFault: false,
        macroBendFault: false,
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
        dirtyConnectorFault: false,
        macroBendFault: false,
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
        dirtyConnectorFault: false,
        macroBendFault: false,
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
        dirtyConnectorFault: false,
        macroBendFault: false,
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
        label: t('connect.tabPortToPort'),
        icon: <Cable className="h-3.5 w-3.5" aria-hidden="true" />,
      },
      {
        id: 'build-a-link' as const,
        label: t('connect.tabBudget'),
        icon: <Radio className="h-3.5 w-3.5" aria-hidden="true" />,
      },
    ],
    [t],
  );

  const visibleScenarios = useMemo(
    () =>
      themeFilter === 'All'
        ? CONNECT_SCENARIOS
        : CONNECT_SCENARIOS.filter((s) => s.theme === themeFilter),
    [themeFilter],
  );

  const renderLayerIcon = (status: CompatibilityLayerRow['status']) => {
    if (status === 'pass') return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />;
    if (status === 'warn') return <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />;
    if (status === 'fail') return <XCircle className="h-4 w-4 shrink-0 text-[#F87171]" aria-hidden="true" />;
    return <MinusCircle className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />;
  };

  const verdictMasked = predictMode && predictionChoice === null;
  const ponClassDefaults =
    ponConfig.ponClass === 'N/A' ? PON_CLASS_DEFAULTS['B+'] : PON_CLASS_DEFAULTS[ponConfig.ponClass];

  return (
    <div className="flex min-h-[calc(100vh-64px)] flex-col bg-[#0B0F17]">
      {/* Mode Toolbar */}
      <div className="border-b border-white/[0.06] bg-[#111827] px-5 py-3">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <h1 className="text-lg font-semibold text-slate-100 leading-tight">
              {labTab === 'port-to-port' ? t('connect.title') : t('connect.budgetTitle')}
            </h1>
            <p className="text-xs text-slate-400">
              {labTab === 'port-to-port' ? t('connect.subtitle') : t('connect.budgetSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {labTab === 'port-to-port' && (
              <div
                role="group"
                aria-label={t('connect.modeAria')}
                className="inline-flex rounded-[10px] border border-white/[0.08] bg-[#0B0F17] p-0.5 text-xs"
              >
                {(['learn', 'test'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setFlowMode(m);
                      if (m === 'learn') setActiveStep(4);
                    }}
                    className={`rounded-[8px] px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      flowMode === m
                        ? 'bg-[#1E293B] text-[#67E8F9]'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m === 'learn' ? t('connect.modeLearn') : t('connect.modeTest')}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={handleShareLink}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/[0.1] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-300 hover:border-[#22D3EE]/50 hover:text-white cursor-pointer"
            >
              {copiedShare ? (
                <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedShare ? t('connect.copied') : t('connect.shareLink')}</span>
            </button>

            <Tabs
              compact
              items={connectModeTabs}
              value={labTab}
              onChange={(val) => setLabTab(val)}
              ariaLabel="Connect lab workspace mode"
              layoutId="connect-mode-tabs"
            />
          </div>
        </div>
      </div>

      {/* Main 68% / 32% Split Workspace */}
      {labTab === 'port-to-port' ? (
        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          {/* Left 3D Stage (~68%) */}
          <div className="relative lg:w-[68%] flex-1 min-h-[460px]">
            <ConnectCanvas3D
              deviceA={deviceA}
              deviceB={deviceB}
              selectionA={selectionA}
              selectionB={selectionB}
              slotModulesA={slotModulesA}
              slotModulesB={slotModulesB}
              selectedCable={selectedCable}
              verdict={verdictMasked ? 'WARN' : report.verdict}
              reasonCode={report.reasonCode}
              negotiatedSpeedGbps={report.result.negotiatedSpeedGbps}
              focusRequest={focusRequest}
              onSelectA={(sel) => {
                setActiveScenarioId(null);
                setPredictionChoice(null);
                setSelectionA(sel);
              }}
              onSelectB={(sel) => {
                setActiveScenarioId(null);
                setPredictionChoice(null);
                setSelectionB(sel);
              }}
            />
          </div>

          {/* Right Panel (~32%) with ONE guided flow + sticky bottom result bar */}
          <aside
            className="flex w-full lg:w-[32%] lg:min-w-[360px] lg:max-w-[465px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-white/[0.06] bg-[#111827] max-h-[calc(100vh-132px)]"
            aria-label="Port connection flow and layered diagnostics"
          >
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* Predict-first Toggle + Streak */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-white/[0.06] bg-[#0B0F17] px-3 py-2 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-slate-200">
                  <input
                    type="checkbox"
                    checked={predictMode}
                    onChange={(e) => {
                      setPredictMode(e.target.checked);
                      setPredictionChoice(null);
                    }}
                    className="h-3.5 w-3.5 accent-[#22D3EE]"
                  />
                  <Sparkles className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                  <span>{t('connect.predictToggle')}</span>
                </label>
                <div className="flex items-center gap-2 font-mono text-[13px] text-slate-400 tabular-nums">
                  <span>
                    {t('connect.predictStreak')}: <strong className="text-[#67E8F9]">{n(predictStreak)}</strong>
                  </span>
                  {predictTotalCount > 0 && (
                    <span>
                      · {n(predictCorrectCount)}/{n(predictTotalCount)}
                    </span>
                  )}
                </div>
              </div>

              {/* Guided Step 1: Device A */}
              <div className="rounded-[12px] border border-white/[0.07] bg-[#151D2E] overflow-hidden">
                {flowMode === 'learn' && activeStep !== 1 ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(1)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs hover:bg-white/[0.03] cursor-pointer"
                  >
                    <span className="min-w-0 truncate text-slate-300">
                      <span className="mr-1.5 font-mono text-[#22D3EE]">1</span>
                      <strong className="text-slate-100">{deviceA.model}</strong>
                      {' · '}
                      <span className="text-slate-400">{endpointA?.port.label ?? '—'}</span>
                    </span>
                    <span className="shrink-0 text-[13px] text-[#67E8F9]">{t('connect.edit')}</span>
                  </button>
                ) : (
                  <div className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#22D3EE]">
                        1 · {t('connect.step1')}
                      </span>
                      <Link
                        to={`/device/${deviceA.id}`}
                        className="text-[13px] text-slate-400 hover:text-[#22D3EE]"
                      >
                        {t('connect.inspect3d')} →
                      </Link>
                    </div>
                    <select
                      aria-label={t('connect.step1')}
                      value={deviceA.id}
                      onChange={(e) => handleChangeDeviceA(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      {allDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.category})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t('connect.portOrCage')}
                      value={selectionA ? `${selectionA.kind}:${selectionA.id}` : ''}
                      onChange={(e) => {
                        const [kind, ...rest] = e.target.value.split(':');
                        const id = rest.join(':');
                        setPredictionChoice(null);
                        if (kind === 'port') setSelectionA({ kind: 'port', id });
                        else if (kind === 'slot') setSelectionA({ kind: 'slot', id, module: slotModulesA[id] });
                      }}
                      className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      {deviceA.ports.map((p) => (
                        <option key={p.id} value={`port:${p.id}`}>
                          {p.label} ({p.type})
                        </option>
                      ))}
                      {deviceA.slots.map((s) => (
                        <option key={s.id} value={`slot:${s.id}`}>
                          {s.label} ({s.acceptedModuleTypes.join('/')})
                        </option>
                      ))}
                    </select>
                    {activeSlotA && (selectionA?.kind === 'slot' || deviceA.ports.length === 0) && (
                      <label className="block space-y-1">
                        <span className="inline-flex items-center gap-1 text-[13px] text-[#A78BFA]">
                          <Cpu className="h-3 w-3" aria-hidden="true" />
                          {activeSlotA.label}
                        </span>
                        <select
                          value={slotModulesA[activeSlotA.id]?.id ?? ''}
                          onChange={(e) => {
                            const mod = getModuleById(e.target.value);
                            setPredictionChoice(null);
                            setSlotModulesA((prev) => ({ ...prev, [activeSlotA.id]: mod }));
                            setSelectionA({ kind: 'slot', id: activeSlotA.id, module: mod });
                          }}
                          className="w-full rounded-[10px] border border-[#A78BFA]/30 bg-[#0B0F17] px-2.5 py-1.5 text-slate-100 focus:border-[#A78BFA] focus:outline-none"
                        >
                          <option value="">{t('connect.emptyCageOption')}</option>
                          {allModules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {activeSlotA.acceptedModuleTypes.includes(m.type) ? '✓' : '✕'} {m.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      {analyzerSource && (
                        <button
                          type="button"
                          onClick={() => setAnalyzerOpen(true)}
                          className="inline-flex items-center gap-1 text-[13px] text-[#67E8F9] hover:underline cursor-pointer"
                        >
                          <Network className="h-3 w-3" aria-hidden="true" />
                          {t('connect.whatCanConnect')}
                        </button>
                      )}
                      {flowMode === 'learn' && (
                        <button
                          type="button"
                          onClick={() => setActiveStep(2)}
                          className="rounded-[8px] bg-[#22D3EE]/15 px-2.5 py-1 text-[13px] font-medium text-[#67E8F9] hover:bg-[#22D3EE]/25 cursor-pointer"
                        >
                          {t('connect.continueTo')} →
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Guided Step 2: Device B */}
              <div className="rounded-[12px] border border-white/[0.07] bg-[#151D2E] overflow-hidden">
                {flowMode === 'learn' && activeStep !== 2 ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(2)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs hover:bg-white/[0.03] cursor-pointer"
                  >
                    <span className="min-w-0 truncate text-slate-300">
                      <span className="mr-1.5 font-mono text-[#A78BFA]">2</span>
                      <strong className="text-slate-100">{deviceB.model}</strong>
                      {' · '}
                      <span className="text-slate-400">{endpointB?.port.label ?? '—'}</span>
                    </span>
                    <span className="shrink-0 text-[13px] text-[#C4B5FD]">{t('connect.edit')}</span>
                  </button>
                ) : (
                  <div className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#A78BFA]">
                        2 · {t('connect.step2')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setDeviceAId(deviceBId);
                          setDeviceBId(deviceAId);
                          setSelectionA(selectionB);
                          setSelectionB(selectionA);
                          setSlotModulesA(slotModulesB);
                          setSlotModulesB(slotModulesA);
                        }}
                        className="inline-flex items-center gap-1 text-[13px] text-slate-400 hover:text-white cursor-pointer"
                      >
                        <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                        {t('connect.swapAB')}
                      </button>
                    </div>
                    <select
                      aria-label={t('connect.step2')}
                      value={deviceB.id}
                      onChange={(e) => handleChangeDeviceB(e.target.value)}
                      className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      {allDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.category})
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={t('connect.portOrCage')}
                      value={selectionB ? `${selectionB.kind}:${selectionB.id}` : ''}
                      onChange={(e) => {
                        const [kind, ...rest] = e.target.value.split(':');
                        const id = rest.join(':');
                        setPredictionChoice(null);
                        if (kind === 'port') setSelectionB({ kind: 'port', id });
                        else if (kind === 'slot') setSelectionB({ kind: 'slot', id, module: slotModulesB[id] });
                      }}
                      className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      {deviceB.ports.map((p) => (
                        <option key={p.id} value={`port:${p.id}`}>
                          {p.label} ({p.type})
                        </option>
                      ))}
                      {deviceB.slots.map((s) => (
                        <option key={s.id} value={`slot:${s.id}`}>
                          {s.label} ({s.acceptedModuleTypes.join('/')})
                        </option>
                      ))}
                    </select>
                    {activeSlotB && (selectionB?.kind === 'slot' || deviceB.ports.length === 0) && (
                      <label className="block space-y-1">
                        <span className="inline-flex items-center gap-1 text-[13px] text-[#A78BFA]">
                          <Cpu className="h-3 w-3" aria-hidden="true" />
                          {activeSlotB.label}
                        </span>
                        <select
                          value={slotModulesB[activeSlotB.id]?.id ?? ''}
                          onChange={(e) => {
                            const mod = getModuleById(e.target.value);
                            setPredictionChoice(null);
                            setSlotModulesB((prev) => ({ ...prev, [activeSlotB.id]: mod }));
                            setSelectionB({ kind: 'slot', id: activeSlotB.id, module: mod });
                          }}
                          className="w-full rounded-[10px] border border-[#A78BFA]/30 bg-[#0B0F17] px-2.5 py-1.5 text-slate-100 focus:border-[#A78BFA] focus:outline-none"
                        >
                          <option value="">{t('connect.emptyCageOption')}</option>
                          {allModules.map((m) => (
                            <option key={m.id} value={m.id}>
                              {activeSlotB.acceptedModuleTypes.includes(m.type) ? '✓' : '✕'} {m.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {flowMode === 'learn' && (
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveStep(3)}
                          className="rounded-[8px] bg-[#A78BFA]/15 px-2.5 py-1 text-[13px] font-medium text-[#C4B5FD] hover:bg-[#A78BFA]/25 cursor-pointer"
                        >
                          {t('connect.continueTo')} →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Guided Step 3: Cable / Patch Cord */}
              <div className="rounded-[12px] border border-white/[0.07] bg-[#151D2E] overflow-hidden">
                {flowMode === 'learn' && activeStep !== 3 ? (
                  <button
                    type="button"
                    onClick={() => setActiveStep(3)}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs hover:bg-white/[0.03] cursor-pointer"
                  >
                    <span className="min-w-0 truncate text-slate-300">
                      <span className="mr-1.5 font-mono text-slate-400">3</span>
                      <strong className="text-slate-100">
                        {selectedCable ? selectedCable.name : t('connect.directMateOption')}
                      </strong>
                    </span>
                    <span className="shrink-0 text-[13px] text-[#67E8F9]">{t('connect.edit')}</span>
                  </button>
                ) : (
                  <div className="p-3.5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200">
                        3 · {t('connect.step3')}
                      </span>
                    </div>
                    <select
                      aria-label={t('connect.cable')}
                      value={selectedCableId}
                      onChange={(e) => {
                        setPredictionChoice(null);
                        setSelectedCableId(e.target.value);
                      }}
                      className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-2 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      <option value="">{t('connect.directMateOption')}</option>
                      {allCables.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.connectorA} ↔ {c.connectorB})
                        </option>
                      ))}
                    </select>
                    {flowMode === 'learn' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setActiveStep(4)}
                          className="rounded-[8px] bg-[#22D3EE]/15 px-2.5 py-1 text-[13px] font-medium text-[#67E8F9] hover:bg-[#22D3EE]/25 cursor-pointer"
                        >
                          {t('connect.step4')} →
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Predict-First Prompt OR Result Card + 7-Layer Checklist */}
              {verdictMasked ? (
                <div className="rounded-[14px] border border-[#22D3EE]/35 bg-[#0F172A] p-4 space-y-3 text-xs">
                  <p className="font-medium text-slate-100">{t('connect.predictPrompt')}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['PASS', 'WARN', 'FAIL'] as const).map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => {
                          setPredictionChoice(choice);
                          recordPrediction(choice === report.verdict);
                        }}
                        className={`rounded-[10px] border py-2 font-semibold transition-colors cursor-pointer ${
                          choice === 'PASS'
                            ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#6EE7B7] hover:bg-[#34D399]/20'
                            : choice === 'WARN'
                              ? 'border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FDE68A] hover:bg-[#FBBF24]/20'
                              : 'border-[#F87171]/40 bg-[#F87171]/10 text-[#FCA5A5] hover:bg-[#F87171]/20'
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {predictMode && predictionChoice && (
                    <div
                      className={`rounded-[10px] border px-3 py-2 text-xs font-medium ${
                        predictionChoice === report.verdict
                          ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#A7F3D0]'
                          : 'border-[#FBBF24]/40 bg-[#FBBF24]/10 text-[#FDE68A]'
                      }`}
                    >
                      {predictionChoice === report.verdict
                        ? t('connect.predictCorrect', { verdict: report.verdict })
                        : t('connect.predictWrong', { verdict: report.verdict })}
                    </div>
                  )}

                  {/* Result Card: Headline > One sentence > Real life > Why (collapsed) > Fix */}
                  <div
                    role="status"
                    aria-live="polite"
                    data-testid="connect-verdict-card"
                    data-verdict={report.verdict}
                    className={`rounded-[14px] border p-3.5 space-y-2.5 text-xs ${
                      report.verdict === 'PASS'
                        ? 'border-[#34D399]/40 bg-[#34D399]/10'
                        : report.verdict === 'WARN'
                          ? 'border-[#FBBF24]/40 bg-[#FBBF24]/10'
                          : 'border-[#F87171]/40 bg-[#F87171]/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-sm">
                        {report.verdict === 'PASS' ? (
                          <CheckCircle2 className="h-4 w-4 text-[#34D399]" aria-hidden="true" />
                        ) : report.verdict === 'WARN' ? (
                          <AlertTriangle className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-4 w-4 text-[#F87171]" aria-hidden="true" />
                        )}
                        <span
                          className={
                            report.verdict === 'PASS'
                              ? 'text-[#A7F3D0]'
                              : report.verdict === 'WARN'
                                ? 'text-[#FDE68A]'
                                : 'text-[#FECACA]'
                          }
                        >
                          {t(report.headlineKey)}
                        </span>
                      </div>
                      {report.result.negotiatedSpeedGbps !== undefined && (
                        <span className="font-mono text-xs text-slate-100 tabular-nums whitespace-nowrap">
                          {n(report.result.negotiatedSpeedGbps)}{'\u00A0'}Gbps
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-medium leading-snug text-slate-100">
                      <GlossaryText text={t(report.oneSentenceKey, report.params)} maxHighlights={4} />
                    </p>

                    <p className="text-xs leading-relaxed text-slate-300">
                      <strong className="text-slate-200">{t('connect.realLife')}: </strong>
                      <GlossaryText text={t(report.realLifeKey, report.params)} maxHighlights={4} />
                    </p>

                    {/* Collapsible Technical Why */}
                    <button
                      type="button"
                      onClick={() => setTechWhyOpen((o) => !o)}
                      className="inline-flex items-center gap-1 text-[13px] font-medium text-slate-300 hover:text-white cursor-pointer"
                    >
                      {techWhyOpen ? (
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {t('connect.whyTechnical')}
                    </button>
                    {techWhyOpen && (
                      <div className="rounded-[10px] border border-white/[0.06] bg-[#0B0F17]/75 p-2.5 text-[13px] leading-relaxed text-slate-300 space-y-1">
                        <p>
                          <GlossaryText text={t(report.whyKey, report.params)} maxHighlights={5} />
                        </p>
                        <p className="font-mono text-slate-400">{report.result.reason}</p>
                      </div>
                    )}

                    {/* How to fix + One-click actions */}
                    <div className="rounded-[10px] bg-[#0B0F17]/80 p-2.5 space-y-2 text-[#A5F3FC]">
                      <div className="flex items-start gap-2">
                        <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#22D3EE]" aria-hidden="true" />
                        <span>
                          <strong className="mr-1">{t('connect.fix')}:</strong>
                          <GlossaryText text={t(report.fixKey, report.params)} maxHighlights={4} />
                        </span>
                      </div>

                      {report.fixActions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {report.fixActions.map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              onClick={() => handleFixAction(act)}
                              className="rounded-[8px] border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2.5 py-1 text-[13px] font-medium text-[#A5F3FC] hover:bg-[#22D3EE]/22 cursor-pointer"
                            >
                              {t(act.labelKey)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Learn & Parts Lab Deep Links */}
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[13px]">
                      <Link
                        to={report.learnLink}
                        className="inline-flex items-center gap-1 text-[#67E8F9] hover:underline"
                      >
                        <BookOpen className="h-3 w-3" aria-hidden="true" />
                        {t('connect.openLesson')}
                      </Link>
                      <Link
                        to={report.partsLabLink}
                        className="inline-flex items-center gap-1 text-slate-300 hover:text-white hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        {t('connect.openPart')}
                      </Link>
                    </div>
                  </div>

                  {/* 7-Layer Compatibility Checklist */}
                  <div className="rounded-[12px] border border-white/[0.07] bg-[#0B0F17]/70 p-3 space-y-1.5">
                    <div className="px-1 pb-1 text-[13px] font-semibold tracking-wide text-slate-400">
                      {t('connect.layers.heading')}
                    </div>
                    {report.layers.map((layer) => {
                      const isExpanded = expandedWhyId === layer.id;
                      const isFail = layer.status === 'fail';
                      return (
                        <div
                          key={layer.id}
                          ref={isFail ? failingRowRef : undefined}
                          data-testid={`layer-row-${layer.id}`}
                          data-status={layer.status}
                          className={`rounded-[9px] border px-2.5 py-2 text-xs transition-colors ${
                            isFail
                              ? 'border-[#F87171]/45 bg-[#F87171]/10'
                              : layer.status === 'warn'
                                ? 'border-[#FBBF24]/35 bg-[#FBBF24]/8'
                                : layer.status === 'not-evaluated'
                                  ? 'border-white/[0.03] bg-transparent opacity-55'
                                  : 'border-white/[0.05] bg-[#131B2A]/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setFocusRequest({ target: layer.focusTarget, nonce: Date.now() })
                              }
                              className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                            >
                              {renderLayerIcon(layer.status)}
                              <div className="min-w-0">
                                <div className="font-medium text-slate-100 leading-tight">
                                  {t(layer.titleKey)}
                                </div>
                                <div className="mt-0.5 text-[13px] leading-snug text-slate-400">
                                  {t(layer.summaryKey, layer.params ?? {})}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              aria-label={t('connect.layers.whyToggle')}
                              onClick={() =>
                                setExpandedWhyId((prev) => (prev === layer.id ? null : layer.id))
                              }
                              className="shrink-0 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[13px] text-slate-400 hover:bg-white/5 hover:text-slate-200 cursor-pointer"
                            >
                              <HelpCircle className="h-3 w-3" aria-hidden="true" />
                              {t('connect.layers.whyToggle')}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="mt-2 border-t border-white/[0.06] pt-1.5 text-[13px] leading-relaxed text-slate-300 space-y-1.5">
                              <p>
                                <GlossaryText text={t(layer.whyKey, layer.params ?? {})} maxHighlights={4} />
                              </p>
                              <div className="flex items-center gap-3">
                                <Link to={layer.learnLink} className="text-[#67E8F9] hover:underline">
                                  {t('connect.openLesson')} →
                                </Link>
                                <Link to={layer.partsLabLink} className="text-slate-300 hover:underline">
                                  {t('connect.openPart')} →
                                </Link>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Themed Guided Scenario Cards */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    {t('connect.scenariosTitle')}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {(['All', 'Copper', 'Optics/BiDi', 'PON', 'Polish'] as const).map((theme) => (
                    <button
                      key={theme}
                      type="button"
                      onClick={() => setThemeFilter(theme)}
                      className={`rounded-[8px] border px-2 py-0.5 text-[13px] transition-colors cursor-pointer ${
                        themeFilter === theme
                          ? 'border-[#22D3EE]/50 bg-[#22D3EE]/15 text-[#A5F3FC]'
                          : 'border-white/[0.06] bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {theme === 'All' ? t('connect.allThemes') : t(`connect.themes.${theme}`)}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {visibleScenarios.map((sc) => {
                    const active = activeScenarioId === sc.id;
                    return (
                      <div
                        key={sc.id}
                        className={`rounded-[10px] border p-2.5 text-xs transition-colors ${
                          active
                            ? 'border-[#22D3EE]/50 bg-[#172033]'
                            : 'border-white/[0.06] bg-[#131B2A]/80 hover:border-white/[0.14]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-slate-100 leading-tight">
                              {t(sc.titleKey)}
                            </div>
                            <p className="mt-0.5 text-[13px] text-slate-400 leading-snug">
                              {t(sc.lessonKey)}
                            </p>
                          </div>
                          <button
                            type="button"
                            data-testid={`scenario-${sc.id}`}
                            onClick={() => applyScenario(sc)}
                            className="shrink-0 rounded-[8px] border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-2 py-1 text-[13px] font-medium text-[#67E8F9] hover:bg-[#22D3EE]/20 cursor-pointer"
                          >
                            {t('connect.tryIt')}
                          </button>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2 text-[13px] text-[var(--text-muted)]">
                          <span>{t(`connect.themes.${sc.theme}`)}</span>
                          <span>·</span>
                          <span>{t(`connect.difficulty.${sc.difficulty}`)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Sticky Bottom Result Bar */}
            <div
              className={`border-t px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                verdictMasked
                  ? 'border-white/[0.08] bg-[#0B0F17] text-slate-300'
                  : report.verdict === 'PASS'
                    ? 'border-[#34D399]/35 bg-[#0D1F1B] text-[#A7F3D0]'
                    : report.verdict === 'WARN'
                      ? 'border-[#FBBF24]/35 bg-[#221A0B] text-[#FDE68A]'
                      : 'border-[#F87171]/35 bg-[#241114] text-[#FECACA]'
              }`}
            >
              <span className="font-semibold truncate">
                {verdictMasked
                  ? t('connect.predictPrompt')
                  : t(report.headlineKey)}
              </span>
              {!verdictMasked && (
                <span className="shrink-0 font-mono text-[13px] opacity-85 whitespace-nowrap">
                  {report.failingLayerId
                    ? t(`connect.layers.${report.failingLayerId}.title`)
                    : report.result.negotiatedSpeedGbps !== undefined
                      ? `${n(report.result.negotiatedSpeedGbps)}\u00A0Gbps`
                      : report.verdict}
                </span>
              )}
            </div>
          </aside>
        </div>
      ) : (
        /* FIBER LINK BUDGET TAB (68% 3D / 32% Waterfall + Controls) */
        <div className="flex flex-1 flex-col lg:flex-row overflow-hidden">
          <div className="relative lg:w-[68%] flex-1 min-h-[460px]">
            <PonLinkSandbox3D config={ponConfig} budget={ponBudget} />
          </div>

          <aside
            className="flex w-full lg:w-[32%] lg:min-w-[380px] lg:max-w-[490px] shrink-0 flex-col border-t lg:border-t-0 lg:border-l border-white/[0.06] bg-[#111827] max-h-[calc(100vh-132px)]"
            aria-label="Fiber link budget waterfall and controls"
          >
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Preset Cards with One-Line Lessons */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-200">
                  {t('connect.budget.presetsTitle')}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
                  {(
                    [
                      { id: 'healthy-cplus', key: 'healthyCplus' },
                      { id: 'cascade-fttb', key: 'cascadeFttb' },
                      { id: 'overload-no-split', key: 'overloadNoSplit' },
                      { id: 'over-20km', key: 'over20km' },
                      { id: 'apc-upc-fault', key: 'losRisk' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`pon-preset-${p.id}`}
                      onClick={() => applyPonPreset(p.id)}
                      className="flex items-center justify-between gap-2 rounded-[10px] border border-white/[0.06] bg-[#151D2E] px-3 py-2 text-left transition-colors hover:border-[#22D3EE]/45 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-100 leading-tight">
                          {t(`connect.budget.presets.${p.key}.title`)}
                        </div>
                        <div className="text-[13px] text-slate-400 leading-snug">
                          {t(`connect.budget.presets.${p.key}.lesson`)}
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Rx Zone Gauge + Animated Waterfall Chart */}
              <OpticalWaterfallChart config={ponConfig} budget={ponBudget} />

              {/* Fault Injection Toggles */}
              <div className="rounded-[12px] border border-white/[0.07] bg-[#151D2E] p-3.5 space-y-2 text-xs">
                <div className="font-semibold text-slate-200">
                  {t('connect.budget.faultsTitle')}
                </div>
                <label className="flex items-center justify-between gap-2 rounded-[9px] border border-white/[0.05] bg-[#0B0F17] px-3 py-2 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-slate-200">{t('connect.budget.dirtyConnector')}</div>
                    <div className="text-[13px] text-slate-400">
                      {t('connect.budget.dirtyConnectorNote')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="fault-dirty-connector"
                    checked={Boolean(ponConfig.dirtyConnectorFault)}
                    onChange={(e) =>
                      setPonConfig((c) => ({ ...c, dirtyConnectorFault: e.target.checked }))
                    }
                    className="h-4 w-4 shrink-0 accent-[#FBBF24]"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-[9px] border border-white/[0.05] bg-[#0B0F17] px-3 py-2 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-slate-200">{t('connect.budget.macroBend')}</div>
                    <div className="text-[13px] text-slate-400">
                      {t('connect.budget.macroBendNote')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="fault-macro-bend"
                    checked={Boolean(ponConfig.macroBendFault)}
                    onChange={(e) =>
                      setPonConfig((c) => ({ ...c, macroBendFault: e.target.checked }))
                    }
                    className="h-4 w-4 shrink-0 accent-[#FBBF24]"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 rounded-[9px] border border-white/[0.05] bg-[#0B0F17] px-3 py-2 cursor-pointer">
                  <div className="min-w-0">
                    <div className="text-slate-200">{t('connect.budget.apcMismatch')}</div>
                    <div className="text-[13px] text-slate-400">
                      {t('connect.budget.apcMismatchNote')}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    data-testid="fault-apc-mismatch"
                    checked={ponConfig.apcMismatchPenalty}
                    onChange={(e) =>
                      setPonConfig((c) => ({ ...c, apcMismatchPenalty: e.target.checked }))
                    }
                    className="h-4 w-4 shrink-0 accent-[#F87171]"
                  />
                </label>
              </div>

              {/* Clean Wrap-Safe 2-Column Parameter Controls */}
              <div className="rounded-[12px] border border-white/[0.07] bg-[#151D2E] p-3.5 space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 min-w-0">
                    <span className="block text-[13px] text-slate-400">
                      {t('connect.budget.labels.oltClass')}
                    </span>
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
                      className="w-full rounded-[9px] border border-white/[0.08] bg-[#0B0F17] px-2 py-1.5 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      <option value="B+">B+ (28{'\u00A0'}dB)</option>
                      <option value="C+">C+ (32{'\u00A0'}dB)</option>
                      <option value="PX20+">PX20+ (28{'\u00A0'}dB)</option>
                      <option value="N1">N1 (29{'\u00A0'}dB)</option>
                    </select>
                  </label>

                  <label className="space-y-1 min-w-0">
                    <span className="block text-[13px] text-slate-400">
                      {t('connect.budget.labels.wavelength')}
                    </span>
                    <select
                      value={ponConfig.wavelengthNm}
                      onChange={(e) =>
                        setPonConfig((c) => ({
                          ...c,
                          wavelengthNm: Number(e.target.value) as 1310 | 1490 | 1577,
                        }))
                      }
                      className="w-full rounded-[9px] border border-white/[0.08] bg-[#0B0F17] px-2 py-1.5 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      <option value={1490}>1490{'\u00A0'}nm DS</option>
                      <option value={1310}>1310{'\u00A0'}nm US</option>
                      <option value={1577}>1577{'\u00A0'}nm XGS</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">{t('connect.budget.labels.txLaunch')}</span>
                    <span className="font-mono text-[#67E8F9] tabular-nums whitespace-nowrap">
                      +{n(ponConfig.txPowerDbm.toFixed(1))}{'\u00A0'}dBm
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

                <label className="block space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">{t('connect.budget.labels.feederDist')}</span>
                    <span className="font-mono text-[#67E8F9] tabular-nums whitespace-nowrap">
                      {n(ponConfig.feederKm.toFixed(1))}{'\u00A0'}km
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

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 min-w-0">
                    <span className="block text-[13px] text-slate-400">
                      {t('connect.budget.labels.stage1')}
                    </span>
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
                      className="w-full rounded-[9px] border border-white/[0.08] bg-[#0B0F17] px-2 py-1.5 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      {SPLITTER_OPTIONS.map((opt) => (
                        <option key={opt.ratio} value={opt.ratio}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 min-w-0">
                    <span className="block text-[13px] text-slate-400">
                      {t('connect.budget.labels.stage2')}
                    </span>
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
                      className="w-full rounded-[9px] border border-white/[0.08] bg-[#0B0F17] px-2 py-1.5 text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      {SPLITTER_OPTIONS.slice(0, 5).map((opt) => (
                        <option key={opt.ratio} value={opt.ratio}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">{t('connect.budget.labels.dropDist')}</span>
                    <span className="font-mono text-[#67E8F9] tabular-nums whitespace-nowrap">
                      {n(ponConfig.dropMeters)}{'\u00A0'}m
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

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-400">{t('connect.budget.labels.connCount')}</span>
                      <span className="font-mono text-slate-200 tabular-nums">{n(ponConfig.connectors)}</span>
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

                  <label className="block space-y-1">
                    <div className="flex justify-between gap-1">
                      <span className="text-slate-400">{t('connect.budget.labels.spliceCount')}</span>
                      <span className="font-mono text-slate-200 tabular-nums">{n(ponConfig.splices)}</span>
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
              </div>

              {/* Explain the Numbers Accordion */}
              <details className="rounded-[12px] border border-white/[0.07] bg-[#0B0F17] p-3.5 text-xs">
                <summary className="cursor-pointer font-semibold text-slate-200 select-none">
                  {t('connect.budget.explainTitle')}
                </summary>
                <div className="mt-2.5 space-y-2 text-[13px] leading-relaxed text-slate-300">
                  <div className="rounded-[8px] border border-white/[0.06] bg-[#131C2B] p-2 font-mono text-[#67E8F9]">
                    {t('connect.budget.formulaText')}
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 items-baseline">
                    <span>
                      {t('connect.budget.srcClassBudget', {
                        cls: ponConfig.ponClass,
                        sens: n(ponClassDefaults.sensitivityDbm),
                        over: n(ponClassDefaults.overloadDbm),
                      })}
                    </span>
                    <span className="text-[13px] text-[#34D399] whitespace-nowrap">
                      {t('connect.budget.sourceDatasheet')}
                    </span>

                    <span>
                      {t('connect.budget.srcAtten', {
                        wl: n(ponConfig.wavelengthNm),
                        rate: n(ATTEN_RATE_BY_WL[ponConfig.wavelengthNm] ?? 0.35),
                      })}
                    </span>
                    <span className="text-[13px] text-[#FDE68A] whitespace-nowrap">
                      {t('connect.budget.sourceTypical')}
                    </span>

                    <span>{t('connect.budget.srcConnector')}</span>
                    <span className="text-[13px] text-[#FDE68A] whitespace-nowrap">
                      {t('connect.budget.sourceTypical')}
                    </span>

                    <span>{t('connect.budget.srcSplice')}</span>
                    <span className="text-[13px] text-[#FDE68A] whitespace-nowrap">
                      {t('connect.budget.sourceTypical')}
                    </span>

                    <span>{t('connect.budget.srcFaults')}</span>
                    <span className="text-[13px] text-[#FDE68A] whitespace-nowrap">
                      {t('connect.budget.sourceTypical')}
                    </span>
                  </div>
                </div>
              </details>
            </div>

            {/* Sticky Bottom Budget Summary Bar */}
            <div
              className={`border-t px-4 py-2.5 flex items-center justify-between gap-2 text-xs ${
                ponBudget.status === 'PASS'
                  ? 'border-[#34D399]/35 bg-[#0D1F1B] text-[#A7F3D0]'
                  : ponBudget.status === 'WARN'
                    ? 'border-[#FBBF24]/35 bg-[#221A0B] text-[#FDE68A]'
                    : 'border-[#F87171]/35 bg-[#241114] text-[#FECACA]'
              }`}
            >
              <span className="font-semibold truncate">
                {ponBudget.status} · {n(ponBudget.totalLossDb.toFixed(2))}{'\u00A0'}dB / {n(PON_CLASS_BUDGET_DB[ponConfig.ponClass])}{'\u00A0'}dB
              </span>
              <span className="shrink-0 font-mono tabular-nums whitespace-nowrap">
                Rx {n(ponBudget.rxDbm.toFixed(2))}{'\u00A0'}dBm
              </span>
            </div>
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
            setActiveScenarioId(null);
            setPredictionChoice(null);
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

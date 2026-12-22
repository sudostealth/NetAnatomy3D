import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  DoorClosed,
  DoorOpen,
  Download,
  Eye,
  EyeOff,
  Fan,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  PanelLeftClose,
  Plus,
  Power,
  Save,
  Share2,
  Tag,
  Trash2,
  Trees,
  Wind,
  XCircle,
  Zap,
  Server,
} from 'lucide-react';
import { getCables, getDevices } from '../../data/loader';
import type { DeviceData } from '../../data/schemas';
import { animate } from '../../anim';
import { RACK_PRESETS } from './rackPresets';
import {
  RACK_STORAGE_KEY,
  analyzeCooling,
  buildRackBom,
  checkRackPlacement,
  decodeSceneFromQuery,
  encodeSceneToQuery,
  estimateUpsRuntimeMinutes,
  evaluateRackLinks,
  findNextFreeSlot,
  formatBomCsv,
  formatBomText,
  isRackMountable,
  needsDeepRails,
  occupiedUnits,
  parseRuHeight,
  type CableRouteStyle,
  type PlacedRackDevice,
  type RackCameraView,
  type RackHeightU,
  type RackLinkKind,
  type RackSceneState,
} from './rackTypes';
import { RackStage3D } from './RackStage3D';

type RackTab = 'build' | 'power' | 'cooling' | 'cables' | 'bom';

function loadInitialScene(): RackSceneState {
  if (typeof window !== 'undefined') {
    const sp = new URLSearchParams(window.location.search);
    const encoded = sp.get('s');
    if (encoded) {
      const decoded = decodeSceneFromQuery(encoded);
      if (decoded) return decoded;
    }
    try {
      const raw = window.localStorage.getItem(RACK_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RackSceneState;
        if (parsed && parsed.version === 1 && Array.isArray(parsed.placed)) {
          return parsed;
        }
      }
    } catch {
      // Fallback to default preset
    }
  }
  return structuredClone(RACK_PRESETS[0].scene);
}

function getEndpointOptions(dev: DeviceData | undefined): { id: string; label: string }[] {
  if (!dev) return [];
  if (dev.category === 'pdu' || dev.category === 'ups') {
    return Array.from({ length: 8 }, (_, i) => ({
      id: `out-${i + 1}`,
      label: `C13 Outlet #${i + 1}`,
    }));
  }
  const opts: { id: string; label: string }[] = [];
  for (const p of dev.ports) {
    opts.push({ id: p.id, label: `${p.label} (${p.type})` });
  }
  for (const s of dev.slots) {
    opts.push({ id: s.id, label: `${s.label} (slot)` });
  }
  if (opts.length === 0) {
    opts.push({ id: 'psu', label: 'PSU AC-IN (C14)' });
  }
  return opts;
}

export function RackLabPage() {
  const { t, i18n } = useTranslation('labs');
  const lang = i18n.language?.startsWith('bn') ? 'bn' : 'en';

  const allDevices = useMemo(() => getDevices(), []);
  const allCables = useMemo(() => getCables(), []);
  const deviceMap = useMemo(() => new Map(allDevices.map((d) => [d.id, d])), [allDevices]);
  const cableMap = useMemo(() => new Map(allCables.map((c) => [c.id, c])), [allCables]);

  const [scene, setScene] = useState<RackSceneState>(() => loadInitialScene());
  const [activeTab, setActiveTab] = useState<RackTab>('build');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [cameraView, setCameraView] = useState<RackCameraView>('iso');
  const [cameraSignal, setCameraSignal] = useState(0);
  const [toast, setToast] = useState<string | null>(null);

  // Catalog filter state
  const [search, setSearch] = useState('');
  const [ruFilter, setRuFilter] = useState<'all' | '1U' | '2U' | '4U+'>('all');
  const [railFilter, setRailFilter] = useState<'all' | 'rack' | 'wall-pole'>('all');
  const [dragDeviceId, setDragDeviceId] = useState<string | null>(null);
  const [dragOverU, setDragOverU] = useState<number | null>(null);

  // Cable builder form state
  const [linkKind, setLinkKind] = useState<RackLinkKind>('fiber');
  const [fromUid, setFromUid] = useState<string>('');
  const [fromPortId, setFromPortId] = useState<string>('');
  const [toUid, setToUid] = useState<string>('');
  const [toPortId, setToPortId] = useState<string>('');
  const [linkCableId, setLinkCableId] = useState<string>('fiber-sm-g652d-lc-upc-duplex');
  const [routeStyle, setRouteStyle] = useState<CableRouteStyle>('brush-panel');
  const [fiberLengthKm, setFiberLengthKm] = useState<number>(0.02);
  const [splitterLossDb, setSplitterLossDb] = useState<number>(0);

  const panelRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Subtle Anime.js tab transition
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const anim = animate(el, {
      opacity: [0.55, 1],
      translateY: [6, 0],
      duration: 240,
      ease: 'outQuad',
    });
    return () => {
      anim.pause();
    };
  }, [activeTab]);

  // Sync default endpoints for cable form when scene changes
  useEffect(() => {
    if (!fromUid && scene.placed.length > 0) {
      const first = scene.placed[0];
      setFromUid(first.uid);
      const opts = getEndpointOptions(deviceMap.get(first.deviceId));
      setFromPortId(opts[0]?.id ?? '');
    }
    if (!toUid && scene.placed.length > 1) {
      const second = scene.placed[1];
      setToUid(second.uid);
      const opts = getEndpointOptions(deviceMap.get(second.deviceId));
      setToPortId(opts[0]?.id ?? '');
    }
  }, [scene.placed, fromUid, toUid, deviceMap]);

  const evaluatedLinks = useMemo(
    () => evaluateRackLinks(scene.cables, scene.placed, deviceMap, cableMap),
    [scene.cables, scene.placed, deviceMap, cableMap],
  );

  const cooling = useMemo(
    () =>
      analyzeCooling(
        scene.placed,
        deviceMap,
        scene.rackHeightU,
        scene.fanTrayFailed,
        scene.pduBreakerOn,
        scene.pduOutletsOn,
      ),
    [scene.placed, deviceMap, scene.rackHeightU, scene.fanTrayFailed, scene.pduBreakerOn, scene.pduOutletsOn],
  );

  const bom = useMemo(() => buildRackBom(scene, deviceMap, cableMap), [scene, deviceMap, cableMap]);

  const upsRuntimeMin = useMemo(
    () => estimateUpsRuntimeMinutes(scene.upsBatteryWh, bom.totalPowerW),
    [scene.upsBatteryWh, bom.totalPowerW],
  );

  // Filtered device catalog
  const catalogDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDevices
      .filter((d) => {
        if (d.id === 'test-cube' || d.category === 'rack' || d.category === 'test-instrument') return false;
        if (railFilter === 'rack' && !isRackMountable(d)) return false;
        if (railFilter === 'wall-pole' && d.railType !== 'wall' && d.railType !== 'pole') return false;
        if (railFilter === 'all' && scene.sceneMode === 'indoor-rack' && !isRackMountable(d)) return false;

        const ru = parseRuHeight(d);
        if (ruFilter === '1U' && ru !== 1) return false;
        if (ruFilter === '2U' && ru !== 2) return false;
        if (ruFilter === '4U+' && ru < 4) return false;

        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.model.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 48);
  }, [allDevices, search, ruFilter, railFilter, scene.sceneMode]);

  // Map occupied U -> PlacedRackDevice
  const slotMap = useMemo(() => {
    const m = new Map<number, PlacedRackDevice>();
    for (const p of scene.placed) {
      for (const u of occupiedUnits(p)) m.set(u, p);
    }
    return m;
  }, [scene.placed]);

  const switchCamera = (v: RackCameraView) => {
    setCameraView(v);
    setCameraSignal((s) => s + 1);
  };

  const applyPreset = (presetId: string) => {
    const found = RACK_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setScene(structuredClone(found.scene));
    setSelectedUid(null);
    setCameraView('iso');
    setCameraSignal((s) => s + 1);
    showToast(t('rack.toast.loadedPreset', { name: found.fallbackLabel }));
  };

  const mountDeviceAt = (deviceId: string, startU?: number) => {
    const dev = deviceMap.get(deviceId);
    if (!dev) return;
    const heightU = parseRuHeight(dev);
    const targetU = startU ?? findNextFreeSlot(scene.placed, scene.rackHeightU, heightU);
    if (targetU === null) {
      showToast(t('rack.toast.noSpace'));
      return;
    }
    const check = checkRackPlacement(scene.placed, deviceMap, scene.rackHeightU, targetU, heightU);
    if (!check.ok) {
      showToast(
        check.reason === 'overflow'
          ? t('rack.toast.overflow', { u: targetU, h: heightU, max: scene.rackHeightU })
          : t('rack.toast.collision', { name: check.conflictingName ?? '' }),
      );
      return;
    }
    const usedOutlets = new Set(scene.placed.map((p) => p.pduOutlet).filter(Boolean));
    let assignedOutlet: number | undefined;
    if (dev.powerW > 0 && dev.category !== 'ups' && dev.category !== 'pdu') {
      for (let i = 1; i <= 12; i++) {
        if (!usedOutlets.has(i)) {
          assignedOutlet = i;
          break;
        }
      }
      if (!assignedOutlet) assignedOutlet = 1;
    }
    const newItem: PlacedRackDevice = {
      uid: `d-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      deviceId: dev.id,
      startU: targetU,
      heightU,
      powered: true,
      pduOutlet: assignedOutlet,
      labelTag: dev.model.slice(0, 12).toUpperCase(),
      mountedAtMs: Date.now(),
    };
    setScene((prev) => ({ ...prev, placed: [...prev.placed, newItem] }));
    setSelectedUid(newItem.uid);
    showToast(t('rack.toast.mounted', { model: dev.model, u: targetU }));
  };

  const removeDevice = (uid: string) => {
    setScene((prev) => ({
      ...prev,
      placed: prev.placed.filter((p) => p.uid !== uid),
      cables: prev.cables.filter((c) => c.fromUid !== uid && c.toUid !== uid),
    }));
    if (selectedUid === uid) setSelectedUid(null);
  };

  const insertBlankingPanel = (startU: number) => {
    const dev = deviceMap.get('generic-brush-panel-1u');
    if (!dev) return;
    mountDeviceAt(dev.id, startU);
  };

  const saveToLocal = () => {
    try {
      window.localStorage.setItem(RACK_STORAGE_KEY, JSON.stringify(scene));
      showToast(t('rack.toast.saved'));
    } catch {
      showToast(t('rack.toast.saveError'));
    }
  };

  const loadFromLocal = () => {
    try {
      const raw = window.localStorage.getItem(RACK_STORAGE_KEY);
      if (!raw) {
        showToast(t('rack.toast.noSaved'));
        return;
      }
      const parsed = JSON.parse(raw) as RackSceneState;
      if (parsed && parsed.version === 1) {
        setScene(parsed);
        showToast(t('rack.toast.loaded'));
      }
    } catch {
      showToast(t('rack.toast.noSaved'));
    }
  };

  const shareUrl = async () => {
    const encoded = encodeSceneToQuery(scene);
    if (!encoded) return;
    const url = `${window.location.origin}${window.location.pathname}?s=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      window.history.replaceState(null, '', `?s=${encoded}`);
      showToast(t('rack.toast.shared'));
    } catch {
      window.history.replaceState(null, '', `?s=${encoded}`);
      showToast(t('rack.toast.shared'));
    }
  };

  const addCableLink = () => {
    if (!fromUid || !toUid || fromUid === toUid) {
      showToast(t('rack.toast.selectTwoDevices'));
      return;
    }
    const newLink = {
      id: `c-${Date.now()}`,
      kind: linkKind,
      fromUid,
      fromPortId: fromPortId || 'port-1',
      toUid,
      toPortId: toPortId || 'port-1',
      cableId: linkKind === 'power-c13' ? undefined : linkCableId,
      routeStyle,
      label: `${linkKind === 'power-c13' ? 'C13' : linkKind.toUpperCase()}-${scene.cables.length + 1}`,
      fiberLengthKm: linkKind === 'fiber' ? fiberLengthKm : undefined,
      splitterLossDb: linkKind === 'fiber' ? splitterLossDb : undefined,
    };
    setScene((prev) => ({ ...prev, cables: [...prev.cables, newLink] }));
    showToast(t('rack.toast.linkAdded'));
  };

  const copyBom = async (format: 'text' | 'csv') => {
    const content = format === 'csv' ? formatBomCsv(bom) : formatBomText(scene, bom);
    try {
      await navigator.clipboard.writeText(content);
      showToast(format === 'csv' ? t('rack.toast.copiedCsv') : t('rack.toast.copiedText'));
    } catch {
      showToast(t('rack.toast.saveError'));
    }
  };

  const selectedPlaced = scene.placed.find((p) => p.uid === selectedUid);
  const selectedDev = selectedPlaced ? deviceMap.get(selectedPlaced.deviceId) : undefined;
  const pduPct = Math.min(100, Math.round((bom.totalPowerW / Math.max(1, scene.pduCapacityW)) * 100));
  const upsPct = Math.min(100, Math.round((bom.totalPowerW / Math.max(1, scene.upsCapacityW)) * 100));

  const tabs: { id: RackTab; label: string; icon: typeof Server }[] = [
    { id: 'build', label: t('rack.tabs.build'), icon: Server },
    { id: 'power', label: t('rack.tabs.power'), icon: Zap },
    { id: 'cooling', label: t('rack.tabs.cooling'), icon: Fan },
    { id: 'cables', label: t('rack.tabs.cables'), icon: Link2 },
    { id: 'bom', label: t('rack.tabs.bom'), icon: FileSpreadsheet },
  ];

  const fromOpts = getEndpointOptions(
    deviceMap.get(scene.placed.find((p) => p.uid === fromUid)?.deviceId ?? ''),
  );
  const toOpts = getEndpointOptions(
    deviceMap.get(scene.placed.find((p) => p.uid === toUid)?.deviceId ?? ''),
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] w-full flex-col overflow-hidden bg-[#0B1220] text-[#E8ECF2] lg:flex-row">
      {/* Left 3D Stage (~66%) */}
      <div className="relative h-[52%] w-full flex-1 border-b border-slate-800/80 lg:h-full lg:w-[66%] lg:border-b-0 lg:border-r">
        <RackStage3D
          scene={scene}
          deviceMap={deviceMap}
          evaluatedLinks={evaluatedLinks}
          cooling={cooling}
          selectedUid={selectedUid}
          onSelectUid={setSelectedUid}
          cameraView={cameraView}
          cameraSignal={cameraSignal}
          language={lang}
        />

        {/* Top-left floating HUD toolbar (solid 85%+ backing for crisp contrast) */}
        <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0B1220]/90 p-1.5 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setScene((s) => ({ ...s, sceneMode: 'indoor-rack' }))}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition ${
                scene.sceneMode === 'indoor-rack'
                  ? 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/50'
                  : 'text-[#A9B3C1] hover:bg-slate-800 hover:text-[#E8ECF2]'
              }`}
            >
              <Server className="h-3.5 w-3.5" />
              {t('rack.hud.indoorRack')}
            </button>
            <button
              type="button"
              onClick={() => {
                setScene((s) => ({ ...s, sceneMode: 'outdoor-ftth' }));
                setCameraSignal((c) => c + 1);
              }}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition ${
                scene.sceneMode === 'outdoor-ftth'
                  ? 'bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/50'
                  : 'text-[#A9B3C1] hover:bg-slate-800 hover:text-[#E8ECF2]'
              }`}
            >
              <Trees className="h-3.5 w-3.5" />
              {t('rack.hud.outdoorFtth')}
            </button>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0B1220]/90 p-1.5 backdrop-blur-md">
            {(['iso', 'front', 'rear'] as RackCameraView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => switchCamera(v)}
                className={`rounded px-2.5 py-1 text-[13px] font-medium transition ${
                  cameraView === v
                    ? 'bg-slate-700 text-[#E8ECF2]'
                    : 'text-[#A9B3C1] hover:bg-slate-800 hover:text-[#E8ECF2]'
                }`}
              >
                {t(`rack.hud.view.${v}`)}
              </button>
            ))}

            <div className="mx-1 h-4 w-px bg-slate-700" />

            {scene.sceneMode === 'indoor-rack' && (
              <>
                <button
                  type="button"
                  onClick={() => setScene((s) => ({ ...s, doorOpen: !s.doorOpen }))}
                  title={t('rack.hud.doorToggle')}
                  className={`flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition ${
                    scene.doorOpen ? 'text-teal-200' : 'text-[#A9B3C1] hover:bg-slate-800'
                  }`}
                >
                  {scene.doorOpen ? <DoorOpen className="h-4 w-4" /> : <DoorClosed className="h-4 w-4" />}
                  <span className="hidden sm:inline">{t('rack.hud.door')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScene((s) => ({ ...s, hideSidePanels: !s.hideSidePanels }))}
                  title={t('rack.hud.sidePanels')}
                  className={`flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition ${
                    scene.hideSidePanels ? 'text-teal-200' : 'text-[#A9B3C1] hover:bg-slate-800'
                  }`}
                >
                  <PanelLeftClose className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('rack.hud.sides')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScene((s) => ({ ...s, showAirflow: !s.showAirflow }))}
                  title={t('rack.hud.airflow')}
                  className={`flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition ${
                    scene.showAirflow
                      ? scene.fanTrayFailed
                        ? 'bg-red-500/20 text-red-200'
                        : 'bg-cyan-500/20 text-cyan-200'
                      : 'text-[#A9B3C1] hover:bg-slate-800'
                  }`}
                >
                  <Wind className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('rack.hud.airflow')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setScene((s) => ({ ...s, showLabels: !s.showLabels }))}
              title={t('rack.hud.labels')}
              className={`flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition ${
                scene.showLabels ? 'text-teal-200' : 'text-[#A9B3C1] hover:bg-slate-800'
              }`}
            >
              {scene.showLabels ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              <span className="hidden sm:inline">{t('rack.hud.labels')}</span>
            </button>
          </div>
        </div>

        {/* Bottom-left live telemetry chip */}
        <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0B1220]/90 px-3 py-1.5 text-[13px] backdrop-blur-md">
          <span className="font-semibold text-[#E8ECF2]">{scene.name}</span>
          <span className="text-slate-600">|</span>
          <span className="font-mono text-teal-300">
            {bom.usedU}/{scene.rackHeightU}U
          </span>
          <span className="text-slate-600">|</span>
          <span className="font-mono text-[#E8ECF2]">{bom.totalPowerW} W</span>
          <span className="text-slate-600">|</span>
          <span
            className={`font-mono ${
              cooling.fanTrayHealthy ? 'text-cyan-300' : 'font-semibold text-red-300'
            }`}
          >
            {cooling.estimatedExhaustTempC}°C
          </span>
        </div>

        {/* Toast confirmation */}
        {toast && (
          <div className="pointer-events-none absolute bottom-3 right-3 rounded-lg border border-teal-400/60 bg-[#072226]/95 px-3 py-2 text-[13px] font-medium text-teal-100 shadow-lg">
            {toast}
          </div>
        )}
      </div>

      {/* Right Workbench Panel (~34%) */}
      <aside className="flex h-[48%] w-full flex-col bg-[#0F172A] lg:h-full lg:w-[34%] lg:min-w-[380px] lg:max-w-[500px]">
        {/* Header + Save/Load/Share */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-semibold text-[#E8ECF2]">
              {t('rack.title')}
            </h1>
            <p className="truncate text-[13px] text-[#8794A6]">{t('rack.subtitle')}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={saveToLocal}
              title={t('rack.actions.save')}
              className="rounded border border-slate-700 bg-slate-800/80 p-1.5 text-[#A9B3C1] hover:border-teal-400/50 hover:text-teal-200"
            >
              <Save className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={loadFromLocal}
              title={t('rack.actions.load')}
              className="rounded border border-slate-700 bg-slate-800/80 p-1.5 text-[#A9B3C1] hover:border-teal-400/50 hover:text-teal-200"
            >
              <FolderOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={shareUrl}
              title={t('rack.actions.share')}
              className="rounded border border-slate-700 bg-slate-800/80 p-1.5 text-[#A9B3C1] hover:border-teal-400/50 hover:text-teal-200"
            >
              <Share2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* 5-Tab Bar */}
        <div className="grid grid-cols-5 border-b border-slate-800 bg-[#0B1220]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-col items-center gap-1 border-b-2 px-1 py-2 text-[13px] font-medium transition ${
                  active
                    ? 'border-teal-400 bg-slate-900/70 text-teal-200'
                    : 'border-transparent text-[#8794A6] hover:text-[#E8ECF2]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div ref={panelRef} className="flex-1 overflow-y-auto px-4 py-3 text-[14px]">
          {/* ================= BUILD TAB ================= */}
          {activeTab === 'build' && (
            <div className="space-y-4">
              {/* Presets */}
              <section>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#A9B3C1]">
                    {t('rack.build.presets')}
                  </span>
                  <div className="flex items-center gap-1">
                    {([24, 42] as RackHeightU[]).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setScene((s) => ({ ...s, rackHeightU: u }))}
                        className={`rounded px-2 py-0.5 font-mono text-[13px] font-medium ${
                          scene.rackHeightU === u
                            ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/50'
                            : 'bg-slate-800 text-[#8794A6] hover:text-[#E8ECF2]'
                        }`}
                      >
                        {u}U
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RACK_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className={`rounded-md border px-2.5 py-1.5 text-left text-[13px] font-medium transition ${
                        scene.name === p.scene.name
                          ? 'border-teal-400/60 bg-teal-500/15 text-teal-100'
                          : 'border-slate-700/80 bg-slate-800/50 text-[#A9B3C1] hover:border-slate-600 hover:text-[#E8ECF2]'
                      }`}
                    >
                      {t(p.labelKey, { defaultValue: p.fallbackLabel })}
                    </button>
                  ))}
                </div>
              </section>

              {/* Selected device quick card */}
              {selectedPlaced && selectedDev && (
                <section className="rounded-lg border border-teal-500/40 bg-teal-950/20 p-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold text-[#E8ECF2]">
                        {selectedDev.model}
                      </div>
                      <div className="text-[13px] text-[#A9B3C1]">
                        <span className="font-mono text-teal-300">
                          U{selectedPlaced.startU}
                          {selectedPlaced.heightU > 1
                            ? `–U${selectedPlaced.startU + selectedPlaced.heightU - 1}`
                            : ''}
                        </span>{' '}
                        · {selectedDev.powerW} W
                        {needsDeepRails(selectedDev) ? ` · ${t('rack.build.deepRails')}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeDevice(selectedPlaced.uid)}
                      className="rounded p-1 text-red-300 hover:bg-red-500/20"
                      title={t('rack.actions.remove')}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-[#8794A6]" />
                    <input
                      type="text"
                      value={selectedPlaced.labelTag ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setScene((prev) => ({
                          ...prev,
                          placed: prev.placed.map((p) =>
                            p.uid === selectedPlaced.uid ? { ...p, labelTag: val } : p,
                          ),
                        }));
                      }}
                      placeholder={t('rack.build.labelPlaceholder')}
                      className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[13px] text-[#E8ECF2] focus:border-teal-400 focus:outline-none"
                    />
                  </div>
                </section>
              )}

              {/* Catalog Search & Filter */}
              <section className="space-y-2">
                <div className="text-[13px] font-semibold text-[#A9B3C1]">
                  {t('rack.build.catalogHint')}
                </div>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('rack.build.searchPlaceholder')}
                  className="w-full rounded-md border border-slate-700 bg-[#0B1220] px-2.5 py-1.5 text-[14px] text-[#E8ECF2] placeholder-[#8794A6] focus:border-teal-400 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(['all', '1U', '2U', '4U+'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRuFilter(r)}
                      className={`rounded px-2 py-0.5 font-mono text-[13px] ${
                        ruFilter === r
                          ? 'bg-teal-500/25 text-teal-200'
                          : 'bg-slate-800 text-[#8794A6] hover:text-[#E8ECF2]'
                      }`}
                    >
                      {r === 'all' ? t('rack.build.allSizes') : r}
                    </button>
                  ))}
                  {(['all', 'rack', 'wall-pole'] as const).map((rf) => (
                    <button
                      key={rf}
                      type="button"
                      onClick={() => setRailFilter(rf)}
                      className={`rounded px-2 py-0.5 text-[13px] ${
                        railFilter === rf
                          ? 'bg-cyan-500/25 text-cyan-200'
                          : 'bg-slate-800 text-[#8794A6] hover:text-[#E8ECF2]'
                      }`}
                    >
                      {t(`rack.build.rail.${rf}`)}
                    </button>
                  ))}
                </div>
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-md border border-slate-800 bg-[#0B1220] p-1.5">
                  {catalogDevices.map((d) => {
                    const ru = parseRuHeight(d);
                    return (
                      <div
                        key={d.id}
                        draggable
                        onDragStart={() => setDragDeviceId(d.id)}
                        onDragEnd={() => {
                          setDragDeviceId(null);
                          setDragOverU(null);
                        }}
                        className="flex cursor-grab items-center justify-between gap-2 rounded px-2 py-1.5 text-[13px] hover:bg-slate-800/80 active:cursor-grabbing"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[#E8ECF2]">{d.model}</div>
                          <div className="truncate text-[13px] text-[#8794A6]">
                            <span className="font-mono text-teal-300">{ru}U</span> · {d.category} ·{' '}
                            {d.powerW}W
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => mountDeviceAt(d.id)}
                          className="shrink-0 rounded border border-teal-500/40 bg-teal-500/15 p-1 text-teal-200 hover:bg-teal-500/30"
                          title={t('rack.actions.mount')}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Interactive U Elevation Drop Grid */}
              <section>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[#A9B3C1]">
                    {t('rack.build.elevation')} ({scene.rackHeightU}U)
                  </span>
                  <span className="font-mono text-[13px] text-[#8794A6]">
                    {bom.usedU}/{scene.rackHeightU}U
                  </span>
                </div>
                <div className="max-h-60 overflow-y-auto rounded-md border border-slate-800 bg-[#0B1220] p-1">
                  {Array.from({ length: scene.rackHeightU }, (_, idx) => scene.rackHeightU - idx).map(
                    (u) => {
                      const occ = slotMap.get(u);
                      const occDev = occ ? deviceMap.get(occ.deviceId) : undefined;
                      const isOver = dragOverU === u;
                      return (
                        <div
                          key={u}
                          onDragOver={(e) => {
                            if (dragDeviceId) {
                              e.preventDefault();
                              setDragOverU(u);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverU === u) setDragOverU(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (dragDeviceId) {
                              mountDeviceAt(dragDeviceId, u);
                            }
                            setDragDeviceId(null);
                            setDragOverU(null);
                          }}
                          onClick={() => occ && setSelectedUid(occ.uid)}
                          className={`flex h-7 items-center gap-2 border-b border-slate-800/70 px-1.5 text-[13px] transition ${
                            isOver
                              ? 'bg-teal-500/30 text-teal-100'
                              : occ
                                ? selectedUid === occ.uid
                                  ? 'cursor-pointer bg-teal-900/50 text-teal-100'
                                  : 'cursor-pointer bg-slate-800/50 text-[#E8ECF2] hover:bg-slate-800'
                                : 'text-[#8794A6]'
                          }`}
                        >
                          <span className="w-8 shrink-0 font-mono text-[13px] text-[#8794A6]">
                            U{u}
                          </span>
                          <span className="min-w-0 flex-1 truncate">
                            {occ ? occ.labelTag ?? occDev?.model ?? occ.deviceId : t('rack.build.empty')}
                          </span>
                          {occ && occ.startU === u && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeDevice(occ.uid);
                              }}
                              className="rounded p-0.5 text-[#8794A6] hover:text-red-300"
                              title={t('rack.actions.remove')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
              </section>
            </div>
          )}

          {/* ================= POWER TAB ================= */}
          {activeTab === 'power' && (
            <div className="space-y-4">
              {/* Master PDU Breaker */}
              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#0B1220] p-3">
                <div>
                  <div className="text-[14px] font-semibold text-[#E8ECF2]">
                    {t('rack.power.masterBreaker')}
                  </div>
                  <div className="text-[13px] text-[#8794A6]">
                    {scene.pduBreakerOn ? t('rack.power.energized') : t('rack.power.tripped')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScene((s) => ({ ...s, pduBreakerOn: !s.pduBreakerOn }))}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition ${
                    scene.pduBreakerOn
                      ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/50'
                      : 'bg-red-500/20 text-red-200 ring-1 ring-red-400/50'
                  }`}
                >
                  <Power className="h-4 w-4" />
                  {scene.pduBreakerOn ? 'ON' : 'OFF'}
                </button>
              </div>

              {/* PDU Capacity Bar */}
              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0B1220] p-3">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#A9B3C1]">{t('rack.power.pduLoad')}</span>
                  <span className="font-mono text-[#E8ECF2]">
                    {bom.totalPowerW} / {scene.pduCapacityW} W ({pduPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      pduPct > 85 ? 'bg-red-500' : pduPct > 65 ? 'bg-amber-400' : 'bg-teal-400'
                    }`}
                    style={{ width: `${pduPct}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[#A9B3C1]">{t('rack.power.upsLoad')}</span>
                  <span className="font-mono text-[#E8ECF2]">
                    {bom.totalPowerW} / {scene.upsCapacityW} W ({upsPct}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      upsPct > 85 ? 'bg-red-500' : upsPct > 65 ? 'bg-amber-400' : 'bg-cyan-400'
                    }`}
                    style={{ width: `${upsPct}%` }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between rounded bg-slate-900 px-2.5 py-2 text-[13px]">
                  <span className="text-[#A9B3C1]">
                    {t('rack.power.upsRuntime')}{' '}
                    <span className="text-amber-300">({t('rack.power.estimate')})</span>
                  </span>
                  <span className="font-mono font-semibold text-cyan-200">
                    {upsRuntimeMin !== null ? `~${upsRuntimeMin} min` : '—'}
                  </span>
                </div>
              </div>

              {/* Per-outlet C13/C14 switches */}
              <div>
                <div className="mb-2 text-[13px] font-semibold text-[#A9B3C1]">
                  {t('rack.power.outletsTitle')}
                </div>
                <div className="space-y-1.5">
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((outlet) => {
                    const isOn = scene.pduOutletsOn[outlet] ?? true;
                    const devs = scene.placed.filter((p) => p.pduOutlet === outlet);
                    const label = devs
                      .map((p) => p.labelTag ?? deviceMap.get(p.deviceId)?.model ?? '')
                      .filter(Boolean)
                      .join(', ');
                    return (
                      <div
                        key={outlet}
                        className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#0B1220] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-[13px] font-semibold text-[#E8ECF2]">
                            C13 #{outlet}
                          </span>
                          <span className="ml-2 truncate text-[13px] text-[#8794A6]">
                            {label || t('rack.power.unassigned')}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setScene((s) => ({
                              ...s,
                              pduOutletsOn: { ...s.pduOutletsOn, [outlet]: !isOn },
                            }))
                          }
                          className={`shrink-0 rounded px-2.5 py-0.5 font-mono text-[13px] font-medium ${
                            isOn && scene.pduBreakerOn
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-slate-800 text-[#8794A6]'
                          }`}
                        >
                          {isOn ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= COOLING TAB ================= */}
          {activeTab === 'cooling' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-800 bg-[#0B1220] p-3">
                  <div className="text-[13px] text-[#8794A6]">{t('rack.cooling.intake')}</div>
                  <div className="mt-1 font-mono text-xl font-semibold text-cyan-300">
                    {cooling.ambientTempC}°C
                  </div>
                </div>
                <div
                  className={`rounded-lg border p-3 ${
                    cooling.fanTrayHealthy
                      ? 'border-slate-800 bg-[#0B1220]'
                      : 'border-red-500/60 bg-red-950/30'
                  }`}
                >
                  <div className="text-[13px] text-[#8794A6]">{t('rack.cooling.exhaust')}</div>
                  <div
                    className={`mt-1 font-mono text-xl font-semibold ${
                      cooling.fanTrayHealthy ? 'text-amber-300' : 'text-red-300'
                    }`}
                  >
                    {cooling.estimatedExhaustTempC}°C
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#0B1220] p-3">
                <div>
                  <div className="text-[14px] font-semibold text-[#E8ECF2]">
                    {t('rack.cooling.airflowPattern')}
                  </div>
                  <div className="text-[13px] text-[#8794A6]">
                    {cooling.airflowPattern === 'front-to-back'
                      ? t('rack.cooling.frontToBack')
                      : t('rack.cooling.mixed')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScene((s) => ({ ...s, showAirflow: !s.showAirflow }))}
                  className={`rounded px-2.5 py-1 text-[13px] font-medium ${
                    scene.showAirflow
                      ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-cyan-400/50'
                      : 'bg-slate-800 text-[#A9B3C1]'
                  }`}
                >
                  {scene.showAirflow ? t('rack.cooling.arrowsOn') : t('rack.cooling.arrowsOff')}
                </button>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-700 bg-[#0B1220] p-3">
                <div>
                  <div className="text-[14px] font-semibold text-[#E8ECF2]">
                    {t('rack.cooling.fanFailure')}
                  </div>
                  <div className="text-[13px] text-[#8794A6]">
                    {t('rack.cooling.fanFailureDesc')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setScene((s) => ({
                      ...s,
                      fanTrayFailed: !s.fanTrayFailed,
                      showAirflow: true,
                    }))
                  }
                  className={`rounded px-3 py-1.5 text-[13px] font-semibold ${
                    scene.fanTrayFailed
                      ? 'bg-red-500/25 text-red-200 ring-1 ring-red-400/60'
                      : 'bg-slate-800 text-[#A9B3C1] hover:text-[#E8ECF2]'
                  }`}
                >
                  {scene.fanTrayFailed ? t('rack.cooling.failed') : t('rack.cooling.healthy')}
                </button>
              </div>

              {/* Alerts */}
              <section className="space-y-2">
                <div className="text-[13px] font-semibold text-[#A9B3C1]">
                  {t('rack.cooling.alertsTitle')} ({cooling.alerts.length})
                </div>
                {cooling.alerts.length === 0 ? (
                  <div className="flex items-center gap-2 rounded border border-emerald-500/30 bg-emerald-950/20 p-2.5 text-[13px] text-emerald-200">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    {t('rack.cooling.noAlerts')}
                  </div>
                ) : (
                  cooling.alerts.map((al) => (
                    <div
                      key={al.id}
                      className={`flex items-start gap-2 rounded border p-2.5 text-[13px] ${
                        al.severity === 'critical'
                          ? 'border-red-500/50 bg-red-950/30 text-red-100'
                          : 'border-amber-500/40 bg-amber-950/25 text-amber-100'
                      }`}
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{al.message}</span>
                    </div>
                  ))
                )}
              </section>

              {/* Blanking Panel Suggestions */}
              <section className="space-y-2">
                <div className="text-[13px] font-semibold text-[#A9B3C1]">
                  {t('rack.cooling.blankingTitle')} ({cooling.blankingSuggestions.length})
                </div>
                {cooling.blankingSuggestions.map((sg) => (
                  <div
                    key={`${sg.startU}-${sg.endU}`}
                    className="flex items-center justify-between gap-2 rounded border border-slate-700 bg-[#0B1220] p-2.5"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[13px] font-semibold text-teal-200">
                        U{sg.startU}
                        {sg.endU > sg.startU ? `–U${sg.endU}` : ''}
                      </div>
                      <div className="text-[13px] text-[#A9B3C1]">{sg.reason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => insertBlankingPanel(sg.startU)}
                      className="shrink-0 rounded border border-teal-400/50 bg-teal-500/15 px-2 py-1 text-[13px] font-medium text-teal-100 hover:bg-teal-500/25"
                    >
                      {t('rack.cooling.insertBlank')}
                    </button>
                  </div>
                ))}
              </section>
            </div>
          )}

          {/* ================= CABLES TAB ================= */}
          {activeTab === 'cables' && (
            <div className="space-y-4">
              {/* Add Cable Link Form */}
              <section className="space-y-2 rounded-lg border border-slate-800 bg-[#0B1220] p-3">
                <div className="text-[13px] font-semibold text-[#A9B3C1]">
                  {t('rack.cables.addTitle')}
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['fiber', 'copper', 'power-c13'] as RackLinkKind[]).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setLinkKind(k);
                        setLinkCableId(
                          k === 'fiber' ? 'fiber-sm-g652d-lc-upc-duplex' : 'utp-cat6',
                        );
                      }}
                      className={`rounded px-2 py-1 text-[13px] font-medium ${
                        linkKind === k
                          ? 'bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/50'
                          : 'bg-slate-800 text-[#8794A6]'
                      }`}
                    >
                      {t(`rack.cables.kind.${k}`)}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={fromUid}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setFromUid(uid);
                      const opts = getEndpointOptions(
                        deviceMap.get(scene.placed.find((p) => p.uid === uid)?.deviceId ?? ''),
                      );
                      setFromPortId(opts[0]?.id ?? '');
                    }}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-[13px] text-[#E8ECF2]"
                  >
                    {scene.placed.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        U{p.startU} {p.labelTag ?? deviceMap.get(p.deviceId)?.model}
                      </option>
                    ))}
                  </select>
                  <select
                    value={fromPortId}
                    onChange={(e) => setFromPortId(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-[13px] text-[#E8ECF2]"
                  >
                    {fromOpts.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={toUid}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setToUid(uid);
                      const opts = getEndpointOptions(
                        deviceMap.get(scene.placed.find((p) => p.uid === uid)?.deviceId ?? ''),
                      );
                      setToPortId(opts[0]?.id ?? '');
                    }}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-[13px] text-[#E8ECF2]"
                  >
                    {scene.placed.map((p) => (
                      <option key={p.uid} value={p.uid}>
                        U{p.startU} {p.labelTag ?? deviceMap.get(p.deviceId)?.model}
                      </option>
                    ))}
                  </select>
                  <select
                    value={toPortId}
                    onChange={(e) => setToPortId(e.target.value)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-[13px] text-[#E8ECF2]"
                  >
                    {toOpts.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                {linkKind === 'fiber' && (
                  <div className="grid grid-cols-2 gap-1.5 text-[13px]">
                    <label className="flex flex-col gap-0.5 text-[#8794A6]">
                      {t('rack.cables.lengthKm')}
                      <input
                        type="number"
                        step="0.5"
                        min="0.01"
                        max="80"
                        value={fiberLengthKm}
                        onChange={(e) => setFiberLengthKm(Number(e.target.value) || 0.01)}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[#E8ECF2]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5 text-[#8794A6]">
                      {t('rack.cables.splitterDb')}
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="32"
                        value={splitterLossDb}
                        onChange={(e) => setSplitterLossDb(Number(e.target.value) || 0)}
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[#E8ECF2]"
                      />
                    </label>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <select
                    value={routeStyle}
                    onChange={(e) => setRouteStyle(e.target.value as CableRouteStyle)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[13px] text-[#E8ECF2]"
                  >
                    <option value="brush-panel">{t('rack.cables.routeBrush')}</option>
                    <option value="direct">{t('rack.cables.routeDirect')}</option>
                  </select>
                  <button
                    type="button"
                    onClick={addCableLink}
                    className="flex items-center gap-1 rounded bg-teal-500/25 px-3 py-1.5 text-[13px] font-semibold text-teal-100 ring-1 ring-teal-400/50 hover:bg-teal-500/35"
                  >
                    <Plus className="h-4 w-4" />
                    {t('rack.cables.addBtn')}
                  </button>
                </div>
              </section>

              {/* Evaluated Links List */}
              <section className="space-y-2">
                <div className="text-[13px] font-semibold text-[#A9B3C1]">
                  {t('rack.cables.activeLinks')} ({evaluatedLinks.length})
                </div>
                {evaluatedLinks.map((ev) => {
                  const badgeClass =
                    ev.verdict === 'PASS'
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40'
                      : ev.verdict === 'WARN'
                        ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                        : 'bg-red-500/20 text-red-200 border-red-500/40';
                  const Icon =
                    ev.verdict === 'PASS'
                      ? CheckCircle2
                      : ev.verdict === 'WARN'
                        ? AlertTriangle
                        : XCircle;
                  return (
                    <div
                      key={ev.link.id}
                      className="rounded-md border border-slate-800 bg-[#0B1220] p-2.5 text-[13px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 font-mono font-semibold text-[#E8ECF2]">
                          <span
                            className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[12px] ${badgeClass}`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                            {ev.verdict}
                          </span>
                          <span>{ev.link.label ?? ev.link.kind}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setScene((s) => ({
                              ...s,
                              cables: s.cables.filter((c) => c.id !== ev.link.id),
                            }))
                          }
                          className="rounded p-0.5 text-[#8794A6] hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-[#A9B3C1]">{ev.reason}</p>
                      {ev.budget && (
                        <div className="mt-1 font-mono text-[13px] text-cyan-300">
                          Rx {ev.budget.estimatedRxDbm} dBm · Loss {ev.budget.totalLossDb} dB
                        </div>
                      )}
                      {ev.fix && (
                        <p className="mt-1 text-amber-200">
                          {t('rack.cables.fix')}: {ev.fix}
                        </p>
                      )}
                    </div>
                  );
                })}
              </section>
            </div>
          )}

          {/* ================= BOM TAB ================= */}
          {activeTab === 'bom' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded border border-slate-800 bg-[#0B1220] p-2.5 text-center">
                  <div className="text-[13px] text-[#8794A6]">{t('rack.bom.devices')}</div>
                  <div className="font-mono text-lg font-semibold text-[#E8ECF2]">
                    {bom.totalDevices}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#0B1220] p-2.5 text-center">
                  <div className="text-[13px] text-[#8794A6]">{t('rack.bom.cables')}</div>
                  <div className="font-mono text-lg font-semibold text-[#E8ECF2]">
                    {bom.totalCables}
                  </div>
                </div>
                <div className="rounded border border-slate-800 bg-[#0B1220] p-2.5 text-center">
                  <div className="text-[13px] text-[#8794A6]">{t('rack.bom.uUsed')}</div>
                  <div className="font-mono text-lg font-semibold text-teal-300">
                    {bom.usedU}/{scene.rackHeightU}U
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyBom('text')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-[13px] font-medium text-[#E8ECF2] hover:border-teal-400/50"
                >
                  <ClipboardCopy className="h-4 w-4" />
                  {t('rack.bom.copyText')}
                </button>
                <button
                  type="button"
                  onClick={() => copyBom('csv')}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-teal-500/40 bg-teal-500/15 px-3 py-1.5 text-[13px] font-medium text-teal-100 hover:bg-teal-500/25"
                >
                  <Download className="h-4 w-4" />
                  {t('rack.bom.copyCsv')}
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0B1220]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-[#8794A6]">
                      <th className="px-2.5 py-2 font-medium">{t('rack.bom.colItem')}</th>
                      <th className="px-2 py-2 text-right font-medium">{t('rack.bom.colQty')}</th>
                      <th className="px-2 py-2 text-right font-medium">U</th>
                      <th className="px-2.5 py-2 text-right font-medium">W</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bom.rows.map((r, i) => (
                      <tr key={i} className="border-b border-slate-800/60 last:border-b-0">
                        <td className="px-2.5 py-2 text-[#E8ECF2]">
                          <div className="font-medium">{r.label}</div>
                          <div className="text-[12px] text-[#8794A6]">{r.category}</div>
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-[#E8ECF2]">{r.qty}</td>
                        <td className="px-2 py-2 text-right font-mono text-teal-300">
                          {r.uTotal > 0 ? `${r.uTotal}U` : '—'}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-[#A9B3C1]">
                          {r.powerW > 0 ? r.powerW : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0B1220] px-3 py-2 text-[13px]">
                <span className="text-[#A9B3C1]">
                  {t('rack.bom.totalWeight')}:{' '}
                  <strong className="font-mono text-[#E8ECF2]">{bom.totalWeightKg} kg</strong>
                </span>
                <span className="text-[#A9B3C1]">
                  {t('rack.bom.freeU')}:{' '}
                  <strong className="font-mono text-teal-300">{bom.freeU}U</strong>
                </span>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
export default RackLabPage;

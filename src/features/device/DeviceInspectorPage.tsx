import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Layers,
  MoreHorizontal,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import {
  getBrandById,
  getCables,
  getDeviceById,
  getDeviceHotspots,
  getDevices,
  getModuleById,
  getModules,
} from '../../data/loader';
import { getEffectiveDimensionsMM, getReferenceDeviceById } from '../../data/referenceLoader';
import type { DeviceFaceData, FaceName, QuizQuestionData } from '../../data/schemas';
import { canConnect } from '../../engine/compatibility';
import { getDeviceTourStops, LED_SCENARIO_GUIDES } from '../../engine/deviceInsights';
import { getDeviceProvenance } from '../../engine/devicePhaseU3';
import type { SourceSelection } from '../../engine/portCompatibilityScanner';
import { Viewer, type ViewerHandle } from '../../three/Viewer';
import { FACE_LABELS, FACE_NAMES } from '../../three/builders/chassis/faceCoordinates';
import { useAppStore, type LedScenario } from '../../store/useAppStore';
import { PortCompatibilityDrawer } from '../connect/PortCompatibilityDrawer';
import { PortDeepPanel } from './PortDeepPanel';
import { ModuleDeepPanel } from './ModuleDeepPanel';
import { Faceplate2DSvg } from './Faceplate2DSvg';
import { PortsAndLedSection } from './PortsAndLedSection';
import { InternalsPanel } from './InternalsPanel';
import { ConfigCliPanel } from './ConfigCliPanel';
import { ConnectPowerPanel } from './ConnectPowerPanel';
import { FaultsPlaybookPanel } from './FaultsPlaybookPanel';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { ReportWrongInfoButton } from '../../ui/SourceBadge';
import { Accordion, Card, Tabs } from '../../ui/primitives';

function summarizeFace(faceData?: DeviceFaceData): string {
  if (!faceData) return 'Standard shell';
  if (faceData.intentionallyEmpty) return 'Smooth / empty';
  const ports = faceData.elements
    .filter((e) => e.kind === 'port')
    .reduce((acc, e) => acc + (e.props?.portCount ?? 1), 0);
  const psus = faceData.elements.filter((e) => e.kind === 'psu-bay').length;
  const fans = faceData.elements.filter((e) => e.kind === 'fan').length;
  const vents = faceData.elements.filter((e) => e.kind === 'vent').length;
  const cards = faceData.elements.filter((e) => e.kind === 'line-card-slot').length;
  const buttons = faceData.elements.filter((e) => e.kind === 'button').length;
  const mounts = faceData.elements.filter(
    (e) => e.kind === 'wallBracket' || e.kind === 'rackEar' || e.kind === 'foot',
  ).length;
  const antennas = faceData.elements.filter((e) => e.kind === 'antenna').length;

  const parts: string[] = [];
  if (ports > 0) parts.push(`${ports} port${ports > 1 ? 's' : ''}`);
  if (cards > 0) parts.push(`${cards} slot${cards > 1 ? 's' : ''}`);
  if (psus > 0) parts.push(`${psus} PSU`);
  if (fans > 0) parts.push(`${fans} fan${fans > 1 ? 's' : ''}`);
  if (antennas > 0) parts.push(`${antennas} ant`);
  if (buttons > 0) parts.push(`${buttons} btn`);
  if (vents > 0 && parts.length < 2) parts.push('vents');
  if (mounts > 0 && parts.length < 2) parts.push(`${mounts} mount`);
  return parts.length > 0 ? parts.slice(0, 3).join(' · ') : `${faceData.elements.length} detail`;
}

type PrimaryTab = 'overview' | 'ports' | 'modules' | 'connect' | 'learn' | 'more';
type MoreSubTab = 'internals' | 'config' | 'faults';
type CameraPreset = FaceName | 'iso';

const VIEW_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'iso', label: 'Iso' },
  { id: 'front', label: 'Front' },
  { id: 'rear', label: 'Rear' },
  { id: 'top', label: 'Top' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
];

function normalToFace(normal: [number, number, number]): FaceName {
  const [nx, ny, nz] = normal;
  if (Math.abs(nx) >= Math.abs(ny) && Math.abs(nx) >= Math.abs(nz)) {
    return nx >= 0 ? 'right' : 'left';
  }
  if (Math.abs(ny) >= Math.abs(nx) && Math.abs(ny) >= Math.abs(nz)) {
    return ny >= 0 ? 'top' : 'bottom';
  }
  return nz >= 0 ? 'front' : 'rear';
}

function buildFallbackQuiz(category: string): QuizQuestionData[] {
  if (category === 'olt' || category === 'onu') {
    return [
      {
        id: 'pon-1',
        question: 'Which wavelengths does standard GPON use for downstream and upstream?',
        options: [
          '1490 nm downstream / 1310 nm upstream',
          '850 nm downstream / 1310 nm upstream',
          '1550 nm downstream / 1550 nm upstream',
        ],
        correctIndex: 0,
        explanation:
          'ITU-T G.984 GPON transmits downstream at 1490 nm and receives burst-mode upstream at 1310 nm (with 1550 nm reserved for optional RF video overlay).',
      },
      {
        id: 'pon-2',
        question: 'Why are subscriber ONU PON ports commonly green SC/APC instead of blue SC/UPC?',
        options: [
          'APC 8° angled ferrules reduce back-reflection (>60 dB return loss) on shared PON trees',
          'Green SC/APC ports carry 48V DC power over fiber',
          'SC/APC only works on multi-mode OM3 cables',
        ],
        correctIndex: 0,
        explanation:
          'An 8-degree angled APC ferrule directs reflections into the fiber cladding rather than back into the shared OLT laser cavity.',
      },
      {
        id: 'pon-3',
        question: 'What is the typical optical Rx target range for healthy GPON ONU registration?',
        options: ['-3 dBm to -6 dBm', '-16 dBm to -25 dBm', '-35 dBm to -40 dBm'],
        correctIndex: 1,
        explanation:
          'Most Class B+/C+ ONUs overload above -8 dBm and lose sync around -28 to -30 dBm; -16 to -25 dBm provides safe link margin.',
      },
    ];
  }

  return [
    {
      id: 'gen-1',
      question: 'When pairing single-fiber BiDi transceivers or media converters, what rule applies?',
      options: [
        'Both ends must use identical Tx wavelengths (e.g. 1310/1550 to 1310/1550)',
        'Side A Tx must equal Side B Rx (e.g. 1310/1550 paired with 1550/1310)',
        'BiDi modules require two separate OS2 fibers',
      ],
      correctIndex: 1,
      explanation:
        'Single-fiber WDM BiDi links require opposite Tx/Rx wavelength pairs so each transmitter feeds the remote receiver filter.',
    },
    {
      id: 'gen-2',
      question: 'Which fiber standard should be used with 10GBASE-LR (1310 nm) SFP+ optics?',
      options: [
        'Aqua OM3/OM4 Multi-Mode fiber',
        'Yellow OS2 Single-Mode (G.652D/G.657A2) fiber',
        'Cat6a UTP copper cable',
      ],
      correctIndex: 1,
      explanation:
        '10GBASE-LR operates at 1310 nm over 9/125 µm single-mode fiber (yellow OS2 jacket).',
    },
    {
      id: 'gen-3',
      question: 'What is the standard RJ45 maximum copper reach for 1000BASE-T Ethernet?',
      options: ['30 meters', '100 meters', '550 meters'],
      correctIndex: 1,
      explanation:
        'TIA/EIA-568 specifies 100 meters maximum channel length for 1000BASE-T over Cat5e/Cat6 UTP.',
    },
  ];
}

export function DeviceInspectorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const viewerRef = useRef<ViewerHandle>(null);
  const viewerStageRef = useRef<HTMLDivElement>(null);
  const viewMenuRef = useRef<HTMLDivElement>(null);
  const toolsMenuRef = useRef<HTMLDivElement>(null);
  const statusPopoverRef = useRef<HTMLDivElement>(null);
  const reportAnchorRef = useRef<HTMLDivElement>(null);
  const idleTimerRef = useRef<number | null>(null);

  const devices = getDevices();
  const modules = getModules();
  const cables = getCables();

  const device = getDeviceById(id ?? '') ?? devices[0];
  const brand = getBrandById(device.brand);
  const reference = useMemo(() => getReferenceDeviceById(device.id), [device.id]);
  const effectiveDims = useMemo(() => getEffectiveDimensionsMM(device), [device]);
  const hotspots = useMemo(() => getDeviceHotspots(device), [device]);

  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const hoveredHotspotId = useAppStore((s) => s.hoveredHotspotId);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);
  const setHoveredHotspotId = useAppStore((s) => s.setHoveredHotspotId);
  const qualityMode = useAppStore((s) => s.qualityMode);
  const setQualityMode = useAppStore((s) => s.setQualityMode);
  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const setExplodeAmount = useAppStore((s) => s.setExplodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const setXrayMode = useAppStore((s) => s.setXrayMode);
  const forceFallbackBox = useAppStore((s) => s.forceFallbackBox);
  const setForceFallbackBox = useAppStore((s) => s.setForceFallbackBox);
  const ledPowerOn = useAppStore((s) => s.ledPowerOn);
  const setLedPowerOn = useAppStore((s) => s.setLedPowerOn);
  const ledScenario = useAppStore((s) => s.ledScenario);
  const setLedScenario = useAppStore((s) => s.setLedScenario);
  const tourActive = useAppStore((s) => s.tourActive);
  const setTourActive = useAppStore((s) => s.setTourActive);
  const tourStepIndex = useAppStore((s) => s.tourStepIndex);
  const setTourStepIndex = useAppStore((s) => s.setTourStepIndex);
  const toggleCompareId = useAppStore((s) => s.toggleCompareId);
  const compareIds = useAppStore((s) => s.compareIds);
  const cameraPreset = useAppStore((s) => s.cameraPreset);
  const setCameraPreset = useAppStore((s) => s.setCameraPreset);

  const [active2dFace, setActive2dFace] = useState<FaceName>('front');
  const [activeTab, setActiveTab] = useState<PrimaryTab>('overview');
  const [moreSubTab, setMoreSubTab] = useState<MoreSubTab>('internals');
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [analyzerOpen, setAnalyzerOpen] = useState(false);
  const [analyzerSource, setAnalyzerSource] = useState<SourceSelection | null>(null);
  const [selectedDeepModuleId, setSelectedDeepModuleId] = useState<string>('');

  // Floating viewer pill state (auto-hide after 3 s idle)
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [explodeOpen, setExplodeOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [toolbarVisible, setToolbarVisible] = useState(true);

  const anyPopoverOpen = viewMenuOpen || toolsMenuOpen || explodeOpen;

  const pokeToolbar = useCallback(() => {
    setToolbarVisible(true);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    if (anyPopoverOpen || tourActive) return;
    idleTimerRef.current = window.setTimeout(() => {
      setToolbarVisible(false);
    }, 3000);
  }, [anyPopoverOpen, tourActive]);

  useEffect(() => {
    pokeToolbar();
    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
    };
  }, [pokeToolbar]);

  // Close viewer popovers on outside click / Escape
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (viewMenuRef.current && !viewMenuRef.current.contains(target)) {
        setViewMenuOpen(false);
      }
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(target)) {
        setToolsMenuOpen(false);
      }
      if (statusPopoverRef.current && !statusPopoverRef.current.contains(target)) {
        setStatusOpen(false);
      }
    };
    const KEY_TO_PRESET: Record<string, CameraPreset> = {
      '0': 'iso',
      '1': 'front',
      '2': 'rear',
      '3': 'top',
      '4': 'bottom',
      '5': 'left',
      '6': 'right',
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setViewMenuOpen(false);
        setToolsMenuOpen(false);
        setExplodeOpen(false);
        setStatusOpen(false);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const preset = KEY_TO_PRESET[e.key];
      if (preset) {
        setCameraPreset(preset);
        if (preset !== 'iso') setActive2dFace(preset);
      }
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [setCameraPreset]);

  // Quick Connect State
  const [portAId, setPortAId] = useState<string>(device.ports[0]?.id ?? '');
  const [targetDeviceId, setTargetDeviceId] = useState<string>(
    devices.find((d) => d.id !== device.id)?.id ?? device.id,
  );
  const targetDevice = useMemo(
    () => devices.find((d) => d.id === targetDeviceId) ?? devices[0],
    [devices, targetDeviceId],
  );
  const [portBId, setPortBId] = useState<string>(targetDevice.ports[0]?.id ?? '');
  const [cableId, setCableId] = useState<string>('');

  useEffect(() => {
    setSelectedHotspotId(null);
    setHoveredHotspotId(null);
    setTourActive(false);
    setTourStepIndex(0);
    setSelectedDeepModuleId('');
    setPortAId(device.ports[0]?.id ?? '');
    setQuizAnswers({});
    setActive2dFace('front');
  }, [device.id, device.ports, setHoveredHotspotId, setSelectedHotspotId, setTourActive, setTourStepIndex]);

  useEffect(() => {
    if (cameraPreset !== 'iso') {
      setActive2dFace(cameraPreset);
    }
  }, [cameraPreset]);

  useEffect(() => {
    if (!selectedHotspotId) return;
    const h = hotspots.find((x) => x.id === selectedHotspotId);
    if (h) {
      setActive2dFace(normalToFace(h.normal));
    }
  }, [hotspots, selectedHotspotId]);

  const selectedHotspot = useMemo(
    () => hotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [hotspots, selectedHotspotId],
  );

  const compatibleModules = useMemo(() => {
    const accepted = new Set(device.slots.flatMap((s) => s.acceptedModuleTypes));
    return modules.filter((m) => accepted.has(m.type));
  }, [device.slots, modules]);

  const activeDeepModule = useMemo(() => {
    if (selectedDeepModuleId) {
      return getModuleById(selectedDeepModuleId) ?? compatibleModules[0] ?? modules[0];
    }
    return compatibleModules[0] ?? modules[0];
  }, [compatibleModules, modules, selectedDeepModuleId]);

  const tourStops = useMemo(() => getDeviceTourStops(device), [device]);
  const activeTourStop = tourActive ? tourStops[Math.min(tourStepIndex, tourStops.length - 1)] : null;
  const activeLedGuide = LED_SCENARIO_GUIDES[ledScenario];

  const quizQuestions = useMemo(
    () => device.quiz ?? buildFallbackQuiz(device.category),
    [device.category, device.quiz],
  );

  const portA = device.ports.find((p) => p.id === portAId) ?? device.ports[0];
  const portB = targetDevice.ports.find((p) => p.id === portBId) ?? targetDevice.ports[0];
  const selectedCable = cables.find((c) => c.id === cableId);
  const connectResult = useMemo(
    () => canConnect(portA, portB, selectedCable),
    [portA, portB, selectedCable],
  );

  const defaultAnalyzerSource = useMemo<SourceSelection | null>(() => {
    if (selectedHotspot?.kind === 'port') {
      const matchedPort = device.ports.find((p) => p.id === selectedHotspot.id);
      if (matchedPort) return { kind: 'port', port: matchedPort };
    }
    if (selectedHotspot?.kind === 'slot') {
      const matchedSlot = device.slots.find((s) => s.id === selectedHotspot.id);
      if (matchedSlot) {
        return {
          kind: 'slot',
          slot: matchedSlot,
          module: matchedSlot.defaultModuleId
            ? getModuleById(matchedSlot.defaultModuleId)
            : compatibleModules[0],
        };
      }
    }
    if (portA) return { kind: 'port', port: portA };
    if (device.slots[0]) {
      const s = device.slots[0];
      return {
        kind: 'slot',
        slot: s,
        module: s.defaultModuleId ? getModuleById(s.defaultModuleId) : compatibleModules[0],
      };
    }
    return null;
  }, [compatibleModules, device.ports, device.slots, portA, selectedHotspot]);

  const openPortAnalyzer = (overrideSource?: SourceSelection) => {
    const chosen = overrideSource ?? defaultAnalyzerSource;
    if (!chosen) return;
    setAnalyzerSource(chosen);
    setAnalyzerOpen(true);
  };

  const deviceProvenance = useMemo(
    () => getDeviceProvenance(device, reference, reference?.verified),
    [device, reference],
  );

  const isFullyVerified = deviceProvenance.kind === 'verified' && !device.unverified;
  const isCompared = compareIds.includes(device.id);

  const triggerReportModal = () => {
    const btn = reportAnchorRef.current?.querySelector('button');
    if (btn) btn.click();
  };

  const primaryTabs = useMemo(
    () => [
      { id: 'overview' as const, label: 'Overview' },
      { id: 'ports' as const, label: 'Ports' },
      { id: 'modules' as const, label: 'Modules' },
      { id: 'connect' as const, label: 'Connect' },
      { id: 'learn' as const, label: 'Learn' },
      { id: 'more' as const, label: 'More' },
    ],
    [],
  );

  const currentViewLabel =
    VIEW_OPTIONS.find((v) => v.id === cameraPreset)?.label ?? 'Iso';

  return (
    <div className="flex h-[calc(100vh-64px)] flex-col lg:flex-row overflow-hidden bg-[#0B0F17]">
      {/* Left = 3D Viewer (~65% width, full height) */}
      <div
        ref={viewerStageRef}
        onPointerMove={pokeToolbar}
        onPointerDown={pokeToolbar}
        onFocus={pokeToolbar}
        onTouchStart={pokeToolbar}
        className="relative min-h-[340px] flex-1 lg:w-[65%] lg:flex-none"
      >
        <Viewer ref={viewerRef} device={device} hideHud />

        {/* Guided Tour Floating Callout (Solid — no backdrop-blur over WebGL) */}
        {activeTourStop && (
          <div className="pointer-events-auto absolute top-4 left-4 right-4 sm:right-auto sm:max-w-md z-20 rounded-[16px] border border-[#22D3EE]/40 bg-[#111827]/95 p-4 shadow-[var(--shadow-calm)] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs text-[#22D3EE] tabular-nums">
                Tour · {tourStepIndex + 1} / {tourStops.length}
              </span>
              <button
                type="button"
                onClick={() => setTourActive(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Exit
              </button>
            </div>
            <div className="text-sm font-semibold text-slate-100">{activeTourStop.title}</div>
            <p className="text-xs leading-relaxed text-slate-300">
              <GlossaryText text={activeTourStop.description} maxHighlights={4} />
            </p>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                disabled={tourStepIndex === 0}
                onClick={() => setTourStepIndex(Math.max(0, tourStepIndex - 1))}
                className="inline-flex items-center gap-1 rounded-[10px] border border-white/[0.08] bg-[#172033] px-3 py-1.5 text-xs text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Prev
              </button>
              <button
                type="button"
                onClick={() => {
                  if (tourStepIndex + 1 >= tourStops.length) {
                    setTourActive(false);
                  } else {
                    setTourStepIndex(tourStepIndex + 1);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-[10px] bg-[#22D3EE] px-3.5 py-1.5 text-xs font-semibold text-[#0B0F17] hover:bg-[#38DFFA] cursor-pointer"
              >
                {tourStepIndex + 1 >= tourStops.length ? 'Finish' : 'Next'}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Minimal Floating Viewer Toolbar Pill (auto-hides after 3s idle, solid bg — NO backdrop-blur over WebGL) */}
        <div
          data-testid="viewer-floating-toolbar"
          data-visible={String(toolbarVisible || anyPopoverOpen)}
          className={`pointer-events-none absolute inset-x-0 bottom-5 z-20 flex justify-center px-4 transition-opacity duration-300 ease-out ${
            toolbarVisible || anyPopoverOpen ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="pointer-events-auto relative flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111827]/95 p-1.5 shadow-[var(--shadow-calm)]">
            {/* 1. View cube dropdown (Front/Rear/Top/Bottom/Left/Right/Iso) */}
            <div ref={viewMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={viewMenuOpen}
                aria-haspopup="menu"
                data-testid="viewer-view-dropdown"
                onClick={() => {
                  setViewMenuOpen((v) => !v);
                  setToolsMenuOpen(false);
                  setExplodeOpen(false);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-[#172033] cursor-pointer"
              >
                <Box className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
                <span>{currentViewLabel}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                    viewMenuOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {viewMenuOpen && (
                <div
                  role="menu"
                  className="absolute bottom-full left-0 mb-2 w-36 rounded-[14px] border border-white/[0.1] bg-[#111827]/95 p-1.5 shadow-[var(--shadow-calm)]"
                >
                  {VIEW_OPTIONS.map((opt) => {
                    const active = cameraPreset === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setCameraPreset(opt.id);
                          if (opt.id !== 'iso') setActive2dFace(opt.id);
                          setViewMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                            : 'text-slate-300 hover:bg-[#172033] hover:text-white'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-[#22D3EE]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="h-4 w-px bg-white/[0.08]" aria-hidden="true" />

            {/* 2. Explode (popover slider keeps pill tiny) */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={explodeOpen}
                onClick={() => {
                  setExplodeOpen((v) => !v);
                  setViewMenuOpen(false);
                  setToolsMenuOpen(false);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                  explodeAmount > 0 || explodeOpen
                    ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                    : 'text-slate-200 hover:bg-[#172033]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Explode</span>
              </button>

              {explodeOpen && (
                <div className="absolute bottom-full left-1/2 mb-2 w-48 -translate-x-1/2 rounded-[14px] border border-white/[0.1] bg-[#111827]/95 p-3 shadow-[var(--shadow-calm)] space-y-2">
                  <div className="flex items-center justify-between font-mono text-[11px] text-slate-300">
                    <span>Explode</span>
                    <span className="text-[#22D3EE] tabular-nums">
                      {Math.round(explodeAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Explode amount"
                    min={0}
                    max={1}
                    step={0.05}
                    value={explodeAmount}
                    onChange={(e) => setExplodeAmount(Number(e.target.value))}
                    className="w-full accent-[#22D3EE]"
                  />
                </div>
              )}
            </div>

            {/* 3. X-Ray */}
            <button
              type="button"
              aria-pressed={xrayMode}
              onClick={() => setXrayMode(!xrayMode)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                xrayMode
                  ? 'bg-[#22D3EE]/16 text-[#22D3EE]'
                  : 'text-slate-200 hover:bg-[#172033]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">X-Ray</span>
            </button>

            {/* 4. Tour */}
            <button
              type="button"
              aria-pressed={tourActive}
              onClick={() => {
                if (tourActive) {
                  setTourActive(false);
                } else {
                  setTourStepIndex(0);
                  setTourActive(true);
                }
              }}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                tourActive
                  ? 'bg-[#22D3EE] text-[#0B0F17] font-semibold'
                  : 'text-slate-200 hover:bg-[#172033]'
              }`}
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Tour</span>
            </button>

            <div className="h-4 w-px bg-white/[0.08]" aria-hidden="true" />

            {/* 5. Tools Popover (LED simulator, Box mode, Quality, Reset, Screenshot) */}
            <div ref={toolsMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={toolsMenuOpen}
                data-testid="viewer-tools-btn"
                onClick={() => {
                  setToolsMenuOpen((v) => !v);
                  setViewMenuOpen(false);
                  setExplodeOpen(false);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer ${
                  toolsMenuOpen
                    ? 'bg-[#172033] text-[#22D3EE]'
                    : 'text-slate-200 hover:bg-[#172033]'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tools</span>
              </button>

              {toolsMenuOpen && (
                <div
                  data-testid="viewer-tools-popover"
                  className="absolute right-0 bottom-full mb-2 w-64 rounded-[16px] border border-white/[0.1] bg-[#111827]/95 p-3.5 shadow-[var(--shadow-calm)] space-y-3"
                >
                  {/* LED Simulator */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-300">LED Simulator</span>
                      <button
                        type="button"
                        onClick={() => setLedPowerOn(!ledPowerOn)}
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium cursor-pointer ${
                          ledPowerOn
                            ? 'bg-[#34D399]/16 text-[#34D399]'
                            : 'bg-[#F87171]/16 text-[#F87171]'
                        }`}
                      >
                        {ledPowerOn ? 'PWR ON' : 'PWR OFF'}
                      </button>
                    </div>
                    <select
                      aria-label="LED simulator state"
                      value={ledScenario}
                      onChange={(e) => setLedScenario(e.target.value as LedScenario)}
                      className="w-full rounded-[10px] border border-white/[0.08] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                    >
                      <option value="normal">Normal</option>
                      <option value="link-down">Link Down</option>
                      <option value="los">LOS Alarm</option>
                      <option value="flapping">Link Flapping</option>
                      <option value="rogue-onu">Rogue ONU</option>
                      <option value="overheating">Overheating</option>
                      <option value="psu-fail">PSU Fail</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 border-t border-white/[0.06] pt-3">
                    <button
                      type="button"
                      onClick={() => setForceFallbackBox(!forceFallbackBox)}
                      className={`rounded-[10px] border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        forceFallbackBox
                          ? 'border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#22D3EE]'
                          : 'border-white/[0.06] bg-[#172033] text-slate-300 hover:text-white'
                      }`}
                    >
                      {forceFallbackBox ? 'Exit Box' : 'Box Mode'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setQualityMode(qualityMode === 'high' ? 'low' : 'high')}
                      className={`rounded-[10px] border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                        qualityMode === 'low'
                          ? 'border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#22D3EE]'
                          : 'border-white/[0.06] bg-[#172033] text-slate-300 hover:text-white'
                      }`}
                    >
                      {qualityMode === 'low' ? 'Low Qual' : 'High Qual'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        viewerRef.current?.resetCamera();
                        setToolsMenuOpen(false);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        viewerRef.current?.captureScreenshot();
                        setToolsMenuOpen(false);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-white/[0.06] bg-[#172033] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      Shot
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right = Calm Inspector Panel (~35% width) */}
      <aside
        className="w-full lg:w-[35%] lg:min-w-[360px] lg:max-w-[540px] shrink-0 overflow-y-auto border-t lg:border-t-0 lg:border-l border-white/[0.06] bg-[#111827] p-5 sm:p-6 space-y-5"
        aria-label="Hardware inspection panel"
      >
        {/* Header with ONE status chip + popover details */}
        <div className="space-y-2 border-b border-white/[0.06] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              {brand?.name ?? device.brand} · {device.formFactor}
            </span>
            <div className="flex items-center gap-3">
              <div ref={reportAnchorRef} className="inline-flex">
                <ReportWrongInfoButton
                  deviceId={device.id}
                  deviceName={device.name}
                  activeTab={activeTab}
                  triggerLabel="Report"
                  variant="link"
                />
              </div>
              <button
                type="button"
                onClick={() => toggleCompareId(device.id)}
                className="text-xs text-slate-300 hover:text-[#22D3EE] whitespace-nowrap cursor-pointer"
              >
                {isCompared ? 'Compared ✓' : '+ Compare'}
              </button>
              <Link to="/catalog" className="text-[#22D3EE] hover:underline whitespace-nowrap">
                Catalog
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-slate-100">{device.name}</h1>

            {/* ONE status chip near title with provenance details in popover */}
            <div ref={statusPopoverRef} className="relative">
              <button
                type="button"
                aria-expanded={statusOpen}
                onClick={() => setStatusOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  isFullyVerified
                    ? 'border-[#34D399]/35 bg-[#34D399]/10 text-[#34D399]'
                    : 'border-white/[0.12] bg-[#172033] text-slate-300'
                }`}
              >
                {isFullyVerified ? (
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" aria-hidden="true" />
                )}
                {isFullyVerified ? 'Verified' : 'Partly verified'}
              </button>

              {statusOpen && (
                <div
                  role="dialog"
                  aria-label="Verification details"
                  className="absolute left-0 top-full z-30 mt-2 w-72 rounded-[14px] border border-white/[0.1] bg-[#0B0F17] p-3.5 text-xs shadow-[var(--shadow-calm)] space-y-1.5"
                >
                  <div className="font-semibold text-slate-100">
                    {isFullyVerified ? 'Datasheet verified' : 'Partial verification'}
                  </div>
                  <p className="leading-relaxed text-slate-400">
                    {deviceProvenance.note ??
                      'Mechanical dimensions and primary port specs follow vendor documentation. Tiny amber dots indicate specific uncertain values.'}
                  </p>
                  {deviceProvenance.sourceUrl && (
                    <a
                      href={deviceProvenance.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block pt-1 text-[#22D3EE] hover:underline"
                    >
                      Open source reference →
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <p className="font-mono text-xs text-slate-400 tabular-nums">
            {device.model} · {effectiveDims.width} × {effectiveDims.height} × {effectiveDims.depth} mm
          </p>
        </div>

        {/* ONE clean tab row: Overview, Ports, Modules, Connect, Learn, More */}
        <Tabs
          compact
          items={primaryTabs}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Device inspector sections"
          layoutId="inspector-tabs"
        />

        {/* Subtle active LED alarm banner only when non-normal */}
        {(ledScenario !== 'normal' || !ledPowerOn) && (
          <div className="rounded-[12px] border border-[#FBBF24]/30 bg-[#FBBF24]/10 px-3.5 py-2.5 text-xs text-slate-200 flex items-center justify-between gap-3">
            <span>
              LED: <strong>{!ledPowerOn ? 'Power Off' : activeLedGuide.label}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setLedPowerOn(true);
                setLedScenario('normal');
              }}
              className="text-xs font-medium text-[#22D3EE] hover:underline cursor-pointer shrink-0"
            >
              Reset
            </button>
          </div>
        )}

        {/* Selected Hotspot Deep Panel */}
        {selectedHotspot && (() => {
          if (selectedHotspot.kind === 'port') {
            const matchedPort = device.ports.find((p) => p.id === selectedHotspot.id);
            if (matchedPort) {
              return (
                <div className="space-y-2">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedHotspotId(null)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Close Port Panel ✕
                    </button>
                  </div>
                  <PortDeepPanel
                    device={device}
                    target={{ kind: 'port', port: matchedPort }}
                    allCables={cables}
                    allModules={modules}
                    onAnalyzeCompatibility={() =>
                      openPortAnalyzer({ kind: 'port', port: matchedPort })
                    }
                    onSelectModuleDeep={(modId) => {
                      setSelectedDeepModuleId(modId);
                      setActiveTab('modules');
                    }}
                  />
                </div>
              );
            }
          }

          if (selectedHotspot.kind === 'slot') {
            const matchedSlot = device.slots.find((s) => s.id === selectedHotspot.id);
            if (matchedSlot) {
              const slotMod = matchedSlot.defaultModuleId
                ? getModuleById(matchedSlot.defaultModuleId)
                : compatibleModules[0];
              return (
                <div className="space-y-2">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedHotspotId(null)}
                      className="text-xs text-slate-400 hover:text-white cursor-pointer"
                    >
                      Close Slot Panel ✕
                    </button>
                  </div>
                  <PortDeepPanel
                    device={device}
                    target={{ kind: 'slot', slot: matchedSlot, module: slotMod }}
                    allCables={cables}
                    allModules={modules}
                    onAnalyzeCompatibility={() =>
                      openPortAnalyzer({ kind: 'slot', slot: matchedSlot, module: slotMod })
                    }
                    onSelectModuleDeep={(modId) => {
                      setSelectedDeepModuleId(modId);
                      setActiveTab('modules');
                    }}
                  />
                </div>
              );
            }
          }

          return (
            <div className="rounded-[14px] border border-[#22D3EE]/35 bg-[#22D3EE]/10 p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium text-[#22D3EE] uppercase">
                    {selectedHotspot.kind}
                  </p>
                  <h2 className="text-sm font-semibold text-slate-100">
                    {selectedHotspot.label}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedHotspotId(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">
                <GlossaryText text={selectedHotspot.whatIsIt} maxHighlights={4} />
              </p>
            </div>
          );
        })()}

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-slate-200">What is it</h2>
              <p className="text-sm leading-[1.6] text-slate-300">
                <GlossaryText text={device.whatIsIt} />
              </p>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-sm font-semibold text-slate-200">Typical ISP role</h2>
              <p className="text-sm leading-[1.6] text-slate-300">
                <GlossaryText text={device.typicalIspRole} />
              </p>
            </div>

            {/* Key specs as a crisp 2-column grid (6 most important) */}
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-200">Key specifications</h2>
              <dl className="grid grid-cols-2 gap-3 rounded-[14px] bg-[#0B0F17]/75 p-4 text-xs">
                <div className="space-y-0.5">
                  <dt className="text-slate-500">Form factor</dt>
                  <dd className="font-mono text-slate-100">{device.formFactor}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    Dimensions
                    {device.unverified && (
                      <span
                        title="Estimated mechanical dimensions — verify against vendor drawing"
                        className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]"
                      />
                    )}
                  </dt>
                  <dd className="font-mono text-slate-100 tabular-nums">
                    {effectiveDims.width} × {effectiveDims.height} × {effectiveDims.depth} mm
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    Weight
                    {!device.weightKg && (
                      <span
                        title="Weight not documented in local datasheet"
                        className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]"
                      />
                    )}
                  </dt>
                  <dd className="font-mono text-slate-100 tabular-nums">
                    {device.weightKg ? `${device.weightKg} kg` : '—'}
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-slate-500">Power input</dt>
                  <dd className="font-mono text-slate-100">{device.powerInput}</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-slate-500 flex items-center gap-1.5">
                    Max power
                    {device.unverified && (
                      <span
                        title="Approximate power draw"
                        className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]"
                      />
                    )}
                  </dt>
                  <dd className="font-mono text-slate-100 tabular-nums">{device.powerW} W</dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-slate-500">Ports &amp; slots</dt>
                  <dd className="font-mono text-slate-100 tabular-nums">
                    {device.ports.length} ports · {device.slots.length} slots
                  </dd>
                </div>
              </dl>
            </div>

            {/* Collapsed Faceplate Map Accordion (default CLOSED) */}
            {(device.faces || reference) && (
              <Accordion
                title="Faceplate map"
                subtitle="6-face coverage & 2D blueprint"
                defaultOpen={false}
              >
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {FACE_NAMES.map((face: FaceName) => {
                      const active = active2dFace === face;
                      const refFace = reference?.faces[face];
                      const isMissing = refFace?.coverageStatus === 'missing';
                      return (
                        <button
                          key={face}
                          type="button"
                          onClick={() => {
                            setCameraPreset(face);
                            setActive2dFace(face);
                          }}
                          className={`rounded-[10px] border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#A5F3FC]'
                              : 'border-white/[0.06] bg-[#0B0F17]/70 text-slate-300 hover:bg-[#172033]'
                          }`}
                        >
                          <div className="text-xs font-medium">{FACE_LABELS[face]}</div>
                          <div className="truncate font-mono text-[10px] text-slate-500">
                            {isMissing ? (
                              <span>Reference photo needed</span>
                            ) : (
                              summarizeFace(device.faces?.[face])
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {reference?.faces[active2dFace]?.coverageStatus === 'missing' && (
                    <div className="flex items-center justify-between gap-2 rounded-[10px] border border-dashed border-white/[0.1] bg-[#0B0F17]/50 px-3 py-2 text-xs text-slate-400">
                      <span>Reference photo needed for {FACE_LABELS[active2dFace]}</span>
                      <button
                        type="button"
                        onClick={triggerReportModal}
                        className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline shrink-0 cursor-pointer"
                      >
                        <Upload className="h-3 w-3" aria-hidden="true" />
                        Upload
                      </button>
                    </div>
                  )}

                  <Faceplate2DSvg
                    deviceName={device.name}
                    deviceUnverified={device.unverified}
                    reference={reference}
                    hotspots={hotspots}
                    activeFace={active2dFace}
                    selectedHotspotId={selectedHotspotId}
                    hoveredHotspotId={hoveredHotspotId}
                    onSelectFace={(face) => {
                      setActive2dFace(face);
                      setCameraPreset(face);
                    }}
                    onSelectCallout={(hotspotId, face) => {
                      setSelectedHotspotId(hotspotId);
                      setCameraPreset(face);
                    }}
                    onHoverCallout={setHoveredHotspotId}
                    onRequestReport={() => triggerReportModal()}
                  />
                </div>
              </Accordion>
            )}

            <Accordion title="Use cases" defaultOpen={false}>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
                {device.useCases.map((u, i) => (
                  <li key={i}>
                    <GlossaryText text={u} maxHighlights={4} />
                  </li>
                ))}
              </ul>
            </Accordion>

            <Accordion title="Datasheet note" defaultOpen={false}>
              <p className="text-xs leading-relaxed text-slate-400">
                <GlossaryText text={device.datasheetNote} />
              </p>
            </Accordion>

            <Accordion title="All specs" defaultOpen={false}>
              <dl className="divide-y divide-white/[0.06] text-xs">
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-slate-400">Brand / Model</dt>
                  <dd className="font-mono text-slate-100">
                    {brand?.name ?? device.brand} {device.model}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-slate-400">Category</dt>
                  <dd className="font-mono text-slate-100 capitalize">{device.category}</dd>
                </div>
                <div className="flex justify-between gap-4 py-2">
                  <dt className="text-slate-400">LED Indicators</dt>
                  <dd className="font-mono text-slate-100 tabular-nums">{device.leds.length}</dd>
                </div>
                {device.macSerialNote && (
                  <div className="space-y-1 py-2">
                    <dt className="text-slate-400">MAC &amp; Serial Label</dt>
                    <dd className="text-slate-300 leading-relaxed">
                      <GlossaryText text={device.macSerialNote} maxHighlights={4} />
                    </dd>
                  </div>
                )}
              </dl>
            </Accordion>
          </div>
        )}

        {/* TAB 2: PORTS */}
        {activeTab === 'ports' && (
          <PortsAndLedSection
            key={device.id}
            device={device}
            reference={reference}
            modules={modules}
            hotspots={hotspots}
            selectedHotspotId={selectedHotspotId}
            ledScenario={ledScenario}
            ledPowerOn={ledPowerOn}
            onSelectPort={(hotspotId, face) => {
              setSelectedHotspotId(hotspotId);
              setCameraPreset(face);
              setActive2dFace(face);
            }}
            onHoverPort={setHoveredHotspotId}
            onSetLedScenario={setLedScenario}
            onSetLedPowerOn={setLedPowerOn}
            onOpenAnalyzer={defaultAnalyzerSource ? () => openPortAnalyzer() : undefined}
          />
        )}

        {/* TAB 3: MODULES */}
        {activeTab === 'modules' && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-200">
              Transceivers &amp; Pluggable Cages
            </h2>

            {device.slots.length === 0 ? (
              <Card variant="raised" className="p-4 text-xs text-slate-400 space-y-2">
                <p>
                  This device uses fixed integrated ports and has no pluggable SFP/SFP+/QSFP+ cages.
                </p>
                <p className="text-slate-300">
                  You can still inspect any transceiver module from the catalog below:
                </p>
              </Card>
            ) : (
              <div className="space-y-2">
                {device.slots.map((slot) => (
                  <Card key={slot.id} variant="raised" className="p-3.5 text-xs space-y-1">
                    <div className="font-medium text-slate-100">{slot.label}</div>
                    <div className="font-mono text-xs text-[#22D3EE]">
                      Accepts: {slot.acceptedModuleTypes.join(', ')}
                    </div>
                    {slot.notes && (
                      <p className="text-slate-400 leading-relaxed">
                        <GlossaryText text={slot.notes} maxHighlights={4} />
                      </p>
                    )}
                  </Card>
                ))}
              </div>
            )}

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-slate-300">
                Inspect Optical / Copper Transceiver
              </span>
              <select
                value={activeDeepModule.id}
                onChange={(e) => setSelectedDeepModuleId(e.target.value)}
                className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
              >
                {modules.map((mod) => {
                  const acceptedHere = compatibleModules.some((cm) => cm.id === mod.id);
                  return (
                    <option key={mod.id} value={mod.id}>
                      {device.slots.length > 0 ? (acceptedHere ? '✓ ' : '✕ ') : ''}
                      {mod.name} ({mod.type} · {mod.speed})
                    </option>
                  );
                })}
              </select>
            </label>

            {activeDeepModule && (
              <ModuleDeepPanel
                module={activeDeepModule}
                allDevices={devices}
                currentDeviceId={device.id}
              />
            )}
          </div>
        )}

        {/* TAB 4: CONNECT */}
        {activeTab === 'connect' && (
          <ConnectPowerPanel
            key={device.id}
            device={device}
            allDevices={devices}
            allCables={cables}
            allModules={modules}
            portA={portA}
            targetDevice={targetDevice}
            portB={portB}
            cableId={cableId}
            connectResult={connectResult}
            onChangePortA={setPortAId}
            onChangeTargetDevice={(nextDevId) => {
              const next = devices.find((d) => d.id === nextDevId);
              setTargetDeviceId(nextDevId);
              setPortBId(next?.ports[0]?.id ?? '');
            }}
            onChangePortB={setPortBId}
            onChangeCable={setCableId}
            onOpenAnalyzer={openPortAnalyzer}
          />
        )}

        {/* TAB 5: LEARN */}
        {activeTab === 'learn' && (
          <div className="space-y-5">
            <div className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-200">
                Key Takeaways &amp; Field Habits
              </h2>
              <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-300">
                {device.commonFaults.map((fault, idx) => (
                  <li key={idx}>
                    <GlossaryText text={fault} maxHighlights={4} />
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              <h2 className="text-sm font-semibold text-slate-200">Quick Check (3 Questions)</h2>
              {quizQuestions.map((q, qIdx) => {
                const chosen = quizAnswers[q.id];
                const answered = chosen !== undefined;
                return (
                  <Card key={q.id} variant="raised" className="space-y-2.5 p-4">
                    <p className="text-sm font-medium text-slate-100">
                      {qIdx + 1}. <GlossaryText text={q.question} maxHighlights={4} />
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = chosen === optIdx;
                        const isRight = optIdx === q.correctIndex;
                        let style =
                          'border-white/[0.06] bg-[#0B0F17]/75 text-slate-200 hover:bg-[#111827]';
                        if (answered && isSelected && isRight) {
                          style = 'border-[#34D399]/60 bg-[#34D399]/15 text-[#A7F3D0]';
                        } else if (answered && isSelected && !isRight) {
                          style = 'border-[#F87171]/60 bg-[#F87171]/15 text-[#FECACA]';
                        } else if (answered && isRight) {
                          style = 'border-[#34D399]/40 bg-[#34D399]/10 text-[#A7F3D0]';
                        }
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                            }
                            className={`block w-full rounded-[12px] border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <p className="text-xs leading-relaxed text-slate-400">
                        <GlossaryText text={q.explanation} maxHighlights={4} />
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 6: MORE (contains Internals, Config, Faults) */}
        {activeTab === 'more' && (
          <div className="space-y-5">
            <div
              role="group"
              aria-label="Additional inspector sections"
              className="flex items-center gap-1.5 rounded-full bg-[#0B0F17] p-1 border border-white/[0.06]"
            >
              {(
                [
                  { id: 'internals', label: 'Internals' },
                  { id: 'config', label: 'Config CLI' },
                  { id: 'faults', label: 'Faults' },
                ] as const
              ).map((sub) => {
                const active = moreSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setMoreSubTab(sub.id)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#22D3EE] text-[#0B0F17] font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <MoreHorizontal className="h-3 w-3 hidden" aria-hidden="true" />
                    {sub.label}
                  </button>
                );
              })}
            </div>

            {moreSubTab === 'internals' && (
              <InternalsPanel
                key={device.id}
                device={device}
                reference={reference}
                xrayMode={xrayMode}
                explodeAmount={explodeAmount}
                onToggleOpenCase={(open) => {
                  setXrayMode(open);
                  setExplodeAmount(open ? 0.78 : 0);
                }}
              />
            )}

            {moreSubTab === 'config' && <ConfigCliPanel key={device.id} device={device} />}

            {moreSubTab === 'faults' && (
              <FaultsPlaybookPanel
                key={device.id}
                device={device}
                onSimulateLed={(scenario) => {
                  setLedScenario(scenario);
                  setCameraPreset('front');
                }}
              />
            )}
          </div>
        )}
      </aside>

      {analyzerSource && (
        <PortCompatibilityDrawer
          open={analyzerOpen}
          onClose={() => setAnalyzerOpen(false)}
          sourceDevice={device}
          source={analyzerSource}
          onLoadPairInConnectLab={(pair) => {
            const params = new URLSearchParams({
              deviceA: device.id,
              kindA: analyzerSource.kind,
              targetA:
                analyzerSource.kind === 'port' ? analyzerSource.port.id : analyzerSource.slot.id,
              deviceB: pair.targetDeviceId,
              kindB: pair.targetKind,
              targetB: pair.targetId,
            });
            if (analyzerSource.kind === 'slot' && analyzerSource.module) {
              params.set('modA', analyzerSource.module.id);
            }
            if (pair.moduleId) {
              params.set('modB', pair.moduleId);
            }
            navigate(`/connect?${params.toString()}`);
          }}
        />
      )}
    </div>
  );
}

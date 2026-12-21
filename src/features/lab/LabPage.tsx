import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { animate, ANIME_EASES, stagger, useMotionReduced } from '../../anim';
import {
  ArrowLeftRight,
  Cable,
  Camera,
  ChevronLeft,
  ChevronRight,
  Cpu,
  GitBranch,
  Layers,
  Microscope,
  Move,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  PlugZap,
  Radio,
  RotateCcw,
  Ruler,
  Scissors,
  Sparkles,
  Wrench,
  ZoomIn,
} from 'lucide-react';
import { LAB_PARTS, getLabPartById } from '../../three/builders/parts/partCatalog';
import type {
  LabBuilderProps,
  LabHotspotExtended,
  LabPartId,
  LightPathMode,
} from '../../three/builders/parts/types';
import {
  WALKTHROUGH_STEPS,
  type WalkthroughKind,
} from '../../three/builders/parts/AssemblyWalkthrough3D';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { useAppStore } from '../../store/useAppStore';
import { useLocale } from '../../lib/i18nFormat';
import { localizePart } from '../../data/i18n';
import { playMechanicalClick } from './labAudio';
import { LabViewport3D, type SectionCutAxis } from './LabViewport3D';
import { FiberInspectionScopePanel } from './FiberInspectionScopePanel';
import { CompareModeViewport } from './CompareModeViewport';
import { PartKnowledgePanel } from './PartKnowledgePanel';

export type LabMode = 'explode' | 'section' | 'insert' | 'measure' | 'scope' | 'compare';

const SPLIT_RATIOS = ['1:2', '1:4', '1:8', '1:16', '1:32', '1:64'] as const;

const SWATCH_HEX: Record<string, string> = {
  blue: '#2563EB',
  yellow: '#EAB308',
  green: '#10B981',
  orange: '#F97316',
  grey: '#64748B',
  black: '#1E293B',
  aqua: '#06B6D4',
};

function partIcon(id: LabPartId) {
  switch (id) {
    case 'rj45-assembly':
      return PlugZap;
    case 'utp-cable':
      return Cable;
    case 'fiber-cross-section':
      return Layers;
    case 'fiber-connector':
      return Sparkles;
    case 'patch-cord':
      return Cable;
    case 'transceiver-module':
      return Radio;
    case 'plc-splitter':
      return GitBranch;
    case 'onu-stick-pcb':
      return Cpu;
    default:
      return Wrench;
  }
}

function shortPartName(id: LabPartId, fallback: string): string {
  switch (id) {
    case 'rj45-assembly':
      return 'RJ45 Pair';
    case 'utp-cable':
      return 'UTP Cable';
    case 'fiber-cross-section':
      return 'Fiber Layers';
    case 'fiber-connector':
      return 'Connectors';
    case 'patch-cord':
      return 'Patch Cord';
    case 'transceiver-module':
      return 'SFP / SFP+';
    case 'plc-splitter':
      return 'PLC Splitter';
    case 'onu-stick-pcb':
      return 'ONU / Stick';
    default:
      return fallback;
  }
}

function getVariantOptions(partId: LabPartId): Array<{ id: string; label: string }> {
  switch (partId) {
    case 'rj45-assembly':
      return [
        { id: 'mated', label: 'Mated' },
        { id: 'plug', label: 'Plug' },
        { id: 'jack', label: 'Jack' },
      ];
    case 'utp-cable':
      return [
        { id: 'cat5e', label: 'Cat5e' },
        { id: 'cat6', label: 'Cat6' },
        { id: 'cat6a', label: 'Cat6a' },
      ];
    case 'fiber-cross-section':
      return [
        { id: 'smf-9', label: 'SMF 9µm' },
        { id: 'mmf-50', label: 'MMF 50µm' },
        { id: 'mmf-62.5', label: '62.5µm' },
      ];
    case 'fiber-connector':
      return [
        { id: 'SC', label: 'SC' },
        { id: 'LC', label: 'LC' },
        { id: 'FC', label: 'FC' },
        { id: 'ST', label: 'ST' },
      ];
    case 'patch-cord':
      return [
        { id: 'patch-cord', label: 'Patch' },
        { id: 'pigtail', label: 'Pigtail' },
      ];
    case 'transceiver-module':
      return [
        { id: 'SFP+', label: 'SFP+' },
        { id: 'QSFP+', label: 'QSFP+' },
        { id: 'GPON-OLT', label: 'GPON' },
      ];
    case 'plc-splitter':
      return [
        { id: 'abs-box', label: 'ABS Box' },
        { id: 'steel-tube', label: 'Mini Tube' },
      ];
    case 'onu-stick-pcb':
      return [
        { id: 'open-onu-pcb', label: 'ONU PCB' },
        { id: 'sfp-stick', label: 'SFP Stick' },
      ];
    default:
      return [];
  }
}

function getColorSwatches(partId: LabPartId): string[] {
  switch (partId) {
    case 'rj45-assembly':
      return ['blue', 'yellow', 'green', 'orange', 'grey', 'black'];
    case 'utp-cable':
      return ['blue', 'yellow', 'grey', 'aqua'];
    case 'patch-cord':
      return ['yellow', 'aqua', 'orange', 'blue'];
    case 'transceiver-module':
      return ['blue', 'black', 'yellow', 'green', 'aqua'];
    default:
      return [];
  }
}

function SwatchRow({
  colors,
  activeColor,
  onSelect,
}: {
  colors: string[];
  activeColor?: string;
  onSelect: (color: string) => void;
}) {
  if (colors.length === 0) return null;
  return (
    <div className="flex items-center gap-2" role="group" aria-label="Color swatches">
      {colors.map((col) => {
        const active = activeColor === col;
        return (
          <button
            key={col}
            type="button"
            title={col.charAt(0).toUpperCase() + col.slice(1)}
            aria-label={`Color ${col}`}
            aria-pressed={active}
            onClick={() => onSelect(col)}
            style={{ backgroundColor: SWATCH_HEX[col] ?? '#64748B' }}
            className={`h-5 w-5 rounded-full transition-transform cursor-pointer ${
              active
                ? 'scale-110 ring-2 ring-[#22D3EE] ring-offset-2 ring-offset-[#111827]'
                : 'opacity-80 ring-1 ring-white/20 hover:opacity-100 hover:scale-105'
            }`}
          />
        );
      })}
    </div>
  );
}

export function LabPage() {
  const { t, language, isBn, n } = useLocale('labs');
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParam = searchParams.get('part') as LabPartId | null;
  const initialPart = getLabPartById(initialParam ?? 'rj45-assembly');

  const [partId, setPartId] = useState<LabPartId>(initialPart.id);
  const [partProps, setPartProps] = useState<LabBuilderProps>(initialPart.defaultProps);
  const [labMode, setLabMode] = useState<LabMode>('explode');
  const [modePanelOpen, setModePanelOpen] = useState(false);
  const [turntable, setTurntable] = useState(true);
  const [macroMode, setMacroMode] = useState(false);
  const [resetTick, setResetTick] = useState(0);

  // Right inspector starts open on desktop, closed to a thin handle on mobile
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  );

  // Section Cut state
  const [sectionAxis, setSectionAxis] = useState<SectionCutAxis>('off');
  const [sectionOffsetMm, setSectionOffsetMm] = useState(
    initialPart.sectionCutDefaults.defaultOffsetMm,
  );

  // Assembly Walkthrough state (inside Insert / Assembly mode)
  const [walkthroughActive, setWalkthroughActive] = useState(false);
  const [walkthroughKind, setWalkthroughKind] = useState<WalkthroughKind>(
    initialPart.walkthroughType ?? 'rj45-crimp',
  );
  const [walkthroughStep, setWalkthroughStep] = useState(0);

  // Measure Tool state
  const [measurePointsMm, setMeasurePointsMm] = useState<[number, number, number][]>([]);

  // Insert / Remove audio-visual snap feedback
  const [snapToast, setSnapToast] = useState<string | null>(null);
  const snapTimerRef = useRef<number | null>(null);
  const screenshotFnRef = useRef<(() => void) | null>(null);
  const railRef = useRef<HTMLElement>(null);
  const variantGroupRef = useRef<HTMLDivElement>(null);
  const variantPillRef = useRef<HTMLSpanElement>(null);
  const variantPillMountedRef = useRef(false);
  const reducedMotion = useMotionReduced();

  const qualityMode = useAppStore((s) => s.qualityMode);
  const moveToolActive = useAppStore((s) => s.moveToolActive);
  const setMoveToolActive = useAppStore((s) => s.setMoveToolActive);
  const setQualityMode = useAppStore((s) => s.setQualityMode);
  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);
  const setHoveredHotspotId = useAppStore((s) => s.setHoveredHotspotId);

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;
  const rawActivePart = useMemo(() => getLabPartById(partId), [partId]);
  const activePart = useMemo(() => localizePart(rawActivePart, language), [rawActivePart, language]);

  const selectedHotspot = useMemo(
    () =>
      (activePart.hotspots.find((h) => h.id === selectedHotspotId) as
        | LabHotspotExtended
        | undefined) ?? null,
    [activePart.hotspots, selectedHotspotId],
  );

  // Esc key returns smoothly from Zoom-to-part or clears Measure points / closes mode panel
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedHotspotId) {
          setSelectedHotspotId(null);
        } else if (measurePointsMm.length > 0) {
          setMeasurePointsMm([]);
        } else if (modePanelOpen) {
          setModePanelOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [measurePointsMm.length, modePanelOpen, selectedHotspotId, setSelectedHotspotId]);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
    };
  }, []);

  const selectPart = useCallback(
    (nextId: LabPartId) => {
      const def = getLabPartById(nextId);
      setPartId(def.id);
      setPartProps(def.defaultProps);
      setSelectedHotspotId(null);
      setHoveredHotspotId(null);
      setMeasurePointsMm([]);
      setSectionAxis('off');
      setSectionOffsetMm(def.sectionCutDefaults.defaultOffsetMm);
      setWalkthroughActive(false);
      if (def.walkthroughType) {
        setWalkthroughKind(def.walkthroughType);
        setWalkthroughStep(0);
      }
      if (labMode === 'scope' || labMode === 'compare') {
        setLabMode('explode');
        setModePanelOpen(false);
      }
      setResetTick(0);
      setSearchParams({ part: def.id }, { replace: true });
    },
    [labMode, setHoveredHotspotId, setSearchParams, setSelectedHotspotId],
  );

  const selectMode = useCallback(
    (next: LabMode) => {
      const togglingSame = labMode === next && next !== 'scope' && next !== 'compare';
      if (togglingSame) {
        setModePanelOpen((o) => !o);
        return;
      }

      setLabMode(next);
      setModePanelOpen(next !== 'scope' && next !== 'compare');
      setWalkthroughActive(false);

      if (next === 'section') {
        setSectionAxis(activePart.sectionCutDefaults.axis);
        setSectionOffsetMm(activePart.sectionCutDefaults.defaultOffsetMm);
        setTurntable(false);
      } else {
        setSectionAxis('off');
      }

      if (next === 'measure') {
        setMeasurePointsMm([]);
        setTurntable(false);
      }

      if (next === 'insert') {
        setWalkthroughKind(activePart.walkthroughType ?? 'rj45-crimp');
        setWalkthroughStep(0);
      }
    },
    [activePart, labMode],
  );

  const updateProp = <K extends keyof LabBuilderProps>(key: K, value: LabBuilderProps[K]) => {
    setPartProps((prev) => ({ ...prev, [key]: value }));
  };

  const handleInsertToggle = () => {
    const nextInserted = !(partProps.inserted ?? true);
    updateProp('inserted', nextInserted);
    playMechanicalClick(partId === 'transceiver-module' ? 'sfp' : 'latch');
    setSnapToast(nextInserted ? 'CLICK · Latched & Seated' : 'Released · Ejected');
    if (snapTimerRef.current !== null) window.clearTimeout(snapTimerRef.current);
    snapTimerRef.current = window.setTimeout(() => setSnapToast(null), 1600);
  };

  const handleInsertSeatedEvent = useCallback(
    (seated: boolean) => {
      if (seated) {
        playMechanicalClick(partId === 'transceiver-module' ? 'sfp' : 'snap');
      }
    },
    [partId],
  );

  const addMeasurePoint = useCallback((pt: [number, number, number]) => {
    setMeasurePointsMm((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]));
  }, []);

  const measureDistanceMm = useMemo(() => {
    if (measurePointsMm.length !== 2) return null;
    const [a, b] = measurePointsMm;
    return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }, [measurePointsMm]);

  const supportsInsertToggle =
    partId === 'rj45-assembly' || partId === 'fiber-connector' || partId === 'transceiver-module';
  const supportsLightPath =
    partId === 'fiber-cross-section' || partId === 'patch-cord' || partId === 'plc-splitter';

  const variantOptions = useMemo(() => getVariantOptions(activePart.id), [activePart.id]);
  const colorSwatches = useMemo(() => getColorSwatches(activePart.id), [activePart.id]);

  // Rail stagger-in once on mount via Anime.js
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || reducedMotion) return;
    const btns = rail.querySelectorAll('button');
    if (btns.length === 0) return;
    const anim = animate(btns, {
      opacity: [0, 1],
      translateX: [-8, 0],
      delay: stagger(32),
      duration: 320,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [reducedMotion]);

  // Sliding spring pill for Variant segmented control
  useEffect(() => {
    const group = variantGroupRef.current;
    const pill = variantPillRef.current;
    if (!group || !pill) return;
    const activeBtn = group.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!activeBtn) {
      pill.style.opacity = '0';
      return;
    }
    const x = activeBtn.offsetLeft;
    const w = activeBtn.offsetWidth;
    const scaleX = Math.max(0.01, w / 100);
    pill.style.width = '100px';
    pill.style.transformOrigin = 'left center';
    if (reducedMotion || !variantPillMountedRef.current) {
      variantPillMountedRef.current = true;
      pill.style.opacity = '1';
      pill.style.transform = `translateX(${x}px) scaleX(${scaleX})`;
      return;
    }
    const anim = animate(pill, {
      translateX: x,
      scaleX,
      opacity: 1,
      duration: 280,
      ease: ANIME_EASES.springSnap,
    });
    return () => {
      anim.pause();
    };
  }, [partProps.variant, activePart.id, variantOptions.length, inspectorOpen, reducedMotion]);
  const explodeVal = partProps.explode ?? 0;
  const walkthroughSteps = WALKTHROUGH_STEPS[walkthroughKind];

  const modeDockItems: Array<{ id: LabMode; label: string; icon: typeof Layers }> = [
    { id: 'explode', label: t('partsLab.modes.explode'), icon: Layers },
    { id: 'section', label: t('partsLab.modes.section'), icon: Scissors },
    { id: 'insert', label: t('partsLab.modes.insert'), icon: Wrench },
    { id: 'measure', label: t('partsLab.modes.measure'), icon: Ruler },
    { id: 'scope', label: t('partsLab.modes.scope'), icon: Microscope },
    { id: 'compare', label: t('partsLab.modes.compare'), icon: ArrowLeftRight },
  ];

  const is3DStage = labMode !== 'scope' && labMode !== 'compare';

  return (
    <div className="relative flex h-[calc(100vh-64px)] flex-col lg:flex-row overflow-hidden bg-[#0B0F17]">
      {/* Left: Slim vertical part switcher rail (desktop) / compact strip (mobile) */}
      <nav
        ref={railRef}
        aria-label={t('partsLab.title')}
        className="flex shrink-0 flex-row items-center gap-1 overflow-x-auto border-b border-white/[0.06] bg-[#0D131F] px-2.5 py-2 lg:w-[160px] lg:flex-col lg:items-stretch lg:overflow-x-visible lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-2 lg:py-3"
      >
        <div className="hidden px-2 pb-2 text-[13px] font-medium text-[var(--text-muted)] lg:block">
          {isBn ? 'যন্ত্রাংশ' : 'Components'}
        </div>
        {LAB_PARTS.map((p) => {
          const Icon = partIcon(p.id);
          const active = p.id === activePart.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => selectPart(p.id as LabPartId)}
              aria-pressed={active}
              title={p.title}
              className={`flex shrink-0 items-center gap-2 rounded-[10px] px-2.5 py-2 text-left text-xs transition-colors duration-[200ms] ease-out cursor-pointer ${
                active
                  ? 'bg-[#22D3EE]/14 text-[#A5F3FC] ring-1 ring-[#22D3EE]/35'
                  : 'text-slate-400 hover:bg-[#172033] hover:text-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap truncate font-medium">
                {shortPartName(p.id, p.title)}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Center: Full-height 3D stage */}
      <div className="relative flex-1 min-h-[340px]">
        {labMode === 'scope' ? (
          <FiberInspectionScopePanel
            initialPolish={partProps.polish === 'UPC' ? 'UPC' : 'APC'}
          />
        ) : labMode === 'compare' ? (
          <CompareModeViewport lowQuality={lowQuality} />
        ) : (
          <LabViewport3D
            part={activePart}
            partProps={partProps}
            selectedHotspot={selectedHotspot}
            turntable={turntable}
            lowQuality={lowQuality}
            macroMode={macroMode}
            sectionAxis={sectionAxis}
            sectionOffsetMm={sectionOffsetMm}
            measureMode={labMode === 'measure'}
            measurePointsMm={measurePointsMm}
            walkthroughActive={walkthroughActive}
            walkthroughKind={walkthroughKind}
            walkthroughStep={walkthroughStep}
            resetTick={resetTick}
            moveToolActive={moveToolActive}
            onSelectHotspotId={setSelectedHotspotId}
            onAddMeasurePointMm={addMeasurePoint}
            onResetCamera={() => {
              setSelectedHotspotId(null);
              setResetTick((t) => t + 1);
            }}
            onRegisterScreenshot={(fn) => {
              screenshotFnRef.current = fn;
            }}
            onInsertStateChange={handleInsertSeatedEvent}
          />
        )}

        {/* Quiet top-left zoom / snap toast */}
        {is3DStage && (selectedHotspot || snapToast) && (
          <div className="pointer-events-none absolute top-3.5 left-3.5 z-20 flex flex-col gap-1.5">
            {selectedHotspot && (
              <div className="rounded-full border border-[#22D3EE]/35 bg-[#111827]/95 px-3 py-1 text-xs text-[#A5F3FC]">
                {selectedHotspot.label} · {t('partsLab.controls.returnOverview')}
              </div>
            )}
            {snapToast && (
              <div className="w-fit rounded-full border border-[#34D399]/45 bg-[#0B0F17]/95 px-3 py-1 font-mono text-xs text-[#A7F3D0]">
                {snapToast}
              </div>
            )}
          </div>
        )}

        {/* Tiny top-right utility icons (Solid — no backdrop-blur over WebGL) */}
        {is3DStage && (
          <div className="absolute top-3.5 right-3.5 z-20 flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111827]/92 p-1">
            <button
              type="button"
              onClick={() => setTurntable((t) => !t)}
              title={turntable ? 'Pause turntable' : 'Play turntable'}
              aria-label={turntable ? 'Pause turntable' : 'Play turntable'}
              aria-pressed={turntable}
              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                turntable ? 'text-[#22D3EE]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {turntable ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setMacroMode((v) => !v)}
              title="Macro detail"
              aria-label="Toggle macro detail"
              aria-pressed={macroMode}
              data-testid="toggle-macro-mode"
              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                macroMode || selectedHotspot ? 'text-[#22D3EE]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setQualityMode(qualityMode === 'high' ? 'low' : 'high')}
              title={qualityMode === 'low' ? 'Quality: Low' : 'Quality: High'}
              aria-label="Toggle rendering quality"
              className={`rounded-full px-2 py-1 font-mono text-[13px] cursor-pointer ${
                qualityMode === 'low' ? 'text-[#22D3EE]' : 'text-slate-400 hover:text-white'
              }`}
            >
              {qualityMode === 'low' ? 'LQ' : 'HQ'}
            </button>
            <button
              type="button"
              onClick={() => setMoveToolActive(!moveToolActive)}
              aria-pressed={moveToolActive}
              data-testid="lab-move-btn"
              title="Move / Pan canvas"
              aria-label="Toggle Move pan mode"
              className={`rounded-full p-1.5 transition-colors cursor-pointer ${
                moveToolActive ? 'bg-[#22D3EE] text-[#0B0F17]' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Move className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedHotspotId(null);
                setResetTick((t) => t + 1);
              }}
              title="Reset view"
              aria-label="Reset camera view"
              className="rounded-full p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => screenshotFnRef.current?.()}
              title="Capture screenshot"
              aria-label="Capture screenshot"
              className="rounded-full p-1.5 text-slate-400 hover:text-white cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Thin handle to expand/collapse right inspector */}
        <button
          type="button"
          onClick={() => setInspectorOpen((o) => !o)}
          aria-expanded={inspectorOpen}
          aria-label={inspectorOpen ? 'Collapse inspector' : 'Open inspector'}
          data-testid="lab-inspector-handle"
          className="absolute top-1/2 right-0 z-30 flex -translate-y-1/2 items-center justify-center rounded-l-[10px] border border-r-0 border-white/[0.1] bg-[#111827]/95 px-1.5 py-4 text-slate-300 transition-colors hover:bg-[#172033] hover:text-[#22D3EE] cursor-pointer"
        >
          {inspectorOpen ? (
            <PanelRightClose className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        {/* Bottom Dock Cluster: active small mode panel + RJ45 stepper + 6-icon Mode dock */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center gap-2 px-3">
          {/* Small contextual panel ONLY for the selected Mode */}
          {modePanelOpen && labMode === 'explode' && (
            <div
              data-testid="explode-panel"
              className="pointer-events-auto w-[min(92vw,340px)] rounded-[14px] border border-white/[0.1] bg-[#111827]/95 p-3.5 text-xs shadow-[var(--shadow-calm)] space-y-3"
            >
              {activePart.id !== 'patch-cord' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-slate-300">
                    <label htmlFor="lab-explode-slider" className="font-medium">
                      {t('partsLab.controls.explodeAmount')}
                    </label>
                    <span className="font-mono text-[#22D3EE] tabular-nums">
                      {n(`${Math.round(explodeVal * 100)}%`)}
                    </span>
                  </div>
                  <input
                    id="lab-explode-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={explodeVal}
                    onChange={(e) => updateProp('explode', Number(e.target.value))}
                    className="w-full accent-[#22D3EE]"
                  />
                </div>
              )}

              {activePart.id === 'patch-cord' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="bend-radius-slider" className="text-slate-300 font-medium">
                      Bend radius (min 30 mm)
                    </label>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        (partProps.bendRadiusMm ?? 35) < 30 ? 'text-[#F87171]' : 'text-[#34D399]'
                      }`}
                    >
                      {partProps.bendRadiusMm ?? 35} mm
                    </span>
                  </div>
                  <input
                    id="bend-radius-slider"
                    type="range"
                    min={15}
                    max={55}
                    step={1}
                    value={partProps.bendRadiusMm ?? 35}
                    onChange={(e) => updateProp('bendRadiusMm', Number(e.target.value))}
                    className="w-full accent-[#22D3EE]"
                  />
                  {(partProps.bendRadiusMm ?? 35) < 30 && (
                    <p
                      role="status"
                      className="rounded-[10px] border border-[#F87171]/40 bg-[#F87171]/12 px-2.5 py-1.5 text-[13px] text-[#FECACA]"
                    >
                      Macro-bend loss warning at 1490/1550 nm (&lt; 30 mm).
                    </p>
                  )}
                </div>
              )}

              {supportsLightPath && (
                <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                  <span className="text-slate-300 font-medium">{t('partsLab.modes.lightPath')}</span>
                  <button
                    type="button"
                    data-testid="toggle-light-path"
                    onClick={() =>
                      updateProp('lightPathActive', !(partProps.lightPathActive ?? true))
                    }
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[13px] font-medium cursor-pointer ${
                      partProps.lightPathActive ?? true
                        ? 'bg-[#22D3EE]/16 text-[#67E8F9]'
                        : 'bg-[#172033] text-slate-400'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {(partProps.lightPathActive ?? true) ? (isBn ? 'চালু' : 'On') : (isBn ? 'বন্ধ' : 'Off')}
                  </button>
                </div>
              )}

              {activePart.id === 'fiber-cross-section' && (
                <div className="flex gap-1.5">
                  {(
                    [
                      { id: 'smf-bidi', label: 'BiDi WDM' },
                      { id: 'mmf-dispersed', label: 'MMF Dispersion' },
                    ] as const
                  ).map((lm) => (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => updateProp('lightMode', lm.id as LightPathMode)}
                      className={`flex-1 rounded-[10px] border py-1.5 text-[13px] font-medium cursor-pointer ${
                        (partProps.lightMode ?? 'smf-bidi') === lm.id
                          ? 'border-[#22D3EE]/45 bg-[#22D3EE]/14 text-[#A5F3FC]'
                          : 'border-white/[0.06] bg-[#172033] text-slate-400 hover:text-white'
                      }`}
                    >
                      {lm.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {modePanelOpen && labMode === 'section' && (
            <div
              data-testid="section-cut-panel"
              className="pointer-events-auto w-[min(92vw,340px)] rounded-[14px] border border-white/[0.1] bg-[#111827]/95 p-3.5 text-xs shadow-[var(--shadow-calm)] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-slate-200">{t('partsLab.controls.cutDepth')}</span>
                <div className="flex gap-1">
                  {(['off', 'x', 'y', 'z'] as const).map((ax) => (
                    <button
                      key={ax}
                      type="button"
                      onClick={() => setSectionAxis(ax)}
                      className={`rounded-[8px] border px-2 py-0.5 font-mono cursor-pointer ${
                        sectionAxis === ax
                          ? 'border-[#FBBF24]/55 bg-[#FBBF24]/15 text-[#FDE68A]'
                          : 'border-white/[0.06] bg-[#172033] text-slate-400 hover:text-white'
                      }`}
                    >
                      {ax}
                    </button>
                  ))}
                </div>
              </div>
              {sectionAxis !== 'off' && (
                <div className="flex items-center gap-2">
                  <label htmlFor="section-cut-slider" className="text-slate-400 whitespace-nowrap">
                    Offset
                  </label>
                  <input
                    id="section-cut-slider"
                    type="range"
                    min={activePart.sectionCutDefaults.rangeMm[0]}
                    max={activePart.sectionCutDefaults.rangeMm[1]}
                    step={0.5}
                    value={sectionOffsetMm}
                    onChange={(e) => setSectionOffsetMm(Number(e.target.value))}
                    className="flex-1 accent-[#FBBF24]"
                  />
                  <span className="font-mono text-[#FDE68A] tabular-nums w-12 text-right">
                    {sectionOffsetMm} mm
                  </span>
                </div>
              )}
            </div>
          )}

          {modePanelOpen && labMode === 'insert' && (
            <div
              data-testid="walkthrough-panel"
              className="pointer-events-auto w-[min(92vw,420px)] rounded-[14px] border border-white/[0.1] bg-[#111827]/95 p-3.5 text-xs shadow-[var(--shadow-calm)] space-y-3"
            >
              {supportsInsertToggle && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200">Latch simulation</span>
                  <button
                    type="button"
                    onClick={handleInsertToggle}
                    data-testid="toggle-insert-sim"
                    className={`rounded-full border px-3 py-1 text-[13px] font-medium cursor-pointer ${
                      partProps.inserted ?? true
                        ? 'border-[#34D399]/45 bg-[#34D399]/14 text-[#A7F3D0]'
                        : 'border-[#FBBF24]/45 bg-[#FBBF24]/14 text-[#FDE68A]'
                    }`}
                  >
                    {partProps.inserted ?? true ? 'Seated · Eject' : 'Ejected · Insert'}
                  </button>
                </div>
              )}

              <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-200">Assembly Walkthrough</span>
                  <button
                    type="button"
                    onClick={() => setWalkthroughActive((v) => !v)}
                    className={`rounded-full px-2.5 py-0.5 text-[13px] font-medium cursor-pointer ${
                      walkthroughActive
                        ? 'bg-[#22D3EE] text-[#0B0F17]'
                        : 'bg-[#172033] text-slate-300 hover:text-white'
                    }`}
                  >
                    {walkthroughActive ? 'Active' : 'Start 3D'}
                  </button>
                </div>

                {walkthroughActive && (
                  <>
                    <div className="flex gap-1">
                      {(
                        [
                          { id: 'rj45-crimp', label: 'RJ45 Crimp' },
                          { id: 'fusion-splice', label: 'Fusion Splice' },
                          { id: 'pigtail-term', label: 'Pigtail' },
                        ] as const
                      ).map((wk) => (
                        <button
                          key={wk.id}
                          type="button"
                          onClick={() => {
                            setWalkthroughKind(wk.id);
                            setWalkthroughStep(0);
                          }}
                          className={`flex-1 rounded-[8px] border py-1 text-[13px] font-medium cursor-pointer ${
                            walkthroughKind === wk.id
                              ? 'border-[#22D3EE]/45 bg-[#22D3EE]/14 text-[#A5F3FC]'
                              : 'border-white/[0.06] bg-[#172033] text-slate-400'
                          }`}
                        >
                          {wk.label}
                        </button>
                      ))}
                    </div>
                    <div className="rounded-[10px] bg-[#0B0F17]/80 p-2.5 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#67E8F9]">
                          {walkthroughSteps[walkthroughStep].title}
                        </span>
                        <span className="font-mono text-[13px] text-slate-400">
                          {walkthroughStep + 1}/{walkthroughSteps.length}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed text-slate-300">
                        {walkthroughSteps[walkthroughStep].detail}
                      </p>
                    </div>
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        disabled={walkthroughStep === 0}
                        onClick={() => setWalkthroughStep((s) => Math.max(0, s - 1))}
                        className="inline-flex items-center gap-1 rounded-[8px] bg-[#172033] px-2.5 py-1 text-[13px] text-slate-200 disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="h-3 w-3" /> Prev
                      </button>
                      <button
                        type="button"
                        disabled={walkthroughStep >= walkthroughSteps.length - 1}
                        onClick={() =>
                          setWalkthroughStep((s) => Math.min(walkthroughSteps.length - 1, s + 1))
                        }
                        className="inline-flex items-center gap-1 rounded-[8px] bg-[#22D3EE]/16 px-2.5 py-1 text-[13px] text-[#A5F3FC] disabled:opacity-40 cursor-pointer"
                      >
                        Next Step <ChevronRight className="h-3 w-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {modePanelOpen && labMode === 'measure' && (
            <div
              data-testid="measure-tool-panel"
              className="pointer-events-auto w-[min(92vw,340px)] rounded-[14px] border border-white/[0.1] bg-[#111827]/95 p-3.5 text-xs shadow-[var(--shadow-calm)] space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-[#FDE68A] tabular-nums">
                  {measureDistanceMm !== null
                    ? `${n(measureDistanceMm.toFixed(2))} mm`
                    : measurePointsMm.length === 1
                      ? (isBn ? '২য় বিন্দু নির্বাচন করুন...' : 'Pick 2nd point...')
                      : t('partsLab.controls.measureHint')}
                </span>
                <button
                  type="button"
                  onClick={() => setMeasurePointsMm([])}
                  className="text-[13px] text-slate-400 hover:text-white cursor-pointer"
                >
                  {isBn ? 'মুছুন' : 'Clear'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activePart.snapPoints.map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => addMeasurePoint(sp.position)}
                    className="rounded-full border border-white/[0.08] bg-[#172033] px-2.5 py-1 text-[13px] text-slate-200 hover:border-[#FBBF24]/50 cursor-pointer"
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Assembly View Bottom Stepper ("Mated, Plug, Jack") for RJ45 */}
          {activePart.id === 'rj45-assembly' && is3DStage && (
            <div
              role="group"
              aria-label="RJ45 assembly view stepper"
              data-testid="assembly-stepper"
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-[#111827]/92 p-1"
            >
              {(
                [
                  { id: 'mated', label: t('partsLab.assembly.mated') },
                  { id: 'plug', label: t('partsLab.assembly.plug') },
                  { id: 'jack', label: t('partsLab.assembly.jack') },
                ] as const
              ).map((step, idx) => {
                const active = partProps.variant === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateProp('variant', step.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#22D3EE]/18 text-[#A5F3FC]'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    <span className="font-mono text-[13px] opacity-70">{n(idx + 1)}</span>
                    {step.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Bottom "Mode" Dock — 6 icon buttons with tooltips */}
          <div
            role="toolbar"
            aria-label="Lab mechanisms dock"
            className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#111827]/95 p-1.5 shadow-[var(--shadow-calm)]"
          >
            {modeDockItems.map((m) => {
              const Icon = m.icon;
              const active = labMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => selectMode(m.id)}
                  aria-pressed={active}
                  aria-label={m.label}
                  title={m.label}
                  data-testid={`mode-${m.id}`}
                  className={`group relative flex h-10 w-10 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#22D3EE] text-[#0B0F17]'
                      : 'text-slate-300 hover:bg-[#172033] hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {!(active && modePanelOpen) && (
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#1E293B] px-2 py-1 text-[13px] font-medium text-slate-100 opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      {m.label}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Collapsible Inspector (closed to thin handle on mobile) */}
      {inspectorOpen && (
        <aside
          aria-label="Part inspector panel"
          className="absolute inset-y-0 right-0 z-30 w-[min(92vw,370px)] shrink-0 overflow-y-auto border-l border-white/[0.06] bg-[#111827] p-5 space-y-5 shadow-[var(--shadow-calm)] lg:relative lg:z-auto lg:w-[370px] lg:shadow-none"
        >
          <header className="space-y-1.5 border-b border-white/[0.06] pb-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="text-lg font-semibold text-slate-100">{activePart.title}</h1>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                  {activePart.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                aria-label="Close inspector"
                className="rounded-lg p-1 text-slate-400 hover:bg-white/[0.06] hover:text-white lg:hidden cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Compact Variant Segmented Control + Circle Color Swatch Row (no text) */}
          {(variantOptions.length > 0 || colorSwatches.length > 0) && (
            <section className="space-y-3">
              {variantOptions.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[13px] font-medium text-slate-400">{t('partsLab.variant')}</span>
                  <div
                    ref={variantGroupRef}
                    role="group"
                    aria-label={t('partsLab.variant')}
                    className="relative flex items-center gap-1 rounded-full border border-white/[0.06] bg-[#0B0F17] p-1"
                  >
                    <span
                      ref={variantPillRef}
                      aria-hidden="true"
                      style={{ opacity: 0 }}
                      className="pointer-events-none absolute top-1 bottom-1 left-0 rounded-full bg-[#22D3EE]"
                    />
                    {variantOptions.map((opt) => {
                      const active = partProps.variant === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateProp('variant', opt.id)}
                          className={`relative flex-1 rounded-full px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            active ? 'text-[#0B0F17]' : 'text-slate-400 hover:text-slate-100'
                          }`}
                        >
                          <span className="relative z-10">
                            {activePart.id === 'rj45-assembly' &&
                            (opt.id === 'mated' || opt.id === 'plug' || opt.id === 'jack')
                              ? t(`partsLab.assembly.${opt.id}`)
                              : opt.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Circle color swatches row (no text) */}
              {colorSwatches.length > 0 && (
                <SwatchRow
                  colors={colorSwatches}
                  activeColor={partProps.color}
                  onSelect={(col) => updateProp('color', col)}
                />
              )}

              {/* Minimal part-specific secondary controls */}
              {(activePart.id === 'fiber-connector' ||
                activePart.id === 'patch-cord' ||
                activePart.id === 'onu-stick-pcb') && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                  {(['APC', 'UPC'] as const).map((pol) => {
                    const disabled =
                      activePart.id === 'fiber-connector' &&
                      (partProps.variant === 'FC' || partProps.variant === 'ST');
                    const active = partProps.polish === pol;
                    return (
                      <button
                        key={pol}
                        type="button"
                        disabled={disabled}
                        onClick={() => updateProp('polish', pol)}
                        className={`rounded-full border px-3 py-1 text-[13px] font-medium disabled:opacity-35 cursor-pointer ${
                          active
                            ? pol === 'APC'
                              ? 'border-[#34D399]/50 bg-[#34D399]/14 text-[#A7F3D0]'
                              : 'border-[#22D3EE]/50 bg-[#22D3EE]/14 text-[#A5F3FC]'
                            : 'border-white/[0.06] bg-[#0B0F17] text-slate-400 hover:text-white'
                        }`}
                      >
                        {pol === 'APC' ? 'APC 8°' : 'UPC 0°'}
                      </button>
                    );
                  })}

                  {activePart.id === 'fiber-connector' && (
                    <>
                      {(partProps.variant === 'SC' || partProps.variant === 'LC') && (
                        <button
                          type="button"
                          onClick={() => updateProp('duplex', !partProps.duplex)}
                          className={`rounded-full border px-2.5 py-1 text-[13px] cursor-pointer ${
                            partProps.duplex
                              ? 'border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#A5F3FC]'
                              : 'border-white/[0.06] bg-[#0B0F17] text-slate-400'
                          }`}
                        >
                          Duplex
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updateProp('dustCap', !partProps.dustCap)}
                        className={`rounded-full border px-2.5 py-1 text-[13px] cursor-pointer ${
                          partProps.dustCap
                            ? 'border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#A5F3FC]'
                            : 'border-white/[0.06] bg-[#0B0F17] text-slate-400'
                        }`}
                      >
                        Cap
                      </button>
                      <button
                        type="button"
                        onClick={() => updateProp('showAdapter', !partProps.showAdapter)}
                        className={`rounded-full border px-2.5 py-1 text-[13px] cursor-pointer ${
                          partProps.showAdapter
                            ? 'border-[#22D3EE]/45 bg-[#22D3EE]/12 text-[#A5F3FC]'
                            : 'border-white/[0.06] bg-[#0B0F17] text-slate-400'
                        }`}
                      >
                        Adapter
                      </button>
                    </>
                  )}
                </div>
              )}

              {activePart.id === 'plc-splitter' && (
                <div className="flex flex-wrap gap-1.5">
                  {SPLIT_RATIOS.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => updateProp('splitRatio', ratio)}
                      className={`rounded-full border px-2.5 py-1 font-mono text-[13px] tabular-nums cursor-pointer ${
                        partProps.splitRatio === ratio
                          ? 'border-[#22D3EE]/45 bg-[#22D3EE]/14 text-[#A5F3FC]'
                          : 'border-white/[0.06] bg-[#0B0F17] text-slate-400 hover:text-white'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4 Clean Inspector Tabs: About, Specs, Parts, Quiz */}
          <PartKnowledgePanel
            part={activePart}
            selectedHotspotId={selectedHotspotId}
            onSelectHotspot={(hs) => setSelectedHotspotId(hs ? hs.id : null)}
            onHoverHotspot={setHoveredHotspotId}
          />
        </aside>
      )}
    </div>
  );
}

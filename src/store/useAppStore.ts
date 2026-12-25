import { create } from 'zustand';
import type { FaceName } from '../data/schemas';
import { normalizeScenarioId } from '../three/led/scenarioMatrix';
import type { LedScenarioId, LedSizeBoost } from '../three/led/types';

export type QualityMode = 'high' | 'low';
export type AppLanguage = 'en' | 'bn';
export type AppTheme = 'dark' | 'light';

export const LANG_STORAGE_KEY = 'netanatomy:lang';
export const BN_DIGITS_STORAGE_KEY = 'netanatomy:bn-digits';
export const ANIM_PAUSED_STORAGE_KEY = 'netanatomy:anim-paused';
export const THEME_STORAGE_KEY = 'netanatomy:theme';

function clearStoredAnimPaused(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ANIM_PAUSED_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function applyThemeToDom(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle('dark', theme === 'dark');
  root.classList.toggle('light', theme === 'light');
  root.style.colorScheme = theme;
}

function readStoredTheme(): AppTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function readStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

function readStoredBnDigits(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(BN_DIGITS_STORAGE_KEY);
    if (saved === 'false' || saved === '0') return false;
    return true;
  } catch {
    return true;
  }
}

/**
 * Supports all 11 canonical Phase C scenarios plus legacy aliases
 * ('flapping' -> 'link-flapping', 'overheating' -> 'overheat').
 */
export type LedScenario = LedScenarioId | 'flapping' | 'overheating';
export type CameraPreset = 'iso' | FaceName;
export type RenderMode = 'photo' | 'blueprint';
export type SectionCutAxisState = 'off' | 'x' | 'y' | 'z';
export type LightingPreset = 'studio' | 'dark' | 'bright';
export type MaterialDebugMode = 'realistic' | 'clay';

export interface SavedCameraPose {
  pos: [number, number, number];
  target: [number, number, number];
}

export interface ViewerLayersState {
  body: boolean;
  ports: boolean;
  leds: boolean;
  labels: boolean;
  internals: boolean;
}

interface AppState {
  selectedDeviceId: string;
  selectedHotspotId: string | null;
  hoveredHotspotId: string | null;
  hoveredFaceElementId: string | null;
  hoveredLedId: string | null;
  qualityMode: QualityMode;
  explodeAmount: number;
  xrayMode: boolean;
  forceFallbackBox: boolean;
  cameraResetTick: number;
  cameraPreset: CameraPreset;
  cameraPresetTick: number;
  walkAroundActive: boolean;
  moveToolActive: boolean;
  showFaceLabels: boolean;
  measureMode: boolean;
  measurePointsMm: [number, number, number][];
  sectionCutAxis: SectionCutAxisState;
  sectionCutOffsetMm: number;
  layers: ViewerLayersState;
  ledPowerOn: boolean;
  ledPonActive: boolean;
  ledLosAlarm: boolean;
  ledScenario: LedScenarioId;
  ledScenarioStartMs: number;
  ledScenarioFocusTick: number;
  ledSizeBoost: LedSizeBoost;
  trafficLoad: number;
  // Explode / Assembly state
  explodedPartHoverId: string | null;
  selectedPartId: string | null;
  isolatedPartId: string | null;
  hiddenPartIds: string[];
  assemblyMode: boolean;
  assemblyStep: number;
  assemblyPlaying: boolean;
  assemblyDirection: 'assemble' | 'disassemble';
  // Session camera persistence
  sessionCameraPoses: Record<string, SavedCameraPose>;
  tourActive: boolean;
  tourStepIndex: number;
  renderMode: RenderMode;
  lightingPreset: LightingPreset;
  exposure: number;
  bloomGlow: number;
  materialDebugMode: MaterialDebugMode;
  exposureDiagnostic: boolean;
  language: AppLanguage;
  useBanglaDigits: boolean;
  theme: AppTheme;
  animationsPaused: boolean;
  compareIds: string[];
  setSelectedDeviceId: (id: string) => void;
  setSelectedHotspotId: (id: string | null) => void;
  setHoveredHotspotId: (id: string | null) => void;
  setHoveredFaceElementId: (id: string | null) => void;
  setHoveredLedId: (id: string | null) => void;
  setQualityMode: (mode: QualityMode) => void;
  setExplodeAmount: (val: number) => void;
  setXrayMode: (val: boolean) => void;
  setForceFallbackBox: (val: boolean) => void;
  triggerCameraReset: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setWalkAroundActive: (active: boolean) => void;
  setMoveToolActive: (active: boolean) => void;
  setShowFaceLabels: (show: boolean) => void;
  setMeasureMode: (active: boolean) => void;
  addMeasurePointMm: (pt: [number, number, number]) => void;
  clearMeasurePoints: () => void;
  setSectionCutAxis: (axis: SectionCutAxisState) => void;
  setSectionCutOffsetMm: (offsetMm: number) => void;
  toggleLayer: (layer: keyof ViewerLayersState) => void;
  setLayer: (layer: keyof ViewerLayersState, value: boolean) => void;
  setLedPowerOn: (val: boolean) => void;
  setLedPonActive: (val: boolean) => void;
  setLedLosAlarm: (val: boolean) => void;
  setLedScenario: (scenario: LedScenario, focusCamera?: boolean) => void;
  setLedSizeBoost: (boost: LedSizeBoost) => void;
  setTrafficLoad: (load: number) => void;
  setExplodedPartHoverId: (id: string | null) => void;
  setSelectedPartId: (id: string | null) => void;
  setIsolatedPartId: (id: string | null) => void;
  toggleHiddenPartId: (id: string) => void;
  resetPartVisibility: () => void;
  setAssemblyMode: (active: boolean) => void;
  setAssemblyStep: (step: number) => void;
  setAssemblyPlaying: (playing: boolean) => void;
  setAssemblyDirection: (dir: 'assemble' | 'disassemble') => void;
  saveCameraPose: (deviceId: string, pose: SavedCameraPose) => void;
  clearCameraPose: (deviceId: string) => void;
  setTourActive: (active: boolean) => void;
  setTourStepIndex: (idx: number) => void;
  setRenderMode: (mode: RenderMode) => void;
  setLightingPreset: (preset: LightingPreset) => void;
  setExposure: (val: number) => void;
  setBloomGlow: (val: number) => void;
  setMaterialDebugMode: (mode: MaterialDebugMode) => void;
  setExposureDiagnostic: (enabled: boolean) => void;
  setLanguage: (lang: AppLanguage) => void;
  setUseBanglaDigits: (enabled: boolean) => void;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
  setAnimationsPaused: (paused: boolean) => void;
  toggleCompareId: (id: string) => void;
  clearCompareIds: () => void;
}

const SESSION_POSES_KEY = 'netanatomy:cam-poses-v1';

function readSessionPoses(): Record<string, SavedCameraPose> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(SESSION_POSES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedCameraPose>) : {};
  } catch {
    return {};
  }
}

function writeSessionPoses(poses: Record<string, SavedCameraPose>) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_POSES_KEY, JSON.stringify(poses));
  } catch {
    // ignore storage errors
  }
}

clearStoredAnimPaused();
const initialTheme = readStoredTheme();
applyThemeToDom(initialTheme);

export const useAppStore = create<AppState>((set) => ({
  selectedDeviceId: 'test-calibration-cube',
  selectedHotspotId: null,
  hoveredHotspotId: null,
  hoveredFaceElementId: null,
  hoveredLedId: null,
  qualityMode: 'high',
  explodeAmount: 0,
  xrayMode: false,
  forceFallbackBox: false,
  cameraResetTick: 0,
  cameraPreset: 'iso',
  cameraPresetTick: 0,
  walkAroundActive: false,
  moveToolActive: false,
  showFaceLabels: false,
  measureMode: false,
  measurePointsMm: [],
  sectionCutAxis: 'off',
  sectionCutOffsetMm: 0,
  layers: {
    body: true,
    ports: true,
    leds: true,
    labels: true,
    internals: true,
  },
  ledPowerOn: true,
  ledPonActive: true,
  ledLosAlarm: false,
  ledScenario: 'normal',
  ledScenarioStartMs: 0,
  ledScenarioFocusTick: 0,
  ledSizeBoost: 1,
  trafficLoad: 0.45,
  explodedPartHoverId: null,
  selectedPartId: null,
  isolatedPartId: null,
  hiddenPartIds: [],
  assemblyMode: false,
  assemblyStep: 0,
  assemblyPlaying: false,
  assemblyDirection: 'assemble',
  sessionCameraPoses: readSessionPoses(),
  tourActive: false,
  tourStepIndex: 0,
  renderMode: 'photo',
  lightingPreset: 'studio',
  exposure: 0.9,
  bloomGlow: 0.5,
  materialDebugMode: 'realistic',
  exposureDiagnostic: false,
  language: readStoredLanguage(),
  useBanglaDigits: readStoredBnDigits(),
  theme: initialTheme,
  animationsPaused: false,
  compareIds: ['mikrotik-ccr2004-1g-12s-2xs', 'mikrotik-ccr2116-12g-4s+'],
  setSelectedDeviceId: (id) =>
    set({
      selectedDeviceId: id,
      selectedHotspotId: null,
      hoveredHotspotId: null,
      hoveredFaceElementId: null,
      hoveredLedId: null,
      tourActive: false,
      tourStepIndex: 0,
      cameraPreset: 'iso',
      walkAroundActive: false,
      measurePointsMm: [],
      explodedPartHoverId: null,
      selectedPartId: null,
      isolatedPartId: null,
      hiddenPartIds: [],
      assemblyMode: false,
      assemblyStep: 0,
      assemblyPlaying: false,
      sectionCutAxis: 'off',
    }),
  setSelectedHotspotId: (id) => set({ selectedHotspotId: id }),
  setHoveredHotspotId: (id) => set({ hoveredHotspotId: id }),
  setHoveredFaceElementId: (id) => set({ hoveredFaceElementId: id }),
  setHoveredLedId: (hoveredLedId) => set({ hoveredLedId }),
  setQualityMode: (qualityMode) => set({ qualityMode }),
  setExplodeAmount: (explodeAmount) => set({ explodeAmount, assemblyMode: false, assemblyPlaying: false }),
  setXrayMode: (xrayMode) => set({ xrayMode }),
  setForceFallbackBox: (forceFallbackBox) => set({ forceFallbackBox }),
  triggerCameraReset: () =>
    set((s) => ({
      cameraResetTick: s.cameraResetTick + 1,
      cameraPreset: 'iso',
      cameraPresetTick: s.cameraPresetTick + 1,
      walkAroundActive: false,
      tourActive: false,
    })),
  setCameraPreset: (cameraPreset) =>
    set((s) => ({
      cameraPreset,
      cameraPresetTick: s.cameraPresetTick + 1,
      walkAroundActive: false,
      tourActive: false,
    })),
  setWalkAroundActive: (walkAroundActive) =>
    set({ walkAroundActive, tourActive: false }),
  setMoveToolActive: (moveToolActive) => set({ moveToolActive }),
  setShowFaceLabels: (showFaceLabels) => set({ showFaceLabels }),
  setMeasureMode: (measureMode) =>
    set((s) => ({
      measureMode,
      measurePointsMm: measureMode ? s.measurePointsMm : [],
    })),
  addMeasurePointMm: (pt) =>
    set((s) => ({
      measurePointsMm:
        s.measurePointsMm.length >= 2 ? [pt] : [...s.measurePointsMm, pt],
    })),
  clearMeasurePoints: () => set({ measurePointsMm: [] }),
  setSectionCutAxis: (sectionCutAxis) => set({ sectionCutAxis }),
  setSectionCutOffsetMm: (sectionCutOffsetMm) => set({ sectionCutOffsetMm }),
  toggleLayer: (layer) =>
    set((s) => ({
      layers: { ...s.layers, [layer]: !s.layers[layer] },
    })),
  setLayer: (layer, value) =>
    set((s) => ({
      layers: { ...s.layers, [layer]: value },
    })),
  setLedPowerOn: (ledPowerOn) => set({ ledPowerOn }),
  setLedPonActive: (ledPonActive) => set({ ledPonActive }),
  setLedLosAlarm: (ledLosAlarm) =>
    set(() => ({
      ledLosAlarm,
      ledScenario: ledLosAlarm ? 'los' : 'normal',
      ledScenarioStartMs: typeof performance !== 'undefined' ? performance.now() : Date.now(),
    })),
  setLedScenario: (rawScenario, focusCamera = false) => {
    const ledScenario = normalizeScenarioId(rawScenario);
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    set((s) => ({
      ledScenario,
      ledPowerOn: true,
      ledPonActive:
        ledScenario === 'normal' ||
        ledScenario === 'link-flapping' ||
        ledScenario === 'high-traffic' ||
        ledScenario === 'booting' ||
        ledScenario === '100m-negotiation',
      ledLosAlarm: ledScenario === 'los' || ledScenario === 'rogue-onu',
      ledScenarioStartMs: nowMs,
      ledScenarioFocusTick: focusCamera ? s.ledScenarioFocusTick + 1 : s.ledScenarioFocusTick,
    }));
  },
  setLedSizeBoost: (ledSizeBoost) => set({ ledSizeBoost }),
  setTrafficLoad: (trafficLoad) =>
    set({ trafficLoad: Math.max(0, Math.min(1, trafficLoad)) }),
  setExplodedPartHoverId: (explodedPartHoverId) => set({ explodedPartHoverId }),
  setSelectedPartId: (selectedPartId) => set({ selectedPartId }),
  setIsolatedPartId: (isolatedPartId) =>
    set((s) => ({ isolatedPartId: s.isolatedPartId === isolatedPartId ? null : isolatedPartId })),
  toggleHiddenPartId: (id) =>
    set((s) => ({
      hiddenPartIds: s.hiddenPartIds.includes(id)
        ? s.hiddenPartIds.filter((x) => x !== id)
        : [...s.hiddenPartIds, id],
    })),
  resetPartVisibility: () => set({ isolatedPartId: null, hiddenPartIds: [] }),
  setAssemblyMode: (assemblyMode) =>
    set({
      assemblyMode,
      assemblyPlaying: false,
      explodeAmount: assemblyMode ? 1 : 0,
    }),
  setAssemblyStep: (assemblyStep) => set({ assemblyStep }),
  setAssemblyPlaying: (assemblyPlaying) => set({ assemblyPlaying }),
  setAssemblyDirection: (assemblyDirection) => set({ assemblyDirection }),
  saveCameraPose: (deviceId, pose) =>
    set((s) => {
      const next = { ...s.sessionCameraPoses, [deviceId]: pose };
      writeSessionPoses(next);
      return { sessionCameraPoses: next };
    }),
  clearCameraPose: (deviceId) =>
    set((s) => {
      const next = { ...s.sessionCameraPoses };
      delete next[deviceId];
      writeSessionPoses(next);
      return { sessionCameraPoses: next };
    }),
  setTourActive: (tourActive) => set({ tourActive, walkAroundActive: false }),
  setTourStepIndex: (tourStepIndex) => set({ tourStepIndex }),
  setRenderMode: (renderMode) => set({ renderMode }),
  setLightingPreset: (lightingPreset) =>
    set({
      lightingPreset,
      exposure: lightingPreset === 'dark' ? 0.82 : lightingPreset === 'bright' ? 0.96 : 0.9,
    }),
  setExposure: (exposure) => set({ exposure: Math.max(0.55, Math.min(1.35, exposure)) }),
  setBloomGlow: (bloomGlow) => set({ bloomGlow: Math.max(0, Math.min(1.5, bloomGlow)) }),
  setMaterialDebugMode: (materialDebugMode) => set({ materialDebugMode }),
  setExposureDiagnostic: (exposureDiagnostic) => set({ exposureDiagnostic }),
  setLanguage: (language) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, language);
      } catch {
        // ignore storage errors
      }
    }
    set({ language });
  },
  setUseBanglaDigits: (useBanglaDigits) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BN_DIGITS_STORAGE_KEY, String(useBanglaDigits));
      } catch {
        // ignore storage errors
      }
    }
    set({ useBanglaDigits });
  },
  setTheme: (theme) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // ignore storage errors
      }
    }
    applyThemeToDom(theme);
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const next: AppTheme = state.theme === 'dark' ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // ignore storage errors
        }
      }
      applyThemeToDom(next);
      return { theme: next };
    }),
  setAnimationsPaused: () => {
    clearStoredAnimPaused();
    set({ animationsPaused: false });
  },
  toggleCompareId: (id) =>
    set((state) => {
      if (state.compareIds.includes(id)) {
        return { compareIds: state.compareIds.filter((x) => x !== id) };
      }
      if (state.compareIds.length >= 3) {
        return { compareIds: [...state.compareIds.slice(1), id] };
      }
      return { compareIds: [...state.compareIds, id] };
    }),
  clearCompareIds: () => set({ compareIds: [] }),
}));

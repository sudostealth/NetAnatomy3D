import { create } from 'zustand';
import type { FaceName } from '../data/schemas';

export type QualityMode = 'high' | 'low';
export type AppLanguage = 'en' | 'bn';
export type LedScenario =
  | 'normal'
  | 'link-down'
  | 'los'
  | 'flapping'
  | 'rogue-onu'
  | 'overheating'
  | 'psu-fail';
export type CameraPreset = 'iso' | FaceName;
export type RenderMode = 'photo' | 'blueprint';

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
  qualityMode: QualityMode;
  explodeAmount: number;
  xrayMode: boolean;
  forceFallbackBox: boolean;
  cameraResetTick: number;
  cameraPreset: CameraPreset;
  cameraPresetTick: number;
  walkAroundActive: boolean;
  showFaceLabels: boolean;
  measureMode: boolean;
  measurePointsMm: [number, number, number][];
  layers: ViewerLayersState;
  ledPowerOn: boolean;
  ledPonActive: boolean;
  ledLosAlarm: boolean;
  ledScenario: LedScenario;
  tourActive: boolean;
  tourStepIndex: number;
  renderMode: RenderMode;
  language: AppLanguage;
  compareIds: string[];
  setSelectedDeviceId: (id: string) => void;
  setSelectedHotspotId: (id: string | null) => void;
  setHoveredHotspotId: (id: string | null) => void;
  setHoveredFaceElementId: (id: string | null) => void;
  setQualityMode: (mode: QualityMode) => void;
  setExplodeAmount: (val: number) => void;
  setXrayMode: (val: boolean) => void;
  setForceFallbackBox: (val: boolean) => void;
  triggerCameraReset: () => void;
  setCameraPreset: (preset: CameraPreset) => void;
  setWalkAroundActive: (active: boolean) => void;
  setShowFaceLabels: (show: boolean) => void;
  setMeasureMode: (active: boolean) => void;
  addMeasurePointMm: (pt: [number, number, number]) => void;
  clearMeasurePoints: () => void;
  toggleLayer: (layer: keyof ViewerLayersState) => void;
  setLayer: (layer: keyof ViewerLayersState, value: boolean) => void;
  setLedPowerOn: (val: boolean) => void;
  setLedPonActive: (val: boolean) => void;
  setLedLosAlarm: (val: boolean) => void;
  setLedScenario: (scenario: LedScenario) => void;
  setTourActive: (active: boolean) => void;
  setTourStepIndex: (idx: number) => void;
  setRenderMode: (mode: RenderMode) => void;
  setLanguage: (lang: AppLanguage) => void;
  toggleCompareId: (id: string) => void;
  clearCompareIds: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  selectedDeviceId: 'test-calibration-cube',
  selectedHotspotId: null,
  hoveredHotspotId: null,
  hoveredFaceElementId: null,
  qualityMode: 'high',
  explodeAmount: 0,
  xrayMode: false,
  forceFallbackBox: false,
  cameraResetTick: 0,
  cameraPreset: 'iso',
  cameraPresetTick: 0,
  walkAroundActive: false,
  showFaceLabels: false,
  measureMode: false,
  measurePointsMm: [],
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
  tourActive: false,
  tourStepIndex: 0,
  renderMode: 'photo',
  language: 'en',
  compareIds: ['mikrotik-ccr2004-1g-12s-2xs', 'mikrotik-ccr2116-12g-4s+'],
  setSelectedDeviceId: (id) =>
    set({
      selectedDeviceId: id,
      selectedHotspotId: null,
      hoveredHotspotId: null,
      hoveredFaceElementId: null,
      tourActive: false,
      tourStepIndex: 0,
      cameraPreset: 'iso',
      walkAroundActive: false,
      measurePointsMm: [],
    }),
  setSelectedHotspotId: (id) => set({ selectedHotspotId: id }),
  setHoveredHotspotId: (id) => set({ hoveredHotspotId: id }),
  setHoveredFaceElementId: (id) => set({ hoveredFaceElementId: id }),
  setQualityMode: (qualityMode) => set({ qualityMode }),
  setExplodeAmount: (explodeAmount) => set({ explodeAmount }),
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
    set({
      ledLosAlarm,
      ledScenario: ledLosAlarm ? 'los' : 'normal',
    }),
  setLedScenario: (ledScenario) =>
    set({
      ledScenario,
      ledPowerOn: true,
      ledPonActive: ledScenario === 'normal' || ledScenario === 'flapping',
      ledLosAlarm: ledScenario === 'los' || ledScenario === 'rogue-onu',
    }),
  setTourActive: (tourActive) => set({ tourActive, walkAroundActive: false }),
  setTourStepIndex: (tourStepIndex) => set({ tourStepIndex }),
  setRenderMode: (renderMode) => set({ renderMode }),
  setLanguage: (language) => set({ language }),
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

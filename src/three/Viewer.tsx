import { Suspense, forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Bloom, EffectComposer, Outline, Selection } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { DeviceData } from '../data/schemas';
import { getDeviceHotspots } from '../data/loader';
import { getEffectiveDimensionsMM } from '../data/referenceLoader';
import { getDeviceTourStops } from '../engine/deviceInsights';
import { mm } from './constants';
import { Lights } from './Lights';
import { Stage } from './Stage';
import { LabelBadge3D } from './LabelBadge3D';
import { ModelLoader } from './ModelLoader';
import { Hotspots, HotspotsOverlay } from './Hotspots';
import { ViewCubeHud } from './ViewCubeHud';
import { ExposureDiagnosticOverlay } from './ExposureDiagnosticOverlay';
import { ShaderWarmup, ViewerLoader3D } from './ViewerLoader3D';
import { detectSoftwareWebGL, isWebGLAvailable, prefersReducedMotion } from './glSupport';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { getDevicePartsTree } from '../data/partsTreeLoader';
import { PartsLeaderOverlay } from './parts/PartsLeaderOverlay';
import { useAppStore, type CameraPreset } from '../store/useAppStore';
import { useSceneTheme } from './useSceneTheme';

export interface ViewerHandle {
  resetCamera: () => void;
  captureScreenshot: () => void;
  nudgePan: (dxRatio: number, dyRatio: number) => void;
  zoomStep: (factor: number) => void;
  setZoomPercent: (pct: number) => void;
}

interface ViewerProps {
  device: DeviceData;
  hideHud?: boolean;
}

interface CameraRigProps {
  device: DeviceData;
  effectiveDims: { width: number; height: number; depth: number };
  resetSignal: number;
  lowQuality: boolean;
  isBlueprint: boolean;
  onZoomChange: (pct: number, mmPer100Px: number) => void;
  onRegisterScreenshot: (fn: () => void) => void;
  onRegisterPanApi: (api: {
    nudgePan: (dx: number, dy: number) => void;
    zoomStep: (f: number) => void;
    setZoomPercent: (pct: number) => void;
  }) => void;
}

function getFaceExtentsMm(
  dimensionsMM: { width: number; height: number; depth: number },
  preset: CameraPreset,
) {
  const w = mm(dimensionsMM.width);
  const h = mm(dimensionsMM.height);
  const d = mm(dimensionsMM.depth);
  switch (preset) {
    case 'front':
    case 'rear':
      return { faceW: w, faceH: h, faceDepth: d };
    case 'top':
    case 'bottom':
      return { faceW: w, faceH: d, faceDepth: h };
    case 'left':
    case 'right':
      return { faceW: d, faceH: h, faceDepth: w };
    case 'iso':
    default:
      return {
        faceW: Math.max(w, d) * 1.15,
        faceH: Math.max(h, Math.min(w, d) * 0.55) * 1.35,
        faceDepth: Math.max(w, h, d),
      };
  }
}

function computeFitCamera(dimensionsMM: { width: number; height: number; depth: number }) {
  const w = mm(dimensionsMM.width);
  const h = mm(dimensionsMM.height);
  const d = mm(dimensionsMM.depth);
  const maxDim = Math.max(w, h, d);
  const radius = Math.max(0.05, Math.hypot(w, h, d) * 0.5);
  const heightRatio = maxDim > 0 ? h / maxDim : 0;
  const distScale = 1.45 * (heightRatio > 0.55 ? 1 + (heightRatio - 0.55) * 1.05 : 1);
  const position = new THREE.Vector3(
    maxDim * distScale * 0.52,
    maxDim * distScale * 0.36,
    maxDim * distScale * 1.05,
  );
  const fitDistance = position.length();
  return {
    position,
    target: new THREE.Vector3(0, 0, 0),
    radius,
    fitDistance,
    // Exact 10x (1000%) zoom-in and 0.25x (25%) zoom-out relative to fit pose
    minDistance: Math.max(0.004, fitDistance / 10),
    maxDistance: Math.max(4, fitDistance * 4),
    near: Math.max(0.0001, radius * 0.001),
    far: Math.max(24, fitDistance * 50),
  };
}

function computePresetCamera(
  dimensionsMM: { width: number; height: number; depth: number },
  preset: CameraPreset,
  aspect: number,
  viewportW: number,
  viewportH: number,
): { position: THREE.Vector3; orthoZoom: number } {
  const w = mm(dimensionsMM.width);
  const h = mm(dimensionsMM.height);
  const d = mm(dimensionsMM.depth);
  const { faceW, faceH, faceDepth } = getFaceExtentsMm(dimensionsMM, preset);
  const orthoZoom = Math.max(
    18,
    Math.min(
      1400,
      Math.min((viewportH * 0.68) / Math.max(0.08, faceH), (viewportW * 0.74) / Math.max(0.08, faceW)),
    ),
  );

  if (preset === 'iso') {
    return { position: computeFitCamera(dimensionsMM).position, orthoZoom };
  }

  let dir = new THREE.Vector3(0, 0, 1);
  switch (preset) {
    case 'front':
      dir = new THREE.Vector3(0, 0, 1);
      break;
    case 'rear':
      dir = new THREE.Vector3(0, 0, -1);
      break;
    case 'top':
      // Clear minPolarAngle (0.015 rad) so OrbitControls keeps +Z azimuth upright
      dir = new THREE.Vector3(0, 1, 0.06).normalize();
      break;
    case 'bottom':
      // Clear maxPolarAngle (PI * 0.985) so Rear -> Bottom transitions read right-side up
      dir = new THREE.Vector3(0, -1, 0.08).normalize();
      break;
    case 'left':
      dir = new THREE.Vector3(-1, 0, 0);
      break;
    case 'right':
      dir = new THREE.Vector3(1, 0, 0);
      break;
  }

  const vFovRad = THREE.MathUtils.degToRad(38);
  const safeAspect = Math.max(0.65, aspect);
  const distForH = (faceH * 1.48) / (2 * Math.tan(vFovRad / 2));
  const distForW = (faceW * 1.28) / (2 * Math.tan(vFovRad / 2) * safeAspect);
  const dist = faceDepth / 2 + Math.max(distForH, distForW, Math.max(w, h, d) * 0.68);

  return { position: dir.multiplyScalar(dist), orthoZoom };
}

function MeasureOverlay({ pointsMm }: { pointsMm: [number, number, number][] }) {
  if (pointsMm.length === 0) return null;

  const scenePts = pointsMm.map(
    ([x, y, z]) => new THREE.Vector3(mm(x), mm(y), mm(z)),
  );

  let distanceMm: number | null = null;
  let midPt: THREE.Vector3 | null = null;

  if (scenePts.length === 2 && pointsMm.length === 2) {
    const [a, b] = pointsMm;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    distanceMm = Math.sqrt(dx * dx + dy * dy + dz * dz);
    midPt = new THREE.Vector3()
      .addVectors(scenePts[0], scenePts[1])
      .multiplyScalar(0.5);
  }

  return (
    <group name="measure-overlay">
      {scenePts.map((pt, idx) => (
        <mesh key={idx} position={pt}>
          <sphereGeometry args={[0.032, 14, 14]} />
          <meshBasicMaterial color="#fbbf24" toneMapped={false} />
        </mesh>
      ))}
      {scenePts.length === 2 && (
        <Line
          points={[scenePts[0], scenePts[1]]}
          color="#fbbf24"
          lineWidth={2.5}
        />
      )}
      {distanceMm !== null && midPt && (
        <LabelBadge3D
          position={midPt}
          text={`${distanceMm.toFixed(1)} mm`}
          tone="amber"
          heightScale={0.034}
        />
      )}
    </group>
  );
}

const TEMP_CAM_AXIS = new THREE.Vector3(0, 1, 0);
const TEMP_PAN_RIGHT = new THREE.Vector3();
const TEMP_PAN_UP = new THREE.Vector3();
const TEMP_PAN_FWD = new THREE.Vector3();
const TEMP_PAN_DELTA = new THREE.Vector3();

function DemandInvalidator() {
  const { invalidate } = useThree();
  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const layers = useAppStore((s) => s.layers);
  const hoveredHotspotId = useAppStore((s) => s.hoveredHotspotId);
  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const forceFallbackBox = useAppStore((s) => s.forceFallbackBox);
  const showFaceLabels = useAppStore((s) => s.showFaceLabels);
  const ledScenario = useAppStore((s) => s.ledScenario);
  const ledPowerOn = useAppStore((s) => s.ledPowerOn);
  const ledSizeBoost = useAppStore((s) => s.ledSizeBoost);
  const trafficLoad = useAppStore((s) => s.trafficLoad);
  const hoveredLedId = useAppStore((s) => s.hoveredLedId);
  const renderMode = useAppStore((s) => s.renderMode);
  const lightingPreset = useAppStore((s) => s.lightingPreset);
  const exposure = useAppStore((s) => s.exposure);
  const bloomGlow = useAppStore((s) => s.bloomGlow);
  const materialDebugMode = useAppStore((s) => s.materialDebugMode);
  const measurePointsMm = useAppStore((s) => s.measurePointsMm);
  const sectionCutAxis = useAppStore((s) => s.sectionCutAxis);
  const sectionCutOffsetMm = useAppStore((s) => s.sectionCutOffsetMm);
  const isolatedPartId = useAppStore((s) => s.isolatedPartId);
  const hiddenPartIds = useAppStore((s) => s.hiddenPartIds);
  const assemblyMode = useAppStore((s) => s.assemblyMode);
  const assemblyStep = useAppStore((s) => s.assemblyStep);
  const explodedPartHoverId = useAppStore((s) => s.explodedPartHoverId);

  useEffect(() => {
    invalidate();
  }, [
    assemblyMode,
    assemblyStep,
    bloomGlow,
    explodeAmount,
    explodedPartHoverId,
    exposure,
    forceFallbackBox,
    hiddenPartIds,
    hoveredHotspotId,
    hoveredLedId,
    invalidate,
    isolatedPartId,
    layers,
    ledPowerOn,
    ledScenario,
    ledSizeBoost,
    lightingPreset,
    materialDebugMode,
    measurePointsMm,
    renderMode,
    sectionCutAxis,
    sectionCutOffsetMm,
    selectedHotspotId,
    showFaceLabels,
    trafficLoad,
    xrayMode,
  ]);

  return null;
}

function ExposureController({
  exposure,
  isBlueprint,
}: {
  exposure: number;
  isBlueprint: boolean;
}) {
  const { gl, invalidate } = useThree();
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = isBlueprint ? 1.0 : exposure;
    invalidate();
  }, [exposure, gl, invalidate, isBlueprint]);
  return null;
}

function ClayMaterialController({ enabled }: { enabled: boolean }) {
  const { scene, invalidate } = useThree();
  const clayMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#8b919a',
        roughness: 0.86,
        metalness: 0.02,
        envMapIntensity: 0.35,
      }),
    [],
  );

  useEffect(() => {
    scene.overrideMaterial = enabled ? clayMat : null;
    invalidate();
    return () => {
      if (scene.overrideMaterial === clayMat) {
        scene.overrideMaterial = null;
      }
    };
  }, [clayMat, enabled, invalidate, scene]);

  useEffect(() => () => clayMat.dispose(), [clayMat]);
  return null;
}

function CameraRig({
  device,
  effectiveDims,
  resetSignal,
  lowQuality,
  isBlueprint,
  onZoomChange,
  onRegisterScreenshot,
  onRegisterPanApi,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl, scene, size, invalidate } = useThree();
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const tourActive = useAppStore((s) => s.tourActive);
  const tourStepIndex = useAppStore((s) => s.tourStepIndex);
  const setTourActive = useAppStore((s) => s.setTourActive);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);
  const cameraPreset = useAppStore((s) => s.cameraPreset);
  const cameraPresetTick = useAppStore((s) => s.cameraPresetTick);
  const walkAroundActive = useAppStore((s) => s.walkAroundActive);
  const setWalkAroundActive = useAppStore((s) => s.setWalkAroundActive);
  const moveToolActive = useAppStore((s) => s.moveToolActive);
  const ledScenarioFocusTick = useAppStore((s) => s.ledScenarioFocusTick);
  const saveCameraPose = useAppStore((s) => s.saveCameraPose);
  const clearCameraPose = useAppStore((s) => s.clearCameraPose);

  const tourStops = useMemo(() => getDeviceTourStops(device), [device]);
  const fit = useMemo(() => computeFitCamera(effectiveDims), [effectiveDims]);
  const panLimit = useMemo(() => {
    const maxDim = Math.max(mm(effectiveDims.width), mm(effectiveDims.height), mm(effectiveDims.depth));
    return Math.max(0.45, maxDim * 1.6);
  }, [effectiveDims]);

  const baseOrthoZoom = useMemo(() => {
    const { faceW, faceH } = getFaceExtentsMm(effectiveDims, 'iso');
    const vw = Math.max(320, size.width);
    const vh = Math.max(240, size.height);
    return Math.max(
      18,
      Math.min(1400, Math.min((vh * 0.68) / Math.max(0.08, faceH), (vw * 0.74) / Math.max(0.08, faceW))),
    );
  }, [effectiveDims, size.height, size.width]);

  const animatingRef = useRef(false);
  const targetPosRef = useRef(fit.position.clone());
  const targetLookRef = useRef(fit.target.clone());
  const targetOrthoZoomRef = useRef(baseOrthoZoom);
  const prevCameraModeRef = useRef<boolean | null>(null);
  const prevCameraUuidRef = useRef<string | null>(null);
  const prevDeviceIdRef = useRef<string | null>(null);
  const prevPresetTickRef = useRef<number>(cameraPresetTick);
  const lastFocusTickRef = useRef(ledScenarioFocusTick);
  const prevResetSignalRef = useRef(resetSignal);
  const userMovedRef = useRef(false);
  const lastZoomEmitRef = useRef(0);

  // Sync dynamic camera near/far planes to avoid near-clipping ports at 1000% macro zoom
  useEffect(() => {
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const pCam = camera as THREE.PerspectiveCamera;
      pCam.near = fit.near;
      pCam.far = fit.far;
      pCam.updateProjectionMatrix();
    } else if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const oCam = camera as THREE.OrthographicCamera;
      oCam.near = -fit.far;
      oCam.far = fit.far;
      oCam.updateProjectionMatrix();
    }
  }, [camera, fit.far, fit.near]);

  const emitZoomStats = useCallback(() => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - lastZoomEmitRef.current < 45) return;
    lastZoomEmitRef.current = now;

    const ctrl = controlsRef.current;
    const vh = Math.max(1, size.height);
    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      const oCam = camera as THREE.OrthographicCamera;
      const pct = Math.round((oCam.zoom / Math.max(1, baseOrthoZoom)) * 100);
      // 1 scene unit = 1 / mm(1) mm; ortho zoom is pixels per scene unit
      const mmPerUnit = 1 / mm(1);
      const mmPer100Px = (100 / Math.max(1, oCam.zoom)) * mmPerUnit;
      onZoomChange(Math.max(25, Math.min(1000, pct)), mmPer100Px);
    } else {
      const target = ctrl ? ctrl.target : fit.target;
      const dist = Math.max(fit.minDistance, camera.position.distanceTo(target));
      const pct = Math.round((fit.fitDistance / dist) * 100);
      const vFovRad = THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov || 38);
      const visibleWorldH = 2 * dist * Math.tan(vFovRad / 2);
      const mmPerUnit = 1 / mm(1);
      const mmPer100Px = (visibleWorldH * (100 / vh)) * mmPerUnit;
      onZoomChange(Math.max(25, Math.min(1000, pct)), mmPer100Px);
    }
  }, [baseOrthoZoom, camera, fit.fitDistance, fit.minDistance, fit.target, onZoomChange, size.height]);

  const clampTarget = useCallback(
    (target: THREE.Vector3) => {
      target.x = THREE.MathUtils.clamp(target.x, -panLimit, panLimit);
      target.y = THREE.MathUtils.clamp(target.y, -panLimit, panLimit);
      target.z = THREE.MathUtils.clamp(target.z, -panLimit, panLimit);
    },
    [panLimit],
  );

  const nudgePan = useCallback(
    (dxRatio: number, dyRatio: number) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      animatingRef.current = false;
      userMovedRef.current = true;
      const dist = Math.max(fit.minDistance * 1.5, camera.position.distanceTo(ctrl.target));
      const step = dist * 0.16;
      camera.getWorldDirection(TEMP_PAN_FWD);
      TEMP_PAN_RIGHT.crossVectors(TEMP_PAN_FWD, camera.up).normalize();
      TEMP_PAN_UP.crossVectors(TEMP_PAN_RIGHT, TEMP_PAN_FWD).normalize();
      TEMP_PAN_DELTA.set(0, 0, 0)
        .addScaledVector(TEMP_PAN_RIGHT, dxRatio * step)
        .addScaledVector(TEMP_PAN_UP, dyRatio * step);
      ctrl.target.add(TEMP_PAN_DELTA);
      clampTarget(ctrl.target);
      camera.position.add(TEMP_PAN_DELTA);
      ctrl.update();
      invalidate();
    },
    [camera, clampTarget, fit.minDistance, invalidate],
  );

  const zoomStep = useCallback(
    (factor: number) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      animatingRef.current = false;
      userMovedRef.current = true;
      if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = THREE.MathUtils.clamp(ortho.zoom / factor, baseOrthoZoom * 0.25, baseOrthoZoom * 10);
        ortho.updateProjectionMatrix();
      } else {
        const offset = camera.position.clone().sub(ctrl.target);
        const nextLen = THREE.MathUtils.clamp(offset.length() * factor, fit.minDistance, fit.maxDistance);
        offset.setLength(nextLen);
        camera.position.copy(ctrl.target).add(offset);
      }
      ctrl.update();
      lastZoomEmitRef.current = 0;
      emitZoomStats();
      invalidate();
    },
    [baseOrthoZoom, camera, emitZoomStats, fit.maxDistance, fit.minDistance, invalidate],
  );

  const setZoomPercent = useCallback(
    (pct: number) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      const clampedPct = THREE.MathUtils.clamp(pct, 25, 1000);
      animatingRef.current = false;
      userMovedRef.current = true;
      if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = baseOrthoZoom * (clampedPct / 100);
        ortho.updateProjectionMatrix();
      } else {
        const targetDist = THREE.MathUtils.clamp(
          fit.fitDistance / (clampedPct / 100),
          fit.minDistance,
          fit.maxDistance,
        );
        const offset = camera.position.clone().sub(ctrl.target);
        if (offset.lengthSq() < 1e-8) offset.set(0.52, 0.36, 1.05);
        offset.setLength(targetDist);
        camera.position.copy(ctrl.target).add(offset);
      }
      ctrl.update();
      lastZoomEmitRef.current = 0;
      emitZoomStats();
      invalidate();
    },
    [baseOrthoZoom, camera, emitZoomStats, fit.fitDistance, fit.maxDistance, fit.minDistance, invalidate],
  );

  useEffect(() => {
    onRegisterPanApi({ nudgePan, zoomStep, setZoomPercent });
  }, [nudgePan, onRegisterPanApi, setZoomPercent, zoomStep]);

  // Arrow-key pan & +/- zoom shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        return;
      }
      if (tourActive) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudgePan(-1, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudgePan(1, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudgePan(0, 1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudgePan(0, -1);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomStep(0.8);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomStep(1.25);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nudgePan, tourActive, zoomStep]);

  // CRITICAL: DO NOT depend on sessionCameraPoses! Reading via getState() prevents
  // onEnd -> saveCameraPose -> re-run -> snap-back loop!
  useEffect(() => {
    if (tourActive) return;

    const deviceChanged = prevDeviceIdRef.current !== device.id;
    const cameraChanged = prevCameraUuidRef.current !== camera.uuid;
    const isReset = resetSignal !== prevResetSignalRef.current;
    const presetChanged = cameraPresetTick !== prevPresetTickRef.current;
    const modeSwitched = prevCameraModeRef.current !== isBlueprint;

    prevDeviceIdRef.current = device.id;
    prevCameraUuidRef.current = camera.uuid;
    prevResetSignalRef.current = resetSignal;
    prevPresetTickRef.current = cameraPresetTick;
    prevCameraModeRef.current = isBlueprint;

    if (!deviceChanged && !cameraChanged && !isReset && !presetChanged && !modeSwitched) {
      return;
    }

    if (isReset) {
      clearCameraPose(device.id);
      userMovedRef.current = false;
    }

    const aspect = size.height > 0 ? size.width / size.height : 1.5;
    const { position: nextPos, orthoZoom } = computePresetCamera(
      effectiveDims,
      cameraPreset,
      aspect,
      Math.max(320, size.width),
      Math.max(240, size.height),
    );
    targetPosRef.current.copy(nextPos);
    targetLookRef.current.copy(fit.target);
    targetOrthoZoomRef.current = orthoZoom;

    const saved = useAppStore.getState().sessionCameraPoses[device.id];
    const shouldRestoreSaved =
      deviceChanged &&
      !isReset &&
      !isBlueprint &&
      cameraPreset === 'iso' &&
      !presetChanged &&
      Boolean(saved);

    if (shouldRestoreSaved && saved) {
      camera.position.set(saved.pos[0], saved.pos[1], saved.pos[2]);
      if (controlsRef.current) {
        controlsRef.current.target.set(saved.target[0], saved.target[1], saved.target[2]);
        clampTarget(controlsRef.current.target);
        controlsRef.current.update();
      }
      userMovedRef.current = true;
      animatingRef.current = false;
      lastZoomEmitRef.current = 0;
      emitZoomStats();
      invalidate();
      return;
    }

    if (deviceChanged || cameraChanged || modeSwitched || reducedMotion) {
      camera.position.copy(nextPos);
      if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
        (camera as THREE.OrthographicCamera).zoom = orthoZoom;
        camera.updateProjectionMatrix();
      }
      if (controlsRef.current) {
        controlsRef.current.target.copy(fit.target);
        controlsRef.current.update();
      }
      animatingRef.current = false;
      lastZoomEmitRef.current = 0;
      emitZoomStats();
      invalidate();
    } else {
      animatingRef.current = true;
      invalidate();
    }
  }, [
    camera,
    cameraPreset,
    cameraPresetTick,
    clampTarget,
    clearCameraPose,
    device.id,
    effectiveDims,
    emitZoomStats,
    fit.target,
    invalidate,
    isBlueprint,
    reducedMotion,
    resetSignal,
    size.height,
    size.width,
    tourActive,
  ]);

  // Smooth auto-focus glide toward front LED zone ONLY when explicitly requested (focusCamera=true)
  useEffect(() => {
    if (ledScenarioFocusTick === lastFocusTickRef.current) return;
    lastFocusTickRef.current = ledScenarioFocusTick;
    if (tourActive || isBlueprint) return;
    const w = mm(effectiveDims.width);
    const h = mm(effectiveDims.height);
    const d = mm(effectiveDims.depth);
    const focusDist = Math.max(w * 0.65, d * 1.15, h * 4.5, 0.52);
    targetLookRef.current.set(-w * 0.14, 0, d * 0.42);
    targetPosRef.current.set(-w * 0.18, h * 1.35 + focusDist * 0.28, d * 0.5 + focusDist * 0.85);
    animatingRef.current = true;
    invalidate();
  }, [effectiveDims, invalidate, isBlueprint, ledScenarioFocusTick, tourActive]);

  // Smooth flythrough whenever active tour step changes
  useEffect(() => {
    if (!tourActive || tourStops.length === 0) return;
    const stop = tourStops[Math.min(tourStepIndex, tourStops.length - 1)];
    if (!stop) return;

    targetPosRef.current.set(
      mm(stop.cameraOffsetMm[0]),
      mm(stop.cameraOffsetMm[1]),
      mm(stop.cameraOffsetMm[2]),
    );
    targetLookRef.current.set(
      mm(stop.targetOffsetMm[0]),
      mm(stop.targetOffsetMm[1]),
      mm(stop.targetOffsetMm[2]),
    );
    animatingRef.current = true;
    invalidate();

    if (stop.hotspotId) {
      setSelectedHotspotId(stop.hotspotId);
    }
  }, [invalidate, setSelectedHotspotId, tourActive, tourStepIndex, tourStops]);

  useEffect(() => {
    onRegisterScreenshot(() => {
      gl.render(scene, camera);
      const dataUrl = gl.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${device.id}-3d.png`;
      link.href = dataUrl;
      link.click();
    });
  }, [camera, device.id, gl, onRegisterScreenshot, scene]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    if (animatingRef.current) {
      const lambda = tourActive ? 4.5 : 8;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPosRef.current.x, lambda, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPosRef.current.y, lambda, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPosRef.current.z, lambda, delta);

      if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
        const orthoCam = camera as THREE.OrthographicCamera;
        orthoCam.zoom = THREE.MathUtils.damp(orthoCam.zoom, targetOrthoZoomRef.current, lambda, delta);
        orthoCam.updateProjectionMatrix();
      }

      controlsRef.current.target.x = THREE.MathUtils.damp(
        controlsRef.current.target.x,
        targetLookRef.current.x,
        lambda,
        delta,
      );
      controlsRef.current.target.y = THREE.MathUtils.damp(
        controlsRef.current.target.y,
        targetLookRef.current.y,
        lambda,
        delta,
      );
      controlsRef.current.target.z = THREE.MathUtils.damp(
        controlsRef.current.target.z,
        targetLookRef.current.z,
        lambda,
        delta,
      );

      controlsRef.current.update();
      emitZoomStats();
      invalidate();

      const zoomSettled =
        !(camera as THREE.OrthographicCamera).isOrthographicCamera ||
        Math.abs((camera as THREE.OrthographicCamera).zoom - targetOrthoZoomRef.current) < 0.3;

      if (camera.position.distanceTo(targetPosRef.current) < 0.004 && zoomSettled) {
        camera.position.copy(targetPosRef.current);
        if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
          (camera as THREE.OrthographicCamera).zoom = targetOrthoZoomRef.current;
          camera.updateProjectionMatrix();
        }
        controlsRef.current.target.copy(targetLookRef.current);
        controlsRef.current.update();
        animatingRef.current = false;
        lastZoomEmitRef.current = 0;
        emitZoomStats();
      }
      return;
    }

    if (walkAroundActive && !reducedMotion && !tourActive) {
      const angle = delta * 0.55;
      const offset = camera.position.clone().sub(controlsRef.current.target);
      offset.applyAxisAngle(TEMP_CAM_AXIS, angle);
      camera.position.copy(controlsRef.current.target).add(offset);
      controlsRef.current.update();
      invalidate();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={!tourActive}
      screenSpacePanning={true}
      zoomToCursor={true}
      enableDamping={!lowQuality}
      dampingFactor={0.07}
      mouseButtons={{
        LEFT: moveToolActive ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.PAN,
      }}
      touches={{
        ONE: THREE.TOUCH.ROTATE,
        TWO: THREE.TOUCH.DOLLY_PAN,
      }}
      minDistance={fit.minDistance}
      maxDistance={fit.maxDistance}
      minZoom={baseOrthoZoom * 0.25}
      maxZoom={baseOrthoZoom * 10}
      minPolarAngle={0.002}
      maxPolarAngle={Math.PI - 0.002}
      onChange={() => {
        if (controlsRef.current) {
          clampTarget(controlsRef.current.target);
        }
        emitZoomStats();
        invalidate();
      }}
      onEnd={() => {
        if (controlsRef.current && !tourActive && !isBlueprint && userMovedRef.current) {
          saveCameraPose(device.id, {
            pos: [
              Number(camera.position.x.toFixed(4)),
              Number(camera.position.y.toFixed(4)),
              Number(camera.position.z.toFixed(4)),
            ],
            target: [
              Number(controlsRef.current.target.x.toFixed(4)),
              Number(controlsRef.current.target.y.toFixed(4)),
              Number(controlsRef.current.target.z.toFixed(4)),
            ],
          });
        }
      }}
      onStart={() => {
        animatingRef.current = false;
        userMovedRef.current = true;
        if (tourActive) {
          setTourActive(false);
        }
        if (walkAroundActive) {
          setWalkAroundActive(false);
        }
      }}
    />
  );
}

const KEY_TO_PRESET: Record<string, CameraPreset> = {
  '0': 'iso',
  '1': 'front',
  '2': 'rear',
  '3': 'top',
  '4': 'bottom',
  '5': 'left',
  '6': 'right',
};

export const Viewer = forwardRef<ViewerHandle, ViewerProps>(function Viewer(
  { device, hideHud = false },
  ref,
) {
  const qualityMode = useAppStore((s) => s.qualityMode);
  const forceFallbackBox = useAppStore((s) => s.forceFallbackBox);
  const cameraResetTick = useAppStore((s) => s.cameraResetTick);
  const triggerCameraReset = useAppStore((s) => s.triggerCameraReset);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);
  const setCameraPreset = useAppStore((s) => s.setCameraPreset);
  const measureMode = useAppStore((s) => s.measureMode);
  const measurePointsMm = useAppStore((s) => s.measurePointsMm);
  const renderMode = useAppStore((s) => s.renderMode);
  const lightingPreset = useAppStore((s) => s.lightingPreset);
  const exposure = useAppStore((s) => s.exposure);
  const bloomGlow = useAppStore((s) => s.bloomGlow);
  const materialDebugMode = useAppStore((s) => s.materialDebugMode);

  const sceneTheme = useSceneTheme();
  const isBlueprint = renderMode === 'blueprint';
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;

  const [localResetTick, setLocalResetTick] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);
  const [mmPer100Px, setMmPer100Px] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const screenshotFnRef = useRef<(() => void) | null>(null);
  const panApiRef = useRef<{
    nudgePan: (dx: number, dy: number) => void;
    zoomStep: (f: number) => void;
    setZoomPercent: (pct: number) => void;
  } | null>(null);
  const hotspotOverlayRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const moveToolActive = useAppStore((s) => s.moveToolActive);

  const effectiveDims = useMemo(() => getEffectiveDimensionsMM(device), [device]);
  const hotspots = useMemo(() => getDeviceHotspots(device), [device]);
  const partsTree = useMemo(() => getDevicePartsTree(device), [device]);

  const combinedResetTick = cameraResetTick + localResetTick;

  const handleReset = useCallback(() => {
    setLocalResetTick((t) => t + 1);
  }, []);

  const handleZoomChange = useCallback((pct: number, mm100: number) => {
    setZoomPct(pct);
    setMmPer100Px(mm100);
  }, []);

  // Prevent browser page scroll while wheel-zooming inside the 3D canvas
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  useEffect(() => {
    if (hideHud) return;
    const onKeyDown = (e: KeyboardEvent) => {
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
      if (e.key === 'r' || e.key === 'R') {
        triggerCameraReset();
        return;
      }
      const preset = KEY_TO_PRESET[e.key];
      if (preset) {
        setCameraPreset(preset);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hideHud, setCameraPreset, triggerCameraReset]);

  useImperativeHandle(
    ref,
    () => ({
      resetCamera: handleReset,
      captureScreenshot: () => {
        screenshotFnRef.current?.();
      },
      nudgePan: (dx, dy) => {
        panApiRef.current?.nudgePan(dx, dy);
      },
      zoomStep: (factor) => {
        panApiRef.current?.zoomStep(factor);
      },
      setZoomPercent: (pct) => {
        panApiRef.current?.setZoomPercent(pct);
      },
    }),
    [handleReset],
  );

  const maxExtentMm = Math.max(
    effectiveDims.width,
    effectiveDims.height,
    effectiveDims.depth,
  );
  const viewerFit = useMemo(() => computeFitCamera(effectiveDims), [effectiveDims]);
  const fogNear = Math.max(isBlueprint ? 14 : 7.5, viewerFit.fitDistance * 1.45);
  const fogFar = Math.max(isBlueprint ? 34 : 20, viewerFit.fitDistance * 3.8);

  // Convert linear 25..1000 zoom % to logarithmic 0..100 slider position
  const zoomSliderVal = Math.round(((Math.log(zoomPct / 25)) / Math.log(1000 / 25)) * 100);
  const handleSliderChange = (raw: number) => {
    const pct = Math.round(25 * Math.pow(1000 / 25, raw / 100));
    panApiRef.current?.setZoomPercent(pct);
  };

  if (!isWebGLAvailable() || contextLost) {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
        style={{ backgroundColor: sceneTheme.bg }}
      >
        <p className="text-sm font-medium text-slate-200">
          {contextLost ? '3D WebGL context was interrupted.' : '3D WebGL context is disabled in this browser.'}
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-400">
          Use the 2D CAD Faceplate SVG and engineering tabs on the right to inspect every port and face.
        </p>
        {contextLost && (
          <button
            type="button"
            onClick={() => setContextLost(false)}
            className="mt-3 rounded-md border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700"
          >
            Restore 3D Viewport
          </button>
        )}
      </div>
    );
  }

  const bgHex = isBlueprint ? sceneTheme.blueprintBg : sceneTheme.bg;
  const showMacroScaleBar = zoomPct >= 220;
  const scaleMmLabel =
    mmPer100Px < 2 ? `${mmPer100Px.toFixed(1)} mm` : `${Math.round(mmPer100Px)} mm`;

  return (
    <div
      ref={containerRef}
      style={{ backgroundColor: bgHex }}
      className={`relative h-full w-full select-none ${measureMode ? 'cursor-crosshair' : moveToolActive ? 'cursor-grab active:cursor-grabbing' : ''}`}
      onDoubleClick={() => {
        if (!measureMode) triggerCameraReset();
      }}
      role="region"
      aria-label={`3D hardware viewer for ${device.name}`}
    >
      <ErrorBoundary>
        <Canvas
          frameloop="demand"
          shadows={!lowQuality && !isBlueprint}
          dpr={lowQuality ? 1 : [1, 2]}
          gl={{
            antialias: !lowQuality,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: isBlueprint ? 1.0 : exposure,
          }}
          onPointerMissed={() => {
            if (!measureMode) setSelectedHotspotId(null);
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.localClippingEnabled = true;
            const canvas = gl.domElement;
            canvas.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            canvas.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          {isBlueprint ? (
            <OrthographicCamera makeDefault near={-40} far={60} zoom={120} />
          ) : (
            <PerspectiveCamera makeDefault fov={38} near={0.002} far={80} />
          )}

          <color attach="background" args={[bgHex]} />
          <fog attach="fog" args={[bgHex, fogNear, fogFar]} />

          <DemandInvalidator />
          <ExposureController exposure={exposure} isBlueprint={isBlueprint} />
          <ClayMaterialController enabled={materialDebugMode === 'clay' && !isBlueprint} />
          <Lights
            lowQuality={lowQuality}
            blueprintMode={isBlueprint}
            preset={lightingPreset}
            maxExtentMm={maxExtentMm}
          />

          <Selection enabled={!lowQuality && !isBlueprint}>
            <group>
              <Suspense fallback={<ViewerLoader3D dimsMm={effectiveDims} label={device.name} />}>
                <ModelLoader
                  device={device}
                  forceFallback={forceFallbackBox}
                  lowQuality={lowQuality}
                />
                <ShaderWarmup isSoftwareGl={isSoftwareGl} triggerKey={device.id} />
              </Suspense>
              <Hotspots hotspots={hotspots} overlayRefs={hotspotOverlayRefs} />
              <MeasureOverlay pointsMm={measurePointsMm} />
            </group>

            {!lowQuality && !isBlueprint && (
              <EffectComposer multisampling={0} autoClear={false}>
                <Outline
                  visibleEdgeColor="#22d3ee"
                  hiddenEdgeColor="#0ea5e9"
                  edgeStrength={3.6}
                  blur={false}
                />
                <Bloom
                  mipmapBlur
                  luminanceThreshold={1.08}
                  luminanceSmoothing={0.2}
                  intensity={bloomGlow}
                />
              </EffectComposer>
            )}
          </Selection>

          <Stage
            deviceHeightMm={effectiveDims.height}
            maxExtentMm={maxExtentMm}
            lowQuality={lowQuality}
            blueprintMode={isBlueprint}
          />

          <CameraRig
            device={device}
            effectiveDims={effectiveDims}
            resetSignal={combinedResetTick}
            lowQuality={lowQuality}
            isBlueprint={isBlueprint}
            onZoomChange={handleZoomChange}
            onRegisterScreenshot={(fn) => {
              screenshotFnRef.current = fn;
            }}
            onRegisterPanApi={(api) => {
              panApiRef.current = api;
            }}
          />
        </Canvas>
      </ErrorBoundary>

      <HotspotsOverlay hotspots={hotspots} overlayRefs={hotspotOverlayRefs} />
      <PartsLeaderOverlay tree={partsTree} />
      <ExposureDiagnosticOverlay canvasContainerRef={containerRef} />

      {/* Zoom Controls (25% – 1000%) + Macro mm Scale Bar */}
      <div
        data-testid="viewer-zoom-hud"
        className={`absolute left-3 z-20 flex flex-col gap-1.5 ${hideHud ? 'top-3' : 'bottom-4'}`}
      >
        {showMacroScaleBar && (
          <div
            data-testid="viewer-scale-bar"
            className="pointer-events-none flex items-center gap-2 rounded border border-cyan-400/35 bg-[#0b0f17]/88 px-2 py-1 font-mono text-[13px] text-cyan-200"
          >
            <div className="relative h-1.5 w-[100px] border-x border-b border-cyan-300" />
            <span className="tabular-nums">{scaleMmLabel}</span>
          </div>
        )}
        <div className="flex items-center gap-1 rounded-full border border-white/10 bg-[#0d121a]/92 px-2 py-1 text-[13px] text-slate-200 shadow-lg">
          <button
            type="button"
            aria-label="Zoom out"
            data-testid="viewer-zoom-out"
            onClick={() => panApiRef.current?.zoomStep(1.25)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Minus className="h-3 w-3" aria-hidden="true" />
          </button>
          <input
            type="range"
            aria-label="Zoom level"
            data-testid="viewer-zoom-slider"
            min={0}
            max={100}
            step={1}
            value={Math.max(0, Math.min(100, zoomSliderVal))}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="hidden sm:block w-16 accent-[#22D3EE] cursor-pointer"
          />
          <button
            type="button"
            aria-label="Zoom in"
            data-testid="viewer-zoom-in"
            onClick={() => panApiRef.current?.zoomStep(0.8)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="viewer-zoom-pct"
            onClick={() => panApiRef.current?.setZoomPercent(100)}
            title="Reset zoom to 100%"
            className="min-w-[42px] rounded-full px-1.5 py-0.5 font-mono text-[13px] font-semibold text-cyan-300 hover:bg-white/10 tabular-nums cursor-pointer"
          >
            {zoomPct}%
          </button>
          {zoomPct !== 100 && (
            <button
              type="button"
              aria-label="Reset zoom to 100%"
              onClick={() => panApiRef.current?.setZoomPercent(100)}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {!hideHud && (
        <>
          <div className="pointer-events-none absolute top-3 left-3 rounded border border-white/10 bg-[#0d121a]/88 px-2.5 py-1 text-[13px] text-slate-400">
            {isBlueprint
              ? 'Blueprint Ortho · Drag to orbit · Scroll to zoom · Keys 0–6 faces'
              : 'Drag to orbit · Scroll to zoom · Keys 0–6 faces · Double-click to reset'}
          </div>
          {isBlueprint && (
            <div className="pointer-events-none absolute top-11 left-3 flex items-center gap-2 rounded border border-cyan-400/40 bg-[#071326]/90 px-2.5 py-1 font-mono text-[13px] font-semibold text-cyan-200">
              <span>W: {effectiveDims.width} mm</span>
              <span>·</span>
              <span>H: {effectiveDims.height} mm</span>
              <span>·</span>
              <span>D: {effectiveDims.depth} mm</span>
            </div>
          )}

          <ViewCubeHud />
        </>
      )}
    </div>
  );
});

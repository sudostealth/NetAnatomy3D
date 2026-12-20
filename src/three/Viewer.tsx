import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Bloom, EffectComposer, Outline, Selection } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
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
import { detectSoftwareWebGL, isWebGLAvailable, prefersReducedMotion } from './glSupport';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { getDevicePartsTree } from '../data/partsTreeLoader';
import { PartsLeaderOverlay } from './parts/PartsLeaderOverlay';
import { useAppStore, type CameraPreset } from '../store/useAppStore';

export interface ViewerHandle {
  resetCamera: () => void;
  captureScreenshot: () => void;
  nudgePan: (dxRatio: number, dyRatio: number) => void;
  zoomStep: (factor: number) => void;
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
  onRegisterScreenshot: (fn: () => void) => void;
  onRegisterPanApi: (api: { nudgePan: (dx: number, dy: number) => void; zoomStep: (f: number) => void }) => void;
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
  const dist = maxDim * 1.45;
  return {
    position: new THREE.Vector3(dist * 0.52, dist * 0.36, dist * 1.05),
    target: new THREE.Vector3(0, 0, 0),
    minDistance: Math.max(0.25, maxDim * 0.42),
    maxDistance: Math.max(6, maxDim * 5.2),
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
    explodeAmount,
    explodedPartHoverId,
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

function CameraRig({
  device,
  effectiveDims,
  resetSignal,
  lowQuality,
  isBlueprint,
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
  const sessionCameraPoses = useAppStore((s) => s.sessionCameraPoses);
  const saveCameraPose = useAppStore((s) => s.saveCameraPose);
  const clearCameraPose = useAppStore((s) => s.clearCameraPose);

  const tourStops = useMemo(() => getDeviceTourStops(device), [device]);
  const fit = useMemo(() => computeFitCamera(effectiveDims), [effectiveDims]);
  const panLimit = useMemo(() => {
    const maxDim = Math.max(mm(effectiveDims.width), mm(effectiveDims.height), mm(effectiveDims.depth));
    return Math.max(0.45, maxDim * 1.5);
  }, [effectiveDims]);

  const animatingRef = useRef(false);
  const targetPosRef = useRef(fit.position.clone());
  const targetLookRef = useRef(fit.target.clone());
  const targetOrthoZoomRef = useRef(120);
  const prevCameraModeRef = useRef<boolean | null>(null);
  const lastFocusTickRef = useRef(ledScenarioFocusTick);
  const restoredForDeviceRef = useRef<string | null>(null);
  const prevResetSignalRef = useRef(resetSignal);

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
      const dist = Math.max(0.18, camera.position.distanceTo(ctrl.target));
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
    [camera, clampTarget, invalidate],
  );

  const zoomStep = useCallback(
    (factor: number) => {
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      animatingRef.current = false;
      if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
        const ortho = camera as THREE.OrthographicCamera;
        ortho.zoom = THREE.MathUtils.clamp(ortho.zoom / factor, 18, 1800);
        ortho.updateProjectionMatrix();
      } else {
        const offset = camera.position.clone().sub(ctrl.target);
        const nextLen = THREE.MathUtils.clamp(offset.length() * factor, fit.minDistance, fit.maxDistance);
        offset.setLength(nextLen);
        camera.position.copy(ctrl.target).add(offset);
      }
      ctrl.update();
      invalidate();
    },
    [camera, fit.maxDistance, fit.minDistance, invalidate],
  );

  useEffect(() => {
    onRegisterPanApi({ nudgePan, zoomStep });
  }, [nudgePan, onRegisterPanApi, zoomStep]);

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
        zoomStep(0.84);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomStep(1.18);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nudgePan, tourActive, zoomStep]);

  useEffect(() => {
    if (tourActive) return;
    const isReset = resetSignal !== prevResetSignalRef.current;
    prevResetSignalRef.current = resetSignal;
    if (isReset) {
      clearCameraPose(device.id);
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

    const modeSwitched = prevCameraModeRef.current !== isBlueprint;
    prevCameraModeRef.current = isBlueprint;

    const shouldRestoreSaved =
      !isReset &&
      !isBlueprint &&
      cameraPreset === 'iso' &&
      cameraPresetTick === 0 &&
      restoredForDeviceRef.current !== device.id &&
      sessionCameraPoses[device.id];

    if (shouldRestoreSaved) {
      const saved = sessionCameraPoses[device.id];
      restoredForDeviceRef.current = device.id;
      camera.position.set(saved.pos[0], saved.pos[1], saved.pos[2]);
      if (controlsRef.current) {
        controlsRef.current.target.set(saved.target[0], saved.target[1], saved.target[2]);
        clampTarget(controlsRef.current.target);
        controlsRef.current.update();
      }
      animatingRef.current = false;
      invalidate();
      return;
    }

    restoredForDeviceRef.current = device.id;

    if ((resetSignal === 0 && cameraPresetTick === 0) || modeSwitched) {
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
    fit.target,
    invalidate,
    isBlueprint,
    resetSignal,
    sessionCameraPoses,
    size.height,
    size.width,
    tourActive,
  ]);

  // Smooth auto-focus glide toward front LED zone when scenario changes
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
      key={isBlueprint ? 'controls-ortho' : 'controls-persp'}
      ref={controlsRef}
      makeDefault
      enablePan={!tourActive}
      screenSpacePanning={true}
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
      minZoom={18}
      maxZoom={1800}
      minPolarAngle={0.015}
      maxPolarAngle={Math.PI * 0.985}
      onChange={() => {
        if (controlsRef.current) {
          clampTarget(controlsRef.current.target);
        }
        invalidate();
      }}
      onEnd={() => {
        if (controlsRef.current && !tourActive && !isBlueprint) {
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

  const isBlueprint = renderMode === 'blueprint';
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;

  const [localResetTick, setLocalResetTick] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const screenshotFnRef = useRef<(() => void) | null>(null);
  const panApiRef = useRef<{ nudgePan: (dx: number, dy: number) => void; zoomStep: (f: number) => void } | null>(null);
  const hotspotOverlayRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const moveToolActive = useAppStore((s) => s.moveToolActive);

  const effectiveDims = useMemo(() => getEffectiveDimensionsMM(device), [device]);
  const hotspots = useMemo(() => getDeviceHotspots(device), [device]);
  const partsTree = useMemo(() => getDevicePartsTree(device), [device]);

  const combinedResetTick = cameraResetTick + localResetTick;

  const handleReset = useCallback(() => {
    setLocalResetTick((t) => t + 1);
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
    }),
    [handleReset],
  );

  const maxExtentMm = Math.max(
    effectiveDims.width,
    effectiveDims.height,
    effectiveDims.depth,
  );

  if (!isWebGLAvailable() || contextLost) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-[#0a0e14] p-6 text-center">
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

  const bgHex = isBlueprint ? '#071326' : '#0a0e14';

  return (
    <div
      className={`relative h-full w-full select-none ${
        isBlueprint ? 'bg-[#071326]' : 'bg-[#0a0e14]'
      } ${measureMode ? 'cursor-crosshair' : moveToolActive ? 'cursor-grab active:cursor-grabbing' : ''}`}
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
            toneMappingExposure: isBlueprint ? 1.0 : 1.08,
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
          <OrthographicCamera makeDefault near={-20} far={60} zoom={120} position={[3, 2, 6]} />
        ) : (
          <PerspectiveCamera makeDefault fov={38} near={0.02} far={80} position={[3, 2, 6]} />
        )}

        <color attach="background" args={[bgHex]} />
        <fog attach="fog" args={[bgHex, isBlueprint ? 14 : 7.5, isBlueprint ? 34 : 20]} />

        <DemandInvalidator />
        <Lights lowQuality={lowQuality} blueprintMode={isBlueprint} />

        <Selection enabled={!lowQuality && !isBlueprint}>
          <group>
            <ModelLoader
              device={device}
              forceFallback={forceFallbackBox}
              lowQuality={lowQuality}
            />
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
                luminanceThreshold={0.92}
                luminanceSmoothing={0.22}
                intensity={0.55}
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

      {!hideHud && (
        <>
          <div className="pointer-events-none absolute top-3 left-3 rounded border border-white/10 bg-[#0d121a]/85 px-2.5 py-1 text-[11px] text-slate-400">
            {isBlueprint
              ? 'Blueprint Ortho · Drag to orbit · Scroll to zoom · Keys 0–6 faces'
              : 'Drag to orbit · Scroll to zoom · Keys 0–6 faces · Double-click to reset'}
          </div>
          {isBlueprint && (
            <div className="pointer-events-none absolute top-11 left-3 flex items-center gap-2 rounded border border-cyan-400/40 bg-[#071326]/90 px-2.5 py-1 font-mono text-[10.5px] font-semibold text-cyan-200">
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

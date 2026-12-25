import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Camera, ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from 'lucide-react';
import type {
  DeviceData,
  FaultInspectablePartData,
  FaultScenarioData,
  LessonData,
} from '../../data/schemas';
import { getDeviceById, getDeviceHotspots } from '../../data/loader';
import { mm } from '../../three/constants';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { Lights } from '../../three/Lights';
import { Stage } from '../../three/Stage';
import { Hotspots, HotspotsOverlay } from '../../three/Hotspots';
import { GenericNetworkChassis } from '../../three/GenericNetworkChassis';
import { getProceduralBuilder } from '../../three/builders/registry';
import { getLabPartById } from '../../three/builders/parts/partCatalog';
import type { LabBuilderProps, LabPartId } from '../../three/builders/parts/types';
import { useLocale } from '../../lib/i18nFormat';
import { useAppStore } from '../../store/useAppStore';
import { IspChain3DScene } from './IspChain3DScene';
import { FaultScene3D } from './FaultScene3D';

export type LearnViewportMode =
  | {
      kind: 'lesson';
      lesson: LessonData;
      partProps: LabBuilderProps;
      ispFaultMode: 'none' | 'nttn-cut' | 'odn-fault';
      selectedHopId: string | null;
      onSelectHop: (hopId: string) => void;
    }
  | {
      kind: 'fault';
      fault: FaultScenarioData;
      inspectedIds: string[];
      selectedPartId: string | null;
      onInspectPart: (part: FaultInspectablePartData) => void;
    };

interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  minDistance: number;
  maxDistance: number;
  floorHeightMm: number;
  maxExtentMm: number;
}

function getCameraPose(mode: LearnViewportMode, device?: DeviceData): CameraPose {
  if (mode.kind === 'fault') {
    return {
      position: new THREE.Vector3(0.06, 0.24, 0.42),
      target: new THREE.Vector3(0, 0.015, 0),
      minDistance: 0.14,
      maxDistance: 2.2,
      floorHeightMm: 10,
      maxExtentMm: 260,
    };
  }

  const { lesson } = mode;
  if (lesson.scene.mode === 'isp-chain') {
    return {
      position: new THREE.Vector3(0, 0.34, 0.72),
      target: new THREE.Vector3(0, 0.02, 0),
      minDistance: 0.24,
      maxDistance: 3.5,
      floorHeightMm: 2,
      maxExtentMm: 520,
    };
  }

  if (lesson.scene.mode === 'device' && device) {
    const maxDim = Math.max(
      mm(device.dimensionsMM.width),
      mm(device.dimensionsMM.height),
      mm(device.dimensionsMM.depth),
    );
    const dist = maxDim * 1.4;
    return {
      position: new THREE.Vector3(dist * 0.48, dist * 0.34, dist * 1.04),
      target: new THREE.Vector3(0, 0, 0),
      minDistance: Math.max(0.24, maxDim * 0.42),
      maxDistance: Math.max(4, maxDim * 4.5),
      floorHeightMm: device.dimensionsMM.height,
      maxExtentMm: Math.max(
        device.dimensionsMM.width,
        device.dimensionsMM.height,
        device.dimensionsMM.depth,
      ),
    };
  }

  const partDef = getLabPartById((lesson.scene.partId ?? 'fiber-connector') as LabPartId);
  const extent = mm(partDef.scaleMm);
  const dist = extent * partDef.cameraDistanceFactor;
  return {
    position: new THREE.Vector3(dist * 0.6, dist * 0.42, dist * 0.94),
    target: new THREE.Vector3(0, 0, 0),
    minDistance: Math.max(0.16, extent * 0.45),
    maxDistance: Math.max(2.5, extent * 5.0),
    floorHeightMm: partDef.id === 'plc-splitter' ? 28 : 26,
    maxExtentMm: partDef.scaleMm * 1.15,
  };
}

interface LearnCameraRigProps {
  pose: CameraPose;
  sceneKey: string;
  resetSignal: number;
  lowQuality: boolean;
  onRegisterScreenshot: (fn: () => void) => void;
}

function LearnCameraRig({
  pose,
  sceneKey,
  resetSignal,
  lowQuality,
  onRegisterScreenshot,
}: LearnCameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl, scene } = useThree();

  const animatingRef = useRef(false);
  const targetPosRef = useRef(pose.position.clone());
  const targetLookRef = useRef(pose.target.clone());
  const lastKeyRef = useRef(sceneKey);

  useEffect(() => {
    targetPosRef.current.copy(pose.position);
    targetLookRef.current.copy(pose.target);

    const keyChanged = lastKeyRef.current !== sceneKey;
    lastKeyRef.current = sceneKey;

    if (resetSignal === 0 || keyChanged) {
      camera.position.copy(pose.position);
      if (controlsRef.current) {
        controlsRef.current.target.copy(pose.target);
        controlsRef.current.update();
      }
      animatingRef.current = false;
    } else {
      animatingRef.current = true;
    }
  }, [camera, pose, resetSignal, sceneKey]);

  useEffect(() => {
    onRegisterScreenshot(() => {
      gl.render(scene, camera);
      const dataUrl = gl.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${sceneKey}-netanatomy.png`;
      link.href = dataUrl;
      link.click();
    });
  }, [camera, gl, onRegisterScreenshot, scene, sceneKey]);

  useFrame((_, delta) => {
    if (!animatingRef.current || !controlsRef.current) return;

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPosRef.current.x, 7, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPosRef.current.y, 7, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPosRef.current.z, 7, delta);

    controlsRef.current.target.x = THREE.MathUtils.damp(
      controlsRef.current.target.x,
      targetLookRef.current.x,
      7,
      delta,
    );
    controlsRef.current.target.y = THREE.MathUtils.damp(
      controlsRef.current.target.y,
      targetLookRef.current.y,
      7,
      delta,
    );
    controlsRef.current.target.z = THREE.MathUtils.damp(
      controlsRef.current.target.z,
      targetLookRef.current.z,
      7,
      delta,
    );

    controlsRef.current.update();

    if (camera.position.distanceTo(targetPosRef.current) < 0.004) {
      camera.position.copy(targetPosRef.current);
      controlsRef.current.target.copy(targetLookRef.current);
      controlsRef.current.update();
      animatingRef.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!lowQuality}
      dampingFactor={0.07}
      minDistance={pose.minDistance}
      maxDistance={pose.maxDistance}
      maxPolarAngle={Math.PI * 0.49}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}

interface LearnViewport3DProps {
  mode: LearnViewportMode;
  hintBanner: string;
}

export function LearnViewport3D({ mode, hintBanner }: LearnViewport3DProps) {
  const { t } = useLocale('learn');
  const sceneTheme = useSceneTheme();
  const qualityMode = useAppStore((s) => s.qualityMode);
  const setQualityMode = useAppStore((s) => s.setQualityMode);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;

  const [resetTick, setResetTick] = useState(0);
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const screenshotRef = useRef<(() => void) | null>(null);
  const hotspotOverlayRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());

  const device = useMemo(() => {
    if (mode.kind === 'lesson' && mode.lesson.scene.mode === 'device' && mode.lesson.scene.deviceId) {
      return getDeviceById(mode.lesson.scene.deviceId);
    }
    return undefined;
  }, [mode]);

  const deviceHotspots = useMemo(() => (device ? getDeviceHotspots(device) : []), [device]);

  const partDef = useMemo(() => {
    if (mode.kind === 'lesson' && mode.lesson.scene.mode === 'part') {
      return getLabPartById((mode.lesson.scene.partId ?? 'fiber-connector') as LabPartId);
    }
    return null;
  }, [mode]);

  const PartBuilder = useMemo(
    () => (partDef ? getProceduralBuilder(partDef.id) : null),
    [partDef],
  );

  const activeHotspots = useMemo(() => {
    if (mode.kind !== 'lesson') return [];
    if (mode.lesson.scene.mode === 'part' && partDef) return partDef.hotspots;
    if (mode.lesson.scene.mode === 'device' && device) return deviceHotspots;
    return [];
  }, [device, deviceHotspots, mode, partDef]);

  const sceneKey =
    mode.kind === 'fault'
      ? `fault-${mode.fault.id}`
      : `lesson-${mode.lesson.id}`;

  const pose = useMemo(() => getCameraPose(mode, device), [device, mode]);

  const handleReset = useCallback(() => setResetTick((t) => t + 1), []);

  if (contextLost) {
    return (
      <div
        className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-lg border border-white/10 p-6 text-center"
        style={{ backgroundColor: sceneTheme.bg }}
      >
        <p className="text-sm font-medium text-slate-200">{t('viewport.contextLost')}</p>
        <button
          type="button"
          onClick={() => setContextLost(false)}
          className="mt-3 rounded-md border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700"
        >
          {t('viewport.restore')}
        </button>
      </div>
    );
  }

  return (
    <div
      className="relative h-full min-h-[380px] w-full overflow-hidden rounded-lg border border-white/10 select-none"
      style={{ backgroundColor: sceneTheme.bg }}
      onDoubleClick={handleReset}
      role="region"
      aria-label={t('viewport.ariaLabel')}
    >
      <Canvas
        shadows={!lowQuality}
        dpr={lowQuality ? 1 : [1, 2]}
        camera={{ fov: 38, near: 0.01, far: 60 }}
        gl={{
          antialias: !lowQuality,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
        onPointerMissed={() => setSelectedHotspotId(null)}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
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
        <color attach="background" args={[sceneTheme.bg]} />
        <fog attach="fog" args={[sceneTheme.bg, 5.5, 16]} />

        <Lights lowQuality={lowQuality} />

        <group key={sceneKey}>
          {mode.kind === 'fault' && (
            <FaultScene3D
              fault={mode.fault}
              inspectedIds={mode.inspectedIds}
              selectedPartId={mode.selectedPartId}
              onInspectPart={mode.onInspectPart}
            />
          )}

          {mode.kind === 'lesson' && mode.lesson.scene.mode === 'part' && PartBuilder && partDef && (
            <>
              <PartBuilder {...mode.partProps} />
              <Hotspots hotspots={activeHotspots} overlayRefs={hotspotOverlayRefs} />
            </>
          )}

          {mode.kind === 'lesson' && mode.lesson.scene.mode === 'device' && device && (
            <>
              <GenericNetworkChassis device={device} />
              <Hotspots hotspots={activeHotspots} overlayRefs={hotspotOverlayRefs} />
            </>
          )}

          {mode.kind === 'lesson' && mode.lesson.scene.mode === 'isp-chain' && (
            <IspChain3DScene
              selectedHopId={mode.selectedHopId}
              onSelectHop={mode.onSelectHop}
              faultMode={mode.ispFaultMode}
            />
          )}
        </group>

        <Stage
          deviceHeightMm={pose.floorHeightMm}
          maxExtentMm={pose.maxExtentMm}
          lowQuality={lowQuality}
        />

        <LearnCameraRig
          pose={pose}
          sceneKey={sceneKey}
          resetSignal={resetTick}
          lowQuality={lowQuality}
          onRegisterScreenshot={(fn) => {
            screenshotRef.current = fn;
          }}
        />

        {!lowQuality && (
          <EffectComposer multisampling={0}>
            <Bloom
              mipmapBlur
              luminanceThreshold={1.15}
              luminanceSmoothing={0.2}
              intensity={0.4}
            />
          </EffectComposer>
        )}
      </Canvas>

      <HotspotsOverlay hotspots={activeHotspots} overlayRefs={hotspotOverlayRefs} />

      {/* Top Hint Tag */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 max-w-[85%] rounded-full border border-white/[0.08] bg-[#111827]/95 px-3 py-1 text-[13px] text-slate-300">
        {hintBanner}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockOpen((o) => !o)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-[#111827]/95 px-3 py-1 text-[13px] font-medium text-slate-300 hover:text-white cursor-pointer"
          aria-expanded={dockOpen}
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          <span>{dockOpen ? t('viewport.hideControls') : t('viewport.showControls')}</span>
          {dockOpen ? (
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-3 w-3" aria-hidden="true" />
          )}
        </button>

        {dockOpen && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-full border border-white/[0.1] bg-[#111827]/95 px-2.5 py-1.5 shadow-[var(--shadow-calm)]">
            <button
              type="button"
              onClick={() => setQualityMode(qualityMode === 'high' ? 'low' : 'high')}
              className={`rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                qualityMode === 'low'
                  ? 'bg-[#22D3EE]/16 text-[#67E8F9]'
                  : 'text-slate-300 hover:bg-[#172033] hover:text-white'
              }`}
            >
              {qualityMode === 'low' ? t('viewport.lowQual') : t('viewport.highQual')}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium text-slate-200 hover:bg-[#172033] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              {t('viewport.resetView')}
            </button>
            <button
              type="button"
              onClick={() => screenshotRef.current?.()}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium text-slate-200 hover:bg-[#172033] whitespace-nowrap cursor-pointer"
            >
              <Camera className="h-3 w-3" aria-hidden="true" />
              {t('viewport.shot')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

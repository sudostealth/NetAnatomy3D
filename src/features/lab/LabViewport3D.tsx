import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { mm } from '../../three/constants';
import { Lights } from '../../three/Lights';
import { Stage } from '../../three/Stage';
import { LabelBadge3D } from '../../three/LabelBadge3D';
import { Hotspots, HotspotsOverlay } from '../../three/Hotspots';
import { isWebGLAvailable } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { getProceduralBuilder } from '../../three/builders/registry';
import {
  AssemblyWalkthrough3D,
  type WalkthroughKind,
} from '../../three/builders/parts/AssemblyWalkthrough3D';
import type {
  LabBuilderProps,
  LabHotspotExtended,
  LabPartDefinition,
} from '../../three/builders/parts/types';
import { ErrorBoundary } from '../../ui/ErrorBoundary';

export type SectionCutAxis = 'off' | 'x' | 'y' | 'z';

interface LabCameraRigProps {
  part: LabPartDefinition;
  selectedHotspot: LabHotspotExtended | null;
  resetSignal: number;
  turntable: boolean;
  lowQuality: boolean;
  walkthroughActive: boolean;
  moveToolActive: boolean;
  onRegisterScreenshot: (fn: () => void) => void;
  onRequestReset: () => void;
}

function computePartCamera(scaleMm: number, factor: number) {
  const extent = mm(scaleMm);
  const dist = extent * factor;
  return {
    position: new THREE.Vector3(dist * 0.62, dist * 0.42, dist * 0.96),
    target: new THREE.Vector3(0, 0, 0),
    minDistance: Math.max(0.08, extent * 0.18),
    maxDistance: Math.max(2.5, extent * 5.0),
  };
}

function computeHotspotCamera(hotspot: LabHotspotExtended) {
  const target = new THREE.Vector3(
    mm(hotspot.position[0]),
    mm(hotspot.position[1]),
    mm(hotspot.position[2]),
  );
  const norm = new THREE.Vector3(...hotspot.normal);
  if (norm.lengthSq() < 0.001) norm.set(0, 1, 0);
  norm.normalize();

  // Offset slightly diagonally along normal + view axis for rich depth
  const viewDir = new THREE.Vector3(norm.x * 0.6 + 0.45, norm.y * 0.6 + 0.42, norm.z * 0.6 + 0.65).normalize();
  const dist = mm(hotspot.zoomDistanceMm);
  const position = target.clone().addScaledVector(viewDir, dist);
  return { target, position };
}

function LabCameraRig({
  part,
  selectedHotspot,
  resetSignal,
  turntable,
  lowQuality,
  walkthroughActive,
  moveToolActive,
  onRegisterScreenshot,
  onRequestReset,
}: LabCameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl, scene } = useThree();

  const fit = useMemo(
    () => computePartCamera(part.scaleMm, part.cameraDistanceFactor),
    [part.cameraDistanceFactor, part.scaleMm],
  );
  const panLimit = useMemo(() => Math.max(0.25, mm(part.scaleMm) * 1.5), [part.scaleMm]);

  const animatingRef = useRef(false);
  const targetPosRef = useRef(fit.position.clone());
  const targetLookRef = useRef(fit.target.clone());
  const prevPartIdRef = useRef(part.id);
  const prevSelectedRef = useRef<string | null>(selectedHotspot?.id ?? null);

  useEffect(() => {
    const partChanged = prevPartIdRef.current !== part.id;
    const hadSelected = prevSelectedRef.current !== null;
    prevPartIdRef.current = part.id;
    prevSelectedRef.current = selectedHotspot?.id ?? null;

    if (selectedHotspot && !walkthroughActive) {
      const hsCam = computeHotspotCamera(selectedHotspot);
      targetPosRef.current.copy(hsCam.position);
      targetLookRef.current.copy(hsCam.target);
      animatingRef.current = true;
      return;
    }

    targetPosRef.current.copy(fit.position);
    targetLookRef.current.copy(fit.target);

    if (partChanged || (resetSignal === 0 && !hadSelected)) {
      camera.position.copy(fit.position);
      if (controlsRef.current) {
        controlsRef.current.target.copy(fit.target);
        controlsRef.current.update();
      }
      animatingRef.current = false;
    } else {
      animatingRef.current = true;
    }
  }, [camera, fit, part.id, resetSignal, selectedHotspot, walkthroughActive]);

  useEffect(() => {
    onRegisterScreenshot(() => {
      gl.render(scene, camera);
      const dataUrl = gl.domElement.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${part.id}-lab.png`;
      link.href = dataUrl;
      link.click();
    });
  }, [camera, gl, onRegisterScreenshot, part.id, scene]);

  useFrame((_, delta) => {
    if (!animatingRef.current || !controlsRef.current) return;
    const dt = Math.min(delta, 0.05);

    camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPosRef.current.x, 7.5, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, targetPosRef.current.y, 7.5, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, targetPosRef.current.z, 7.5, dt);

    controlsRef.current.target.x = THREE.MathUtils.damp(
      controlsRef.current.target.x,
      targetLookRef.current.x,
      7.5,
      dt,
    );
    controlsRef.current.target.y = THREE.MathUtils.damp(
      controlsRef.current.target.y,
      targetLookRef.current.y,
      7.5,
      dt,
    );
    controlsRef.current.target.z = THREE.MathUtils.damp(
      controlsRef.current.target.z,
      targetLookRef.current.z,
      7.5,
      dt,
    );

    controlsRef.current.update();

    if (camera.position.distanceTo(targetPosRef.current) < 0.0025) {
      camera.position.copy(targetPosRef.current);
      controlsRef.current.target.copy(targetLookRef.current);
      controlsRef.current.update();
      animatingRef.current = false;
    }
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        return;
      }
      const ctrl = controlsRef.current;
      if (!ctrl) return;
      if (e.key === 'r' || e.key === 'R') {
        onRequestReset();
        return;
      }
      const dist = Math.max(0.08, camera.position.distanceTo(ctrl.target));
      const step = dist * 0.16;
      const fwd = new THREE.Vector3();
      const right = new THREE.Vector3();
      const up = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      right.crossVectors(fwd, camera.up).normalize();
      up.crossVectors(right, fwd).normalize();
      const deltaVec = new THREE.Vector3();

      if (e.key === 'ArrowLeft') deltaVec.addScaledVector(right, -step);
      else if (e.key === 'ArrowRight') deltaVec.addScaledVector(right, step);
      else if (e.key === 'ArrowUp') deltaVec.addScaledVector(up, step);
      else if (e.key === 'ArrowDown') deltaVec.addScaledVector(up, -step);
      else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        const off = camera.position.clone().sub(ctrl.target);
        off.setLength(THREE.MathUtils.clamp(off.length() * 0.84, fit.minDistance, fit.maxDistance));
        camera.position.copy(ctrl.target).add(off);
        ctrl.update();
        return;
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        const off = camera.position.clone().sub(ctrl.target);
        off.setLength(THREE.MathUtils.clamp(off.length() * 1.18, fit.minDistance, fit.maxDistance));
        camera.position.copy(ctrl.target).add(off);
        ctrl.update();
        return;
      } else {
        return;
      }

      e.preventDefault();
      animatingRef.current = false;
      ctrl.target.add(deltaVec);
      ctrl.target.x = THREE.MathUtils.clamp(ctrl.target.x, -panLimit, panLimit);
      ctrl.target.y = THREE.MathUtils.clamp(ctrl.target.y, -panLimit, panLimit);
      ctrl.target.z = THREE.MathUtils.clamp(ctrl.target.z, -panLimit, panLimit);
      camera.position.add(deltaVec);
      ctrl.update();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [camera, fit.maxDistance, fit.minDistance, onRequestReset, panLimit]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enablePan={!walkthroughActive}
      screenSpacePanning={true}
      autoRotate={turntable && !selectedHotspot && !walkthroughActive}
      autoRotateSpeed={1.45}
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
      maxPolarAngle={Math.PI * 0.49}
      onChange={() => {
        if (!controlsRef.current) return;
        controlsRef.current.target.x = THREE.MathUtils.clamp(controlsRef.current.target.x, -panLimit, panLimit);
        controlsRef.current.target.y = THREE.MathUtils.clamp(controlsRef.current.target.y, -panLimit, panLimit);
        controlsRef.current.target.z = THREE.MathUtils.clamp(controlsRef.current.target.z, -panLimit, panLimit);
      }}
      onStart={() => {
        animatingRef.current = false;
      }}
    />
  );
}

function ZoomDimensionBracket({ hotspot }: { hotspot: LabHotspotExtended }) {
  const cx = mm(hotspot.position[0]);
  const cy = mm(hotspot.position[1]);
  const cz = mm(hotspot.position[2]);
  const halfSpan = mm(Math.max(4, Math.min(12, hotspot.zoomDistanceMm * 0.28)));
  const elbowX = cx + mm(6.5);
  const elbowY = cy + mm(8.5);
  const tailX = elbowX + mm(10.5);

  return (
    <group name="zoom-dimension-bracket">
      {/* Dimension ticks in mm */}
      <Line
        points={[
          [cx - halfSpan, cy + mm(3.2), cz],
          [cx + halfSpan, cy + mm(3.2), cz],
        ]}
        color="#22d3ee"
        lineWidth={1.6}
      />
      <Line
        points={[
          [cx - halfSpan, cy + mm(2.0), cz],
          [cx - halfSpan, cy + mm(4.4), cz],
        ]}
        color="#22d3ee"
        lineWidth={1.6}
      />
      <Line
        points={[
          [cx + halfSpan, cy + mm(2.0), cz],
          [cx + halfSpan, cy + mm(4.4), cz],
        ]}
        color="#22d3ee"
        lineWidth={1.6}
      />

      {/* Clean angled leader line + anchor dot */}
      <mesh position={[cx, cy, cz]}>
        <sphereGeometry args={[mm(0.95), 14, 14]} />
        <meshBasicMaterial color="#22d3ee" toneMapped={false} />
      </mesh>
      <Line
        points={[
          [cx, cy, cz],
          [elbowX, elbowY, cz],
          [tailX, elbowY, cz],
        ]}
        color="#22d3ee"
        lineWidth={1.4}
      />
      <LabelBadge3D
        position={[tailX + mm(1.5), elbowY + mm(1.8), cz]}
        text={`${hotspot.label} · ${hotspot.dimensionLabelMm}`}
        tone="cyan"
        heightScale={0.028}
      />
    </group>
  );
}

function SectionCutPlaneFrame({
  axis,
  offsetMm,
  extentMm,
}: {
  axis: SectionCutAxis;
  offsetMm: number;
  extentMm: number;
}) {
  if (axis === 'off') return null;
  const s = mm(extentMm * 0.72);
  const pos: [number, number, number] =
    axis === 'x'
      ? [mm(offsetMm), 0, 0]
      : axis === 'y'
        ? [0, mm(offsetMm), 0]
        : [0, 0, mm(offsetMm)];

  const rot: [number, number, number] =
    axis === 'x'
      ? [0, Math.PI / 2, 0]
      : axis === 'y'
        ? [Math.PI / 2, 0, 0]
        : [0, 0, 0];

  return (
    <group position={pos} rotation={rot}>
      <Line
        points={[
          [-s, -s, 0],
          [s, -s, 0],
          [s, s, 0],
          [-s, s, 0],
          [-s, -s, 0],
        ]}
        color="#f59e0b"
        lineWidth={1.6}
      />
      <mesh>
        <planeGeometry args={[s * 2, s * 2]} />
        <meshBasicMaterial
          color="#f59e0b"
          transparent
          opacity={0.07}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function LabMeasureOverlay({ pointsMm }: { pointsMm: [number, number, number][] }) {
  if (pointsMm.length === 0) return null;
  const scenePts = pointsMm.map(([x, y, z]) => new THREE.Vector3(mm(x), mm(y), mm(z)));

  let distanceMm: number | null = null;
  let midPt: THREE.Vector3 | null = null;
  if (pointsMm.length === 2) {
    const [a, b] = pointsMm;
    distanceMm = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    midPt = new THREE.Vector3().addVectors(scenePts[0], scenePts[1]).multiplyScalar(0.5);
  }

  return (
    <group name="lab-measure-overlay">
      {scenePts.map((pt, idx) => (
        <mesh key={idx} position={pt}>
          <sphereGeometry args={[mm(1.5), 14, 14]} />
          <meshBasicMaterial color="#fbbf24" toneMapped={false} />
        </mesh>
      ))}
      {scenePts.length === 2 && (
        <Line points={[scenePts[0], scenePts[1]]} color="#fbbf24" lineWidth={2.4} />
      )}
      {distanceMm !== null && midPt && (
        <LabelBadge3D
          position={midPt}
          text={`${distanceMm.toFixed(2)} mm`}
          tone="amber"
          heightScale={0.034}
        />
      )}
    </group>
  );
}

interface LabViewport3DProps {
  part: LabPartDefinition;
  partProps: LabBuilderProps;
  selectedHotspot: LabHotspotExtended | null;
  turntable: boolean;
  lowQuality: boolean;
  macroMode: boolean;
  sectionAxis: SectionCutAxis;
  sectionOffsetMm: number;
  measureMode: boolean;
  measurePointsMm: [number, number, number][];
  walkthroughActive: boolean;
  walkthroughKind: WalkthroughKind | null;
  walkthroughStep: number;
  resetTick: number;
  moveToolActive?: boolean;
  onSelectHotspotId: (id: string | null) => void;
  onAddMeasurePointMm: (pt: [number, number, number]) => void;
  onResetCamera: () => void;
  onRegisterScreenshot: (fn: () => void) => void;
  onInsertStateChange?: (seated: boolean) => void;
}

export function LabViewport3D({
  part,
  partProps,
  selectedHotspot,
  turntable,
  lowQuality,
  macroMode,
  sectionAxis,
  sectionOffsetMm,
  measureMode,
  measurePointsMm,
  walkthroughActive,
  walkthroughKind,
  walkthroughStep,
  resetTick,
  moveToolActive = false,
  onSelectHotspotId,
  onAddMeasurePointMm,
  onResetCamera,
  onRegisterScreenshot,
  onInsertStateChange,
}: LabViewport3DProps) {
  const sceneTheme = useSceneTheme();
  const [contextLost, setContextLost] = useState(false);
  const hotspotOverlayRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const webglOk = useMemo(() => isWebGLAvailable(), []);

  const BuilderComponent = useMemo(() => getProceduralBuilder(part.id), [part.id]);

  // Dynamic THREE.Plane for Section Cut mechanism
  const clippingPlanes = useMemo(() => {
    if (sectionAxis === 'off' || walkthroughActive) return undefined;
    const normal =
      sectionAxis === 'x'
        ? new THREE.Vector3(-1, 0, 0)
        : sectionAxis === 'y'
          ? new THREE.Vector3(0, -1, 0)
          : new THREE.Vector3(0, 0, -1);
    return [new THREE.Plane(normal, mm(sectionOffsetMm))];
  }, [sectionAxis, sectionOffsetMm, walkthroughActive]);

  const partFloorHeightMm =
    part.id === 'patch-cord'
      ? 62
      : part.id === 'fiber-cross-section'
        ? 40
        : part.id === 'onu-stick-pcb'
          ? 34
          : 28;

  const handleGroupClick = (e: ThreeEvent<MouseEvent>) => {
    if (!measureMode) return;
    e.stopPropagation();
    const p = e.point;
    onAddMeasurePointMm([p.x * 100, p.y * 100, p.z * 100]);
  };

  if (!webglOk || contextLost) {
    return (
      <div
        className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
        style={{ backgroundColor: sceneTheme.bg }}
      >
        <p className="text-sm font-medium text-slate-200">
          {contextLost ? '3D WebGL context was interrupted.' : '3D WebGL viewport unavailable in this browser.'}
        </p>
        <p className="mt-1 max-w-md text-xs text-slate-400">
          Switch to Fiber Scope view or explore all verified millimeter specifications, field faults, and quizzes in the panel.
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

  const effectiveMacro = macroMode || Boolean(selectedHotspot);

  return (
    <div
      className={`relative h-full w-full select-none ${
        measureMode ? 'cursor-crosshair' : moveToolActive ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      onDoubleClick={onResetCamera}
      role="region"
      aria-label={`3D part lab for ${part.title}`}
    >
      <ErrorBoundary
        fallback={
          <div
            className="flex h-full items-center justify-center text-xs text-slate-300"
            style={{ backgroundColor: sceneTheme.bg }}
          >
            Unable to initialize 3D viewport.
          </div>
        }
      >
        <Canvas
          shadows={!lowQuality}
          dpr={lowQuality ? 1 : [1, 1.5]}
          camera={{ fov: 36, near: 0.005, far: 40 }}
          gl={{
            antialias: !lowQuality,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.12,
          }}
          onPointerMissed={() => {
            if (!measureMode) onSelectHotspotId(null);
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
          <color attach="background" args={[sceneTheme.bg]} />
          <fog attach="fog" args={[sceneTheme.bg, 4.5, 14]} />

          <Lights lowQuality={lowQuality} studioBoost />

          <group key={part.id} onClick={handleGroupClick}>
            {walkthroughActive && walkthroughKind ? (
              <AssemblyWalkthrough3D
                kind={walkthroughKind}
                stepIndex={walkthroughStep}
                lowQuality={lowQuality}
              />
            ) : (
              <>
                {BuilderComponent && (
                  <BuilderComponent
                    {...partProps}
                    macroDetail={effectiveMacro}
                    clippingPlanes={clippingPlanes}
                    selectedPartKey={selectedHotspot?.partKey ?? null}
                    dimUnselected={Boolean(selectedHotspot)}
                    lowQuality={lowQuality}
                    showExplodeLabels={(partProps.explode ?? 0) > 0.16}
                    onInsertStateChange={onInsertStateChange}
                  />
                )}
                {!measureMode && (
                  <Hotspots hotspots={part.hotspots} overlayRefs={hotspotOverlayRefs} />
                )}
                {selectedHotspot && <ZoomDimensionBracket hotspot={selectedHotspot} />}
                <SectionCutPlaneFrame
                  axis={sectionAxis}
                  offsetMm={sectionOffsetMm}
                  extentMm={part.scaleMm}
                />
              </>
            )}

            {measureMode && <LabMeasureOverlay pointsMm={measurePointsMm} />}
          </group>

          <Stage
            deviceHeightMm={partFloorHeightMm}
            maxExtentMm={part.scaleMm * 1.15}
            lowQuality={lowQuality}
          />

          <LabCameraRig
            part={part}
            selectedHotspot={selectedHotspot}
            resetSignal={resetTick}
            turntable={turntable}
            lowQuality={lowQuality}
            walkthroughActive={walkthroughActive}
            moveToolActive={moveToolActive}
            onRegisterScreenshot={onRegisterScreenshot}
            onRequestReset={onResetCamera}
          />

          {!lowQuality && (
            <EffectComposer multisampling={0}>
              <Bloom
                mipmapBlur
                luminanceThreshold={0.92}
                luminanceSmoothing={0.22}
                intensity={0.5}
              />
            </EffectComposer>
          )}
        </Canvas>
      </ErrorBoundary>

      {!walkthroughActive && !measureMode && (
        <HotspotsOverlay hotspots={part.hotspots} overlayRefs={hotspotOverlayRefs} />
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { OpticalBudgetResult, PonClass } from '../../engine/powerBudget';
import { mm } from '../../three/constants';
import { Lights } from '../../three/Lights';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { getLedMaterial, getPbrMaterialLibrary } from '../../three/materials/pbrLibrary';
import { useAppStore } from '../../store/useAppStore';
import { useMotionReduced } from '../../anim';
import { useLocale } from '../../lib/i18nFormat';

export interface PonSandboxConfig {
  ponClass: PonClass;
  txPowerDbm: number;
  feederKm: number;
  dropMeters: number;
  wavelengthNm: 1310 | 1490 | 1577;
  splitter1Ratio: string;
  splitter1LossDb: number;
  splitter2Ratio: string;
  splitter2LossDb: number;
  connectors: number;
  splices: number;
  apcMismatchPenalty: boolean;
  dirtyConnectorFault?: boolean;
  macroBendFault?: boolean;
}

interface PonLinkSandbox3DProps {
  config: PonSandboxConfig;
  budget: OpticalBudgetResult;
}

interface PonNodeProjection {
  key: string;
  label: string;
  metric: string;
  x: number;
  y: number;
  visible: boolean;
  tone: 'cyan' | 'amber' | 'emerald' | 'red';
}

declare global {
  interface Window {
    __NA_PON_DEBUG__?: {
      chainBounds: { minX: number; maxX: number; minY: number; maxY: number; inFrame: boolean };
      cameraPos: [number, number, number];
    };
  }
}

function getBudgetColor(status: OpticalBudgetResult['status']): string {
  if (status === 'PASS') return '#22c55e';
  if (status === 'WARN') return '#f59e0b';
  return '#ef4444';
}

function FiberSegment({
  points,
  color,
  animatePulse,
  brightness,
  reducedMotion,
}: {
  points: THREE.Vector3[];
  color: string;
  animatePulse: boolean;
  /** 0.2 (heavily attenuated) to 1.0 (fresh OLT launch) */
  brightness: number;
  reducedMotion: boolean;
}) {
  const pulseRef = useRef<THREE.Mesh>(null);

  const { curve, tubeGeo } = useMemo(() => {
    const c = new THREE.CatmullRomCurve3(points);
    return {
      curve: c,
      tubeGeo: new THREE.TubeGeometry(c, 36, 0.024, 10, false),
    };
  }, [points]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
    };
  }, [tubeGeo]);

  useFrame(({ clock }) => {
    if (!pulseRef.current || !animatePulse || reducedMotion) return;
    const t = (clock.getElapsedTime() * 0.42) % 1;
    pulseRef.current.position.copy(curve.getPointAt(t));
  });

  const emissiveStrength = Math.max(0.12, brightness * 0.72);

  return (
    <group>
      <mesh geometry={tubeGeo} castShadow>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={emissiveStrength}
          roughness={0.38}
          metalness={0.1}
          transparent
          opacity={Math.max(0.45, 0.38 + brightness * 0.62)}
          toneMapped={false}
        />
      </mesh>
      {animatePulse && !reducedMotion && (
        <mesh ref={pulseRef} position={curve.getPointAt(0.25)}>
          <sphereGeometry args={[0.032 + brightness * 0.015, 12, 12]} />
          <meshBasicMaterial
            color="#e0f2fe"
            transparent
            opacity={Math.max(0.3, brightness)}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  );
}

function PonChainScene({
  config,
  budget,
  lowQuality,
  resetTick,
  reducedMotion,
  onProjectNodes,
}: PonLinkSandbox3DProps & {
  lowQuality: boolean;
  resetTick: number;
  reducedMotion: boolean;
  onProjectNodes: (nodes: PonNodeProjection[]) => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const sceneTheme = useSceneTheme();
  const chainRef = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const tempVec = useMemo(() => new THREE.Vector3(), []);

  const pathColor = getBudgetColor(budget.status);
  const hasStage2 = config.splitter2LossDb > 0;
  const linkAlive = budget.status !== 'FAIL';

  // Slightly tighter total width so all 4 elements stay large & crisp inside 68% viewport
  const oltPos = useMemo(() => new THREE.Vector3(-2.15, 0.22, 0), []);
  const split1Pos = useMemo(() => new THREE.Vector3(hasStage2 ? -0.58 : -0.05, 0.14, 0), [hasStage2]);
  const split2Pos = useMemo(() => new THREE.Vector3(0.75, 0.14, 0), []);
  const onuPos = useMemo(() => new THREE.Vector3(2.15, 0.16, 0), []);

  // Auto-fit entire chain using exact FOV and aspect ratio
  useEffect(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const vFovRad = THREE.MathUtils.degToRad(persp.fov || 38);
    const aspect = Math.max(0.6, size.width / Math.max(1, size.height));
    const hFovTan = Math.tan(vFovRad * 0.5) * aspect;

    const spanW = 5.75; // full outer width from OLT left edge to ONU right edge + margin
    const spanH = 1.65;
    const distH = (spanW * 0.5) / hFovTan;
    const distV = (spanH * 0.5) / Math.tan(vFovRad * 0.5);
    const dist = Math.max(4.6, Math.max(distH, distV) * 1.12);

    camera.position.set(0, Math.max(1.55, dist * 0.31), dist * 0.96);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.24, 0);
      controlsRef.current.update();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetTick, size.width > 0 ? 1 : 0]);

  const feederPoints = useMemo(
    () => [
      new THREE.Vector3(oltPos.x + 0.5, oltPos.y, 0.06),
      new THREE.Vector3((oltPos.x + split1Pos.x) * 0.5, 0.04, 0.28),
      new THREE.Vector3(split1Pos.x - 0.3, split1Pos.y, 0.04),
    ],
    [oltPos, split1Pos],
  );

  const midPoints = useMemo(() => {
    if (!hasStage2) return null;
    return [
      new THREE.Vector3(split1Pos.x + 0.3, split1Pos.y, 0.04),
      new THREE.Vector3((split1Pos.x + split2Pos.x) * 0.5, 0.03, 0.22),
      new THREE.Vector3(split2Pos.x - 0.3, split2Pos.y, 0.04),
    ];
  }, [hasStage2, split1Pos, split2Pos]);

  const dropPoints = useMemo(() => {
    const fromNode = hasStage2 ? split2Pos : split1Pos;
    return [
      new THREE.Vector3(fromNode.x + 0.3, fromNode.y, 0.04),
      new THREE.Vector3((fromNode.x + onuPos.x) * 0.5, 0.02, 0.28),
      new THREE.Vector3(onuPos.x - 0.38, onuPos.y - 0.02, 0.05),
    ];
  }, [hasStage2, onuPos, split1Pos, split2Pos]);

  // Optical brightness decays proportional to accumulated dB loss along the chain
  const totalKm = Math.max(0.01, config.feederKm + config.dropMeters / 1000);
  const feederLoss = budget.fiberLossDb * (config.feederKm / totalKm);
  const bFeeder = Math.max(0.25, 1 - feederLoss / 30);
  const bMid = Math.max(0.22, 1 - (feederLoss + config.splitter1LossDb) / 30);
  const bDrop = Math.max(
    0.16,
    1 - (budget.totalLossDb) / 32,
  );

  // Project crisp HTML loss tag coordinates every frame without React rerenders
  useFrame(() => {
    const raw: Array<{
      key: string;
      pos: THREE.Vector3;
      label: string;
      metric: string;
      tone: PonNodeProjection['tone'];
    }> = [
      {
        key: 'olt',
        pos: new THREE.Vector3(oltPos.x, oltPos.y + 0.42, 0),
        label: `OLT (${config.ponClass})`,
        metric: `+${config.txPowerDbm.toFixed(1)}\u00A0dBm`,
        tone: 'cyan',
      },
      {
        key: 'feeder',
        pos: new THREE.Vector3((oltPos.x + split1Pos.x) * 0.5 + 0.08, 0.56, 0.22),
        label: `${config.feederKm.toFixed(1)}\u00A0km`,
        metric: `\u2212${feederLoss.toFixed(2)}\u00A0dB`,
        tone: 'amber',
      },
      {
        key: 'split1',
        pos: new THREE.Vector3(split1Pos.x, split1Pos.y + 0.34, 0),
        label: `PLC ${config.splitter1Ratio}`,
        metric: `\u2212${config.splitter1LossDb.toFixed(1)}\u00A0dB`,
        tone: 'amber',
      },
      ...(hasStage2
        ? [
            {
              key: 'split2',
              pos: new THREE.Vector3(split2Pos.x, split2Pos.y + 0.34, 0),
              label: `PLC ${config.splitter2Ratio}`,
              metric: `\u2212${config.splitter2LossDb.toFixed(1)}\u00A0dB`,
              tone: 'amber' as const,
            },
          ]
        : []),
      {
        key: 'onu',
        pos: new THREE.Vector3(onuPos.x, onuPos.y + 0.62, 0),
        label: 'ONU Rx',
        metric: `${budget.rxDbm < 0 ? '\u2212' : ''}${Math.abs(budget.rxDbm).toFixed(1)}\u00A0dBm`,
        tone: budget.status === 'PASS' ? 'emerald' : budget.status === 'WARN' ? 'amber' : 'red',
      },
    ];

    const projected: PonNodeProjection[] = raw.map((item) => {
      tempVec.copy(item.pos).project(camera);
      return {
        key: item.key,
        label: item.label,
        metric: item.metric,
        x: (tempVec.x * 0.5 + 0.5) * size.width,
        y: (-tempVec.y * 0.5 + 0.5) * size.height,
        visible: tempVec.z >= -1 && tempVec.z <= 1,
        tone: item.tone,
      };
    });
    onProjectNodes(projected);

    if (typeof window !== 'undefined' && chainRef.current) {
      const box = new THREE.Box3().setFromObject(chainRef.current);
      const corners = [
        new THREE.Vector3(box.min.x, box.min.y, box.min.z),
        new THREE.Vector3(box.min.x, box.min.y, box.max.z),
        new THREE.Vector3(box.min.x, box.max.y, box.min.z),
        new THREE.Vector3(box.min.x, box.max.y, box.max.z),
        new THREE.Vector3(box.max.x, box.min.y, box.min.z),
        new THREE.Vector3(box.max.x, box.min.y, box.max.z),
        new THREE.Vector3(box.max.x, box.max.y, box.min.z),
        new THREE.Vector3(box.max.x, box.max.y, box.max.z),
      ];
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const c of corners) {
        c.project(camera);
        minX = Math.min(minX, (c.x * 0.5 + 0.5) * size.width);
        maxX = Math.max(maxX, (c.x * 0.5 + 0.5) * size.width);
        minY = Math.min(minY, (-c.y * 0.5 + 0.5) * size.height);
        maxY = Math.max(maxY, (-c.y * 0.5 + 0.5) * size.height);
      }
      window.__NA_PON_DEBUG__ = {
        chainBounds: {
          minX: Math.round(minX),
          maxX: Math.round(maxX),
          minY: Math.round(minY),
          maxY: Math.round(maxY),
          inFrame: minX >= 0 && maxX <= size.width && minY >= 0 && maxY <= size.height,
        },
        cameraPos: [
          Number(camera.position.x.toFixed(2)),
          Number(camera.position.y.toFixed(2)),
          Number(camera.position.z.toFixed(2)),
        ],
      };
    }
  });

  return (
    <>
      <color attach="background" args={[sceneTheme.isLight ? sceneTheme.bg : '#090d14']} />
      <fog attach="fog" args={[sceneTheme.isLight ? sceneTheme.bg : '#090d14', 10, 26]} />
      <Lights lowQuality={lowQuality} preset="studio" />

      {/* Bench deck */}
      <mesh position={[0, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.5, 48]} />
        <meshStandardMaterial
          color={sceneTheme.isLight ? sceneTheme.floor : '#0c1118'}
          roughness={sceneTheme.isLight ? 0.96 : 0.92}
          metalness={sceneTheme.isLight ? 0.02 : 0.08}
        />
      </mesh>
      <gridHelper
        key={sceneTheme.theme}
        args={[
          9.5,
          24,
          sceneTheme.isLight ? sceneTheme.gridMajor : '#1f2d40',
          sceneTheme.isLight ? sceneTheme.gridMinor : '#131b26',
        ]}
        position={[0, 0, 0]}
      />

      <group ref={chainRef}>
        {/* 1. OLT */}
        <group position={oltPos}>
          <mesh material={mats.brushedAluminium} castShadow receiveShadow>
            <boxGeometry args={[0.96, 0.42, 0.68]} />
          </mesh>
          <mesh position={[0, 0, 0.35]} material={mats.blackAnodized}>
            <boxGeometry args={[0.9, 0.36, 0.02]} />
          </mesh>
          <mesh position={[0.38, 0, 0.12]} material={mats.scGreenHousing} castShadow>
            <boxGeometry args={[0.24, 0.1, 0.14]} />
          </mesh>
          <mesh position={[-0.32, 0.1, 0.37]} material={getLedMaterial('green', true)}>
            <sphereGeometry args={[mm(3.0), 12, 12]} />
          </mesh>
        </group>

        {/* Feeder Fiber (brightest) */}
        <FiberSegment
          points={feederPoints}
          color={pathColor}
          animatePulse={linkAlive}
          brightness={bFeeder}
          reducedMotion={reducedMotion}
        />

        {/* 2. Stage 1 PLC Splitter */}
        <group position={split1Pos}>
          <mesh material={mats.absPlasticMatte} castShadow receiveShadow>
            <boxGeometry args={[0.58, 0.22, 0.42]} />
          </mesh>
          <mesh position={[-0.29, 0, 0.04]} material={mats.scGreenHousing}>
            <boxGeometry args={[0.08, 0.08, 0.12]} />
          </mesh>
          <mesh position={[0.29, 0, 0.04]} material={mats.scGreenHousing}>
            <boxGeometry args={[0.08, 0.08, 0.12]} />
          </mesh>
        </group>

        {/* Optional Stage 2 Cascaded Splitter */}
        {hasStage2 && midPoints && (
          <>
            <FiberSegment
              points={midPoints}
              color={pathColor}
              animatePulse={linkAlive}
              brightness={bMid}
              reducedMotion={reducedMotion}
            />
            <group position={split2Pos}>
              <mesh material={mats.absPlasticMatte} castShadow receiveShadow>
                <boxGeometry args={[0.54, 0.2, 0.36]} />
              </mesh>
              <mesh position={[-0.27, 0, 0.04]} material={mats.scGreenHousing}>
                <boxGeometry args={[0.08, 0.08, 0.11]} />
              </mesh>
              <mesh position={[0.27, 0, 0.04]} material={mats.scGreenHousing}>
                <boxGeometry args={[0.08, 0.08, 0.11]} />
              </mesh>
            </group>
          </>
        )}

        {/* Drop Cable (dimmed proportionally to total dB loss) */}
        <FiberSegment
          points={dropPoints}
          color={pathColor}
          animatePulse={linkAlive}
          brightness={bDrop}
          reducedMotion={reducedMotion}
        />

        {/* 3. Subscriber ONU */}
        <group position={onuPos}>
          <mesh material={mats.whiteAbsMatte} castShadow receiveShadow>
            <boxGeometry args={[0.76, 0.26, 0.56]} />
          </mesh>
          <mesh position={[-0.22, 0.3, -0.2]} material={mats.absPlasticMatte} castShadow>
            <cylinderGeometry args={[0.02, 0.026, 0.4, 12]} />
          </mesh>
          <mesh position={[0.22, 0.3, -0.2]} material={mats.absPlasticMatte} castShadow>
            <cylinderGeometry args={[0.02, 0.026, 0.4, 12]} />
          </mesh>
          <mesh
            position={[-0.38, -0.02, 0.05]}
            material={config.apcMismatchPenalty ? mats.lcBlueHousing : mats.scGreenHousing}
          >
            <boxGeometry args={[0.08, 0.09, 0.11]} />
          </mesh>
          {/* ONU LEDs: PWR, PON, LOS */}
          <mesh position={[-0.16, 0.04, 0.29]} material={getLedMaterial('green', true)}>
            <sphereGeometry args={[mm(2.6), 12, 12]} />
          </mesh>
          <mesh position={[0, 0.04, 0.29]} material={getLedMaterial('green', linkAlive)}>
            <sphereGeometry args={[mm(2.6), 12, 12]} />
          </mesh>
          <mesh
            position={[0.16, 0.04, 0.29]}
            material={getLedMaterial(
              budget.status === 'FAIL' ? 'red' : 'amber',
              budget.status !== 'PASS',
            )}
          >
            <sphereGeometry args={[mm(2.8), 12, 12]} />
          </mesh>
        </group>
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping={!lowQuality}
        dampingFactor={0.07}
        minDistance={2.2}
        maxDistance={14}
        maxPolarAngle={Math.PI * 0.48}
      />

      {!lowQuality && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.08} luminanceSmoothing={0.22} intensity={0.34} />
        </EffectComposer>
      )}
    </>
  );
}

export function PonLinkSandbox3D({ config, budget }: PonLinkSandbox3DProps) {
  const { t, n } = useLocale('labs');
  const sceneTheme = useSceneTheme();
  const qualityMode = useAppStore((s) => s.qualityMode);
  const reducedMotion = useMotionReduced();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;
  const [resetTick, setResetTick] = useState(0);

  const tagRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const metricRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const totalKm = config.feederKm + config.dropMeters / 1000;

  const handleProjectNodes = useCallback((nodes: PonNodeProjection[]) => {
    for (const node of nodes) {
      const el = tagRefs.current[node.key];
      const mEl = metricRefs.current[node.key];
      if (!el) continue;
      el.style.opacity = node.visible ? '1' : '0';
      el.style.transform = `translate(${Math.round(node.x)}px, ${Math.round(node.y)}px) translate(-50%, -100%)`;
      if (mEl) mEl.textContent = node.metric;
    }
  }, []);

  const tagDefs = [
    { key: 'olt', label: `OLT (${config.ponClass})`, tone: 'border-[#22D3EE]/40 text-[#67E8F9]' },
    { key: 'feeder', label: `${n(config.feederKm.toFixed(1))}\u00A0km`, tone: 'border-white/[0.14] text-slate-200' },
    { key: 'split1', label: `PLC ${config.splitter1Ratio}`, tone: 'border-[#FBBF24]/40 text-[#FDE68A]' },
    ...(config.splitter2LossDb > 0
      ? [{ key: 'split2', label: `PLC ${config.splitter2Ratio}`, tone: 'border-[#FBBF24]/40 text-[#FDE68A]' }]
      : []),
    {
      key: 'onu',
      label: 'ONU Rx',
      tone:
        budget.status === 'PASS'
          ? 'border-[#34D399]/45 text-[#6EE7B7]'
          : budget.status === 'WARN'
            ? 'border-[#FBBF24]/45 text-[#FDE68A]'
            : 'border-[#F87171]/45 text-[#FCA5A5]',
    },
  ];

  return (
    <div
      className="relative h-full w-full min-h-[440px] select-none overflow-hidden"
      style={{ backgroundColor: sceneTheme.isLight ? sceneTheme.bg : '#090d14' }}
      onDoubleClick={() => setResetTick((v) => v + 1)}
      role="region"
      aria-label="3D FTTH PON optical budget sandbox"
    >
      <Canvas
        shadows={!lowQuality}
        dpr={lowQuality ? 1 : [1, 2]}
        camera={{ fov: 38, near: 0.05, far: 60 }}
        gl={{
          antialias: !lowQuality,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.9,
        }}
      >
        <PonChainScene
          config={config}
          budget={budget}
          lowQuality={lowQuality}
          resetTick={resetTick}
          reducedMotion={reducedMotion}
          onProjectNodes={handleProjectNodes}
        />
      </Canvas>

      {/* Crisp HTML loss tags floating cleanly above each element */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {tagDefs.map((tag) => (
          <div
            key={tag.key}
            ref={(el) => {
              tagRefs.current[tag.key] = el;
            }}
            style={{ opacity: 0 }}
            className={`absolute top-0 left-0 rounded-[8px] border bg-[#0B0F17]/92 px-2.5 py-1 text-[13px] leading-tight whitespace-nowrap ${tag.tone}`}
          >
            <div className="font-medium text-[var(--text-primary)]">{tag.label}</div>
            <div data-readout className="font-mono text-[13px] tabular-nums">
              <span
                ref={(el) => {
                  metricRefs.current[tag.key] = el;
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Top HUD + Fit Button */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="rounded-[8px] border border-white/[0.12] bg-[#0B0F17]/92 px-3 py-1.5 text-[13px] text-[var(--text-secondary)] tabular-nums whitespace-nowrap">
          {t('connect.budget.labels.totalDist')}:{' '}
          <span data-readout className="font-mono text-[#5EEAD4] tabular-nums">
            {n(totalKm.toFixed(2))}{'\u00A0'}km
          </span>
          {' · '}
          {t('connect.budget.labels.totalLoss')}:{' '}
          <span data-readout className="font-mono text-[#FDE68A] tabular-nums">
            {n(budget.totalLossDb.toFixed(2))}{'\u00A0'}dB
          </span>
        </div>
        <button
          type="button"
          onClick={() => setResetTick((v) => v + 1)}
          className="pointer-events-auto rounded-[8px] border border-white/[0.12] bg-[#0B0F17]/92 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-[#22D3EE]/50 hover:text-white cursor-pointer"
        >
          {t('connect.stage.resetCamera')}
        </button>
      </div>

      {/* Bottom Distance Scale Bar */}
      <div className="pointer-events-none absolute bottom-4 left-6 right-6 flex items-center gap-3 text-[13px] font-mono text-slate-400 tabular-nums">
        <span className="whitespace-nowrap">0{'\u00A0'}km</span>
        <div className="relative h-[2px] flex-1 bg-white/15">
          <div
            className="absolute inset-y-0 left-0 bg-[#22D3EE]"
            style={{ width: `${Math.min(100, (totalKm / 20) * 100)}%` }}
          />
          <div className="absolute -top-1 left-0 h-2.5 w-px bg-white/40" />
          <div className="absolute -top-1 right-0 h-2.5 w-px bg-white/40" />
          <div className="absolute -top-1 left-1/2 h-2 w-px bg-white/25" />
        </div>
        <span className="whitespace-nowrap">
          {n(totalKm.toFixed(2))}{'\u00A0'}km / {n(20)}{'\u00A0'}km max
        </span>
      </div>
    </div>
  );
}

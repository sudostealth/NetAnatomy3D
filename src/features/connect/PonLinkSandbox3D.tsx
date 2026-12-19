import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OpticalBudgetResult, PonClass } from '../../engine/powerBudget';
import { mm } from '../../three/constants';
import { Lights } from '../../three/Lights';
import { LabelBadge3D } from '../../three/LabelBadge3D';
import { detectSoftwareWebGL, prefersReducedMotion } from '../../three/glSupport';
import { getLedMaterial, getPbrMaterialLibrary } from '../../three/materials/pbrLibrary';
import { useAppStore } from '../../store/useAppStore';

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
}

interface PonLinkSandbox3DProps {
  config: PonSandboxConfig;
  budget: OpticalBudgetResult;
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
}: {
  points: THREE.Vector3[];
  color: string;
  animatePulse: boolean;
}) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const { curve, tubeGeo } = useMemo(() => {
    const c = new THREE.CatmullRomCurve3(points);
    return {
      curve: c,
      tubeGeo: new THREE.TubeGeometry(c, 40, 0.024, 10, false),
    };
  }, [points]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
    };
  }, [tubeGeo]);

  useFrame(({ clock }) => {
    if (!pulseRef.current || !animatePulse || reducedMotion) return;
    const t = (clock.getElapsedTime() * 0.45) % 1;
    const pos = curve.getPointAt(t);
    pulseRef.current.position.copy(pos);
  });

  return (
    <group>
      <mesh geometry={tubeGeo} castShadow>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.65}
          roughness={0.35}
          metalness={0.12}
          toneMapped={false}
        />
      </mesh>
      {animatePulse && !reducedMotion && (
        <mesh ref={pulseRef}>
          <sphereGeometry args={[0.042, 12, 12]} />
          <meshBasicMaterial color="#e0f2fe" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function PonChainScene({
  config,
  budget,
  lowQuality,
}: PonLinkSandbox3DProps & { lowQuality: boolean }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const pathColor = getBudgetColor(budget.status);
  const hasStage2 = config.splitter2LossDb > 0;
  const linkAlive = budget.status !== 'FAIL';

  const oltPos = useMemo(() => new THREE.Vector3(-2.55, 0.22, 0), []);
  const split1Pos = useMemo(() => new THREE.Vector3(hasStage2 ? -0.65 : -0.05, 0.14, 0), [hasStage2]);
  const split2Pos = useMemo(() => new THREE.Vector3(0.85, 0.14, 0), []);
  const onuPos = useMemo(() => new THREE.Vector3(2.55, 0.16, 0), []);

  const feederPoints = useMemo(
    () => [
      new THREE.Vector3(oltPos.x + 0.56, oltPos.y, 0.08),
      new THREE.Vector3((oltPos.x + split1Pos.x) * 0.5, 0.04, 0.35),
      new THREE.Vector3(split1Pos.x - 0.34, split1Pos.y, 0.04),
    ],
    [oltPos, split1Pos],
  );

  const midPoints = useMemo(() => {
    if (!hasStage2) return null;
    return [
      new THREE.Vector3(split1Pos.x + 0.34, split1Pos.y, 0.04),
      new THREE.Vector3((split1Pos.x + split2Pos.x) * 0.5, 0.03, 0.24),
      new THREE.Vector3(split2Pos.x - 0.34, split2Pos.y, 0.04),
    ];
  }, [hasStage2, split1Pos, split2Pos]);

  const dropPoints = useMemo(() => {
    const fromNode = hasStage2 ? split2Pos : split1Pos;
    return [
      new THREE.Vector3(fromNode.x + 0.34, fromNode.y, 0.04),
      new THREE.Vector3((fromNode.x + onuPos.x) * 0.5, 0.02, 0.34),
      new THREE.Vector3(onuPos.x - 0.42, onuPos.y - 0.02, 0.05),
    ];
  }, [hasStage2, onuPos, split1Pos, split2Pos]);

  return (
    <>
      <color attach="background" args={['#0a0e14']} />
      <fog attach="fog" args={['#0a0e14', 9, 24]} />
      <Lights lowQuality={lowQuality} />

      {/* Bench deck */}
      <mesh position={[0, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.8, 48]} />
        <meshStandardMaterial color="#0d1219" roughness={0.86} metalness={0.14} />
      </mesh>
      <gridHelper args={[10, 26, '#263447', '#161f2b']} position={[0, 0, 0]} />

      {/* 1. OLT Rack Unit */}
      <group position={oltPos}>
        <mesh material={mats.brushedAluminium} castShadow receiveShadow>
          <boxGeometry args={[1.05, 0.44, 0.72]} />
        </mesh>
        <mesh position={[0, 0, 0.37]} material={mats.blackAnodized}>
          <boxGeometry args={[0.98, 0.38, 0.02]} />
        </mesh>
        {/* OLT PON SFP Stick */}
        <mesh position={[0.42, 0, 0.14]} material={mats.scGreenHousing} castShadow>
          <boxGeometry args={[0.26, 0.1, 0.14]} />
        </mesh>
        {/* OLT Status LED */}
        <mesh
          position={[-0.36, 0.11, 0.39]}
          material={getLedMaterial('green', true)}
        >
          <sphereGeometry args={[mm(2.8), 12, 12]} />
        </mesh>
        <LabelBadge3D
          position={[0, 0.44, 0]}
          text={`OLT (${config.ponClass})`}
          subtitle={`Tx +${config.txPowerDbm.toFixed(1)} dBm`}
          tone="cyan"
        />
      </group>

      {/* Feeder Fiber */}
      <FiberSegment points={feederPoints} color={pathColor} animatePulse={linkAlive} />

      {/* 2. Stage 1 PLC Splitter */}
      <group position={split1Pos}>
        <mesh material={mats.absPlasticMatte} castShadow receiveShadow>
          <boxGeometry args={[0.64, 0.24, 0.44]} />
        </mesh>
        <mesh position={[-0.32, 0, 0.04]} material={mats.scGreenHousing}>
          <boxGeometry args={[0.08, 0.09, 0.12]} />
        </mesh>
        <mesh position={[0.32, 0, 0.04]} material={mats.scGreenHousing}>
          <boxGeometry args={[0.08, 0.09, 0.12]} />
        </mesh>
        <LabelBadge3D
          position={[0, 0.36, 0]}
          text={`PLC ${config.splitter1Ratio}`}
          subtitle={`-${config.splitter1LossDb.toFixed(1)} dB`}
          tone="amber"
        />
      </group>

      {/* Optional Stage 2 Cascaded Splitter */}
      {hasStage2 && midPoints && (
        <>
          <FiberSegment points={midPoints} color={pathColor} animatePulse={linkAlive} />
          <group position={split2Pos}>
            <mesh material={mats.absPlasticMatte} castShadow receiveShadow>
              <boxGeometry args={[0.58, 0.22, 0.38]} />
            </mesh>
            <mesh position={[-0.29, 0, 0.04]} material={mats.scGreenHousing}>
              <boxGeometry args={[0.08, 0.08, 0.11]} />
            </mesh>
            <mesh position={[0.29, 0, 0.04]} material={mats.scGreenHousing}>
              <boxGeometry args={[0.08, 0.08, 0.11]} />
            </mesh>
            <LabelBadge3D
              position={[0, 0.35, 0]}
              text={`2nd PLC ${config.splitter2Ratio}`}
              subtitle={`-${config.splitter2LossDb.toFixed(1)} dB`}
              tone="amber"
            />
          </group>
        </>
      )}

      {/* Drop Cable */}
      <FiberSegment points={dropPoints} color={pathColor} animatePulse={linkAlive} />

      {/* 3. Subscriber ONU */}
      <group position={onuPos}>
        <mesh material={mats.absPlasticGlossy} castShadow receiveShadow>
          <boxGeometry args={[0.82, 0.28, 0.6]} />
        </mesh>
        {/* Dual Wi-Fi antennas */}
        <mesh position={[-0.24, 0.32, -0.22]} material={mats.absPlasticMatte} castShadow>
          <cylinderGeometry args={[0.022, 0.028, 0.42, 12]} />
        </mesh>
        <mesh position={[0.24, 0.32, -0.22]} material={mats.absPlasticMatte} castShadow>
          <cylinderGeometry args={[0.022, 0.028, 0.42, 12]} />
        </mesh>
        {/* SC/APC PON input bulkhead */}
        <mesh
          position={[-0.4, -0.02, 0.05]}
          material={config.apcMismatchPenalty ? mats.lcBlueHousing : mats.scGreenHousing}
        >
          <boxGeometry args={[0.08, 0.09, 0.11]} />
        </mesh>
        {/* ONU LEDs: PWR, PON, LOS */}
        <mesh position={[-0.18, 0.04, 0.31]} material={getLedMaterial('green', true)}>
          <sphereGeometry args={[mm(2.4), 12, 12]} />
        </mesh>
        <mesh position={[0, 0.04, 0.31]} material={getLedMaterial('green', linkAlive)}>
          <sphereGeometry args={[mm(2.4), 12, 12]} />
        </mesh>
        <mesh
          position={[0.18, 0.04, 0.31]}
          material={getLedMaterial(
            budget.status === 'FAIL' ? 'red' : 'amber',
            budget.status !== 'PASS',
          )}
        >
          <sphereGeometry args={[mm(2.6), 12, 12]} />
        </mesh>
        <LabelBadge3D
          position={[0, 0.62, 0]}
          text="Subscriber ONU"
          subtitle={`Rx ${budget.rxDbm} dBm · ${budget.status}`}
          tone={
            budget.status === 'PASS' ? 'emerald' : budget.status === 'WARN' ? 'amber' : 'red'
          }
        />
      </group>

      <OrbitControls
        makeDefault
        enableDamping={!lowQuality}
        dampingFactor={0.07}
        minDistance={2.2}
        maxDistance={12}
        maxPolarAngle={Math.PI * 0.48}
      />

      {!lowQuality && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.2} intensity={0.45} />
        </EffectComposer>
      )}
    </>
  );
}

export function PonLinkSandbox3D({ config, budget }: PonLinkSandbox3DProps) {
  const qualityMode = useAppStore((s) => s.qualityMode);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;

  return (
    <div
      className="relative h-full w-full min-h-[400px] select-none bg-[#0a0e14]"
      role="region"
      aria-label="3D FTTH PON optical budget sandbox"
    >
      <Canvas
        shadows={!lowQuality}
        dpr={lowQuality ? 1 : [1, 2]}
        camera={{ position: [0, 2.35, 5.6], fov: 36, near: 0.05, far: 60 }}
        gl={{
          antialias: !lowQuality,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        <PonChainScene config={config} budget={budget} lowQuality={lowQuality} />
      </Canvas>

      <div className="pointer-events-none absolute top-3 left-3 rounded border border-white/10 bg-[#0d121a]/90 px-2.5 py-1 text-[11px] text-slate-300">
        FTTH ODN Chain · Total Distance{' '}
        <span className="font-mono text-sky-300 tabular-nums">
          {(config.feederKm + config.dropMeters / 1000).toFixed(2)} km
        </span>{' '}
        · Total Loss{' '}
        <span className="font-mono text-amber-300 tabular-nums">{budget.totalLossDb} dB</span>
      </div>
    </div>
  );
}

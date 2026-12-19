import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import { getOrderedExplodeProgress } from '../../labGeometry';
import { getJacketMaterial, getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import type { LabBuilderProps } from './types';

export function FiberCrossSectionBuilder({
  variant = 'smf-9',
  explode = 0.4,
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lightPathActive = true,
  lightMode = 'smf-bidi',
  lowQuality = false,
  showExplodeLabels = false,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);

  const pulseUpRef = useRef<THREE.Mesh>(null);
  const pulseDownRef = useRef<THREE.Mesh>(null);
  const pulseMmfRef = useRef<THREE.Mesh>(null);

  const isSmf = variant === 'smf-9';
  const isMmf62 = variant === 'mmf-62.5';
  const radialSegs = macroDetail ? 48 : 30;

  // Exaggerated proportional diameters for clarity:
  // Cladding = 125 µm -> radius 5.0 mm; Core: 9 µm -> 0.72 mm, 50 µm -> 2.0 mm, 62.5 µm -> 2.5 mm
  const coreRadiusMm = isSmf ? 0.74 : isMmf62 ? 2.5 : 2.0;
  const claddingRadiusMm = 5.0;
  const coatingRadiusMm = 8.2;
  const bufferRadiusMm = 12.2;
  const jacketRadiusMm = 17.5;

  const jacketColor = isSmf ? 'yellow' : isMmf62 ? 'orange' : 'aqua';
  const jacketMat = useLabPartMaterial(getJacketMaterial(mats, jacketColor), 'jacket', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const aramidMat = useLabPartMaterial(mats.aramidKevlar, 'aramid', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const bufferMat = useLabPartMaterial(getJacketMaterial(mats, jacketColor), 'buffer', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const coatingMat = useLabPartMaterial(mats.matteBlackBody, 'coating', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const claddingMat = useLabPartMaterial(mats.silicaCoreGlass, 'cladding', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const coreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: isSmf ? '#38bdf8' : '#22d3ee',
        transparent: true,
        opacity: dimUnselected && selectedPartKey && selectedPartKey !== 'core' ? 0.16 : 0.46,
        clippingPlanes: clippingPlanes && clippingPlanes.length > 0 ? clippingPlanes : null,
      }),
    [clippingPlanes, dimUnselected, isSmf, selectedPartKey],
  );

  useEffect(() => {
    return () => {
      coreMat.dispose();
    };
  }, [coreMat]);

  const aramidOffsets = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return { x: Math.cos(a) * mm(13.6), y: Math.sin(a) * mm(13.6) };
      }),
    [],
  );

  // TIR ray guide path points
  const tirRayPoints = useMemo(() => {
    const pts: [number, number, number][] = [];
    const bounces = isSmf && lightMode !== 'mmf-dispersed' ? 4 : 9;
    const amp = isSmf && lightMode !== 'mmf-dispersed' ? coreRadiusMm * 0.65 : coreRadiusMm * 0.92;
    for (let i = 0; i <= bounces; i++) {
      const t = i / bounces;
      const z = mm(-32 + t * 82);
      const y = i % 2 === 0 ? mm(amp) : -mm(amp);
      pts.push([0, y, z]);
    }
    return pts;
  }, [coreRadiusMm, isSmf, lightMode]);

  useFrame(({ clock }) => {
    if (!lightPathActive) return;
    const elapsed = clock.getElapsedTime();
    const tDown = (elapsed * 0.52) % 1;
    const tUp = (elapsed * 0.52 + 0.35) % 1;

    // Downstream 1490 nm (or 850 nm MMF)
    const zDown = mm(-34 + tDown * 84);
    if (pulseDownRef.current) {
      if (isSmf && lightMode !== 'mmf-dispersed') {
        pulseDownRef.current.position.set(0, 0, zDown);
      } else {
        const bounce = Math.sin(tDown * Math.PI * 8) * mm(coreRadiusMm * 0.72);
        pulseDownRef.current.position.set(bounce, mm(coreRadiusMm * 0.18), zDown);
      }
    }

    // Upstream BiDi 1310 nm counter-propagating pulse
    if (pulseUpRef.current) {
      if (isSmf && lightMode === 'smf-bidi') {
        pulseUpRef.current.visible = true;
        const zUp = mm(50 - tUp * 84);
        pulseUpRef.current.position.set(0, mm(0.18), zUp);
      } else {
        pulseUpRef.current.visible = false;
      }
    }

    // Modal dispersion secondary bounce ray in MMF
    if (pulseMmfRef.current) {
      if (!isSmf || lightMode === 'mmf-dispersed') {
        pulseMmfRef.current.visible = true;
        const t2 = (tDown + 0.42) % 1;
        const z2 = mm(-34 + t2 * 84);
        const bounce2 = -Math.sin(t2 * Math.PI * 10) * mm(coreRadiusMm * 0.65);
        pulseMmfRef.current.position.set(0, bounce2, z2);
      } else {
        pulseMmfRef.current.visible = false;
      }
    }
  });

  const expJacket = getOrderedExplodeProgress(explode, 1, 5);
  const expAramid = getOrderedExplodeProgress(explode, 2, 5);
  const expBuffer = getOrderedExplodeProgress(explode, 3, 5);
  const expCoating = getOrderedExplodeProgress(explode, 4, 5);

  return (
    <group name="fiber-cross-section">
      {/* 1. Outer Jacket */}
      <mesh
        position={[0, 0, -mm(26) - expJacket * mm(12)]}
        rotation={[Math.PI / 2, 0, 0]}
        material={jacketMat}
        castShadow
      >
        <cylinderGeometry args={[mm(jacketRadiusMm), mm(jacketRadiusMm), mm(26), radialSegs]} />
      </mesh>

      {/* 2. Aramid Kevlar Yarn Strands */}
      {aramidOffsets.map((pos, idx) => (
        <mesh
          key={idx}
          position={[pos.x, pos.y, -mm(14) - expAramid * mm(7)]}
          rotation={[Math.PI / 2, 0, 0]}
          material={aramidMat}
        >
          <cylinderGeometry args={[mm(0.85), mm(0.85), mm(26), 10]} />
        </mesh>
      ))}

      {/* 3. Tight Buffer (900 µm) */}
      <mesh
        position={[0, 0, -mm(4) - expBuffer * mm(4)]}
        rotation={[Math.PI / 2, 0, 0]}
        material={bufferMat}
        castShadow
      >
        <cylinderGeometry args={[mm(bufferRadiusMm), mm(bufferRadiusMm), mm(28), radialSegs]} />
      </mesh>

      {/* 4. Primary Coating (250 µm) */}
      <mesh
        position={[0, 0, mm(11) - expCoating * mm(1.5)]}
        rotation={[Math.PI / 2, 0, 0]}
        material={coatingMat}
      >
        <cylinderGeometry args={[mm(coatingRadiusMm), mm(coatingRadiusMm), mm(26), radialSegs]} />
      </mesh>

      {/* 5. 125 µm Silica Cladding */}
      <mesh position={[0, 0, mm(26)]} rotation={[Math.PI / 2, 0, 0]} material={claddingMat} renderOrder={2}>
        <cylinderGeometry args={[mm(claddingRadiusMm), mm(claddingRadiusMm), mm(32), radialSegs]} />
      </mesh>

      {/* Optical Core */}
      <mesh position={[0, 0, mm(10)]} rotation={[Math.PI / 2, 0, 0]} material={coreMat}>
        <cylinderGeometry args={[mm(coreRadiusMm), mm(coreRadiusMm), mm(84), radialSegs]} />
      </mesh>

      {/* Light Path Mode: Total Internal Reflection Ray & BiDi Pulses */}
      {lightPathActive && (
        <group>
          <Line
            points={tirRayPoints}
            color={isSmf && lightMode === 'smf-bidi' ? '#34d399' : '#22d3ee'}
            lineWidth={1.6}
            transparent
            opacity={0.65}
          />
          <mesh ref={pulseDownRef} material={isSmf ? mats.laserBeamGreen : mats.laserBeamCyan}>
            <sphereGeometry args={[mm(Math.max(0.85, coreRadiusMm * 0.65)), 16, 16]} />
          </mesh>
          <mesh ref={pulseUpRef} material={mats.laserBeamBlue}>
            <sphereGeometry args={[mm(Math.max(0.85, coreRadiusMm * 0.65)), 16, 16]} />
          </mesh>
          <mesh ref={pulseMmfRef} material={mats.laserBeamAmber}>
            <sphereGeometry args={[mm(Math.max(0.8, coreRadiusMm * 0.55)), 14, 14]} />
          </mesh>
        </group>
      )}

      {showExplodeLabels && explode > 0.16 && (
        <>
          <LabelBadge3D
            position={[0, mm(21), -mm(26 + expJacket * 12)]}
            text="1. Outer Jacket (2–3 mm)"
            tone="cyan"
          />
          <LabelBadge3D
            position={[0, mm(15), -mm(4 + expBuffer * 4)]}
            text="3. 900 µm Buffer"
            tone="cyan"
          />
          <LabelBadge3D
            position={[0, mm(10), mm(28)]}
            text={`5. 125 µm Cladding + ${isSmf ? '9 µm' : isMmf62 ? '62.5 µm' : '50 µm'} Core`}
            tone="cyan"
          />
        </>
      )}
    </group>
  );
}

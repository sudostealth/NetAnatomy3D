import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import { createBeveledBoxGeometry, getOrderedExplodeProgress } from '../../labGeometry';
import { getJacketMaterial, getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import type { LabBuilderProps } from './types';

function makeHelicalCurve(
  pairOffsetAngle: number,
  wirePhase: number,
  radiusMm: number,
  lengthMm: number,
  twistPitchMm: number,
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const centerR = mm(radiusMm);
  const subR = mm(0.56);
  const steps = 48;
  const cx = Math.cos(pairOffsetAngle) * centerR;
  const cy = Math.sin(pairOffsetAngle) * centerR;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const z = mm((t - 0.5) * lengthMm);
    const theta = ((t * lengthMm) / twistPitchMm) * Math.PI * 2 + wirePhase;
    pts.push(new THREE.Vector3(cx + Math.cos(theta) * subR, cy + Math.sin(theta) * subR, z));
  }
  return new THREE.CatmullRomCurve3(pts);
}

export function UtpCableBuilder({
  variant = 'cat6',
  color = 'blue',
  explode = 0.45,
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lowQuality = false,
  showExplodeLabels = false,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);
  const jacketGroupRef = useRef<THREE.Group>(null);
  const shieldGroupRef = useRef<THREE.Group>(null);
  const splineGroupRef = useRef<THREE.Group>(null);

  const isCat5e = variant === 'cat5e';
  const isCat6a = variant === 'cat6a';

  const outerRadiusMm = isCat6a ? 3.85 : isCat5e ? 2.6 : 3.15;
  const totalLengthMm = 82;
  const radialSegs = macroDetail ? 36 : 24;
  const tubularSegs = macroDetail ? 80 : 48;

  const jacketMat = useLabPartMaterial(getJacketMaterial(mats, color), 'jacket', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const foilMat = useLabPartMaterial(mats.anisotropicMetal, 'spline', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const splineMat = useLabPartMaterial(mats.zirconiaCeramic, 'spline', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const copperMat = useLabPartMaterial(mats.copperWire, 'pairs', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const pairGeometries = useMemo(() => {
    const pairConfigs = [
      { angle: Math.PI * 0.25, colorHex: '#1d6fd6', stripeHex: '#e2e8f0', pitch: 12 }, // Blue
      { angle: Math.PI * 0.75, colorHex: '#ea580c', stripeHex: '#f8fafc', pitch: 15 }, // Orange
      { angle: Math.PI * 1.25, colorHex: '#16a34a', stripeHex: '#e2e8f0', pitch: 13 }, // Green
      { angle: Math.PI * 1.75, colorHex: '#7c4a2d', stripeHex: '#e2e8f0', pitch: 17 }, // Brown
    ];

    const pairDistMm = isCat5e ? 1.15 : 1.56;
    const wireRadSegs = macroDetail ? 14 : 9;
    const pairsDimmed = Boolean(dimUnselected && selectedPartKey && selectedPartKey !== 'pairs');

    return pairConfigs.map((cfg) => {
      const c1 = makeHelicalCurve(cfg.angle, 0, pairDistMm, totalLengthMm, cfg.pitch);
      const c2 = makeHelicalCurve(cfg.angle, Math.PI, pairDistMm, totalLengthMm, cfg.pitch);
      return {
        geoA: new THREE.TubeGeometry(c1, tubularSegs, mm(0.47), wireRadSegs, false),
        geoB: new THREE.TubeGeometry(c2, tubularSegs, mm(0.47), wireRadSegs, false),
        matA: new THREE.MeshStandardMaterial({
          color: cfg.colorHex,
          roughness: 0.42,
          clippingPlanes: clippingPlanes && clippingPlanes.length > 0 ? clippingPlanes : null,
          clipShadows: true,
          transparent: pairsDimmed,
          opacity: pairsDimmed ? 0.24 : 1,
        }),
        matB: new THREE.MeshStandardMaterial({
          color: cfg.stripeHex,
          roughness: 0.42,
          clippingPlanes: clippingPlanes && clippingPlanes.length > 0 ? clippingPlanes : null,
          clipShadows: true,
          transparent: pairsDimmed,
          opacity: pairsDimmed ? 0.24 : 1,
        }),
      };
    });
  }, [clippingPlanes, dimUnselected, isCat5e, macroDetail, selectedPartKey, tubularSegs]);

  const splineBevelGeos = useMemo(() => {
    const finA = createBeveledBoxGeometry(0.48, outerRadiusMm * 1.42, 64, 0.12, 0.08, 4);
    const finB = createBeveledBoxGeometry(outerRadiusMm * 1.42, 0.48, 64, 0.12, 0.08, 4);
    return { finA, finB };
  }, [outerRadiusMm]);

  useEffect(() => {
    return () => {
      pairGeometries.forEach((p) => {
        p.geoA.dispose();
        p.geoB.dispose();
        p.matA.dispose();
        p.matB.dispose();
      });
      splineBevelGeos.finA.dispose();
      splineBevelGeos.finB.dispose();
    };
  }, [pairGeometries, splineBevelGeos]);

  const expJacket = getOrderedExplodeProgress(explode, 1, 4);
  const expShield = getOrderedExplodeProgress(explode, 2, 4);
  const expSpline = getOrderedExplodeProgress(explode, 3, 4);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (jacketGroupRef.current) {
      jacketGroupRef.current.position.z = THREE.MathUtils.damp(
        jacketGroupRef.current.position.z,
        -mm(18) - expJacket * mm(22),
        9,
        dt,
      );
    }
    if (shieldGroupRef.current) {
      shieldGroupRef.current.position.z = THREE.MathUtils.damp(
        shieldGroupRef.current.position.z,
        -mm(8) - expShield * mm(14),
        9,
        dt,
      );
    }
    if (splineGroupRef.current) {
      splineGroupRef.current.position.z = THREE.MathUtils.damp(
        splineGroupRef.current.position.z,
        mm(4) + expSpline * mm(8),
        9,
        dt,
      );
    }
  });

  return (
    <group name="utp-cable-cross-section">
      {/* 1. Matte PVC/LSZH Outer Jacket with fine bump texture */}
      <group ref={jacketGroupRef} position={[0, 0, -mm(18)]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={jacketMat} castShadow receiveShadow>
          <cylinderGeometry args={[mm(outerRadiusMm), mm(outerRadiusMm), mm(42), radialSegs]} />
        </mesh>
        {/* Cutaway collar ring at front of jacket */}
        <mesh position={[0, 0, mm(21)]} material={jacketMat}>
          <torusGeometry args={[mm(outerRadiusMm * 0.92), mm(0.28), 10, radialSegs]} />
        </mesh>
      </group>

      {/* 2. Cat6a Foil Shield & Nylon Ripcord */}
      <group ref={shieldGroupRef} position={[0, 0, -mm(8)]}>
        {isCat6a && (
          <mesh rotation={[Math.PI / 2, 0, 0]} material={foilMat}>
            <cylinderGeometry
              args={[mm(outerRadiusMm - 0.34), mm(outerRadiusMm - 0.34), mm(44), radialSegs]}
            />
          </mesh>
        )}
        <mesh
          position={[mm(outerRadiusMm - 0.55), 0, mm(10)]}
          rotation={[Math.PI / 2, 0, 0]}
          material={splineMat}
        >
          <cylinderGeometry args={[mm(0.22), mm(0.22), mm(48), 10]} />
        </mesh>
      </group>

      {/* 3. Central Cross-Filler Spline (Cat6 & Cat6a) */}
      {!isCat5e && (
        <group ref={splineGroupRef} position={[0, 0, mm(4)]}>
          <mesh geometry={splineBevelGeos.finA} material={splineMat} castShadow />
          <mesh geometry={splineBevelGeos.finB} material={splineMat} castShadow />
        </group>
      )}

      {/* 4. 4 Helical Twisted Pairs + 23/24 AWG Solid Copper Tips */}
      {pairGeometries.map((pair, idx) => (
        <group key={idx}>
          <mesh geometry={pair.geoA} material={pair.matA} castShadow />
          <mesh geometry={pair.geoB} material={pair.matB} castShadow />
          <mesh
            position={[
              Math.cos(Math.PI * (0.25 + idx * 0.5)) * mm(isCat5e ? 1.15 : 1.56),
              Math.sin(Math.PI * (0.25 + idx * 0.5)) * mm(isCat5e ? 1.15 : 1.56),
              mm(44),
            ]}
            rotation={[Math.PI / 2, 0, 0]}
            material={copperMat}
          >
            <cylinderGeometry args={[mm(0.29), mm(0.29), mm(7.5), macroDetail ? 14 : 10]} />
          </mesh>
        </group>
      ))}

      {showExplodeLabels && explode > 0.16 && (
        <>
          <LabelBadge3D
            position={[0, mm(7), -mm(26 + expJacket * 22)]}
            text="1. Outer LSZH/PVC Jacket"
            tone="cyan"
          />
          {!isCat5e && (
            <LabelBadge3D
              position={[0, mm(7), mm(12 + expSpline * 8)]}
              text={isCat6a ? '2–3. Foil Shield + Spline' : '3. Cat6 Cross-Spline'}
              tone="cyan"
            />
          )}
        </>
      )}
    </group>
  );
}

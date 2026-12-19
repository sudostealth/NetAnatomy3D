import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import { createBeveledBoxGeometry, getOrderedExplodeProgress } from '../../labGeometry';
import { getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import type { LabBuilderProps } from './types';

const SPLIT_LOSS_DB: Record<string, number> = {
  '1:2': 3.5,
  '1:4': 7.2,
  '1:8': 10.5,
  '1:16': 13.7,
  '1:32': 17.1,
  '1:64': 20.5,
};

export function PlcSplitterBuilder({
  variant = 'abs-box',
  splitRatio = '1:8',
  explode = 0.45,
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lightPathActive = true,
  lowQuality = false,
  showExplodeLabels = false,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);
  const topLidRef = useRef<THREE.Mesh>(null);
  const chipRef = useRef<THREE.Mesh>(null);
  const pulseInRef = useRef<THREE.Mesh>(null);
  const pulseOutGroupRef = useRef<THREE.Group>(null);

  const outputCount = Number(splitRatio.split(':')[1] ?? '8');
  const lossDb = SPLIT_LOSS_DB[splitRatio] ?? 10.5;
  const isSteelTube = variant === 'steel-tube';

  const visualBranches = Math.min(outputCount, 16);
  const boxWMm = isSteelTube ? 55 : 100;
  const boxHMm = isSteelTube ? 7.5 : 18;
  const boxDMm = isSteelTube ? 12 : 76;
  const boxW = mm(boxWMm);
  const boxH = mm(boxHMm);
  const boxD = mm(boxDMm);

  const housingMat = useLabPartMaterial(
    isSteelTube ? mats.anisotropicMetal : mats.matteBlackBody,
    'housing',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );
  const lidMat = useLabPartMaterial(
    isSteelTube ? mats.springFingerMetal : mats.glossyBootBlack,
    'lid',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );
  const chipMat = useLabPartMaterial(mats.silicaCoreGlass, 'chip', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const pigtailMat = useLabPartMaterial(mats.pvcJacketYellow, 'pigtails', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const inputMat = useLabPartMaterial(mats.pvcJacketYellow, 'input', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const curveSegs = macroDetail ? 12 : 6;

  const geos = useMemo(() => {
    const base = createBeveledBoxGeometry(boxWMm, boxHMm * 0.65, boxDMm, 1.4, 0.35, curveSegs);
    const lid = createBeveledBoxGeometry(boxWMm, 2.3, boxDMm, 1.4, 0.3, curveSegs);
    const chip = createBeveledBoxGeometry(22, 2.6, 8, 0.4, 0.15, curveSegs);
    return { base, lid, chip };
  }, [boxDMm, boxHMm, boxWMm, curveSegs]);

  const branchCurves = useMemo(() => {
    const arr: THREE.TubeGeometry[] = [];
    const segs = macroDetail ? 36 : 22;
    const radSegs = macroDetail ? 12 : 8;
    for (let i = 0; i < visualBranches; i++) {
      const frac = visualBranches === 1 ? 0 : (i / (visualBranches - 1)) * 2 - 1;
      const zSpread = frac * (boxD * 0.36);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-mm(4), 0, 0),
        new THREE.Vector3(mm(6), 0, zSpread * 0.45),
        new THREE.Vector3(boxW * 0.42, 0, zSpread),
        new THREE.Vector3(boxW * 0.68, -mm(2), zSpread * 1.15),
      ]);
      arr.push(new THREE.TubeGeometry(curve, segs, mm(0.66), radSegs, false));
    }
    return arr;
  }, [boxD, boxW, macroDetail, visualBranches]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
      branchCurves.forEach((g) => g.dispose());
    };
  }, [branchCurves, geos]);

  const expLid = getOrderedExplodeProgress(explode, 1, 4);
  const expChip = getOrderedExplodeProgress(explode, 2, 4);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    if (topLidRef.current) {
      topLidRef.current.position.y = THREE.MathUtils.damp(
        topLidRef.current.position.y,
        boxH / 2 + expLid * mm(22),
        9,
        dt,
      );
    }
    if (chipRef.current) {
      chipRef.current.position.y = THREE.MathUtils.damp(
        chipRef.current.position.y,
        expChip * mm(7),
        9,
        dt,
      );
    }

    if (!lightPathActive) {
      if (pulseInRef.current) pulseInRef.current.visible = false;
      if (pulseOutGroupRef.current) pulseOutGroupRef.current.visible = false;
      return;
    }

    const cycle = (clock.getElapsedTime() * 0.8) % 1;
    if (pulseInRef.current) {
      if (cycle < 0.45) {
        pulseInRef.current.visible = true;
        const p = cycle / 0.45;
        pulseInRef.current.position.set(THREE.MathUtils.lerp(-boxW * 0.65, -mm(4), p), mm(1), 0);
      } else {
        pulseInRef.current.visible = false;
      }
    }

    if (pulseOutGroupRef.current) {
      const showOut = cycle >= 0.45;
      pulseOutGroupRef.current.visible = showOut;
      if (showOut) {
        const p = (cycle - 0.45) / 0.55;
        pulseOutGroupRef.current.children.forEach((child, idx) => {
          const frac = visualBranches === 1 ? 0 : (idx / (visualBranches - 1)) * 2 - 1;
          const zSpread = frac * (boxD * 0.38);
          child.position.set(
            THREE.MathUtils.lerp(-mm(4), boxW * 0.65, p),
            mm(1) + expChip * mm(3.5),
            THREE.MathUtils.lerp(0, zSpread, p),
          );
        });
      }
    }
  });

  return (
    <group name="plc-splitter">
      <mesh position={[0, -mm(1.5), 0]} geometry={geos.base} material={housingMat} castShadow receiveShadow />

      <mesh ref={topLidRef} position={[0, boxH / 2, 0]} geometry={geos.lid} material={lidMat} castShadow />

      <mesh ref={chipRef} position={[-mm(4), 0, 0]} geometry={geos.chip} material={chipMat} />

      <mesh
        position={[-boxW * 0.48, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
        material={inputMat}
        castShadow
      >
        <cylinderGeometry args={[mm(0.95), mm(0.95), boxW * 0.48, macroDetail ? 18 : 12]} />
      </mesh>

      {branchCurves.map((geo, idx) => (
        <mesh key={idx} geometry={geo} material={pigtailMat} castShadow />
      ))}

      <mesh ref={pulseInRef} material={mats.laserBeamCyan}>
        <sphereGeometry args={[mm(1.6), 12, 12]} />
      </mesh>
      <group ref={pulseOutGroupRef}>
        {branchCurves.map((_, idx) => (
          <mesh key={`pout-${idx}`} material={mats.laserBeamGreen}>
            <sphereGeometry args={[mm(1.05), 10, 10]} />
          </mesh>
        ))}
      </group>

      <LabelBadge3D
        position={[0, boxH / 2 + mm(14) + expLid * mm(22), 0]}
        text={`PLC ${splitRatio} (${outputCount} outputs) · ~${lossDb} dB loss`}
        tone="cyan"
      />

      {showExplodeLabels && explode > 0.16 && (
        <LabelBadge3D
          position={[-mm(4), mm(8 + expChip * 7), 0]}
          text="2. Silica Waveguide Chip"
          tone="cyan"
        />
      )}
    </group>
  );
}

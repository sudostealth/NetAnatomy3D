import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { HARDWARE_STANDARDS_MM, mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import {
  createBeveledBoxGeometry,
  createPrecisionFerruleGeometry,
  getOrderedExplodeProgress,
} from '../../labGeometry';
import { getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import { getLedMaterial } from '../../materials/pbrLibrary';
import type { LabBuilderProps } from './types';

export function OnuStickAndBoardBuilder({
  variant = 'open-onu-pcb',
  polish = 'APC',
  explode = 0.55,
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lowQuality = false,
  showExplodeLabels = false,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);
  const topCaseRef = useRef<THREE.Group>(null);
  const heatsinkRef = useRef<THREE.Group>(null);
  const stickCoverRef = useRef<THREE.Mesh>(null);

  const isStick = variant === 'sfp-stick';
  const curveSegs = macroDetail ? 12 : 6;
  const radialSegs = macroDetail ? 28 : 16;

  const baseMat = useLabPartMaterial(mats.matteBlackBody, 'base', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const coverMat = useLabPartMaterial(mats.glossyBootBlack, 'cover', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const metalMat = useLabPartMaterial(mats.anisotropicMetal, 'heatsink', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const pcbMat = useLabPartMaterial(mats.pcbSolderMask, 'pcb', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const ponHousingMat = useLabPartMaterial(
    polish === 'APC' ? mats.glossyBootGreen : mats.glossyBootBlue,
    'bosa',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );
  const ferruleMat = useLabPartMaterial(mats.zirconiaCeramic, 'bosa', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const icMat = useLabPartMaterial(mats.matteBlackBody, 'soc', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const phyMat = useLabPartMaterial(mats.anisotropicMetal, 'phy', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const pwrMat = useLabPartMaterial(mats.glossyBootBlack, 'power', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const goldMat = useLabPartMaterial(mats.goldContact, 'pcb', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const geos = useMemo(() => {
    const baseTray = createBeveledBoxGeometry(130, 4.2, 95, 2.5, 0.35, curveSegs);
    const topShell = createBeveledBoxGeometry(130, 4.2, 95, 2.5, 0.35, curveSegs);
    const stickBody = createBeveledBoxGeometry(13.7, 6.8, 64, 0.55, 0.2, curveSegs);
    const stickLid = createBeveledBoxGeometry(13.7, 1.7, 64, 0.5, 0.16, curveSegs);
    const bosaBlock = createBeveledBoxGeometry(12, 9, 16, 0.6, 0.2, curveSegs);
    const heatsinkBase = createBeveledBoxGeometry(24, 4, 24, 0.7, 0.18, curveSegs);
    const rj45Jack = createBeveledBoxGeometry(
      HARDWARE_STANDARDS_MM.RJ45_WIDTH + 2.2,
      HARDWARE_STANDARDS_MM.RJ45_HEIGHT,
      15,
      0.55,
      0.2,
      curveSegs,
    );
    const ferrule = createPrecisionFerruleGeometry(2.5, 6.0, polish === 'APC' ? 8 : 0, radialSegs);
    return { baseTray, topShell, stickBody, stickLid, bosaBlock, heatsinkBase, rj45Jack, ferrule };
  }, [curveSegs, polish, radialSegs]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  const expCover = getOrderedExplodeProgress(explode, 1, 5);
  const expHeatsink = getOrderedExplodeProgress(explode, 2, 5);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (topCaseRef.current) {
      topCaseRef.current.position.y = THREE.MathUtils.damp(
        topCaseRef.current.position.y,
        expCover * mm(36),
        9,
        dt,
      );
    }
    if (heatsinkRef.current) {
      heatsinkRef.current.position.y = THREE.MathUtils.damp(
        heatsinkRef.current.position.y,
        -mm(3.5) + expHeatsink * mm(12),
        9,
        dt,
      );
    }
    if (stickCoverRef.current) {
      stickCoverRef.current.position.y = THREE.MathUtils.damp(
        stickCoverRef.current.position.y,
        mm(4.2) + expCover * mm(15),
        9,
        dt,
      );
    }
  });

  if (isStick) {
    const W = mm(13.7);
    const L = mm(64);
    return (
      <group name="gpon-onu-sfp-stick">
        <mesh position={[0, -mm(1), 0]} geometry={geos.stickBody} material={metalMat} castShadow />
        <mesh ref={stickCoverRef} position={[0, mm(4.2), 0]} geometry={geos.stickLid} material={metalMat} castShadow />
        <mesh position={[0, mm(0.2), 0]} material={pcbMat}>
          <boxGeometry args={[W * 0.85, mm(1.1), L * 0.9]} />
        </mesh>
        <mesh position={[0, mm(1.5), -mm(8)]} material={icMat}>
          <boxGeometry args={[mm(7), mm(1.6), mm(7)]} />
        </mesh>
        <group position={[0, 0, L / 2 + mm(4)]}>
          <mesh geometry={geos.bosaBlock} material={ponHousingMat} castShadow />
          <mesh position={[0, 0, mm(4.5)]} rotation={[0, Math.PI, 0]} geometry={geos.ferrule} material={ferruleMat} />
        </group>
        <mesh position={[0, mm(0.2), -L / 2 - mm(3.5)]} material={goldMat}>
          <boxGeometry args={[W * 0.8, mm(0.9), mm(7)]} />
        </mesh>
      </group>
    );
  }

  const W = mm(130);
  const H = mm(26);
  const D = mm(95);

  return (
    <group name="open-case-onu-pcb">
      {/* 5. Lower ABS Tray */}
      <mesh position={[0, -H / 2 + mm(2), 0]} geometry={geos.baseTray} material={baseMat} receiveShadow />

      {/* 4. Multi-Layer PCB */}
      <mesh position={[0, -H / 2 + mm(5.5), 0]} material={pcbMat} receiveShadow>
        <boxGeometry args={[W - mm(8), mm(1.8), D - mm(8)]} />
      </mesh>

      {/* BOSA (Bi-Directional Optical Sub-Assembly) + SC/APC Receptacle */}
      <group position={[-mm(38), -H / 2 + mm(9.5), -D / 2 + mm(10)]}>
        <mesh geometry={geos.bosaBlock} material={ponHousingMat} castShadow />
        <mesh position={[0, 0, mm(13)]} rotation={[Math.PI / 2, 0, 0]} material={metalMat} castShadow>
          <cylinderGeometry args={[mm(3.2), mm(3.2), mm(12), radialSegs]} />
        </mesh>
        <mesh position={[0, 0, -mm(6)]} geometry={geos.ferrule} material={ferruleMat} />
      </group>

      {/* PON SoC & 2. Finned Aluminium Heatsink */}
      <mesh position={[0, -H / 2 + mm(9.2), 0]} material={icMat}>
        <boxGeometry args={[mm(22), mm(2.5), mm(22)]} />
      </mesh>
      <group ref={heatsinkRef} position={[0, -mm(3.5), 0]}>
        <mesh position={[0, mm(3.2), 0]} geometry={geos.heatsinkBase} material={metalMat} castShadow />
        {[-8, -4, 0, 4, 8].map((fx) => (
          <mesh key={fx} position={[mm(fx), mm(6.2), 0]} material={metalMat}>
            <boxGeometry args={[mm(1.2), mm(2.6), mm(24)]} />
          </mesh>
        ))}
      </group>

      {/* SPI/NAND Flash + DDR RAM */}
      <group position={[mm(26), -H / 2 + mm(7.8), mm(6)]}>
        <mesh material={icMat} castShadow>
          <boxGeometry args={[mm(14), mm(2.2), mm(10)]} />
        </mesh>
        <mesh position={[0, 0, -mm(16)]} material={icMat} castShadow>
          <boxGeometry args={[mm(12), mm(2.2), mm(12)]} />
        </mesh>
      </group>

      {/* Gigabit Ethernet PHY + Isolation Magnetics + RJ45 Jack */}
      <group position={[mm(16), -H / 2 + mm(9.5), -D / 2 + mm(10)]}>
        <mesh position={[0, -mm(1.5), mm(18)]} material={icMat}>
          <boxGeometry args={[mm(10), mm(2), mm(10)]} />
        </mesh>
        <mesh position={[0, 0, mm(10)]} material={baseMat}>
          <boxGeometry args={[mm(11), mm(5.5), mm(9)]} />
        </mesh>
        <mesh geometry={geos.rj45Jack} material={phyMat} castShadow />
      </group>

      {/* 12V DC Barrel + Buck Regulator */}
      <group position={[mm(48), -H / 2 + mm(9.5), -D / 2 + mm(12)]}>
        <mesh material={pwrMat} castShadow>
          <boxGeometry args={[mm(10), mm(10), mm(14)]} />
        </mesh>
        <mesh position={[-mm(4), 0, mm(16)]} material={baseMat}>
          <boxGeometry args={[mm(8), mm(4.5), mm(8)]} />
        </mesh>
        <mesh position={[mm(6), mm(1), mm(16)]} material={pwrMat}>
          <cylinderGeometry args={[mm(3.2), mm(3.2), mm(7), radialSegs]} />
        </mesh>
      </group>

      {/* Status LED Array */}
      <group position={[-mm(30), -H / 2 + mm(8), D / 2 - mm(8)]}>
        {(['green', 'green', 'red', 'green'] as const).map((col, idx) => (
          <mesh key={idx} position={[idx * mm(10), 0, 0]} material={getLedMaterial(col, col !== 'red')}>
            <sphereGeometry args={[mm(1.8), 12, 12]} />
          </mesh>
        ))}
      </group>

      {/* 1. Top ABS Shell */}
      <group ref={topCaseRef}>
        <mesh position={[0, H / 2 - mm(2), 0]} geometry={geos.topShell} material={coverMat} castShadow />
      </group>

      {showExplodeLabels && explode > 0.16 && (
        <>
          <LabelBadge3D
            position={[0, H / 2 + mm(4 + expCover * 36), 0]}
            text="1. Top ABS Shell"
            tone="cyan"
          />
          <LabelBadge3D
            position={[0, mm(8 + expHeatsink * 12), 0]}
            text="2. PON SoC Heatsink"
            tone="cyan"
          />
        </>
      )}
    </group>
  );
}

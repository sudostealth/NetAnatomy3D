import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { HARDWARE_STANDARDS_MM, mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import {
  createBeveledBoxGeometry,
  createHollowBeveledFrameGeometry,
  getOrderedExplodeProgress,
} from '../../labGeometry';
import { getBootMaterial, getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import { createLabelStickerTexture } from '../../materials/pbrLibrary';
import type { LabBuilderProps } from './types';

export function TransceiverModuleBuilder({
  variant = 'SFP+',
  color = 'blue',
  explode = 0,
  inserted = true,
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lowQuality = false,
  showExplodeLabels = false,
  onInsertStateChange,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);
  const moduleRef = useRef<THREE.Group>(null);
  const topShellRef = useRef<THREE.Group>(null);
  const bailRef = useRef<THREE.Group>(null);
  const opticsRef = useRef<THREE.Group>(null);

  const isQsfp = variant === 'QSFP+';
  const isPon = variant === 'GPON-OLT';

  // Exact MSA dimensions:
  // SFP / SFP+: 13.7 mm (W) × 8.5 mm (H) × 56.5 mm (L), 20-pin PCB edge
  // QSFP+: 18.35 mm (W) × 8.5 mm (H) × 72 mm (L), 38-pin PCB edge
  const wMm = isQsfp ? 18.35 : HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH; // 13.7
  const hMm = 8.5;
  const lMm = isQsfp ? 72 : 56.5;

  const bodyW = mm(wMm);
  const bodyH = mm(hMm);
  const bodyL = mm(lMm);
  const curveSegs = macroDetail ? 12 : 6;
  const radialSegs = macroDetail ? 28 : 16;

  const shellMat = useLabPartMaterial(mats.anisotropicMetal, 'cover', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const cageMat = useLabPartMaterial(mats.anisotropicMetal, 'cage', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const springMat = useLabPartMaterial(mats.springFingerMetal, 'cage', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const pcbMat = useLabPartMaterial(mats.pcbSolderMask, 'pcb', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const goldMat = useLabPartMaterial(mats.goldContact, 'pcb', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const opticsMetalMat = useLabPartMaterial(mats.springFingerMetal, 'optics', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const icMat = useLabPartMaterial(mats.matteBlackBody, 'optics', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const ferruleMat = useLabPartMaterial(mats.zirconiaCeramic, 'optics', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const bailMat = useLabPartMaterial(
    getBootMaterial(mats, isPon ? 'green' : color),
    'bail',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );
  const portHousingMat = useLabPartMaterial(
    isPon ? mats.glossyBootGreen : mats.matteBlackBody,
    'optics',
    { clippingPlanes, selectedPartKey, dimUnselected },
  );

  const stickerTex = useMemo(() => {
    const title = isQsfp ? '40GBASE-LR4 QSFP+' : isPon ? 'GPON OLT C+ SFP' : '10GBASE-LR SFP+';
    const sub = isQsfp ? '1310nm CWDM · 10 km' : isPon ? 'Tx 1490 / Rx 1310nm' : '1310nm SM · 10 km';
    const spec = `MSA ${wMm}×${hMm}×${lMm}mm · ${color.toUpperCase()} BAIL`;
    return createLabelStickerTexture(title, sub, spec);
  }, [color, hMm, isPon, isQsfp, lMm, wMm]);

  const geos = useMemo(() => {
    const lowerBody = createBeveledBoxGeometry(wMm, hMm - 1.6, lMm, 0.55, 0.2, curveSegs);
    const topLid = createBeveledBoxGeometry(wMm, 1.7, lMm, 0.5, 0.18, curveSegs);
    const cageSleeve = createHollowBeveledFrameGeometry(
      wMm + 1.8,
      hMm + 1.8,
      wMm + 0.4,
      hMm + 0.4,
      48,
      0.5,
      0.16,
      curveSegs,
    );
    const cageBack = createBeveledBoxGeometry(wMm + 1.6, hMm + 1.6, 1.8, 0.4, 0.12, curveSegs);
    const bailArm = createBeveledBoxGeometry(1.2, 1.4, 9.2, 0.35, 0.12, 4);
    const bailBar = createBeveledBoxGeometry(wMm + 0.6, 1.7, 2.3, 0.45, 0.16, curveSegs);
    return { lowerBody, topLid, cageSleeve, cageBack, bailArm, bailBar };
  }, [curveSegs, hMm, lMm, wMm]);

  useEffect(() => {
    return () => {
      stickerTex.dispose();
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos, stickerTex]);

  const velRef = useRef(0);
  const posZRef = useRef(inserted ? 0 : mm(40));
  const seatedNotifiedRef = useRef(inserted);

  const expBail = getOrderedExplodeProgress(explode, 1, 5);
  const expCover = getOrderedExplodeProgress(explode, 2, 5);
  const expOptics = getOrderedExplodeProgress(explode, 3, 5);
  const expPcb = getOrderedExplodeProgress(explode, 4, 5);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetZ = inserted ? 0 : mm(42);
    const stiffness = 145;
    const damping = 15;
    const force = (targetZ - posZRef.current) * stiffness;
    velRef.current = (velRef.current + force * dt) * Math.exp(-damping * dt);
    posZRef.current += velRef.current * dt;

    if (moduleRef.current) {
      moduleRef.current.position.z = posZRef.current;
      const seatedNow = inserted && Math.abs(posZRef.current) < mm(1.4);
      if (seatedNow !== seatedNotifiedRef.current) {
        seatedNotifiedRef.current = seatedNow;
        onInsertStateChange?.(seatedNow);
      }
    }
    if (topShellRef.current) {
      topShellRef.current.position.y = THREE.MathUtils.damp(
        topShellRef.current.position.y,
        bodyH / 2 - mm(0.8) + expCover * mm(16),
        9,
        dt,
      );
    }
    if (opticsRef.current) {
      opticsRef.current.position.y = THREE.MathUtils.damp(
        opticsRef.current.position.y,
        mm(0.5) + expOptics * mm(7),
        9,
        dt,
      );
    }
    if (bailRef.current) {
      const targetRotX = inserted ? 0 : Math.PI * 0.42;
      bailRef.current.rotation.x = THREE.MathUtils.damp(
        bailRef.current.rotation.x,
        targetRotX,
        11,
        dt,
      );
      bailRef.current.position.z = THREE.MathUtils.damp(
        bailRef.current.position.z,
        bodyL / 2 + expBail * mm(10),
        10,
        dt,
      );
    }
  });

  // 20-pin PCB edge for SFP/SFP+ (10 top + 10 bottom); 38-pin for QSFP+ (19 top + 19 bottom)
  const topPinCount = isQsfp ? 19 : 10;
  const pinPitchMm = isQsfp ? 0.8 : 0.95;
  const goldPads = useMemo(
    () =>
      Array.from(
        { length: topPinCount },
        (_, i) => (i - (topPinCount - 1) / 2) * mm(pinPitchMm),
      ),
    [pinPitchMm, topPinCount],
  );

  // Spring fingers around host EMI cage bezel
  const springFingerOffsets = useMemo(() => [-4.2, -1.4, 1.4, 4.2].map((v) => mm(v)), []);

  return (
    <group name="transceiver-module">
      {/* 5. Host Switch/Router Shielded EMI Cage with Spring Fingers */}
      <group position={[0, 0, -mm(10)]}>
        <mesh geometry={geos.cageSleeve} material={cageMat} castShadow receiveShadow />
        <mesh position={[0, 0, -mm(23.5)]} geometry={geos.cageBack} material={cageMat} />
        {/* Bezel EMI spring fingers */}
        {springFingerOffsets.map((fx, idx) => (
          <group key={idx}>
            <mesh position={[fx, bodyH / 2 + mm(0.95), mm(23.5)]} material={springMat}>
              <boxGeometry args={[mm(1.5), mm(0.45), mm(3.4)]} />
            </mesh>
            <mesh position={[fx, -bodyH / 2 - mm(0.95), mm(23.5)]} material={springMat}>
              <boxGeometry args={[mm(1.5), mm(0.45), mm(3.4)]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Pluggable MSA Transceiver Module */}
      <group ref={moduleRef}>
        {/* Beveled Lower Die-Cast Chassis */}
        <mesh position={[0, -mm(0.8), 0]} geometry={geos.lowerBody} material={shellMat} castShadow />

        {/* 2. Top Cover + MSA Spec Sticker */}
        <group ref={topShellRef} position={[0, bodyH / 2 - mm(0.8), 0]}>
          <mesh geometry={geos.topLid} material={shellMat} castShadow />
          <mesh position={[0, mm(0.88), mm(2)]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[bodyW * 0.84, bodyL * 0.45]} />
            <meshStandardMaterial
              map={stickerTex}
              roughness={0.42}
              metalness={0.05}
              clippingPlanes={clippingPlanes && clippingPlanes.length > 0 ? clippingPlanes : null}
            />
          </mesh>
        </group>

        {/* 3 & 4. Internal PCB, 20-pin Gold Edge (top + bottom), DDM IC, TOSA/ROSA */}
        <group ref={opticsRef} position={[0, mm(0.5), -mm(4)]}>
          <mesh material={pcbMat}>
            <boxGeometry args={[bodyW * 0.86, mm(1.15), bodyL * 0.88]} />
          </mesh>
          {/* SFF-8472 DDM Microcontroller */}
          <mesh position={[0, mm(1.3), 0]} material={icMat}>
            <boxGeometry args={[mm(5.0), mm(1.4), mm(5.0)]} />
          </mesh>
          {/* TOSA & ROSA Optical Sub-Assembly Cans */}
          <mesh
            position={[-mm(3.1), mm(1.5), mm(14)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={opticsMetalMat}
          >
            <cylinderGeometry args={[mm(2.05), mm(2.05), mm(9), radialSegs]} />
          </mesh>
          <mesh
            position={[mm(3.1), mm(1.5), mm(14)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={opticsMetalMat}
          >
            <cylinderGeometry args={[mm(2.05), mm(2.05), mm(9), radialSegs]} />
          </mesh>
          {/* Rear Gold Host Edge Card (Top & Bottom Finger Rows = 20 or 38 pins) */}
          <group position={[0, 0, -expPcb * mm(6)]}>
            <mesh position={[0, 0, -bodyL / 2 - mm(3.2)]} material={pcbMat}>
              <boxGeometry args={[bodyW * 0.84, mm(1.0), mm(7.8)]} />
            </mesh>
            {goldPads.map((gx, idx) => (
              <group key={idx}>
                <mesh position={[gx, mm(0.56), -bodyL / 2 - mm(3.8)]} material={goldMat}>
                  <boxGeometry args={[mm(0.52), mm(0.18), mm(5.6)]} />
                </mesh>
                <mesh position={[gx, -mm(0.56), -bodyL / 2 - mm(3.8)]} material={goldMat}>
                  <boxGeometry args={[mm(0.52), mm(0.18), mm(5.6)]} />
                </mesh>
              </group>
            ))}
          </group>
        </group>

        {/* Front Optical Ports (Duplex LC 6.25 mm pitch or SC GPON) */}
        {isPon ? (
          <group position={[0, 0, bodyL / 2 + mm(1.5)]}>
            <mesh material={portHousingMat}>
              <boxGeometry args={[mm(9.8), mm(8.0), mm(5)]} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} material={ferruleMat}>
              <cylinderGeometry args={[mm(1.25), mm(1.25), mm(5.6), radialSegs]} />
            </mesh>
          </group>
        ) : (
          [
            -mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2),
            mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2),
          ].map((lx, idx) => (
            <group key={idx} position={[lx, mm(0.55), bodyL / 2 + mm(0.5)]}>
              <mesh material={portHousingMat}>
                <boxGeometry args={[mm(4.6), mm(4.6), mm(3.2)]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={ferruleMat}>
                <cylinderGeometry args={[mm(0.625), mm(0.625), mm(3.4), radialSegs]} />
              </mesh>
            </group>
          ))
        )}

        {/* 1. Color-Coded Bail Latch */}
        <group ref={bailRef} position={[0, -bodyH / 2 + mm(1.2), bodyL / 2]}>
          <mesh position={[-bodyW / 2 + mm(0.8), 0, mm(4.5)]} geometry={geos.bailArm} material={bailMat} />
          <mesh position={[bodyW / 2 - mm(0.8), 0, mm(4.5)]} geometry={geos.bailArm} material={bailMat} />
          <mesh position={[0, 0, mm(8.8)]} geometry={geos.bailBar} material={bailMat} castShadow />
        </group>

        {showExplodeLabels && explode > 0.16 && (
          <>
            <LabelBadge3D
              position={[0, mm(10 + expCover * 16), 0]}
              text={`2. Die-Cast Shell (${wMm}×${hMm}×${lMm} mm)`}
              tone="cyan"
            />
            <LabelBadge3D
              position={[mm(10), mm(5 + expOptics * 7), mm(10)]}
              text="3. TOSA / ROSA + DDM"
              tone="cyan"
            />
            <LabelBadge3D
              position={[0, mm(4), -bodyL / 2 - mm(4 + expPcb * 6)]}
              text={`4. ${isQsfp ? '38-Pin' : '20-Pin'} Gold Card Edge`}
              tone="amber"
            />
          </>
        )}
      </group>
    </group>
  );
}

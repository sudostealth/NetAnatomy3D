import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { HARDWARE_STANDARDS_MM, mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import {
  createBeveledBoxGeometry,
  createHollowBeveledFrameGeometry,
  createPrecisionFerruleGeometry,
  createStrainReliefBootGeometry,
  getOrderedExplodeProgress,
} from '../../labGeometry';
import { getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import type { LabBuilderProps } from './types';

export function FiberConnectorBuilder({
  variant = 'SC',
  polish = 'APC',
  duplex = false,
  dustCap = true,
  showAdapter = true,
  inserted = true,
  explode = 0,
  macroDetail = false,
  clippingPlanes,
  selectedPartKey,
  dimUnselected = false,
  lowQuality = false,
  showExplodeLabels = false,
  onInsertStateChange,
}: LabBuilderProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);

  const connectorGroupRef = useRef<THREE.Group>(null);
  const outerShellRef = useRef<THREE.Group>(null);
  const bootGroupRef = useRef<THREE.Group>(null);
  const dustCapRef = useRef<THREE.Group>(null);
  const adapterRef = useRef<THREE.Group>(null);

  const isLc = variant === 'LC';
  const isFc = variant === 'FC';
  const isSt = variant === 'ST';
  const isApc = polish === 'APC' && !isFc && !isSt;

  const ferruleDiaMm = isLc
    ? HARDWARE_STANDARDS_MM.LC_FERRULE_DIAMETER
    : HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER;

  const curveSegs = macroDetail ? 14 : 7;
  const radialSegs = macroDetail ? 40 : 24;

  const baseHousing = isApc ? mats.glossyBootGreen : mats.glossyBootBlue;
  const baseCord = isSt ? mats.pvcJacketAqua : mats.pvcJacketYellow;

  const housingMat = useLabPartMaterial(baseHousing, 'housing', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const bootMat = useLabPartMaterial(baseHousing, 'boot', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const cordMat = useLabPartMaterial(baseCord, 'boot', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const metalMat = useLabPartMaterial(mats.anisotropicMetal, 'housing', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const ferruleMat = useLabPartMaterial(mats.zirconiaCeramic, 'ferrule', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const adapterMat = useLabPartMaterial(baseHousing, 'adapter', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const sleeveMat = useLabPartMaterial(mats.zirconiaCeramic, 'adapter', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const capMat = useLabPartMaterial(mats.polycarbonateClear, 'dustcap', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const clipMat = useLabPartMaterial(mats.matteBlackBody, 'housing', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const geos = useMemo(() => {
    const plugBody = createBeveledBoxGeometry(
      isLc ? 5.6 : 9.0,
      isLc ? 5.6 : 7.5,
      isLc ? 16 : 22,
      0.65,
      0.22,
      curveSegs,
    );
    const lcLatch = createBeveledBoxGeometry(3.4, 0.9, 11, 0.3, 0.12, curveSegs);
    const boot = createStrainReliefBootGeometry(1.7, 3.0, 14, radialSegs, 5);
    const ferrule = createPrecisionFerruleGeometry(
      ferruleDiaMm,
      7.6,
      isApc ? 8 : 0,
      radialSegs,
    );
    const duplexClip = createBeveledBoxGeometry(
      isLc ? 12.2 : 21.5,
      isLc ? 6.4 : 8.4,
      6.0,
      0.6,
      0.18,
      curveSegs,
    );
    const adapterBody = createHollowBeveledFrameGeometry(
      duplex ? (isLc ? 15.6 : 25.5) : isLc ? 9.4 : 13.4,
      isLc ? 9.5 : 9.6,
      duplex ? (isLc ? 12.2 : 21.5) : isLc ? 5.8 : 9.2,
      isLc ? 6.0 : 7.6,
      16.0,
      0.6,
      0.2,
      curveSegs,
    );
    const adapterFlange = createBeveledBoxGeometry(
      duplex ? (isLc ? 22 : 32) : isLc ? 15.5 : 22.5,
      isLc ? 9.5 : 9.6,
      2.2,
      0.5,
      0.16,
      curveSegs,
    );
    return { plugBody, lcLatch, boot, ferrule, duplexClip, adapterBody, adapterFlange };
  }, [curveSegs, duplex, ferruleDiaMm, isApc, isLc, radialSegs]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  const expBoot = getOrderedExplodeProgress(explode, 1, 5);
  const expHousing = getOrderedExplodeProgress(explode, 2, 5);
  const expAdapter = getOrderedExplodeProgress(explode, 5, 5);
  const insertNotifiedRef = useRef(inserted);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (connectorGroupRef.current) {
      const baseZ = showAdapter ? (inserted ? -mm(2.0) : mm(16)) : 0;
      const targetZ = baseZ + expHousing * mm(14);
      connectorGroupRef.current.position.z = THREE.MathUtils.damp(
        connectorGroupRef.current.position.z,
        targetZ,
        9,
        dt,
      );
      const isSeated =
        showAdapter &&
        inserted &&
        Math.abs(connectorGroupRef.current.position.z - (-mm(2.0) + expHousing * mm(14))) < mm(1.2);
      if (isSeated !== insertNotifiedRef.current) {
        insertNotifiedRef.current = isSeated;
        onInsertStateChange?.(isSeated);
      }
    }
    if (bootGroupRef.current) {
      bootGroupRef.current.position.z = THREE.MathUtils.damp(
        bootGroupRef.current.position.z,
        mm(isLc ? 14 : 18) + expBoot * mm(14),
        10,
        dt,
      );
    }
    if (dustCapRef.current) {
      const targetZ = -mm(24) - expAdapter * mm(14);
      dustCapRef.current.position.z = THREE.MathUtils.damp(
        dustCapRef.current.position.z,
        targetZ,
        9,
        dt,
      );
    }
    if (adapterRef.current) {
      const targetZ = -mm(16) - expAdapter * mm(10);
      adapterRef.current.position.z = THREE.MathUtils.damp(
        adapterRef.current.position.z,
        targetZ,
        9,
        dt,
      );
    }
  });

  const offsets =
    duplex && (variant === 'LC' || variant === 'SC')
      ? [
          -(isLc
            ? mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2)
            : mm(12.5 / 2)),
          isLc ? mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2) : mm(12.5 / 2),
        ]
      : [0];

  return (
    <group name="fiber-connector-assembly">
      <group
        ref={connectorGroupRef}
        position={[0, 0, showAdapter ? (inserted ? -mm(2) : mm(16)) : 0]}
      >
        {offsets.map((ox, idx) => (
          <group key={idx} position={[ox, 0, 0]}>
            {/* Beveled Housing / Knurled Metal Nut */}
            <group ref={outerShellRef}>
              {isFc || isSt ? (
                <mesh rotation={[Math.PI / 2, 0, 0]} material={metalMat} castShadow>
                  <cylinderGeometry
                    args={[mm(isFc ? 4.8 : 4.4), mm(isFc ? 4.8 : 4.4), mm(15), radialSegs]}
                  />
                </mesh>
              ) : (
                <mesh geometry={geos.plugBody} material={housingMat} castShadow />
              )}

              {isLc && (
                <mesh
                  position={[0, mm(3.55), mm(1)]}
                  rotation={[0.24, 0, 0]}
                  geometry={geos.lcLatch}
                  material={housingMat}
                />
              )}
            </group>

            {/* Precision Zirconia Ferrule (with genuine 8° APC bevel) */}
            <group position={[0, 0, -mm(isLc ? 11.5 : 14.5)]}>
              <mesh geometry={geos.ferrule} material={ferruleMat} castShadow />
              {/* Internal Glass Fiber Bore Hint */}
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[mm(0.14), mm(0.14), mm(7.8), 12]} />
                <meshBasicMaterial color={isApc ? '#34d399' : '#38bdf8'} />
              </mesh>
            </group>

            {/* Lathe Ribbed Glossy Strain-Relief Boot + Cord */}
            <group ref={idx === 0 ? bootGroupRef : undefined} position={[0, 0, mm(isLc ? 14 : 18)]}>
              <mesh geometry={geos.boot} material={bootMat} castShadow />
              <mesh position={[0, 0, mm(13)]} rotation={[Math.PI / 2, 0, 0]} material={cordMat}>
                <cylinderGeometry args={[mm(1.45), mm(1.45), mm(18), radialSegs]} />
              </mesh>
            </group>
          </group>
        ))}

        {duplex && (variant === 'LC' || variant === 'SC') && (
          <mesh position={[0, 0, mm(6)]} geometry={geos.duplexClip} material={clipMat} castShadow />
        )}

        {showExplodeLabels && explode > 0.16 && (
          <>
            <LabelBadge3D
              position={[0, mm(8), mm(20 + expBoot * 14)]}
              text={`1. ${isApc ? 'APC Green' : 'UPC Blue'} Boot`}
              tone="cyan"
            />
            <LabelBadge3D
              position={[0, mm(8), -mm(14)]}
              text={`4. ${ferruleDiaMm} mm Ceramic Ferrule ${isApc ? '(8° APC)' : '(0° UPC)'}`}
              tone="cyan"
            />
          </>
        )}
      </group>

      {/* Translucent Polycarbonate Protective Dust Cap */}
      {dustCap && (
        <group ref={dustCapRef} position={[0, 0, -mm(24)]}>
          {offsets.map((ox, idx) => (
            <mesh
              key={`cap-${idx}`}
              position={[ox, 0, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              material={capMat}
            >
              <cylinderGeometry
                args={[
                  mm(ferruleDiaMm / 2 + 0.8),
                  mm(ferruleDiaMm / 2 + 0.9),
                  mm(9),
                  radialSegs,
                ]}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* Adapter Coupler + Zirconia Split Alignment Sleeve */}
      {showAdapter && (
        <group ref={adapterRef} position={[0, 0, -mm(16)]}>
          <mesh geometry={geos.adapterBody} material={adapterMat} castShadow />
          <mesh geometry={geos.adapterFlange} material={adapterMat} />
          {offsets.map((ox, idx) => (
            <mesh
              key={`sleeve-${idx}`}
              position={[ox, 0, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              material={sleeveMat}
            >
              <cylinderGeometry
                args={[
                  mm(ferruleDiaMm / 2 + 0.35),
                  mm(ferruleDiaMm / 2 + 0.35),
                  mm(11.5),
                  radialSegs,
                ]}
              />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

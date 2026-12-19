import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { HARDWARE_STANDARDS_MM, mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import {
  createBeveledBoxGeometry,
  createHollowBeveledFrameGeometry,
  createStrainReliefBootGeometry,
  getOrderedExplodeProgress,
} from '../../labGeometry';
import { getBootMaterial, getLabMaterialSet, useLabPartMaterial } from '../../labMaterials';
import { getLedMaterial } from '../../materials/pbrLibrary';
import type { LabBuilderProps } from './types';

const T568B_WIRE_HEX = [
  '#f8fafc', // 1 W-O
  '#ea580c', // 2 O
  '#f1f5f9', // 3 W-G
  '#1d6fd6', // 4 B
  '#e2e8f0', // 5 W-B
  '#16a34a', // 6 G
  '#e2e8f0', // 7 W-Br
  '#7c4a2d', // 8 Br
];

export function Rj45AssemblyBuilder({
  variant = 'mated',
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

  const plugBodyMat = useLabPartMaterial(mats.polycarbonateClear, 'housing', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const latchMat = useLabPartMaterial(mats.polycarbonateClear, 'latch', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const bootMat = useLabPartMaterial(getBootMaterial(mats, color), 'boot', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const contactMat = useLabPartMaterial(mats.goldContact, 'contacts', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const jackShellMat = useLabPartMaterial(mats.anisotropicMetal, 'jack', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });
  const jackInnerMat = useLabPartMaterial(mats.matteBlackBody, 'jack', {
    clippingPlanes,
    selectedPartKey,
    dimUnselected,
  });

  const wireMaterials = useMemo(
    () =>
      T568B_WIRE_HEX.map(
        (hex) =>
          new THREE.MeshStandardMaterial({
            color: hex,
            roughness: 0.45,
            metalness: 0.05,
            clippingPlanes: clippingPlanes && clippingPlanes.length > 0 ? clippingPlanes : null,
            clipShadows: true,
            transparent: Boolean(dimUnselected && selectedPartKey && selectedPartKey !== 'wire-guide'),
            opacity: dimUnselected && selectedPartKey && selectedPartKey !== 'wire-guide' ? 0.24 : 1,
          }),
      ),
    [clippingPlanes, dimUnselected, selectedPartKey],
  );

  useEffect(() => {
    return () => {
      wireMaterials.forEach((m) => m.dispose());
    };
  }, [wireMaterials]);

  const curveSegs = macroDetail ? 14 : 7;
  const radialSegs = macroDetail ? 32 : 18;

  const plugW = HARDWARE_STANDARDS_MM.RJ45_WIDTH - 0.16;
  const plugH = 6.6;
  const plugL = 21.5;

  const jackOuterW = HARDWARE_STANDARDS_MM.RJ45_WIDTH + 3.8;
  const jackOuterH = HARDWARE_STANDARDS_MM.RJ45_HEIGHT + 1.8;
  const jackL = 19.5;

  const geos = useMemo(() => {
    const plugBody = createBeveledBoxGeometry(plugW, plugH, plugL, 0.7, 0.28, curveSegs);
    const wireGuide = createBeveledBoxGeometry(plugW - 1.6, 2.2, 6.2, 0.4, 0.14, curveSegs);
    const latchArm = createBeveledBoxGeometry(5.2, 1.05, 13.4, 0.35, 0.16, curveSegs);
    const latchLip = createBeveledBoxGeometry(6.4, 1.15, 2.1, 0.3, 0.15, curveSegs);
    const bootHood = createBeveledBoxGeometry(6.8, 1.5, 8.8, 0.55, 0.2, curveSegs);
    const bootCone = createStrainReliefBootGeometry(3.2, 5.2, 13.0, radialSegs, 4);
    const pinKnife = createBeveledBoxGeometry(0.52, 1.25, 5.4, 0.12, 0.08, 4);
    const jackFrame = createHollowBeveledFrameGeometry(
      jackOuterW,
      jackOuterH,
      HARDWARE_STANDARDS_MM.RJ45_WIDTH,
      HARDWARE_STANDARDS_MM.RJ45_HEIGHT - 2.2,
      jackL,
      0.85,
      0.24,
      curveSegs,
    );
    const jackBack = createBeveledBoxGeometry(jackOuterW - 0.8, jackOuterH - 0.8, 2.2, 0.6, 0.16, curveSegs);
    const jackTongue = createBeveledBoxGeometry(
      HARDWARE_STANDARDS_MM.RJ45_WIDTH - 1.0,
      2.0,
      jackL - 5,
      0.3,
      0.12,
      4,
    );
    return {
      plugBody,
      wireGuide,
      latchArm,
      latchLip,
      bootHood,
      bootCone,
      pinKnife,
      jackFrame,
      jackBack,
      jackTongue,
    };
  }, [curveSegs, jackL, jackOuterH, jackOuterW, plugH, plugL, plugW, radialSegs]);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  const plugGroupRef = useRef<THREE.Group>(null);
  const jackGroupRef = useRef<THREE.Group>(null);
  const bootGroupRef = useRef<THREE.Group>(null);
  const latchGroupRef = useRef<THREE.Group>(null);
  const contactsGroupRef = useRef<THREE.Group>(null);
  const wireGuideGroupRef = useRef<THREE.Group>(null);

  const insertStateRef = useRef({ z: inserted ? mm(3.5) : mm(26), seatedNotified: inserted });

  const pinOffsets = useMemo(
    () => Array.from({ length: 8 }, (_, i) => (i - 3.5) * mm(1.016)),
    [],
  );

  // Ordered separation: 1. boot > 2. latch > 3. housing > 4. contacts > 5. wire guide
  const expBoot = getOrderedExplodeProgress(explode, 1, 5);
  const expLatch = getOrderedExplodeProgress(explode, 2, 5);
  const expHousing = getOrderedExplodeProgress(explode, 3, 5);
  const expContacts = getOrderedExplodeProgress(explode, 4, 5);
  const expGuide = getOrderedExplodeProgress(explode, 5, 5);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const basePlugZ =
      variant === 'mated'
        ? (inserted ? mm(3.2) : mm(26)) + expHousing * mm(16)
        : expHousing * mm(12);

    if (plugGroupRef.current) {
      const targetZ = variant === 'jack' ? mm(999) : basePlugZ;
      plugGroupRef.current.position.z = THREE.MathUtils.damp(
        plugGroupRef.current.position.z,
        targetZ,
        9,
        dt,
      );
      insertStateRef.current.z = plugGroupRef.current.position.z;

      const isSeatedNow =
        variant === 'mated' && inserted && Math.abs(plugGroupRef.current.position.z - mm(3.2)) < mm(1.2);
      if (isSeatedNow !== insertStateRef.current.seatedNotified) {
        insertStateRef.current.seatedNotified = isSeatedNow;
        onInsertStateChange?.(isSeatedNow);
      }
    }

    if (jackGroupRef.current) {
      const targetZ = variant === 'plug' ? -mm(999) : -mm(8.5) - expHousing * mm(10);
      jackGroupRef.current.position.z = THREE.MathUtils.damp(
        jackGroupRef.current.position.z,
        targetZ,
        9,
        dt,
      );
    }

    if (bootGroupRef.current) {
      bootGroupRef.current.position.z = THREE.MathUtils.damp(
        bootGroupRef.current.position.z,
        mm(plugL / 2 + 6.5) + expBoot * mm(11),
        10,
        dt,
      );
    }

    if (latchGroupRef.current) {
      // During insertion travel in mated mode, latch flexes downward (-0.2 rad) before snapping up!
      const travel =
        variant === 'mated' && plugGroupRef.current
          ? THREE.MathUtils.clamp(
              1 - Math.abs(plugGroupRef.current.position.z - mm(8.5)) / mm(7.5),
              0,
              1,
            )
          : 0;
      const flexAngle = 0.22 - travel * 0.34;
      latchGroupRef.current.rotation.x = THREE.MathUtils.damp(
        latchGroupRef.current.rotation.x,
        flexAngle,
        16,
        dt,
      );
      latchGroupRef.current.position.y = THREE.MathUtils.damp(
        latchGroupRef.current.position.y,
        mm(plugH / 2 + 1.55) + expLatch * mm(10),
        10,
        dt,
      );
    }

    if (contactsGroupRef.current) {
      contactsGroupRef.current.position.y = THREE.MathUtils.damp(
        contactsGroupRef.current.position.y,
        mm(plugH / 2 - 0.35) + expContacts * mm(6.5),
        10,
        dt,
      );
    }

    if (wireGuideGroupRef.current) {
      wireGuideGroupRef.current.position.z = THREE.MathUtils.damp(
        wireGuideGroupRef.current.position.z,
        mm(2.2) + expGuide * mm(11),
        10,
        dt,
      );
    }
  });

  const ledGreen = useMemo(() => getLedMaterial('green', inserted), [inserted]);
  const ledAmber = useMemo(() => getLedMaterial('amber', inserted), [inserted]);

  return (
    <group name="rj45-assembly">
      {variant !== 'jack' && (
        <group ref={plugGroupRef} position={[0, 0, variant === 'mated' ? mm(3.2) : 0]}>
          {/* 3. Beveled Clear Polycarbonate 8P8C Body */}
          <mesh
            geometry={geos.plugBody}
            material={plugBodyMat}
            renderOrder={3}
            castShadow
            userData={{ partKey: 'housing' }}
          />

          {/* 4. 8x Gold Piercing Contacts at 1.016 mm pitch */}
          <group ref={contactsGroupRef} position={[0, mm(plugH / 2 - 0.35), -mm(plugL / 2 - 3.4)]}>
            {pinOffsets.map((px, idx) => (
              <mesh
                key={idx}
                position={[px, 0, 0]}
                geometry={geos.pinKnife}
                material={contactMat}
                castShadow
                userData={{ partKey: 'contacts' }}
              />
            ))}
          </group>

          {/* 2. Flexible Retention Latch */}
          <group ref={latchGroupRef} position={[0, mm(plugH / 2 + 1.55), mm(1.4)]}>
            <mesh geometry={geos.latchArm} material={latchMat} castShadow userData={{ partKey: 'latch' }} />
            <mesh
              position={[0, -mm(0.75), -mm(4.0)]}
              geometry={geos.latchLip}
              material={latchMat}
              userData={{ partKey: 'latch' }}
            />
          </group>

          {/* 5. T568B Wire Load Bar & 8 Insulated Conductors */}
          <group ref={wireGuideGroupRef} position={[0, 0, mm(2.2)]}>
            <mesh position={[0, 0, mm(1.8)]} geometry={geos.wireGuide} material={plugBodyMat} />
            {pinOffsets.map((px, idx) => (
              <mesh
                key={`wire-${idx}`}
                position={[px, -mm(0.15), -mm(0.5)]}
                rotation={[Math.PI / 2, 0, 0]}
                material={wireMaterials[idx]}
                userData={{ partKey: 'wire-guide' }}
              >
                <cylinderGeometry args={[mm(0.43), mm(0.43), mm(16.5), macroDetail ? 14 : 8]} />
              </mesh>
            ))}
          </group>

          {/* 1. Glossy Snagless Strain-Relief Boot + Cable Tail */}
          <group ref={bootGroupRef} position={[0, 0, mm(plugL / 2 + 6.5)]}>
            <mesh
              geometry={geos.bootCone}
              material={bootMat}
              castShadow
              userData={{ partKey: 'boot' }}
            />
            <mesh
              position={[0, mm(plugH / 2 + 1.5), -mm(5.0)]}
              rotation={[0.16, 0, 0]}
              geometry={geos.bootHood}
              material={bootMat}
              castShadow
              userData={{ partKey: 'boot' }}
            />
            <mesh position={[0, 0, mm(13.5)]} rotation={[Math.PI / 2, 0, 0]} material={bootMat}>
              <cylinderGeometry args={[mm(3.0), mm(3.0), mm(16), radialSegs]} />
            </mesh>
          </group>

          {showExplodeLabels && explode > 0.16 && (
            <>
              <LabelBadge3D
                position={[0, mm(13), mm(plugL / 2 + 6 + expBoot * 11)]}
                text="1. Strain Boot"
                tone="cyan"
              />
              <LabelBadge3D
                position={[0, mm(13 + expLatch * 9), mm(1)]}
                text="2. Latch"
                tone="cyan"
              />
              <LabelBadge3D
                position={[mm(10), mm(12 + expContacts * 6), -mm(7)]}
                text="4. 8P8C Gold Contacts (1.016 mm)"
                tone="amber"
              />
            </>
          )}
        </group>
      )}

      {/* Shielded 11.68 mm RJ45 Receptacle Jack */}
      {variant !== 'plug' && (
        <group ref={jackGroupRef} position={[0, 0, -mm(8.5)]}>
          <mesh
            geometry={geos.jackFrame}
            material={jackShellMat}
            castShadow
            receiveShadow
            userData={{ partKey: 'jack' }}
          />
          <mesh
            position={[0, 0, -mm(jackL / 2 - 1.1)]}
            geometry={geos.jackBack}
            material={jackShellMat}
            userData={{ partKey: 'jack' }}
          />
          <mesh
            position={[0, mm(3.2), mm(1.5)]}
            geometry={geos.jackTongue}
            material={jackInnerMat}
            userData={{ partKey: 'jack' }}
          />
          {/* Top-left & Top-right Integrated Link/Activity LED Windows */}
          <mesh position={[-mm(5.4), mm(4.9), mm(jackL / 2 - 0.6)]} material={ledGreen}>
            <boxGeometry args={[mm(2.2), mm(1.4), mm(1.1)]} />
          </mesh>
          <mesh position={[mm(5.4), mm(4.9), mm(jackL / 2 - 0.6)]} material={ledAmber}>
            <boxGeometry args={[mm(2.2), mm(1.4), mm(1.1)]} />
          </mesh>

          {/* 8 Gold Spring Contacts Angled Inside Jack */}
          {pinOffsets.map((px, idx) => (
            <mesh
              key={`jpin-${idx}`}
              position={[px, mm(1.6), -mm(1.5)]}
              rotation={[-0.38, 0, 0]}
              material={contactMat}
              userData={{ partKey: 'jack' }}
            >
              <boxGeometry args={[mm(0.46), mm(4.6), mm(0.42)]} />
            </mesh>
          ))}

          {/* PCB Shield Ground Pegs */}
          {[-mm(5.2), mm(5.2)].map((sx, idx) => (
            <mesh
              key={`peg-${idx}`}
              position={[sx, -mm(jackOuterH / 2 + 1.4), 0]}
              material={jackShellMat}
            >
              <cylinderGeometry args={[mm(0.75), mm(0.6), mm(3.2), 12]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

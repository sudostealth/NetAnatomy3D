import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import {
  createBeveledBoxGeometry,
  createPrecisionFerruleGeometry,
  createStrainReliefBootGeometry,
} from '../../labGeometry';
import { getLabMaterialSet } from '../../labMaterials';

export type WalkthroughKind = 'rj45-crimp' | 'fusion-splice' | 'pigtail-term';

export interface WalkthroughStepMeta {
  title: string;
  detail: string;
  badge: string;
}

export const WALKTHROUGH_STEPS: Record<WalkthroughKind, WalkthroughStepMeta[]> = {
  'rj45-crimp': [
    {
      title: '1. Strip 25 mm Outer Jacket',
      detail: 'Score gently using the ring blade or nylon ripcord without nicking any copper insulation.',
      badge: 'Prep',
    },
    {
      title: '2. Untwist & Order T568B Pairs',
      detail: 'Flatten pairs in strict order: W-O, O, W-G, B, W-B, G, W-Br, Br (keep untwist <= 13 mm).',
      badge: 'T568B',
    },
    {
      title: '3. Flush Cut & Seat Into 8P8C Plug',
      detail: 'Trim tips square to 12.5 mm and push all 8 wires completely against the front clear nose.',
      badge: 'Insert',
    },
    {
      title: '4. Ratchet Crimp Gold Contacts',
      detail: 'Compress gold blades down into conductors while clamping the strain bar onto the outer jacket.',
      badge: 'Crimp',
    },
  ],
  'fusion-splice': [
    {
      title: '1. Strip Coating & Clean With IPA',
      detail: 'Remove 900 µm / 250 µm layers down to bare 125 µm silica glass and wipe with 99% isopropyl lint-free pad.',
      badge: 'Strip',
    },
    {
      title: '2. Precision Cleave (< 0.5° Angle)',
      detail: 'Score and snap fiber perpendicularly inside precision cleaver so light faces meet squarely.',
      badge: 'Cleave',
    },
    {
      title: '3. Load V-Grooves & Core Align',
      detail: 'Place left/right bare tips in V-groove clamps; dual microscopes align 9 µm cores sub-micron.',
      badge: 'Align',
    },
    {
      title: '4. Electric Arc Weld & Heat-Shrink',
      detail: 'High-voltage arc fuses the two silica ends (< 0.05 dB loss), then slide and bake the protection sleeve.',
      badge: 'Arc Weld',
    },
  ],
  'pigtail-term': [
    {
      title: '1. Slide Splice Sleeve Onto Trunk',
      detail: 'Always slip the clear heat-shrink sleeve onto the trunk fiber BEFORE stripping or cleaving.',
      badge: 'Sleeve',
    },
    {
      title: '2. Strip & Cleave Pigtail + Trunk',
      detail: 'Strip 30 mm of 900 µm tight buffer on the SC/APC pigtail and cleave both ends cleanly.',
      badge: 'Cleave',
    },
    {
      title: '3. Fusion Weld & Bake Protection',
      detail: 'Arc-weld pigtail to trunk and shrink the steel-rod sleeve centered over the bare splice.',
      badge: 'Splice',
    },
    {
      title: '4. Route Into ODF Tray (R >= 30 mm)',
      detail: 'Coil excess slack cleanly in the splice cassette respecting G.652D 30 mm bend radius and click into SC/APC adapter.',
      badge: 'Route',
    },
  ],
};

const T568B_COLORS = [
  '#f8fafc', // 1 W-O
  '#ea580c', // 2 O
  '#f1f5f9', // 3 W-G
  '#1d6fd6', // 4 B
  '#e2e8f0', // 5 W-B
  '#16a34a', // 6 G
  '#e2e8f0', // 7 W-Br
  '#7c4a2d', // 8 Br
];

interface AssemblyWalkthrough3DProps {
  kind: WalkthroughKind;
  stepIndex: number;
  lowQuality: boolean;
}

export function AssemblyWalkthrough3D({
  kind,
  stepIndex,
  lowQuality,
}: AssemblyWalkthrough3DProps) {
  const mats = useMemo(() => getLabMaterialSet(lowQuality), [lowQuality]);

  const plugRef = useRef<THREE.Group>(null);
  const jawTopRef = useRef<THREE.Mesh>(null);
  const leftFiberRef = useRef<THREE.Group>(null);
  const rightFiberRef = useRef<THREE.Group>(null);
  const arcGlowRef = useRef<THREE.Mesh>(null);
  const sleeveRef = useRef<THREE.Mesh>(null);

  const geos = useMemo(() => {
    const plugBody = createBeveledBoxGeometry(11.5, 6.6, 21.5, 0.7, 0.24, 8);
    const boot = createStrainReliefBootGeometry(3.2, 4.6, 12, 20, 3);
    const scPlug = createBeveledBoxGeometry(9.0, 7.5, 22, 0.6, 0.2, 8);
    const ferrule = createPrecisionFerruleGeometry(2.5, 7.2, 8, 20);
    return { plugBody, boot, scPlug, ferrule };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(geos).forEach((g) => g.dispose());
    };
  }, [geos]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    if (kind === 'rj45-crimp') {
      if (plugRef.current) {
        const targetZ = stepIndex >= 2 ? mm(8) : mm(30);
        plugRef.current.position.z = THREE.MathUtils.damp(plugRef.current.position.z, targetZ, 7, dt);
      }
      if (jawTopRef.current) {
        const targetY = stepIndex >= 3 ? mm(4.2) : mm(15);
        jawTopRef.current.position.y = THREE.MathUtils.damp(jawTopRef.current.position.y, targetY, 10, dt);
      }
    } else if (kind === 'fusion-splice') {
      const aligned = stepIndex >= 2;
      const welded = stepIndex >= 3;
      if (leftFiberRef.current) {
        leftFiberRef.current.position.x = THREE.MathUtils.damp(
          leftFiberRef.current.position.x,
          welded ? -mm(11.5) : aligned ? -mm(12.2) : -mm(22),
          8,
          dt,
        );
      }
      if (rightFiberRef.current) {
        rightFiberRef.current.position.x = THREE.MathUtils.damp(
          rightFiberRef.current.position.x,
          welded ? mm(11.5) : aligned ? mm(12.2) : mm(22),
          8,
          dt,
        );
        rightFiberRef.current.position.y = THREE.MathUtils.damp(
          rightFiberRef.current.position.y,
          aligned ? 0 : mm(2.8),
          8,
          dt,
        );
      }
      if (arcGlowRef.current) {
        arcGlowRef.current.visible = stepIndex === 3;
        const pulse = 1 + Math.sin(clock.getElapsedTime() * 14) * 0.25;
        arcGlowRef.current.scale.setScalar(pulse);
      }
      if (sleeveRef.current) {
        sleeveRef.current.position.x = THREE.MathUtils.damp(
          sleeveRef.current.position.x,
          stepIndex >= 3 ? 0 : -mm(28),
          7,
          dt,
        );
      }
    } else {
      // pigtail-term
      if (sleeveRef.current) {
        sleeveRef.current.position.x = THREE.MathUtils.damp(
          sleeveRef.current.position.x,
          stepIndex >= 2 ? 0 : -mm(28),
          7,
          dt,
        );
      }
      if (rightFiberRef.current) {
        rightFiberRef.current.position.x = THREE.MathUtils.damp(
          rightFiberRef.current.position.x,
          stepIndex >= 2 ? mm(12) : mm(24),
          8,
          dt,
        );
      }
    }
  });

  if (kind === 'rj45-crimp') {
    const spreadFactor = stepIndex === 0 ? 1.8 : 1.0;
    return (
      <group name="walkthrough-rj45-crimp">
        {/* Outer jacket stripped back */}
        <mesh position={[0, 0, -mm(22)]} rotation={[Math.PI / 2, 0, 0]} material={mats.pvcJacketBlue} castShadow>
          <cylinderGeometry args={[mm(3.3), mm(3.3), mm(24), 24]} />
        </mesh>

        {/* 8 T568B Ordered Conductors */}
        {T568B_COLORS.map((hex, i) => {
          const px = (i - 3.5) * mm(1.016 * spreadFactor);
          const trimmedLen = stepIndex >= 2 ? 22 : 28 - (i % 3) * 2.2;
          return (
            <mesh key={i} position={[px, 0, mm(trimmedLen / 2 - 11)]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[mm(0.42), mm(0.42), mm(trimmedLen), 12]} />
              <meshStandardMaterial color={hex} roughness={0.4} />
            </mesh>
          );
        })}

        {/* Clear Polycarbonate 8P8C Housing sliding over ordered wires */}
        <group ref={plugRef} position={[0, 0, mm(30)]}>
          <mesh geometry={geos.plugBody} material={mats.polycarbonateClear} renderOrder={3} />
          {Array.from({ length: 8 }, (_, i) => (
            <mesh
              key={i}
              position={[(i - 3.5) * mm(1.016), stepIndex >= 3 ? mm(2.6) : mm(3.3), -mm(7.2)]}
              material={mats.goldContact}
            >
              <boxGeometry args={[mm(0.5), mm(1.4), mm(5.0)]} />
            </mesh>
          ))}
        </group>

        {/* Ratchet Crimp Die Jaw compressing contacts */}
        <mesh ref={jawTopRef} position={[0, mm(15), mm(2)]} material={mats.anisotropicMetal}>
          <boxGeometry args={[mm(14), mm(4.5), mm(16)]} />
        </mesh>

        <LabelBadge3D
          position={[0, mm(18), 0]}
          text="T568B: W-O · O · W-G · B · W-B · G · W-Br · Br"
          tone="cyan"
        />
      </group>
    );
  }

  if (kind === 'fusion-splice') {
    return (
      <group name="walkthrough-fusion-splice">
        {/* Dual V-Groove Clamps */}
        {[-mm(16), mm(16)].map((vx, i) => (
          <mesh key={i} position={[vx, -mm(3.2), 0]} material={mats.anisotropicMetal}>
            <boxGeometry args={[mm(12), mm(4), mm(14)]} />
          </mesh>
        ))}

        {/* Electrodes */}
        {[-mm(4.5), mm(4.5)].map((ez, i) => (
          <mesh key={i} position={[0, mm(2.5), ez]} rotation={[Math.PI / 2, 0, 0]} material={mats.springFingerMetal}>
            <coneGeometry args={[mm(0.7), mm(5), 14]} />
          </mesh>
        ))}

        {/* Left Fiber (900/250 um + bare 125 um silica tip) */}
        <group ref={leftFiberRef} position={[-mm(22), 0, 0]}>
          <mesh position={[-mm(16), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.pvcJacketYellow}>
            <cylinderGeometry args={[mm(1.2), mm(1.2), mm(20), 18]} />
          </mesh>
          <mesh position={[mm(3), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.silicaCoreGlass}>
            <cylinderGeometry args={[mm(0.45), mm(0.45), mm(18), 16]} />
          </mesh>
        </group>

        {/* Right Fiber */}
        <group ref={rightFiberRef} position={[mm(22), mm(2.8), 0]}>
          <mesh position={[mm(16), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.pvcJacketYellow}>
            <cylinderGeometry args={[mm(1.2), mm(1.2), mm(20), 18]} />
          </mesh>
          <mesh position={[-mm(3), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.silicaCoreGlass}>
            <cylinderGeometry args={[mm(0.45), mm(0.45), mm(18), 16]} />
          </mesh>
        </group>

        {/* Electric Arc Discharge Plasma Flash */}
        <mesh ref={arcGlowRef} visible={false} material={mats.laserBeamCyan}>
          <sphereGeometry args={[mm(2.4), 16, 16]} />
        </mesh>

        {/* Heat-Shrink Splice Sleeve */}
        <mesh ref={sleeveRef} position={[-mm(28), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.polycarbonateClear}>
          <cylinderGeometry args={[mm(1.8), mm(1.8), mm(24), 18]} />
        </mesh>
      </group>
    );
  }

  // Pigtail Termination
  return (
    <group name="walkthrough-pigtail-term">
      {/* Trunk fiber left */}
      <group position={[-mm(24), 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]} material={mats.pvcJacketBlue}>
          <cylinderGeometry args={[mm(1.3), mm(1.3), mm(24), 18]} />
        </mesh>
        <mesh position={[mm(18), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.silicaCoreGlass}>
          <cylinderGeometry args={[mm(0.45), mm(0.45), mm(12), 14]} />
        </mesh>
      </group>

      {/* SC/APC Pigtail right */}
      <group ref={rightFiberRef} position={[mm(24), 0, 0]}>
        <mesh position={[-mm(4), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.silicaCoreGlass}>
          <cylinderGeometry args={[mm(0.45), mm(0.45), mm(12), 14]} />
        </mesh>
        <mesh position={[mm(8), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.pvcJacketYellow}>
          <cylinderGeometry args={[mm(1.1), mm(1.1), mm(16), 18]} />
        </mesh>
        <group position={[mm(24), 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh geometry={geos.scPlug} material={mats.glossyBootGreen} castShadow />
          <mesh position={[0, 0, -mm(14)]} geometry={geos.ferrule} material={mats.zirconiaCeramic} />
        </group>
      </group>

      {/* Heat-shrink sleeve */}
      <mesh ref={sleeveRef} position={[-mm(28), 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.polycarbonateClear}>
        <cylinderGeometry args={[mm(1.8), mm(1.8), mm(22), 18]} />
      </mesh>
    </group>
  );
}

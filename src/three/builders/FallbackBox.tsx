import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { DimensionsMmSchema } from '../../data/schemas';
import type { z } from 'zod';
import { mm } from '../constants';
import { LabelBadge3D } from '../LabelBadge3D';
import { prefersReducedMotion } from '../glSupport';
import { getPbrMaterialLibrary } from '../materials/pbrLibrary';

interface FallbackBoxProps {
  dimensionsMm: z.infer<typeof DimensionsMmSchema>;
  label?: string;
  isLoadingSkeleton?: boolean;
}

export function FallbackBox({
  dimensionsMm,
  label = 'MISSING GLB · EXACT SCALE FALLBACK',
  isLoadingSkeleton = false,
}: FallbackBoxProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const skeletonMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const w = mm(dimensionsMm.width);
  const h = mm(dimensionsMm.height);
  const d = mm(dimensionsMm.depth);

  const boxGeometry = useMemo(() => new THREE.BoxGeometry(w, h, d), [w, h, d]);
  const edgesGeometry = useMemo(() => new THREE.EdgesGeometry(boxGeometry), [boxGeometry]);

  useFrame(({ clock }) => {
    if (!isLoadingSkeleton || !skeletonMatRef.current || reducedMotion) return;
    skeletonMatRef.current.opacity = 0.3 + Math.sin(clock.getElapsedTime() * 3.5) * 0.16;
  });

  return (
    <group name="fallback-box">
      <mesh geometry={boxGeometry} castShadow receiveShadow>
        {isLoadingSkeleton ? (
          <meshStandardMaterial
            ref={skeletonMatRef}
            color="#162844"
            transparent
            opacity={0.45}
            roughness={0.5}
            metalness={0.3}
          />
        ) : (
          <primitive object={mats.fallbackGhostChassis} attach="material" />
        )}
      </mesh>

      <lineSegments geometry={edgesGeometry}>
        <lineBasicMaterial color={isLoadingSkeleton ? '#22d3ee' : '#f59e0b'} />
      </lineSegments>

      {/* Corner mounting feet at exact bottom surface */}
      {!isLoadingSkeleton &&
        [
          [-w * 0.4, -h * 0.5 - mm(1.2), -d * 0.38],
          [w * 0.4, -h * 0.5 - mm(1.2), -d * 0.38],
          [-w * 0.4, -h * 0.5 - mm(1.2), d * 0.38],
          [w * 0.4, -h * 0.5 - mm(1.2), d * 0.38],
        ].map((pos, idx) => (
          <mesh
            key={idx}
            position={[pos[0], pos[1], pos[2]]}
            material={mats.rubberBoot}
            castShadow
          >
            <cylinderGeometry args={[mm(5), mm(5.5), mm(2.4), 16]} />
          </mesh>
        ))}

      <LabelBadge3D
        position={[0, h / 2 + 0.08, 0]}
        text={
          isLoadingSkeleton
            ? 'Loading 3D geometry...'
            : `${label} (${dimensionsMm.width} × ${dimensionsMm.height} × ${dimensionsMm.depth} mm)`
        }
        tone="amber"
        heightScale={0.03}
      />
    </group>
  );
}

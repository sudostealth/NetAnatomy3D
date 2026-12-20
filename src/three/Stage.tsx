import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { mm } from './constants';

interface StageProps {
  deviceHeightMm: number;
  maxExtentMm: number;
  lowQuality: boolean;
  blueprintMode?: boolean;
}

export function Stage({
  deviceHeightMm,
  maxExtentMm,
  lowQuality,
  blueprintMode = false,
}: StageProps) {
  const stageGroupRef = useRef<THREE.Group>(null);
  const floorY = -mm(deviceHeightMm / 2) - 0.025;
  const gridSpan = Math.max(2.4, mm(maxExtentMm) * 2.8);

  useFrame(({ camera }) => {
    if (!stageGroupRef.current) return;
    // Hide the floor disc and grid automatically when inspecting the underside / Bottom face
    stageGroupRef.current.visible = camera.position.y >= floorY + 0.005;
  });

  return (
    <group ref={stageGroupRef}>
      <mesh position={[0, floorY - 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={!blueprintMode}>
        <circleGeometry args={[gridSpan * 0.9, 48]} />
        <meshStandardMaterial
          color={blueprintMode ? '#061224' : '#0a0e14'}
          roughness={blueprintMode ? 0.95 : 0.94}
          metalness={blueprintMode ? 0.04 : 0.06}
          envMapIntensity={0.25}
        />
      </mesh>

      <gridHelper
        args={[
          gridSpan,
          blueprintMode ? 32 : 24,
          blueprintMode ? '#1d4ed8' : '#273548',
          blueprintMode ? '#0d2649' : '#17202c',
        ]}
        position={[0, floorY, 0]}
      />

      {!lowQuality && !blueprintMode && (
        <ContactShadows
          position={[0, floorY + 0.002, 0]}
          opacity={0.55}
          scale={gridSpan * 0.9}
          blur={2.1}
          far={mm(deviceHeightMm) * 2 + 0.5}
          resolution={256}
          color="#020408"
        />
      )}
    </group>
  );
}

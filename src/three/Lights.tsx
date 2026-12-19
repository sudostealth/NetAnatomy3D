import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface LightsProps {
  lowQuality: boolean;
  blueprintMode?: boolean;
  studioBoost?: boolean;
}

export function Lights({
  lowQuality,
  blueprintMode = false,
  studioBoost = false,
}: LightsProps) {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = blueprintMode ? 0.25 : studioBoost ? 1.05 : 0.85;
    invalidate();

    return () => {
      scene.environment = null;
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
    };
  }, [blueprintMode, gl, invalidate, scene, studioBoost]);

  return (
    <>
      <hemisphereLight
        args={[
          blueprintMode ? '#dbeafe' : '#c7ddf7',
          '#1b222c',
          blueprintMode ? 0.85 : studioBoost ? 0.65 : 0.55,
        ]}
      />
      <directionalLight
        position={[2.4, 3.2, 2.8]}
        intensity={blueprintMode ? 1.15 : studioBoost ? 2.0 : 1.75}
        color={blueprintMode ? '#e0f2fe' : '#fff7ed'}
        castShadow={!lowQuality && !blueprintMode}
        shadow-mapSize-width={lowQuality ? 512 : 1024}
        shadow-mapSize-height={lowQuality ? 512 : 1024}
        shadow-camera-near={0.2}
        shadow-camera-far={12}
        shadow-camera-left={-2.5}
        shadow-camera-right={2.5}
        shadow-camera-top={2.5}
        shadow-camera-bottom={-2.5}
        shadow-bias={-0.0005}
        shadow-normalBias={0.015}
      />
      <directionalLight
        position={[-2.6, 1.4, 1.2]}
        intensity={studioBoost ? 0.85 : 0.65}
        color="#8ab8f2"
      />
      <directionalLight
        position={[0.4, 2.2, -3.0]}
        intensity={studioBoost ? 1.15 : 0.95}
        color="#dceaff"
      />
      <directionalLight
        position={[0.2, -2.8, 0.5]}
        intensity={studioBoost ? 0.8 : 0.72}
        color="#cfe2ff"
      />
    </>
  );
}

import { useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import type { LightingPreset } from '../store/useAppStore';
import { useSceneTheme } from './useSceneTheme';

interface LightsProps {
  lowQuality: boolean;
  blueprintMode?: boolean;
  studioBoost?: boolean;
  preset?: LightingPreset;
  maxExtentMm?: number;
}

const PRESET_RIG: Record<
  LightingPreset,
  {
    env: number;
    hemi: number;
    key: number;
    keyColor: string;
    fill: number;
    fillColor: string;
    rim: number;
    rimColor: string;
    bounce: number;
  }
> = {
  studio: {
    env: 0.48,
    hemi: 0.28,
    key: 1.32,
    keyColor: '#fff5ea',
    fill: 0.42,
    fillColor: '#90bcf0',
    rim: 0.56,
    rimColor: '#cfe2ff',
    bounce: 0.18,
  },
  dark: {
    env: 0.28,
    hemi: 0.16,
    key: 0.92,
    keyColor: '#e9f1ff',
    fill: 0.34,
    fillColor: '#6da2e8',
    rim: 0.68,
    rimColor: '#9dd5ff',
    bounce: 0.12,
  },
  bright: {
    env: 0.62,
    hemi: 0.36,
    key: 1.52,
    keyColor: '#fff9f0',
    fill: 0.54,
    fillColor: '#a8cdf7',
    rim: 0.62,
    rimColor: '#dceaff',
    bounce: 0.22,
  },
};

export function Lights({
  lowQuality,
  blueprintMode = false,
  studioBoost = false,
  preset = 'studio',
  maxExtentMm = 450,
}: LightsProps) {
  const { gl, scene, invalidate } = useThree();
  const sceneTheme = useSceneTheme();
  const rig = PRESET_RIG[preset] ?? PRESET_RIG.studio;
  const boost = studioBoost ? 1.12 : 1;
  const shadowScale = Math.max(1, maxExtentMm / 500);
  const envScale = sceneTheme.isLight ? 0.88 : 1;

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = blueprintMode
      ? sceneTheme.isLight ? 0.34 : 0.22
      : rig.env * boost * envScale;
    invalidate();

    return () => {
      scene.environment = null;
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
    };
  }, [blueprintMode, boost, envScale, gl, invalidate, rig.env, scene, sceneTheme.isLight]);

  return (
    <>
      <hemisphereLight
        args={[
          blueprintMode ? '#dbeafe' : sceneTheme.isLight ? '#ffffff' : '#bdd4f0',
          sceneTheme.isLight ? '#94a3b8' : '#11161f',
          blueprintMode
            ? sceneTheme.isLight ? 0.92 : 0.68
            : rig.hemi * boost * (sceneTheme.isLight ? 1.6 : 1),
        ]}
      />
      <directionalLight
        position={[2.4 * shadowScale, 3.2 * shadowScale, 2.8 * shadowScale]}
        intensity={blueprintMode ? 0.95 : rig.key * boost}
        color={blueprintMode ? '#e0f2fe' : rig.keyColor}
        castShadow={!lowQuality && !blueprintMode}
        shadow-mapSize-width={lowQuality ? 512 : 1024}
        shadow-mapSize-height={lowQuality ? 512 : 1024}
        shadow-camera-near={0.2}
        shadow-camera-far={12 * shadowScale}
        shadow-camera-left={-2.5 * shadowScale}
        shadow-camera-right={2.5 * shadowScale}
        shadow-camera-top={2.5 * shadowScale}
        shadow-camera-bottom={-2.5 * shadowScale}
        shadow-bias={-0.0005}
        shadow-normalBias={0.015 * shadowScale}
      />
      <directionalLight
        position={[-2.6, 1.4, 1.2]}
        intensity={blueprintMode ? 0.42 : rig.fill * boost}
        color={rig.fillColor}
      />
      <directionalLight
        position={[0.4, 2.2, -3.0]}
        intensity={blueprintMode ? 0.55 : rig.rim * boost}
        color={rig.rimColor}
      />
      <directionalLight
        position={[0.2, -2.8, 0.5]}
        intensity={blueprintMode ? 0.25 : rig.bounce * boost}
        color="#8eb0db"
      />
    </>
  );
}

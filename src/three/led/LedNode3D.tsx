import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { evaluateLedState } from './LedController';
import { getLedFaceplateBleedTexture, getLedHaloTexture } from './haloTexture';
import {
  LED_COLOR_HEX,
  LED_LENS_OFF_HEX,
  type LedBehaviorSpec,
  type LedScenarioId,
  type LedSizeBoost,
} from './types';

interface LedNode3DProps {
  id: string;
  position: [number, number, number];
  radiusMm: number;
  spec: LedBehaviorSpec;
  scenario: LedScenarioId;
  scenarioStartMs: number;
  trafficLoad: number;
  sizeBoost: LedSizeBoost;
  roleIndex: number;
  hovered?: boolean;
  lowQuality?: boolean;
  enableRealLight?: boolean;
  paused?: boolean;
}

const _worldPos = new THREE.Vector3();
const _tempColor = new THREE.Color();

/**
 * Physical LED assembly:
 * - Translucent physical dome lens (never disappears when off)
 * - Bright HDR inner emissive core (toneMapped: false, intensity 3.2–6.0)
 * - Distance-scaled additive glow halo sprite (visible even when zoomed out)
 * - Soft faceplate light-bleed decal + optional pooled point light (<= 8 total)
 */
export function LedNode3D({
  id,
  position,
  radiusMm,
  spec,
  scenario,
  scenarioStartMs,
  trafficLoad,
  sizeBoost,
  roleIndex,
  hovered = false,
  lowQuality = false,
  enableRealLight = false,
  paused = false,
}: LedNode3DProps) {
  const { camera, invalidate } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const coreMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const lensMatRef = useRef<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial | null>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const haloMatRef = useRef<THREE.SpriteMaterial | null>(null);
  const bleedMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const lightRef = useRef<THREE.PointLight | null>(null);
  const lastUpdateRef = useRef(0);

  const haloTex = useMemo(() => getLedHaloTexture(), []);
  const bleedTex = useMemo(() => getLedFaceplateBleedTexture(), []);

  const seed = useMemo(() => {
    let h = 1;
    for (let i = 0; i < id.length; i++) {
      h = (h * 31 + id.charCodeAt(i)) | 0;
    }
    return Math.abs(h) + 1;
  }, [id]);

  // Base physical radius (mm -> scene units 0.01) boosted cleanly by toggle
  const r = Math.max(0.011, radiusMm * 0.01) * sizeBoost;

  const coreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(LED_COLOR_HEX[spec.color]),
        toneMapped: false,
      }),
    [spec.color],
  );

  const lensMat = useMemo(() => {
    if (lowQuality) {
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color(LED_LENS_OFF_HEX[spec.color]),
        emissive: new THREE.Color(LED_COLOR_HEX[spec.color]),
        emissiveIntensity: 2.2,
        roughness: 0.25,
        metalness: 0.05,
        toneMapped: false,
      });
    }
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(LED_LENS_OFF_HEX[spec.color]),
      emissive: new THREE.Color(LED_COLOR_HEX[spec.color]),
      emissiveIntensity: 1.5,
      roughness: 0.14,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      toneMapped: false,
    });
  }, [lowQuality, spec.color]);

  const haloMat = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: haloTex,
        color: new THREE.Color(LED_COLOR_HEX[spec.color]),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        toneMapped: false,
      }),
    [haloTex, spec.color],
  );

  const bleedMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: bleedTex,
        color: new THREE.Color(LED_COLOR_HEX[spec.color]),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        toneMapped: false,
      }),
    [bleedTex, spec.color],
  );

  useEffect(() => {
    coreMatRef.current = coreMat;
    lensMatRef.current = lensMat;
    haloMatRef.current = haloMat;
    bleedMatRef.current = bleedMat;
    return () => {
      coreMat.dispose();
      lensMat.dispose();
      haloMat.dispose();
      bleedMat.dispose();
    };
  }, [bleedMat, coreMat, haloMat, lensMat]);

  useFrame(() => {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // Throttle slightly in Low Quality / software GL to protect FPS while keeping blinks accurate
    const minInterval = lowQuality ? 32 : 0;
    if (paused && nowMs - lastUpdateRef.current < 250) return;
    if (minInterval > 0 && nowMs - lastUpdateRef.current < minInterval) return;
    lastUpdateRef.current = nowMs;

    const evalState = evaluateLedState(spec, nowMs, scenario, scenarioStartMs, {
      seed,
      trafficLoad,
      hovered,
      roleIndex,
    });

    _tempColor.set(evalState.hex);
    const active = evalState.on && evalState.intensity > 0.02;

    if (coreMatRef.current) {
      if (active) {
        const hdrScale = lowQuality ? 1.35 : Math.min(4.8, evalState.emissiveIntensity * 0.82);
        coreMatRef.current.color.copy(_tempColor).multiplyScalar(hdrScale);
      } else {
        coreMatRef.current.color.set(LED_LENS_OFF_HEX[evalState.color]);
      }
    }

    if (lensMatRef.current) {
      if (active) {
        lensMatRef.current.color.copy(_tempColor);
        lensMatRef.current.emissive.copy(_tempColor);
        lensMatRef.current.emissiveIntensity = lowQuality
          ? 2.2 * evalState.intensity
          : evalState.emissiveIntensity;
        if (!lowQuality) {
          (lensMatRef.current as THREE.MeshPhysicalMaterial).opacity = 0.72 + evalState.intensity * 0.24;
        }
      } else {
        // Dim dark tinted lens when off — never invisible
        lensMatRef.current.color.set(LED_LENS_OFF_HEX[evalState.color]);
        lensMatRef.current.emissive.set('#000000');
        lensMatRef.current.emissiveIntensity = 0;
        if (!lowQuality) {
          (lensMatRef.current as THREE.MeshPhysicalMaterial).opacity = 0.94;
        }
      }
    }

    if (haloRef.current && haloMatRef.current && groupRef.current) {
      if (active) {
        groupRef.current.getWorldPosition(_worldPos);
        const dist = camera.position.distanceTo(_worldPos);
        // Accurate mm scale close up, distance-scaled minimum glow far away so LEDs always read clearly
        const minVisibleHalo = dist * (hovered ? 0.036 : 0.026) * sizeBoost;
        const physicalHalo = r * (hovered ? 6.8 : 5.4);
        const haloScale = Math.max(physicalHalo, Math.min(0.45 * sizeBoost, minVisibleHalo));
        haloRef.current.scale.set(haloScale, haloScale, 1);
        haloMatRef.current.color.copy(_tempColor);
        haloMatRef.current.opacity =
          (lowQuality ? 0.62 : 0.82) * evalState.intensity * (hovered ? 1.15 : 1);
        haloRef.current.visible = true;
      } else {
        haloRef.current.visible = false;
      }
    }

    if (bleedMatRef.current) {
      if (active) {
        bleedMatRef.current.color.copy(_tempColor);
        bleedMatRef.current.opacity = (hovered ? 0.72 : 0.44) * evalState.intensity;
      } else {
        bleedMatRef.current.opacity = 0;
      }
    }

    if (lightRef.current) {
      lightRef.current.color.copy(_tempColor);
      lightRef.current.intensity = active ? 0.14 * evalState.intensity * (hovered ? 1.6 : 1) : 0;
    }

    if (!paused) {
      const animated =
        spec.pattern === 'slow' ||
        spec.pattern === 'fast' ||
        spec.pattern === 'double-flash' ||
        spec.pattern === 'breathing' ||
        spec.pattern === 'random' ||
        scenario === 'booting';
      if (animated) invalidate();
    }
  });

  return (
    <group ref={groupRef} position={position} name={`led-node-${id}`}>
      {/* Dark recessed collar ring so OFF lens reads cleanly */}
      <mesh position={[0, 0, -0.002]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[r * 1.18, r * 1.24, 0.006, 14]} />
        <meshStandardMaterial color="#0b0f17" roughness={0.65} metalness={0.25} />
      </mesh>

      {/* Inner bright emissive core */}
      <mesh position={[0, 0, r * 0.25]} material={coreMat}>
        <sphereGeometry args={[r * 0.62, 12, 10]} />
      </mesh>

      {/* Translucent outer dome lens */}
      <mesh position={[0, 0, r * 0.12]} scale={[1, 1, 0.85]} material={lensMat}>
        <sphereGeometry args={[r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
      </mesh>

      {/* Soft faceplate light-bleed decal (faked bounce light — zero real GPU lights) */}
      <mesh position={[0, 0, 0.002]} material={bleedMat}>
        <planeGeometry args={[r * 9.5, r * 9.5]} />
      </mesh>

      {/* Distance-scaled additive glow halo sprite */}
      <sprite ref={haloRef} position={[0, 0, r * 0.8]} material={haloMat} />

      {/* Highlight ring when hovered in legend or 3D */}
      {hovered && (
        <mesh position={[0, 0, 0.004]}>
          <ringGeometry args={[r * 1.7, r * 2.15, 24]} />
          <meshBasicMaterial color="#22d3ee" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Optional pooled real light (strictly capped <= 8 total in builder) */}
      {enableRealLight && !lowQuality && (
        <pointLight
          ref={lightRef}
          position={[0, 0, r * 2.6]}
          distance={0.42}
          decay={2}
          intensity={0.12}
          color={LED_COLOR_HEX[spec.color]}
        />
      )}
    </group>
  );
}

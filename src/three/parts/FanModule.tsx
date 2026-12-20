import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { getPbrMaterialLibrary } from '../materials/pbrLibrary';
import type { LedRuntimeState } from './types';

interface FanModuleProps {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  ledState: LedRuntimeState;
  isHighlighted: boolean;
  paused?: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

const BLADE_ANGLES = Array.from({ length: 7 }, (_, i) => (i * Math.PI * 2) / 7);

export function FanModule({
  parsed,
  position,
  rotation,
  ledState,
  isHighlighted,
  paused = false,
  onSelect,
  onHover,
  onMeasureClick,
}: FanModuleProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const { invalidate } = useThree();
  const rotorRef = useRef<THREE.Group>(null);

  const diameterMm = Math.min(parsed.element.size.widthMM, parsed.element.size.heightMM);
  const outerW = mm(parsed.element.size.widthMM);
  const outerH = mm(parsed.element.size.heightMM);
  const radius = mm(diameterMm * 0.44);

  const spinSpeed = !ledState.powerOn || paused
    ? 0
    : ledState.scenario === 'overheat' || ledState.scenario === 'los' || ledState.scenario === 'rogue-onu'
      ? 14.5 // high thermal/alarm RPM
      : ledState.scenario === 'high-traffic'
        ? 9.2
        : 6.2; // normal cooling RPM

  useFrame((_, delta) => {
    if (!rotorRef.current || spinSpeed <= 0) return;
    rotorRef.current.rotation.z -= delta * spinSpeed;
    invalidate();
  });

  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(e) => {
        if (onMeasureClick) {
          onMeasureClick(e);
          return;
        }
        e.stopPropagation();
        onSelect(parsed.linkedId);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        onHover(parsed.linkedId);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHover(null);
      }}
    >
      {/* Hot-swap fan carrier frame */}
      <Select enabled={isHighlighted}>
        <mesh position={[0, 0, -mm(0.8)]} material={mats.slatePowderCoat} castShadow>
          <boxGeometry args={[outerW * 1.04, outerH * 1.04, mm(2.4)]} />
        </mesh>
      </Select>

      {/* Deep intake bore */}
      <mesh position={[0, 0, -mm(0.2)]} rotation={[Math.PI / 2, 0, 0]} material={mats.cavityDark}>
        <cylinderGeometry args={[radius * 1.02, radius * 1.02, mm(2.8), 24]} />
      </mesh>

      {/* Spinning PBT rotor hub + 7 curved blades */}
      <group ref={rotorRef} position={[0, 0, mm(0.4)]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.darkAbsMatte}>
          <cylinderGeometry args={[radius * 0.34, radius * 0.34, mm(2.0), 16]} />
        </mesh>
        {BLADE_ANGLES.map((angle, idx) => (
          <mesh
            key={idx}
            position={[Math.cos(angle) * radius * 0.56, Math.sin(angle) * radius * 0.56, 0]}
            rotation={[0.38, 0, angle]}
            material={mats.darkAbsMatte}
          >
            <boxGeometry args={[radius * 0.62, radius * 0.22, mm(0.75)]} />
          </mesh>
        ))}
      </group>

      {/* Stamped concentric wire finger guard */}
      {[0.46, 0.72, 0.96].map((ringScale, idx) => (
        <mesh key={idx} position={[0, 0, mm(1.55)]} material={mats.nickelPlated}>
          <torusGeometry args={[radius * ringScale, mm(0.38), 8, 28]} />
        </mesh>
      ))}
      {[0, Math.PI / 2].map((rotZ, idx) => (
        <mesh
          key={`strut-${idx}`}
          position={[0, 0, mm(1.55)]}
          rotation={[0, 0, rotZ]}
          material={mats.nickelPlated}
        >
          <boxGeometry args={[radius * 1.98, mm(0.65), mm(0.5)]} />
        </mesh>
      ))}
    </group>
  );
}

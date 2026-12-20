import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { HARDWARE_STANDARDS_MM, mm } from '../constants';
import { getLedMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';
import type { LedRuntimeState } from './types';

export interface Rj45PortPlacement {
  key: string;
  parsed: ParsedReferenceElement;
  instanceIndex: number;
  position: [number, number, number];
  rotation: [number, number, number];
  cellWidthMM: number;
  cellHeightMM: number;
  isHighlighted: boolean;
}

interface Rj45JackProps {
  placement: Rj45PortPlacement;
  ledState: LedRuntimeState;
  lowQuality: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

const PIN_INDEXES_8 = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5];
const PIN_INDEXES_6 = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5];

export function RJ45Jack({
  placement,
  ledState,
  lowQuality,
  onSelect,
  onHover,
  onMeasureClick,
}: Rj45JackProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const { parsed, position, rotation, cellWidthMM, cellHeightMM, isHighlighted } = placement;
  const isConsole = parsed.subtype === 'console-rj45';
  const isRj11 = parsed.subtype === 'pots-rj11';

  const outerW = mm(Math.min(cellWidthMM, isRj11 ? 10.2 : HARDWARE_STANDARDS_MM.RJ45_WIDTH + 1.8));
  const outerH = mm(Math.min(cellHeightMM, isRj11 ? 10.6 : HARDWARE_STANDARDS_MM.RJ45_HEIGHT + 1.6));
  const cavW = outerW * 0.8;
  const cavH = outerH * 0.72;
  const pins = isRj11 ? PIN_INDEXES_6 : PIN_INDEXES_8;

  const isLinkDown = ledState.scenario === 'los' || ledState.scenario === 'link-down';
  const is100M = ledState.scenario === '100m-negotiation';
  const linkColor: 'green' | 'amber' = is100M || ledState.scenario === 'link-flapping' ? 'amber' : 'green';
  const linkOn = !isConsole && !isRj11 && ledState.powerOn && !isLinkDown;
  const actOn =
    !isConsole &&
    !isRj11 &&
    ledState.powerOn &&
    !isLinkDown &&
    ledState.scenario !== 'psu-fail';

  const shieldMat = useMemo(() => {
    if (isConsole) {
      return new THREE.MeshStandardMaterial({
        color: '#0284c7',
        metalness: 0.72,
        roughness: 0.3,
      });
    }
    return mats.nickelPlated;
  }, [isConsole, mats.nickelPlated]);

  const highlightShieldMat = useMemo(() => {
    if (!(lowQuality && isHighlighted)) return shieldMat;
    return new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.75,
      metalness: 0.65,
      roughness: 0.25,
    });
  }, [isHighlighted, lowQuality, shieldMat]);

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
      <Select enabled={isHighlighted}>
        <mesh position={[0, 0, -mm(0.8)]} material={highlightShieldMat} castShadow>
          <boxGeometry args={[outerW, outerH, mm(3.2)]} />
        </mesh>
      </Select>

      {/* Deep polycarbonate jack cavity + trapezoidal latch shelf */}
      <mesh position={[0, -outerH * 0.04, mm(0.2)]} material={mats.cavityDark}>
        <boxGeometry args={[cavW, cavH, mm(2.4)]} />
      </mesh>
      <mesh position={[0, cavH * 0.42, mm(0.3)]} material={mats.absPlasticMatte}>
        <boxGeometry args={[cavW * 0.42, cavH * 0.24, mm(2.0)]} />
      </mesh>

      {/* Plastic tongue / contact guide */}
      <mesh position={[0, -cavH * 0.28, mm(0.35)]} material={mats.absPlasticGlossy}>
        <boxGeometry args={[cavW * 0.78, cavH * 0.16, mm(1.8)]} />
      </mesh>

      {/* 8 gold-plated angled contacts (6 for RJ11) */}
      {pins.map((p, idx) => (
        <mesh
          key={idx}
          position={[p * mm(isRj11 ? 0.92 : 0.96), -cavH * 0.2, mm(0.8)]}
          rotation={[0.35, 0, 0]}
          material={mats.goldPlatedContact}
        >
          <boxGeometry args={[mm(0.42), cavH * 0.44, mm(0.4)]} />
        </mesh>
      ))}

      {/* Integrated Link (green) & Activity (amber) LED windows */}
      {!isConsole && !isRj11 && (
        <>
          <mesh
            position={[-outerW * 0.34, outerH * 0.36, mm(0.95)]}
            material={getLedMaterial(linkColor, linkOn)}
          >
            <boxGeometry args={[outerW * 0.19, outerH * 0.14, mm(0.7)]} />
          </mesh>
          <mesh
            position={[outerW * 0.34, outerH * 0.36, mm(0.95)]}
            material={getLedMaterial('amber', actOn)}
          >
            <boxGeometry args={[outerW * 0.19, outerH * 0.14, mm(0.7)]} />
          </mesh>
        </>
      )}

      {/* Magnetics / Bob Smith termination transformer block behind rear face (visible in X-Ray/Explode) */}
      <mesh position={[0, 0, -mm(7.5)]} material={mats.absPlasticMatte}>
        <boxGeometry args={[outerW * 0.9, outerH * 0.85, mm(9)]} />
      </mesh>
    </group>
  );
}

const TEMP_OBJ = new THREE.Object3D();
const TEMP_QUAT = new THREE.Quaternion();
const TEMP_EULER = new THREE.Euler();

/**
 * Instanced batch renderer for dense RJ45 switch/router arrays (e.g. 24-port CRS326/C2960X/S5720)
 */
export function RJ45JackBank({
  placements,
  ledState,
  lowQuality,
  onSelect,
  onHover,
  onMeasureClick,
}: {
  placements: Rj45PortPlacement[];
  ledState: LedRuntimeState;
  lowQuality: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const shieldRef = useRef<THREE.InstancedMesh>(null);
  const cavityRef = useRef<THREE.InstancedMesh>(null);
  const pinsRef = useRef<THREE.InstancedMesh>(null);
  const ledLeftRef = useRef<THREE.InstancedMesh>(null);
  const ledRightRef = useRef<THREE.InstancedMesh>(null);

  const linkOn = ledState.powerOn && ledState.scenario !== 'los' && ledState.scenario !== 'link-down';
  const actOn =
    ledState.powerOn &&
    (ledState.scenario === 'normal' ||
      ledState.scenario === 'link-flapping' ||
      ledState.scenario === 'high-traffic' ||
      ledState.scenario === '100m-negotiation');
  const linkColor =
    ledState.scenario === '100m-negotiation' || ledState.scenario === 'link-flapping'
      ? 'amber'
      : 'green';

  useLayoutEffect(() => {
    if (
      !shieldRef.current ||
      !cavityRef.current ||
      !pinsRef.current ||
      !ledLeftRef.current ||
      !ledRightRef.current
    ) {
      return;
    }

    placements.forEach((p, idx) => {
      const ow = mm(Math.min(p.cellWidthMM, HARDWARE_STANDARDS_MM.RJ45_WIDTH + 1.2));
      const oh = mm(Math.min(p.cellHeightMM, HARDWARE_STANDARDS_MM.RJ45_HEIGHT + 1.2));

      TEMP_EULER.set(...p.rotation);
      TEMP_QUAT.setFromEuler(TEMP_EULER);

      // Shield
      const sOff = new THREE.Vector3(0, 0, -mm(0.8)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + sOff.x, p.position[1] + sOff.y, p.position[2] + sOff.z);
      TEMP_OBJ.quaternion.copy(TEMP_QUAT);
      TEMP_OBJ.scale.set(ow, oh, mm(3.0));
      TEMP_OBJ.updateMatrix();
      shieldRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);

      // Cavity
      const cOff = new THREE.Vector3(0, -oh * 0.04, mm(0.25)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + cOff.x, p.position[1] + cOff.y, p.position[2] + cOff.z);
      TEMP_OBJ.scale.set(ow * 0.78, oh * 0.7, mm(2.2));
      TEMP_OBJ.updateMatrix();
      cavityRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);

      // Integrated gold contact strip (8 pins packed)
      const pOff = new THREE.Vector3(0, -oh * 0.2, mm(0.7)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + pOff.x, p.position[1] + pOff.y, p.position[2] + pOff.z);
      TEMP_OBJ.scale.set(ow * 0.58, oh * 0.24, mm(0.8));
      TEMP_OBJ.updateMatrix();
      pinsRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);

      // Link LED
      const llOff = new THREE.Vector3(-ow * 0.33, oh * 0.35, mm(0.95)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + llOff.x, p.position[1] + llOff.y, p.position[2] + llOff.z);
      TEMP_OBJ.scale.set(ow * 0.16, oh * 0.12, mm(0.6));
      TEMP_OBJ.updateMatrix();
      ledLeftRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);

      // Act LED
      const lrOff = new THREE.Vector3(ow * 0.33, oh * 0.35, mm(0.95)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + lrOff.x, p.position[1] + lrOff.y, p.position[2] + lrOff.z);
      TEMP_OBJ.scale.set(ow * 0.16, oh * 0.12, mm(0.6));
      TEMP_OBJ.updateMatrix();
      ledRightRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);
    });

    shieldRef.current.instanceMatrix.needsUpdate = true;
    cavityRef.current.instanceMatrix.needsUpdate = true;
    pinsRef.current.instanceMatrix.needsUpdate = true;
    ledLeftRef.current.instanceMatrix.needsUpdate = true;
    ledRightRef.current.instanceMatrix.needsUpdate = true;
  }, [placements]);

  if (placements.length === 0) return null;

  const highlightedOnes = placements.filter((p) => p.isHighlighted);

  return (
    <group name="rj45-instanced-bank">
      <instancedMesh
        ref={shieldRef}
        args={[undefined, undefined, placements.length]}
        material={mats.nickelPlated}
        castShadow
        onClick={(e) => {
          if (onMeasureClick) {
            onMeasureClick(e);
            return;
          }
          e.stopPropagation();
          const idx = e.instanceId ?? 0;
          const target = placements[idx];
          if (target) onSelect(target.parsed.linkedId);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          const idx = e.instanceId ?? 0;
          const target = placements[idx];
          if (target) {
            document.body.style.cursor = 'pointer';
            onHover(target.parsed.linkedId);
          }
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHover(null);
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={cavityRef}
        args={[undefined, undefined, placements.length]}
        material={mats.cavityDark}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={pinsRef}
        args={[undefined, undefined, placements.length]}
        material={mats.goldPlatedContact}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={ledLeftRef}
        args={[undefined, undefined, placements.length]}
        material={getLedMaterial(linkColor, linkOn)}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      <instancedMesh
        ref={ledRightRef}
        args={[undefined, undefined, placements.length]}
        material={getLedMaterial('amber', actOn)}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>

      {/* Selected / Hovered Outline highlight overlay */}
      {highlightedOnes.map((p) => (
        <RJ45Jack
          key={`hl-${p.key}`}
          placement={p}
          ledState={ledState}
          lowQuality={lowQuality}
          onSelect={onSelect}
          onHover={onHover}
          onMeasureClick={onMeasureClick}
        />
      ))}
    </group>
  );
}

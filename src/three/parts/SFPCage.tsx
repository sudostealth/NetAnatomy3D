import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { HARDWARE_STANDARDS_MM, mm } from '../constants';
import { getPbrMaterialLibrary } from '../materials/pbrLibrary';

export interface SfpCagePlacement {
  key: string;
  parsed: ParsedReferenceElement;
  instanceIndex: number;
  position: [number, number, number];
  rotation: [number, number, number];
  cellWidthMM: number;
  cellHeightMM: number;
  hasInsertedModule: boolean;
  isHighlighted: boolean;
}

interface SFPCageProps {
  placement: SfpCagePlacement;
  lowQuality: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

function bailColorForSubtype(subtype: ParsedReferenceElement['subtype']): string {
  switch (subtype) {
    case 'sfp28':
      return '#8b5cf6'; // violet 25G
    case 'qsfpPlus':
      return '#ea580c'; // orange 40G
    case 'pon-sc':
      return '#eab308'; // yellow/gold GPON/EPON OLT SFP
    case 'sfpPlus':
      return '#06b6d4'; // cyan 10G LR/SR
    default:
      return '#2563eb'; // blue 1G LX/SM
  }
}

export function SFPCage({
  placement,
  lowQuality,
  onSelect,
  onHover,
  onMeasureClick,
}: SFPCageProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const { parsed, position, rotation, cellWidthMM, cellHeightMM, hasInsertedModule, isHighlighted } =
    placement;

  const isQsfp = parsed.subtype === 'qsfpPlus';
  const isPon = parsed.subtype === 'pon-sc';
  const cageW = mm(
    Math.min(cellWidthMM, isQsfp ? 18.8 : HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH + 1.2),
  );
  const cageH = mm(Math.min(cellHeightMM, HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT + 1.2));
  const bailHex = bailColorForSubtype(parsed.subtype);

  const highlightMat = useMemo(() => {
    if (!(lowQuality && isHighlighted)) return mats.nickelPlated;
    return new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0284c7',
      emissiveIntensity: 0.72,
      metalness: 0.68,
      roughness: 0.25,
    });
  }, [isHighlighted, lowQuality, mats.nickelPlated]);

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
      {/* Outer stamped nickel cage + EMI spring fingers collar */}
      <Select enabled={isHighlighted}>
        <mesh position={[0, 0, -mm(3.6)]} material={highlightMat} castShadow>
          <boxGeometry args={[cageW, cageH, mm(10.5)]} />
        </mesh>
      </Select>

      {/* Spring-finger EMI collar rim */}
      {[-0.36, 0, 0.36].map((fx, i) => (
        <mesh
          key={`sf-top-${i}`}
          position={[cageW * fx, cageH * 0.48, mm(1.3)]}
          material={mats.brushedAluminium}
        >
          <boxGeometry args={[cageW * 0.16, mm(0.6), mm(1.5)]} />
        </mesh>
      ))}

      {/* Dark interior recess */}
      <mesh position={[0, 0, -mm(0.5)]} material={mats.cavityDark}>
        <boxGeometry args={[cageW * 0.85, cageH * 0.78, mm(6.2)]} />
      </mesh>

      {hasInsertedModule ? (
        /* Inserted SFP/SFP+/SFP28/PON transceiver nose with bail latch */
        <group position={[0, 0, mm(2.6)]}>
          <mesh material={mats.brushedAluminium} castShadow>
            <boxGeometry args={[cageW * 0.84, cageH * 0.76, mm(7.2)]} />
          </mesh>
          {/* Color-coded bail latch */}
          <mesh position={[0, -cageH * 0.34, mm(4.0)]}>
            <boxGeometry args={[cageW * 0.76, mm(1.4), mm(2.0)]} />
            <meshStandardMaterial color={bailHex} roughness={0.35} metalness={0.15} />
          </mesh>
          {isPon ? (
            /* Simplex SC/UPC or SC/APC bore on OLT PON SFP module */
            <group position={[0, mm(0.4), mm(3.3)]}>
              <mesh material={mats.lcBlueHousing}>
                <boxGeometry args={[mm(7.2), mm(5.6), mm(1.4)]} />
              </mesh>
              <mesh
                position={[0, 0, mm(0.4)]}
                rotation={[Math.PI / 2, 0, 0]}
                material={mats.zirconiaFerruleWhite}
              >
                <cylinderGeometry args={[mm(1.25), mm(1.25), mm(1.6), 12]} />
              </mesh>
            </group>
          ) : (
            /* Twin LC duplex optical receptacles (6.25 mm pitch) */
            [-mm(2.8), mm(2.8)].map((lx, idx) => (
              <group key={idx} position={[lx, mm(0.4), mm(3.3)]}>
                <mesh material={mats.cavityDark}>
                  <boxGeometry args={[mm(4.2), mm(4.2), mm(1.5)]} />
                </mesh>
                <mesh
                  position={[0, 0, mm(0.35)]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={mats.zirconiaFerruleWhite}
                >
                  <cylinderGeometry args={[mm(0.625), mm(0.625), mm(1.5), 12]} />
                </mesh>
              </group>
            ))
          )}
        </group>
      ) : (
        /* Dark rubber/silicone dust plug in unused SFP cage */
        <group position={[0, 0, mm(1.2)]}>
          <mesh material={mats.rubberBoot}>
            <boxGeometry args={[cageW * 0.78, cageH * 0.68, mm(3.2)]} />
          </mesh>
          {/* Pull tab */}
          <mesh position={[0, 0, mm(2.1)]} material={mats.rubberBoot}>
            <boxGeometry args={[cageW * 0.24, cageH * 0.42, mm(1.8)]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

const TEMP_OBJ = new THREE.Object3D();
const TEMP_QUAT = new THREE.Quaternion();
const TEMP_EULER = new THREE.Euler();

/**
 * Instanced batch renderer for dense SFP/SFP+/PON cage banks (e.g. 12 SFP+ on CCR2004, 16 PON on OLT)
 */
export function SFPCageBank({
  placements,
  lowQuality,
  onSelect,
  onHover,
  onMeasureClick,
}: {
  placements: SfpCagePlacement[];
  lowQuality: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const cageRef = useRef<THREE.InstancedMesh>(null);
  const cavityRef = useRef<THREE.InstancedMesh>(null);
  const plugRef = useRef<THREE.InstancedMesh>(null);
  const bailRef = useRef<THREE.InstancedMesh>(null);

  const inserted = useMemo(() => placements.filter((p) => p.hasInsertedModule), [placements]);
  const dustPlugged = useMemo(() => placements.filter((p) => !p.hasInsertedModule), [placements]);

  useLayoutEffect(() => {
    if (!cageRef.current || !cavityRef.current) return;

    placements.forEach((p, idx) => {
      const cw = mm(
        Math.min(p.cellWidthMM, p.parsed.subtype === 'qsfpPlus' ? 18.8 : HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH + 1.2),
      );
      const ch = mm(Math.min(p.cellHeightMM, HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT + 1.2));

      TEMP_EULER.set(...p.rotation);
      TEMP_QUAT.setFromEuler(TEMP_EULER);

      const cageOff = new THREE.Vector3(0, 0, -mm(3.2)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + cageOff.x, p.position[1] + cageOff.y, p.position[2] + cageOff.z);
      TEMP_OBJ.quaternion.copy(TEMP_QUAT);
      TEMP_OBJ.scale.set(cw, ch, mm(9.5));
      TEMP_OBJ.updateMatrix();
      cageRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);

      const cavOff = new THREE.Vector3(0, 0, -mm(0.2)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + cavOff.x, p.position[1] + cavOff.y, p.position[2] + cavOff.z);
      TEMP_OBJ.scale.set(cw * 0.84, ch * 0.78, mm(5.6));
      TEMP_OBJ.updateMatrix();
      cavityRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);
    });
    cageRef.current.instanceMatrix.needsUpdate = true;
    cavityRef.current.instanceMatrix.needsUpdate = true;
  }, [placements]);

  useLayoutEffect(() => {
    if (!plugRef.current) return;
    dustPlugged.forEach((p, idx) => {
      const cw = mm(Math.min(p.cellWidthMM, HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH + 1.0));
      const ch = mm(Math.min(p.cellHeightMM, HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT + 1.0));
      TEMP_EULER.set(...p.rotation);
      TEMP_QUAT.setFromEuler(TEMP_EULER);
      const off = new THREE.Vector3(0, 0, mm(1.4)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + off.x, p.position[1] + off.y, p.position[2] + off.z);
      TEMP_OBJ.quaternion.copy(TEMP_QUAT);
      TEMP_OBJ.scale.set(cw * 0.76, ch * 0.66, mm(3.2));
      TEMP_OBJ.updateMatrix();
      plugRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);
    });
    plugRef.current.instanceMatrix.needsUpdate = true;
  }, [dustPlugged]);

  useLayoutEffect(() => {
    if (!bailRef.current) return;
    inserted.forEach((p, idx) => {
      const cw = mm(Math.min(p.cellWidthMM, HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH + 1.0));
      const ch = mm(Math.min(p.cellHeightMM, HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT + 1.0));
      TEMP_EULER.set(...p.rotation);
      TEMP_QUAT.setFromEuler(TEMP_EULER);
      const off = new THREE.Vector3(0, -ch * 0.25, mm(4.2)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(p.position[0] + off.x, p.position[1] + off.y, p.position[2] + off.z);
      TEMP_OBJ.quaternion.copy(TEMP_QUAT);
      TEMP_OBJ.scale.set(cw * 0.76, mm(1.6), mm(3.2));
      TEMP_OBJ.updateMatrix();
      bailRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);
    });
    bailRef.current.instanceMatrix.needsUpdate = true;
  }, [inserted]);

  if (placements.length === 0) return null;

  const highlightedOnes = placements.filter((p) => p.isHighlighted);

  return (
    <group name="sfp-instanced-bank">
      <instancedMesh
        ref={cageRef}
        args={[undefined, undefined, placements.length]}
        material={mats.nickelPlated}
        castShadow
        onClick={(e) => {
          if (onMeasureClick) {
            onMeasureClick(e);
            return;
          }
          e.stopPropagation();
          const target = placements[e.instanceId ?? 0];
          if (target) onSelect(target.parsed.linkedId);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          const target = placements[e.instanceId ?? 0];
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

      {dustPlugged.length > 0 && (
        <instancedMesh
          ref={plugRef}
          args={[undefined, undefined, dustPlugged.length]}
          material={mats.rubberBoot}
        >
          <boxGeometry args={[1, 1, 1]} />
        </instancedMesh>
      )}

      {inserted.length > 0 && (
        <instancedMesh
          ref={bailRef}
          args={[undefined, undefined, inserted.length]}
          material={mats.lcBlueHousing}
        >
          <boxGeometry args={[1, 1, 1]} />
        </instancedMesh>
      )}

      {/* Full-detail overlay for inserted optics + highlighted cages */}
      {[...inserted, ...highlightedOnes.filter((h) => !h.hasInsertedModule)].map((p) => (
        <SFPCage
          key={`detail-${p.key}`}
          placement={p}
          lowQuality={lowQuality}
          onSelect={onSelect}
          onHover={onHover}
          onMeasureClick={onMeasureClick}
        />
      ))}
    </group>
  );
}

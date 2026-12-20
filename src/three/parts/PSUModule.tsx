import { useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { getLedMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';
import type { LedRuntimeState } from './types';

interface PSUModuleProps {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  ledState: LedRuntimeState;
  isHighlighted: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

export function PSUModule({
  parsed,
  position,
  rotation,
  ledState,
  isHighlighted,
  onSelect,
  onHover,
  onMeasureClick,
}: PSUModuleProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const el = parsed.element;
  const w = mm(el.size.widthMM);
  const h = mm(el.size.heightMM);
  const desc = `${el.label} ${el.notes} ${el.material}`.toLowerCase();

  const isBlank = desc.includes('blank') || desc.includes('filler');
  const isDc48 = desc.includes('dc-48v') || desc.includes('-48v') || desc.includes('mpwc');
  const statusColor: 'green' | 'amber' | 'red' = !ledState.powerOn
    ? 'red'
    : ledState.scenario === 'psu-fail'
      ? 'red'
      : ledState.scenario === 'overheat' || ledState.scenario === 'los' || ledState.scenario === 'rogue-onu'
        ? 'amber'
        : 'green';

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
      {/* Hot-swap steel cartridge faceplate */}
      <Select enabled={isHighlighted}>
        <mesh position={[0, 0, -mm(1.2)]} material={mats.galvanizedSteel} castShadow>
          <boxGeometry args={[w, h, mm(3.2)]} />
        </mesh>
      </Select>

      {/* Carrier perimeter seam */}
      <mesh position={[0, 0, mm(0.15)]} material={mats.blackAnodized}>
        <boxGeometry args={[w * 0.94, h * 0.88, mm(0.9)]} />
      </mesh>

      {!isBlank && (
        <>
          {/* Release thumb-latch & captive screw */}
          <mesh position={[-w * 0.41, 0, mm(1.4)]} material={mats.nickelPlated} castShadow>
            <boxGeometry args={[mm(4.5), h * 0.56, mm(2.2)]} />
          </mesh>

          {/* Status LED */}
          <mesh
            position={[-w * 0.34, h * 0.28, mm(1.2)]}
            material={getLedMaterial(statusColor, ledState.powerOn)}
          >
            <sphereGeometry args={[mm(1.2), 10, 10]} />
          </mesh>

          {/* Textured pull handle bail */}
          <group position={[w * 0.32, 0, mm(3.2)]}>
            <mesh position={[0, h * 0.18, -mm(1.2)]} material={mats.nickelPlated}>
              <boxGeometry args={[mm(14), mm(1.8), mm(3.2)]} />
            </mesh>
            <mesh position={[0, -h * 0.18, -mm(1.2)]} material={mats.nickelPlated}>
              <boxGeometry args={[mm(14), mm(1.8), mm(3.2)]} />
            </mesh>
            <mesh material={mats.rubberBoot} castShadow>
              <boxGeometry args={[mm(15), h * 0.44, mm(2.4)]} />
            </mesh>
          </group>

          {isDc48 ? (
            /* -48V DC dual-lug terminal block */
            <group position={[-w * 0.04, 0, mm(1.4)]}>
              <mesh material={mats.absPlasticGlossy}>
                <boxGeometry args={[mm(22), h * 0.56, mm(3.4)]} />
              </mesh>
              {[-mm(5.5), mm(5.5)].map((tx, idx) => (
                <mesh
                  key={idx}
                  position={[tx, 0, mm(1.4)]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={mats.brassTerminal}
                >
                  <cylinderGeometry args={[mm(2.2), mm(2.2), mm(2.2), 12]} />
                </mesh>
              ))}
            </group>
          ) : (
            /* IEC C14 AC Inlet (3 brass prongs) */
            <group position={[-w * 0.04, 0, mm(1.1)]}>
              <mesh material={mats.absPlasticGlossy}>
                <boxGeometry args={[mm(24), mm(16), mm(3.0)]} />
              </mesh>
              <mesh position={[0, 0, mm(0.8)]} material={mats.cavityDark}>
                <boxGeometry args={[mm(19.5), mm(12), mm(2.4)]} />
              </mesh>
              {[
                [-mm(5.5), -mm(2.0)],
                [mm(5.5), -mm(2.0)],
                [0, mm(3.0)],
              ].map(([px, py], i) => (
                <mesh key={i} position={[px, py, mm(1.5)]} material={mats.brassTerminal}>
                  <boxGeometry args={[mm(1.8), mm(3.8), mm(2.6)]} />
                </mesh>
              ))}
            </group>
          )}
        </>
      )}
    </group>
  );
}

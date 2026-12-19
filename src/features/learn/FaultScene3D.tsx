import { useMemo } from 'react';
import * as THREE from 'three';
import type { FaultInspectablePartData, FaultScenarioData } from '../../data/schemas';
import { mm } from '../../three/constants';
import { LabelBadge3D } from '../../three/LabelBadge3D';
import { getPbrMaterialLibrary } from '../../three/materials/pbrLibrary';
import { PlcSplitterBuilder } from '../../three/builders/parts/PlcSplitterBuilder';
import { PatchCordPigtailBuilder } from '../../three/builders/parts/PatchCordPigtailBuilder';
import { OnuStickAndBoardBuilder } from '../../three/builders/parts/OnuStickAndBoardBuilder';
import { Rj45AssemblyBuilder } from '../../three/builders/parts/Rj45AssemblyBuilder';
import { UtpCableBuilder } from '../../three/builders/parts/UtpCableBuilder';
import { FiberConnectorBuilder } from '../../three/builders/parts/FiberConnectorBuilder';
import { TransceiverModuleBuilder } from '../../three/builders/parts/TransceiverModuleBuilder';

interface FaultScene3DProps {
  fault: FaultScenarioData;
  inspectedIds: string[];
  selectedPartId: string | null;
  onInspectPart: (part: FaultInspectablePartData) => void;
}

export function FaultScene3D({
  fault,
  inspectedIds,
  selectedPartId,
  onInspectPart,
}: FaultScene3DProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);

  return (
    <group>
      {/* Physical Hardware Fault Composition by Scenario */}
      {fault.sceneMode === 'onu-los' && (
        <group>
          {/* OLT PON Port Front Block */}
          <group position={[mm(-95), mm(8), 0]}>
            <mesh castShadow receiveShadow material={mats.blackAnodized}>
              <boxGeometry args={[mm(36), mm(24), mm(30)]} />
            </mesh>
            <mesh position={[0, 0, mm(15.5)]} material={mats.scGreenHousing}>
              <boxGeometry args={[mm(10), mm(8), mm(4)]} />
            </mesh>
          </group>

          {/* Pole FDB 1:8 Splitter */}
          <group position={[mm(-20), mm(4), 0]} scale={[0.42, 0.42, 0.42]}>
            <PlcSplitterBuilder variant="abs-box" splitRatio="1:8" explode={0.1} />
          </group>

          {/* Pinched Indoor Drop Cord (< 30 mm macro-bend turning red) */}
          <group position={[mm(36), mm(4), mm(8)]} scale={[0.45, 0.45, 0.45]}>
            <PatchCordPigtailBuilder
              variant="patch-cord"
              polish="APC"
              bendRadiusMm={12}
              color="yellow"
            />
          </group>

          {/* Customer ONU PCB + BOSA + Red LOS Indicator */}
          <group position={[mm(92), mm(5), 0]} scale={[0.46, 0.46, 0.46]}>
            <OnuStickAndBoardBuilder variant="open-onu-pcb" polish="APC" explode={0.15} />
          </group>
        </group>
      )}

      {fault.sceneMode === 'link-100m' && (
        <group>
          {/* Router RJ45 Cage End */}
          <group position={[mm(-76), mm(6), 0]} rotation={[0, Math.PI * 0.5, 0]} scale={[1.25, 1.25, 1.25]}>
            <Rj45AssemblyBuilder variant="jack" color="blue" explode={0.1} />
          </group>

          {/* 4-Pair Cat6 UTP Cross-Section (highlighting pins 4-5 & 7-8) */}
          <group position={[mm(-12), mm(6), 0]} rotation={[0, Math.PI * 0.5, 0]} scale={[0.95, 0.95, 0.95]}>
            <UtpCableBuilder variant="cat6" color="blue" explode={0.45} />
          </group>

          {/* Field-Crimped 8P8C Plug */}
          <group position={[mm(68), mm(6), 0]} rotation={[0, -Math.PI * 0.5, 0]} scale={[1.3, 1.3, 1.3]}>
            <Rj45AssemblyBuilder variant="plug" color="grey" explode={0.25} />
          </group>
        </group>
      )}

      {fault.sceneMode === 'apc-upc-mix' && (
        <group>
          {/* Green SC/APC Coupler & Plug on Left */}
          <group position={[mm(-22), mm(6), 0]} rotation={[0, Math.PI * 0.5, 0]} scale={[1.25, 1.25, 1.25]}>
            <FiberConnectorBuilder
              variant="SC"
              polish="APC"
              showAdapter
              dustCap={false}
              explode={0.18}
            />
          </group>

          {/* Mismatched Blue SC/UPC Plug on Right */}
          <group position={[mm(22), mm(6), 0]} rotation={[0, -Math.PI * 0.5, 0]} scale={[1.25, 1.25, 1.25]}>
            <FiberConnectorBuilder
              variant="SC"
              polish="UPC"
              showAdapter={false}
              dustCap={false}
              explode={0.2}
            />
          </group>

          {/* Air-gap Reflection Glow Marker */}
          <mesh position={[0, mm(6), 0]}>
            <sphereGeometry args={[mm(4.5), 16, 16]} />
            <meshStandardMaterial
              color="#f97316"
              emissive="#f97316"
              emissiveIntensity={1.9}
              transparent
              opacity={0.72}
              toneMapped={false}
            />
          </mesh>

          {/* ONU Receiver Block */}
          <group position={[mm(68), mm(5), 0]} scale={[0.42, 0.42, 0.42]}>
            <OnuStickAndBoardBuilder variant="open-onu-pcb" polish="APC" explode={0.1} />
          </group>
        </group>
      )}

      {fault.sceneMode === 'sfp-mikrotik' && (
        <group>
          {/* CCR2004 Cage Housing */}
          <group position={[mm(-64), mm(8), 0]}>
            <mesh castShadow receiveShadow material={mats.brushedAluminium}>
              <boxGeometry args={[mm(44), mm(20), mm(46)]} />
            </mesh>
            <mesh position={[mm(22), 0, 0]} material={mats.blackAnodized}>
              <boxGeometry args={[mm(2), mm(14), mm(18)]} />
            </mesh>
          </group>

          {/* SFP Module & Exposed DDM PCB + 20-pin Gold Edge */}
          <group position={[mm(22), mm(6), 0]} rotation={[0, Math.PI * 0.5, 0]} scale={[1.2, 1.2, 1.2]}>
            <TransceiverModuleBuilder
              variant="SFP+"
              color="blue"
              inserted={false}
              explode={0.35}
            />
          </group>
        </group>
      )}

      {/* Clickable 3D Diagnostic Probe Markers */}
      {fault.inspectableParts.map((part) => {
        const isSelected = selectedPartId === part.id;
        const isInspected = inspectedIds.includes(part.id);
        const markerColor = isSelected
          ? '#38bdf8'
          : isInspected
            ? part.status === 'fault'
              ? '#ef4444'
              : part.status === 'warn'
                ? '#f59e0b'
                : '#10b981'
            : '#e2e8f0';

        const px = mm(part.position[0]);
        const py = mm(part.position[1] + 10);
        const pz = mm(part.position[2]);

        return (
          <group key={part.id} position={[px, py, pz]}>
            <mesh
              onClick={(e) => {
                e.stopPropagation();
                onInspectPart(part);
              }}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => {
                document.body.style.cursor = 'auto';
              }}
            >
              <sphereGeometry args={[mm(4.5), 18, 18]} />
              <meshStandardMaterial
                color={markerColor}
                emissive={markerColor}
                emissiveIntensity={isSelected ? 1.8 : 1.0}
                toneMapped={false}
              />
            </mesh>

            {/* Selection Ring */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[mm(5.6), mm(7.4), 24]} />
              <meshBasicMaterial
                color={markerColor}
                transparent
                opacity={isSelected ? 0.95 : 0.45}
                side={THREE.DoubleSide}
              />
            </mesh>

            <LabelBadge3D
              position={[0, mm(10), 0]}
              text={`${isInspected ? '✓ ' : 'Inspect · '}${part.label}`}
              tone={isSelected ? 'cyan' : isInspected ? 'emerald' : 'slate'}
              heightScale={0.034}
              onClick={() => onInspectPart(part)}
            />
          </group>
        );
      })}
    </group>
  );
}

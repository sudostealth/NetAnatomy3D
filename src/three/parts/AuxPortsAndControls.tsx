import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { HARDWARE_STANDARDS_MM, mm } from '../constants';
import { getPbrMaterialLibrary } from '../materials/pbrLibrary';

interface AuxElementProps {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  isHighlighted: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

export function FiberCouplerPort({
  parsed,
  position,
  rotation,
  isHighlighted,
  onSelect,
  onHover,
  onMeasureClick,
}: AuxElementProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const isApc = parsed.subtype === 'scApc';
  const isLc = parsed.subtype === 'lc';
  const housingMat = isApc ? mats.scGreenHousing : mats.lcBlueHousing;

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
      {parsed.instances.map((inst) => {
        const w = mm(Math.min(inst.cellWidthMM, HARDWARE_STANDARDS_MM.SC_HOUSING_WIDTH + 1.8));
        const h = mm(Math.min(inst.cellHeightMM, HARDWARE_STANDARDS_MM.SC_HOUSING_HEIGHT + 1.2));
        return (
          <group key={inst.instanceIndex} position={[mm(inst.dxMm), mm(inst.dyMm), 0]}>
            <mesh position={[0, 0, -mm(0.2)]} material={mats.absPlasticMatte}>
              <boxGeometry args={[w * 1.16, h * 1.15, mm(1.6)]} />
            </mesh>
            <Select enabled={isHighlighted}>
              <mesh position={[0, 0, mm(1.4)]} material={housingMat} castShadow>
                <boxGeometry args={[w * 0.94, h * 0.92, mm(3.6)]} />
              </mesh>
            </Select>
            <mesh position={[0, 0, mm(2.6)]} material={mats.cavityDark}>
              <boxGeometry args={[w * 0.56, h * 0.56, mm(1.8)]} />
            </mesh>
            <mesh
              position={[0, 0, mm(2.8)]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.zirconiaFerruleWhite}
            >
              <cylinderGeometry
                args={[
                  mm(isLc ? HARDWARE_STANDARDS_MM.LC_FERRULE_DIAMETER / 2 : HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
                  mm(isLc ? HARDWARE_STANDARDS_MM.LC_FERRULE_DIAMETER / 2 : HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
                  mm(2.6),
                  14,
                ]}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function UsbPortMesh({
  parsed,
  position,
  rotation,
  isHighlighted,
  onSelect,
  onHover,
  onMeasureClick,
}: AuxElementProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const isUsbC = parsed.subtype === 'usbC';
  const w = mm(Math.min(parsed.element.size.widthMM, 14));
  const h = mm(Math.min(parsed.element.size.heightMM, 7.2));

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
        <mesh position={[0, 0, -mm(0.5)]} material={mats.nickelPlated} castShadow>
          <boxGeometry args={[w, h, mm(2.8)]} />
        </mesh>
      </Select>
      <mesh position={[0, 0, mm(0.3)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.84, h * 0.72, mm(2.0)]} />
      </mesh>
      <mesh
        position={[0, isUsbC ? 0 : h * 0.14, mm(0.65)]}
        material={isUsbC ? mats.absPlasticMatte : mats.lcBlueHousing}
      >
        <boxGeometry args={[w * 0.74, h * 0.24, mm(1.8)]} />
      </mesh>
      {/* 4 gold contacts */}
      {[-1.5, -0.5, 0.5, 1.5].map((p, idx) => (
        <mesh
          key={idx}
          position={[p * mm(1.6), -h * 0.04, mm(0.8)]}
          material={mats.goldPlatedContact}
        >
          <boxGeometry args={[mm(0.7), mm(0.4), mm(1.4)]} />
        </mesh>
      ))}
    </group>
  );
}

export function PowerInletMesh({
  parsed,
  position,
  rotation,
  isHighlighted,
  onSelect,
  onHover,
  onMeasureClick,
}: AuxElementProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const subtype = parsed.subtype;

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
      {subtype === 'dc-terminal' ? (
        <group>
          <Select enabled={isHighlighted}>
            <mesh position={[0, 0, mm(1.4)]} material={mats.scGreenHousing} castShadow>
              <boxGeometry args={[mm(15), mm(8.5), mm(4.2)]} />
            </mesh>
          </Select>
          {[-mm(3.2), mm(3.2)].map((tx, idx) => (
            <group key={idx} position={[tx, 0, mm(2.6)]}>
              <mesh material={mats.cavityDark}>
                <boxGeometry args={[mm(4.0), mm(4.5), mm(2.2)]} />
              </mesh>
              <mesh position={[0, mm(3.2), 0]} material={mats.brassTerminal}>
                <cylinderGeometry args={[mm(1.2), mm(1.2), mm(1.6), 12]} />
              </mesh>
            </group>
          ))}
        </group>
      ) : subtype === 'iec-c14' ? (
        <group>
          <Select enabled={isHighlighted}>
            <mesh position={[0, 0, mm(0.8)]} material={mats.absPlasticGlossy} castShadow>
              <boxGeometry args={[mm(27), mm(19), mm(3.4)]} />
            </mesh>
          </Select>
          <mesh position={[0, 0, mm(1.4)]} material={mats.cavityDark}>
            <boxGeometry args={[mm(22), mm(14), mm(3.0)]} />
          </mesh>
          {[
            [-mm(6.5), -mm(2.2)],
            [mm(6.5), -mm(2.2)],
            [0, mm(3.6)],
          ].map(([px, py], i) => (
            <mesh key={i} position={[px, py, mm(2.4)]} material={mats.brassTerminal}>
              <boxGeometry args={[mm(2.0), mm(4.2), mm(3.2)]} />
            </mesh>
          ))}
        </group>
      ) : (
        /* 5.5/2.1 mm DC Barrel Jack */
        <group>
          <Select enabled={isHighlighted}>
            <mesh
              position={[0, 0, mm(0.8)]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.absPlasticGlossy}
              castShadow
            >
              <cylinderGeometry args={[mm(4.6), mm(4.6), mm(3.4), 18]} />
            </mesh>
          </Select>
          <mesh position={[0, 0, mm(1.6)]} rotation={[Math.PI / 2, 0, 0]} material={mats.cavityDark}>
            <cylinderGeometry args={[mm(2.9), mm(2.9), mm(2.4), 16]} />
          </mesh>
          <mesh
            position={[0, 0, mm(2.1)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.brassTerminal}
          >
            <cylinderGeometry args={[mm(1.05), mm(1.05), mm(2.4), 12]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

export function ControlSwitchOrButtonMesh({
  parsed,
  position,
  rotation,
  isHighlighted,
  onSelect,
  onHover,
  onMeasureClick,
}: AuxElementProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const el = parsed.element;
  const w = mm(Math.min(el.size.widthMM, 12));
  const h = mm(Math.min(el.size.heightMM, 14));
  const isSwitch = el.kind === 'switch';
  const isReset = el.kind === 'reset';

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
      {isReset ? (
        /* Recessed pinhole reset button */
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.absPlasticMatte}>
            <cylinderGeometry args={[mm(2.3), mm(2.3), mm(1.4), 16]} />
          </mesh>
          <mesh position={[0, 0, mm(0.3)]} rotation={[Math.PI / 2, 0, 0]} material={mats.cavityDark}>
            <cylinderGeometry args={[mm(1.3), mm(1.3), mm(1.6), 14]} />
          </mesh>
          <Select enabled={isHighlighted}>
            <mesh position={[0, 0, mm(0.35)]} rotation={[Math.PI / 2, 0, 0]} material={mats.nickelPlated}>
              <cylinderGeometry args={[mm(0.65), mm(0.65), mm(1.2), 10]} />
            </mesh>
          </Select>
        </group>
      ) : isSwitch ? (
        /* Power rocker switch */
        <group>
          <mesh position={[0, 0, mm(0.6)]} material={mats.absPlasticMatte} castShadow>
            <boxGeometry args={[Math.max(w, mm(8)), Math.max(h, mm(10)), mm(2.0)]} />
          </mesh>
          <Select enabled={isHighlighted}>
            <mesh
              position={[0, 0, mm(1.8)]}
              rotation={[0.24, 0, 0]}
              material={mats.absPlasticGlossy}
              castShadow
            >
              <boxGeometry args={[Math.max(w * 0.72, mm(5.6)), Math.max(h * 0.76, mm(7.4)), mm(2.6)]} />
            </mesh>
          </Select>
        </group>
      ) : (
        /* Tactile Mode / Fn / WPS button */
        <group>
          <mesh position={[0, 0, mm(0.4)]} material={mats.absPlasticMatte}>
            <boxGeometry args={[w * 1.15, h * 1.15, mm(1.4)]} />
          </mesh>
          <Select enabled={isHighlighted}>
            <mesh position={[0, 0, mm(1.2)]} material={mats.nickelPlated} castShadow>
              <boxGeometry args={[w * 0.85, h * 0.85, mm(1.8)]} />
            </mesh>
          </Select>
        </group>
      )}
    </group>
  );
}

export function GroundingLugMesh({
  position,
  rotation,
  sizeMm,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  sizeMm: number;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const r = mm(Math.max(3.0, Math.min(5.2, sizeMm / 2)));

  return (
    <group position={position} rotation={rotation}>
      {/* Serrated washer */}
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.nickelPlated}>
        <cylinderGeometry args={[r, r, mm(1.2), 18]} />
      </mesh>
      {/* Brass M4/M5 threaded stud */}
      <mesh position={[0, 0, mm(2.4)]} rotation={[Math.PI / 2, 0, 0]} material={mats.brassTerminal} castShadow>
        <cylinderGeometry args={[r * 0.56, r * 0.56, mm(4.2), 14]} />
      </mesh>
      {/* Hex nut */}
      <mesh position={[0, 0, mm(1.8)]} rotation={[Math.PI / 2, 0, 0]} material={mats.brassTerminal}>
        <cylinderGeometry args={[r * 0.82, r * 0.82, mm(1.8), 6]} />
      </mesh>
    </group>
  );
}

function createStickerTexture(labelText: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#e8edf2';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 248);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 28px "JetBrains Mono", monospace';
  ctx.fillText(labelText || 'HARDWARE PLATE', 24, 48);

  ctx.fillStyle = '#334155';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText('MAC: XX:XX:XX:XX:XX:XX', 24, 96);
  ctx.fillText('S/N: XXXX-XXXX-XXXX', 24, 130);

  // Barcode stripes
  ctx.fillStyle = '#0f172a';
  let bx = 24;
  for (let i = 0; i < 42; i++) {
    const bw = ((i * 7 + 3) % 5) + 2;
    ctx.fillRect(bx, 160, bw, 56);
    bx += bw + ((i * 3) % 4) + 2;
    if (bx > 360) break;
  }

  // Regulatory CE / FCC placeholder badges
  ctx.font = '700 22px sans-serif';
  ctx.fillText('CE  FC', 392, 206);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function LabelStickerMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const tex = useMemo(() => createStickerTexture(parsed.element.label), [parsed.element.label]);
  useEffect(() => () => tex?.dispose(), [tex]);

  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);

  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial
        map={tex ?? undefined}
        color={tex ? '#ffffff' : '#e2e8f0'}
        roughness={0.62}
        metalness={0.02}
        polygonOffset
        polygonOffsetFactor={-1}
      />
    </mesh>
  );
}

export function SimMicroSdOrKensington({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const isKensington = parsed.subtype === 'kensington';

  return (
    <group position={position} rotation={rotation}>
      <mesh material={mats.nickelPlated}>
        <boxGeometry args={[mm(isKensington ? 8.5 : 13), mm(isKensington ? 4.5 : 3.2), mm(0.8)]} />
      </mesh>
      <mesh position={[0, 0, mm(0.3)]} material={mats.cavityDark}>
        <boxGeometry args={[mm(isKensington ? 7.0 : 11.2), mm(isKensington ? 3.0 : 1.6), mm(1.0)]} />
      </mesh>
    </group>
  );
}

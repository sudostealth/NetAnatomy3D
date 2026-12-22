import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Line } from '@react-three/drei';
import type { ReferenceDevice } from '../../data/referenceSchema';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { LabelBadge3D } from '../LabelBadge3D';
import { getLedMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';

export function ArticulatedAntenna({
  parsed,
  position,
  rotation,
  isPlastic,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  isPlastic: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const bodyMat = isPlastic ? mats.whiteAbsMatte : mats.darkAbsMatte;
  const hingeMat = mats.rubberBoot;
  const paddleHeight = mm(92);

  return (
    <group position={position} rotation={rotation}>
      {/* Knurled swivel mount collar */}
      <mesh position={[0, 0, mm(3.2)]} rotation={[Math.PI / 2, 0, 0]} material={hingeMat} castShadow>
        <cylinderGeometry args={[mm(4.2), mm(4.6), mm(7), 16]} />
      </mesh>
      {/* Articulated elbow + upright dipole paddle */}
      <group position={[0, mm(4), mm(8.5)]} rotation={[0.14, 0, 0]}>
        <mesh position={[0, paddleHeight / 2 - mm(4), 0]} material={bodyMat} castShadow>
          <boxGeometry args={[mm(9.5), paddleHeight, mm(4.2)]} />
        </mesh>
        <mesh position={[0, paddleHeight - mm(4), 0]} material={bodyMat}>
          <cylinderGeometry args={[mm(2.1), mm(2.1), mm(9.5), 10]} />
        </mesh>
      </group>
    </group>
  );
}

export function LineCardCarrier({
  parsed,
  position,
  rotation,
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  const isVertical = h > w * 1.4;

  return (
    <group position={position} rotation={rotation}>
      {/* Anodized line card faceplate */}
      <mesh position={[0, 0, mm(0.6)]} material={mats.brushedAluminium} castShadow receiveShadow>
        <boxGeometry args={[w, h, mm(2.2)]} />
      </mesh>
      {/* Inner recessed card slot bezel / vent strip */}
      <mesh position={[0, 0, mm(1.75)]} material={mats.cavityDark}>
        <boxGeometry
          args={[isVertical ? w * 0.62 : w * 0.82, isVertical ? h * 0.72 : h * 0.56, mm(0.5)]}
        />
      </mesh>
      {/* Dual ejector levers */}
      {[-1, 1].map((sign) => (
        <group
          key={sign}
          position={
            isVertical
              ? [0, sign * (h / 2 - mm(10)), mm(2.6)]
              : [sign * (w / 2 - mm(5)), 0, mm(2.6)]
          }
        >
          <mesh material={mats.darkAbsMatte} castShadow>
            <boxGeometry
              args={isVertical ? [w * 0.78, mm(10), mm(3.2)] : [mm(6.5), h * 0.72, mm(3.2)]}
            />
          </mesh>
          <mesh
            position={isVertical ? [w * 0.25, 0, mm(1.4)] : [0, h * 0.3, mm(1.4)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.nickelPlated}
          >
            <cylinderGeometry args={[mm(2.0), mm(2.0), mm(1.8), 10]} />
          </mesh>
        </group>
      ))}
      {/* Card RUN LED */}
      <mesh
        position={isVertical ? [-w * 0.2, h * 0.38, mm(2.1)] : [-w * 0.42, h * 0.28, mm(2.1)]}
        material={getLedMaterial('green', powerOn)}
      >
        <boxGeometry args={[mm(2.8), mm(2.8), mm(1.0)]} />
      </mesh>
    </group>
  );
}

export function BlankPanelPlate({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  const isVertical = h > w * 1.4;
  const screwOffset = isVertical ? h * 0.43 : w * 0.44;

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, mm(0.5)]} material={mats.slatePowderCoat} castShadow receiveShadow>
        <boxGeometry args={[w, h, mm(2.0)]} />
      </mesh>
      <mesh position={[0, 0, mm(1.45)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.9, h * 0.88, mm(0.4)]} />
      </mesh>
      <mesh position={[0, 0, mm(1.68)]} material={mats.brushedAluminium}>
        <boxGeometry args={[w * 0.84, h * 0.82, mm(0.45)]} />
      </mesh>
      {[-1, 1].map((sign) => (
        <mesh
          key={sign}
          position={isVertical ? [0, sign * screwOffset, mm(2.3)] : [sign * screwOffset, 0, mm(2.3)]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.nickelPlated}
        >
          <cylinderGeometry args={[mm(2.8), mm(2.8), mm(2.2), 12]} />
        </mesh>
      ))}
    </group>
  );
}

export function LcdStatusDisplay({
  parsed,
  position,
  rotation,
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);

  const linesKey = useMemo(() => {
    const match = parsed.element.notes.match(/LCD lines:\s*([^;]+)/i);
    if (match) return match[1].trim().split('|').map((s) => s.trim()).join('\n');
    return `${parsed.element.label || 'STATUS'}\nOK`;
  }, [parsed.element.label, parsed.element.notes]);

  const screenMode = useMemo(() => {
    const match = parsed.element.notes.match(/screen:([a-z0-9-]+)/i);
    return match ? match[1].toLowerCase() : 'default';
  }, [parsed.element.notes]);

  const screenTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    const isTall = h > w * 0.6;
    canvas.width = 512;
    canvas.height = isTall ? 320 : 192;
    const cw = canvas.width;
    const ch = canvas.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = powerOn ? '#0a1622' : '#0b0f13';
      ctx.fillRect(0, 0, cw, ch);
      if (powerOn) {
        if (screenMode === 'otdr') {
          // OTDR dark-grid backscatter trace screen
          ctx.fillStyle = '#071426';
          ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = '#0f2942';
          ctx.fillRect(0, 0, cw, 38);
          ctx.fillStyle = '#38bdf8';
          ctx.font = '700 18px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText('OTDR 1310/1550/1625 nm', 14, 19);
          ctx.fillStyle = '#22c55e';
          ctx.fillText('PASS', cw - 72, 19);

          // Grid lines
          ctx.strokeStyle = 'rgba(56,189,248,0.16)';
          ctx.lineWidth = 1;
          for (let gx = 32; gx < cw - 16; gx += 64) {
            ctx.beginPath(); ctx.moveTo(gx, 48); ctx.lineTo(gx, ch - 46); ctx.stroke();
          }
          for (let gy = 60; gy < ch - 46; gy += 44) {
            ctx.beginPath(); ctx.moveTo(24, gy); ctx.lineTo(cw - 16, gy); ctx.stroke();
          }

          // Realistic OTDR Rayleigh backscatter trace with splice step & Fresnel spike
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(28, 128);
          ctx.lineTo(36, 74); // launch connector reflection
          ctx.lineTo(44, 130);
          ctx.lineTo(156, 152);
          ctx.lineTo(162, 168); // fusion splice loss step
          ctx.lineTo(298, 192);
          ctx.lineTo(306, 118); // mid-span APC reflection
          ctx.lineTo(314, 198);
          ctx.lineTo(418, 218);
          ctx.lineTo(426, 102); // far-end Fresnel spike
          ctx.lineTo(436, 252);
          ctx.lineTo(cw - 18, 258);
          ctx.stroke();

          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 14px "JetBrains Mono", monospace';
          ctx.fillText('0 km', 24, ch - 26);
          ctx.fillText('10 km', cw * 0.44, ch - 26);
          ctx.fillText('20 km', cw - 72, ch - 26);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText('SPAN: 14.82 km · LOSS: 4.62 dB', 24, ch - 8);
        } else if (screenMode === 'opm') {
          ctx.fillStyle = '#09242e';
          ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = '#0e3a48';
          ctx.fillRect(0, 0, cw, 44);
          ctx.fillStyle = '#67e8f9';
          ctx.font = '700 22px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText('OPM · 1490 nm', 18, 22);
          ctx.fillStyle = '#e0f2fe';
          ctx.font = '700 72px "JetBrains Mono", monospace';
          ctx.fillText('-18.42', 22, ch * 0.50);
          ctx.font = '700 32px "JetBrains Mono", monospace';
          ctx.fillStyle = '#38bdf8';
          ctx.fillText('dBm', cw - 92, ch * 0.54);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 20px "JetBrains Mono", monospace';
          ctx.fillText('REF: 0.00 dB   AUTO-λ: ON', 18, ch - 28);
        } else if (screenMode === 'ols') {
          ctx.fillStyle = '#1b1d12';
          ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = '#2d3119';
          ctx.fillRect(0, 0, cw, 44);
          ctx.fillStyle = '#fde047';
          ctx.font = '700 22px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText('LASER OUTPUT: ON', 18, 22);
          ctx.fillStyle = '#fef9c3';
          ctx.font = '700 68px "JetBrains Mono", monospace';
          ctx.fillText('1310 nm', 24, ch * 0.50);
          ctx.fillStyle = '#a3e635';
          ctx.font = '600 22px "JetBrains Mono", monospace';
          ctx.fillText('CW / 2 kHz   -3.0 dBm', 18, ch - 28);
        } else if (screenMode === 'cable') {
          ctx.fillStyle = '#0e1d16';
          ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = '#163325';
          ctx.fillRect(0, 0, cw, 44);
          ctx.fillStyle = '#86efac';
          ctx.font = '700 22px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText('WIREMAP: PASS · 42.3 m', 18, 22);
          for (let i = 0; i < 8; i++) {
            const x = 30 + i * 58;
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(x, 78, 34, 128);
            ctx.fillStyle = '#07140d';
            ctx.font = '700 20px "JetBrains Mono", monospace';
            ctx.fillText(String(i + 1), x + 10, 144);
          }
          ctx.fillStyle = '#bbf7d0';
          ctx.font = '600 20px "JetBrains Mono", monospace';
          ctx.fillText('PoE: 802.3at · 52.1 V', 24, ch - 26);
        } else if (screenMode === 'ups') {
          ctx.fillStyle = '#091f1b';
          ctx.fillRect(0, 0, cw, ch);
          ctx.fillStyle = '#113830';
          ctx.fillRect(0, 0, cw, 44);
          ctx.fillStyle = '#34d399';
          ctx.font = '700 22px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          ctx.fillText('ON-LINE · 230V / 50Hz', 18, 22);
          ctx.fillStyle = '#ecfdf5';
          ctx.font = '700 54px "JetBrains Mono", monospace';
          ctx.fillText('LOAD 42%', 20, ch * 0.48);
          // Battery charge bar
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(20, ch - 52, 260, 26);
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(24, ch - 48, 240, 18);
          ctx.fillStyle = '#a7f3d0';
          ctx.font = '600 22px "JetBrains Mono", monospace';
          ctx.fillText('BATT 100% · 38m', 298, ch - 39);
        } else {
          ctx.fillStyle = '#0c2730';
          ctx.fillRect(0, 0, cw, ch);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 4;
          ctx.strokeRect(6, 6, cw - 12, ch - 12);
          const lines = linesKey.split('\n').slice(0, 2);
          ctx.fillStyle = '#7dd3fc';
          ctx.font = '600 38px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          lines.forEach((line, idx) => {
            ctx.fillText(line.slice(0, 18), 24, lines.length === 1 ? ch / 2 : idx === 0 ? ch * 0.35 : ch * 0.68);
          });
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [powerOn, linesKey, screenMode, w, h]);

  useEffect(() => () => screenTex.dispose(), [screenTex]);

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, mm(0.7)]} material={mats.darkAbsMatte} castShadow>
        <boxGeometry args={[w, h, mm(2.0)]} />
      </mesh>
      <mesh position={[0, 0, mm(1.78)]}>
        <planeGeometry args={[w * 0.9, h * 0.84]} />
        <meshStandardMaterial
          map={screenTex}
          emissive={powerOn ? '#ffffff' : '#000000'}
          emissiveMap={screenTex}
          emissiveIntensity={powerOn ? 0.55 : 0}
          roughness={0.22}
          metalness={0.05}
        />
      </mesh>
    </group>
  );
}

export function CoaxFConnectorMesh({
  position,
  rotation,
  onSelect,
  onHover,
  onMeasureClick,
  linkedId,
  elementId,
}: {
  position: [number, number, number];
  rotation: [number, number, number];
  onSelect: (id: string) => void;
  onHover: (id: string | null, elId?: string | null) => void;
  onMeasureClick: (e: never) => void;
  linkedId: string;
  elementId: string;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  return (
    <group
      position={position}
      rotation={rotation}
      onClick={(e) => {
        onMeasureClick(e as never);
        e.stopPropagation();
        onSelect(linkedId);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(linkedId, elementId);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        onHover(null, null);
      }}
    >
      {/* Rear hex mounting nut */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(1.3)]} material={mats.nickelPlated}>
        <cylinderGeometry args={[mm(6.0), mm(6.0), mm(2.6), 6]} />
      </mesh>
      {/* Threaded F-type barrel */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(4.5)]} material={mats.nickelPlated}>
        <cylinderGeometry args={[mm(4.75), mm(4.75), mm(6.4), 20]} />
      </mesh>
      {[mm(3.0), mm(4.4), mm(5.8), mm(7.0)].map((tz, i) => (
        <mesh key={i} position={[0, 0, tz]} material={mats.brushedAluminium}>
          <torusGeometry args={[mm(4.76), mm(0.24), 6, 20]} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(6.0)]} material={mats.zirconiaFerruleWhite}>
        <cylinderGeometry args={[mm(3.4), mm(3.4), mm(3.4), 16]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(6.4)]} material={mats.goldPlatedContact}>
        <cylinderGeometry args={[mm(0.65), mm(0.65), mm(3.2), 10]} />
      </mesh>
    </group>
  );
}

export function CableGlandMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const r = mm(Math.max(4, Math.min(parsed.element.size.widthMM, parsed.element.size.heightMM) / 2));
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(3.0)]} material={mats.rubberBoot} castShadow>
        <cylinderGeometry args={[r, r * 1.06, mm(6.0), 6]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(9.0)]} material={mats.darkAbsMatte} castShadow>
        <cylinderGeometry args={[r * 0.72, r * 0.88, mm(10.0), 16]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(14.0)]} material={mats.cavityDark}>
        <cylinderGeometry args={[r * 0.45, r * 0.45, mm(2.0), 12]} />
      </mesh>
    </group>
  );
}

export function VoaDialMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const r = mm(Math.max(5, parsed.element.size.widthMM / 2));
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(1.5)]} material={mats.brassTerminal}>
        <cylinderGeometry args={[r * 1.08, r * 1.12, mm(3.0), 24]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(4.2)]} material={mats.darkAbsMatte} castShadow>
        <cylinderGeometry args={[r * 0.9, r * 0.95, mm(4.5), 18]} />
      </mesh>
      <mesh position={[0, r * 0.45, mm(6.5)]} material={mats.zirconiaFerruleWhite}>
        <boxGeometry args={[mm(1.2), r * 0.55, mm(0.6)]} />
      </mesh>
    </group>
  );
}

export function EnclosureLatchMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, mm(2.2)]} material={mats.darkAbsMatte} castShadow>
        <boxGeometry args={[w, h, mm(4.4)]} />
      </mesh>
      <mesh position={[0, 0, mm(4.6)]} material={mats.nickelPlated}>
        <boxGeometry args={[w * 0.6, h * 0.25, mm(1.2)]} />
      </mesh>
    </group>
  );
}

export function VflLaserEmitterMesh({
  parsed,
  position,
  rotation,
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const r = mm(Math.max(4.5, parsed.element.size.widthMM / 2));
  return (
    <group position={position} rotation={rotation}>
      {/* Knurled stainless 2.5 mm universal ferrule collar */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(4.5)]} material={mats.nickelPlated} castShadow>
        <cylinderGeometry args={[r * 0.92, r * 1.05, mm(9.0), 20]} />
      </mesh>
      {/* Inner zirconia ceramic bore */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(8.4)]} material={mats.zirconiaFerruleWhite}>
        <cylinderGeometry args={[mm(2.2), mm(2.2), mm(2.8), 16]} />
      </mesh>
      {/* Glowing 650 nm red laser emission core */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(9.9)]}>
        <sphereGeometry args={[mm(1.6), 16, 16]} />
        <meshStandardMaterial
          color={powerOn ? '#ff2a46' : '#3d0f18'}
          emissive={powerOn ? '#ff1e3a' : '#000000'}
          emissiveIntensity={powerOn ? 4.8 : 0}
          toneMapped={false}
          roughness={0.18}
        />
      </mesh>
    </group>
  );
}

export function OfiClampHeadMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(Math.max(24, parsed.element.size.widthMM));
  const h = mm(Math.max(18, parsed.element.size.heightMM));
  return (
    <group position={position} rotation={rotation}>
      {/* Fixed lower fiber cradle */}
      <mesh position={[0, 0, mm(7.0)]} material={mats.darkAbsMatte} castShadow>
        <boxGeometry args={[w, h, mm(14.0)]} />
      </mesh>
      {/* Rubberized upper macrobend clamping jaw */}
      <mesh position={[0, mm(2.0), mm(16.0)]} material={mats.rubberBoot} castShadow>
        <boxGeometry args={[w * 0.92, h * 0.65, mm(8.0)]} />
      </mesh>
      {/* Recessed horizontal optical fiber channel */}
      <mesh position={[0, mm(1.5), mm(12.2)]} material={mats.brassTerminal}>
        <boxGeometry args={[w * 1.04, mm(2.2), mm(3.0)]} />
      </mesh>
    </group>
  );
}

export function IecC13OutletMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(Math.max(18, parsed.element.size.widthMM));
  const h = mm(Math.max(14, parsed.element.size.heightMM));
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, mm(1.0)]} material={mats.darkAbsMatte} castShadow>
        <boxGeometry args={[w, h, mm(2.6)]} />
      </mesh>
      <mesh position={[0, 0, mm(2.35)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.78, h * 0.68, mm(0.8)]} />
      </mesh>
      {/* 3 recessed C13 contact blades */}
      {[-w * 0.2, 0, w * 0.2].map((px, i) => (
        <mesh
          key={i}
          position={[px, i === 1 ? h * 0.14 : -h * 0.12, mm(2.45)]}
          material={mats.brassTerminal}
        >
          <boxGeometry args={[mm(1.8), mm(4.2), mm(0.9)]} />
        </mesh>
      ))}
    </group>
  );
}

export function BrushStripMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);

  const bristleTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#090c11';
      ctx.fillRect(0, 0, 512, 64);
      for (let x = 0; x < 512; x += 2) {
        const shade = 20 + ((x * 13) % 24);
        ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
        ctx.fillRect(x, 0, 1, 64);
      }
      // Subtle center pass-through seam
      ctx.fillStyle = '#020408';
      ctx.fillRect(0, 30, 512, 4);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
  }, []);

  useEffect(() => () => bristleTex.dispose(), [bristleTex]);

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, mm(0.8)]} material={mats.blackAnodized} castShadow>
        <boxGeometry args={[w, h, mm(2.0)]} />
      </mesh>
      <mesh position={[0, 0, mm(1.88)]}>
        <planeGeometry args={[w * 0.96, h * 0.68]} />
        <meshStandardMaterial map={bristleTex} roughness={0.92} metalness={0.04} />
      </mesh>
    </group>
  );
}

export function NvmeDriveBayMesh({
  parsed,
  position,
  rotation,
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  return (
    <group position={position} rotation={rotation}>
      {/* Outer stamped steel drive bay collar */}
      <mesh position={[0, 0, mm(0.8)]} material={mats.blackAnodized} castShadow>
        <boxGeometry args={[w, h, mm(2.0)]} />
      </mesh>
      {/* Brushed aluminum hot-swap caddy frame */}
      <mesh position={[-w * 0.04, 0, mm(1.6)]} material={mats.slatePowderCoat} castShadow>
        <boxGeometry args={[w * 0.88, h * 0.86, mm(1.3)]} />
      </mesh>
      {/* Perforated airflow honeycomb slots inside caddy */}
      <mesh position={[-w * 0.14, 0, mm(2.3)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.52, h * 0.62, mm(0.45)]} />
      </mesh>
      {[-0.18, 0, 0.18].map((ry, i) => (
        <mesh key={i} position={[-w * 0.14, h * ry, mm(2.58)]} material={mats.blackAnodized}>
          <boxGeometry args={[w * 0.48, mm(0.9), mm(0.2)]} />
        </mesh>
      ))}
      {/* Ergonomic swing latch arm */}
      <mesh position={[w * 0.18, 0, mm(2.45)]} material={mats.nickelPlated}>
        <boxGeometry args={[w * 0.12, h * 0.78, mm(0.85)]} />
      </mesh>
      {/* Cyan/blue quick-release latch button */}
      <mesh position={[w * 0.34, 0, mm(2.65)]}>
        <boxGeometry args={[w * 0.14, h * 0.72, mm(1.2)]} />
        <meshStandardMaterial color="#0284c7" roughness={0.35} metalness={0.28} />
      </mesh>
      {/* Green Activity LED */}
      <mesh
        position={[w * 0.24, h * 0.24, mm(2.6)]}
        material={getLedMaterial('green', powerOn)}
      >
        <boxGeometry args={[mm(2.1), mm(2.1), mm(0.7)]} />
      </mesh>
      {/* Amber Fault / Locate LED */}
      <mesh
        position={[w * 0.24, -h * 0.22, mm(2.6)]}
        material={getLedMaterial('amber', false)}
      >
        <boxGeometry args={[mm(2.1), mm(2.1), mm(0.7)]} />
      </mesh>
    </group>
  );
}

/**
 * Rear PCIe expansion slot bracket for GPU accelerators or dual SFP28/QSFP28 NIC cards.
 */
export function PcieCardMesh({
  parsed,
  position,
  rotation,
  mode = 'nic',
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  mode?: 'gpu' | 'nic';
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  return (
    <group position={position} rotation={rotation}>
      {/* Brushed stainless full-height / low-profile PCIe bracket */}
      <mesh position={[0, 0, mm(1.0)]} material={mats.nickelPlated} castShadow>
        <boxGeometry args={[w, h, mm(1.8)]} />
      </mesh>
      {/* Dark interior cutout recess */}
      <mesh position={[-w * 0.04, 0, mm(1.95)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.78, h * 0.72, mm(0.45)]} />
      </mesh>
      {mode === 'gpu' ? (
        <>
          {/* GPU high-airflow exhaust louvers */}
          {[-0.3, -0.18, -0.06, 0.06, 0.18, 0.3].map((rx, i) => (
            <mesh key={i} position={[w * rx, 0, mm(2.22)]} material={mats.nickelPlated}>
              <boxGeometry args={[mm(1.6), h * 0.64, mm(0.35)]} />
            </mesh>
          ))}
          {/* Subtle GPU health LED */}
          <mesh
            position={[w * 0.41, h * 0.25, mm(2.2)]}
            material={getLedMaterial('cyan', powerOn)}
          >
            <boxGeometry args={[mm(1.8), mm(1.8), mm(0.6)]} />
          </mesh>
        </>
      ) : (
        <>
          {/* Dual SFP28/QSFP28 optical cages on PCIe NIC */}
          {[-w * 0.2, w * 0.14].map((px, i) => (
            <group key={i} position={[px, 0, mm(2.2)]}>
              <mesh material={mats.nickelPlated}>
                <boxGeometry args={[w * 0.26, h * 0.56, mm(2.2)]} />
              </mesh>
              <mesh position={[0, 0, mm(1.05)]} material={mats.cavityDark}>
                <boxGeometry args={[w * 0.2, h * 0.38, mm(0.5)]} />
              </mesh>
              <mesh
                position={[0, h * 0.34, mm(1.15)]}
                material={getLedMaterial(i === 0 ? 'green' : 'amber', powerOn)}
              >
                <boxGeometry args={[mm(1.8), mm(1.4), mm(0.4)]} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {/* Retention thumbscrew tab */}
      <mesh position={[w * 0.45, 0, mm(2.0)]} material={mats.brassTerminal}>
        <cylinderGeometry args={[mm(2.0), mm(2.0), mm(1.2), 12]} />
      </mesh>
    </group>
  );
}

/**
 * Dedicated out-of-band IPMI / iDRAC / BMC RJ45 port with cyan-blue identification collar.
 */
export function IpmiPortMesh({
  parsed,
  position,
  rotation,
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(Math.max(16, parsed.element.size.widthMM));
  const h = mm(Math.max(14, parsed.element.size.heightMM));
  return (
    <group position={position} rotation={rotation}>
      {/* Blue-cyan OOB management collar distinguishing IPMI/iDRAC from data LAN */}
      <mesh position={[0, 0, mm(1.0)]}>
        <boxGeometry args={[w * 1.18, h * 1.2, mm(2.2)]} />
        <meshStandardMaterial color="#0284c7" roughness={0.42} metalness={0.22} />
      </mesh>
      {/* Brushed EMI jack shield */}
      <mesh position={[0, 0, mm(1.8)]} material={mats.nickelPlated} castShadow>
        <boxGeometry args={[w * 0.94, h * 0.94, mm(2.6)]} />
      </mesh>
      {/* Recessed 8P8C cavity */}
      <mesh position={[0, -h * 0.04, mm(3.0)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.72, h * 0.64, mm(0.8)]} />
      </mesh>
      {/* Gold 8P8C contact pins */}
      {[-0.22, -0.13, -0.04, 0.05, 0.14, 0.23].map((rx, i) => (
        <mesh key={i} position={[w * rx, -h * 0.22, mm(3.2)]} material={mats.brassTerminal}>
          <boxGeometry args={[mm(0.55), mm(2.4), mm(0.35)]} />
        </mesh>
      ))}
      {/* Integrated link/activity micro-LEDs */}
      <mesh position={[-w * 0.28, h * 0.34, mm(3.1)]} material={getLedMaterial('green', powerOn)}>
        <boxGeometry args={[mm(2.2), mm(1.6), mm(0.5)]} />
      </mesh>
      <mesh position={[w * 0.28, h * 0.34, mm(3.1)]} material={getLedMaterial('amber', powerOn)}>
        <boxGeometry args={[mm(2.2), mm(1.6), mm(0.5)]} />
      </mesh>
    </group>
  );
}

/**
 * Hot-swap redundant server PSU bay with pull-latch handle, perforated exhaust grille,
 * recessed IEC 60320 C14 3-pin AC inlet, and health LED.
 */
export function RedundantPsuC14Mesh({
  parsed,
  position,
  rotation,
  powerOn = true,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  powerOn?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  return (
    <group position={position} rotation={rotation}>
      {/* Steel PSU cassette faceplate */}
      <mesh position={[0, 0, mm(1.5)]} material={mats.slatePowderCoat} castShadow>
        <boxGeometry args={[w, h, mm(3.2)]} />
      </mesh>
      {/* Recessed IEC 60320 C14 3-pin male AC inlet shroud */}
      <group position={[-w * 0.22, 0, mm(3.0)]}>
        <mesh material={mats.darkAbsMatte}>
          <boxGeometry args={[w * 0.36, h * 0.62, mm(2.6)]} />
        </mesh>
        <mesh position={[0, 0, mm(1.1)]} material={mats.cavityDark}>
          <boxGeometry args={[w * 0.28, h * 0.46, mm(0.9)]} />
        </mesh>
        {/* 3 brass C14 prongs (Ground top, Live/Neutral bottom) */}
        {[
          [0, h * 0.11],
          [-w * 0.08, -h * 0.1],
          [w * 0.08, -h * 0.1],
        ].map(([px, py], i) => (
          <mesh key={i} position={[px, py, mm(1.15)]} material={mats.brassTerminal}>
            <boxGeometry args={[mm(1.6), mm(3.6), mm(2.1)]} />
          </mesh>
        ))}
      </group>
      {/* Perforated exhaust vent grille */}
      <mesh position={[w * 0.16, 0, mm(3.15)]} material={mats.cavityDark}>
        <boxGeometry args={[w * 0.24, h * 0.62, mm(0.5)]} />
      </mesh>
      {/* Hot-swap pull handle + orange release latch */}
      <mesh position={[w * 0.37, 0, mm(4.2)]} material={mats.blackAnodized} castShadow>
        <boxGeometry args={[w * 0.1, h * 0.72, mm(3.2)]} />
      </mesh>
      <mesh position={[w * 0.38, -h * 0.22, mm(5.0)]}>
        <boxGeometry args={[w * 0.12, h * 0.24, mm(1.8)]} />
        <meshStandardMaterial color="#f97316" roughness={0.4} metalness={0.18} />
      </mesh>
      {/* PSU OK Green LED */}
      <mesh position={[w * 0.16, h * 0.36, mm(3.25)]} material={getLedMaterial('green', powerOn)}>
        <boxGeometry args={[mm(2.2), mm(2.2), mm(0.6)]} />
      </mesh>
    </group>
  );
}

/**
 * Removable front security bezel trim frame with chrome key-lock cylinder.
 */
export function FrontBezelLockMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);
  return (
    <group position={position} rotation={rotation}>
      {/* Brushed dark steel locking faceplate */}
      <mesh position={[0, 0, mm(1.2)]} material={mats.blackAnodized} castShadow>
        <boxGeometry args={[w, h, mm(2.6)]} />
      </mesh>
      {/* Subtle diagonal accent stripe */}
      <mesh position={[0, h * 0.22, mm(2.55)]}>
        <boxGeometry args={[w * 0.7, mm(1.2), mm(0.35)]} />
        <meshStandardMaterial color="#0284c7" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Chrome key-lock cylinder */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -h * 0.08, mm(2.85)]} material={mats.nickelPlated}>
        <cylinderGeometry args={[Math.min(w, h) * 0.26, Math.min(w, h) * 0.26, mm(1.6), 18]} />
      </mesh>
      {/* Keyhole slit */}
      <mesh position={[0, -h * 0.08, mm(3.7)]} material={mats.cavityDark}>
        <boxGeometry args={[mm(1.2), Math.min(w, h) * 0.26, mm(0.35)]} />
      </mesh>
    </group>
  );
}

export function RackCabinetFrontMesh({
  parsed,
  position,
  rotation,
}: {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const w = mm(parsed.element.size.widthMM);
  const h = mm(parsed.element.size.heightMM);

  const perfTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#0f131a';
      ctx.fillRect(0, 0, 256, 512);
      // Perforated honeycomb/grid ventilation mesh
      ctx.fillStyle = '#020408';
      for (let y = 12; y < 500; y += 8) {
        for (let x = 22; x < 234; x += 8) {
          ctx.fillRect(x + ((y / 8) % 2 ? 3 : 0), y, 4, 4);
        }
      }
      // Subtle 19-inch inner rack rail verticals
      ctx.fillStyle = 'rgba(100,116,139,0.28)';
      ctx.fillRect(14, 16, 12, 480);
      ctx.fillRect(230, 16, 12, 480);
      // Subtle U-marking ticks
      ctx.fillStyle = 'rgba(148,163,184,0.35)';
      for (let u = 0; u < 42; u++) {
        const uy = 20 + (u / 42) * 472;
        ctx.fillRect(16, uy, 8, 2);
        ctx.fillRect(232, uy, 8, 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => perfTex.dispose(), [perfTex]);

  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, 0, mm(2.5)]} material={mats.blackAnodized} castShadow>
        <boxGeometry args={[w, h, mm(6.0)]} />
      </mesh>
      <mesh position={[0, 0, mm(5.8)]}>
        <planeGeometry args={[w * 0.9, h * 0.94]} />
        <meshStandardMaterial map={perfTex} roughness={0.68} metalness={0.45} />
      </mesh>
      {/* Vertical swing-handle lock */}
      <mesh position={[w * 0.42, 0, mm(10.0)]} material={mats.slatePowderCoat} castShadow>
        <boxGeometry args={[mm(28), mm(160), mm(12)]} />
      </mesh>
    </group>
  );
}

/**
 * CAD Blueprint Dimension Lines (Width, Height, Depth in mm) rendered in Blueprint mode.
 */
export function BlueprintDimensionsOverlay({
  reference,
}: {
  reference: ReferenceDevice;
}) {
  const { width, height, depth, rackUnits } = reference.dimensionsMM;
  const W = mm(width);
  const H = mm(height);
  const D = mm(depth);
  const offset = mm(Math.max(18, Math.min(34, Math.max(width, depth) * 0.08)));

  const yBottom = -H / 2 - offset * 0.7;
  const xRight = W / 2 + offset * 0.7;
  const xLeft = -W / 2 - offset * 0.7;

  return (
    <group name="blueprint-dimensions-mm">
      {/* Width line (front bottom edge) */}
      <Line
        points={[
          [-W / 2, yBottom, D / 2],
          [W / 2, yBottom, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1.6}
      />
      <Line
        points={[
          [-W / 2, -H / 2, D / 2],
          [-W / 2, yBottom - 0.04, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [W / 2, -H / 2, D / 2],
          [W / 2, yBottom - 0.04, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <LabelBadge3D
        position={[0, yBottom - 0.05, D / 2]}
        text={`W: ${width} mm`}
        tone="cyan"
        heightScale={0.028}
      />

      {/* Height line (right front vertical edge) */}
      <Line
        points={[
          [xRight, -H / 2, D / 2],
          [xRight, H / 2, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1.6}
      />
      <Line
        points={[
          [W / 2, -H / 2, D / 2],
          [xRight + 0.04, -H / 2, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [W / 2, H / 2, D / 2],
          [xRight + 0.04, H / 2, D / 2],
        ]}
        color="#38bdf8"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <LabelBadge3D
        position={[xRight + 0.06, 0, D / 2]}
        text={`H: ${height} mm${rackUnits ? ` (${rackUnits}U)` : ''}`}
        tone="cyan"
        heightScale={0.028}
      />

      {/* Depth line (left bottom depth edge) */}
      <Line
        points={[
          [xLeft, -H / 2, -D / 2],
          [xLeft, -H / 2, D / 2],
        ]}
        color="#8b5cf6"
        lineWidth={1.6}
      />
      <Line
        points={[
          [-W / 2, -H / 2, -D / 2],
          [xLeft - 0.04, -H / 2, -D / 2],
        ]}
        color="#8b5cf6"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <Line
        points={[
          [-W / 2, -H / 2, D / 2],
          [xLeft - 0.04, -H / 2, D / 2],
        ]}
        color="#8b5cf6"
        lineWidth={1}
        transparent
        opacity={0.55}
      />
      <LabelBadge3D
        position={[xLeft - 0.06, -H / 2, 0]}
        text={`D: ${depth} mm`}
        tone="violet"
        heightScale={0.028}
      />
    </group>
  );
}

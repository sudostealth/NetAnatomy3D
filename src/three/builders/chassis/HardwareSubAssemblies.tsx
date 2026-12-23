import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { FaceElementData } from '../../../data/schemas';
import { mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import { getLedMaterial, getPbrMaterialLibrary } from '../../materials/pbrLibrary';
import { prefersReducedMotion } from '../../glSupport';
import type { LedScenario } from '../../../store/useAppStore';

interface HardwareElementProps {
  element: FaceElementData;
  ledPowerOn: boolean;
  ledPonActive: boolean;
  ledLosAlarm: boolean;
  ledScenario: LedScenario;
  isHighlighted: boolean;
}

export function LedElementMesh({
  element,
  ledPowerOn,
  ledPonActive,
  ledLosAlarm,
  ledScenario,
}: HardwareElementProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};
  const label = (props.labelText ?? element.id).toUpperCase();
  const baseColor = (props.ledColor ?? 'green') as 'green' | 'amber' | 'red' | 'blue' | 'cyan' | 'white';
  const count = Math.max(1, props.portCount ?? 1);
  const pitch = props.pitchMM ?? 4.5;

  const isLosLed = label.includes('LOS') || label.includes('ALM') || label.includes('FAULT') || props.ledRole === 'los' || props.ledRole === 'alm';
  const isPonLed = label.includes('PON') || props.ledRole === 'pon';
  const isPwrLed = label.includes('PWR') || props.ledRole === 'pwr';

  const isFlapping = ledScenario === 'link-flapping' || ledScenario === 'flapping';
  const isOverheat = ledScenario === 'overheat' || ledScenario === 'overheating';

  const activeColor: typeof baseColor =
    isLosLed && (ledLosAlarm || ledScenario === 'los' || ledScenario === 'rogue-onu' || isOverheat || ledScenario === 'psu-fail')
      ? 'red'
      : (ledScenario === '100m-negotiation' || ledScenario === 'firmware-upgrade' || isFlapping) && !isPwrLed
        ? 'amber'
        : baseColor;

  const isStaticActive =
    ledPowerOn &&
    (isPwrLed
      ? ledScenario !== 'psu-fail'
      : isLosLed
        ? ledLosAlarm || ledScenario === 'los' || ledScenario === 'rogue-onu' || isOverheat || ledScenario === 'psu-fail'
        : isPonLed
          ? ledPonActive && ledScenario !== 'los' && ledScenario !== 'link-down'
          : ledScenario !== 'los' && ledScenario !== 'link-down');

  const shouldBlink =
    ledPowerOn &&
    !reducedMotion &&
    ((isFlapping && !isPwrLed) ||
      (ledScenario === 'los' && isLosLed) ||
      (ledScenario === 'high-traffic' && !isPwrLed && !isLosLed) ||
      (ledScenario === 'booting') ||
      (ledScenario === 'firmware-upgrade' && !isLosLed) ||
      (isOverheat && isLosLed) ||
      (ledScenario === 'psu-fail' && (isPwrLed || isLosLed)) ||
      (ledScenario === 'rogue-onu' && (isLosLed || isPonLed)));

  const matOn = useMemo(() => getLedMaterial(activeColor, true), [activeColor]);
  const matOff = useMemo(() => getLedMaterial(activeColor, false), [activeColor]);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;
    if (!shouldBlink) {
      meshRef.current.material = isStaticActive ? matOn : matOff;
      return;
    }
    const freq =
      ledScenario === 'rogue-onu' || ledScenario === 'high-traffic'
        ? 8
        : isFlapping
          ? 8
          : ledScenario === 'firmware-upgrade'
            ? 2
            : 4;
    const on = Math.sin(clock.getElapsedTime() * freq * Math.PI) > 0;
    meshRef.current.material = on ? matOn : matOff;
  });

  // Signature circular ceiling AP status LED ring (U6-Pro / EAP610)
  if (props.isRing) {
    const outerR = mm((props.diameterMM ?? 38) / 2);
    const innerR = outerR * 0.84;
    return (
      <group>
        <mesh position={[0, 0, mm(0.35)]} ref={meshRef} material={isStaticActive ? matOn : matOff}>
          <ringGeometry args={[innerR, outerR, 40]} />
        </mesh>
      </group>
    );
  }

  const radius = mm(Math.min(1.05, Math.max(0.65, (element.w ?? 2.2) * 0.22)));

  return (
    <group>
      {Array.from({ length: count }, (_, idx) => {
        const lx = (idx - (count - 1) / 2) * mm(pitch);
        return (
          <group key={idx} position={[lx, 0, 0]}>
            {/* Recessed dark bezel ring around physical LED aperture */}
            <mesh
              position={[0, 0, mm(0.16)]}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.cavityDark}
            >
              <cylinderGeometry args={[radius * 1.48, radius * 1.55, mm(0.45), 14]} />
            </mesh>
            {/* Small physical 2–3 mm dome/flat LED lens */}
            <mesh
              ref={idx === 0 ? meshRef : undefined}
              position={[0, 0, mm(0.32)]}
              rotation={[Math.PI / 2, 0, 0]}
              material={isStaticActive ? matOn : matOff}
            >
              <cylinderGeometry args={[radius, radius * 1.04, mm(0.75), 14]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function ButtonElementMesh({
  element,
  isHighlighted,
}: {
  element: FaceElementData;
  isHighlighted: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};
  const style = props.buttonStyle ?? 'push';
  const [pressed, setPressed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const plungerRef = useRef<THREE.Mesh>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useFrame((_, delta) => {
    if (!plungerRef.current) return;
    const targetZ = pressed ? mm(-0.7) : mm(0.8);
    plungerRef.current.position.z = THREE.MathUtils.damp(
      plungerRef.current.position.z,
      targetZ,
      18,
      delta,
    );
  });

  const bw = mm(element.w ?? 5);
  const bh = mm(element.h ?? 5);

  const triggerPress = () => {
    setPressed(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setPressed(false), 260);
  };

  return (
    <group
      onClick={(e) => {
        e.stopPropagation();
        triggerPress();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        setHovered(false);
      }}
    >
      {isHighlighted && (
        <mesh position={[0, 0, mm(0.2)]}>
          <planeGeometry args={[bw + mm(3), bh + mm(3)]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}

      {style === 'recessed-pinhole' ? (
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(0.15)]} material={mats.darkAbsMatte}>
            <cylinderGeometry args={[mm(1.8), mm(1.8), mm(0.6), 14]} />
          </mesh>
          <mesh
            ref={plungerRef}
            rotation={[Math.PI / 2, 0, 0]}
            position={[0, 0, mm(0.25)]}
            material={mats.cavityDark}
          >
            <cylinderGeometry args={[mm(0.85), mm(0.85), mm(0.9), 12]} />
          </mesh>
        </group>
      ) : style === 'rocker' ? (
        <group>
          <mesh position={[0, 0, mm(0.4)]} material={mats.darkAbsMatte}>
            <boxGeometry args={[bw, bh, mm(1.6)]} />
          </mesh>
          <mesh ref={plungerRef} position={[0, 0, mm(1.1)]} rotation={[0.14, 0, 0]} material={mats.absPlasticGlossy}>
            <boxGeometry args={[bw * 0.78, bh * 0.78, mm(2.2)]} />
          </mesh>
        </group>
      ) : (
        <group>
          <mesh position={[0, 0, mm(0.2)]} material={mats.darkAbsMatte}>
            <boxGeometry args={[bw + mm(1.2), bh + mm(1.2), mm(0.9)]} />
          </mesh>
          <mesh ref={plungerRef} position={[0, 0, mm(0.8)]} material={mats.slatePowderCoat}>
            <boxGeometry args={[bw * 0.85, bh * 0.85, mm(1.8)]} />
          </mesh>
        </group>
      )}

      {(hovered || pressed) && (
        <LabelBadge3D
          position={[0, mm(6), mm(4)]}
          text={`${props.labelText ?? element.id} ${pressed ? '· Pressed' : '· Click to test'}`}
          tone="cyan"
          heightScale={0.028}
        />
      )}
    </group>
  );
}

export function VentElementInstanced({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const props = element.props ?? {};
  const pattern = props.ventPattern ?? 'slots';
  const totalW = element.w ?? 36;
  const totalH = element.h ?? 18;
  const cols = Math.max(1, props.cols ?? (pattern === 'slots' ? 8 : 6));
  const rows = Math.max(1, props.rows ?? (pattern === 'slots' ? 2 : 3));
  const count = rows * cols;

  const geometry = useMemo(() => {
    const slotW = mm(Math.max(1.2, (totalW / cols) * 0.56));
    const slotH = mm(Math.max(1.2, (totalH / rows) * 0.62));
    if (pattern === 'circles' || pattern === 'honeycomb') {
      const r = Math.min(slotW, slotH) * 0.45;
      const g = new THREE.CylinderGeometry(r, r, mm(0.8), pattern === 'honeycomb' ? 6 : 12);
      g.rotateX(Math.PI / 2);
      return g;
    }
    return new THREE.BoxGeometry(slotW, slotH, mm(0.8));
  }, [cols, pattern, rows, totalH, totalW]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const stepX = mm(totalW / Math.max(1, cols));
    const stepY = mm(totalH / Math.max(1, rows));
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const stagger = pattern === 'honeycomb' && r % 2 === 1 ? stepX * 0.35 : 0;
        dummy.position.set(
          (c - (cols - 1) / 2) * stepX + stagger,
          ((rows - 1) / 2 - r) * stepY,
          mm(0.15),
        );
        dummy.updateMatrix();
        mesh.setMatrixAt(i++, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [cols, pattern, rows, totalH, totalW]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, mats.cavityDark, count]}
      receiveShadow
    />
  );
}

export function FanElementMesh({
  element,
  ledPowerOn,
}: {
  element: FaceElementData;
  ledPowerOn: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const rotorRef = useRef<THREE.Group>(null);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const props = element.props ?? {};
  const diameter = props.diameterMM ?? Math.min(element.w ?? 36, element.h ?? 36);
  const blades = props.bladeCount ?? 7;
  const r = mm(diameter / 2);

  useFrame((_, delta) => {
    if (!rotorRef.current || !ledPowerOn || reducedMotion) return;
    rotorRef.current.rotation.z -= delta * 14;
  });

  return (
    <group>
      {/* Square fan mounting frame */}
      <mesh position={[0, 0, mm(0.2)]} material={mats.darkAbsMatte}>
        <boxGeometry args={[r * 2.15, r * 2.15, mm(1.2)]} />
      </mesh>
      {/* Circular dark air bore */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(0.35)]} material={mats.cavityDark}>
        <cylinderGeometry args={[r * 0.92, r * 0.92, mm(1.4), 24]} />
      </mesh>
      {/* Spinning blades */}
      <group ref={rotorRef} position={[0, 0, mm(0.65)]}>
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.slatePowderCoat}>
          <cylinderGeometry args={[r * 0.28, r * 0.28, mm(1.1), 14]} />
        </mesh>
        {Array.from({ length: blades }, (_, i) => {
          const angle = (i / blades) * Math.PI * 2;
          return (
            <group key={i} rotation={[0, 0, angle]}>
              <mesh
                position={[r * 0.54, 0, 0]}
                rotation={[0.42, 0, 0]}
                material={mats.darkAbsMatte}
              >
                <boxGeometry args={[r * 0.56, r * 0.22, mm(0.45)]} />
              </mesh>
            </group>
          );
        })}
      </group>
      {/* Protective concentric wire finger guard */}
      {[0.42, 0.68, 0.9].map((ratio, idx) => (
        <mesh key={idx} position={[0, 0, mm(1.35)]} material={mats.nickelPlated}>
          <torusGeometry args={[r * ratio, mm(0.32), 6, 24]} />
        </mesh>
      ))}
    </group>
  );
}

export function PsuBayMesh({
  element,
  ledPowerOn,
}: {
  element: FaceElementData;
  ledPowerOn: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};
  const bw = mm(element.w ?? 72);
  const bh = mm(element.h ?? 34);
  const psuType = props.psuType ?? 'ac-iec';

  return (
    <group>
      {/* Modular PSU cartridge plate */}
      <mesh position={[0, 0, mm(0.4)]} material={mats.galvanizedSteel} castShadow>
        <boxGeometry args={[bw, bh, mm(1.8)]} />
      </mesh>
      {/* Pull handle */}
      <mesh position={[bw * 0.34, 0, mm(2.6)]} material={mats.lcBlueHousing} castShadow>
        <boxGeometry args={[mm(5), bh * 0.64, mm(3.4)]} />
      </mesh>
      {/* Status LED */}
      <mesh
        position={[-bw * 0.38, bh * 0.28, mm(1.4)]}
        material={getLedMaterial('green', ledPowerOn)}
      >
        <boxGeometry args={[mm(2.2), mm(2.2), mm(0.8)]} />
      </mesh>
      {/* Power inlet inside PSU module */}
      {psuType === 'dual-ac-dc' ? (
        <group>
          {/* Vertical divider seam between redundant A/B modules */}
          <mesh position={[0, 0, mm(1.35)]} material={mats.cavityDark}>
            <boxGeometry args={[mm(1.6), bh * 0.94, mm(1.2)]} />
          </mesh>
          {/* Left & Right redundant module bays */}
          {[-bw * 0.25, bw * 0.25].map((bx, idx) => (
            <group key={idx} position={[bx, 0, mm(1.45)]}>
              <mesh position={[bw * 0.14, 0, mm(1.2)]} material={mats.lcBlueHousing} castShadow>
                <boxGeometry args={[mm(4.2), bh * 0.58, mm(3.0)]} />
              </mesh>
              <mesh
                position={[-bw * 0.16, bh * 0.28, 0]}
                material={getLedMaterial('green', ledPowerOn)}
              >
                <boxGeometry args={[mm(2.2), mm(2.2), mm(0.8)]} />
              </mesh>
              <mesh position={[-bw * 0.04, 0, 0]} material={mats.darkAbsMatte}>
                <boxGeometry args={[Math.min(bw * 0.28, mm(25)), Math.min(bh * 0.52, mm(17.5)), mm(1.6)]} />
              </mesh>
              <mesh position={[-bw * 0.04, 0, mm(0.4)]} material={mats.cavityDark}>
                <boxGeometry args={[Math.min(bw * 0.23, mm(21)), Math.min(bh * 0.42, mm(13.5)), mm(1.8)]} />
              </mesh>
            </group>
          ))}
        </group>
      ) : psuType === 'dc-48v' ? (
        <group position={[-bw * 0.1, 0, mm(1.6)]}>
          <mesh material={mats.scGreenHousing}>
            <boxGeometry args={[mm(18), mm(10), mm(2.4)]} />
          </mesh>
          {[-mm(4.5), mm(4.5)].map((tx, i) => (
            <mesh key={i} position={[tx, 0, mm(1.4)]} material={mats.brassTerminal}>
              <boxGeometry args={[mm(3.5), mm(3.5), mm(1.0)]} />
            </mesh>
          ))}
        </group>
      ) : psuType !== 'blank' ? (
        <group position={[-bw * 0.08, 0, mm(1.4)]}>
          <mesh material={mats.darkAbsMatte}>
            <boxGeometry args={[mm(25), mm(17.5), mm(1.6)]} />
          </mesh>
          <mesh position={[0, 0, mm(0.4)]} material={mats.cavityDark}>
            <boxGeometry args={[mm(21), mm(13.5), mm(1.8)]} />
          </mesh>
          {[
            [-mm(6), -mm(2)],
            [mm(6), -mm(2)],
            [0, mm(3)],
          ].map(([px, py], i) => (
            <mesh key={i} position={[px, py, mm(1.0)]} material={mats.brassTerminal}>
              <boxGeometry args={[mm(1.8), mm(3.8), mm(2.2)]} />
            </mesh>
          ))}
        </group>
      ) : null}
    </group>
  );
}

export function BlankPanelMesh({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const bw = mm(element.w ?? 180);
  const bh = mm(element.h ?? 36);
  const isVertical = element.props?.orientation === 'vertical' || bh > bw * 1.4;
  const screwOffset = isVertical ? bh * 0.42 : bw * 0.44;

  return (
    <group>
      {/* Filler plate body */}
      <mesh position={[0, 0, mm(0.35)]} material={mats.slatePowderCoat} castShadow>
        <boxGeometry args={[bw, bh, mm(1.6)]} />
      </mesh>
      {/* Recessed inner framing seam */}
      <mesh position={[0, 0, mm(1.0)]} material={mats.cavityDark}>
        <boxGeometry args={[bw * 0.9, bh * 0.86, mm(0.4)]} />
      </mesh>
      <mesh position={[0, 0, mm(1.22)]} material={mats.brushedAluminium}>
        <boxGeometry args={[bw * 0.86, bh * 0.8, mm(0.45)]} />
      </mesh>
      {/* Captive knurled thumbscrews */}
      {[-1, 1].map((sign) => (
        <mesh
          key={sign}
          position={isVertical ? [0, sign * screwOffset, mm(1.9)] : [sign * screwOffset, 0, mm(1.9)]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.nickelPlated}
        >
          <cylinderGeometry args={[mm(2.6), mm(2.6), mm(2.4), 12]} />
        </mesh>
      ))}
    </group>
  );
}

export function LcdPanelMesh({
  element,
  ledPowerOn,
}: {
  element: FaceElementData;
  ledPowerOn: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const bw = mm(element.w ?? 64);
  const bh = mm(element.h ?? 22);
  const linesKey = Array.isArray(element.props?.lcdLines)
    ? element.props.lcdLines.join('\n')
    : 'SYS OK\nTEMP 34C';

  const screenTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = ledPowerOn ? '#0c242b' : '#0b0f13';
      ctx.fillRect(0, 0, 256, 96);
      if (ledPowerOn) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(4, 4, 248, 88);
        const lines = linesKey.split('\n').slice(0, 2);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '600 22px "JetBrains Mono", monospace';
        ctx.textBaseline = 'middle';
        lines.forEach((line, idx) => {
          ctx.fillText(line.slice(0, 18), 16, lines.length === 1 ? 48 : idx === 0 ? 33 : 65);
        });
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [ledPowerOn, linesKey]);

  useEffect(() => () => screenTex.dispose(), [screenTex]);

  return (
    <group>
      {/* Matte dark bezel frame */}
      <mesh position={[0, 0, mm(0.4)]} material={mats.darkAbsMatte} castShadow>
        <boxGeometry args={[bw, bh, mm(1.6)]} />
      </mesh>
      {/* Recessed backlit LCD viewport (controlled muted brightness to avoid bloom wash) */}
      <mesh position={[0, 0, mm(1.26)]}>
        <planeGeometry args={[bw * 0.88, bh * 0.78]} />
        <meshStandardMaterial
          map={screenTex}
          emissive={ledPowerOn ? '#38bdf8' : '#000000'}
          emissiveMap={screenTex}
          emissiveIntensity={ledPowerOn ? 0.62 : 0}
          roughness={0.28}
          metalness={0.05}
        />
      </mesh>
    </group>
  );
}

export function LineCardSlotMesh({
  element,
  ledPowerOn,
}: {
  element: FaceElementData;
  ledPowerOn: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const bw = mm(element.w ?? 180);
  const bh = mm(element.h ?? 36);
  const isVertical = element.props?.orientation === 'vertical' || bh > bw * 1.4;
  const isBlank = Boolean(element.props?.isBlank);

  if (isBlank) {
    return <BlankPanelMesh element={element} />;
  }

  return (
    <group>
      <mesh position={[0, 0, mm(0.3)]} material={mats.brushedAluminium}>
        <boxGeometry args={[bw, bh, mm(1.4)]} />
      </mesh>
      {/* Top & bottom (or left & right) card ejector levers */}
      {[-1, 1].map((sign) => (
        <group
          key={sign}
          position={
            isVertical
              ? [0, sign * bh * 0.45, mm(1.6)]
              : [sign * bw * 0.47, 0, mm(1.6)]
          }
        >
          <mesh material={mats.darkAbsMatte} castShadow>
            <boxGeometry
              args={
                isVertical
                  ? [bw * 0.74, mm(5.2), mm(2.8)]
                  : [mm(4.5), bh * 0.72, mm(2.8)]
              }
            />
          </mesh>
          <mesh
            position={isVertical ? [bw * 0.28, 0, mm(0.9)] : [0, bh * 0.34, mm(0.9)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.nickelPlated}
          >
            <cylinderGeometry args={[mm(1.8), mm(1.8), mm(1.2), 10]} />
          </mesh>
        </group>
      ))}
      {/* Inner divider vents / card face recess */}
      <mesh position={[0, 0, mm(0.98)]} material={mats.cavityDark}>
        <boxGeometry args={[isVertical ? bw * 0.62 : bw * 0.78, isVertical ? bh * 0.72 : bh * 0.56, mm(0.4)]} />
      </mesh>
      {/* Card RUN LED */}
      <mesh
        position={isVertical ? [-bw * 0.22, bh * 0.39, mm(1.25)] : [-bw * 0.42, bh * 0.25, mm(1.25)]}
        material={getLedMaterial('green', ledPowerOn)}
      >
        <boxGeometry args={[mm(2.2), mm(2.2), mm(0.7)]} />
      </mesh>
    </group>
  );
}

export function RackEarMesh({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const earW = mm(element.w ?? 20);
  const earH = mm(element.h ?? 43);
  const thick = mm(2.8);

  const earGeo = useMemo(() => {
    const hw = earW / 2;
    const hh = earH / 2;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hh);
    shape.lineTo(hw, -hh);
    shape.lineTo(hw, hh);
    shape.lineTo(-hw, hh);
    shape.closePath();

    // Standard EIA-310 elongated oval cage-nut slots
    const slotOffsetsY = earH > mm(70) ? [-hh * 0.65, -hh * 0.22, hh * 0.22, hh * 0.65] : [-hh * 0.56, hh * 0.56];
    for (const sy of slotOffsetsY) {
      const sw = mm(5.2);
      const sh = mm(3.2);
      const hole = new THREE.Path();
      hole.moveTo(-sw / 2, sy - sh / 2);
      hole.lineTo(sw / 2, sy - sh / 2);
      hole.lineTo(sw / 2, sy + sh / 2);
      hole.lineTo(-sw / 2, sy + sh / 2);
      hole.closePath();
      shape.holes.push(hole);
    }

    const g = new THREE.ExtrudeGeometry(shape, {
      depth: thick,
      bevelEnabled: true,
      bevelSize: mm(0.35),
      bevelThickness: mm(0.35),
      bevelSegments: 2,
    });
    g.center();
    return g;
  }, [earH, earW, thick]);

  useEffect(() => () => earGeo.dispose(), [earGeo]);

  return <mesh geometry={earGeo} material={mats.slatePowderCoat} castShadow receiveShadow />;
}

export function WallBracketMesh({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};

  if (props.isCeilingRing) {
    const outerR = mm((props.diameterMM ?? 112) / 2);
    return (
      <group position={[0, 0, mm(0.4)]}>
        <mesh material={mats.galvanizedSteel}>
          <ringGeometry args={[outerR * 0.78, outerR, 36]} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const ang = (i * Math.PI) / 2 + Math.PI / 4;
          return (
            <mesh
              key={i}
              position={[Math.cos(ang) * outerR * 0.88, Math.sin(ang) * outerR * 0.88, mm(0.4)]}
              rotation={[0, 0, ang]}
              material={mats.cavityDark}
            >
              <boxGeometry args={[mm(5), mm(11), mm(1.2)]} />
            </mesh>
          );
        })}
      </group>
    );
  }

  // Keyhole wall-mount slot
  return (
    <group position={[0, 0, mm(0.2)]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.cavityDark}>
        <cylinderGeometry args={[mm(4.0), mm(4.0), mm(1.2), 14]} />
      </mesh>
      <mesh position={[0, mm(4.2), 0]} material={mats.cavityDark}>
        <boxGeometry args={[mm(3.8), mm(7.5), mm(1.2)]} />
      </mesh>
    </group>
  );
}

export function FootMesh({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const r = mm((element.w ?? 10) / 2);
  return (
    <mesh position={[0, 0, mm(1.0)]} rotation={[Math.PI / 2, 0, 0]} material={mats.rubberBoot} castShadow>
      <cylinderGeometry args={[r * 0.92, r, mm(2.2), 16]} />
    </mesh>
  );
}

export function AntennaMesh({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};
  const rawLength = typeof props.lengthMM === 'number' ? props.lengthMM : 135;
  const len = mm(rawLength);
  const w = mm(element.w ?? 11);
  const angleRad = THREE.MathUtils.degToRad(props.angleDeg ?? 18);
  const bladeMat = props.antennaColor === 'dark' ? mats.darkAbsMatte : mats.whiteAbsMatte;

  return (
    <group rotation={[angleRad, 0, 0]}>
      {/* Swivel knuckle joint */}
      <mesh position={[0, 0, mm(4)]} rotation={[Math.PI / 2, 0, 0]} material={mats.darkAbsMatte}>
        <cylinderGeometry args={[mm(4.5), mm(4.5), mm(9), 14]} />
      </mesh>
      {/* Articulated 5 dBi dipole paddle */}
      <mesh position={[0, len / 2, mm(7)]} material={bladeMat} castShadow>
        <boxGeometry args={[w, len, mm(4.2)]} />
      </mesh>
    </group>
  );
}

export function GroundStudMesh() {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  return (
    <group>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(1.5)]} material={mats.brassTerminal}>
        <cylinderGeometry args={[mm(3.4), mm(3.4), mm(3.2), 6]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(3.2)]} material={mats.nickelPlated}>
        <cylinderGeometry args={[mm(1.8), mm(1.8), mm(2.6), 12]} />
      </mesh>
    </group>
  );
}

export function ScrewInstancedMesh({
  elements,
}: {
  elements: Array<{ pos: [number, number, number]; rot: [number, number, number] }>;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(mm(1.8), mm(1.8), mm(0.8), 10);
    g.rotateX(Math.PI / 2);
    return g;
  }, []);

  useEffect(() => () => geo.dispose(), [geo]);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || elements.length === 0) return;
    const dummy = new THREE.Object3D();
    elements.forEach((item, idx) => {
      dummy.position.set(item.pos[0], item.pos[1], item.pos[2]);
      dummy.rotation.set(item.rot[0], item.rot[1], item.rot[2]);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [elements]);

  if (elements.length === 0) return null;

  return <instancedMesh ref={meshRef} args={[geo, mats.nickelPlated, elements.length]} />;
}

export function DipSwitchBankMesh({ element }: { element: FaceElementData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};
  const pins = Math.max(1, Math.min(8, Number(props.cols ?? props.portCount ?? 2)));
  const positions = Array.isArray(props.positions) ? props.positions : [];
  const bw = mm(element.w ?? Math.max(7.2, pins * 2.54 + 2.2));
  const bh = mm(element.h ?? 6.2);
  const slotW = mm(1.1);
  const slotH = bh * 0.62;
  const pitch = mm(2.54);

  return (
    <group>
      {/* Recessed red/dark DIP switch housing */}
      <mesh position={[0, 0, mm(0.35)]} material={mats.darkAbsMatte} castShadow>
        <boxGeometry args={[bw, bh, mm(1.4)]} />
      </mesh>
      <mesh position={[0, 0, mm(0.95)]} material={mats.cavityDark}>
        <boxGeometry args={[bw * 0.88, bh * 0.78, mm(0.5)]} />
      </mesh>
      {Array.from({ length: pins }, (_, idx) => {
        const px = (idx - (pins - 1) / 2) * pitch;
        const isUp = Boolean(positions[idx]);
        const actuatorY = isUp ? slotH * 0.24 : -slotH * 0.24;
        return (
          <group key={idx} position={[px, 0, mm(1.0)]}>
            <mesh material={mats.cavityDark}>
              <boxGeometry args={[slotW, slotH, mm(0.6)]} />
            </mesh>
            <mesh position={[0, actuatorY, mm(0.55)]} material={mats.whiteAbsMatte}>
              <boxGeometry args={[mm(0.95), slotH * 0.44, mm(1.2)]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}


import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { getLedMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';
import { prefersReducedMotion } from '../glSupport';
import type { LedRuntimeState } from './types';

export type LedVisualBehavior =
  | 'off'
  | 'green'
  | 'amber'
  | 'red'
  | 'blue'
  | 'cyan'
  | 'blink-slow'
  | 'blink-fast';

interface LedIndicatorProps {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  ledState: LedRuntimeState;
  isHighlighted: boolean;
  isDisc?: boolean;
  paused?: boolean;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

function resolveLedColorAndMode(
  labelToken: string,
  elColor: string,
  ledState: LedRuntimeState,
): { color: 'green' | 'amber' | 'red' | 'blue' | 'cyan'; behavior: LedVisualBehavior } {
  const tok = labelToken.toUpperCase();
  const baseColor: 'green' | 'amber' | 'red' | 'blue' | 'cyan' = elColor
    .toLowerCase()
    .includes('blue')
    ? 'blue'
    : elColor.toLowerCase().includes('cyan')
      ? 'cyan'
      : elColor.toLowerCase().includes('amber')
        ? 'amber'
        : elColor.toLowerCase().includes('red')
          ? 'red'
          : 'green';

  if (!ledState.powerOn) {
    return { color: baseColor, behavior: 'off' };
  }

  if (tok.includes('PWR2')) {
    if (ledState.scenario === 'psu-fail') {
      return { color: 'red', behavior: 'off' };
    }
  }

  if (tok.includes('LOS') || tok.includes('ALM') || tok.includes('FAULT')) {
    if (ledState.scenario === 'los' || ledState.scenario === 'rogue-onu') {
      return { color: 'red', behavior: 'blink-fast' };
    }
    if (ledState.scenario === 'overheating' || ledState.scenario === 'psu-fail') {
      return { color: 'amber', behavior: 'blink-fast' };
    }
    return { color: 'red', behavior: 'off' };
  }

  if (tok.includes('PON')) {
    if (ledState.scenario === 'los' || ledState.scenario === 'link-down') {
      return { color: 'green', behavior: 'off' };
    }
    if (ledState.scenario === 'flapping') return { color: 'amber', behavior: 'blink-fast' };
    if (ledState.scenario === 'rogue-onu') return { color: 'amber', behavior: 'blink-slow' };
    return { color: 'green', behavior: ledState.ponActive ? 'green' : 'off' };
  }

  if (tok.includes('LINK') || tok.includes('LAN') || tok.includes('WAN') || tok.includes('FX')) {
    if (ledState.scenario === 'link-down' || ledState.scenario === 'los') {
      return { color: baseColor, behavior: 'off' };
    }
    if (ledState.scenario === 'flapping') return { color: 'amber', behavior: 'blink-fast' };
    return { color: baseColor, behavior: 'blink-slow' };
  }

  if (tok.includes('PWR') || tok.includes('POWER') || tok.includes('DC')) {
    if (ledState.scenario === 'psu-fail') {
      return { color: 'amber', behavior: 'blink-slow' };
    }
    return { color: baseColor === 'blue' ? 'blue' : 'green', behavior: baseColor === 'blue' ? 'blue' : 'green' };
  }

  if (tok.includes('USR') || tok.includes('SYS') || tok.includes('RUN') || tok.includes('NET') || tok.includes('WLAN') || tok.includes('STATUS')) {
    if (ledState.scenario === 'overheating') return { color: 'red', behavior: 'blink-fast' };
    if (ledState.scenario === 'psu-fail') return { color: 'amber', behavior: 'blink-slow' };
    if (ledState.scenario === 'flapping') return { color: 'amber', behavior: 'blink-fast' };
    if (ledState.scenario === 'link-down') return { color: baseColor, behavior: baseColor };
    return { color: baseColor, behavior: 'blink-slow' };
  }

  return { color: baseColor, behavior: baseColor };
}

function splitLedBankLabels(label: string, count: number): string[] {
  const tokens = label
    .split(/[·/\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (count <= 1) return [label || 'LED'];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    out.push(tokens[i] ?? `${tokens[0] ?? 'LED'}-${i + 1}`);
  }
  return out;
}

export function LedIndicator({
  parsed,
  position,
  rotation,
  ledState,
  isHighlighted,
  isDisc = false,
  paused = false,
  onSelect,
  onHover,
  onMeasureClick,
}: LedIndicatorProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const { invalidate } = useThree();
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const meshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const el = parsed.element;

  const isRing =
    isDisc ||
    el.id.includes('ring') ||
    el.label.toLowerCase().includes('ring') ||
    (el.shape === 'round' && el.size.widthMM >= 24);

  const count = isRing ? 1 : parsed.count;
  const labels = useMemo(() => splitLedBankLabels(el.label, count), [count, el.label]);
  const w = mm(el.size.widthMM);
  const h = mm(el.size.heightMM);

  const specs = useMemo(
    () => labels.map((lbl) => resolveLedColorAndMode(lbl, el.color, ledState)),
    [el.color, labels, ledState],
  );

  const hasBlink = specs.some(
    (s) => s.behavior === 'blink-fast' || s.behavior === 'blink-slow',
  );

  useFrame(({ clock }) => {
    if (!hasBlink || reducedMotion || paused) return;
    const t = clock.getElapsedTime();
    let anyAnimated = false;

    specs.forEach((spec, idx) => {
      const mesh = meshRefs.current[idx];
      if (!mesh) return;
      if (spec.behavior === 'blink-fast' || spec.behavior === 'blink-slow') {
        anyAnimated = true;
        const hz = spec.behavior === 'blink-fast' ? 6.5 : 1.8;
        const on = Math.sin(t * Math.PI * 2 * hz) > -0.15;
        mesh.material = getLedMaterial(spec.color, on);
      }
    });

    if (anyAnimated) {
      invalidate();
    }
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
      {isRing ? (
        <Select enabled={isHighlighted}>
          <mesh
            ref={(node) => {
              meshRefs.current[0] = node;
            }}
            position={[0, 0, mm(0.8)]}
            material={getLedMaterial(
              specs[0].color,
              specs[0].behavior !== 'off',
            )}
          >
            <torusGeometry args={[mm(el.size.widthMM * 0.48), mm(1.5), 12, 48]} />
          </mesh>
        </Select>
      ) : (
        <group>
          {/* Dark light-pipe bezel frame */}
          <mesh position={[0, 0, mm(0.15)]} material={mats.absPlasticGlossy}>
            <boxGeometry args={[Math.max(w, mm(4)), Math.max(h, mm(3.2)), mm(1.0)]} />
          </mesh>

          <Select enabled={isHighlighted}>
            <group>
              {specs.map((spec, idx) => {
                const lx = count > 1 ? ((idx + 0.5) / count - 0.5) * w * 0.88 : 0;
                const dotRadius = mm(Math.min(1.35, Math.max(0.85, (el.size.widthMM / count) * 0.24)));
                const active = spec.behavior !== 'off';
                return (
                  <mesh
                    key={idx}
                    ref={(node) => {
                      meshRefs.current[idx] = node;
                    }}
                    position={[lx, 0, mm(0.7)]}
                    rotation={[Math.PI / 2, 0, 0]}
                    material={getLedMaterial(spec.color, active)}
                  >
                    <cylinderGeometry args={[dotRadius, dotRadius, mm(1.0), 12]} />
                  </mesh>
                );
              })}
            </group>
          </Select>
        </group>
      )}
    </group>
  );
}

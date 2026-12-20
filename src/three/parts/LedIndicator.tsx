import { useMemo } from 'react';
import { type ThreeEvent } from '@react-three/fiber';
import { Select } from '@react-three/postprocessing';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { getPbrMaterialLibrary } from '../materials/pbrLibrary';
import { LedNode3D } from '../led/LedNode3D';
import {
  inferLedRole,
  normalizeBaseLedColor,
  resolveLedBehavior,
} from '../led/scenarioMatrix';
import type { LedRuntimeState } from './types';

interface LedIndicatorProps {
  parsed: ParsedReferenceElement;
  position: [number, number, number];
  rotation: [number, number, number];
  ledState: LedRuntimeState;
  isHighlighted: boolean;
  isDisc?: boolean;
  paused?: boolean;
  lowQuality?: boolean;
  realLightBudgetRemaining?: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onHoverLed?: (id: string | null) => void;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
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
  lowQuality = false,
  realLightBudgetRemaining = 0,
  onSelect,
  onHover,
  onHoverLed,
  onMeasureClick,
}: LedIndicatorProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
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

  const deviceType = ledState.deviceType ?? 'switch';
  const baseColor = useMemo(() => normalizeBaseLedColor(el.color), [el.color]);

  const specs = useMemo(
    () =>
      labels.map((lbl) => {
        const role = inferLedRole(lbl, el.id);
        return {
          label: lbl,
          role,
          behavior: resolveLedBehavior(
            deviceType,
            role,
            ledState.scenario,
            baseColor,
            ledState.powerOn,
            Boolean(ledState.isVerified ?? el.verified),
          ),
        };
      }),
    [baseColor, deviceType, el.id, el.verified, labels, ledState.isVerified, ledState.powerOn, ledState.scenario],
  );

  const sizeBoost = ledState.sizeBoost ?? 1;
  const trafficLoad = ledState.trafficLoad ?? 0.45;
  const scenarioStartMs = ledState.scenarioStartMs ?? 0;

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
        onHoverLed?.(el.id);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'auto';
        onHover(null);
        onHoverLed?.(null);
      }}
    >
      {isRing ? (
        <Select enabled={isHighlighted}>
          <group position={[0, 0, mm(0.8)]}>
            <mesh>
              <torusGeometry args={[mm(el.size.widthMM * 0.48), mm(1.8 * sizeBoost), 14, 56]} />
              <meshStandardMaterial
                color={specs[0].behavior.pattern === 'off' ? '#1e293b' : '#38b6ff'}
                emissive={specs[0].behavior.pattern === 'off' ? '#000000' : '#38b6ff'}
                emissiveIntensity={specs[0].behavior.pattern === 'off' ? 0 : lowQuality ? 2.1 : 4.4}
                toneMapped={false}
              />
            </mesh>
            <LedNode3D
              id={`${el.id}-ring-beacon`}
              position={[0, mm(el.size.widthMM * 0.48), mm(1.2)]}
              radiusMm={2.0}
              spec={specs[0].behavior}
              scenario={ledState.scenario}
              scenarioStartMs={scenarioStartMs}
              trafficLoad={trafficLoad}
              sizeBoost={sizeBoost}
              roleIndex={0}
              hovered={isHighlighted || ledState.hoveredLedId === el.id}
              lowQuality={lowQuality}
              enableRealLight={realLightBudgetRemaining > 0}
              paused={paused}
            />
          </group>
        </Select>
      ) : (
        <group>
          {/* Dark light-pipe bezel frame */}
          <mesh position={[0, 0, mm(0.2)]} material={mats.absPlasticGlossy}>
            <boxGeometry
              args={[
                Math.max(w + mm(2.2), mm(5.6) * Math.max(1, count * 0.85)),
                Math.max(h + mm(1.6), mm(4.4)),
                mm(1.2),
              ]}
            />
          </mesh>

          <Select enabled={isHighlighted}>
            <group>
              {specs.map((spec, idx) => {
                const spacing = count > 1 ? Math.max(w * 0.88, mm(count * 3.8 * Math.min(1.4, sizeBoost))) : 0;
                const lx = count > 1 ? ((idx + 0.5) / count - 0.5) * spacing : 0;
                const dotRadiusMm = Math.min(2.1, Math.max(1.35, (el.size.widthMM / count) * 0.28));
                const nodeId = `${el.id}::${spec.label}`;
                const nodeHovered =
                  isHighlighted ||
                  ledState.hoveredLedId === el.id ||
                  ledState.hoveredLedId === nodeId;
                return (
                  <LedNode3D
                    key={nodeId}
                    id={nodeId}
                    position={[lx, 0, mm(0.95)]}
                    radiusMm={dotRadiusMm}
                    spec={spec.behavior}
                    scenario={ledState.scenario}
                    scenarioStartMs={scenarioStartMs}
                    trafficLoad={trafficLoad}
                    sizeBoost={sizeBoost}
                    roleIndex={idx}
                    hovered={nodeHovered}
                    lowQuality={lowQuality}
                    enableRealLight={idx < realLightBudgetRemaining}
                    paused={paused}
                  />
                );
              })}
            </group>
          </Select>
        </group>
      )}
    </group>
  );
}

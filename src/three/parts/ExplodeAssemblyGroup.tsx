import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { createTimeline, ANIME_EASES } from '../../anim';
import type { DevicePartsTree, PartNode } from '../../data/partsTreeSchema';
import { mm } from '../constants';
import { useAppStore } from '../../store/useAppStore';
import { publishProjectedParts, type ProjectedPartPoint } from './partsProjectionBus';

interface ExplodeAssemblyGroupProps {
  tree: DevicePartsTree;
  clippingPlanes?: THREE.Plane[];
  lowQuality?: boolean;
}

const TEMP_WORLD = new THREE.Vector3();
const TEMP_NDC = new THREE.Vector3();

function computePartTargetFactor(
  part: PartNode,
  totalParts: number,
  explodeAmount: number,
  assemblyMode: boolean,
  assemblyStep: number,
  assemblyDirection: 'assemble' | 'disassemble',
): number {
  if (assemblyMode) {
    const stepIdx = part.assemblyOrder; // 1..N
    if (assemblyDirection === 'assemble') {
      // Steps <= assemblyStep are seated (0), steps > assemblyStep remain exploded (1)
      return stepIdx <= assemblyStep ? 0 : 1;
    }
    // Disassemble: higher assemblyOrder (outermost) comes off first
    const disassembleRank = totalParts - stepIdx + 1;
    return disassembleRank <= assemblyStep ? 1 : 0;
  }

  // Staggered outer-first explode for smooth engineering breakdown
  const outerRank = (totalParts - part.assemblyOrder) / Math.max(1, totalParts - 1);
  // Outer parts (outerRank ~ 0) begin moving at t=0; innermost (outerRank ~ 1) start at t=0.35
  const start = outerRank * 0.36;
  const span = 0.64;
  return THREE.MathUtils.clamp((explodeAmount - start) / span, 0, 1);
}

interface SubMeshProps {
  part: PartNode;
  highlighted: boolean;
  dimmed: boolean;
  clippingPlanes?: THREE.Plane[];
  xrayMode: boolean;
}

function PartProceduralGeometry({
  part,
  highlighted,
  dimmed,
  clippingPlanes,
  xrayMode,
}: SubMeshProps) {
  const w = mm(part.sizeMm[0]);
  const h = Math.max(mm(1.2), mm(part.sizeMm[1]));
  const d = mm(part.sizeMm[2]);

  const opacity = dimmed ? 0.28 : xrayMode && part.kind === 'top-cover' ? 0.3 : 1;
  const transparent = opacity < 0.99;
  const emissive = highlighted ? '#22d3ee' : '#000000';
  const emissiveIntensity = highlighted ? 0.55 : 0;

  const baseMatProps = {
    transparent,
    opacity,
    clippingPlanes: clippingPlanes ?? null,
    emissive,
    emissiveIntensity,
  };

  if (part.kind === 'pcb') {
    return (
      <group>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#0f4c35" roughness={0.58} metalness={0.18} {...baseMatProps} />
        </mesh>
        {/* Subtle copper/gold bus traces */}
        <mesh position={[-w * 0.14, h * 0.52, 0]}>
          <boxGeometry args={[w * 0.52, mm(0.35), mm(2.6)]} />
          <meshStandardMaterial color="#c89d54" roughness={0.35} metalness={0.85} {...baseMatProps} />
        </mesh>
        <mesh position={[w * 0.18, h * 0.52, -d * 0.16]}>
          <boxGeometry args={[mm(2.2), mm(0.35), d * 0.44]} />
          <meshStandardMaterial color="#c89d54" roughness={0.35} metalness={0.85} {...baseMatProps} />
        </mesh>
        {/* Secondary board edge connector header */}
        <mesh position={[0, h * 0.55, d * 0.38]}>
          <boxGeometry args={[w * 0.66, mm(1.6), mm(4.2)]} />
          <meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.25} {...baseMatProps} />
        </mesh>
      </group>
    );
  }

  if (part.kind === 'soc-heatsink') {
    const finCount = Math.max(4, Math.min(8, Math.floor(part.sizeMm[0] / 9)));
    const finW = w / (finCount * 1.9);
    return (
      <group>
        {/* Silicon base plate */}
        <mesh position={[0, -h * 0.32, 0]} castShadow receiveShadow>
          <boxGeometry args={[w, h * 0.36, d]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.3} metalness={0.88} {...baseMatProps} />
        </mesh>
        {/* Extruded cooling fins */}
        {Array.from({ length: finCount }, (_, i) => {
          const fx = ((i + 0.5) / finCount - 0.5) * (w - finW);
          return (
            <mesh key={i} position={[fx, h * 0.18, 0]} castShadow>
              <boxGeometry args={[finW, h * 0.68, d * 0.96]} />
              <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.9} {...baseMatProps} />
            </mesh>
          );
        })}
      </group>
    );
  }

  if (part.kind === 'memory-ic') {
    return (
      <group>
        {[-w * 0.24, w * 0.24].map((ox, i) => (
          <mesh key={i} position={[ox, 0, 0]} castShadow>
            <boxGeometry args={[w * 0.44, h, d * 0.9]} />
            <meshStandardMaterial color="#111827" roughness={0.42} metalness={0.2} {...baseMatProps} />
          </mesh>
        ))}
      </group>
    );
  }

  if (part.kind === 'psu') {
    return (
      <group>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#9ca3af" roughness={0.44} metalness={0.78} {...baseMatProps} />
        </mesh>
        {/* Yellow SMPS transformer core */}
        <mesh position={[-w * 0.14, h * 0.16, 0]}>
          <boxGeometry args={[w * 0.34, h * 0.72, d * 0.38]} />
          <meshStandardMaterial color="#eab308" roughness={0.48} metalness={0.12} {...baseMatProps} />
        </mesh>
        {/* Isolation barrier warning stripe */}
        <mesh position={[w * 0.22, h * 0.51, 0]}>
          <boxGeometry args={[w * 0.32, mm(0.5), d * 0.82]} />
          <meshStandardMaterial color="#f97316" roughness={0.5} metalness={0.1} {...baseMatProps} />
        </mesh>
      </group>
    );
  }

  if (part.kind === 'fan') {
    const r = Math.min(w, h) * 0.44;
    return (
      <group>
        <mesh castShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#1f2937" roughness={0.58} metalness={0.2} {...baseMatProps} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r, r, d + mm(0.8), 18]} />
          <meshStandardMaterial color="#0b0f17" roughness={0.7} metalness={0.1} {...baseMatProps} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[r * 0.38, r * 0.38, d + mm(1.4), 14]} />
          <meshStandardMaterial color="#475569" roughness={0.42} metalness={0.55} {...baseMatProps} />
        </mesh>
      </group>
    );
  }

  if (part.kind === 'sfp-cages' || part.kind === 'magnetics') {
    return (
      <group>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.26} metalness={0.92} {...baseMatProps} />
        </mesh>
        <mesh position={[0, 0, d * 0.46]}>
          <boxGeometry args={[w * 0.94, h * 0.66, mm(2.2)]} />
          <meshStandardMaterial color="#0b1018" roughness={0.75} metalness={0.15} {...baseMatProps} />
        </mesh>
      </group>
    );
  }

  if (part.kind === 'power-cable' || part.kind === 'ribbon-cable') {
    return (
      <group>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[mm(2.2), mm(2.2), w * 0.85, 10]} />
          <meshStandardMaterial color={part.kind === 'power-cable' ? '#f59e0b' : '#cbd5e1'} roughness={0.6} metalness={0.1} {...baseMatProps} />
        </mesh>
        {[-w * 0.42, w * 0.42].map((ox, i) => (
          <mesh key={i} position={[ox, 0, 0]}>
            <boxGeometry args={[mm(7.5), mm(6.5), mm(8.5)]} />
            <meshStandardMaterial color="#e5e7eb" roughness={0.45} metalness={0.05} {...baseMatProps} />
          </mesh>
        ))}
      </group>
    );
  }

  if (part.kind === 'optical-bosa') {
    return (
      <group>
        <mesh castShadow>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.24} metalness={0.9} {...baseMatProps} />
        </mesh>
        <mesh position={[-w * 0.42, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[mm(3.8), mm(3.8), mm(11), 16]} />
          <meshStandardMaterial color="#16a34a" roughness={0.35} metalness={0.1} {...baseMatProps} />
        </mesh>
      </group>
    );
  }

  if (part.kind === 'screws') {
    const qty = Math.min(8, Math.max(2, part.qty));
    const span = Math.max(mm(80), mm(240));
    return (
      <group>
        {Array.from({ length: qty }, (_, i) => {
          const sx = ((i + 0.5) / qty - 0.5) * span;
          const sz = i % 2 === 0 ? -mm(32) : mm(32);
          return (
            <group key={i} position={[sx, 0, sz]}>
              <mesh castShadow>
                <cylinderGeometry args={[mm(3.2), mm(3.2), mm(1.6), 12]} />
                <meshStandardMaterial color="#e2e8f0" roughness={0.22} metalness={0.94} {...baseMatProps} />
              </mesh>
              <mesh position={[0, -mm(3.2), 0]}>
                <cylinderGeometry args={[mm(1.5), mm(1.5), mm(5.6), 10]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.32} metalness={0.9} {...baseMatProps} />
              </mesh>
            </group>
          );
        })}
      </group>
    );
  }

  if (part.kind === 'rubber-feet') {
    return (
      <group>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}-${sz}`} position={[sx * mm(58), 0, sz * mm(36)]}>
              <cylinderGeometry args={[mm(6), mm(7), h, 14]} />
              <meshStandardMaterial color="#111827" roughness={0.9} metalness={0.05} {...baseMatProps} />
            </mesh>
          )),
        )}
      </group>
    );
  }

  const colorMap: Record<PartNode['kind'], string> = {
    'top-cover': '#334155',
    'bottom-plate': '#1e293b',
    faceplate: '#0f172a',
    'rack-ears': '#334155',
    antenna: '#e2e8f0',
    'chassis-frame': '#334155',
    pcb: '#0f4c35',
    'soc-heatsink': '#94a3b8',
    'memory-ic': '#111827',
    'sfp-cages': '#cbd5e1',
    magnetics: '#cbd5e1',
    psu: '#94a3b8',
    fan: '#1f2937',
    'ribbon-cable': '#cbd5e1',
    'power-cable': '#f59e0b',
    'optical-bosa': '#cbd5e1',
    screws: '#e2e8f0',
    'rubber-feet': '#111827',
  };

  return (
    <mesh castShadow={!transparent} receiveShadow>
      <boxGeometry args={[w, h, d]} />
      <meshStandardMaterial
        color={colorMap[part.kind] ?? '#475569'}
        roughness={part.kind === 'antenna' ? 0.48 : 0.4}
        metalness={part.kind === 'antenna' ? 0.08 : 0.68}
        {...baseMatProps}
      />
    </mesh>
  );
}

export function ExplodeAssemblyGroup({
  tree,
  clippingPlanes,
}: ExplodeAssemblyGroupProps) {
  const { camera, size, invalidate } = useThree();
  const groupRefs = useRef<Map<string, THREE.Group>>(new Map());
  const factorRefs = useRef<Map<string, number>>(new Map());
  const screwSpinRef = useRef<number>(0);

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const hoveredPartId = useAppStore((s) => s.explodedPartHoverId);
  const selectedPartId = useAppStore((s) => s.selectedPartId);
  const isolatedPartId = useAppStore((s) => s.isolatedPartId);
  const hiddenPartIds = useAppStore((s) => s.hiddenPartIds);
  const assemblyMode = useAppStore((s) => s.assemblyMode);
  const assemblyStep = useAppStore((s) => s.assemblyStep);
  const assemblyDirection = useAppStore((s) => s.assemblyDirection);
  const setHoveredPartId = useAppStore((s) => s.setExplodedPartHoverId);
  const setSelectedPartId = useAppStore((s) => s.setSelectedPartId);

  const isVisible = explodeAmount > 0.02 || assemblyMode || xrayMode || isolatedPartId !== null;

  const sortedParts = useMemo(
    () => [...tree.parts].sort((a, b) => a.assemblyOrder - b.assemblyOrder),
    [tree.parts],
  );

  // Master Anime.js timeline for deterministic, reversible explode scrubbing
  const proxyMapRef = useRef<Map<string, { factor: number }>>(new Map());
  const timelineRef = useRef<ReturnType<typeof createTimeline> | null>(null);

  useEffect(() => {
    const proxies = new Map<string, { factor: number }>();
    const tl = createTimeline({ autoplay: false });

    const orderedOuterFirst = [...sortedParts].reverse();
    orderedOuterFirst.forEach((part, idx) => {
      const proxy = { factor: 0 };
      proxies.set(part.id, proxy);
      tl.label(part.id, idx * 65);
      tl.add(
        proxy,
        {
          factor: 1,
          duration: 560,
          ease: ANIME_EASES.inOutCubic,
        },
        idx * 65,
      );
    });

    proxyMapRef.current = proxies;
    timelineRef.current = tl;

    return () => {
      tl.revert();
      timelineRef.current = null;
    };
  }, [sortedParts]);

  // Scrub master Anime.js timeline directly when explodeAmount updates
  useEffect(() => {
    const tl = timelineRef.current;
    if (!tl || assemblyMode) return;
    const dur = Math.max(1, tl.duration);
    tl.seek(Math.max(0, Math.min(1, explodeAmount)) * dur);
    invalidate();
  }, [assemblyMode, explodeAmount, invalidate]);

  // Clear projected labels when collapsed
  useEffect(() => {
    if (!isVisible || (!assemblyMode && explodeAmount <= 0.08)) {
      publishProjectedParts([]);
    }
  }, [assemblyMode, explodeAmount, isVisible]);

  useFrame((_, delta) => {
    if (!isVisible) return;
    const dt = Math.min(delta, 0.05);
    let anyMoving = false;
    const projected: ProjectedPartPoint[] = [];

    for (const part of sortedParts) {
      const grp = groupRefs.current.get(part.id);
      if (!grp) continue;

      const timelineProxy = !assemblyMode ? proxyMapRef.current.get(part.id) : undefined;
      const targetFactor = timelineProxy
        ? timelineProxy.factor
        : computePartTargetFactor(
            part,
            sortedParts.length,
            explodeAmount,
            assemblyMode,
            assemblyStep,
            assemblyDirection,
          );
      const prev = factorRefs.current.get(part.id) ?? targetFactor;
      const next = THREE.MathUtils.damp(prev, targetFactor, assemblyMode ? 7.5 : 14, dt);
      factorRefs.current.set(part.id, next);

      if (Math.abs(next - targetFactor) > 0.004) {
        anyMoving = true;
      }

      const hoverLiftMm = hoveredPartId === part.id ? 4 : 0;
      const tx = mm(part.offsetMm[0] + part.explodeVectorMm[0] * next);
      const ty = mm(part.offsetMm[1] + part.explodeVectorMm[1] * next + hoverLiftMm);
      const tz = mm(part.offsetMm[2] + part.explodeVectorMm[2] * next);
      grp.position.set(tx, ty, tz);

      // Rotate screw fasteners smoothly as they lift out / tighten in
      if (part.kind === 'screws') {
        screwSpinRef.current = next * Math.PI * 6;
        grp.rotation.y = screwSpinRef.current;
      }

      // Compute HTML overlay projection when sufficiently exploded or in assembly stepper
      if (assemblyMode || explodeAmount > 0.1) {
        const isPartVisible =
          !hiddenPartIds.includes(part.id) &&
          (isolatedPartId === null || isolatedPartId === part.id);
        if (isPartVisible) {
          grp.getWorldPosition(TEMP_WORLD);
          TEMP_WORLD.y += mm(part.sizeMm[1] * 0.5 + 3);
          TEMP_NDC.copy(TEMP_WORLD).project(camera);
          const inFront = TEMP_NDC.z >= -1 && TEMP_NDC.z <= 1;
          const x = (TEMP_NDC.x * 0.5 + 0.5) * size.width;
          const y = (-TEMP_NDC.y * 0.5 + 0.5) * size.height;
          projected.push({
            id: part.id,
            order: part.assemblyOrder,
            x,
            y,
            visible: inFront && x > 10 && x < size.width - 10 && y > 10 && y < size.height - 10,
          });
        }
      }
    }

    if (assemblyMode || explodeAmount > 0.1) {
      publishProjectedParts(projected);
    }

    if (anyMoving) {
      invalidate();
    }
  });

  if (!isVisible) return null;

  return (
    <group name="explode-assembly-group">
      {sortedParts.map((part) => {
        const hidden =
          hiddenPartIds.includes(part.id) ||
          (isolatedPartId !== null && isolatedPartId !== part.id);
        if (hidden) return null;

        const highlighted = hoveredPartId === part.id || selectedPartId === part.id;
        const dimmed =
          (hoveredPartId !== null && hoveredPartId !== part.id) ||
          (assemblyMode && part.assemblyOrder !== assemblyStep && assemblyDirection === 'assemble');

        return (
          <group
            key={part.id}
            ref={(node) => {
              if (node) groupRefs.current.set(part.id, node);
              else groupRefs.current.delete(part.id);
            }}
            position={[mm(part.offsetMm[0]), mm(part.offsetMm[1]), mm(part.offsetMm[2])]}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
              setHoveredPartId(part.id);
              invalidate();
            }}
            onPointerOut={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'auto';
              setHoveredPartId(null);
              invalidate();
            }}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedPartId(part.id);
              invalidate();
            }}
          >
            <PartProceduralGeometry
              part={part}
              highlighted={highlighted}
              dimmed={dimmed}
              clippingPlanes={clippingPlanes}
              xrayMode={xrayMode}
            />
          </group>
        );
      })}
    </group>
  );
}

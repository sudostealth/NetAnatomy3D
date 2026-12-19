import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { CableData, DeviceData, ModuleData, PortData, SlotData } from '../../data/schemas';
import {
  canConnect,
  resolveSlotToPort,
  type CompatibilityResult,
  type PortConnectionEndpoint,
} from '../../engine/compatibility';
import { HARDWARE_STANDARDS_MM, mm } from '../../three/constants';
import { Lights } from '../../three/Lights';
import { LabelBadge3D } from '../../three/LabelBadge3D';
import { ModelLoader } from '../../three/ModelLoader';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { getPbrMaterialLibrary } from '../../three/materials/pbrLibrary';
import { useAppStore } from '../../store/useAppStore';

export interface ConnectEndpointSelection {
  kind: 'port' | 'slot';
  id: string;
  module?: ModuleData;
}

interface EndpointNode {
  key: string;
  side: 'A' | 'B';
  kind: 'port' | 'slot';
  id: string;
  label: string;
  subtitle: string;
  localPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  endpoint: PortConnectionEndpoint | null;
  hasModule: boolean;
  module?: ModuleData;
  port?: PortData;
  slot?: SlotData;
}

interface ConnectCanvas3DProps {
  deviceA: DeviceData;
  deviceB: DeviceData;
  selectionA: ConnectEndpointSelection | null;
  selectionB: ConnectEndpointSelection | null;
  slotModulesA: Record<string, ModuleData | undefined>;
  slotModulesB: Record<string, ModuleData | undefined>;
  selectedCable?: CableData;
  onSelectA: (sel: ConnectEndpointSelection) => void;
  onSelectB: (sel: ConnectEndpointSelection) => void;
  onAttemptDrop?: (selA: ConnectEndpointSelection, selB: ConnectEndpointSelection) => void;
}

function getModuleBailHex(mod: ModuleData): string {
  if (mod.ponClass && mod.ponClass !== 'N/A') return '#16a34a';
  if (mod.bidi) return mod.wavelengthTx === 1550 ? '#eab308' : '#2563eb';
  if (mod.connector.toUpperCase().includes('DAC')) return '#38bdf8';
  if (mod.medium === 'mmf') return '#1e293b';
  if (mod.medium === 'copper') return '#d97706';
  return '#2563eb';
}

function getCableJacketHex(cable?: CableData): string {
  if (!cable) return '#38bdf8';
  switch (cable.jacketColor) {
    case 'yellow':
      return '#eab308';
    case 'aqua':
      return '#06b6d4';
    case 'orange':
      return '#f97316';
    case 'green':
      return '#22c55e';
    case 'blue':
      return '#3b82f6';
    case 'grey':
      return '#94a3b8';
    default:
      return '#475569';
  }
}

function getStatusColor(res: CompatibilityResult | null): string {
  if (!res) return '#38bdf8';
  if (res.severity === 'ok') return '#22c55e';
  if (res.severity === 'warn') return '#f59e0b';
  return '#ef4444';
}

function transformLocalMmToWorld(
  posMm: [number, number, number],
  normal: [number, number, number],
  offset: THREE.Vector3,
  yawRad: number,
): { worldPos: THREE.Vector3; worldNormal: THREE.Vector3; localPos: THREE.Vector3 } {
  const localPos = new THREE.Vector3(mm(posMm[0]), mm(posMm[1]), mm(posMm[2]));
  const worldPos = localPos
    .clone()
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), yawRad)
    .add(offset);
  const worldNormal = new THREE.Vector3(...normal)
    .normalize()
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), yawRad);
  return { worldPos, worldNormal, localPos };
}

function InsertedSfpMesh({ moduleData }: { moduleData: ModuleData }) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const bailColor = getModuleBailHex(moduleData);
  const isScOptic = moduleData.connector.startsWith('SC');

  return (
    <group position={[0, 0, mm(6)]}>
      {/* Main SFP metal sleeve protruding slightly from cage */}
      <mesh material={mats.brushedAluminium} castShadow>
        <boxGeometry
          args={[
            mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH - 0.6),
            mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT - 0.6),
            mm(14),
          ]}
        />
      </mesh>
      {/* Front optical receptacle */}
      <mesh
        position={[0, 0, mm(7.5)]}
        material={isScOptic ? mats.scGreenHousing : mats.lcBlueHousing}
      >
        <boxGeometry
          args={[
            mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH - 1.4),
            mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT - 1.6),
            mm(3.5),
          ]}
        />
      </mesh>
      {/* Color-coded bail latch */}
      <mesh position={[0, -mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT * 0.42), mm(8.5)]}>
        <boxGeometry args={[mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH * 0.85), mm(2.2), mm(4.2)]} />
        <meshStandardMaterial color={bailColor} roughness={0.38} metalness={0.2} />
      </mesh>
    </group>
  );
}

function PortSocketMarker({
  node,
  isSelected,
  isSnapTarget,
  isHovered,
  snapColor,
  onStartDrag,
  onClickNode,
  onHover,
}: {
  node: EndpointNode;
  isSelected: boolean;
  isSnapTarget: boolean;
  isHovered: boolean;
  snapColor?: string;
  onStartDrag?: (node: EndpointNode, e: { stopPropagation: () => void }) => void;
  onClickNode: (node: EndpointNode) => void;
  onHover: (key: string | null) => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const radius = mm(node.kind === 'slot' ? 6.8 : 5.4);

  const color = isSnapTarget && snapColor
    ? snapColor
    : isSelected
      ? '#38bdf8'
      : node.kind === 'slot'
        ? node.hasModule
          ? '#a78bfa'
          : '#64748b'
        : '#f59e0b';

  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const base = isSnapTarget ? 1.45 : isSelected ? 1.3 : isHovered ? 1.18 : 1.0;
    const pulse = isSnapTarget || isSelected ? 1 + Math.sin(clock.getElapsedTime() * 5) * 0.1 : 1;
    ringRef.current.scale.setScalar(base * pulse);
  });

  return (
    <group position={[node.localPos.x, node.localPos.y, node.localPos.z]}>
      {node.kind === 'slot' && node.module && <InsertedSfpMesh moduleData={node.module} />}

      {/* Hitbox sphere */}
      <mesh
        position={[0, 0, node.hasModule ? mm(16) : mm(5)]}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (node.side === 'A' && onStartDrag) {
            onStartDrag(node, e);
          } else {
            onClickNode(node);
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClickNode(node);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = node.side === 'A' ? 'grab' : 'pointer';
          onHover(node.key);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHover(null);
        }}
      >
        <sphereGeometry args={[radius * 2.1, 14, 14]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Halo Ring */}
      <mesh ref={ringRef} position={[0, 0, node.hasModule ? mm(16) : mm(5)]}>
        <ringGeometry args={[radius * 0.85, radius * 1.35, 24]} />
        <meshBasicMaterial
          color={color}
          side={THREE.DoubleSide}
          transparent
          opacity={isSelected || isSnapTarget || isHovered ? 0.98 : 0.72}
          toneMapped={false}
        />
      </mesh>

      {/* Core Dot */}
      <mesh position={[0, 0, node.hasModule ? mm(16.2) : mm(5.2)]}>
        <circleGeometry args={[radius * 0.42, 16]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>

      {(isHovered || isSnapTarget || isSelected) && (
        <LabelBadge3D
          position={[0, radius * 2.5, node.hasModule ? mm(16) : mm(6)]}
          text={`${node.side}: ${node.label}`}
          subtitle={node.subtitle}
          tone="cyan"
          heightScale={0.038}
        />
      )}
    </group>
  );
}

function SaggedCableSpline({
  startPos,
  startNormal,
  endPos,
  endNormal,
  color,
  isGhost,
}: {
  startPos: THREE.Vector3;
  startNormal: THREE.Vector3;
  endPos: THREE.Vector3;
  endNormal: THREE.Vector3;
  color: string;
  isGhost: boolean;
}) {
  const { tubeGeo, coreGeo } = useMemo(() => {
    const dist = startPos.distanceTo(endPos);
    const lead = Math.min(0.42, Math.max(0.16, dist * 0.16));
    const p1 = startPos.clone().addScaledVector(startNormal, lead);
    const p3 = endPos.clone().addScaledVector(endNormal, lead);
    const mid = p1.clone().lerp(p3, 0.5);
    const sag = Math.min(0.65, 0.18 + dist * 0.11);
    mid.y -= sag;
    mid.z += Math.min(0.5, dist * 0.12);

    const curve = new THREE.CatmullRomCurve3([startPos.clone(), p1, mid, p3, endPos.clone()]);
    const radius = isGhost ? 0.022 : 0.026;
    return {
      tubeGeo: new THREE.TubeGeometry(curve, 44, radius, 10, false),
      coreGeo: new THREE.TubeGeometry(curve, 44, radius * 1.45, 10, false),
    };
  }, [startPos, startNormal, endPos, endNormal, isGhost]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      coreGeo.dispose();
    };
  }, [tubeGeo, coreGeo]);

  return (
    <group>
      <mesh geometry={tubeGeo} castShadow={!isGhost}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={isGhost ? 1.5 : 0.65}
          roughness={0.35}
          metalness={0.15}
          transparent={isGhost}
          opacity={isGhost ? 0.9 : 1}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={coreGeo}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={isGhost ? 0.22 : 0.14}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function ConnectScene({
  deviceA,
  deviceB,
  selectionA,
  selectionB,
  slotModulesA,
  slotModulesB,
  selectedCable,
  onSelectA,
  onSelectB,
  onAttemptDrop,
  lowQuality,
  resetTick,
}: ConnectCanvas3DProps & { lowQuality: boolean; resetTick: number }) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [dragFromNode, setDragFromNode] = useState<EndpointNode | null>(null);
  const [dragCursorWorld, setDragCursorWorld] = useState<THREE.Vector3 | null>(null);
  const [snapNodeB, setSnapNodeB] = useState<EndpointNode | null>(null);

  const halfSpan = useMemo(() => {
    const spanA = mm(deviceA.dimensionsMM.width) * 0.5;
    const spanB = mm(deviceB.dimensionsMM.width) * 0.5;
    return Math.max(2.1, (spanA + spanB) * 0.5 + 0.55);
  }, [deviceA.dimensionsMM.width, deviceB.dimensionsMM.width]);

  const yawA = 0.22;
  const yawB = -0.22;
  const offsetA = useMemo(() => new THREE.Vector3(-halfSpan, 0, 0), [halfSpan]);
  const offsetB = useMemo(() => new THREE.Vector3(halfSpan, 0, 0), [halfSpan]);

  const floorY = useMemo(
    () => -Math.max(mm(deviceA.dimensionsMM.height), mm(deviceB.dimensionsMM.height)) * 0.5 - 0.04,
    [deviceA.dimensionsMM.height, deviceB.dimensionsMM.height],
  );

  // Camera fit whenever devices change or reset triggered
  useEffect(() => {
    const camZ = Math.max(5.4, halfSpan * 2.15);
    const camY = Math.max(1.8, halfSpan * 0.72);
    camera.position.set(0, camY, camZ);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  }, [camera, halfSpan, resetTick]);

  // Build endpoint nodes for Device A and Device B
  const nodesA = useMemo<EndpointNode[]>(() => {
    const portNodes: EndpointNode[] = deviceA.ports.map((p) => {
      const t = transformLocalMmToWorld(p.position, p.normal, offsetA, yawA);
      return {
        key: `A:port:${p.id}`,
        side: 'A',
        kind: 'port',
        id: p.id,
        label: p.label,
        subtitle: `${p.type} · ${p.speed[p.speed.length - 1] ?? ''}`,
        localPos: t.localPos,
        worldPos: t.worldPos,
        worldNormal: t.worldNormal,
        endpoint: { port: p, deviceCategory: deviceA.category },
        hasModule: false,
        port: p,
      };
    });

    const slotNodes: EndpointNode[] = deviceA.slots.map((s) => {
      const mod = slotModulesA[s.id];
      const t = transformLocalMmToWorld(s.position, s.normal, offsetA, yawA);
      return {
        key: `A:slot:${s.id}`,
        side: 'A',
        kind: 'slot',
        id: s.id,
        label: s.label,
        subtitle: mod ? `${mod.name} (${mod.connector})` : `Empty (${s.acceptedModuleTypes.join('/')})`,
        localPos: t.localPos,
        worldPos: t.worldPos,
        worldNormal: t.worldNormal,
        endpoint: {
          port: resolveSlotToPort(s, mod),
          slot: s,
          module: mod,
          deviceCategory: deviceA.category,
        },
        hasModule: Boolean(mod),
        module: mod,
        slot: s,
      };
    });

    return [...portNodes, ...slotNodes];
  }, [deviceA, offsetA, slotModulesA]);

  const nodesB = useMemo<EndpointNode[]>(() => {
    const portNodes: EndpointNode[] = deviceB.ports.map((p) => {
      const t = transformLocalMmToWorld(p.position, p.normal, offsetB, yawB);
      return {
        key: `B:port:${p.id}`,
        side: 'B',
        kind: 'port',
        id: p.id,
        label: p.label,
        subtitle: `${p.type} · ${p.speed[p.speed.length - 1] ?? ''}`,
        localPos: t.localPos,
        worldPos: t.worldPos,
        worldNormal: t.worldNormal,
        endpoint: { port: p, deviceCategory: deviceB.category },
        hasModule: false,
        port: p,
      };
    });

    const slotNodes: EndpointNode[] = deviceB.slots.map((s) => {
      const mod = slotModulesB[s.id];
      const t = transformLocalMmToWorld(s.position, s.normal, offsetB, yawB);
      return {
        key: `B:slot:${s.id}`,
        side: 'B',
        kind: 'slot',
        id: s.id,
        label: s.label,
        subtitle: mod ? `${mod.name} (${mod.connector})` : `Empty (${s.acceptedModuleTypes.join('/')})`,
        localPos: t.localPos,
        worldPos: t.worldPos,
        worldNormal: t.worldNormal,
        endpoint: {
          port: resolveSlotToPort(s, mod),
          slot: s,
          module: mod,
          deviceCategory: deviceB.category,
        },
        hasModule: Boolean(mod),
        module: mod,
        slot: s,
      };
    });

    return [...portNodes, ...slotNodes];
  }, [deviceB, offsetB, slotModulesB]);

  const activeNodeA = useMemo(
    () =>
      selectionA
        ? nodesA.find((n) => n.kind === selectionA.kind && n.id === selectionA.id) ?? null
        : null,
    [nodesA, selectionA],
  );
  const activeNodeB = useMemo(
    () =>
      selectionB
        ? nodesB.find((n) => n.kind === selectionB.kind && n.id === selectionB.id) ?? null
        : null,
    [nodesB, selectionB],
  );

  // Release drag safely even if pointer leaves canvas
  const finishDrag = useCallback(() => {
    if (!dragFromNode) return;
    if (snapNodeB) {
      const selA: ConnectEndpointSelection = {
        kind: dragFromNode.kind,
        id: dragFromNode.id,
        module: dragFromNode.module,
      };
      const selB: ConnectEndpointSelection = {
        kind: snapNodeB.kind,
        id: snapNodeB.id,
        module: snapNodeB.module,
      };
      onSelectA(selA);
      onSelectB(selB);
      onAttemptDrop?.(selA, selB);
    }
    setDragFromNode(null);
    setDragCursorWorld(null);
    setSnapNodeB(null);
    document.body.style.cursor = 'auto';
  }, [dragFromNode, onAttemptDrop, onSelectA, onSelectB, snapNodeB]);

  useEffect(() => {
    if (!dragFromNode) return;
    const onWinUp = () => finishDrag();
    window.addEventListener('pointerup', onWinUp);
    return () => window.removeEventListener('pointerup', onWinUp);
  }, [dragFromNode, finishDrag]);

  // Evaluate live ghost compatibility during drag or locked connection
  const liveGhostResult = useMemo(() => {
    if (dragFromNode && snapNodeB) {
      if (!dragFromNode.endpoint || !snapNodeB.endpoint) {
        return {
          ok: false,
          severity: 'fail' as const,
          reason: 'Insert a transceiver module into the empty SFP/PON cage before patching.',
          whyItMatters: 'An unpopulated SFP cage has no laser optics or electrical PHY termination.',
          fix: 'Select a compatible transceiver module for the slot first.',
        };
      }
      return canConnect(dragFromNode.endpoint, snapNodeB.endpoint, selectedCable, {
        requireSplitterForPon: true,
      });
    }
    return null;
  }, [dragFromNode, selectedCable, snapNodeB]);

  const lockedResult = useMemo(() => {
    if (!activeNodeA?.endpoint || !activeNodeB?.endpoint) return null;
    return canConnect(activeNodeA.endpoint, activeNodeB.endpoint, selectedCable, {
      requireSplitterForPon: true,
    });
  }, [activeNodeA, activeNodeB, selectedCable]);

  return (
    <>
      <color attach="background" args={['#0a0e14']} />
      <fog attach="fog" args={['#0a0e14', 11, 28]} />
      <Lights lowQuality={lowQuality} />

      {/* Floor studio deck */}
      <mesh position={[0, floorY - 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[Math.max(5.5, halfSpan * 2.2), 48]} />
        <meshStandardMaterial color="#0d1219" roughness={0.86} metalness={0.14} />
      </mesh>
      <gridHelper args={[Math.max(9, halfSpan * 3.4), 28, '#263447', '#161f2b']} position={[0, floorY, 0]} />

      {/* Device A Group */}
      <group position={[offsetA.x, offsetA.y, offsetA.z]} rotation={[0, yawA, 0]}>
        <ModelLoader device={deviceA} />
        {nodesA.map((node) => (
          <PortSocketMarker
            key={node.key}
            node={node}
            isSelected={activeNodeA?.key === node.key || dragFromNode?.key === node.key}
            isSnapTarget={false}
            isHovered={hoveredKey === node.key}
            onStartDrag={(n) => {
              onSelectA({ kind: n.kind, id: n.id, module: n.module });
              setDragFromNode(n);
              setDragCursorWorld(n.worldPos.clone().addScaledVector(n.worldNormal, 0.25));
              setSnapNodeB(null);
              document.body.style.cursor = 'grabbing';
            }}
            onClickNode={(n) => onSelectA({ kind: n.kind, id: n.id, module: n.module })}
            onHover={setHoveredKey}
          />
        ))}
      </group>

      {/* Device B Group */}
      <group position={[offsetB.x, offsetB.y, offsetB.z]} rotation={[0, yawB, 0]}>
        <ModelLoader device={deviceB} />
        {nodesB.map((node) => {
          const isSnap = snapNodeB?.key === node.key;
          return (
            <PortSocketMarker
              key={node.key}
              node={node}
              isSelected={activeNodeB?.key === node.key}
              isSnapTarget={isSnap}
              snapColor={getStatusColor(liveGhostResult)}
              isHovered={hoveredKey === node.key}
              onClickNode={(n) => onSelectB({ kind: n.kind, id: n.id, module: n.module })}
              onHover={setHoveredKey}
            />
          );
        })}
      </group>

      {/* Active Locked Cable Spline */}
      {!dragFromNode && activeNodeA && activeNodeB && (
        <SaggedCableSpline
          startPos={activeNodeA.worldPos.clone().addScaledVector(activeNodeA.worldNormal, activeNodeA.hasModule ? mm(16) : mm(5))}
          startNormal={activeNodeA.worldNormal}
          endPos={activeNodeB.worldPos.clone().addScaledVector(activeNodeB.worldNormal, activeNodeB.hasModule ? mm(16) : mm(5))}
          endNormal={activeNodeB.worldNormal}
          color={
            lockedResult
              ? lockedResult.severity === 'ok'
                ? selectedCable
                  ? getCableJacketHex(selectedCable)
                  : '#22c55e'
                : getStatusColor(lockedResult)
              : '#ef4444'
          }
          isGhost={false}
        />
      )}

      {/* Live Drag Ghost Spline + Invisible Raycast Plane */}
      {dragFromNode && (
        <>
          {dragCursorWorld && (
            <SaggedCableSpline
              startPos={dragFromNode.worldPos.clone().addScaledVector(dragFromNode.worldNormal, dragFromNode.hasModule ? mm(16) : mm(5))}
              startNormal={dragFromNode.worldNormal}
              endPos={
                snapNodeB
                  ? snapNodeB.worldPos.clone().addScaledVector(snapNodeB.worldNormal, snapNodeB.hasModule ? mm(16) : mm(5))
                  : dragCursorWorld
              }
              endNormal={snapNodeB ? snapNodeB.worldNormal : new THREE.Vector3(0, 0, 1)}
              color={snapNodeB ? getStatusColor(liveGhostResult) : '#38bdf8'}
              isGhost
            />
          )}

          {/* Wide capture plane aligned near front face plane */}
          <mesh
            position={[0, 0.25, 0.9]}
            onPointerMove={(e) => {
              e.stopPropagation();
              const pt = e.point.clone();
              let closest: EndpointNode | null = null;
              let bestDist = 0.42;
              for (const bNode of nodesB) {
                const targetPt = bNode.worldPos
                  .clone()
                  .addScaledVector(bNode.worldNormal, bNode.hasModule ? mm(16) : mm(5));
                const d = pt.distanceTo(targetPt);
                if (d < bestDist) {
                  bestDist = d;
                  closest = bNode;
                }
              }
              setSnapNodeB(closest);
              setDragCursorWorld(pt);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              finishDrag();
            }}
          >
            <planeGeometry args={[26, 14]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!dragFromNode}
        enableDamping={!lowQuality}
        dampingFactor={0.07}
        minDistance={1.5}
        maxDistance={18}
        maxPolarAngle={Math.PI * 0.49}
      />

      {!lowQuality && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.2} intensity={0.42} />
        </EffectComposer>
      )}
    </>
  );
}

export function ConnectCanvas3D(props: ConnectCanvas3DProps) {
  const qualityMode = useAppStore((s) => s.qualityMode);
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;
  const [resetTick, setResetTick] = useState(0);

  return (
    <div
      className="relative h-full w-full min-h-[420px] select-none bg-[#0a0e14]"
      onDoubleClick={() => setResetTick((t) => t + 1)}
      role="region"
      aria-label="Interactive 3D cable connection stage"
    >
      <Canvas
        shadows={!lowQuality}
        dpr={lowQuality ? 1 : [1, 2]}
        camera={{ fov: 36, near: 0.05, far: 80 }}
        gl={{
          antialias: !lowQuality,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        <ConnectScene {...props} lowQuality={lowQuality} resetTick={resetTick} />
      </Canvas>

      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-2">
        <div className="rounded border border-white/10 bg-[#0d121a]/90 px-2.5 py-1 text-[11px] text-slate-300">
          Drag from any port on <span className="text-sky-300 font-medium">{props.deviceA.model}</span> to a port on{' '}
          <span className="text-sky-300 font-medium">{props.deviceB.model}</span> · Double-click to reset view
        </div>
      </div>

      <button
        type="button"
        onClick={() => setResetTick((t) => t + 1)}
        className="absolute top-3 right-3 rounded border border-white/15 bg-[#0d121a]/90 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:bg-[#162030] hover:text-white"
      >
        Reset Camera
      </button>
    </div>
  );
}

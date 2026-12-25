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
import { ModelLoader } from '../../three/ModelLoader';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { getPbrMaterialLibrary } from '../../three/materials/pbrLibrary';
import { useAppStore } from '../../store/useAppStore';
import { useMotionReduced } from '../../anim';
import { useLocale } from '../../lib/i18nFormat';
import { PortInspectorPip } from './PortInspectorPip';

export interface ConnectEndpointSelection {
  kind: 'port' | 'slot';
  id: string;
  module?: ModuleData;
}

export type ConnectFocusTarget = 'both' | 'portA' | 'portB' | 'cable' | 'ferrule' | null;

interface EndpointNode {
  key: string;
  side: 'A' | 'B';
  kind: 'port' | 'slot';
  id: string;
  label: string;
  shortTag: string;
  localPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  worldNormal: THREE.Vector3;
  endpoint: PortConnectionEndpoint | null;
  hasModule: boolean;
  module?: ModuleData;
  port?: PortData;
  slot?: SlotData;
}

interface ProjectedTagData {
  ax: number;
  ay: number;
  aVisible: boolean;
  aText: string;
  bx: number;
  by: number;
  bVisible: boolean;
  bText: string;
  snapX: number;
  snapY: number;
  snapVisible: boolean;
  stageW: number;
  stageH: number;
  minBendRatio: number;
}

interface ConnectCanvas3DProps {
  deviceA: DeviceData;
  deviceB: DeviceData;
  selectionA: ConnectEndpointSelection | null;
  selectionB: ConnectEndpointSelection | null;
  slotModulesA: Record<string, ModuleData | undefined>;
  slotModulesB: Record<string, ModuleData | undefined>;
  selectedCable?: CableData;
  verdict: 'PASS' | 'WARN' | 'FAIL';
  reasonCode: string;
  negotiatedSpeedGbps?: number;
  focusRequest?: { target: ConnectFocusTarget; nonce: number } | null;
  onSelectA: (sel: ConnectEndpointSelection) => void;
  onSelectB: (sel: ConnectEndpointSelection) => void;
  onAttemptDrop?: (selA: ConnectEndpointSelection, selB: ConnectEndpointSelection) => void;
}

declare global {
  interface Window {
    __NA_CONNECT_DEBUG__?: {
      deviceABounds: { minX: number; maxX: number; minY: number; maxY: number; inFrame: boolean };
      deviceBBounds: { minX: number; maxX: number; minY: number; maxY: number; inFrame: boolean };
      cameraPos: [number, number, number];
      target: [number, number, number];
    };
  }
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
      return '#64748b';
  }
}

function getWavelengthHex(nm?: number): string {
  if (!nm) return '#22d3ee';
  if (nm === 850) return '#38bdf8';
  if (nm === 1270) return '#22d3ee';
  if (nm === 1310) return '#fbbf24';
  if (nm === 1330) return '#34d399';
  if (nm === 1490) return '#60a5fa';
  if (nm === 1550) return '#f472b6';
  if (nm === 1577) return '#a78bfa';
  return '#22d3ee';
}

function getStatusColor(res: CompatibilityResult | null): string {
  if (!res) return '#38bdf8';
  if (res.severity === 'ok') return '#22c55e';
  if (res.severity === 'warn') return '#f59e0b';
  return '#ef4444';
}

function buildShortTag(side: 'A' | 'B', label: string, kindToken: string, speedToken?: string): string {
  const parts: string[] = [side, label];
  const lower = label.toLowerCase();
  if (kindToken && !lower.includes(kindToken.toLowerCase())) {
    parts.push(kindToken);
  }
  if (speedToken) {
    const normalized = speedToken.replace(/\s+/g, '').toLowerCase();
    const baseNum = normalized.replace(/gbps|g$/i, '');
    const labelNorm = lower.replace(/\s+/g, '');
    const alreadyHasSpeed =
      labelNorm.includes(normalized) ||
      (baseNum.length > 0 && new RegExp(`\\b${baseNum}\\s*g(bps)?\\b`, 'i').test(label));
    if (!alreadyHasSpeed) {
      parts.push(speedToken);
    }
  }
  return parts.join(' · ');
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
      <mesh material={mats.brushedAluminium} castShadow>
        <boxGeometry
          args={[
            mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH - 0.6),
            mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT - 0.6),
            mm(14),
          ]}
        />
      </mesh>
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
  isDimmed,
  snapColor,
  isInvalidHover,
  verdict,
  reducedMotion,
  deviceHeightMm = 44,
  onStartDrag,
  onClickNode,
  onHover,
}: {
  node: EndpointNode;
  isSelected: boolean;
  isSnapTarget: boolean;
  isHovered: boolean;
  isDimmed: boolean;
  snapColor?: string;
  isInvalidHover: boolean;
  verdict: 'PASS' | 'WARN' | 'FAIL';
  reducedMotion: boolean;
  deviceHeightMm?: number;
  onStartDrag?: (node: EndpointNode, e: { stopPropagation: () => void }) => void;
  onClickNode: (node: EndpointNode) => void;
  onHover: (key: string | null) => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const sizeScale = Math.min(1.05, Math.max(0.7, deviceHeightMm / 38));
  const radius = mm(node.kind === 'slot' ? 6.2 : 4.6) * sizeScale;

  const color = isInvalidHover
    ? '#ef4444'
    : isSnapTarget && snapColor
      ? snapColor
      : isSelected
        ? verdict === 'PASS'
          ? '#34d399'
          : verdict === 'WARN'
            ? '#fbbf24'
            : '#f87171'
        : isDimmed
          ? '#334155'
          : node.kind === 'slot'
            ? node.hasModule
              ? '#a78bfa'
              : '#64748b'
            : '#22d3ee';

  useFrame(({ clock }) => {
    if (!ringRef.current) return;
    const base = isSnapTarget ? 1.5 : isSelected ? 1.38 : isHovered ? 1.22 : 1.0;
    const pulse =
      !reducedMotion && (isSnapTarget || isSelected)
        ? 1 + Math.sin(clock.getElapsedTime() * 4.5) * 0.14
        : 1;
    ringRef.current.scale.setScalar(base * pulse);
  });

  const zOff = node.hasModule ? mm(16.5) : mm(5.5);

  return (
    <group position={[node.localPos.x, node.localPos.y, node.localPos.z]}>
      {node.kind === 'slot' && node.module && <InsertedSfpMesh moduleData={node.module} />}

      {/* Hitbox sphere */}
      <mesh
        position={[0, 0, zOff]}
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
          document.body.style.cursor = isInvalidHover
            ? 'not-allowed'
            : node.side === 'A'
              ? 'grab'
              : 'pointer';
          onHover(node.key);
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHover(null);
        }}
      >
        <sphereGeometry args={[radius * 2.2, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Halo Ring */}
      <mesh ref={ringRef} position={[0, 0, zOff]}>
        <ringGeometry args={[radius * 0.85, radius * 1.35, 24]} />
        <meshBasicMaterial
          color={color}
          side={THREE.DoubleSide}
          transparent
          opacity={isSelected || isSnapTarget || isHovered ? 0.98 : isDimmed ? 0.25 : 0.7}
          toneMapped={false}
        />
      </mesh>

      {/* Core Dot */}
      <mesh position={[0, 0, zOff + 0.002]}>
        <circleGeometry args={[radius * 0.44, 16]} />
        <meshBasicMaterial
          color={isSelected && verdict === 'FAIL' ? '#1f2937' : color}
          side={THREE.DoubleSide}
          transparent
          opacity={isDimmed ? 0.25 : 1}
          toneMapped={false}
        />
      </mesh>

      {/* No-entry slash overlay when hovering an incompatible drop target */}
      {isInvalidHover && (
        <mesh position={[0, 0, zOff + 0.004]} rotation={[0, 0, Math.PI * 0.25]}>
          <planeGeometry args={[radius * 2.2, radius * 0.34]} />
          <meshBasicMaterial color="#ef4444" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function LiveSignalCable({
  startPos,
  startNormal,
  endPos,
  endNormal,
  floorY,
  color,
  isGhost,
  verdict,
  isBidi,
  waveA,
  waveB,
  reducedMotion,
  onBendMetric,
}: {
  startPos: THREE.Vector3;
  startNormal: THREE.Vector3;
  endPos: THREE.Vector3;
  endNormal: THREE.Vector3;
  floorY: number;
  color: string;
  isGhost: boolean;
  verdict: 'PASS' | 'WARN' | 'FAIL';
  isBidi: boolean;
  waveA?: number;
  waveB?: number;
  reducedMotion: boolean;
  onBendMetric?: (ratio: number, midPoint: THREE.Vector3) => void;
}) {
  const pulse1Ref = useRef<THREE.Mesh>(null);
  const pulse2Ref = useRef<THREE.Mesh>(null);
  const sparkRef = useRef<THREE.Group>(null);

  const { fullCurve, tubeGeo, coreGeo, bendGeo, snapMid, isTightBend, bendRatio } = useMemo(() => {
    const dist = startPos.distanceTo(endPos);
    const lead = Math.min(0.32, Math.max(0.14, dist * 0.18));
    const minClearY = floorY + 0.045;
    const p1 = startPos.clone().addScaledVector(startNormal, lead);
    const p3 = endPos.clone().addScaledVector(endNormal, lead);
    p1.y = Math.max(minClearY, p1.y);
    p3.y = Math.max(minClearY, p3.y);

    // Arc forward across the studio benchtop instead of sagging below the floor deck
    const mid = p1.clone().lerp(p3, 0.5);
    mid.y = Math.max(minClearY, Math.max(p1.y, p3.y) + 0.015);
    mid.z += Math.min(0.45, 0.22 + dist * 0.18);

    const curve = new THREE.CatmullRomCurve3([startPos.clone(), p1, mid, p3, endPos.clone()]);
    const radius = isGhost ? 0.018 : 0.022;

    // Bend-radius check: compare chord/lead tightness
    const ratio = dist > 0.001 ? Math.min(2, 0.34 / dist) : 2;
    const tight = dist < 0.32;

    const bendCurve = tight
      ? new THREE.CatmullRomCurve3([curve.getPointAt(0.38), curve.getPointAt(0.5), curve.getPointAt(0.62)])
      : null;

    const midPt = curve.getPointAt(0.5);
    midPt.y = Math.max(midPt.y, floorY + 0.085);

    return {
      fullCurve: curve,
      tubeGeo: new THREE.TubeGeometry(curve, 44, radius, 10, false),
      coreGeo: new THREE.TubeGeometry(curve, 44, radius * 1.45, 10, false),
      bendGeo: bendCurve ? new THREE.TubeGeometry(bendCurve, 12, radius * 1.35, 10, false) : null,
      snapMid: midPt,
      isTightBend: tight,
      bendRatio: ratio,
    };
  }, [startPos, startNormal, endPos, endNormal, floorY, isGhost]);

  useEffect(() => {
    onBendMetric?.(bendRatio, snapMid);
  }, [bendRatio, onBendMetric, snapMid]);

  useEffect(() => {
    return () => {
      tubeGeo.dispose();
      coreGeo.dispose();
      bendGeo?.dispose();
    };
  }, [tubeGeo, coreGeo, bendGeo]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (reducedMotion || isGhost) return;

    if (verdict === 'PASS' || verdict === 'WARN') {
      const speed = verdict === 'PASS' ? 0.55 : 0.32;
      if (pulse1Ref.current) {
        pulse1Ref.current.position.copy(fullCurve.getPointAt((t * speed) % 1));
        pulse1Ref.current.visible = verdict === 'PASS' || Math.sin(t * 17) > -0.25;
      }
      if (pulse2Ref.current) {
        if (isBidi) {
          pulse2Ref.current.position.copy(fullCurve.getPointAt(1 - ((t * speed + 0.35) % 1)));
          pulse2Ref.current.visible = true;
        } else {
          pulse2Ref.current.position.copy(fullCurve.getPointAt((t * speed + 0.5) % 1));
          pulse2Ref.current.visible = verdict === 'PASS' || Math.cos(t * 14) > -0.1;
        }
      }
    }

    if (verdict === 'FAIL' && sparkRef.current) {
      const s = 0.92 + Math.abs(Math.sin(t * 7)) * 0.22;
      sparkRef.current.scale.setScalar(s);
    }
  });

  const pulseColorA = waveA ? getWavelengthHex(waveA) : verdict === 'WARN' ? '#fbbf24' : '#e0f2fe';
  const pulseColorB = waveB ? getWavelengthHex(waveB) : '#34d399';

  return (
    <group>
      <mesh geometry={tubeGeo} castShadow={!isGhost}>
        <meshStandardMaterial
          color={color}
          emissive={verdict === 'FAIL' ? '#dc2626' : color}
          emissiveIntensity={isGhost ? 1.15 : verdict === 'PASS' ? 0.45 : verdict === 'WARN' ? 0.55 : 0.3}
          roughness={0.38}
          metalness={0.12}
          transparent={isGhost || verdict === 'FAIL'}
          opacity={isGhost ? 0.85 : verdict === 'FAIL' ? 0.72 : 1}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={coreGeo}>
        <meshBasicMaterial
          color={color}
          transparent
          opacity={isGhost ? 0.2 : 0.1}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Red tight bend radius warning segment */}
      {!isGhost && isTightBend && bendGeo && (
        <mesh geometry={bendGeo}>
          <meshBasicMaterial color="#ef4444" transparent opacity={0.9} toneMapped={false} />
        </mesh>
      )}

      {/* Traveling signal pulses for PASS/WARN */}
      {!isGhost && (verdict === 'PASS' || verdict === 'WARN') && (
        <>
          <mesh ref={pulse1Ref} position={fullCurve.getPointAt(0.28)}>
            <sphereGeometry args={[0.036, 12, 12]} />
            <meshBasicMaterial color={pulseColorA} toneMapped={false} />
          </mesh>
          <mesh ref={pulse2Ref} position={fullCurve.getPointAt(0.72)}>
            <sphereGeometry args={[0.034, 12, 12]} />
            <meshBasicMaterial color={isBidi ? pulseColorB : pulseColorA} toneMapped={false} />
          </mesh>
        </>
      )}

      {/* FAIL snap X & spark (clear of the cable tube so both arms always read sharply) */}
      {!isGhost && verdict === 'FAIL' && (
        <group position={[snapMid.x, snapMid.y + 0.025, snapMid.z + 0.055]} ref={sparkRef}>
          <mesh rotation={[0, 0, Math.PI * 0.25]}>
            <boxGeometry args={[0.18, 0.034, 0.028]} />
            <meshBasicMaterial color="#ef4444" toneMapped={false} />
          </mesh>
          <mesh rotation={[0, 0, -Math.PI * 0.25]}>
            <boxGeometry args={[0.18, 0.034, 0.028]} />
            <meshBasicMaterial color="#ef4444" toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

function projectBoxToScreen(
  box: THREE.Box3,
  camera: THREE.Camera,
  width: number,
  height: number,
): { minX: number; maxX: number; minY: number; maxY: number; inFrame: boolean } {
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of corners) {
    c.project(camera);
    const sx = (c.x * 0.5 + 0.5) * width;
    const sy = (-c.y * 0.5 + 0.5) * height;
    minX = Math.min(minX, sx);
    maxX = Math.max(maxX, sx);
    minY = Math.min(minY, sy);
    maxY = Math.max(maxY, sy);
  }
  const inFrame = minX >= -4 && maxX <= width + 4 && minY >= -4 && maxY <= height + 4;
  return {
    minX: Math.round(minX),
    maxX: Math.round(maxX),
    minY: Math.round(minY),
    maxY: Math.round(maxY),
    inFrame,
  };
}

function ConnectScene({
  deviceA,
  deviceB,
  selectionA,
  selectionB,
  slotModulesA,
  slotModulesB,
  selectedCable,
  verdict,
  focusRequest,
  onSelectA,
  onSelectB,
  onAttemptDrop,
  lowQuality,
  resetTick,
  reducedMotion,
  onProjectUpdate,
}: ConnectCanvas3DProps & {
  lowQuality: boolean;
  resetTick: number;
  reducedMotion: boolean;
  onProjectUpdate: (data: ProjectedTagData) => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const sceneTheme = useSceneTheme();
  const { camera, size } = useThree();
  const groupARef = useRef<THREE.Group>(null);
  const groupBRef = useRef<THREE.Group>(null);

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [dragFromNode, setDragFromNode] = useState<EndpointNode | null>(null);
  const [dragCursorWorld, setDragCursorWorld] = useState<THREE.Vector3 | null>(null);
  const [snapNodeB, setSnapNodeB] = useState<EndpointNode | null>(null);
  const snapMidRef = useRef(new THREE.Vector3());
  const bendRatioRef = useRef(0);

  // Cancellable camera animation target (user OrbitControls start ALWAYS clears this)
  const camGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const tempVec = useMemo(() => new THREE.Vector3(), []);

  const wA = mm(deviceA.dimensionsMM.width);
  const wB = mm(deviceB.dimensionsMM.width);
  const hA = mm(deviceA.dimensionsMM.height);
  const hB = mm(deviceB.dimensionsMM.height);
  const dA = mm(deviceA.dimensionsMM.depth);
  const dB = mm(deviceB.dimensionsMM.depth);

  const gap = useMemo(() => Math.max(0.26, Math.min(0.46, (wA + wB) * 0.24)), [wA, wB]);
  const totalWidth = wA + wB + gap;
  const maxHeight = Math.max(hA, hB);
  const maxDepth = Math.max(dA, dB);

  const offsetA = useMemo(() => new THREE.Vector3(-totalWidth * 0.5 + wA * 0.5, 0, 0), [totalWidth, wA]);
  const offsetB = useMemo(() => new THREE.Vector3(totalWidth * 0.5 - wB * 0.5, 0, 0), [totalWidth, wB]);
  const yawA = 0.14;
  const yawB = -0.14;

  const floorY = useMemo(() => -maxHeight * 0.5 - 0.03, [maxHeight]);

  // Compute exact fit pose using FOV + viewport aspect ratio so BOTH devices fill the stage cleanly
  const computeFitPose = useCallback(() => {
    const persp = camera as THREE.PerspectiveCamera;
    const vFovRad = THREE.MathUtils.degToRad(persp.fov || 38);
    const aspect = Math.max(0.6, size.width / Math.max(1, size.height));
    const hFovTan = Math.tan(vFovRad * 0.5) * aspect;

    // Balanced horizontal padding now that OrbitControls maxDistance allows full framing
    const spanW = totalWidth * 1.12 + maxDepth * 0.14;
    const spanH = Math.max(maxHeight * 1.65, 0.55) + maxDepth * 0.45;

    const distH = (spanW * 0.5) / hFovTan;
    const distV = (spanH * 0.5) / Math.tan(vFovRad * 0.5);
    const dist = Math.max(1.25, Math.max(distH, distV) * 1.12 + maxDepth * 0.3);

    return {
      pos: new THREE.Vector3(0, maxHeight * 0.9 + dist * 0.36, dist * 0.94),
      target: new THREE.Vector3(0, maxHeight * 0.02, 0.04),
    };
  }, [camera, maxDepth, maxHeight, size.height, size.width, totalWidth]);

  // Auto-fit when devices change or reset requested (NEVER on hover/selection/LED updates)
  const fitSignature = `${deviceA.id}|${deviceB.id}|${resetTick}`;
  useEffect(() => {
    const pose = computeFitPose();
    if (reducedMotion || resetTick === 0) {
      camera.position.copy(pose.pos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(pose.target);
        controlsRef.current.update();
      }
      camGoalRef.current = null;
    } else {
      camGoalRef.current = pose;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitSignature, size.width > 0 ? 1 : 0]);

  const nodesA = useMemo<EndpointNode[]>(() => {
    const portNodes: EndpointNode[] = deviceA.ports.map((p) => {
      const t = transformLocalMmToWorld(p.position, p.normal, offsetA, yawA);
      const speedTag = p.speed[p.speed.length - 1] ?? '';
      return {
        key: `A:port:${p.id}`,
        side: 'A',
        kind: 'port',
        id: p.id,
        label: p.label,
        shortTag: buildShortTag('A', p.label, p.type, speedTag),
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
      const portLike = resolveSlotToPort(s, mod);
      return {
        key: `A:slot:${s.id}`,
        side: 'A',
        kind: 'slot',
        id: s.id,
        label: s.label,
        shortTag: mod
          ? buildShortTag('A', s.label, mod.connector, mod.speed)
          : buildShortTag('A', s.label, 'Empty'),
        localPos: t.localPos,
        worldPos: t.worldPos,
        worldNormal: t.worldNormal,
        endpoint: {
          port: portLike,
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
      const speedTag = p.speed[p.speed.length - 1] ?? '';
      return {
        key: `B:port:${p.id}`,
        side: 'B',
        kind: 'port',
        id: p.id,
        label: p.label,
        shortTag: buildShortTag('B', p.label, p.type, speedTag),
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
      const portLike = resolveSlotToPort(s, mod);
      return {
        key: `B:slot:${s.id}`,
        side: 'B',
        kind: 'slot',
        id: s.id,
        label: s.label,
        shortTag: mod
          ? buildShortTag('B', s.label, mod.connector, mod.speed)
          : buildShortTag('B', s.label, 'Empty'),
        localPos: t.localPos,
        worldPos: t.worldPos,
        worldNormal: t.worldNormal,
        endpoint: {
          port: portLike,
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

  // Smooth cancellable zoom when user clicks a layer row
  useEffect(() => {
    if (!focusRequest || !focusRequest.target) return;
    if (focusRequest.target === 'both') {
      camGoalRef.current = computeFitPose();
      return;
    }
    if (focusRequest.target === 'portA' && activeNodeA) {
      const p = activeNodeA.worldPos.clone();
      camGoalRef.current = {
        pos: p.clone().add(new THREE.Vector3(0, 0.22, 0.72)),
        target: p,
      };
      return;
    }
    if (focusRequest.target === 'portB' && activeNodeB) {
      const p = activeNodeB.worldPos.clone();
      camGoalRef.current = {
        pos: p.clone().add(new THREE.Vector3(0, 0.22, 0.72)),
        target: p,
      };
      return;
    }
    if ((focusRequest.target === 'cable' || focusRequest.target === 'ferrule') && activeNodeA && activeNodeB) {
      const mid = activeNodeA.worldPos.clone().lerp(activeNodeB.worldPos, 0.5);
      const dist = Math.max(0.85, activeNodeA.worldPos.distanceTo(activeNodeB.worldPos) * 1.15);
      camGoalRef.current = {
        pos: mid.clone().add(new THREE.Vector3(0, dist * 0.38, dist * 1.15)),
        target: mid,
      };
    }
  }, [activeNodeA, activeNodeB, computeFitPose, focusRequest]);

  // Pre-compute compatibility map of Device B ports against active Device A port for subtle dimming
  const compatMapB = useMemo(() => {
    const map: Record<string, boolean> = {};
    const refEp = dragFromNode?.endpoint ?? activeNodeA?.endpoint;
    if (!refEp) return map;
    for (const bNode of nodesB) {
      if (!bNode.endpoint) {
        map[bNode.key] = false;
      } else {
        const res = canConnect(refEp, bNode.endpoint, selectedCable, {
          requireSplitterForPon: true,
        });
        map[bNode.key] = res.severity !== 'fail';
      }
    }
    return map;
  }, [activeNodeA?.endpoint, dragFromNode?.endpoint, nodesB, selectedCable]);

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

  const liveGhostResult = useMemo(() => {
    if (dragFromNode && snapNodeB) {
      if (!dragFromNode.endpoint || !snapNodeB.endpoint) {
        return {
          ok: false,
          severity: 'fail' as const,
          reason: 'Empty optical cage',
          whyItMatters: '',
          fix: '',
        };
      }
      return canConnect(dragFromNode.endpoint, snapNodeB.endpoint, selectedCable, {
        requireSplitterForPon: true,
      });
    }
    return null;
  }, [dragFromNode, selectedCable, snapNodeB]);

  const isBidi = Boolean(
    activeNodeA?.module?.bidi ||
      activeNodeB?.module?.bidi ||
      (activeNodeA?.endpoint?.port.wavelengthNm &&
        activeNodeA.endpoint.port.wavelengthNm[0] !== activeNodeA.endpoint.port.wavelengthNm[1]),
  );

  // Per-frame camera glide + HTML leader-line projection + debug bounds
  useFrame((_, delta) => {
    if (camGoalRef.current && controlsRef.current) {
      const alpha = reducedMotion ? 1 : Math.min(1, delta * 5.2);
      camera.position.lerp(camGoalRef.current.pos, alpha);
      controlsRef.current.target.lerp(camGoalRef.current.target, alpha);
      controlsRef.current.update();
      if (
        camera.position.distanceTo(camGoalRef.current.pos) < 0.008 &&
        controlsRef.current.target.distanceTo(camGoalRef.current.target) < 0.008
      ) {
        camGoalRef.current = null;
      }
    }

    const data: ProjectedTagData = {
      ax: 0,
      ay: 0,
      aVisible: false,
      aText: activeNodeA?.shortTag ?? '',
      bx: 0,
      by: 0,
      bVisible: false,
      bText: activeNodeB?.shortTag ?? '',
      snapX: 0,
      snapY: 0,
      snapVisible: false,
      stageW: size.width,
      stageH: size.height,
      minBendRatio: bendRatioRef.current,
    };

    if (activeNodeA) {
      tempVec.copy(activeNodeA.worldPos).addScaledVector(activeNodeA.worldNormal, activeNodeA.hasModule ? mm(17) : mm(6));
      tempVec.project(camera);
      data.ax = (tempVec.x * 0.5 + 0.5) * size.width;
      data.ay = (-tempVec.y * 0.5 + 0.5) * size.height;
      data.aVisible = tempVec.z >= -1 && tempVec.z <= 1;
    }
    if (activeNodeB) {
      tempVec.copy(activeNodeB.worldPos).addScaledVector(activeNodeB.worldNormal, activeNodeB.hasModule ? mm(17) : mm(6));
      tempVec.project(camera);
      data.bx = (tempVec.x * 0.5 + 0.5) * size.width;
      data.by = (-tempVec.y * 0.5 + 0.5) * size.height;
      data.bVisible = tempVec.z >= -1 && tempVec.z <= 1;
    }
    if (verdict === 'FAIL' && activeNodeA && activeNodeB) {
      tempVec.copy(snapMidRef.current);
      tempVec.project(camera);
      data.snapX = (tempVec.x * 0.5 + 0.5) * size.width;
      data.snapY = (-tempVec.y * 0.5 + 0.5) * size.height;
      data.snapVisible = tempVec.z >= -1 && tempVec.z <= 1;
    }

    onProjectUpdate(data);

    // Expose bounding-box viewport projection for automated framing verification
    if (typeof window !== 'undefined' && groupARef.current && groupBRef.current) {
      const boxA = new THREE.Box3().setFromObject(groupARef.current);
      const boxB = new THREE.Box3().setFromObject(groupBRef.current);
      const ctrl = controlsRef.current;
      window.__NA_CONNECT_DEBUG__ = {
        deviceABounds: projectBoxToScreen(boxA, camera, size.width, size.height),
        deviceBBounds: projectBoxToScreen(boxB, camera, size.width, size.height),
        cameraPos: [
          Number(camera.position.x.toFixed(3)),
          Number(camera.position.y.toFixed(3)),
          Number(camera.position.z.toFixed(3)),
        ],
        target: ctrl
          ? [Number(ctrl.target.x.toFixed(3)), Number(ctrl.target.y.toFixed(3)), Number(ctrl.target.z.toFixed(3))]
          : [0, 0, 0],
      };
    }
  });

  const cableColor =
    verdict === 'PASS'
      ? selectedCable
        ? getCableJacketHex(selectedCable)
        : '#22c55e'
      : verdict === 'WARN'
        ? '#f59e0b'
        : '#ef4444';

  return (
    <>
      <color attach="background" args={[sceneTheme.isLight ? sceneTheme.bg : '#090d14']} />
      <fog attach="fog" args={[sceneTheme.isLight ? sceneTheme.bg : '#090d14', 12, 34]} />
      <Lights lowQuality={lowQuality} preset="studio" />

      {/* Studio floor deck (calibrated matte albedo) */}
      <mesh position={[0, floorY - 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[Math.max(3.5, totalWidth * 1.8), 48]} />
        <meshStandardMaterial
          color={sceneTheme.isLight ? sceneTheme.floor : '#0c1118'}
          roughness={sceneTheme.isLight ? 0.96 : 0.92}
          metalness={sceneTheme.isLight ? 0.02 : 0.08}
        />
      </mesh>
      <gridHelper
        key={sceneTheme.theme}
        args={[
          Math.max(5.5, totalWidth * 2.5),
          24,
          sceneTheme.isLight ? sceneTheme.gridMajor : '#1f2d40',
          sceneTheme.isLight ? sceneTheme.gridMinor : '#131b26',
        ]}
        position={[0, floorY, 0]}
      />

      {/* Device A */}
      <group ref={groupARef} position={[offsetA.x, offsetA.y, offsetA.z]} rotation={[0, yawA, 0]}>
        <ModelLoader device={deviceA} />
        {nodesA.map((node) => (
          <PortSocketMarker
            key={node.key}
            node={node}
            isSelected={activeNodeA?.key === node.key || dragFromNode?.key === node.key}
            isSnapTarget={false}
            isHovered={hoveredKey === node.key}
            isDimmed={Boolean(activeNodeA && activeNodeA.key !== node.key)}
            isInvalidHover={false}
            verdict={verdict}
            reducedMotion={reducedMotion}
            deviceHeightMm={deviceA.dimensionsMM.height}
            onStartDrag={(n) => {
              onSelectA({ kind: n.kind, id: n.id, module: n.module });
              setDragFromNode(n);
              setDragCursorWorld(n.worldPos.clone().addScaledVector(n.worldNormal, 0.16));
              setSnapNodeB(null);
              document.body.style.cursor = 'grabbing';
            }}
            onClickNode={(n) => onSelectA({ kind: n.kind, id: n.id, module: n.module })}
            onHover={setHoveredKey}
          />
        ))}
      </group>

      {/* Device B */}
      <group ref={groupBRef} position={[offsetB.x, offsetB.y, offsetB.z]} rotation={[0, yawB, 0]}>
        <ModelLoader device={deviceB} />
        {nodesB.map((node) => {
          const isSnap = snapNodeB?.key === node.key;
          const isCompat = compatMapB[node.key] ?? true;
          const isSelectedB = activeNodeB?.key === node.key;
          const invalidHover = Boolean(dragFromNode && hoveredKey === node.key && !isCompat);
          return (
            <PortSocketMarker
              key={node.key}
              node={node}
              isSelected={isSelectedB}
              isSnapTarget={isSnap}
              snapColor={getStatusColor(liveGhostResult)}
              isHovered={hoveredKey === node.key}
              isDimmed={!isSelectedB && !isSnap && !isCompat}
              isInvalidHover={invalidHover}
              verdict={verdict}
              reducedMotion={reducedMotion}
              deviceHeightMm={deviceB.dimensionsMM.height}
              onClickNode={(n) => onSelectB({ kind: n.kind, id: n.id, module: n.module })}
              onHover={setHoveredKey}
            />
          );
        })}
      </group>

      {/* Active Locked Cable */}
      {!dragFromNode && activeNodeA && activeNodeB && (
        <LiveSignalCable
          startPos={activeNodeA.worldPos.clone().addScaledVector(activeNodeA.worldNormal, activeNodeA.hasModule ? mm(16) : mm(5))}
          startNormal={activeNodeA.worldNormal}
          endPos={activeNodeB.worldPos.clone().addScaledVector(activeNodeB.worldNormal, activeNodeB.hasModule ? mm(16) : mm(5))}
          endNormal={activeNodeB.worldNormal}
          floorY={floorY}
          color={cableColor}
          isGhost={false}
          verdict={verdict}
          isBidi={isBidi}
          waveA={activeNodeA.endpoint?.port.wavelengthNm?.[0]}
          waveB={activeNodeA.endpoint?.port.wavelengthNm?.[1]}
          reducedMotion={reducedMotion}
          onBendMetric={(ratio, mid) => {
            bendRatioRef.current = ratio;
            snapMidRef.current.copy(mid);
          }}
        />
      )}

      {/* Drag Ghost Spline */}
      {dragFromNode && (
        <>
          {dragCursorWorld && (
            <LiveSignalCable
              startPos={dragFromNode.worldPos.clone().addScaledVector(dragFromNode.worldNormal, dragFromNode.hasModule ? mm(16) : mm(5))}
              startNormal={dragFromNode.worldNormal}
              endPos={
                snapNodeB
                  ? snapNodeB.worldPos.clone().addScaledVector(snapNodeB.worldNormal, snapNodeB.hasModule ? mm(16) : mm(5))
                  : dragCursorWorld
              }
              endNormal={snapNodeB ? snapNodeB.worldNormal : new THREE.Vector3(0, 0, 1)}
              floorY={floorY}
              color={snapNodeB ? getStatusColor(liveGhostResult) : '#38bdf8'}
              isGhost
              verdict={snapNodeB ? (liveGhostResult?.severity === 'ok' ? 'PASS' : liveGhostResult?.severity === 'warn' ? 'WARN' : 'FAIL') : 'PASS'}
              isBidi={false}
              reducedMotion={reducedMotion}
            />
          )}

          <mesh
            position={[0, 0.2, 0.6]}
            onPointerMove={(e) => {
              e.stopPropagation();
              const pt = e.point.clone();
              let closest: EndpointNode | null = null;
              let bestDist = 0.36;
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
            <planeGeometry args={[18, 10]} />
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
        minDistance={0.4}
        maxDistance={26}
        maxPolarAngle={Math.PI * 0.495}
        onStart={() => {
          camGoalRef.current = null;
        }}
      />

      {!lowQuality && (
        <EffectComposer multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={1.08} luminanceSmoothing={0.22} intensity={0.32} />
        </EffectComposer>
      )}
    </>
  );
}

export function ConnectCanvas3D(props: ConnectCanvas3DProps) {
  const { t, n } = useLocale('labs');
  const sceneTheme = useSceneTheme();
  const qualityMode = useAppStore((s) => s.qualityMode);
  const reducedMotion = useMotionReduced();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const lowQuality = qualityMode === 'low' || isSoftwareGl;
  const [resetTick, setResetTick] = useState(0);
  const [errorCount, setErrorCount] = useState(0);
  const [showBendWarning, setShowBendWarning] = useState(false);

  // Direct DOM refs for 60 fps zero-rerender HTML leader-line overlay tags
  const tagARef = useRef<HTMLDivElement>(null);
  const tagBRef = useRef<HTMLDivElement>(null);
  const lineARef = useRef<SVGPathElement>(null);
  const lineBRef = useRef<SVGPathElement>(null);
  const dotARef = useRef<SVGCircleElement>(null);
  const dotBRef = useRef<SVGCircleElement>(null);
  const tagATextRef = useRef<HTMLSpanElement>(null);
  const tagBTextRef = useRef<HTMLSpanElement>(null);
  const bendThrottleRef = useRef(false);

  // Slow CRC / error counter during WARN verdict
  useEffect(() => {
    if (props.verdict !== 'WARN') {
      setErrorCount(0);
      return;
    }
    const id = window.setInterval(() => {
      setErrorCount((c) => c + 1);
    }, 1800);
    return () => window.clearInterval(id);
  }, [props.verdict]);

  const handleProjectUpdate = useCallback((d: ProjectedTagData) => {
    const tagAY = 76;
    const tagBY = 76;
    const tagAX = 22;
    const tagBX = Math.max(240, d.stageW - 22);

    if (tagARef.current && tagATextRef.current && lineARef.current && dotARef.current) {
      tagARef.current.style.opacity = d.aVisible ? '1' : '0';
      tagATextRef.current.textContent = d.aText;
      const anchorX = Math.min(d.stageW * 0.45, Math.max(120, tagAX + 140));
      const anchorY = tagAY + 34;
      const elbowY = (anchorY + d.ay) * 0.5;
      lineARef.current.setAttribute(
        'd',
        d.aVisible ? `M ${anchorX} ${anchorY} L ${anchorX} ${elbowY} L ${d.ax} ${d.ay}` : '',
      );
      dotARef.current.setAttribute('cx', String(d.ax));
      dotARef.current.setAttribute('cy', String(d.ay));
      dotARef.current.style.opacity = d.aVisible ? '1' : '0';
    }

    if (tagBRef.current && tagBTextRef.current && lineBRef.current && dotBRef.current) {
      tagBRef.current.style.opacity = d.bVisible ? '1' : '0';
      tagBTextRef.current.textContent = d.bText;
      const anchorX = Math.max(d.stageW * 0.55, Math.min(d.stageW - 120, tagBX - 140));
      const anchorY = tagBY + 34;
      const elbowY = (anchorY + d.by) * 0.5;
      lineBRef.current.setAttribute(
        'd',
        d.bVisible ? `M ${anchorX} ${anchorY} L ${anchorX} ${elbowY} L ${d.bx} ${d.by}` : '',
      );
      dotBRef.current.setAttribute('cx', String(d.bx));
      dotBRef.current.setAttribute('cy', String(d.by));
      dotBRef.current.style.opacity = d.bVisible ? '1' : '0';
    }

    const tight = d.minBendRatio > 1.05;
    if (tight !== bendThrottleRef.current) {
      bendThrottleRef.current = tight;
      setShowBendWarning(tight);
    }
  }, []);

  // Derive active PortData for macro PiP
  const activePortA = useMemo(() => {
    if (!props.selectionA) return undefined;
    if (props.selectionA.kind === 'port') {
      return props.deviceA.ports.find((p) => p.id === props.selectionA?.id);
    }
    const slot = props.deviceA.slots.find((s) => s.id === props.selectionA?.id);
    return slot ? resolveSlotToPort(slot, props.slotModulesA[slot.id]) : undefined;
  }, [props.deviceA, props.selectionA, props.slotModulesA]);

  const activePortB = useMemo(() => {
    if (!props.selectionB) return undefined;
    if (props.selectionB.kind === 'port') {
      return props.deviceB.ports.find((p) => p.id === props.selectionB?.id);
    }
    const slot = props.deviceB.slots.find((s) => s.id === props.selectionB?.id);
    return slot ? resolveSlotToPort(slot, props.slotModulesB[slot.id]) : undefined;
  }, [props.deviceB, props.selectionB, props.slotModulesB]);

  return (
    <div
      className="relative h-full w-full min-h-[460px] select-none overflow-hidden"
      style={{ backgroundColor: sceneTheme.isLight ? sceneTheme.bg : '#090d14' }}
      onDoubleClick={() => setResetTick((v) => v + 1)}
      role="region"
      aria-label="Interactive 3D cable connection stage"
    >
      <Canvas
        shadows={!lowQuality}
        dpr={lowQuality ? 1 : [1, 2]}
        camera={{ fov: 38, near: 0.04, far: 60 }}
        gl={{
          antialias: !lowQuality,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 0.9,
        }}
      >
        <ConnectScene
          {...props}
          lowQuality={lowQuality}
          resetTick={resetTick}
          reducedMotion={reducedMotion}
          onProjectUpdate={handleProjectUpdate}
        />
      </Canvas>

      {/* Crisp SVG leader lines pointing from outside tags directly to selected ports */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
        <path ref={lineARef} fill="none" stroke="#22D3EE" strokeOpacity="0.65" strokeWidth="1.25" />
        <circle ref={dotARef} r="3.5" fill="#22D3EE" style={{ opacity: 0 }} />
        <path ref={lineBRef} fill="none" stroke="#A78BFA" strokeOpacity="0.65" strokeWidth="1.25" />
        <circle ref={dotBRef} r="3.5" fill="#A78BFA" style={{ opacity: 0 }} />
      </svg>

      {/* Leader-line HTML port tag A (>=13px, outside device) */}
      <div
        ref={tagARef}
        data-testid="port-leader-a"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-[62px] left-5 max-w-[44%] rounded-[8px] border border-[#22D3EE]/35 bg-[#0B0F17]/95 px-2.5 py-1.5 text-[13px] font-medium text-slate-100 transition-opacity duration-150"
      >
        <span ref={tagATextRef} className="font-mono whitespace-nowrap" />
      </div>

      {/* Leader-line HTML port tag B (>=13px, outside device) */}
      <div
        ref={tagBRef}
        data-testid="port-leader-b"
        style={{ opacity: 0 }}
        className="pointer-events-none absolute top-[62px] right-5 max-w-[44%] rounded-[8px] border border-[#A78BFA]/35 bg-[#0B0F17]/95 px-2.5 py-1.5 text-[13px] font-medium text-slate-100 transition-opacity duration-150"
      >
        <span ref={tagBTextRef} className="font-mono whitespace-nowrap" />
      </div>

      {/* Top Controls Bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="rounded-[8px] border border-white/[0.08] bg-[#0B0F17]/92 px-2.5 py-1 text-xs text-slate-300">
          {t('connect.stage.dragHint')}
        </div>
        <button
          type="button"
          onClick={() => setResetTick((v) => v + 1)}
          className="pointer-events-auto rounded-[8px] border border-white/[0.12] bg-[#0B0F17]/92 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-[#22D3EE]/50 hover:text-white cursor-pointer"
        >
          {t('connect.stage.resetCamera')}
        </button>
      </div>

      {/* Bottom-left Live Signal Status + Macro Port Inspector PiP */}
      <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-wrap items-end gap-2.5">
        <PortInspectorPip
          portA={activePortA}
          portB={activePortB}
          cable={props.selectedCable}
          verdict={props.verdict}
          reasonCode={props.reasonCode}
        />

        <div className="flex flex-col gap-1.5">
          {props.verdict === 'PASS' && props.negotiatedSpeedGbps !== undefined && (
            <div className="rounded-[8px] border border-[#34D399]/40 bg-[#0B0F17]/95 px-2.5 py-1 font-mono text-xs text-[#6EE7B7] tabular-nums">
              {t('connect.stage.linkSpeed')}: {n(props.negotiatedSpeedGbps)} Gbps
            </div>
          )}
          {props.verdict === 'WARN' && (
            <div className="rounded-[8px] border border-[#FBBF24]/40 bg-[#0B0F17]/95 px-2.5 py-1 font-mono text-xs text-[#FDE68A] tabular-nums">
              {t('connect.stage.errorCounter')}: {n(errorCount)}
            </div>
          )}
          {showBendWarning && (
            <div className="rounded-[8px] border border-[#F87171]/45 bg-[#0B0F17]/95 px-2.5 py-1 text-xs text-[#FCA5A5]">
              {t('connect.stage.bendWarning')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { DeviceData } from '../../data/schemas';
import { animate } from '../../anim';
import { mm, HARDWARE_STANDARDS_MM } from '../../three/constants';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { deriveCableGlowState } from '../../sim/physical/bindings';
import {
  needsDeepRails,
  type CoolingReport,
  type EvaluatedRackLink,
  type OutdoorMountItem,
  type PlacedRackDevice,
  type RackCameraView,
  type RackHeightU,
  type RackSceneState,
} from './rackTypes';

export interface RackStage3DProps {
  scene: RackSceneState;
  deviceMap: Map<string, DeviceData>;
  evaluatedLinks: EvaluatedRackLink[];
  cooling: CoolingReport;
  selectedUid: string | null;
  onSelectUid: (uid: string | null) => void;
  cameraView: RackCameraView;
  cameraSignal: number;
  language: 'en' | 'bn';
}

interface LabelAnchor {
  id: string;
  text: string;
  prefix?: string;
  pos: [number, number, number];
  tone: 'default' | 'selected' | 'warn' | 'fail';
  align: 'left' | 'center';
}

const U_MM = HARDWARE_STANDARDS_MM.RACK_1U_HEIGHT; // 44.45 mm
const U_H = mm(U_MM); // 0.4445 units
const CAB_W = mm(600); // 6.0 units
const RAIL_X = mm(HARDWARE_STANDARDS_MM.RACK_19_HOLE_SPACING / 2); // 2.3255
const FACE_W = mm(HARDWARE_STANDARDS_MM.RACK_19_WIDTH); // 4.826
const BODY_W = mm(442); // 4.42
const PLINTH_H = mm(110); // 1.1
const ROOF_H = mm(95); // 0.95

function getCabDepth(rackHeightU: RackHeightU): number {
  return mm(rackHeightU === 42 ? 1020 : 820);
}

function getInnerHeight(rackHeightU: RackHeightU): number {
  return rackHeightU * U_H + mm(20);
}

function getUBottomY(startU: number): number {
  return PLINTH_H + mm(10) + (startU - 1) * U_H;
}

function getDeviceColors(dev: DeviceData): { body: string; face: string; accent: string } {
  switch (dev.category) {
    case 'odf':
      return { body: '#2c3440', face: '#1d242e', accent: '#22c55e' };
    case 'patch-panel':
      return { body: '#252b34', face: '#1a2029', accent: '#38bdf8' };
    case 'wdm':
      return { body: '#2b313a', face: '#202630', accent: '#eab308' };
    case 'cable-management':
      return { body: '#1f242c', face: '#161b22', accent: '#475569' };
    case 'fan-tray':
      return { body: '#27303c', face: '#1c242e', accent: '#38bdf8' };
    case 'pdu':
      return { body: '#1e2228', face: '#161a20', accent: '#f97316' };
    case 'ups':
      return { body: '#1d2026', face: '#13161b', accent: '#22d3ee' };
    case 'olt':
      return { body: '#374151', face: '#28303d', accent: '#34d399' };
    case 'firewall':
      return { body: '#2a3038', face: '#1f252e', accent: '#f43f5e' };
    case 'server-appliance':
      return { body: '#2b3038', face: '#1e232a', accent: '#5eead4' };
    case 'bras':
    case 'router':
      return { body: '#323a46', face: '#242b35', accent: '#60a5fa' };
    case 'load-balancer':
    case 'sdn-controller':
      return { body: '#2b3441', face: '#1e2530', accent: '#a78bfa' };
    default:
      return { body: '#343c48', face: '#262d37', accent: '#5eead4' };
  }
}

/** Studio PMREM environment using Three's built-in RoomEnvironment (zero network fetches) */
function StudioEnvironment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envRT = pmrem.fromScene(room, 0.04);
    scene.environment = envRT.texture;
    room.dispose();
    return () => {
      scene.environment = null;
      envRT.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** Projects 3D label anchor coordinates into screen pixels on DOM refs (zero createRoot portals) */
function LabelProjector({
  anchors,
  domRefs,
}: {
  anchors: LabelAnchor[];
  domRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
}) {
  const { camera, size, invalidate } = useThree();
  const vec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    invalidate();
  }, [anchors, invalidate]);

  useFrame(() => {
    const w = size.width;
    const h = size.height;
    for (const a of anchors) {
      const el = domRefs.current[a.id];
      if (!el) continue;
      vec.set(a.pos[0], a.pos[1], a.pos[2]);
      vec.project(camera);
      const visible = vec.z >= -1 && vec.z <= 1;
      if (!visible) {
        el.style.opacity = '0';
        continue;
      }
      const x = (vec.x * 0.5 + 0.5) * w;
      const y = (-vec.y * 0.5 + 0.5) * h;
      // Keep badges clear of the top floating HUD toolbar and bottom pill
      const inBounds = x > 16 && x < w - 16 && y > 62 && y < h - 46;
      el.style.opacity = inBounds ? '1' : '0';
      if (a.align === 'left') {
        el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-100%, -50%)`;
      } else {
        el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0) translate(-50%, -100%)`;
      }
    }
  });

  return null;
}

/** Camera preset controller driven by Anime.js and cancellable on user drag */
function RackCameraRig({
  sceneMode,
  rackHeightU,
  cameraView,
  cameraSignal,
  isSoftwareGl,
}: {
  sceneMode: RackSceneState['sceneMode'];
  rackHeightU: RackHeightU;
  cameraView: RackCameraView;
  cameraSignal: number;
  isSoftwareGl: boolean;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, invalidate } = useThree();
  const animRef = useRef<ReturnType<typeof animate> | null>(null);

  const pose = useMemo(() => {
    if (sceneMode === 'outdoor-ftth') {
      const target = new THREE.Vector3(0.15, 1.38, 0);
      if (cameraView === 'front') return { pos: new THREE.Vector3(0.15, 1.5, 6.8), target };
      if (cameraView === 'rear') return { pos: new THREE.Vector3(-3.0, 1.9, -5.2), target };
      return { pos: new THREE.Vector3(2.8, 2.15, 6.4), target };
    }
    const innerH = getInnerHeight(rackHeightU);
    const totalH = PLINTH_H + innerH + ROOF_H;
    // Slight upward target offset centers rack neatly between top HUD & bottom status bar
    const midY = totalH * 0.51;
    const d = getCabDepth(rackHeightU);
    const dist = rackHeightU === 42 ? 41.5 : 27.5;
    const target = new THREE.Vector3(0, midY, 0);
    if (cameraView === 'front') {
      return { pos: new THREE.Vector3(0, midY + 0.5, dist * 1.02 + d * 0.25), target };
    }
    if (cameraView === 'rear') {
      return { pos: new THREE.Vector3(0, midY + 0.5, -(dist * 1.02 + d * 0.25)), target };
    }
    return {
      pos: new THREE.Vector3(dist * 0.52, midY + totalH * 0.14, dist * 0.92),
      target,
    };
  }, [sceneMode, rackHeightU, cameraView]);

  const initializedRef = useRef(false);
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      camera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      controls.update();
      invalidate();
      return;
    }
    animRef.current?.pause();
    const proxy = {
      px: camera.position.x,
      py: camera.position.y,
      pz: camera.position.z,
      tx: controls.target.x,
      ty: controls.target.y,
      tz: controls.target.z,
    };
    animRef.current = animate(proxy, {
      px: pose.pos.x,
      py: pose.pos.y,
      pz: pose.pos.z,
      tx: pose.target.x,
      ty: pose.target.y,
      tz: pose.target.z,
      duration: 620,
      ease: 'outExpo',
      onUpdate: () => {
        camera.position.set(proxy.px, proxy.py, proxy.pz);
        controls.target.set(proxy.tx, proxy.ty, proxy.tz);
        controls.update();
        invalidate();
      },
    });
    return () => {
      animRef.current?.pause();
    };
  }, [pose, cameraSignal, camera, invalidate]);

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping={!isSoftwareGl}
      dampingFactor={0.08}
      minDistance={sceneMode === 'outdoor-ftth' ? 2.0 : 4.5}
      maxDistance={sceneMode === 'outdoor-ftth' ? 20 : 85}
      maxPolarAngle={Math.PI * 0.495}
      onStart={() => {
        animRef.current?.pause();
      }}
      onChange={() => invalidate()}
    />
  );
}

/** Instanced square mounting holes on all 4 vertical rails */
function InstancedRailHoles({ rackHeightU, cabDepth }: { rackHeightU: RackHeightU; cabDepth: number }) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const frontZ = cabDepth / 2 - mm(65);
  const rearZ = -cabDepth / 2 + mm(65);
  const count = rackHeightU * 3 * 4;

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let idx = 0;
    const xs = [-RAIL_X, RAIL_X];
    const zs = [frontZ + 0.015, rearZ - 0.015];
    for (let u = 1; u <= rackHeightU; u++) {
      const y0 = getUBottomY(u);
      for (const frac of [0.16, 0.5, 0.84]) {
        const y = y0 + U_H * frac;
        for (const x of xs) {
          for (const z of zs) {
            dummy.position.set(x, y, z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            mesh.setMatrixAt(idx++, dummy.matrix);
          }
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [rackHeightU, frontZ, rearZ]);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <boxGeometry args={[mm(9.5), mm(9.5), mm(4)]} />
      <meshStandardMaterial color="#0b0f14" roughness={0.85} metalness={0.2} />
    </instancedMesh>
  );
}

/** Instanced cage nuts + rack screws for every placed device */
function InstancedRackScrews({
  placed,
  cabDepth,
}: {
  placed: PlacedRackDevice[];
  cabDepth: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const frontZ = cabDepth / 2 - mm(65);
  const totalCount = Math.max(1, placed.length * 4);
  const { invalidate } = useThree();
  const animStateRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const now = Date.now();
    for (const p of placed) {
      if (p.mountedAtMs && now - p.mountedAtMs < 1500 && animStateRef.current[p.uid] === undefined) {
        animStateRef.current[p.uid] = 0;
        const proxy = { t: 0 };
        animate(proxy, {
          t: 1,
          duration: 480,
          ease: 'outBack(1.6)',
          onUpdate: () => {
            animStateRef.current[p.uid] = proxy.t;
            invalidate();
          },
          onComplete: () => {
            animStateRef.current[p.uid] = 1;
            invalidate();
          },
        });
      }
    }
  }, [placed, invalidate]);

  const updateMatrices = useMemo(() => {
    const dummy = new THREE.Object3D();
    return (mesh: THREE.InstancedMesh) => {
      let idx = 0;
      for (const item of placed) {
        const y0 = getUBottomY(item.startU);
        const h = item.heightU * U_H;
        const prog = animStateRef.current[item.uid] ?? 1;
        const zOffset = (1 - prog) * 0.55;
        const scale = 0.65 + prog * 0.35;
        const corners = [
          [-RAIL_X, y0 + mm(8.5)],
          [RAIL_X, y0 + mm(8.5)],
          [-RAIL_X, y0 + h - mm(8.5)],
          [RAIL_X, y0 + h - mm(8.5)],
        ];
        for (const [x, y] of corners) {
          dummy.position.set(x, y, frontZ + mm(10) + zOffset);
          dummy.rotation.set(Math.PI / 2, 0, 0);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx++, dummy.matrix);
        }
      }
      mesh.count = idx;
      mesh.instanceMatrix.needsUpdate = true;
    };
  }, [placed, frontZ]);

  useEffect(() => {
    if (meshRef.current) {
      updateMatrices(meshRef.current);
      invalidate();
    }
  }, [updateMatrices, invalidate]);

  useFrame(() => {
    if (!meshRef.current) return;
    if (Object.values(animStateRef.current).some((v) => v < 1)) {
      updateMatrices(meshRef.current);
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, totalCount]}>
      <cylinderGeometry args={[mm(5.5), mm(5.5), mm(8), 8]} />
      <meshStandardMaterial color="#cfd7e3" metalness={0.85} roughness={0.28} />
    </instancedMesh>
  );
}

/** Single mounted 19" LOD rack device with power-on LED stagger, rails, ports, heat alert */
function RackDeviceMesh({
  item,
  device,
  cabDepth,
  isOn,
  ledDelayMs,
  isSelected,
  thermalWarn,
  fanTrayFailed,
  onSelect,
}: {
  item: PlacedRackDevice;
  device: DeviceData;
  cabDepth: number;
  isOn: boolean;
  ledDelayMs: number;
  isSelected: boolean;
  thermalWarn: boolean;
  fanTrayFailed: boolean;
  onSelect: () => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const fanGroupRef = useRef<THREE.Group | null>(null);
  const [ledLit, setLedLit] = useState(isOn ? 1 : 0);
  const { invalidate } = useThree();

  useEffect(() => {
    const proxy = { v: ledLit };
    const anim = animate(proxy, {
      v: isOn ? 1 : 0,
      delay: isOn ? ledDelayMs : 0,
      duration: isOn ? 260 : 140,
      ease: 'outQuad',
      onUpdate: () => {
        setLedLit(proxy.v);
        invalidate();
      },
    });
    return () => {
      anim.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOn, ledDelayMs, invalidate]);

  useEffect(() => {
    if (!item.mountedAtMs || Date.now() - item.mountedAtMs > 1500) return;
    const grp = groupRef.current;
    if (!grp) return;
    const proxy = { z: 1.4 };
    const anim = animate(proxy, {
      z: 0,
      duration: 460,
      ease: 'outExpo',
      onUpdate: () => {
        grp.position.z = proxy.z;
        invalidate();
      },
    });
    return () => {
      anim.pause();
    };
  }, [item.mountedAtMs, invalidate]);

  useFrame((_, delta) => {
    if (device.category === 'fan-tray' && isOn && !fanTrayFailed && fanGroupRef.current) {
      fanGroupRef.current.rotation.z -= delta * 7.5;
      invalidate();
    }
  });

  const colors = getDeviceColors(device);
  const yBottom = getUBottomY(item.startU);
  const h = item.heightU * U_H - mm(2.2);
  const yCenter = yBottom + (item.heightU * U_H) / 2;
  const frontZ = cabDepth / 2 - mm(65);
  const devDepth = Math.min(mm(Math.max(120, device.dimensionsMM.depth)), cabDepth - mm(155));
  const bodyCenterZ = frontZ - devDepth / 2;
  const hasDeepRails = needsDeepRails(device);
  const rearZ = -cabDepth / 2 + mm(65);

  const isBlankingOrBrush = device.category === 'cable-management';
  const isOdf =
    device.category === 'odf' ||
    (device.category === 'patch-panel' && device.name.toLowerCase().includes('fiber'));
  const isServer = device.category === 'server-appliance';
  const isUpsOrPdu = device.category === 'ups' || device.category === 'pdu';
  const isFanTray = device.category === 'fan-tray';

  const statusLedColor = !isOn
    ? '#1f2937'
    : fanTrayFailed && isFanTray
      ? '#ef4444'
      : thermalWarn
        ? '#f59e0b'
        : '#22c55e';

  return (
    <group ref={groupRef}>
      {hasDeepRails && (
        <group>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (BODY_W / 2 + mm(10)), yCenter, (frontZ + rearZ) / 2]}
              castShadow
            >
              <boxGeometry args={[mm(14), Math.min(h * 0.52, mm(28)), frontZ - rearZ]} />
              <meshStandardMaterial color="#8b95a5" metalness={0.78} roughness={0.34} />
            </mesh>
          ))}
        </group>
      )}

      <mesh
        position={[0, yCenter, bodyCenterZ]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <boxGeometry args={[BODY_W, h, devDepth]} />
        <meshStandardMaterial
          color={thermalWarn ? '#4c2c24' : colors.body}
          metalness={0.58}
          roughness={0.42}
          emissive={isSelected ? '#14b8a6' : thermalWarn ? '#7c2d12' : '#000000'}
          emissiveIntensity={isSelected ? 0.22 : thermalWarn ? 0.18 : 0}
        />
      </mesh>

      <mesh
        position={[0, yCenter, frontZ + mm(2)]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <boxGeometry args={[FACE_W, h, mm(8)]} />
        <meshStandardMaterial
          color={colors.face}
          metalness={0.65}
          roughness={0.36}
          emissive={isSelected ? '#0d9488' : '#000000'}
          emissiveIntensity={isSelected ? 0.2 : 0}
        />
      </mesh>

      <mesh position={[0, yCenter + h * 0.42, frontZ + mm(7)]}>
        <boxGeometry args={[BODY_W - mm(10), mm(2.6), mm(2)]} />
        <meshStandardMaterial
          color={thermalWarn ? '#f59e0b' : colors.accent}
          emissive={thermalWarn ? '#f59e0b' : colors.accent}
          emissiveIntensity={isOn ? 0.25 * ledLit : 0.04}
          roughness={0.35}
        />
      </mesh>

      {isBlankingOrBrush && (
        <mesh position={[0, yCenter, frontZ + mm(6.5)]}>
          <boxGeometry args={[BODY_W - mm(24), h * 0.58, mm(6)]} />
          <meshStandardMaterial color="#0d1117" roughness={0.95} metalness={0.05} />
        </mesh>
      )}

      {isOdf && (
        <group>
          {Array.from({ length: 12 }).map((_, i) => {
            const x = -BODY_W * 0.4 + (i * BODY_W * 0.8) / 11;
            return (
              <mesh key={i} position={[x, yCenter, frontZ + mm(7.5)]}>
                <boxGeometry args={[mm(16), mm(12), mm(7)]} />
                <meshStandardMaterial
                  color={device.name.toLowerCase().includes('lc') ? '#2563eb' : '#16a34a'}
                  roughness={0.4}
                  metalness={0.15}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {isServer && (
        <group>
          {Array.from({ length: 8 }).map((_, i) => {
            const x = -BODY_W * 0.41 + (i * BODY_W * 0.82) / 7;
            return (
              <mesh key={i} position={[x, yCenter - h * 0.05, frontZ + mm(7.5)]}>
                <boxGeometry args={[mm(42), h * 0.68, mm(5)]} />
                <meshStandardMaterial color="#15191f" roughness={0.65} metalness={0.3} />
              </mesh>
            );
          })}
        </group>
      )}

      {isUpsOrPdu && (
        <group>
          <mesh position={[-BODY_W * 0.25, yCenter, frontZ + mm(7.5)]}>
            <boxGeometry args={[mm(78), Math.min(h * 0.46, mm(26)), mm(3)]} />
            <meshStandardMaterial
              color={isOn ? '#0c4a6e' : '#0f172a'}
              emissive={isOn ? '#0284c7' : '#000000'}
              emissiveIntensity={isOn ? 0.55 * ledLit : 0}
              roughness={0.2}
            />
          </mesh>
          {Array.from({ length: 6 }).map((_, i) => {
            const x = mm(25) + i * mm(32);
            return (
              <mesh key={i} position={[x, yCenter, frontZ + mm(7.2)]}>
                <boxGeometry args={[mm(22), mm(16), mm(5)]} />
                <meshStandardMaterial color="#0b0e12" roughness={0.85} />
              </mesh>
            );
          })}
        </group>
      )}

      {isFanTray && (
        <group ref={fanGroupRef} position={[0, yCenter, frontZ + mm(7.5)]}>
          {[-1.35, -0.45, 0.45, 1.35].map((fx, i) => (
            <group key={i} position={[fx, 0, 0]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[mm(16), mm(16), mm(4), 16]} />
                <meshStandardMaterial color="#11161d" roughness={0.7} />
              </mesh>
              <mesh>
                <boxGeometry args={[mm(24), mm(4), mm(6)]} />
                <meshStandardMaterial
                  color={fanTrayFailed ? '#ef4444' : '#38bdf8'}
                  emissive={fanTrayFailed ? '#dc2626' : '#0284c7'}
                  emissiveIntensity={fanTrayFailed ? 0.55 : isOn ? 0.25 : 0}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}

      {!isBlankingOrBrush && !isOdf && !isServer && !isUpsOrPdu && !isFanTray && (
        <group>
          {Array.from({ length: Math.min(14, Math.max(4, device.ports.length || 8)) }).map((_, i, arr) => {
            const span = BODY_W * 0.7;
            const x = -span * 0.42 + (arr.length > 1 ? (i * span) / (arr.length - 1) : 0);
            const isSfp =
              device.ports[i]?.type?.includes('SFP') || device.ports[i]?.type?.includes('QSFP');
            return (
              <mesh key={i} position={[x, yCenter - h * 0.06, frontZ + mm(7.2)]}>
                <boxGeometry args={[mm(isSfp ? 14 : 11.5), mm(isSfp ? 9.5 : 12), mm(5)]} />
                <meshStandardMaterial
                  color={isSfp ? '#8894a6' : '#12171e'}
                  metalness={isSfp ? 0.8 : 0.2}
                  roughness={isSfp ? 0.3 : 0.85}
                />
              </mesh>
            );
          })}
        </group>
      )}

      {!isBlankingOrBrush && (
        <group position={[BODY_W * 0.44, yCenter + Math.min(h * 0.2, mm(8)), frontZ + mm(8)]}>
          <mesh>
            <sphereGeometry args={[mm(3.8), 10, 10]} />
            <meshStandardMaterial
              color={statusLedColor}
              emissive={statusLedColor}
              emissiveIntensity={isOn ? 1.8 * ledLit : fanTrayFailed && isFanTray ? 1.5 : 0.05}
              toneMapped={false}
            />
          </mesh>
          <mesh position={[-mm(12), 0, 0]}>
            <sphereGeometry args={[mm(3.2), 10, 10]} />
            <meshStandardMaterial
              color={isOn ? '#38bdf8' : '#1e293b'}
              emissive={isOn ? '#22d3ee' : '#000000'}
              emissiveIntensity={isOn ? 1.25 * ledLit : 0}
              toneMapped={false}
            />
          </mesh>
        </group>
      )}

      {device.powerW > 0 && (
        <mesh position={[BODY_W * 0.32, yCenter, frontZ - devDepth - mm(3)]}>
          <boxGeometry args={[mm(28), mm(18), mm(6)]} />
          <meshStandardMaterial color="#0b0e13" roughness={0.85} />
        </mesh>
      )}
    </group>
  );
}

/** Smooth CatmullRom patch cords & rear C13/C14 power cables */
function RackCablesMesh({
  evaluatedLinks,
  placed,
  cabDepth,
}: {
  evaluatedLinks: EvaluatedRackLink[];
  placed: PlacedRackDevice[];
  cabDepth: number;
}) {
  const placedMap = useMemo(() => new Map(placed.map((p) => [p.uid, p])), [placed]);
  const frontZ = cabDepth / 2 - mm(65);
  const rearZ = -cabDepth / 2 + mm(150);

  const built = useMemo(() => {
    return evaluatedLinks
      .map((ev, idx) => {
        const a = placedMap.get(ev.link.fromUid);
        const b = placedMap.get(ev.link.toUid);
        if (!a || !b) return null;

        const ay = getUBottomY(a.startU) + (a.heightU * U_H) / 2;
        const by = getUBottomY(b.startU) + (b.heightU * U_H) / 2;
        const isPower = ev.link.kind === 'power-c13';
        const isBrush = ev.link.routeStyle === 'brush-panel';
        const sideSign = idx % 2 === 0 ? 1 : -1;
        const laneOffset = (idx % 4) * 0.14;

        let pts: THREE.Vector3[];
        if (isPower) {
          const rx = sideSign * (BODY_W / 2 - 0.52 + laneOffset * 0.35);
          const outZ = rearZ - 0.45 - laneOffset * 0.4;
          pts = [
            new THREE.Vector3(BODY_W * 0.32, ay, rearZ + 0.05),
            new THREE.Vector3(rx, ay, outZ),
            new THREE.Vector3(rx, (ay + by) / 2, outZ - 0.18),
            new THREE.Vector3(rx, by, outZ),
            new THREE.Vector3(BODY_W * 0.32, by, rearZ + 0.05),
          ];
        } else if (isBrush) {
          const portX = -BODY_W * 0.15 + ((idx * 0.42) % (BODY_W * 0.55));
          const sideX = sideSign * (BODY_W / 2 + 0.28 + laneOffset * 0.5);
          const zBow = frontZ + 0.26 + laneOffset * 0.32;
          pts = [
            new THREE.Vector3(portX, ay, frontZ + 0.09),
            new THREE.Vector3(sideX, ay, zBow),
            new THREE.Vector3(sideX, (ay + by) / 2, zBow + 0.08),
            new THREE.Vector3(sideX, by, zBow),
            new THREE.Vector3(portX * 0.85, by, frontZ + 0.09),
          ];
        } else {
          const portX = -BODY_W * 0.2 + ((idx * 0.35) % (BODY_W * 0.5));
          const zBow = frontZ + 0.34 + laneOffset * 0.35;
          pts = [
            new THREE.Vector3(portX, ay, frontZ + 0.09),
            new THREE.Vector3(portX + sideSign * 0.35, (ay + by) / 2, zBow),
            new THREE.Vector3(portX, by, frontZ + 0.09),
          ];
        }

        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, 24, isPower ? 0.042 : 0.03, 8, false);
        const glow = deriveCableGlowState({
          linkState: ev.verdict === 'FAIL' ? 'down' : ev.verdict === 'WARN' ? 'flapping' : 'up',
          medium: ev.link.kind === 'fiber' ? 'smf' : 'copper',
          errorRate: ev.verdict === 'WARN' ? 0.02 : 0,
        });
        const color = isPower && ev.verdict === 'PASS' ? '#f97316' : glow.colorHex;

        return { ev, geo, color, glow };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [evaluatedLinks, placedMap, frontZ, rearZ]);

  useEffect(() => {
    return () => {
      for (const b of built) b.geo.dispose();
    };
  }, [built]);

  return (
    <group>
      {built.map(({ ev, geo, color, glow }) => (
        <mesh key={ev.link.id} geometry={geo}>
          <meshStandardMaterial
            color={color}
            roughness={0.42}
            metalness={0.1}
            emissive={glow.colorHex}
            emissiveIntensity={glow.mode === 'healthy' ? 0.08 : glow.emissiveIntensity}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Airflow arrows (front cool cyan intake -> rear warm amber/red exhaust) */
function AirflowOverlay({
  rackHeightU,
  cabDepth,
  fanTrayFailed,
}: {
  rackHeightU: RackHeightU;
  cabDepth: number;
  fanTrayFailed: boolean;
}) {
  const innerH = getInnerHeight(rackHeightU);
  const exhaustColor = fanTrayFailed ? '#ef4444' : '#f97316';
  const rows = rackHeightU === 42 ? [0.22, 0.45, 0.68, 0.88] : [0.28, 0.58, 0.86];

  return (
    <group>
      {rows.map((frac, i) => {
        const y = PLINTH_H + innerH * frac;
        return (
          <group key={i}>
            {[-1.3, 0, 1.3].map((x) => (
              <group key={`in-${x}`} position={[x, y, cabDepth / 2 + 1.3]} rotation={[-Math.PI / 2, 0, 0]}>
                <mesh position={[0, -0.5, 0]}>
                  <cylinderGeometry args={[0.055, 0.055, 1.0, 8]} />
                  <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={0.9} />
                </mesh>
                <mesh position={[0, 0.2, 0]}>
                  <coneGeometry args={[0.17, 0.42, 10]} />
                  <meshStandardMaterial color="#67e8f9" emissive="#22d3ee" emissiveIntensity={1.0} />
                </mesh>
              </group>
            ))}

            {[-1.3, 0, 1.3].map((x) => (
              <group key={`out-${x}`} position={[x, y, -cabDepth / 2 - 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
                <mesh position={[0, -0.45, 0]}>
                  <cylinderGeometry args={[0.06, 0.06, 0.95, 8]} />
                  <meshStandardMaterial color={exhaustColor} emissive={exhaustColor} emissiveIntensity={0.95} />
                </mesh>
                <mesh position={[0, 0.22, 0]}>
                  <coneGeometry args={[0.18, 0.44, 10]} />
                  <meshStandardMaterial color={exhaustColor} emissive={exhaustColor} emissiveIntensity={1.1} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}
    </group>
  );
}

/** 19" 42U/24U Indoor Cabinet Assembly with swinging perforated door + removable side panels */
function IndoorRackCabinet({
  scene,
  deviceMap,
  evaluatedLinks,
  cooling,
  selectedUid,
  onSelectUid,
}: {
  scene: RackSceneState;
  deviceMap: Map<string, DeviceData>;
  evaluatedLinks: EvaluatedRackLink[];
  cooling: CoolingReport;
  selectedUid: string | null;
  onSelectUid: (uid: string | null) => void;
}) {
  const doorPivotRef = useRef<THREE.Group | null>(null);
  const { invalidate } = useThree();
  const cabDepth = getCabDepth(scene.rackHeightU);
  const innerH = getInnerHeight(scene.rackHeightU);
  const frontPostZ = cabDepth / 2 - mm(65);
  const rearPostZ = -cabDepth / 2 + mm(65);

  useEffect(() => {
    const grp = doorPivotRef.current;
    if (!grp) return;
    const targetRot = scene.doorOpen ? -Math.PI * 0.62 : 0;
    const proxy = { r: grp.rotation.y };
    const anim = animate(proxy, {
      r: targetRot,
      duration: 650,
      ease: 'outExpo',
      onUpdate: () => {
        grp.rotation.y = proxy.r;
        invalidate();
      },
    });
    return () => {
      anim.pause();
    };
  }, [scene.doorOpen, invalidate]);

  const thermalWarnSet = useMemo(
    () => new Set(cooling.alerts.filter((a) => a.severity === 'warn').map((a) => a.startU)),
    [cooling.alerts],
  );

  const sortedPlaced = useMemo(
    () => [...scene.placed].sort((a, b) => a.startU - b.startU),
    [scene.placed],
  );

  return (
    <group>
      <mesh position={[0, PLINTH_H * 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[CAB_W, PLINTH_H * 0.72, cabDepth]} />
        <meshStandardMaterial color="#191e26" metalness={0.55} roughness={0.52} />
      </mesh>
      {[
        [-CAB_W * 0.43, -cabDepth * 0.42],
        [CAB_W * 0.43, -cabDepth * 0.42],
        [-CAB_W * 0.43, cabDepth * 0.42],
        [CAB_W * 0.43, cabDepth * 0.42],
      ].map(([fx, fz], i) => (
        <mesh key={i} position={[fx, mm(18), fz]} castShadow>
          <cylinderGeometry args={[mm(32), mm(36), mm(36), 12]} />
          <meshStandardMaterial color="#0d1117" roughness={0.8} metalness={0.2} />
        </mesh>
      ))}

      <mesh position={[0, PLINTH_H + innerH + ROOF_H * 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[CAB_W, ROOF_H, cabDepth]} />
        <meshStandardMaterial color="#1c222b" metalness={0.55} roughness={0.48} />
      </mesh>
      <mesh position={[0, PLINTH_H + innerH + ROOF_H + 0.01, 0]}>
        <boxGeometry args={[CAB_W * 0.56, 0.02, cabDepth * 0.42]} />
        <meshStandardMaterial color="#0f141a" roughness={0.85} metalness={0.3} />
      </mesh>

      {[
        [-CAB_W / 2 + mm(28), -cabDepth / 2 + mm(28)],
        [CAB_W / 2 - mm(28), -cabDepth / 2 + mm(28)],
        [-CAB_W / 2 + mm(28), cabDepth / 2 - mm(28)],
        [CAB_W / 2 - mm(28), cabDepth / 2 - mm(28)],
      ].map(([px, pz], i) => (
        <mesh key={i} position={[px, PLINTH_H + innerH / 2, pz]} castShadow receiveShadow>
          <boxGeometry args={[mm(56), innerH, mm(56)]} />
          <meshStandardMaterial color="#202731" metalness={0.6} roughness={0.42} />
        </mesh>
      ))}

      {[
        [-RAIL_X, frontPostZ],
        [RAIL_X, frontPostZ],
        [-RAIL_X, rearPostZ],
        [RAIL_X, rearPostZ],
      ].map(([rx, rz], i) => (
        <mesh key={i} position={[rx, PLINTH_H + innerH / 2, rz]}>
          <boxGeometry args={[mm(32), innerH, mm(22)]} />
          <meshStandardMaterial color="#3c4654" metalness={0.72} roughness={0.35} />
        </mesh>
      ))}

      <InstancedRailHoles rackHeightU={scene.rackHeightU} cabDepth={cabDepth} />
      <InstancedRackScrews placed={scene.placed} cabDepth={cabDepth} />

      {!scene.hideSidePanels && (
        <group>
          {[-1, 1].map((side) => (
            <mesh
              key={side}
              position={[side * (CAB_W / 2 - mm(6)), PLINTH_H + innerH / 2, 0]}
              receiveShadow
            >
              <boxGeometry args={[mm(10), innerH - mm(8), cabDepth - mm(80)]} />
              <meshStandardMaterial
                color="#1c222c"
                metalness={0.5}
                roughness={0.5}
                transparent
                opacity={0.72}
              />
            </mesh>
          ))}
        </group>
      )}

      <group
        ref={doorPivotRef}
        position={[-CAB_W / 2 + mm(20), PLINTH_H + innerH / 2, cabDepth / 2 + mm(10)]}
        rotation={[0, scene.doorOpen ? -Math.PI * 0.62 : 0, 0]}
      >
        <mesh position={[CAB_W / 2 - mm(20), 0, 0]}>
          <boxGeometry args={[CAB_W - mm(32), innerH - mm(10), mm(18)]} />
          <meshStandardMaterial
            color="#151b23"
            metalness={0.62}
            roughness={0.45}
            transparent
            opacity={0.28}
          />
        </mesh>
        <mesh position={[CAB_W / 2 - mm(20), innerH / 2 - mm(20), 0]}>
          <boxGeometry args={[CAB_W - mm(30), mm(36), mm(22)]} />
          <meshStandardMaterial color="#1f2630" metalness={0.68} roughness={0.38} />
        </mesh>
        <mesh position={[CAB_W / 2 - mm(20), -innerH / 2 + mm(20), 0]}>
          <boxGeometry args={[CAB_W - mm(30), mm(36), mm(22)]} />
          <meshStandardMaterial color="#1f2630" metalness={0.68} roughness={0.38} />
        </mesh>
        <mesh position={[CAB_W - mm(54), 0, 0]}>
          <boxGeometry args={[mm(36), innerH - mm(10), mm(22)]} />
          <meshStandardMaterial color="#1f2630" metalness={0.68} roughness={0.38} />
        </mesh>
        <mesh position={[CAB_W - mm(66), 0, mm(22)]}>
          <boxGeometry args={[mm(18), mm(140), mm(20)]} />
          <meshStandardMaterial color="#4b5563" metalness={0.85} roughness={0.28} />
        </mesh>
      </group>

      {sortedPlaced.map((item, idx) => {
        const dev = deviceMap.get(item.deviceId);
        if (!dev) return null;
        const outletOn = item.pduOutlet ? (scene.pduOutletsOn[item.pduOutlet] ?? true) : true;
        const isOn = scene.pduBreakerOn && outletOn && item.powered;
        return (
          <RackDeviceMesh
            key={item.uid}
            item={item}
            device={dev}
            cabDepth={cabDepth}
            isOn={isOn}
            ledDelayMs={idx * 55}
            isSelected={selectedUid === item.uid}
            thermalWarn={thermalWarnSet.has(item.startU) || (scene.fanTrayFailed && dev.powerW >= 120)}
            fanTrayFailed={scene.fanTrayFailed}
            onSelect={() => onSelectUid(selectedUid === item.uid ? null : item.uid)}
          />
        );
      })}

      <RackCablesMesh evaluatedLinks={evaluatedLinks} placed={scene.placed} cabDepth={cabDepth} />

      {scene.showAirflow && (
        <AirflowOverlay
          rackHeightU={scene.rackHeightU}
          cabDepth={cabDepth}
          fanTrayFailed={scene.fanTrayFailed}
        />
      )}
    </group>
  );
}

/** Outdoor / FTTH Pole & Wall Mount Scene */
function OutdoorFtthScene({
  items,
  selectedUid,
  onSelectUid,
}: {
  items: OutdoorMountItem[];
  selectedUid: string | null;
  onSelectUid: (uid: string | null) => void;
}) {
  const cableGeos = useMemo(() => {
    const fosc = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.9, 0.25, 0.08),
      new THREE.Vector3(-0.9, 0.65, 0.26),
      new THREE.Vector3(-0.9, 1.32, 0.25),
    ]);
    const dropRight = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.75, 1.48, 0.24),
      new THREE.Vector3(0.2, 1.25, 0.3),
      new THREE.Vector3(1.1, 1.38, 0.16),
    ]);
    const feeder = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, 2.75, -0.05),
      new THREE.Vector3(-1.1, 2.25, 0.1),
      new THREE.Vector3(-0.9, 1.72, 0.24),
    ]);
    return [
      { key: 'fosc-fdb', geo: new THREE.TubeGeometry(fosc, 18, 0.024, 8, false), color: '#facc15' },
      { key: 'drop', geo: new THREE.TubeGeometry(dropRight, 18, 0.02, 8, false), color: '#22d3ee' },
      { key: 'feeder', geo: new THREE.TubeGeometry(feeder, 18, 0.032, 8, false), color: '#111827' },
    ];
  }, []);

  useEffect(() => {
    return () => {
      for (const c of cableGeos) c.geo.dispose();
    };
  }, [cableGeos]);

  return (
    <group>
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[6.8, 0.1, 3.8]} />
        <meshStandardMaterial color="#272d36" roughness={0.92} metalness={0.05} />
      </mesh>

      <mesh position={[-0.9, 1.7, -0.06]} castShadow receiveShadow>
        <cylinderGeometry args={[0.075, 0.095, 3.4, 20]} />
        <meshStandardMaterial color="#7d8794" metalness={0.72} roughness={0.38} />
      </mesh>

      {/* Masonry wall with horizontal panel seams */}
      <mesh position={[1.15, 1.45, -0.18]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 2.9, 0.22]} />
        <meshStandardMaterial color="#2f3742" roughness={0.9} metalness={0.06} />
      </mesh>
      {[0.6, 1.2, 1.8, 2.4].map((ry) => (
        <mesh key={ry} position={[1.15, ry, -0.065]}>
          <boxGeometry args={[2.3, 0.015, 0.01]} />
          <meshStandardMaterial color="#1f252d" roughness={0.95} />
        </mesh>
      ))}

      {cableGeos.map((c) => (
        <mesh key={c.key} geometry={c.geo}>
          <meshStandardMaterial color={c.color} roughness={0.48} />
        </mesh>
      ))}

      {items.map((item) => {
        const isFosc = item.deviceId.includes('fosc');
        const isIot = item.deviceId.includes('rak');
        const isSel = selectedUid === item.uid;
        return (
          <group
            key={item.uid}
            position={[item.x, item.y, item.mount === 'wall' ? 0.04 : 0.16]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectUid(isSel ? null : item.uid);
            }}
          >
            {isFosc ? (
              <group>
                <mesh castShadow>
                  <cylinderGeometry args={[0.16, 0.16, 0.44, 20]} />
                  <meshStandardMaterial
                    color="#1a1f26"
                    roughness={0.42}
                    metalness={0.25}
                    emissive={isSel ? '#14b8a6' : '#000000'}
                    emissiveIntensity={0.22}
                  />
                </mesh>
                <mesh position={[0, 0.22, 0]}>
                  <sphereGeometry args={[0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
                  <meshStandardMaterial color="#1a1f26" roughness={0.4} metalness={0.25} />
                </mesh>
                <mesh position={[0, -0.14, 0]}>
                  <cylinderGeometry args={[0.175, 0.175, 0.045, 20]} />
                  <meshStandardMaterial color="#5eead4" roughness={0.35} metalness={0.5} />
                </mesh>
              </group>
            ) : isIot ? (
              <group>
                {/* Wall mounting bracket */}
                <mesh position={[0, 0, -0.095]}>
                  <boxGeometry args={[0.42, 0.34, 0.04]} />
                  <meshStandardMaterial color="#1c222a" metalness={0.75} roughness={0.38} />
                </mesh>
                <mesh castShadow>
                  <boxGeometry args={[0.38, 0.42, 0.15]} />
                  <meshStandardMaterial
                    color="#cfd6df"
                    roughness={0.48}
                    metalness={0.2}
                    emissive={isSel ? '#14b8a6' : '#000000'}
                    emissiveIntensity={0.22}
                  />
                </mesh>
                {[-0.12, 0.12].map((ax) => (
                  <mesh key={ax} position={[ax, 0.42, 0]} castShadow>
                    <cylinderGeometry args={[0.016, 0.022, 0.46, 12]} />
                    <meshStandardMaterial color="#e5e9ef" roughness={0.35} />
                  </mesh>
                ))}
                <mesh position={[0, 0.08, 0.082]}>
                  <sphereGeometry args={[0.014, 10, 10]} />
                  <meshStandardMaterial
                    color="#22c55e"
                    emissive="#22c55e"
                    emissiveIntensity={1.6}
                    toneMapped={false}
                  />
                </mesh>
              </group>
            ) : (
              <group>
                <mesh castShadow>
                  <boxGeometry args={[0.42, 0.48, 0.18]} />
                  <meshStandardMaterial
                    color="#cbd3dd"
                    roughness={0.52}
                    metalness={0.14}
                    emissive={isSel ? '#14b8a6' : '#000000'}
                    emissiveIntensity={0.2}
                  />
                </mesh>
                {[-0.12, 0.12].map((ly) => (
                  <mesh key={ly} position={[0.215, ly, 0.03]}>
                    <boxGeometry args={[0.025, 0.06, 0.05]} />
                    <meshStandardMaterial color="#334155" roughness={0.6} />
                  </mesh>
                ))}
                {[-0.12, -0.06, 0, 0.06, 0.12].map((px) => (
                  <mesh key={px} position={[px, -0.25, 0.02]}>
                    <boxGeometry args={[0.03, 0.035, 0.04]} />
                    <meshStandardMaterial color="#16a34a" roughness={0.4} />
                  </mesh>
                ))}
              </group>
            )}

            {item.mount === 'pole' && (
              <mesh position={[0, 0, -0.17]}>
                <torusGeometry args={[0.095, 0.012, 8, 20]} />
                <meshStandardMaterial color="#9aa6b8" metalness={0.85} roughness={0.25} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

export function RackStage3D({
  scene,
  deviceMap,
  evaluatedLinks,
  cooling,
  selectedUid,
  onSelectUid,
  cameraView,
  cameraSignal,
}: RackStage3DProps) {
  const sceneTheme = useSceneTheme();
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const labelDomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const bgHex = sceneTheme.isLight ? sceneTheme.bg : '#0c1118';
  const isOutdoor = scene.sceneMode === 'outdoor-ftth';
  const cabDepth = getCabDepth(scene.rackHeightU);
  const fogNear = isOutdoor ? 11 : scene.rackHeightU === 42 ? 58 : 38;
  const fogFar = isOutdoor ? 32 : scene.rackHeightU === 42 ? 120 : 88;
  const shadowExtent = isOutdoor ? 7 : scene.rackHeightU === 42 ? 20 : 14;

  // Compute crisp 3D->2D label anchor list (zero drei <Html> roots!)
  const labelAnchors = useMemo<LabelAnchor[]>(() => {
    if (!scene.showLabels) return [];
    if (isOutdoor) {
      return scene.outdoorItems.map((item) => {
        const isIot = item.deviceId.includes('rak');
        return {
          id: item.uid,
          text: item.labelTag ?? deviceMap.get(item.deviceId)?.model ?? item.deviceId,
          pos: [item.x, item.y + (isIot ? 0.72 : 0.34), item.mount === 'wall' ? 0.14 : 0.28],
          tone: selectedUid === item.uid ? 'selected' : 'default',
          align: 'center',
        };
      });
    }

    const thermalWarnSet = new Set(
      cooling.alerts.filter((a) => a.severity === 'warn').map((a) => a.startU),
    );
    const frontZ = cabDepth / 2 - mm(65);
    const out: LabelAnchor[] = [];

    for (const item of scene.placed) {
      if (!item.labelTag) continue;
      const dev = deviceMap.get(item.deviceId);
      const yCenter = getUBottomY(item.startU) + (item.heightU * U_H) / 2;
      const warn =
        thermalWarnSet.has(item.startU) || (scene.fanTrayFailed && (dev?.powerW ?? 0) >= 120);
      out.push({
        id: item.uid,
        prefix: `U${item.startU}`,
        text: item.labelTag,
        pos: [-FACE_W / 2 - 0.55, yCenter, frontZ + 0.08],
        tone: selectedUid === item.uid ? 'selected' : warn ? 'warn' : 'default',
        align: 'left',
      });
    }
    return out;
  }, [scene, isOutdoor, deviceMap, cooling.alerts, selectedUid, cabDepth]);

  return (
    <div className="relative h-full w-full overflow-hidden" style={{ backgroundColor: bgHex }}>
      <Canvas
        frameloop="demand"
        dpr={isSoftwareGl ? 1 : [1, 2]}
        shadows={!isSoftwareGl}
        gl={{
          antialias: !isSoftwareGl,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        camera={{ fov: 35, near: 0.1, far: 240, position: [14, 12, 26] }}
        onPointerMissed={() => onSelectUid(null)}
      >
        <color attach="background" args={[bgHex]} />
        <fog attach="fog" args={[bgHex, fogNear, fogFar]} />

        <StudioEnvironment />

        <hemisphereLight
          args={[
            sceneTheme.isLight ? '#ffffff' : '#c8daf2',
            sceneTheme.isLight ? '#94a3b8' : '#1a2230',
            sceneTheme.isLight ? 1.05 : 0.9,
          ]}
        />
        <directionalLight
          position={[14, 24, 18]}
          intensity={sceneTheme.isLight ? 1.75 : 2.05}
          castShadow={!isSoftwareGl}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-shadowExtent}
          shadow-camera-right={shadowExtent}
          shadow-camera-top={shadowExtent * 1.4}
          shadow-camera-bottom={-shadowExtent * 0.4}
          shadow-camera-near={1}
          shadow-camera-far={95}
        />
        <directionalLight
          position={[-12, 10, -14]}
          intensity={sceneTheme.isLight ? 0.85 : 1.0}
          color={sceneTheme.isLight ? '#e2e8f0' : '#a9c8f0'}
        />

        {!isOutdoor && (
          <group>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
              <planeGeometry args={[140, 140]} />
              <meshStandardMaterial
                color={sceneTheme.isLight ? sceneTheme.floor : '#0f151e'}
                roughness={sceneTheme.isLight ? 0.95 : 0.9}
                metalness={sceneTheme.isLight ? 0.02 : 0.05}
              />
            </mesh>
            <gridHelper
              key={sceneTheme.theme}
              args={[
                64,
                32,
                sceneTheme.isLight ? sceneTheme.gridMajor : '#243040',
                sceneTheme.isLight ? sceneTheme.gridMinor : '#16202c',
              ]}
              position={[0, 0.005, 0]}
            />
          </group>
        )}

        {isOutdoor ? (
          <OutdoorFtthScene
            items={scene.outdoorItems}
            selectedUid={selectedUid}
            onSelectUid={onSelectUid}
          />
        ) : (
          <IndoorRackCabinet
            scene={scene}
            deviceMap={deviceMap}
            evaluatedLinks={evaluatedLinks}
            cooling={cooling}
            selectedUid={selectedUid}
            onSelectUid={onSelectUid}
          />
        )}

        <RackCameraRig
          sceneMode={scene.sceneMode}
          rackHeightU={scene.rackHeightU}
          cameraView={cameraView}
          cameraSignal={cameraSignal}
          isSoftwareGl={isSoftwareGl}
        />

        <LabelProjector anchors={labelAnchors} domRefs={labelDomRefs} />
      </Canvas>

      {/* Pure DOM 2D projected label overlay (crisp 13px, zero React root unmount errors) */}
      {scene.showLabels && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labelAnchors.map((a) => {
            const cls =
              a.tone === 'selected'
                ? 'border-teal-300 bg-[#072426]/94 text-teal-100'
                : a.tone === 'warn'
                  ? 'border-amber-400/70 bg-[#231407]/92 text-amber-200'
                  : a.tone === 'fail'
                    ? 'border-red-400/80 bg-[#2b0b0e]/94 text-red-200'
                    : 'border-slate-600/75 bg-[#0B1220]/90 text-[#E8ECF2]';
            return (
              <div
                key={a.id}
                ref={(el) => {
                  labelDomRefs.current[a.id] = el;
                }}
                style={{ left: 0, top: 0, opacity: 0, willChange: 'transform' }}
                className={`absolute whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[13px] font-medium leading-none shadow-md transition-opacity duration-150 ${cls}`}
              >
                {a.prefix && <span className="mr-1.5 text-[#8794A6]">{a.prefix}</span>}
                {a.text}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

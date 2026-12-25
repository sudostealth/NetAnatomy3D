import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { useNavigate } from 'react-router';
import { animate, ANIME_EASES } from '../anim';
import { useAppStore } from '../store/useAppStore';
import { detectSoftwareWebGL, isWebGLAvailable, prefersReducedMotion } from './glSupport';
import { ErrorBoundary } from '../ui/ErrorBoundary';
import { useLocale } from '../lib/i18nFormat';
import { setGlobalCursorMode, triggerPing } from '../features/home/anim/homeAnimBus';
import { SCENE_THEMES } from './useSceneTheme';

interface TopologyNodeMeta {
  id: string;
  route: string;
  role: string;
  title: string;
  detail: string;
  rxMetric: string;
  accent: string;
}

const TOPOLOGY_NODES: Record<string, TopologyNodeMeta> = {
  olt: {
    id: 'olt',
    route: '/device/vsol-v1600d4',
    role: 'POP · GPON OLT',
    title: 'V-SOL V1600D4',
    detail: '4× GPON PON ports (+3.5 dBm Class B+) · 2× 10G SFP+ uplinks',
    rxMetric: 'TX +3.5 dBm · 1490 nm',
    accent: '#22d3ee',
  },
  sfp: {
    id: 'sfp',
    route: '/lab',
    role: 'OPTIC · Class B+ SFP',
    title: 'GPON OLT SFP (1490/1310 nm)',
    detail: '2.488G Tx / 1.244G Rx · SC/UPC receptacle · DDM enabled',
    rxMetric: '+1.5 to +5.0 dBm Tx',
    accent: '#38bdf8',
  },
  splitter: {
    id: 'splitter',
    route: '/device/splitter-plc-1x4',
    role: 'ODN · PLC Splitter',
    title: '1:4 PLC SC/APC Splitter',
    detail: 'Passive quartz waveguide · balanced -7.2 dB optical split',
    rxMetric: '-7.2 dB insertion',
    accent: '#16a34a',
  },
  onu1: {
    id: 'onu1',
    route: '/device/vsol-v2801q',
    role: 'CPE · 1GE ONU',
    title: 'V-SOL V2801Q',
    detail: '1× SC/APC GPON + 1× GbE RJ45 · subscriber bridge ONU',
    rxMetric: 'RX -16.8 dBm · PASS',
    accent: '#10b981',
  },
  onu2: {
    id: 'onu2',
    route: '/device/huawei-hg8310m',
    role: 'CPE · Bridge ONT',
    title: 'Huawei EchoLife HG8310M',
    detail: 'Compact FTTH bridge ONT · SC/APC optical input',
    rxMetric: 'RX -17.4 dBm · PASS',
    accent: '#10b981',
  },
  onu3: {
    id: 'onu3',
    route: '/device/zte-zxhn-f660',
    role: 'CPE · Wi-Fi ONT',
    title: 'ZTE ZXHN F660',
    detail: 'GPON HGU · 4× LAN + POTS + Wi-Fi for home subscribers',
    rxMetric: 'RX -18.2 dBm · PASS',
    accent: '#10b981',
  },
};

const OLT_POS = new THREE.Vector3(-1.16, 0.22, 0.04);
const SPLITTER_POS = new THREE.Vector3(-0.02, 0.05, 0.22);
const ONU_POSITIONS: Array<{
  key: 'onu1' | 'onu2' | 'onu3';
  pos: THREE.Vector3;
  speed: number;
  phase: number;
}> = [
  { key: 'onu1', pos: new THREE.Vector3(1.14, 0.54, -0.28), speed: 0.22, phase: 0.0 },
  { key: 'onu2', pos: new THREE.Vector3(1.22, 0.06, 0.14), speed: 0.19, phase: 0.32 },
  { key: 'onu3', pos: new THREE.Vector3(1.12, -0.44, -0.14), speed: 0.21, phase: 0.68 },
];

interface FiberLinkProps {
  curve: THREE.CatmullRomCurve3;
  pulseColor: string;
  speed: number;
  phase: number;
  reducedMotion: boolean;
  thickness?: number;
}

function FiberLink({
  curve,
  pulseColor,
  speed,
  phase,
  reducedMotion,
  thickness = 0.011,
}: FiberLinkProps) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const reversePulseRef = useRef<THREE.Mesh>(null);

  const tubeGeom = useMemo(
    () => new THREE.TubeGeometry(curve, 36, thickness, 8, false),
    [curve, thickness],
  );

  useEffect(() => {
    return () => {
      tubeGeom.dispose();
    };
  }, [tubeGeom]);

  const pulseProxyRef = useRef({ t: phase % 1, rt: (phase + 0.5) % 1 });

  useEffect(() => {
    if (reducedMotion) return;
    const dur = Math.max(1800, 1000 / Math.max(0.08, speed));
    const p = pulseProxyRef.current;
    const a1 = animate(p, {
      t: [phase % 1, (phase % 1) + 1],
      duration: dur,
      loop: true,
      ease: 'linear',
    });
    const a2 = animate(p, {
      rt: [(phase + 0.5) % 1, (phase + 0.5) % 1 - 1],
      duration: dur * 1.18,
      loop: true,
      ease: 'linear',
    });
    return () => {
      a1.revert();
      a2.revert();
    };
  }, [phase, reducedMotion, speed]);

  useFrame(() => {
    if (reducedMotion) return;
    const t = ((pulseProxyRef.current.t % 1) + 1) % 1;
    if (pulseRef.current) {
      curve.getPointAt(t, pulseRef.current.position);
    }
    if (reversePulseRef.current) {
      const rt = ((pulseProxyRef.current.rt % 1) + 1) % 1;
      curve.getPointAt(rt, reversePulseRef.current.position);
    }
  });

  return (
    <group>
      <mesh geometry={tubeGeom}>
        <meshStandardMaterial color="#facc15" roughness={0.38} metalness={0.12} />
      </mesh>
      {!reducedMotion && (
        <>
          <mesh ref={pulseRef}>
            <sphereGeometry args={[thickness * 2.4, 10, 10]} />
            <meshBasicMaterial color={pulseColor} />
          </mesh>
          <mesh ref={reversePulseRef}>
            <sphereGeometry args={[thickness * 1.85, 8, 8]} />
            <meshBasicMaterial color="#fbbf24" />
          </mesh>
        </>
      )}
    </group>
  );
}

interface BlinkingLedProps {
  position: [number, number, number];
  color: string;
  rate: number;
  phase: number;
  reducedMotion: boolean;
  brightened?: boolean;
}

function BlinkingLed({
  position,
  color,
  rate,
  phase,
  reducedMotion,
  brightened = false,
}: BlinkingLedProps) {
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!matRef.current) return;
    if (reducedMotion) {
      matRef.current.opacity = 1;
      return;
    }
    const wave = Math.sin(clock.getElapsedTime() * (brightened ? rate * 1.5 : rate) + phase);
    matRef.current.opacity = brightened ? (wave > -0.5 ? 1 : 0.65) : wave > -0.15 ? 1 : 0.22;
    if (meshRef.current) {
      const s = brightened ? 1.38 : 1;
      meshRef.current.scale.setScalar(s);
    }
  });

  return (
    <mesh ref={meshRef} position={position}>
      <sphereGeometry args={[0.015, 8, 8]} />
      <meshBasicMaterial ref={matRef} color={color} transparent opacity={1} />
    </mesh>
  );
}

interface HeroSceneContentProps {
  hoveredNodeId: string | null;
  onHoverNode: (id: string | null) => void;
  onSelectRoute: (route: string) => void;
  reducedMotion: boolean;
  autoRotate: boolean;
  onInteract: () => void;
  pointerNormRef: React.MutableRefObject<{ x: number; y: number }>;
  isLight: boolean;
}

function HeroSceneContent({
  hoveredNodeId,
  onHoverNode,
  onSelectRoute,
  reducedMotion,
  autoRotate,
  onInteract,
  pointerNormRef,
  isLight,
}: HeroSceneContentProps) {
  const rigRef = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  const lastAspectBucketRef = useRef<'portrait' | 'landscape' | null>(null);
  const maxTiltRad = THREE.MathUtils.degToRad(6);

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const bucket: 'portrait' | 'landscape' = aspect < 1.15 ? 'portrait' : 'landscape';
    if (lastAspectBucketRef.current === bucket) return;
    lastAspectBucketRef.current = bucket;
    const distScale = bucket === 'portrait' ? 1.82 : 1.0;
    camera.position.set(0.05 * distScale, 1.32 * (bucket === 'portrait' ? 1.32 : 1), 3.72 * distScale);
    camera.updateProjectionMatrix();
  }, [camera, size.height, size.width]);

  const trunkCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(OLT_POS.x + 0.11, OLT_POS.y - 0.01, OLT_POS.z + 0.23),
        new THREE.Vector3(-0.74, 0.19, 0.38),
        new THREE.Vector3(-0.38, 0.08, 0.36),
        new THREE.Vector3(SPLITTER_POS.x - 0.18, SPLITTER_POS.y, SPLITTER_POS.z),
      ]),
    [],
  );

  const dropCurves = useMemo(
    () =>
      ONU_POSITIONS.map((onu, idx) => {
        const yOffset = (1 - idx) * 0.042;
        return new THREE.CatmullRomCurve3([
          new THREE.Vector3(SPLITTER_POS.x + 0.18, SPLITTER_POS.y + yOffset, SPLITTER_POS.z),
          new THREE.Vector3(0.38, SPLITTER_POS.y + yOffset * 2.3, 0.28 - idx * 0.08),
          new THREE.Vector3(0.76, onu.pos.y * 0.85, onu.pos.z * 0.85),
          new THREE.Vector3(onu.pos.x - 0.19, onu.pos.y, onu.pos.z),
        ]);
      }),
    [],
  );

  useFrame(({ clock }) => {
    if (!rigRef.current || reducedMotion) return;
    rigRef.current.position.y = Math.sin(clock.getElapsedTime() * 0.32) * 0.016;
    // Spring-damped cursor parallax (max ±6°)
    const targetRotY = pointerNormRef.current.x * maxTiltRad;
    const targetRotX = pointerNormRef.current.y * maxTiltRad * 0.7;
    rigRef.current.rotation.y += (targetRotY - rigRef.current.rotation.y) * 0.08;
    rigRef.current.rotation.x += (targetRotX - rigRef.current.rotation.x) * 0.08;
  });

  const oltHovered = hoveredNodeId === 'olt';
  const sfpHovered = hoveredNodeId === 'sfp';
  const splitterHovered = hoveredNodeId === 'splitter';
  const trunkBoost = oltHovered || sfpHovered || splitterHovered;

  return (
    <group ref={rigRef}>
      {/* Ground architectural grid */}
      <gridHelper
        key={isLight ? 'light' : 'dark'}
        args={[
          6.5,
          18,
          isLight ? SCENE_THEMES.light.gridMajor : '#1e3a5f',
          isLight ? SCENE_THEMES.light.gridMinor : '#0f172a',
        ]}
        position={[0, -0.92, 0]}
      />

      {/* 1. OLT CHASSIS WITH PROTRUDING SFP MODULES */}
      <group
        position={[OLT_POS.x, OLT_POS.y + (oltHovered ? 0.036 : 0), OLT_POS.z]}
        scale={oltHovered ? 1.045 : 1}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverNode('olt');
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverNode(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoute(TOPOLOGY_NODES.olt.route);
        }}
      >
        {/* Rack ears */}
        <mesh position={[-0.38, 0, 0.14]} castShadow>
          <boxGeometry args={[0.045, 0.16, 0.015]} />
          <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.3} />
        </mesh>
        <mesh position={[0.38, 0, 0.14]} castShadow>
          <boxGeometry args={[0.045, 0.16, 0.015]} />
          <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.3} />
        </mesh>

        {/* Main 1U chassis */}
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.72, 0.155, 0.36]} />
          <meshStandardMaterial
            color={oltHovered ? '#334155' : '#26344d'}
            metalness={0.55}
            roughness={0.36}
            emissive={oltHovered ? '#0e7490' : '#082f49'}
            emissiveIntensity={oltHovered ? 0.38 : 0.14}
          />
        </mesh>

        {/* Top silkscreen accent bar */}
        <mesh position={[0, 0.066, 0.182]}>
          <boxGeometry args={[0.7, 0.012, 0.005]} />
          <meshBasicMaterial color="#22d3ee" />
        </mesh>

        {/* 4 GPON SFP cages + inserted transceivers */}
        {[-0.22, -0.11, 0.0, 0.11].map((px, i) => {
          const isPrimaryTrunkSfp = i === 3;
          return (
            <group
              key={i}
              position={[px, -0.01, 0.182]}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverNode('sfp');
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                onHoverNode(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectRoute(TOPOLOGY_NODES.sfp.route);
              }}
            >
              {/* Metallic SFP Cage */}
              <mesh>
                <boxGeometry args={[0.074, 0.046, 0.022]} />
                <meshStandardMaterial color="#64748b" metalness={0.85} roughness={0.25} />
              </mesh>
              {/* Protruding SFP Transceiver Sleeve & Bail Latch */}
              <mesh position={[0, 0, 0.024]}>
                <boxGeometry args={[0.056, 0.034, 0.042]} />
                <meshStandardMaterial
                  color={sfpHovered ? '#38bdf8' : '#94a3b8'}
                  metalness={0.82}
                  roughness={0.22}
                  emissive={sfpHovered ? '#0284c7' : '#000000'}
                  emissiveIntensity={sfpHovered ? 0.4 : 0}
                />
              </mesh>
              <mesh position={[0, -0.006, 0.047]}>
                <boxGeometry args={[0.048, 0.014, 0.008]} />
                <meshStandardMaterial
                  color={isPrimaryTrunkSfp ? '#22d3ee' : i === 0 ? '#16a34a' : '#3b82f6'}
                  roughness={0.35}
                />
              </mesh>
              <BlinkingLed
                position={[0, 0.032, 0.006]}
                color={isPrimaryTrunkSfp ? '#22d3ee' : '#34D399'}
                rate={2.4 + i * 0.5}
                phase={i}
                reducedMotion={reducedMotion}
                brightened={oltHovered || sfpHovered}
              />
            </group>
          );
        })}

        {/* 10G SFP+ Uplink Cages + RJ45 Mgmt */}
        {[0.21, 0.28].map((px, i) => (
          <group key={i} position={[px, -0.01, 0.182]}>
            <mesh>
              <boxGeometry args={[0.052, 0.044, 0.018]} />
              <meshStandardMaterial color="#1e293b" metalness={0.55} roughness={0.4} />
            </mesh>
            <BlinkingLed
              position={[0, 0.03, 0.005]}
              color={i === 0 ? '#22d3ee' : '#34D399'}
              rate={2.8 + i * 0.6}
              phase={i * 0.9}
              reducedMotion={reducedMotion}
            />
          </group>
        ))}

        {/* Chassis PWR / ALM LEDs */}
        <BlinkingLed
          position={[-0.31, 0.032, 0.184]}
          color="#34D399"
          rate={1.2}
          phase={0}
          reducedMotion={reducedMotion}
        />
        <BlinkingLed
          position={[-0.31, -0.018, 0.184]}
          color="#FBBF24"
          rate={3.1}
          phase={1.1}
          reducedMotion={reducedMotion}
        />
      </group>

      {/* 2. TRUNK FIBER */}
      <FiberLink
        curve={trunkCurve}
        pulseColor="#22d3ee"
        speed={trunkBoost ? 0.56 : 0.24}
        phase={0}
        reducedMotion={reducedMotion}
        thickness={trunkBoost ? 0.016 : 0.014}
      />

      {/* 3. PLC 1:4 SPLITTER */}
      <group
        position={[SPLITTER_POS.x, SPLITTER_POS.y + (splitterHovered ? 0.038 : 0), SPLITTER_POS.z]}
        scale={splitterHovered ? 1.075 : 1}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHoverNode('splitter');
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          onHoverNode(null);
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoute(TOPOLOGY_NODES.splitter.route);
        }}
      >
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.34, 0.19, 0.24]} />
          <meshStandardMaterial
            color={splitterHovered ? '#475569' : '#334155'}
            metalness={0.55}
            roughness={0.38}
            emissive={splitterHovered ? '#166534' : '#0f172a'}
            emissiveIntensity={splitterHovered ? 0.24 : 0.06}
          />
        </mesh>
        {/* Top SC/APC anodized green indicator strip */}
        <mesh position={[0, 0.097, 0]}>
          <boxGeometry args={[0.32, 0.008, 0.22]} />
          <meshStandardMaterial color="#16a34a" roughness={0.4} metalness={0.1} />
        </mesh>
        {/* SC/APC green input adapter */}
        <mesh position={[-0.178, 0, 0]}>
          <boxGeometry args={[0.03, 0.04, 0.04]} />
          <meshStandardMaterial color="#16a34a" roughness={0.35} />
        </mesh>
        {/* 3 active + 1 spare SC/APC green output adapters */}
        {[1.5, 0.5, -0.5, -1.5].map((slot, idx) => (
          <mesh key={idx} position={[0.178, slot * 0.032, 0]}>
            <boxGeometry args={[0.03, 0.025, 0.036]} />
            <meshStandardMaterial color="#16a34a" roughness={0.35} />
          </mesh>
        ))}
      </group>

      {/* 4. DROP FIBERS + 3 ONUs */}
      {ONU_POSITIONS.map((onu, idx) => {
        const hovered = hoveredNodeId === onu.key;
        const dropBoost = hovered || splitterHovered;
        return (
          <group key={onu.key}>
            <FiberLink
              curve={dropCurves[idx]}
              pulseColor="#10b981"
              speed={dropBoost ? onu.speed * 2.2 : onu.speed}
              phase={onu.phase}
              reducedMotion={reducedMotion}
              thickness={dropBoost ? 0.012 : 0.01}
            />
            <group
              position={[onu.pos.x, onu.pos.y + (hovered ? 0.036 : 0), onu.pos.z]}
              scale={hovered ? 1.075 : 1}
              onPointerOver={(e) => {
                e.stopPropagation();
                onHoverNode(onu.key);
              }}
              onPointerOut={(e) => {
                e.stopPropagation();
                onHoverNode(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectRoute(TOPOLOGY_NODES[onu.key].route);
              }}
            >
              {/* ONU housing */}
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.38, 0.095, 0.25]} />
                <meshStandardMaterial
                  color={hovered ? '#1e293b' : '#f1f5f9'}
                  roughness={0.34}
                  metalness={0.1}
                  emissive={hovered ? '#10b981' : '#000000'}
                  emissiveIntensity={hovered ? 0.28 : 0}
                />
              </mesh>
              {/* Dark recessed front LED strip */}
              <mesh position={[0, 0.049, 0.05]}>
                <boxGeometry args={[0.28, 0.006, 0.042]} />
                <meshStandardMaterial color="#0f172a" roughness={0.5} />
              </mesh>
              {/* Dual Wi-Fi antennas on HGU model (onu3) */}
              {onu.key === 'onu3' && (
                <>
                  <mesh position={[-0.14, 0.11, -0.09]} rotation={[0, 0, 0.12]}>
                    <cylinderGeometry args={[0.011, 0.014, 0.2, 8]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
                  </mesh>
                  <mesh position={[0.14, 0.11, -0.09]} rotation={[0, 0, -0.12]}>
                    <cylinderGeometry args={[0.011, 0.014, 0.2, 8]} />
                    <meshStandardMaterial color="#e2e8f0" roughness={0.4} />
                  </mesh>
                </>
              )}
              {/* SC/APC PON input */}
              <mesh position={[-0.195, 0, 0]}>
                <boxGeometry args={[0.025, 0.036, 0.036]} />
                <meshStandardMaterial color="#16a34a" roughness={0.35} />
              </mesh>
              {/* Blinking PON + LAN LEDs */}
              <BlinkingLed
                position={[-0.085, 0.055, 0.05]}
                color="#34D399"
                rate={1.4}
                phase={idx * 0.7}
                reducedMotion={reducedMotion}
                brightened={hovered}
              />
              <BlinkingLed
                position={[0, 0.055, 0.05]}
                color="#22d3ee"
                rate={2.6 + idx * 0.4}
                phase={idx * 1.1}
                reducedMotion={reducedMotion}
                brightened={hovered}
              />
              <BlinkingLed
                position={[0.085, 0.055, 0.05]}
                color="#34D399"
                rate={1.9}
                phase={idx * 0.4}
                reducedMotion={reducedMotion}
                brightened={hovered}
              />
            </group>
          </group>
        );
      })}

      <OrbitControls
        makeDefault
        enableZoom={false}
        enablePan={false}
        autoRotate={autoRotate && !reducedMotion}
        autoRotateSpeed={0.35}
        onStart={onInteract}
        enableDamping={!reducedMotion}
        dampingFactor={0.07}
        minPolarAngle={Math.PI * 0.22}
        maxPolarAngle={Math.PI * 0.48}
        target={[0.0, -0.04, 0.02]}
      />
    </group>
  );
}

export function HeroTopology3D() {
  const { t, isBn, n } = useLocale('home');
  const navigate = useNavigate();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const tooltipElRef = useRef<HTMLDivElement | null>(null);
  const tooltipPosRef = useRef<{ x: number; y: number }>({ x: 180, y: 120 });
  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const theme = useAppStore((s) => s.theme);
  const isLight = theme === 'light';
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [userInteracted, setUserInteracted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [tabHidden, setTabHidden] = useState(false);

  const handleInteract = useCallback(() => {
    setUserInteracted(true);
  }, []);

  const handleSelectRoute = useCallback(
    (route: string) => {
      navigate(route);
    },
    [navigate],
  );

  // Pause rendering when hero scrolled off-screen or browser tab is hidden
  useEffect(() => {
    const onVis = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);

    const el = stageRef.current;
    let observer: IntersectionObserver | null = null;
    if (el && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          setInViewport(entry.isIntersecting);
        },
        { threshold: 0.05 },
      );
      observer.observe(el);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    document.body.style.cursor = hoveredNodeId ? 'pointer' : '';
    setGlobalCursorMode(hoveredNodeId ? 'device' : 'default');
    return () => {
      document.body.style.cursor = '';
      setGlobalCursorMode('default');
    };
  }, [hoveredNodeId]);

  const webglReady = useMemo(() => isWebGLAvailable(), []);
  const pauseLoop = tabHidden || !inViewport;
  const staticEffects = reducedMotion;

  const topologyFallback = (
    <div
      className={`flex h-full flex-col justify-center gap-3 p-5 ${
        isLight ? 'bg-[#DCE2EB]' : 'bg-[#080d1a]'
      }`}
    >
      <div className="grid grid-cols-3 items-center gap-3 text-xs">
        <button
          type="button"
          onClick={() => handleSelectRoute(TOPOLOGY_NODES.olt.route)}
          className={`rounded-lg border p-3 text-left transition-colors ${
            isLight
              ? 'border-[#0E7490]/35 bg-white hover:border-[#0E7490]'
              : 'border-cyan-400/35 bg-[#0d1627] hover:border-cyan-400'
          }`}
        >
          <div className={`font-mono text-[13px] ${isLight ? 'text-[#0E7490]' : 'text-cyan-300'}`}>
            POP · OLT
          </div>
          <div className={`mt-0.5 font-semibold ${isLight ? 'text-[#0F172A]' : 'text-slate-100'}`}>
            V-SOL V1600D4
          </div>
          <div className={`mt-1 font-mono text-[13px] ${isLight ? 'text-[#047857]' : 'text-emerald-300'}`}>
            TX +3.5 dBm
          </div>
        </button>
        <button
          type="button"
          onClick={() => handleSelectRoute(TOPOLOGY_NODES.splitter.route)}
          className={`rounded-lg border p-3 text-left transition-colors ${
            isLight
              ? 'border-[#475569]/35 bg-white hover:border-[#15803D]'
              : 'border-slate-500/40 bg-[#0d1627] hover:border-emerald-400'
          }`}
        >
          <div className={`font-mono text-[13px] ${isLight ? 'text-[#15803D]' : 'text-emerald-300'}`}>
            ODN · SPLITTER
          </div>
          <div className={`mt-0.5 font-semibold ${isLight ? 'text-[#0F172A]' : 'text-slate-100'}`}>
            1:4 PLC SC/APC
          </div>
          <div className={`mt-1 font-mono text-[13px] ${isLight ? 'text-[#B45309]' : 'text-amber-300'}`}>
            -7.2 dB Split
          </div>
        </button>
        <button
          type="button"
          onClick={() => handleSelectRoute(TOPOLOGY_NODES.onu1.route)}
          className={`rounded-lg border p-3 text-left transition-colors ${
            isLight
              ? 'border-[#047857]/35 bg-white hover:border-[#047857]'
              : 'border-emerald-400/35 bg-[#0d1627] hover:border-emerald-400'
          }`}
        >
          <div className={`font-mono text-[13px] ${isLight ? 'text-[#047857]' : 'text-emerald-300'}`}>
            CPE · 3× ONUs
          </div>
          <div className={`mt-0.5 font-semibold ${isLight ? 'text-[#0F172A]' : 'text-slate-100'}`}>
            HG8310M / V2801Q
          </div>
          <div className={`mt-1 font-mono text-[13px] ${isLight ? 'text-[#047857]' : 'text-emerald-300'}`}>
            RX -17.4 dBm
          </div>
        </button>
      </div>
      <p className={`text-center font-mono text-[13px] ${isLight ? 'text-[#334155]' : 'text-slate-400'}`}>
        {isBn
          ? 'ইন্টারঅ্যাক্টিভ FTTH স্কিম্যাটিক মোড (স্পেক দেখতে যেকোনো নোডে ক্লিক করুন)'
          : 'Interactive FTTH schematic mode (click any node to open full hardware specs)'}
      </p>
    </div>
  );

  useEffect(() => {
    const el = stageRef.current;
    if (!el || staticEffects) return;
    const anim = animate(el, {
      opacity: [0.45, 1],
      scale: [0.985, 1],
      duration: 580,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [staticEffects]);

  return (
    <div
      ref={stageRef}
      data-testid="hero-3d-stage"
      onPointerMove={(e) => {
        if (!stageRef.current) return;
        const rect = stageRef.current.getBoundingClientRect();
        const x = Math.min(Math.max(e.clientX - rect.left + 14, 14), Math.max(14, rect.width - 248));
        const y = Math.min(Math.max(e.clientY - rect.top - 78, 48), Math.max(48, rect.height - 172));
        tooltipPosRef.current.x = x;
        tooltipPosRef.current.y = y;
        if (tooltipElRef.current) {
          tooltipElRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        }
        if (!staticEffects && e.pointerType === 'mouse') {
          pointerNormRef.current = {
            x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
            y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1,
          };
        }
      }}
      onPointerLeave={() => {
        pointerNormRef.current = { x: 0, y: 0 };
      }}
      onPointerDown={(e) => {
        if (!staticEffects && !hoveredNodeId) {
          triggerPing(e.clientX, e.clientY);
        }
      }}
      className="relative flex h-[430px] w-full flex-col overflow-hidden rounded-[12px] border border-white/[0.08] border-t-white/[0.15] bg-[#0E131D] shadow-[var(--shadow-calm)] sm:h-[490px]"
    >
      {/* Interactive WebGL Viewport — no permanent label clutter */}
      <div className="relative flex-1">
        {!webglReady ? (
          topologyFallback
        ) : contextLost ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <p className="text-sm font-medium text-slate-200">3D WebGL context paused</p>
            <button
              type="button"
              onClick={() => setContextLost(false)}
              className="mt-3 rounded-[12px] border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-4 py-1.5 text-xs font-medium text-[#A5F3FC] hover:bg-[#22D3EE]/20 cursor-pointer"
            >
              Restore Live Scene
            </button>
          </div>
        ) : (
          <ErrorBoundary fallback={topologyFallback}>
            <Canvas
              shadows={!isSoftwareGl}
              dpr={isSoftwareGl ? 1 : [1, 1.5]}
              frameloop={pauseLoop ? 'never' : 'always'}
              camera={{ position: [0.1, 1.32, 3.72], fov: 36 }}
              gl={{
                antialias: !isSoftwareGl,
                powerPreference: 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
              }}
              onPointerMissed={(e) => {
                if (!staticEffects && 'clientX' in e) {
                  triggerPing(e.clientX, e.clientY);
                }
              }}
              onCreated={({ gl }) => {
                gl.outputColorSpace = THREE.SRGBColorSpace;
                const canvas = gl.domElement;
                canvas.addEventListener('webglcontextlost', (e) => {
                  e.preventDefault();
                  setContextLost(true);
                });
                canvas.addEventListener('webglcontextrestored', () => {
                  setContextLost(false);
                });
              }}
            >
              <color attach="background" args={[isLight ? SCENE_THEMES.light.bg : '#0B0D12']} />
              <fog attach="fog" args={[isLight ? SCENE_THEMES.light.bg : '#0B0D12', 6.8, 13.8]} />
              <ambientLight intensity={isLight ? SCENE_THEMES.light.ambientIntensity : 0.62} />
              <hemisphereLight
                args={[
                  isLight ? SCENE_THEMES.light.hemiSky : '#f1f5f9',
                  isLight ? SCENE_THEMES.light.hemiGround : '#1e293b',
                  isLight ? SCENE_THEMES.light.hemiIntensity : 0.92,
                ]}
              />
              <directionalLight
                position={[3.2, 5.2, 4.4]}
                intensity={isLight ? SCENE_THEMES.light.keyIntensity : 1.55}
                color="#fffaf0"
                castShadow={!isSoftwareGl}
              />
              {/* Neutral architectural rim & fill lighting */}
              <directionalLight
                position={[-3.4, 2.2, -2.6]}
                intensity={isLight ? SCENE_THEMES.light.rimIntensity : 0.65}
                color={isLight ? SCENE_THEMES.light.rimColor : '#cbd5e1'}
              />
              <pointLight
                position={[0.2, 1.8, 2.8]}
                intensity={isLight ? 0.28 : 0.35}
                color="#f8fafc"
              />

              <HeroSceneContent
                hoveredNodeId={hoveredNodeId}
                onHoverNode={setHoveredNodeId}
                onSelectRoute={handleSelectRoute}
                reducedMotion={staticEffects}
                autoRotate={!userInteracted && !hoveredNodeId}
                onInteract={handleInteract}
                pointerNormRef={pointerNormRef}
                isLight={isLight}
              />
            </Canvas>
          </ErrorBoundary>
        )}

        {/* Quiet optical-bench wavelength reference strip (bottom-left) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-4 bottom-3.5 hidden sm:flex items-center gap-3 font-mono text-[13px] text-slate-400"
        >
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-3 rounded-[1px] bg-[#EAB308]" />
            <span>SMF-28</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22D3EE]" />
            <span>1490nm ↓</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
            <span>1310nm ↑</span>
          </span>
        </div>

        {/* Whisper-quiet corner hint that fades away on interaction */}
        {!hoveredNodeId && !userInteracted && (
          <div className="pointer-events-none absolute right-4 bottom-3.5 text-[13px] text-[var(--text-muted)]">
            {t('orbitHint')}
          </div>
        )}

        {/* Dynamic Hover Tooltip — ref-positioned (zero pointermove re-renders) */}
        {hoveredNodeId && TOPOLOGY_NODES[hoveredNodeId] && (
          <div
            ref={tooltipElRef}
            role="tooltip"
            style={{
              left: 0,
              top: 0,
              transform: `translate3d(${tooltipPosRef.current.x}px, ${tooltipPosRef.current.y}px, 0)`,
            }}
            className="pointer-events-none absolute z-20 w-60 rounded-[10px] border border-white/[0.12] border-t-white/[0.18] bg-[#111827]/96 p-3 shadow-[var(--shadow-calm)] will-change-transform"
          >
            <div className="flex items-center justify-between gap-2 font-mono text-[13px]">
              <span className="text-[#22D3EE]">
                {TOPOLOGY_NODES[hoveredNodeId].role}
              </span>
              <span className="text-[#34D399] tabular-nums">
                {n(TOPOLOGY_NODES[hoveredNodeId].rxMetric)}
              </span>
            </div>
            <div className="mt-1 text-sm font-semibold text-slate-100">
              {TOPOLOGY_NODES[hoveredNodeId].title}
            </div>
            <div className="mt-0.5 text-[13px] leading-snug text-slate-400">
              {TOPOLOGY_NODES[hoveredNodeId].detail}
            </div>
            <div className="mt-1.5 text-[13px] font-medium text-[#22D3EE]">
              {isBn ? '3D ইন্সপেক্টর খুলতে ক্লিক করুন →' : 'Click to open 3D Inspector →'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

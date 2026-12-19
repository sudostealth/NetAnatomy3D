import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mm } from '../../three/constants';
import { LabelBadge3D } from '../../three/LabelBadge3D';
import { prefersReducedMotion } from '../../three/glSupport';
import { getPbrMaterialLibrary } from '../../three/materials/pbrLibrary';

export interface IspHopMeta {
  id: string;
  order: number;
  code: string;
  title: string;
  deviceExample: string;
  linkToNext: string;
  positionMm: [number, number, number];
  sizeMm: [number, number, number];
  accentHex: string;
}

export const ISP_CHAIN_HOPS: IspHopMeta[] = [
  {
    id: 'iig',
    order: 1,
    code: 'IIG',
    title: 'International Internet Gateway',
    deviceExample: 'Upstream BGP Edge (10G/100G)',
    linkToNext: 'OS2 SMF Dual-Path 1310/1550 nm',
    positionMm: [-210, 26, 0],
    sizeMm: [42, 48, 36],
    accentHex: '#38bdf8',
  },
  {
    id: 'nttn',
    order: 2,
    code: 'NTTN',
    title: 'NTTN DWDM / Metro Fiber Ring',
    deviceExample: 'Fiber@Home / Summit Metro Haul',
    linkToNext: 'OS2 Dark Fiber Trunk -> POP ODF',
    positionMm: [-140, 22, 16],
    sizeMm: [38, 40, 34],
    accentHex: '#818cf8',
  },
  {
    id: 'pop',
    order: 3,
    code: 'POP',
    title: 'POP Core / BRAS Router',
    deviceExample: 'MikroTik CCR2116-12G-4S+ (PPPoE/BGP)',
    linkToNext: '10G SFP+ DAC / LC Duplex -> OLT Uplink',
    positionMm: [-70, 24, 24],
    sizeMm: [48, 22, 38],
    accentHex: '#f59e0b',
  },
  {
    id: 'olt',
    order: 4,
    code: 'OLT',
    title: 'GPON / EPON OLT Shelf',
    deviceExample: 'VSOL V1600D4 / Huawei MA5608T',
    linkToNext: '1490 nm Downstream / 1310 nm Upstream SMF',
    positionMm: [0, 24, 24],
    sizeMm: [50, 24, 38],
    accentHex: '#10b981',
  },
  {
    id: 'splitter',
    order: 5,
    code: 'PLC',
    title: 'Pole FDB 1:16 PLC Splitter',
    deviceExample: 'Passive Silica Waveguide (-13.7 dB)',
    linkToNext: 'G.657A2 SC/APC FTTH Drop Fiber',
    positionMm: [70, 16, 16],
    sizeMm: [32, 16, 26],
    accentHex: '#22c55e',
  },
  {
    id: 'onu',
    order: 6,
    code: 'ONU',
    title: 'Subscriber GPON ONU',
    deviceExample: 'Huawei HG8310M / VSOL V2801Q',
    linkToNext: 'Cat6 UTP RJ45 (1000BASE-T)',
    positionMm: [140, 14, 6],
    sizeMm: [34, 14, 28],
    accentHex: '#34d399',
  },
  {
    id: 'cpe',
    order: 7,
    code: 'CPE',
    title: 'Customer Wi-Fi Router',
    deviceExample: 'MikroTik hAP ax2 / Omada AP',
    linkToNext: 'Dual-Band Wi-Fi 6 & LAN Clients',
    positionMm: [208, 16, -6],
    sizeMm: [32, 18, 28],
    accentHex: '#60a5fa',
  },
];

interface IspChain3DSceneProps {
  selectedHopId: string | null;
  onSelectHop: (hopId: string) => void;
  faultMode: 'none' | 'nttn-cut' | 'odn-fault';
}

export function IspChain3DScene({
  selectedHopId,
  onSelectHop,
  faultMode,
}: IspChain3DSceneProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);
  const reduceMotion = useMemo(() => prefersReducedMotion(), []);

  // Build curved 3D conduits between consecutive hops
  const segments = useMemo(() => {
    const out: Array<{
      index: number;
      curve: THREE.CatmullRomCurve3;
      geometry: THREE.TubeGeometry;
      color: string;
      healthy: boolean;
    }> = [];

    for (let i = 0; i < ISP_CHAIN_HOPS.length - 1; i++) {
      const a = ISP_CHAIN_HOPS[i];
      const b = ISP_CHAIN_HOPS[i + 1];
      const p0 = new THREE.Vector3(mm(a.positionMm[0]), mm(a.positionMm[1]), mm(a.positionMm[2]));
      const p2 = new THREE.Vector3(mm(b.positionMm[0]), mm(b.positionMm[1]), mm(b.positionMm[2]));
      const mid = p0.clone().lerp(p2, 0.5);
      mid.y += mm(14);
      const curve = new THREE.CatmullRomCurve3([p0, mid, p2]);
      const geometry = new THREE.TubeGeometry(curve, 24, mm(1.8), 10, false);

      // Determine link color & whether fault cuts this link or downstream
      const isCopper = a.id === 'onu';
      const isApcDrop = a.id === 'olt' || a.id === 'splitter';
      const healthy =
        faultMode === 'none'
          ? true
          : faultMode === 'nttn-cut'
            ? i < 1
            : i < 4;

      const color = !healthy
        ? '#ef4444'
        : isCopper
          ? '#3b82f6'
          : isApcDrop
            ? '#22c55e'
            : '#facc15';

      out.push({ index: i, curve, geometry, color, healthy });
    }
    return out;
  }, [faultMode]);

  useEffect(() => {
    return () => {
      segments.forEach((s) => s.geometry.dispose());
    };
  }, [segments]);

  useFrame(({ clock }) => {
    if (reduceMotion) return;
    const tBase = clock.getElapsedTime() * 0.55;
    segments.forEach((seg, idx) => {
      const mesh = pulseRefs.current[idx];
      if (!mesh) return;
      mesh.visible = seg.healthy;
      if (!seg.healthy) return;
      const u = (tBase + idx * 0.17) % 1;
      const pt = seg.curve.getPointAt(u);
      mesh.position.copy(pt);
    });
  });

  return (
    <group>
      {/* Link Conduits & Animated Light/Packet Pulses */}
      {segments.map((seg, idx) => (
        <group key={`seg-${seg.index}`}>
          <mesh geometry={seg.geometry}>
            <meshStandardMaterial
              color={seg.color}
              roughness={0.38}
              metalness={0.15}
              emissive={seg.healthy ? seg.color : '#7f1d1d'}
              emissiveIntensity={seg.healthy ? 0.18 : 0.45}
            />
          </mesh>
          <mesh
            ref={(el) => {
              pulseRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[mm(3.4), 12, 12]} />
            <meshStandardMaterial
              color={seg.color}
              emissive={seg.color}
              emissiveIntensity={2.1}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* 7 Network Hop Assemblies */}
      {ISP_CHAIN_HOPS.map((hop, idx) => {
        const isSelected = selectedHopId === hop.id;
        const downFromFault =
          (faultMode === 'nttn-cut' && idx >= 2) ||
          (faultMode === 'odn-fault' && idx >= 5);

        const [w, h, d] = hop.sizeMm;
        const x = mm(hop.positionMm[0]);
        const y = mm(hop.positionMm[1]);
        const z = mm(hop.positionMm[2]);

        return (
          <group
            key={hop.id}
            position={[x, y, z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectHop(hop.id);
            }}
            onPointerOver={(e) => {
              e.stopPropagation();
              document.body.style.cursor = 'pointer';
            }}
            onPointerOut={() => {
              document.body.style.cursor = 'auto';
            }}
          >
            {/* Primary Chassis Block */}
            <mesh castShadow receiveShadow material={hop.id === 'splitter' || hop.id === 'onu' || hop.id === 'cpe' ? mats.absPlasticMatte : mats.blackAnodized}>
              <boxGeometry args={[mm(w), mm(h), mm(d)]} />
            </mesh>

            {/* Front Metallic Bezel */}
            <mesh position={[0, 0, mm(d * 0.5 + 0.6)]} material={mats.brushedAluminium}>
              <boxGeometry args={[mm(w * 0.94), mm(h * 0.8), mm(1.2)]} />
            </mesh>

            {/* Status LED Strip */}
            <mesh position={[0, mm(h * 0.28), mm(d * 0.5 + 1.4)]}>
              <boxGeometry args={[mm(w * 0.65), mm(2.2), mm(0.8)]} />
              <meshStandardMaterial
                color={downFromFault ? '#ef4444' : hop.accentHex}
                emissive={downFromFault ? '#ef4444' : hop.accentHex}
                emissiveIntensity={downFromFault ? 1.8 : 1.4}
                toneMapped={false}
              />
            </mesh>

            {/* Selection Highlight Halo */}
            {isSelected && (
              <mesh position={[0, -mm(h * 0.5 + 1.5), 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[mm(w * 0.45), mm(w * 0.58), 32]} />
                <meshBasicMaterial color="#38bdf8" side={THREE.DoubleSide} />
              </mesh>
            )}

            {/* Compact Label Tag */}
            <LabelBadge3D
              position={[0, mm(h * 0.68 + 8), 0]}
              text={`${hop.code}${downFromFault ? ' · LOS' : ''}`}
              tone={isSelected ? 'cyan' : downFromFault ? 'red' : 'slate'}
              heightScale={0.032}
              onClick={() => onSelectHop(hop.id)}
            />
          </group>
        );
      })}
    </group>
  );
}

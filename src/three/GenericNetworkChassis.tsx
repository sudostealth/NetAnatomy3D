import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { DeviceData, DevicePartData } from '../data/schemas';
import { getReferenceDeviceById } from '../data/referenceLoader';
import { HARDWARE_STANDARDS_MM, mm } from './constants';
import { LabelBadge3D } from './LabelBadge3D';
import { prefersReducedMotion } from './glSupport';
import { getLedMaterial, getPbrMaterialLibrary } from './materials/pbrLibrary';
import { useAppStore } from '../store/useAppStore';
import { ReferenceChassisBuilder } from './parts/ReferenceChassisBuilder';

interface GenericNetworkChassisProps {
  device: DeviceData;
}

function buildSynthesizedParts(device: DeviceData): DevicePartData[] {
  const { width: w, height: h, depth: d } = device.dimensionsMM;
  return [
    {
      id: 'synth-cover',
      label: 'Top Enclosure Cover',
      kind: 'cover',
      role: 'Protective chassis lid',
      position: [0, h * 0.45, 0],
      size: [w * 0.98, Math.min(2.2, h * 0.1), d * 0.98],
      explodeOffset: [0, Math.max(45, h * 1.15), 0],
    },
    {
      id: 'synth-mainboard',
      label: 'System Mainboard PCB',
      kind: 'mainboard',
      role: 'Switching/Routing SoC & PHY traces',
      position: [0, -h * 0.25, 0],
      size: [w * 0.84, 2.2, d * 0.8],
      explodeOffset: [0, 0, 0],
    },
    {
      id: 'synth-heatsink',
      label: 'Primary SoC Heatsink',
      kind: 'heatsink',
      role: 'Thermal dissipation block',
      position: [-w * 0.1, 0, 0],
      size: [Math.min(w * 0.24, 54), Math.min(h * 0.35, 16), Math.min(d * 0.24, 54)],
      explodeOffset: [0, Math.max(32, h * 0.7), 0],
    },
    {
      id: 'synth-psu',
      label: 'Power Regulation Stage',
      kind: 'psu',
      role: device.powerInput,
      position: [w * 0.26, -h * 0.08, -d * 0.16],
      size: [Math.min(w * 0.28, 95), Math.max(12, h * 0.48), Math.min(d * 0.36, 85)],
      explodeOffset: [Math.max(45, w * 0.16), Math.max(18, h * 0.4), -Math.max(30, d * 0.2)],
    },
  ];
}

function ExplodablePartMesh({
  part,
  explodeAmount,
  xrayMode,
  showLabels,
}: {
  part: DevicePartData;
  explodeAmount: number;
  xrayMode: boolean;
  showLabels: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const mats = useMemo(() => getPbrMaterialLibrary(), []);

  const basePos = useMemo(
    () => new THREE.Vector3(mm(part.position[0]), mm(part.position[1]), mm(part.position[2])),
    [part.position],
  );
  const offsetVec = useMemo(
    () =>
      new THREE.Vector3(
        mm(part.explodeOffset[0]),
        mm(part.explodeOffset[1]),
        mm(part.explodeOffset[2]),
      ),
    [part.explodeOffset],
  );
  const sizeVec = useMemo(
    () =>
      [mm(part.size[0]), Math.max(mm(1.5), mm(part.size[1])), mm(part.size[2])] as [
        number,
        number,
        number,
      ],
    [part.size],
  );

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const tx = basePos.x + offsetVec.x * explodeAmount;
    const ty = basePos.y + offsetVec.y * explodeAmount;
    const tz = basePos.z + offsetVec.z * explodeAmount;
    groupRef.current.position.x = THREE.MathUtils.damp(groupRef.current.position.x, tx, 7, delta);
    groupRef.current.position.y = THREE.MathUtils.damp(groupRef.current.position.y, ty, 7, delta);
    groupRef.current.position.z = THREE.MathUtils.damp(groupRef.current.position.z, tz, 7, delta);
  });

  const material = useMemo(() => {
    if (part.kind === 'cover') {
      return xrayMode ? mats.clearPolycarbonate : mats.brushedAluminium;
    }
    if (part.kind === 'mainboard') return mats.pcbDarkGreen;
    if (part.kind === 'heatsink' || part.kind === 'fan') return mats.blackAnodized;
    if (part.kind === 'psu' || part.kind === 'sfp-cage' || part.kind === 'linecard') {
      return mats.brushedAluminium;
    }
    if (part.kind === 'bosa') return mats.nickelPlated;
    return mats.absPlasticMatte;
  }, [mats, part.kind, xrayMode]);

  const isMoved =
    explodeAmount > 0.14 &&
    (Math.abs(part.explodeOffset[0]) + Math.abs(part.explodeOffset[1]) + Math.abs(part.explodeOffset[2]) > 0 ||
      part.kind === 'mainboard');

  return (
    <group ref={groupRef} position={[basePos.x, basePos.y, basePos.z]}>
      <mesh material={material} castShadow={!xrayMode || part.kind !== 'cover'} receiveShadow>
        <boxGeometry args={sizeVec} />
      </mesh>

      {/* Extra detail for PSU warning accent, Fan rotor ring, or Line card faceplate */}
      {part.kind === 'psu' && (
        <mesh position={[0, sizeVec[1] * 0.5 + 0.002, 0]}>
          <boxGeometry args={[sizeVec[0] * 0.72, 0.004, sizeVec[2] * 0.18]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.45} metalness={0.1} />
        </mesh>
      )}
      {part.kind === 'fan' && (
        <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.cableJacketBlack}>
          <cylinderGeometry args={[Math.min(sizeVec[0], sizeVec[1]) * 0.36, Math.min(sizeVec[0], sizeVec[1]) * 0.36, sizeVec[2] + 0.004, 16]} />
        </mesh>
      )}
      {part.kind === 'linecard' && (
        <mesh position={[0, 0, sizeVec[2] * 0.5 + 0.006]} material={mats.blackAnodized}>
          <boxGeometry args={[sizeVec[0] * 0.98, sizeVec[1] * 0.88, 0.012]} />
        </mesh>
      )}

      {showLabels && (isMoved || xrayMode) && (
        <LabelBadge3D
          position={[0, sizeVec[1] * 0.5 + 0.09, 0]}
          text={`${part.label} · ${part.role}`}
          tone="cyan"
          heightScale={0.03}
        />
      )}
    </group>
  );
}

export function GenericNetworkChassis({ device }: GenericNetworkChassisProps) {
  const reference = getReferenceDeviceById(device.id);
  if (reference) {
    return <ReferenceChassisBuilder device={device} reference={reference} />;
  }
  return <LegacySceneChassis device={device} />;
}

function LegacySceneChassis({ device }: GenericNetworkChassisProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const ledMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const ledPowerOn = useAppStore((s) => s.ledPowerOn);
  const ledPonActive = useAppStore((s) => s.ledPonActive);
  const ledLosAlarm = useAppStore((s) => s.ledLosAlarm);
  const ledScenario = useAppStore((s) => s.ledScenario);

  const xrayShellMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#6db8ff'),
        metalness: 0.1,
        roughness: 0.18,
        transparent: true,
        opacity: 0.18,
        clearcoat: 0.65,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      xrayShellMat.dispose();
    };
  }, [xrayShellMat]);

  const W = mm(device.dimensionsMM.width);
  const H = mm(device.dimensionsMM.height);
  const D = mm(device.dimensionsMM.depth);
  const wallT = mm(Math.min(2.2, device.dimensionsMM.height * 0.12));

  const isRack =
    device.formFactor === '1U' || device.formFactor === '2U' || device.formFactor === '3U';
  const isPlasticDevice =
    device.category === 'onu' ||
    device.category === 'access-point' ||
    device.category === 'splitter';

  const parts = useMemo(
    () => (device.parts && device.parts.length > 0 ? device.parts : buildSynthesizedParts(device)),
    [device],
  );

  // Live LED Simulator pulse / blink in 3D
  useFrame(({ clock }) => {
    if (!ledPowerOn) return;
    const t = clock.getElapsedTime();
    device.leds.forEach((led, i) => {
      const mesh = ledMeshRefs.current[i];
      if (!mesh) return;
      const upper = led.label.toUpperCase();
      const isLosLed = upper.includes('LOS') || upper.includes('ALM');
      const isPonOrRun = upper.includes('PON') || upper.includes('RUN') || upper.includes('LINK');

      if (reducedMotion) return;

      if (ledScenario === 'los' && isLosLed) {
        const blink = Math.sin(t * 10) > 0;
        mesh.material = getLedMaterial('red', blink);
      } else if (ledScenario === 'link-flapping' && (isPonOrRun || !upper.includes('PWR'))) {
        const flip = Math.sin(t * 12) > 0;
        mesh.material = getLedMaterial(flip ? 'amber' : 'green', flip);
      } else if (ledScenario === '100m-negotiation' && (isPonOrRun || !upper.includes('PWR'))) {
        mesh.material = getLedMaterial('amber', true);
      } else if (ledScenario === 'high-traffic' && isPonOrRun) {
        const burst = Math.sin(t * 24 + i * 2.1) > -0.25;
        mesh.material = getLedMaterial('green', burst);
      } else if (ledScenario === 'booting') {
        const phase = Math.floor(t * 3) % Math.max(1, device.leds.length);
        mesh.material = getLedMaterial(i === phase ? 'amber' : 'green', i <= phase);
      } else if (ledScenario === 'firmware-upgrade' && !isLosLed) {
        const pulse = Math.sin(t * 5 + i * 0.6) > 0;
        mesh.material = getLedMaterial('amber', pulse);
      } else if (ledScenario === 'overheat' && (isLosLed || upper.includes('USR') || upper.includes('SYS'))) {
        const blink = Math.sin(t * 6) > 0;
        mesh.material = getLedMaterial('red', blink);
      } else if (ledScenario === 'psu-fail' && (upper.includes('PWR') || isLosLed)) {
        const blink = Math.sin(t * 8) > 0;
        mesh.material = getLedMaterial(isLosLed ? 'red' : 'amber', blink);
      } else if (ledScenario === 'rogue-onu' && (isLosLed || isPonOrRun)) {
        const burst = Math.sin(t * 20) > 0;
        mesh.material = getLedMaterial(isLosLed ? 'red' : 'amber', burst);
      }
    });
  });

  const bodyMat = xrayMode
    ? xrayShellMat
    : isPlasticDevice
      ? mats.absPlasticMatte
      : mats.brushedAluminium;
  const frontMat = xrayMode
    ? xrayShellMat
    : isPlasticDevice
      ? mats.absPlasticGlossy
      : mats.blackAnodized;

  const hasExplicitCoverPart = parts.some((p) => p.kind === 'cover');

  return (
    <group name={`procedural-${device.id}`}>
      {/* Lower chassis shell */}
      <mesh
        position={[0, -H / 2 + wallT / 2, 0]}
        material={bodyMat}
        castShadow={!xrayMode}
        receiveShadow
      >
        <boxGeometry args={[W, wallT, D]} />
      </mesh>

      {/* Side & rear walls */}
      <mesh
        position={[-W / 2 + wallT / 2, 0, 0]}
        material={bodyMat}
        castShadow={!xrayMode}
        receiveShadow
      >
        <boxGeometry args={[wallT, Math.max(mm(4), H - wallT * 2), D]} />
      </mesh>
      <mesh
        position={[W / 2 - wallT / 2, 0, 0]}
        material={bodyMat}
        castShadow={!xrayMode}
        receiveShadow
      >
        <boxGeometry args={[wallT, Math.max(mm(4), H - wallT * 2), D]} />
      </mesh>
      <mesh
        position={[0, 0, -D / 2 + wallT / 2]}
        material={frontMat}
        castShadow={!xrayMode}
        receiveShadow
      >
        <boxGeometry args={[W - wallT * 2, Math.max(mm(4), H - wallT * 2), wallT]} />
      </mesh>

      {/* Front faceplate */}
      <mesh
        position={[0, 0, D / 2 - wallT / 2]}
        material={frontMat}
        castShadow={!xrayMode}
        receiveShadow
      >
        <boxGeometry args={[W - wallT * 2, Math.max(mm(4), H - wallT * 2), wallT]} />
      </mesh>

      {/* Fallback top plate if parts didn't include a cover */}
      {!hasExplicitCoverPart && (
        <mesh position={[0, H / 2 - wallT / 2, 0]} material={bodyMat} castShadow={!xrayMode}>
          <boxGeometry args={[W, wallT, D]} />
        </mesh>
      )}

      {/* Explodable & X-ray visible internal hardware sub-assemblies */}
      {parts.map((part) => (
        <ExplodablePartMesh
          key={part.id}
          part={part}
          explodeAmount={explodeAmount}
          xrayMode={xrayMode}
          showLabels={explodeAmount > 0.14 || xrayMode}
        />
      ))}

      {/* 19-inch Rack Ears for 1U/2U/3U equipment */}
      {isRack &&
        [-W / 2 - mm(9), W / 2 + mm(9)].map((earX, idx) => (
          <mesh
            key={idx}
            position={[earX, 0, D / 2 - mm(4)]}
            material={xrayMode ? xrayShellMat : mats.blackAnodized}
            castShadow={!xrayMode}
          >
            <boxGeometry args={[mm(18), H * 0.96, mm(3)]} />
          </mesh>
        ))}

      {/* Physical Port Meshes placed at JSON coordinates */}
      {device.ports.map((port) => {
        const px = mm(port.position[0]);
        const py = mm(port.position[1]);
        const pz = mm(port.position[2]);
        const isScApc = port.type === 'SC/APC' || port.polish === 'APC';
        const isScUpc = port.type === 'SC/UPC';
        const isCopper = port.type === 'RJ45' || port.type === 'console' || port.type === 'mgmt';

        if (isScApc || isScUpc) {
          return (
            <group key={port.id} position={[px, py, pz]}>
              <mesh material={isScApc ? mats.scGreenHousing : mats.lcBlueHousing} castShadow>
                <boxGeometry
                  args={[
                    mm(HARDWARE_STANDARDS_MM.SC_HOUSING_WIDTH),
                    mm(HARDWARE_STANDARDS_MM.SC_HOUSING_HEIGHT),
                    mm(4.5),
                  ]}
                />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.zirconiaFerruleWhite}>
                <cylinderGeometry
                  args={[
                    mm(HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
                    mm(HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
                    mm(4.8),
                    14,
                  ]}
                />
              </mesh>
            </group>
          );
        }

        if (isCopper) {
          return (
            <group key={port.id} position={[px, py, pz]}>
              <mesh material={mats.brushedAluminium} castShadow>
                <boxGeometry
                  args={[
                    mm(HARDWARE_STANDARDS_MM.RJ45_WIDTH + 1.8),
                    mm(HARDWARE_STANDARDS_MM.RJ45_HEIGHT + 1.4),
                    mm(3.5),
                  ]}
                />
              </mesh>
              <mesh position={[0, 0, mm(0.8)]} material={mats.absPlasticGlossy}>
                <boxGeometry
                  args={[
                    mm(HARDWARE_STANDARDS_MM.RJ45_WIDTH - 1.2),
                    mm(HARDWARE_STANDARDS_MM.RJ45_HEIGHT - 2.2),
                    mm(2.2),
                  ]}
                />
              </mesh>
            </group>
          );
        }

        return (
          <mesh key={port.id} position={[px, py, pz]} material={mats.absPlasticGlossy}>
            <boxGeometry args={[mm(10), mm(8), mm(3)]} />
          </mesh>
        );
      })}

      {/* Physical SFP / SFP+ / SFP28 / QSFP+ Cage Meshes */}
      {device.slots.map((slot) => (
        <group
          key={slot.id}
          position={[mm(slot.position[0]), mm(slot.position[1]), mm(slot.position[2])]}
        >
          <mesh material={mats.brushedAluminium} castShadow>
            <boxGeometry
              args={[
                mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH + 1.5),
                mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT + 1.5),
                mm(6),
              ]}
            />
          </mesh>
          <mesh position={[0, 0, mm(1.6)]} material={mats.lcBlueHousing}>
            <boxGeometry
              args={[
                mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH - 1.4),
                mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT - 1.4),
                mm(3.4),
              ]}
            />
          </mesh>
        </group>
      ))}

      {/* Physical LED Indicators */}
      {device.leds.map((led, idx) => {
        const upper = led.label.toUpperCase();
        const isLosLed = upper.includes('LOS') || upper.includes('ALM');
        const active =
          ledPowerOn &&
          (isLosLed
            ? ledLosAlarm || ledScenario === 'los' || ledScenario === 'rogue-onu'
            : upper.includes('PON')
              ? ledPonActive && ledScenario !== 'los'
              : true);
        const ledColor =
          (ledLosAlarm || ledScenario === 'los' || ledScenario === 'rogue-onu') && isLosLed
            ? 'red'
            : ledScenario === 'link-flapping' && !upper.includes('PWR')
              ? 'amber'
              : led.color;
        return (
          <mesh
            key={led.id}
            ref={(el) => {
              ledMeshRefs.current[idx] = el;
            }}
            position={[mm(led.position[0]), mm(led.position[1]), mm(led.position[2])]}
            material={getLedMaterial(ledColor, active)}
          >
            <sphereGeometry args={[mm(2.4), 12, 12]} />
          </mesh>
        );
      })}

      {/* Rubber isolation feet for desktop/compact units */}
      {!isRack &&
        [
          [-W * 0.36, -H / 2 - mm(1), -D * 0.36],
          [W * 0.36, -H / 2 - mm(1), -D * 0.36],
          [-W * 0.36, -H / 2 - mm(1), D * 0.36],
          [W * 0.36, -H / 2 - mm(1), D * 0.36],
        ].map((pos, idx) => (
          <mesh key={idx} position={[pos[0], pos[1], pos[2]]} material={mats.rubberBoot}>
            <cylinderGeometry args={[mm(4), mm(4.5), mm(2), 14]} />
          </mesh>
        ))}
    </group>
  );
}

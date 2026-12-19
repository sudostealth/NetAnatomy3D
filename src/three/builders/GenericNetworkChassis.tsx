import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { DeviceData } from '../../data/schemas';
import { getReferenceDeviceById } from '../../data/referenceLoader';
import { HARDWARE_STANDARDS_MM, mm } from '../constants';
import { getLedMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';
import { useAppStore } from '../../store/useAppStore';
import { ChassisBuilder } from './chassis/ChassisBuilder';
import { ReferenceChassisBuilder } from '../parts/ReferenceChassisBuilder';

interface GenericNetworkChassisProps {
  device: DeviceData;
}

export function GenericNetworkChassis({ device }: GenericNetworkChassisProps) {
  const reference = getReferenceDeviceById(device.id);
  if (reference) {
    return <ReferenceChassisBuilder device={device} reference={reference} />;
  }

  if (device.faces || device.shape) {
    return <ChassisBuilder device={device} />;
  }

  return <LegacyGenericChassis device={device} />;
}

function LegacyGenericChassis({ device }: GenericNetworkChassisProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const topCoverRef = useRef<THREE.Group>(null);

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const ledPowerOn = useAppStore((s) => s.ledPowerOn);
  const ledPonActive = useAppStore((s) => s.ledPonActive);
  const ledLosAlarm = useAppStore((s) => s.ledLosAlarm);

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

  useFrame((_, delta) => {
    if (topCoverRef.current) {
      const targetY = explodeAmount * Math.max(mm(28), H * 0.9);
      topCoverRef.current.position.y = THREE.MathUtils.damp(
        topCoverRef.current.position.y,
        targetY,
        8,
        delta,
      );
    }
  });

  const bodyMat = isPlasticDevice ? mats.absPlasticMatte : mats.brushedAluminium;
  const frontMat = isPlasticDevice ? mats.absPlasticGlossy : mats.blackAnodized;

  return (
    <group name={`procedural-${device.id}`}>
      {/* Lower chassis shell */}
      <mesh
        position={[0, -H / 2 + wallT / 2, 0]}
        material={bodyMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W, wallT, D]} />
      </mesh>

      {/* Side & rear walls */}
      <mesh
        position={[-W / 2 + wallT / 2, 0, 0]}
        material={bodyMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallT, Math.max(mm(4), H - wallT * 2), D]} />
      </mesh>
      <mesh
        position={[W / 2 - wallT / 2, 0, 0]}
        material={bodyMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallT, Math.max(mm(4), H - wallT * 2), D]} />
      </mesh>
      <mesh
        position={[0, 0, -D / 2 + wallT / 2]}
        material={frontMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W - wallT * 2, Math.max(mm(4), H - wallT * 2), wallT]} />
      </mesh>

      {/* Front faceplate */}
      <mesh
        position={[0, 0, D / 2 - wallT / 2]}
        material={frontMat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W - wallT * 2, Math.max(mm(4), H - wallT * 2), wallT]} />
      </mesh>

      {/* Internal PCB revealed when exploded */}
      <group position={[0, -H / 2 + wallT + mm(2), 0]}>
        <mesh material={mats.pcbDarkGreen} receiveShadow>
          <boxGeometry args={[W * 0.88, mm(1.6), D * 0.84]} />
        </mesh>
        <mesh position={[0, mm(3.5), 0]} material={mats.blackAnodized} castShadow>
          <boxGeometry args={[Math.min(W * 0.25, mm(45)), mm(5), Math.min(D * 0.25, mm(45))]} />
        </mesh>
      </group>

      {/* Top cover (animated on Explode slider) */}
      <group ref={topCoverRef}>
        <mesh position={[0, H / 2 - wallT / 2, 0]} material={bodyMat} castShadow receiveShadow>
          <boxGeometry args={[W, wallT, D]} />
        </mesh>
      </group>

      {/* 19-inch Rack Ears for 1U/2U/3U equipment */}
      {isRack &&
        [-W / 2 - mm(9), W / 2 + mm(9)].map((earX, idx) => (
          <mesh
            key={idx}
            position={[earX, 0, D / 2 - mm(4)]}
            material={mats.blackAnodized}
            castShadow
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
              <mesh
                rotation={[Math.PI / 2, 0, 0]}
                material={mats.zirconiaFerruleWhite}
              >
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
      {device.leds.map((led) => {
        const active =
          ledPowerOn &&
          (led.label.toUpperCase().includes('LOS')
            ? ledLosAlarm
            : led.label.toUpperCase().includes('PON')
              ? ledPonActive
              : true);
        const ledColor =
          ledLosAlarm && led.label.toUpperCase().includes('LOS') ? 'red' : led.color;
        return (
          <mesh
            key={led.id}
            position={[mm(led.position[0]), mm(led.position[1]), mm(led.position[2])]}
            material={getLedMaterial(ledColor, active)}
          >
            <sphereGeometry args={[mm(2.2), 12, 12]} />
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

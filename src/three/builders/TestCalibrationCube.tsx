import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mm, HARDWARE_STANDARDS_MM } from '../constants';
import { getLedMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';
import { useAppStore } from '../../store/useAppStore';

export function TestCalibrationCube() {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const topCoverRef = useRef<THREE.Group>(null);
  const sfpModuleRef = useRef<THREE.Group>(null);

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const ledPowerOn = useAppStore((s) => s.ledPowerOn);
  const ledPonActive = useAppStore((s) => s.ledPonActive);
  const ledLosAlarm = useAppStore((s) => s.ledLosAlarm);

  // Chassis real dimensions: 120 x 44.45 (1U) x 100 mm
  const W = mm(120);
  const H = mm(HARDWARE_STANDARDS_MM.RACK_1U_HEIGHT);
  const D = mm(100);
  const wallT = mm(2.2);

  // RJ45 pins positions (8 gold contacts)
  const rj45PinOffsets = useMemo(
    () => Array.from({ length: 8 }, (_, i) => (i - 3.5) * mm(1.02)),
    [],
  );

  // Smooth exploded cover + SFP extraction kinematics
  useFrame((_, delta) => {
    if (topCoverRef.current) {
      const targetY = explodeAmount * mm(32);
      topCoverRef.current.position.y = THREE.MathUtils.damp(
        topCoverRef.current.position.y,
        targetY,
        8,
        delta,
      );
    }
    if (sfpModuleRef.current) {
      const sfpTargetZ = explodeAmount * mm(22) + (selectedHotspotId === 'port-sfp-1' ? mm(8) : 0);
      sfpModuleRef.current.position.z = THREE.MathUtils.damp(
        sfpModuleRef.current.position.z,
        sfpTargetZ,
        9,
        delta,
      );
    }
  });

  const pwrMat = getLedMaterial('green', ledPowerOn);
  const ponMat = getLedMaterial('green', ledPowerOn && ledPonActive);
  const losMat = getLedMaterial('red', ledPowerOn && ledLosAlarm);

  return (
    <group name="test-calibration-cube">
      {/* Main lower brushed aluminium tray */}
      <mesh
        position={[0, -H / 2 + wallT / 2, 0]}
        material={mats.brushedAluminium}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W, wallT, D]} />
      </mesh>

      {/* Left & Right brushed aluminium side walls */}
      <mesh
        position={[-W / 2 + wallT / 2, 0, 0]}
        material={mats.brushedAluminium}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallT, H - wallT * 2, D]} />
      </mesh>
      <mesh
        position={[W / 2 - wallT / 2, 0, 0]}
        material={mats.brushedAluminium}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[wallT, H - wallT * 2, D]} />
      </mesh>

      {/* Rear anodized backplate */}
      <mesh
        position={[0, 0, -D / 2 + wallT / 2]}
        material={mats.blackAnodized}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W - wallT * 2, H - wallT * 2, wallT]} />
      </mesh>

      {/* Internal PCB + Heatsink (revealed in Explode view) */}
      <group position={[0, -H / 2 + mm(6), 0]}>
        <mesh material={mats.pcbDarkGreen} receiveShadow>
          <boxGeometry args={[W - mm(8), mm(1.6), D - mm(10)]} />
        </mesh>
        {/* Finned aluminium SoC heatsink */}
        <mesh position={[-mm(12), mm(4.5), -mm(10)]} material={mats.blackAnodized} castShadow>
          <boxGeometry args={[mm(28), mm(7), mm(28)]} />
        </mesh>
        {[-10, -5, 0, 5, 10].map((fx) => (
          <mesh
            key={fx}
            position={[-mm(12) + mm(fx), mm(9.5), -mm(10)]}
            material={mats.blackAnodized}
            castShadow
          >
            <boxGeometry args={[mm(1.6), mm(3), mm(28)]} />
          </mesh>
        ))}
        {/* Internal optical fiber pigtail loop (yellow OS2 SM) */}
        <mesh
          position={[mm(14), mm(3.2), mm(4)]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.cableJacketYellow}
        >
          <torusGeometry args={[mm(16), mm(1.0), 10, 32]} />
        </mesh>
      </group>

      {/* Detachable Top Cover (animates smoothly with explode slider) */}
      <group ref={topCoverRef}>
        <mesh
          position={[0, H / 2 - wallT / 2, 0]}
          material={mats.brushedAluminium}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[W, wallT, D]} />
        </mesh>
        {/* Top anodized accent plate */}
        <mesh position={[0, H / 2 + mm(0.3), -mm(4)]} material={mats.blackAnodized} castShadow>
          <boxGeometry args={[mm(68), mm(0.8), mm(54)]} />
        </mesh>
      </group>

      {/* Black Anodized Front Faceplate (z = +D/2) */}
      <mesh
        position={[0, 0, D / 2 - mm(1.5)]}
        material={mats.blackAnodized}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[W - wallT * 2, H - wallT * 2, mm(3)]} />
      </mesh>

      {/* PORT 1: RJ45 1000BASE-T Jack at x = -34 mm (11.68 mm wide) */}
      <group position={[-mm(34), 0, D / 2]}>
        {/* Outer metallic shield frame */}
        <mesh position={[0, 0, -mm(1.2)]} material={mats.brushedAluminium} castShadow>
          <boxGeometry
            args={[
              mm(HARDWARE_STANDARDS_MM.RJ45_WIDTH + 2.4),
              mm(HARDWARE_STANDARDS_MM.RJ45_HEIGHT + 2.2),
              mm(4),
            ]}
          />
        </mesh>
        {/* Recessed jack cavity */}
        <mesh position={[0, 0, -mm(0.3)]} material={mats.absPlasticGlossy}>
          <boxGeometry
            args={[
              mm(HARDWARE_STANDARDS_MM.RJ45_WIDTH),
              mm(HARDWARE_STANDARDS_MM.RJ45_HEIGHT),
              mm(3.4),
            ]}
          />
        </mesh>
        {/* 8 gold-plated contacts */}
        {rj45PinOffsets.map((px, i) => (
          <mesh
            key={i}
            position={[px, -mm(3.2), mm(0.5)]}
            rotation={[0.35, 0, 0]}
            material={mats.goldPlatedContact}
          >
            <boxGeometry args={[mm(0.48), mm(4.2), mm(0.45)]} />
          </mesh>
        ))}
        {/* Integrated RJ45 Link / Activity LEDs */}
        <mesh position={[-mm(4.6), mm(5.0), mm(1.0)]} material={ponMat}>
          <boxGeometry args={[mm(2.0), mm(1.4), mm(0.8)]} />
        </mesh>
        <mesh position={[mm(4.6), mm(5.0), mm(1.0)]} material={getLedMaterial('amber', ledPowerOn)}>
          <boxGeometry args={[mm(2.0), mm(1.4), mm(0.8)]} />
        </mesh>
      </group>

      {/* PORT 2: SC/APC Simplex Optical Port at x = 0 mm (green housing + 2.5mm zirconia ferrule) */}
      <group position={[0, 0, D / 2]}>
        {/* Flange bracket */}
        <mesh position={[0, 0, -mm(0.5)]} material={mats.absPlasticMatte} castShadow>
          <boxGeometry args={[mm(15), mm(12.5), mm(2.5)]} />
        </mesh>
        {/* Green SC/APC adapter sleeve */}
        <mesh position={[0, 0, mm(1.2)]} material={mats.scGreenHousing} castShadow>
          <boxGeometry
            args={[
              mm(HARDWARE_STANDARDS_MM.SC_HOUSING_WIDTH),
              mm(HARDWARE_STANDARDS_MM.SC_HOUSING_HEIGHT),
              mm(4.5),
            ]}
          />
        </mesh>
        {/* Inner optical bore */}
        <mesh position={[0, 0, mm(2.8)]} material={mats.absPlasticGlossy}>
          <boxGeometry args={[mm(6.4), mm(5.2), mm(2.0)]} />
        </mesh>
        {/* 2.5 mm Zirconia Ceramic Ferrule Alignment Sleeve */}
        <mesh
          position={[0, 0, mm(2.9)]}
          rotation={[Math.PI / 2, 0, 0]}
          material={mats.zirconiaFerruleWhite}
        >
          <cylinderGeometry
            args={[
              mm(HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
              mm(HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
              mm(3.4),
              20,
            ]}
          />
        </mesh>
      </group>

      {/* PORT 3: SFP+ 10G MSA Cage + LC Duplex Module at x = +34 mm */}
      <group position={[mm(34), 0, D / 2]}>
        {/* MSA SFP+ metal cage */}
        <mesh position={[0, 0, -mm(3)]} material={mats.brushedAluminium} castShadow>
          <boxGeometry
            args={[
              mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH + 1.6),
              mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT + 1.6),
              mm(14),
            ]}
          />
        </mesh>
        {/* Extractable SFP+ Transceiver + LC Duplex optical ports (6.25 mm pitch) */}
        <group ref={sfpModuleRef}>
          <mesh position={[0, 0, mm(3.2)]} material={mats.brushedAluminium} castShadow>
            <boxGeometry
              args={[
                mm(HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH - 0.3),
                mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT - 0.3),
                mm(11),
              ]}
            />
          </mesh>
          {/* Blue pull bail */}
          <mesh position={[0, -mm(3.8), mm(9.2)]} material={mats.lcBlueHousing} castShadow>
            <boxGeometry args={[mm(12.0), mm(1.6), mm(2.2)]} />
          </mesh>
          {/* Twin LC/UPC optical sockets at exact 6.25 mm pitch + 1.25 mm zirconia ferrules */}
          {[-mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2), mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2)].map(
            (lx, idx) => (
              <group key={idx} position={[lx, mm(0.6), mm(8.4)]}>
                <mesh material={mats.absPlasticGlossy}>
                  <boxGeometry args={[mm(4.6), mm(4.6), mm(2.2)]} />
                </mesh>
                <mesh
                  position={[0, 0, mm(0.4)]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={mats.zirconiaFerruleWhite}
                >
                  <cylinderGeometry
                    args={[
                      mm(HARDWARE_STANDARDS_MM.LC_FERRULE_DIAMETER / 2),
                      mm(HARDWARE_STANDARDS_MM.LC_FERRULE_DIAMETER / 2),
                      mm(2.4),
                      16,
                    ]}
                  />
                </mesh>
              </group>
            ),
          )}
        </group>
      </group>

      {/* Status LED Cluster (PWR / PON / LOS) at x = -46 mm, y = +12 mm */}
      <group position={[-mm(46), mm(12), D / 2]}>
        <mesh position={[0, 0, -mm(0.2)]} material={mats.absPlasticGlossy}>
          <boxGeometry args={[mm(16), mm(5.2), mm(1.2)]} />
        </mesh>
        <mesh position={[-mm(4.5), 0, mm(0.5)]} material={pwrMat}>
          <cylinderGeometry args={[mm(1.1), mm(1.1), mm(1.4), 14]} />
        </mesh>
        <mesh position={[0, 0, mm(0.5)]} material={ponMat}>
          <cylinderGeometry args={[mm(1.1), mm(1.1), mm(1.4), 14]} />
        </mesh>
        <mesh position={[mm(4.5), 0, mm(0.5)]} material={losMat}>
          <cylinderGeometry args={[mm(1.1), mm(1.1), mm(1.4), 14]} />
        </mesh>
      </group>

      {/* 4 Rubber Isolation Feet seated flush under chassis */}
      {[
        [-W * 0.38, -H / 2 - mm(1.2), -D * 0.36],
        [W * 0.38, -H / 2 - mm(1.2), -D * 0.36],
        [-W * 0.38, -H / 2 - mm(1.2), D * 0.36],
        [W * 0.38, -H / 2 - mm(1.2), D * 0.36],
      ].map((pos, idx) => (
        <mesh key={idx} position={[pos[0], pos[1], pos[2]]} material={mats.rubberBoot} castShadow>
          <cylinderGeometry args={[mm(5.5), mm(6), mm(2.4), 18]} />
        </mesh>
      ))}
    </group>
  );
}

import { useMemo } from 'react';
import type { FaceElementData, FacePortSubtype } from '../../../data/schemas';
import { HARDWARE_STANDARDS_MM, mm } from '../../constants';
import { getLedMaterial, getPbrMaterialLibrary } from '../../materials/pbrLibrary';

interface PortInteriorProps {
  element: FaceElementData;
  ledPowerOn: boolean;
  isHighlighted: boolean;
}

const RJ45_PIN_OFFSETS = Array.from({ length: 8 }, (_, i) => (i - 3.5) * mm(1.02));
const RJ11_PIN_OFFSETS = Array.from({ length: 4 }, (_, i) => (i - 1.5) * mm(1.02));

function SingleRj45Socket({
  ledPowerOn,
  isConsole,
}: {
  ledPowerOn: boolean;
  isConsole?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const pw = mm(HARDWARE_STANDARDS_MM.RJ45_WIDTH);
  const ph = mm(HARDWARE_STANDARDS_MM.RJ45_HEIGHT);

  return (
    <group>
      {/* Metallic EMI collar */}
      <mesh position={[0, 0, mm(0.2)]} material={mats.brushedAluminium} castShadow>
        <boxGeometry args={[pw + mm(1.6), ph + mm(1.2), mm(1.6)]} />
      </mesh>
      {/* Deep recessed 8P8C interior cavity */}
      <mesh position={[0, 0, mm(0.35)]} material={mats.cavityDark}>
        <boxGeometry args={[pw - mm(0.4), ph - mm(1.0), mm(2.1)]} />
      </mesh>
      {/* Top latch notch */}
      <mesh position={[0, ph * 0.34, mm(0.6)]} material={mats.cavityDark}>
        <boxGeometry args={[mm(4.4), mm(2.6), mm(1.8)]} />
      </mesh>
      {/* 8 gold-plated phosphor bronze contact pins */}
      {RJ45_PIN_OFFSETS.map((px, i) => (
        <mesh
          key={i}
          position={[px, -ph * 0.25, mm(0.95)]}
          rotation={[0.35, 0, 0]}
          material={mats.goldPlatedContact}
        >
          <boxGeometry args={[mm(0.45), mm(3.8), mm(0.42)]} />
        </mesh>
      ))}
      {/* Integrated RJ45 corner link/act LEDs */}
      {!isConsole && (
        <>
          <mesh
            position={[-pw * 0.38, ph * 0.38, mm(1.15)]}
            material={getLedMaterial('green', ledPowerOn)}
          >
            <boxGeometry args={[mm(1.8), mm(1.3), mm(0.5)]} />
          </mesh>
          <mesh
            position={[pw * 0.38, ph * 0.38, mm(1.15)]}
            material={getLedMaterial('amber', ledPowerOn)}
          >
            <boxGeometry args={[mm(1.8), mm(1.3), mm(0.5)]} />
          </mesh>
        </>
      )}
    </group>
  );
}

function SingleSfpCage({
  subtype,
  withOptic,
}: {
  subtype: FacePortSubtype;
  withOptic?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const isQsfp = subtype === 'qsfpPlus';
  const isPonCage = subtype === 'pon-sc';
  const cw = mm(isQsfp ? 18.35 : HARDWARE_STANDARDS_MM.SFP_CAGE_WIDTH);
  const ch = mm(HARDWARE_STANDARDS_MM.SFP_CAGE_HEIGHT);

  const bailMat =
    subtype === 'sfp28'
      ? mats.cableJacketAqua
      : isPonCage
        ? mats.scGreenHousing
        : mats.lcBlueHousing;

  return (
    <group>
      {/* Stamped stainless EMI shield bezel */}
      <mesh position={[0, 0, mm(0.35)]} material={mats.nickelPlated} castShadow>
        <boxGeometry args={[cw + mm(1.4), ch + mm(1.2), mm(2.2)]} />
      </mesh>
      {/* Recessed optical cage bore */}
      <mesh position={[0, 0, mm(0.5)]} material={mats.cavityDark}>
        <boxGeometry args={[cw - mm(0.6), ch - mm(0.8), mm(2.5)]} />
      </mesh>
      {/* Internal PCB edge fingers visible inside empty cage */}
      {!withOptic && (
        <mesh position={[0, -ch * 0.14, mm(0.75)]} material={mats.pcbDarkGreen}>
          <boxGeometry args={[cw * 0.72, mm(1.2), mm(1.6)]} />
        </mesh>
      )}
      {/* Installed optical transceiver & bail latch */}
      {withOptic && (
        <group position={[0, 0, mm(2.2)]}>
          <mesh material={mats.brushedAluminium} castShadow>
            <boxGeometry args={[cw - mm(0.6), ch - mm(0.6), mm(5.6)]} />
          </mesh>
          <mesh position={[0, -ch * 0.42, mm(3.2)]} material={bailMat}>
            <boxGeometry args={[cw * 0.85, mm(1.5), mm(1.8)]} />
          </mesh>
          {isPonCage ? (
            <group position={[0, 0, mm(3.1)]}>
              <mesh material={mats.lcBlueHousing}>
                <boxGeometry args={[mm(9.0), mm(6.6), mm(1.2)]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.zirconiaFerruleWhite}>
                <cylinderGeometry args={[mm(1.25), mm(1.25), mm(1.5), 14]} />
              </mesh>
            </group>
          ) : (
            [-mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2), mm(HARDWARE_STANDARDS_MM.LC_DUPLEX_PITCH / 2)].map(
              (lx, idx) => (
                <group key={idx} position={[lx, mm(0.3), mm(2.9)]}>
                  <mesh material={mats.cavityDark}>
                    <boxGeometry args={[mm(4.2), mm(4.2), mm(1.2)]} />
                  </mesh>
                  <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.zirconiaFerruleWhite}>
                    <cylinderGeometry args={[mm(0.625), mm(0.625), mm(1.5), 12]} />
                  </mesh>
                </group>
              ),
            )
          )}
        </group>
      )}
    </group>
  );
}

function SingleScAdapter({
  isApc,
  dustCap,
}: {
  isApc: boolean;
  dustCap?: boolean;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const sw = mm(HARDWARE_STANDARDS_MM.SC_HOUSING_WIDTH);
  const sh = mm(HARDWARE_STANDARDS_MM.SC_HOUSING_HEIGHT);
  const housingMat = isApc ? mats.scGreenHousing : mats.lcBlueHousing;

  return (
    <group>
      <mesh position={[0, 0, mm(0.2)]} material={mats.darkAbsMatte}>
        <boxGeometry args={[sw + mm(3.8), sh + mm(2.6), mm(1.4)]} />
      </mesh>
      <mesh position={[0, 0, mm(1.2)]} material={housingMat} castShadow>
        <boxGeometry args={[sw, sh, mm(2.6)]} />
      </mesh>
      {dustCap ? (
        <mesh position={[0, 0, mm(2.6)]} material={mats.rubberBoot}>
          <boxGeometry args={[sw * 0.72, sh * 0.72, mm(2.0)]} />
        </mesh>
      ) : (
        <>
          <mesh position={[0, 0, mm(2.0)]} material={mats.cavityDark}>
            <boxGeometry args={[mm(6.0), mm(5.0), mm(1.6)]} />
          </mesh>
          <mesh
            position={[0, 0, mm(2.2)]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.zirconiaFerruleWhite}
          >
            <cylinderGeometry
              args={[
                mm(HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
                mm(HARDWARE_STANDARDS_MM.SC_FERRULE_DIAMETER / 2),
                mm(2.2),
                16,
              ]}
            />
          </mesh>
        </>
      )}
    </group>
  );
}

export function PortInteriorMeshes({
  element,
  ledPowerOn,
  isHighlighted,
}: PortInteriorProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const props = element.props ?? {};
  const subtype = (props.subtype ?? 'rj45') as FacePortSubtype;
  const count = Math.max(1, props.portCount ?? 1);
  const rows = Math.max(1, props.rows ?? 1);
  const cols = Math.max(1, props.cols ?? Math.ceil(count / rows));

  const offsets = useMemo(() => {
    if (count === 1) return [{ x: 0, y: 0 }];
    const defaultPitchX =
      subtype === 'rj45' || subtype === 'console-rj45'
        ? 14.2
        : subtype === 'qsfpPlus'
          ? 20.5
          : subtype === 'scApc' || subtype === 'scUpc'
            ? 13.0
            : 15.2;
    const pitchX = props.pitchMM ?? (element.w ? element.w / cols : defaultPitchX);
    const pitchY = rows > 1 ? (element.h ? element.h / rows : 14.5) : 0;

    const list: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = (c - (cols - 1) / 2) * mm(pitchX);
      const cy = ((rows - 1) / 2 - r) * mm(pitchY);
      list.push({ x: cx, y: cy });
    }
    return list;
  }, [cols, count, element.h, element.w, props.pitchMM, rows, subtype]);

  const highlightW = mm(element.w ?? 16);
  const highlightH = mm(element.h ?? 13);

  return (
    <group>
      {isHighlighted && (
        <mesh position={[0, 0, mm(0.8)]}>
          <planeGeometry args={[highlightW + mm(3), highlightH + mm(3)]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}

      {offsets.map((off, idx) => (
        <group key={idx} position={[off.x, off.y, 0]}>
          {(subtype === 'rj45' || subtype === 'console-rj45') && (
            <SingleRj45Socket
              ledPowerOn={ledPowerOn}
              isConsole={subtype === 'console-rj45'}
            />
          )}

          {(subtype === 'sfp' ||
            subtype === 'sfpPlus' ||
            subtype === 'sfp28' ||
            subtype === 'qsfpPlus' ||
            subtype === 'pon-sc') && (
            <SingleSfpCage
              subtype={subtype}
              withOptic={props.withOptic === undefined ? idx < 2 : Boolean(props.withOptic)}
            />
          )}

          {(subtype === 'scApc' || subtype === 'scUpc') && (
            <SingleScAdapter
              isApc={subtype === 'scApc'}
              dustCap={Boolean(props.dustCap)}
            />
          )}

          {subtype === 'lc' && (
            <group>
              <mesh position={[0, 0, mm(0.4)]} material={mats.lcBlueHousing}>
                <boxGeometry args={[mm(12.5), mm(8.5), mm(2.4)]} />
              </mesh>
              {[-mm(3.125), mm(3.125)].map((lx, i) => (
                <group key={i} position={[lx, 0, mm(1.4)]}>
                  <mesh material={mats.cavityDark}>
                    <boxGeometry args={[mm(4.5), mm(4.8), mm(1.2)]} />
                  </mesh>
                  <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.zirconiaFerruleWhite}>
                    <cylinderGeometry args={[mm(0.625), mm(0.625), mm(1.6), 12]} />
                  </mesh>
                </group>
              ))}
            </group>
          )}

          {(subtype === 'usbA' || subtype === 'usbC') && (
            <group>
              {subtype === 'usbC' ? (
                <>
                  <mesh position={[0, 0, mm(0.35)]} material={mats.nickelPlated} rotation={[0, 0, Math.PI / 2]}>
                    <capsuleGeometry args={[mm(1.55), mm(5.6), 4, 12]} />
                  </mesh>
                  <mesh position={[0, 0, mm(0.75)]} material={mats.cavityDark} rotation={[0, 0, Math.PI / 2]}>
                    <capsuleGeometry args={[mm(1.15), mm(5.4), 4, 12]} />
                  </mesh>
                  <mesh position={[0, 0, mm(1.05)]} material={mats.darkAbsMatte}>
                    <boxGeometry args={[mm(6.4), mm(0.7), mm(1.2)]} />
                  </mesh>
                </>
              ) : (
                <>
                  <mesh position={[0, 0, mm(0.3)]} material={mats.nickelPlated}>
                    <boxGeometry args={[mm(13.5), mm(6.2), mm(1.8)]} />
                  </mesh>
                  <mesh position={[0, 0, mm(0.5)]} material={mats.cavityDark}>
                    <boxGeometry args={[mm(12.2), mm(5.0), mm(2.0)]} />
                  </mesh>
                  <mesh
                    position={[0, mm(0.75), mm(0.9)]}
                    material={
                      (props.labelText ?? '').toUpperCase().includes('3.')
                        ? mats.lcBlueHousing
                        : mats.darkAbsMatte
                    }
                  >
                    <boxGeometry args={[mm(10.6), mm(1.4), mm(1.6)]} />
                  </mesh>
                </>
              )}
            </group>
          )}

          {subtype === 'pots-rj11' && (
            <group>
              <mesh position={[0, 0, mm(0.2)]} material={mats.darkAbsMatte}>
                <boxGeometry args={[mm(10.5), mm(11.0), mm(1.6)]} />
              </mesh>
              <mesh position={[0, 0, mm(0.4)]} material={mats.cavityDark}>
                <boxGeometry args={[mm(8.8), mm(9.2), mm(2.0)]} />
              </mesh>
              {RJ11_PIN_OFFSETS.map((px, i) => (
                <mesh
                  key={i}
                  position={[px, -mm(2.2), mm(0.95)]}
                  rotation={[0.3, 0, 0]}
                  material={mats.goldPlatedContact}
                >
                  <boxGeometry args={[mm(0.42), mm(3.0), mm(0.4)]} />
                </mesh>
              ))}
            </group>
          )}

          {subtype === 'dc-barrel' && (
            <group>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(0.2)]} material={mats.nickelPlated}>
                <cylinderGeometry args={[mm(4.9), mm(4.9), mm(1.1), 20]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(0.5)]} material={mats.darkAbsMatte}>
                <cylinderGeometry args={[mm(4.1), mm(4.1), mm(1.8), 20]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(0.8)]} material={mats.cavityDark}>
                <cylinderGeometry args={[mm(2.8), mm(2.8), mm(2.0), 18]} />
              </mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(1.0)]} material={mats.brassTerminal}>
                <cylinderGeometry args={[mm(0.85), mm(0.85), mm(2.2), 12]} />
              </mesh>
            </group>
          )}

          {subtype === 'dc-terminal' && (
            <group>
              <mesh position={[0, 0, mm(1.4)]} material={mats.scGreenHousing} castShadow>
                <boxGeometry args={[mm(16), mm(9.5), mm(4.2)]} />
              </mesh>
              {[-mm(3.8), mm(3.8)].map((tx, i) => (
                <mesh
                  key={i}
                  position={[tx, 0, mm(3.6)]}
                  rotation={[Math.PI / 2, 0, 0]}
                  material={mats.brassTerminal}
                >
                  <cylinderGeometry args={[mm(1.8), mm(1.8), mm(0.8), 14]} />
                </mesh>
              ))}
            </group>
          )}

          {subtype === 'iec-c14' && (
            <group>
              <mesh position={[0, 0, mm(0.4)]} material={mats.darkAbsMatte} castShadow>
                <boxGeometry args={[mm(27.5), mm(19.5), mm(2.0)]} />
              </mesh>
              <mesh position={[0, 0, mm(0.7)]} material={mats.cavityDark}>
                <boxGeometry args={[mm(23.5), mm(15.5), mm(2.4)]} />
              </mesh>
              {[
                [-mm(7.0), -mm(2.2)],
                [mm(7.0), -mm(2.2)],
                [0, mm(3.5)],
              ].map(([bx, by], i) => (
                <mesh key={i} position={[bx, by, mm(1.4)]} material={mats.brassTerminal}>
                  <boxGeometry args={[mm(2.0), mm(4.2), mm(2.8)]} />
                </mesh>
              ))}
            </group>
          )}

          {subtype === 'coax' && (
            <group>
              {/* Rear hexagonal mounting nut */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(1.1)]} material={mats.nickelPlated}>
                <cylinderGeometry args={[mm(6.0), mm(6.0), mm(2.2), 6]} />
              </mesh>
              {/* Threaded 3/8-32 UNEF F-type barrel */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(4.2)]} material={mats.nickelPlated}>
                <cylinderGeometry args={[mm(4.75), mm(4.75), mm(6.2), 20]} />
              </mesh>
              {/* Subtle thread ridges */}
              {[mm(2.8), mm(4.1), mm(5.4), mm(6.6)].map((tz, i) => (
                <mesh key={i} position={[0, 0, tz]} material={mats.brushedAluminium}>
                  <torusGeometry args={[mm(4.76), mm(0.22), 6, 20]} />
                </mesh>
              ))}
              {/* White PTFE dielectric core */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(5.8)]} material={mats.zirconiaFerruleWhite}>
                <cylinderGeometry args={[mm(3.4), mm(3.4), mm(3.4), 16]} />
              </mesh>
              {/* Center conductor receptacle pin */}
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, mm(6.2)]} material={mats.goldPlatedContact}>
                <cylinderGeometry args={[mm(0.65), mm(0.65), mm(3.2), 10]} />
              </mesh>
            </group>
          )}
        </group>
      ))}
    </group>
  );
}

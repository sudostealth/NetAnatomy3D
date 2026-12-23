import { useCallback, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { DeviceData, FaceElementData, FaceName } from '../../../data/schemas';
import { MM_TO_SCENE, mm } from '../../constants';
import { LabelBadge3D } from '../../LabelBadge3D';
import { useAppStore } from '../../../store/useAppStore';
import { ChassisBody } from './ChassisBody';
import {
  FACE_NAMES,
  FACE_NORMAL,
  FACE_ROTATION,
  faceToScenePos,
  getFaceCenterScene,
  getFaceDimensionsMm,
  getPrimaryFacingFace,
} from './faceCoordinates';
import { getFaceSilkscreenTexture } from './SilkscreenTexture';
import { PortInteriorMeshes } from './PortInteriorMeshes';
import {
  AntennaMesh,
  BlankPanelMesh,
  ButtonElementMesh,
  DipSwitchBankMesh,
  FanElementMesh,
  FootMesh,
  GroundStudMesh,
  LcdPanelMesh,
  LedElementMesh,
  LineCardSlotMesh,
  PsuBayMesh,
  RackEarMesh,
  ScrewInstancedMesh,
  VentElementInstanced,
  WallBracketMesh,
} from './HardwareSubAssemblies';

interface ChassisBuilderProps {
  device: DeviceData;
}

const LABELABLE_KINDS = new Set([
  'port',
  'led',
  'button',
  'fan',
  'psu-bay',
  'line-card-slot',
  'blank-panel',
  'lcd',
  'groundStud',
  'antenna',
  'rackEar',
  'wallBracket',
  'stickerArea',
  'dip-switch',
]);

function getElementOutwardOffsetMm(
  face: FaceName,
  el: FaceElementData,
  shapeType: string | undefined,
): number {
  const customOffset =
    typeof el.props?.zOffsetMM === 'number' ? (el.props.zOffsetMM as number) : undefined;
  if (customOffset !== undefined) return customOffset;

  if (shapeType === 'disc' && face === 'bottom') {
    if (el.kind === 'port' || el.kind === 'button') return -2.85;
    if (el.kind === 'vent') return -3.35;
  }
  if (el.kind === 'rackEar') return -1.5;
  return 0.15;
}

function getCalloutTitle(el: FaceElementData): string {
  const txt = typeof el.props?.labelText === 'string' ? el.props.labelText : undefined;
  if (txt) return txt;
  if (el.kind === 'psu-bay') return 'PSU Bay';
  if (el.kind === 'line-card-slot') return 'Line Card Slot';
  if (el.kind === 'blank-panel') return 'Blank Filler Panel';
  if (el.kind === 'lcd') return 'LCD Status Panel';
  if (el.kind === 'fan') return 'Cooling Fan';
  if (el.kind === 'rackEar') return 'Rack Ear';
  if (el.kind === 'wallBracket') return el.props?.isCeilingRing ? 'Ceiling Mount' : 'Wall Mount';
  if (el.kind === 'antenna') return 'Wi-Fi Antenna';
  if (el.kind === 'groundStud') return 'GND Stud';
  if (el.kind === 'stickerArea') return 'MAC / S/N Label';
  if (el.kind === 'dip-switch') return 'DIP Switch';
  return el.id;
}

export function ChassisBuilder({ device }: ChassisBuilderProps) {
  const groupRef = useRef<THREE.Group>(null);
  const facingFaceRef = useRef<FaceName>('front');
  const [facingFace, setFacingFace] = useState<FaceName>('front');

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const layers = useAppStore((s) => s.layers);
  const showFaceLabels = useAppStore((s) => s.showFaceLabels);
  const measureMode = useAppStore((s) => s.measureMode);
  const addMeasurePointMm = useAppStore((s) => s.addMeasurePointMm);

  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const hoveredHotspotId = useAppStore((s) => s.hoveredHotspotId);
  const hoveredFaceElementId = useAppStore((s) => s.hoveredFaceElementId);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);
  const setHoveredHotspotId = useAppStore((s) => s.setHoveredHotspotId);
  const setHoveredFaceElementId = useAppStore((s) => s.setHoveredFaceElementId);

  const ledPowerOn = useAppStore((s) => s.ledPowerOn);
  const ledPonActive = useAppStore((s) => s.ledPonActive);
  const ledLosAlarm = useAppStore((s) => s.ledLosAlarm);
  const ledScenario = useAppStore((s) => s.ledScenario);

  const dims = device.dimensionsMM;
  const shapeType = device.shape?.type;

  const handleMeasureClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      if (!measureMode || !groupRef.current) return;
      e.stopPropagation();
      const local = groupRef.current.worldToLocal(e.point.clone());
      addMeasurePointMm([
        Number((local.x / MM_TO_SCENE).toFixed(1)),
        Number((local.y / MM_TO_SCENE).toFixed(1)),
        Number((local.z / MM_TO_SCENE).toFixed(1)),
      ]);
    },
    [addMeasurePointMm, measureMode],
  );

  useFrame(({ camera }) => {
    if (!showFaceLabels) return;
    const nextFace = getPrimaryFacingFace(camera.position);
    if (nextFace !== facingFaceRef.current) {
      facingFaceRef.current = nextFace;
      setFacingFace(nextFace);
    }
  });

  const silkscreenPlanes = useMemo(() => {
    if (!device.faces) return [];
    return FACE_NAMES.map((face) => {
      const faceData = device.faces![face];
      const tex = getFaceSilkscreenTexture(device, face, faceData);
      if (!tex) return null;
      const faceDims = getFaceDimensionsMm(face, dims);
      const offsetMm =
        shapeType === 'disc' && face === 'bottom'
          ? -3.35
          : shapeType === 'disc' && face === 'top'
            ? 0.25
            : 0.22;
      const pos = getFaceCenterScene(face, offsetMm, dims);
      return {
        face,
        tex,
        pos,
        rot: FACE_ROTATION[face],
        w: mm(faceDims.widthMM),
        h: mm(faceDims.heightMM),
      };
    }).filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [device, dims, shapeType]);

  const allScrews = useMemo(() => {
    if (!device.faces) return [];
    const list: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [];
    for (const face of FACE_NAMES) {
      const faceData = device.faces[face];
      for (const el of faceData.elements) {
        if (el.kind !== 'screw') continue;
        list.push({
          pos: faceToScenePos(face, el.x, el.y, 0.12, dims),
          rot: FACE_ROTATION[face],
        });
      }
    }
    return list;
  }, [device.faces, dims]);

  const activeCallouts = useMemo(() => {
    if (!showFaceLabels || !layers.labels || !device.faces) return [];
    const faceData = device.faces[facingFace];
    const items = faceData.elements.filter(
      (el) =>
        LABELABLE_KINDS.has(el.kind) &&
        (el.kind !== 'led' || Boolean(el.props?.labelText) || Boolean(el.props?.isRing)),
    );
    const maxItems = items.slice(0, 14);
    const normal = FACE_NORMAL[facingFace];
    const faceSize = getFaceDimensionsMm(facingFace, dims);

    return maxItems.map((el, idx) => {
      const basePos = faceToScenePos(
        facingFace,
        el.x,
        el.y,
        getElementOutwardOffsetMm(facingFace, el, shapeType),
        dims,
      );
      // Fan callouts outward and stagger up/down cleanly so adjacent port banks stay readable
      const rowSign = idx % 2 === 0 ? 1 : -1;
      const tier = Math.floor(idx / 2) % 3;
      const outwardReach = mm(22 + tier * 10);
      const verticalSpread = mm(Math.max(12, faceSize.heightMM * 0.36) * rowSign + tier * 7 * rowSign);
      const tipPos: [number, number, number] = [
        basePos[0] + normal[0] * outwardReach,
        basePos[1] + normal[1] * outwardReach + (facingFace === 'top' || facingFace === 'bottom' ? 0 : verticalSpread),
        basePos[2] + normal[2] * outwardReach + (facingFace === 'top' || facingFace === 'bottom' ? verticalSpread : 0),
      ];
      return {
        element: el,
        title: getCalloutTitle(el),
        basePos,
        tipPos,
      };
    });
  }, [device.faces, dims, facingFace, layers.labels, shapeType, showFaceLabels]);

  return (
    <group ref={groupRef} name={`chassis-builder-${device.id}`}>
      <ChassisBody
        device={device}
        showBody={layers.body}
        showInternals={layers.internals}
        explodeAmount={explodeAmount}
        xrayMode={xrayMode}
        onMeasureClick={handleMeasureClick}
      />

      {/* Face silkscreen overlay textures (labels, port numbers, safety icons, MAC sticker) */}
      {layers.labels &&
        layers.body &&
        !xrayMode &&
        silkscreenPlanes.map((plane) => (
          <mesh
            key={`silk-${plane.face}`}
            position={plane.pos}
            rotation={plane.rot}
            onClick={handleMeasureClick}
          >
            <planeGeometry args={[plane.w, plane.h]} />
            <meshBasicMaterial
              map={plane.tex}
              transparent
              depthWrite={false}
              polygonOffset
              polygonOffsetFactor={-1}
              alphaTest={0.02}
            />
          </mesh>
        ))}

      {/* Batched corner & chassis screws across all 6 faces */}
      {layers.body && allScrews.length > 0 && <ScrewInstancedMesh elements={allScrews} />}

      {/* All 6 face hardware elements */}
      {device.faces &&
        FACE_NAMES.map((face) => {
          const faceData = device.faces![face];
          return (
            <group key={`face-${face}`} name={`face-${face}`}>
              {faceData.elements.map((el) => {
                if (el.kind === 'screw' || el.kind === 'label' || el.kind === 'stickerArea') {
                  return null;
                }
                if (el.kind === 'port' && !layers.ports) return null;
                if (el.kind === 'led' && !layers.leds) return null;
                if (
                  el.kind !== 'port' &&
                  el.kind !== 'led' &&
                  !layers.body
                ) {
                  return null;
                }

                const offsetMm = getElementOutwardOffsetMm(face, el, shapeType);
                const pos = faceToScenePos(face, el.x, el.y, offsetMm, dims);
                const rot = FACE_ROTATION[face];
                const extraRotZ = el.rotation ? THREE.MathUtils.degToRad(el.rotation) : 0;

                const targetId = el.portId ?? el.id;
                const isHighlighted =
                  hoveredFaceElementId === el.id ||
                  selectedHotspotId === targetId ||
                  hoveredHotspotId === targetId;

                const isInteractive =
                  el.kind === 'port' ||
                  el.kind === 'led' ||
                  el.kind === 'button' ||
                  el.kind === 'psu-bay' ||
                  el.kind === 'line-card-slot' ||
                  el.kind === 'fan';

                return (
                  <group
                    key={el.id}
                    position={pos}
                    rotation={[rot[0], rot[1], rot[2]]}
                    onClick={(e) => {
                      if (measureMode) {
                        handleMeasureClick(e);
                        return;
                      }
                      if (el.kind === 'port' || el.kind === 'led') {
                        e.stopPropagation();
                        setSelectedHotspotId(targetId);
                      }
                    }}
                    onPointerOver={
                      isInteractive
                        ? (e) => {
                            e.stopPropagation();
                            setHoveredFaceElementId(el.id);
                            if (el.portId) setHoveredHotspotId(el.portId);
                            if (!measureMode) document.body.style.cursor = 'pointer';
                          }
                        : undefined
                    }
                    onPointerOut={
                      isInteractive
                        ? (e) => {
                            e.stopPropagation();
                            setHoveredFaceElementId(null);
                            if (el.portId) setHoveredHotspotId(null);
                            document.body.style.cursor = 'auto';
                          }
                        : undefined
                    }
                  >
                    <group rotation={[0, 0, extraRotZ]}>
                      {el.kind === 'port' && (
                        <PortInteriorMeshes
                          element={el}
                          ledPowerOn={ledPowerOn}
                          isHighlighted={isHighlighted}
                        />
                      )}
                      {el.kind === 'led' && (
                        <LedElementMesh
                          element={el}
                          ledPowerOn={ledPowerOn}
                          ledPonActive={ledPonActive}
                          ledLosAlarm={ledLosAlarm}
                          ledScenario={ledScenario}
                          isHighlighted={isHighlighted}
                        />
                      )}
                      {el.kind === 'button' && (
                        <ButtonElementMesh element={el} isHighlighted={isHighlighted} />
                      )}
                      {el.kind === 'vent' && <VentElementInstanced element={el} />}
                      {el.kind === 'fan' && (
                        <FanElementMesh element={el} ledPowerOn={ledPowerOn} />
                      )}
                      {el.kind === 'psu-bay' && (
                        <PsuBayMesh element={el} ledPowerOn={ledPowerOn} />
                      )}
                      {el.kind === 'line-card-slot' && (
                        <LineCardSlotMesh element={el} ledPowerOn={ledPowerOn} />
                      )}
                      {el.kind === 'blank-panel' && <BlankPanelMesh element={el} />}
                      {el.kind === 'lcd' && <LcdPanelMesh element={el} ledPowerOn={ledPowerOn} />}
                      {el.kind === 'rackEar' && <RackEarMesh element={el} />}
                      {el.kind === 'wallBracket' && <WallBracketMesh element={el} />}
                      {el.kind === 'foot' && <FootMesh element={el} />}
                      {el.kind === 'antenna' && <AntennaMesh element={el} />}
                      {el.kind === 'groundStud' && <GroundStudMesh />}
                      {el.kind === 'dip-switch' && <DipSwitchBankMesh element={el} />}
                    </group>
                  </group>
                );
              })}
            </group>
          );
        })}

      {/* 3D Leader-Line Callout Labels for the primary facing face */}
      {activeCallouts.map(({ element, title, basePos, tipPos }) => {
        const isHovered = hoveredFaceElementId === element.id;
        return (
          <group key={`callout-${facingFace}-${element.id}`}>
            <Line
              points={[basePos, tipPos]}
              color={isHovered ? '#38bdf8' : '#64748b'}
              lineWidth={isHovered ? 2 : 1.1}
              transparent
              opacity={isHovered ? 0.98 : 0.72}
            />
            <LabelBadge3D
              position={tipPos}
              text={title}
              tone={isHovered ? 'cyan' : 'slate'}
              heightScale={0.028}
              onPointerOver={() => {
                setHoveredFaceElementId(element.id);
                if (element.portId) setHoveredHotspotId(element.portId);
              }}
              onPointerOut={() => {
                setHoveredFaceElementId(null);
                if (element.portId) setHoveredHotspotId(null);
              }}
              onClick={() => {
                if (element.portId) {
                  setSelectedHotspotId(element.portId);
                }
              }}
            />
          </group>
        );
      })}
    </group>
  );
}

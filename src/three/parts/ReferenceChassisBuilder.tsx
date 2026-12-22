import { useCallback, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import type { ReferenceDevice } from '../../data/referenceSchema';
import { expandReferenceElement, type ParsedReferenceElement } from '../../data/referenceLoader';
import type { DeviceData, FaceName } from '../../data/schemas';
import { MM_TO_SCENE, mm } from '../constants';
import { LabelBadge3D } from '../LabelBadge3D';
import { useAppStore } from '../../store/useAppStore';
import { ChassisShell } from './ChassisShell';
import { Faceplate } from './Faceplate';
import { RJ45Jack, RJ45JackBank, type Rj45PortPlacement } from './RJ45Jack';
import { SFPCage, SFPCageBank, type SfpCagePlacement } from './SFPCage';
import {
  ControlSwitchOrButtonMesh,
  FiberCouplerPort,
  GroundingLugMesh,
  LabelStickerMesh,
  SimMicroSdOrKensington,
  UsbPortMesh,
  PowerInletMesh,
} from './AuxPortsAndControls';
import { FanModule } from './FanModule';
import { PSUModule } from './PSUModule';
import { LedIndicator } from './LedIndicator';
import {
  ArticulatedAntenna,
  BlankPanelPlate,
  BlueprintDimensionsOverlay,
  BrushStripMesh,
  CableGlandMesh,
  CoaxFConnectorMesh,
  EnclosureLatchMesh,
  FrontBezelLockMesh,
  IecC13OutletMesh,
  IpmiPortMesh,
  LcdStatusDisplay,
  LineCardCarrier,
  NvmeDriveBayMesh,
  OfiClampHeadMesh,
  PcieCardMesh,
  RackCabinetFrontMesh,
  RedundantPsuC14Mesh,
  VflLaserEmitterMesh,
  VoaDialMesh,
} from './SpecialtyParts';
import {
  REF_FACE_NAMES,
  REF_FACE_NORMAL,
  REF_FACE_ROTATION,
  deriveChassisShapeProfile,
  getPrimaryRefFacingFace,
  getRefFaceDimensionsMm,
  refFaceToScenePos,
} from './coords';
import { getDevicePartsTree } from '../../data/partsTreeLoader';
import { mapCategoryToLedDeviceType } from '../led/scenarioMatrix';
import { ExplodeAssemblyGroup } from './ExplodeAssemblyGroup';
import type { LedRuntimeState } from './types';

interface ReferenceChassisBuilderProps {
  device: DeviceData;
  reference: ReferenceDevice;
  lowQuality?: boolean;
}

const CALLOUT_KINDS = new Set([
  'port',
  'sfp-cage',
  'console',
  'usb',
  'dc-jack',
  'led',
  'psu',
  'fan',
  'ground-lug',
  'button',
  'switch',
  'reset',
  'antenna',
  'rack-ear',
  'sticker',
]);

function getRefOutwardOffsetMm(
  face: FaceName,
  parsed: ParsedReferenceElement,
  isDisc: boolean,
): number {
  if (isDisc && face === 'bottom') {
    if (parsed.element.kind === 'port' || parsed.element.kind === 'reset') return -2.2;
  }
  if (parsed.element.kind === 'sticker') return 0.35;
  return 0.15;
}

export function ReferenceChassisBuilder({
  device,
  reference,
  lowQuality = false,
}: ReferenceChassisBuilderProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { invalidate } = useThree();
  const facingFaceRef = useRef<FaceName>('front');
  const [facingFace, setFacingFace] = useState<FaceName>('front');

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const layers = useAppStore((s) => s.layers);
  const showFaceLabels = useAppStore((s) => s.showFaceLabels);
  const measureMode = useAppStore((s) => s.measureMode);
  const addMeasurePointMm = useAppStore((s) => s.addMeasurePointMm);
  const renderMode = useAppStore((s) => s.renderMode);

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
  const ledScenarioStartMs = useAppStore((s) => s.ledScenarioStartMs);
  const ledSizeBoost = useAppStore((s) => s.ledSizeBoost);
  const trafficLoad = useAppStore((s) => s.trafficLoad);
  const hoveredLedId = useAppStore((s) => s.hoveredLedId);
  const setHoveredLedId = useAppStore((s) => s.setHoveredLedId);
  const sectionCutAxis = useAppStore((s) => s.sectionCutAxis);
  const sectionCutOffsetMm = useAppStore((s) => s.sectionCutOffsetMm);
  const assemblyMode = useAppStore((s) => s.assemblyMode);

  const dims = reference.dimensionsMM;
  const profile = useMemo(() => deriveChassisShapeProfile(reference, device), [device, reference]);
  const isBlueprint = renderMode === 'blueprint';
  const deviceType = useMemo(() => mapCategoryToLedDeviceType(device.category), [device.category]);
  const partsTree = useMemo(() => getDevicePartsTree(device), [device]);
  const isPen =
    device.category === 'test-instrument' &&
    dims.width <= 32 &&
    dims.depth <= 32 &&
    dims.height >= 120;

  const clippingPlanes = useMemo(() => {
    if (sectionCutAxis === 'off') return undefined;
    const normal =
      sectionCutAxis === 'x'
        ? new THREE.Vector3(-1, 0, 0)
        : sectionCutAxis === 'y'
          ? new THREE.Vector3(0, -1, 0)
          : new THREE.Vector3(0, 0, -1);
    return [new THREE.Plane(normal, mm(sectionCutOffsetMm))];
  }, [sectionCutAxis, sectionCutOffsetMm]);

  const ledState: LedRuntimeState = useMemo(
    () => ({
      powerOn: ledPowerOn,
      ponActive: ledPonActive,
      losAlarm: ledLosAlarm,
      scenario: ledScenario,
      deviceType,
      scenarioStartMs: ledScenarioStartMs,
      trafficLoad,
      sizeBoost: ledSizeBoost,
      hoveredLedId,
      isVerified: Boolean(reference.verified),
    }),
    [
      deviceType,
      hoveredLedId,
      ledLosAlarm,
      ledPonActive,
      ledPowerOn,
      ledScenario,
      ledScenarioStartMs,
      ledSizeBoost,
      reference.verified,
      trafficLoad,
    ],
  );

  const handleMeasureClick = useMemo(() => {
    if (!measureMode) return undefined;
    return (e: ThreeEvent<MouseEvent>) => {
      if (!groupRef.current) return;
      e.stopPropagation();
      const local = groupRef.current.worldToLocal(e.point.clone());
      addMeasurePointMm([
        Number((local.x / MM_TO_SCENE).toFixed(1)),
        Number((local.y / MM_TO_SCENE).toFixed(1)),
        Number((local.z / MM_TO_SCENE).toFixed(1)),
      ]);
      invalidate();
    };
  }, [addMeasurePointMm, invalidate, measureMode]);

  const handleSelect = useCallback(
    (id: string) => {
      setSelectedHotspotId(id);
      invalidate();
    },
    [invalidate, setSelectedHotspotId],
  );

  const handleHover = useCallback(
    (id: string | null) => {
      setHoveredHotspotId(id);
      setHoveredFaceElementId(id);
      invalidate();
    },
    [invalidate, setHoveredFaceElementId, setHoveredHotspotId],
  );

  useFrame(({ camera }) => {
    if (!showFaceLabels) return;
    const nextFace = getPrimaryRefFacingFace(camera.position);
    if (nextFace !== facingFaceRef.current) {
      facingFaceRef.current = nextFace;
      setFacingFace(nextFace);
    }
  });

  // Parse all elements from all 6 faces purely from ReferenceDevice JSON
  const parsedByFace = useMemo(() => {
    const out: Record<FaceName, ParsedReferenceElement[]> = {
      front: [],
      rear: [],
      top: [],
      bottom: [],
      left: [],
      right: [],
    };
    for (const face of REF_FACE_NAMES) {
      const fd = reference.faces[face];
      if (fd.coverageStatus === 'missing') continue;
      out[face] = fd.elements.map((el) => expandReferenceElement(el, face));
    }
    return out;
  }, [reference.faces]);

  const slotDefaultMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const s of device.slots) {
      map.set(s.id, Boolean(s.defaultModuleId));
    }
    return map;
  }, [device.slots]);

  // Separate batched instanced ports (dense RJ45 & SFP banks) from bespoke parts
  const {
    rj45Instanced,
    rj45Single,
    sfpInstanced,
    sfpSingle,
    otherParts,
  } = useMemo(() => {
    const rInst: Rj45PortPlacement[] = [];
    const rSingle: Rj45PortPlacement[] = [];
    const sInst: SfpCagePlacement[] = [];
    const sSingle: SfpCagePlacement[] = [];
    const others: Array<{
      key: string;
      parsed: ParsedReferenceElement;
      position: [number, number, number];
      rotation: [number, number, number];
      isHighlighted: boolean;
    }> = [];

    for (const face of REF_FACE_NAMES) {
      for (const parsed of parsedByFace[face]) {
        const el = parsed.element;
        if (
          el.kind === 'screw' ||
          el.kind === 'vent' ||
          el.kind === 'rack-ear' ||
          el.kind === 'mounting-hole' ||
          el.kind === 'label' ||
          el.kind === 'logo-area'
        ) {
          continue;
        }

        const isHighlighted =
          hoveredFaceElementId === el.id ||
          hoveredFaceElementId === parsed.linkedId ||
          selectedHotspotId === parsed.linkedId ||
          hoveredHotspotId === parsed.linkedId ||
          selectedHotspotId === el.id ||
          hoveredHotspotId === el.id;

        const outOff = getRefOutwardOffsetMm(face, parsed, profile.isDisc);
        const rot = REF_FACE_ROTATION[face];

        // Copper RJ45 / Console / POTS RJ11
        if (
          !parsed.isLineCardCarrier &&
          (el.kind === 'console' ||
            (el.kind === 'port' &&
              (parsed.subtype === 'rj45' ||
                parsed.subtype === 'console-rj45' ||
                parsed.subtype === 'pots-rj11')))
        ) {
          const list = parsed.instances.map((inst) => ({
            key: `${face}-${el.id}-${inst.instanceIndex}`,
            parsed,
            instanceIndex: inst.instanceIndex,
            position: refFaceToScenePos(
              face,
              el.position.x + inst.dxMm,
              el.position.y + inst.dyMm,
              outOff,
              dims,
            ),
            rotation: rot,
            cellWidthMM: inst.cellWidthMM,
            cellHeightMM: inst.cellHeightMM,
            isHighlighted,
          }));
          if (parsed.count >= 4 && parsed.subtype === 'rj45') {
            rInst.push(...list);
          } else {
            rSingle.push(...list);
          }
          continue;
        }

        // SFP / SFP+ / SFP28 / QSFP+ / PON OLT cages (excluding line-card carrier plates)
        if (el.kind === 'sfp-cage' && !parsed.isLineCardCarrier) {
          const hasSlotModule = slotDefaultMap.get(parsed.linkedId) ?? false;
          const list = parsed.instances.map((inst) => ({
            key: `${face}-${el.id}-${inst.instanceIndex}`,
            parsed,
            instanceIndex: inst.instanceIndex,
            position: refFaceToScenePos(
              face,
              el.position.x + inst.dxMm,
              el.position.y + inst.dyMm,
              outOff,
              dims,
            ),
            rotation: rot,
            cellWidthMM: inst.cellWidthMM,
            cellHeightMM: inst.cellHeightMM,
            hasInsertedModule:
              (hasSlotModule && inst.instanceIndex === 0) ||
              (isHighlighted && inst.instanceIndex === 0),
            isHighlighted,
          }));
          if (parsed.count >= 4) {
            sInst.push(...list);
          } else {
            sSingle.push(...list);
          }
          continue;
        }

        others.push({
          key: `${face}-${el.id}`,
          parsed,
          position: refFaceToScenePos(face, el.position.x, el.position.y, outOff, dims),
          rotation: rot,
          isHighlighted,
        });
      }
    }

    return {
      rj45Instanced: rInst,
      rj45Single: rSingle,
      sfpInstanced: sInst,
      sfpSingle: sSingle,
      otherParts: others,
    };
  }, [
    dims,
    hoveredFaceElementId,
    hoveredHotspotId,
    parsedByFace,
    profile.isDisc,
    selectedHotspotId,
    slotDefaultMap,
  ]);

  const activeCallouts = useMemo(() => {
    if (!showFaceLabels || !layers.labels) return [];
    const fd = reference.faces[facingFace];
    if (fd.coverageStatus === 'missing') return [];

    const items = fd.elements.filter((el) => CALLOUT_KINDS.has(el.kind) && Boolean(el.label || el.kind === 'fan')).slice(0, 14);
    const normal = REF_FACE_NORMAL[facingFace];
    const faceDims = getRefFaceDimensionsMm(facingFace, dims);

    return items.map((el, idx) => {
      const basePos = refFaceToScenePos(facingFace, el.position.x, el.position.y, 0.2, dims);
      const rowSign = idx % 2 === 0 ? 1 : -1;
      const tier = Math.floor(idx / 2) % 3;
      const reach = mm(22 + tier * 10);
      const spread = mm(Math.max(12, faceDims.heightMM * 0.36) * rowSign + tier * 7 * rowSign);
      const tipPos: [number, number, number] = [
        basePos[0] + normal[0] * reach,
        basePos[1] + normal[1] * reach + (facingFace === 'top' || facingFace === 'bottom' ? 0 : spread),
        basePos[2] + normal[2] * reach + (facingFace === 'top' || facingFace === 'bottom' ? spread : 0),
      ];
      return {
        element: el,
        title: el.label || el.kind.toUpperCase(),
        linkedId: expandReferenceElement(el, facingFace).linkedId,
        basePos,
        tipPos,
      };
    });
  }, [dims, facingFace, layers.labels, reference.faces, showFaceLabels]);

  let remainingRealLights = lowQuality || isBlueprint ? 0 : 8;
  const showExplodeGroup = explodeAmount > 0.02 || assemblyMode || xrayMode;
  const isTeardownActive = explodeAmount > 0.14 || assemblyMode;

  return (
    <group ref={groupRef} name={`reference-chassis-${reference.deviceId}`}>
      <ChassisShell
        reference={reference}
        device={device}
        showBody={layers.body && !isTeardownActive}
        showInternals={layers.internals}
        explodeAmount={explodeAmount}
        xrayMode={xrayMode}
        blueprintMode={isBlueprint}
        clippingPlanes={clippingPlanes}
        hidePlaceholderInternals={showExplodeGroup}
        onMeasureClick={handleMeasureClick}
      />

      {layers.internals && (
        <ExplodeAssemblyGroup
          tree={partsTree}
          clippingPlanes={clippingPlanes}
          lowQuality={lowQuality}
        />
      )}

      {layers.body && !xrayMode && !isTeardownActive && device.category !== 'splice-closure' && !isPen && (
        <Faceplate
          reference={reference}
          showLabels={layers.labels}
          showMissingOverlay={true}
          isPlastic={
            profile.isPlastic ||
            device.faces?.front?.material?.finish === 'whiteAbsMatte' ||
            device.faces?.front?.material?.finish === 'whitePolycarbonate'
          }
          isDisc={profile.isDisc}
          blueprintMode={isBlueprint}
          onMeasureClick={handleMeasureClick}
        />
      )}

      {/* Ports & SFP Cages */}
      {layers.ports && (
        <group name="ports-layer">
          {rj45Instanced.length > 0 && (
            <RJ45JackBank
              placements={rj45Instanced}
              ledState={ledState}
              lowQuality={lowQuality}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          )}
          {rj45Single.map((p) => (
            <RJ45Jack
              key={p.key}
              placement={p}
              ledState={ledState}
              lowQuality={lowQuality}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          ))}

          {sfpInstanced.length > 0 && (
            <SFPCageBank
              placements={sfpInstanced}
              lowQuality={lowQuality}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          )}
          {sfpSingle.map((p) => (
            <SFPCage
              key={p.key}
              placement={p}
              lowQuality={lowQuality}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          ))}
        </group>
      )}

      {/* Auxiliary ports, LEDs, fans, PSUs, antennas, line cards, stickers */}
      {otherParts.map(({ key, parsed, position, rotation, isHighlighted }) => {
        const kind = parsed.element.kind;
        if (kind === 'led') {
          if (!layers.leds) return null;
          const budgetForNode = Math.max(0, remainingRealLights);
          const countInNode = Math.max(1, parsed.count);
          remainingRealLights = Math.max(0, remainingRealLights - Math.min(budgetForNode, countInNode));
          return (
            <LedIndicator
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              ledState={ledState}
              isHighlighted={isHighlighted}
              isDisc={profile.isDisc}
              paused={isBlueprint}
              lowQuality={lowQuality}
              realLightBudgetRemaining={budgetForNode}
              onSelect={handleSelect}
              onHover={handleHover}
              onHoverLed={setHoveredLedId}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (kind === 'port' && parsed.subtype === 'coax') {
          if (!layers.ports) return null;
          return (
            <CoaxFConnectorMesh
              key={key}
              position={position}
              rotation={rotation}
              linkedId={parsed.linkedId}
              elementId={parsed.element.id}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick as never}
            />
          );
        }

        if (kind === 'port' && !parsed.isLineCardCarrier) {
          if (!layers.ports) return null;
          return (
            <FiberCouplerPort
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              isHighlighted={isHighlighted}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (kind === 'usb') {
          if (!layers.ports) return null;
          return (
            <UsbPortMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              isHighlighted={isHighlighted}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (kind === 'dc-jack') {
          if (!layers.ports) return null;
          return (
            <PowerInletMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              isHighlighted={isHighlighted}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (!layers.body) return null;

        if ((kind === 'sfp-cage' || kind === 'port') && parsed.isLineCardCarrier) {
          return (
            <LineCardCarrier
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              powerOn={ledState.powerOn}
            />
          );
        }

        if (kind === 'blank-panel') {
          return (
            <BlankPanelPlate
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'lcd') {
          return (
            <LcdStatusDisplay
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              powerOn={ledState.powerOn}
            />
          );
        }

        if (kind === 'ground-lug' && parsed.element.notes.includes('cable-gland')) {
          return (
            <CableGlandMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('voa-dial')) {
          return (
            <VoaDialMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('enclosure-latch')) {
          return (
            <EnclosureLatchMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('vfl-emitter')) {
          return (
            <VflLaserEmitterMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              powerOn={ledState.powerOn}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('ofi-clamp')) {
          return (
            <OfiClampHeadMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('iec-c13')) {
          return (
            <IecC13OutletMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('brush-strip')) {
          return (
            <BrushStripMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('drive-bay')) {
          return (
            <NvmeDriveBayMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              powerOn={ledState.powerOn}
            />
          );
        }

        if (kind === 'button' && (parsed.element.notes.includes('pcie-gpu') || parsed.element.notes.includes('pcie-nic'))) {
          return (
            <PcieCardMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              mode={parsed.element.notes.includes('pcie-gpu') ? 'gpu' : 'nic'}
              powerOn={ledState.powerOn}
            />
          );
        }

        if ((kind === 'button' || kind === 'port') && parsed.element.notes.includes('ipmi-port')) {
          return (
            <IpmiPortMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              powerOn={ledState.powerOn}
            />
          );
        }

        if ((kind === 'button' || kind === 'psu') && parsed.element.notes.includes('psu-c14')) {
          return (
            <RedundantPsuC14Mesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              powerOn={ledState.powerOn}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('front-bezel')) {
          return (
            <FrontBezelLockMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'button' && parsed.element.notes.includes('rack-door')) {
          return (
            <RackCabinetFrontMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'switch' || kind === 'button' || kind === 'reset') {
          return (
            <ControlSwitchOrButtonMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              isHighlighted={isHighlighted}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (kind === 'ground-lug') {
          return (
            <GroundingLugMesh
              key={key}
              position={position}
              rotation={rotation}
              sizeMm={parsed.element.size.widthMM}
            />
          );
        }

        if (kind === 'sticker') {
          if (!layers.labels) return null;
          return (
            <LabelStickerMesh
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
            />
          );
        }

        if (kind === 'fan') {
          return (
            <FanModule
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              ledState={ledState}
              isHighlighted={isHighlighted}
              paused={isBlueprint || lowQuality}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (kind === 'psu') {
          return (
            <PSUModule
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              ledState={ledState}
              isHighlighted={isHighlighted}
              onSelect={handleSelect}
              onHover={handleHover}
              onMeasureClick={handleMeasureClick}
            />
          );
        }

        if (kind === 'antenna') {
          return (
            <ArticulatedAntenna
              key={key}
              parsed={parsed}
              position={position}
              rotation={rotation}
              isPlastic={profile.isPlastic}
            />
          );
        }

        return (
          <SimMicroSdOrKensington
            key={key}
            parsed={parsed}
            position={position}
            rotation={rotation}
          />
        );
      })}

      {/* Blueprint mm Dimension Lines */}
      {isBlueprint && <BlueprintDimensionsOverlay reference={reference} />}

      {/* 3D Leader-Line Callout Labels for primary facing face */}
      {!isTeardownActive && activeCallouts.map(({ element, title, linkedId, basePos, tipPos }) => {
        const isHovered = hoveredFaceElementId === element.id || hoveredHotspotId === linkedId;
        return (
          <group key={`callout-${facingFace}-${element.id}`}>
            <Line
              points={[basePos, tipPos]}
              color={isHovered ? '#22d3ee' : '#64748b'}
              lineWidth={isHovered ? 2 : 1.1}
              transparent
              opacity={isHovered ? 0.98 : 0.72}
            />
            <LabelBadge3D
              position={tipPos}
              text={title}
              tone={isHovered ? 'cyan' : 'slate'}
              heightScale={0.028}
              onPointerOver={() => handleHover(linkedId)}
              onPointerOut={() => handleHover(null)}
              onClick={() => handleSelect(linkedId)}
            />
          </group>
        );
      })}
    </group>
  );
}

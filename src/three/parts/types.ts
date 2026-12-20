import type * as THREE from 'three';
import type { ReferenceDevice, ReferenceElement } from '../../data/referenceSchema';
import type { DeviceData, FaceName } from '../../data/schemas';
import type { ParsedReferenceElement } from '../../data/referenceLoader';
import type { LedDeviceType, LedScenarioId, LedSizeBoost } from '../led/types';

export interface ReferenceChassisProps {
  device: DeviceData;
  reference: ReferenceDevice;
}

export interface PartInteractionHandlers {
  onSelect?: (id: string) => void;
  onHover?: (id: string | null) => void;
  onMeasureClick?: (pointWorld: THREE.Vector3) => void;
}

export interface LedRuntimeState {
  powerOn: boolean;
  ponActive: boolean;
  losAlarm: boolean;
  scenario: LedScenarioId;
  deviceType?: LedDeviceType;
  scenarioStartMs?: number;
  trafficLoad?: number;
  sizeBoost?: LedSizeBoost;
  hoveredLedId?: string | null;
  isVerified?: boolean;
}

export interface ChassisShapeProfile {
  kind: 'rack' | 'desktop-metal' | 'desktop-plastic' | 'disc-ap';
  cornerRadiusMM: number;
  bevelMM: number;
  isRack: boolean;
  isPlastic: boolean;
  isDisc: boolean;
}

export interface FaceMountTransform {
  face: FaceName;
  position: [number, number, number];
  rotation: [number, number, number];
}

export type HighlightChecker = (el: ReferenceElement, linkedId: string) => boolean;

export type InstancedPortRecord = {
  parsed: ParsedReferenceElement;
  instanceIdx: number;
  position: [number, number, number];
  rotation: [number, number, number];
  cellWidthMM: number;
  cellHeightMM: number;
  depthMM: number;
};

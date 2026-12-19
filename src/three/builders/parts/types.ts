import type * as THREE from 'three';
import type { DeviceHotspotView } from '../../../data/loader';
import type { LabPartJsonData } from '../../../data/schemas';

export type LabPartId =
  | 'rj45-assembly'
  | 'utp-cable'
  | 'fiber-cross-section'
  | 'fiber-connector'
  | 'patch-cord'
  | 'transceiver-module'
  | 'plc-splitter'
  | 'onu-stick-pcb';

export type LightPathMode = 'smf-bidi' | 'mmf-dispersed' | 'plc-split';

export interface LabBuilderProps {
  variant?: string;
  color?: string;
  polish?: 'UPC' | 'APC';
  lengthMm?: number;
  explode?: number;
  bendRadiusMm?: number;
  inserted?: boolean;
  dustCap?: boolean;
  duplex?: boolean;
  showAdapter?: boolean;
  splitRatio?: '1:2' | '1:4' | '1:8' | '1:16' | '1:32' | '1:64';
  macroDetail?: boolean;
  clippingPlanes?: THREE.Plane[];
  selectedPartKey?: string | null;
  dimUnselected?: boolean;
  lightPathActive?: boolean;
  lightMode?: LightPathMode;
  lowQuality?: boolean;
  showExplodeLabels?: boolean;
  onInsertStateChange?: (seated: boolean) => void;
}

export interface LabHotspotExtended extends DeviceHotspotView {
  partKey: string;
  zoomDistanceMm: number;
  dimensionLabelMm: string;
}

export interface LabPartDefinition
  extends Omit<LabPartJsonData, 'defaultProps' | 'hotspots'> {
  defaultProps: LabBuilderProps;
  hotspots: LabHotspotExtended[];
}

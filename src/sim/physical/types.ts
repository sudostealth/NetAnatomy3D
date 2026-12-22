import type { DeviceCategory } from '../../data/schemas';
import type { LedColor, SourceBadge } from '../types';

export type CableCategory = 'cat5e' | 'cat6' | 'cat6a';
export type DuplexSetting = 'auto' | 'full' | 'half';
export type SpeedSetting = 'auto' | 0.01 | 0.1 | 1 | 2.5 | 10 | 25 | 40 | 100;
export type PoeStandard = 'none' | 'af' | 'at' | 'bt' | 'passive24';
export type OpticalFormFactor = 'SFP' | 'SFP+' | 'SFP28' | 'QSFP+';
export type OpticPolish = 'APC' | 'UPC';
export type OpticMedium = 'smf' | 'mmf';

export interface BootStage {
  label: string;
  atMs: number;
  pwrLed: LedColor;
  sysLed: LedColor;
  blink: 'solid' | 'slow' | 'fast';
}

export interface BootProfile {
  category: DeviceCategory | 'default';
  bootDurationMs: number;
  stages: BootStage[];
  source: SourceBadge;
}

export interface PsuState {
  psuA: 'ok' | 'failed';
  psuB?: 'ok' | 'failed';
  dcInputOk?: boolean;
  upsOnBattery?: boolean;
  pduOutletOn?: boolean;
}

export interface PsuStatus {
  operational: boolean;
  redundant: boolean;
  alarmActive: boolean;
  ledColor: LedColor;
  reason: string;
  source: SourceBadge;
}

export interface ThermalState {
  ambientC: number;
  tempC: number;
  loadPct: number;
  fanFailed: boolean;
  shutdownThresholdC: number;
  warnThresholdC: number;
  thermalShutdown: boolean;
  source: SourceBadge;
}

export interface ResetButtonResult {
  action: 'reboot' | 'factory-reset';
  note: string;
  rebootDurationMs: number;
  clearsConfig: boolean;
  source: SourceBadge;
}

export interface EthernetPortConfig {
  adminUp: boolean;
  autoNeg: boolean;
  speedGbps: SpeedSetting;
  duplex: DuplexSetting;
  supportedSpeedsGbps: number[];
  errDisabled?: boolean;
  errDisableReason?: string;
}

export interface NegotiatedLinkResult {
  up: boolean;
  speedGbps: number;
  duplex: 'full' | 'half';
  speedMismatch: boolean;
  duplexMismatch: boolean;
  crcIncrementPerTick: number;
  collisionIncrementPerTick: number;
  reason: string;
  source: SourceBadge;
}

export interface PoePortRequest {
  portId: string;
  standard: Exclude<PoeStandard, 'none'>;
  requestedW: number;
  priority: 1 | 2 | 3; // 1 = critical (granted first)
  pseSupportsPassive24?: boolean;
  pseStandard?: Exclude<PoeStandard, 'none'>;
}

export interface PoeGrantResult {
  portId: string;
  granted: boolean;
  grantedW: number;
  reason: string;
  ledColor: LedColor;
  source: SourceBadge;
}

export interface FlapTrackerState {
  flapCount: number;
  windowStartMs: number;
  holdDownUntilMs: number;
  errDisabled: boolean;
  errDisableReason?: string;
}

export interface PortLedBinding {
  link: LedColor;
  act: 'off' | 'pulse' | 'fast';
  speedColor: LedColor;
  poe: LedColor;
}

export interface OpticModuleSpec {
  id: string;
  vendor: string;
  formFactor: OpticalFormFactor;
  supportedSpeedsGbps: number[];
  medium: OpticMedium;
  polish: OpticPolish;
  txWavelengthNm: number;
  rxWavelengthNm: number;
  isBidi: boolean;
  txPowerDbm: number;
  rxSensitivityDbm: number;
  overloadDbm: number;
  tempRatingC?: number;
  source: SourceBadge;
}

export interface OpticHostSlot {
  acceptedFormFactors: OpticalFormFactor[];
  maxSpeedGbps: number;
  vendorLock?: string;
}

export interface DdmAlarm {
  kind: 'high-temp' | 'low-temp' | 'low-vcc' | 'high-vcc' | 'high-bias' | 'low-bias' | 'low-rx' | 'high-rx' | 'low-tx';
  severity: 'warn' | 'alarm';
  message: string;
}

export interface DdmSnapshot {
  tempC: number;
  vccV: number;
  biasMa: number;
  txPowerDbm: number;
  rxPowerDbm: number;
  alarms: DdmAlarm[];
  source: SourceBadge;
}

export interface OpticalPathFaults {
  lengthKm: number;
  connectors?: number;
  badConnectors?: number;
  splices?: number;
  badSplices?: number;
  dirtyConnector?: boolean;
  macroBend?: boolean;
  splitterLossDb?: number;
  attenuatorLossDb?: number;
  wdmInsertionLossDb?: number;
}

export interface OpticalPairResult {
  linkUp: boolean;
  alarm: 'none' | 'low-margin' | 'los' | 'overload' | 'mismatch';
  rxPowerDbm: number;
  totalLossDb: number;
  marginDb: number;
  penaltiesDb: {
    apcUpcMismatch: number;
    dirtyConnector: number;
    macroBend: number;
    badSplices: number;
    badConnectors: number;
  };
  reason: string;
  source: SourceBadge;
}

export interface SplitterSpec {
  id: string;
  /** Either symmetric ratio (e.g. 2, 4, 8, 16, 32, 64) or explicit uneven leg percentages summing ~100 */
  ratio?: 2 | 4 | 8 | 16 | 32 | 64;
  unevenLegsPct?: number[];
  excessLossDb?: number;
}

export interface AttenuatorSpec {
  mode: 'fixed' | 'variable';
  lossDb: number;
  minDb?: number;
  maxDb?: number;
}

export interface WdmSpec {
  channelsNm: number[];
  insertionLossDb: number;
  isolationDb?: number;
}

export interface MediaConverterState {
  powered: boolean;
  lfptEnabled: boolean;
  copperLinkUp: boolean;
  fiberLinkUp: boolean;
  copperSpeedGbps: number;
  fiberSpeedGbps: number;
}

export interface MediaConverterResult {
  effectiveCopperUp: boolean;
  effectiveFiberUp: boolean;
  speedMismatch: boolean;
  alarmLed: LedColor;
  reason: string;
  source: SourceBadge;
}

export interface CrossConnectEntry {
  id: string;
  frontPortId: string;
  rearPortId: string;
  label?: string;
}

export interface CableGlowState {
  mode: 'healthy' | 'activity' | 'warn' | 'fault' | 'off';
  colorHex: string;
  emissiveIntensity: number;
  pulseHz: number;
  source: SourceBadge;
}

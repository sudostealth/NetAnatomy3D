import type { PonClass } from '../../engine/powerBudget';
import type { LedColor, SourceBadge } from '../types';

export type PonTech = 'gpon' | 'epon' | 'xgs-pon';

export type GponOnuState = 'O1' | 'O2' | 'O3' | 'O4' | 'O5' | 'O6' | 'O7';
export type EponOnuState = 'DEREGISTERED' | 'DISCOVERING' | 'WAIT_GATE' | 'REGISTERING' | 'REGISTERED' | 'DENIED';

export type PonAuthMode = 'sn' | 'sn-password' | 'mac' | 'loid';
export type OnuProvisionMode = 'auto-find' | 'manual-confirm';
export type OnuServiceMode = 'bridge' | 'route-hgu';

export type PonScenarioKind =
  | 'healthy'
  | 'los-fiber-cut'
  | 'low-rx-dirty'
  | 'rogue-onu'
  | 'unauthorized-onu'
  | 'duplicate-serial'
  | 'distance-exceeded'
  | 'power-outage-dying-gasp'
  | 'splitter-failure'
  | 'upstream-congestion-dba'
  | 'wrong-wavelength';

export interface DbaProfile {
  id: string;
  name: string;
  fixedMbps: number;
  assuredMbps: number;
  maxMbps: number;
}

export interface PonLineProfile {
  id: string;
  name: string;
  tcontId: number;
  gemPortOrLlid: number;
  dbaProfileId: string;
}

export interface PonServiceProfile {
  id: string;
  name: string;
  mode: OnuServiceMode;
  userVlan: number;
  oltTrunkVlan: number; // translated VLAN sent over OLT uplink trunk to switch/BNG
  lanPorts: number;
  wifiEnabled: boolean;
  voipEnabled: boolean;
}

export interface OltPonPortConfig {
  id: string;
  tech: PonTech;
  ponClass: Exclude<PonClass, 'N/A'>;
  adminEnabled: boolean;
  txPowerDbm: number;
  rxSensitivityDbm: number;
  overloadDbm: number;
  maxDistanceKm: number; // logical limit: 20 km
  maxOnus: number; // GPON: 128, EPON: 64, XGS-PON: 128
  upstreamCapacityMbps: number; // GPON ~1244 Mbps, EPON ~1000 Mbps, XGS-PON ~9953 Mbps
  downstreamWavelengthNm: 1490 | 1577;
  upstreamWavelengthNm: 1310 | 1270;
  authMode: PonAuthMode;
  provisionMode: OnuProvisionMode;
  uplinkVlanTrunk: number[];
  splitterRatio: 4 | 8 | 16 | 32 | 64;
  splitterFailed?: boolean;
  discoveryWindowMs: number;
}

export interface OnuOpticalPath {
  feederKm: number;
  dropKm: number;
  connectorCount: number;
  spliceCount: number;
  extraPenaltyDb: number;
  fiberCut?: boolean;
  txWavelengthNm: 1310 | 1270 | 1550;
}

export interface OnuConfig {
  id: string;
  label: string;
  serialNumber: string; // e.g. 'VSOL1234ABCD'
  password?: string;
  mac: string;
  loid?: string;
  lineProfileId: string;
  serviceProfileId: string;
  mode: OnuServiceMode;
  poweredOn: boolean;
  whitelisted: boolean;
  blacklisted: boolean;
  confirmed: boolean;
  rogueLaserActive?: boolean;
  wifiEnabled: boolean;
  ssid: string;
  voipActive: boolean;
  lanLinkUp: boolean;
  lanSpeedMbps: 100 | 1000;
  pppoeUser?: string;
  requestedUpstreamMbps: number;
  path: OnuOpticalPath;
}

export interface OnuLedMap {
  POWER: { color: LedColor; blink: 'solid' | 'slow' | 'fast' | 'off'; reason: string };
  PON: { color: LedColor; blink: 'solid' | 'slow' | 'fast' | 'off'; reason: string };
  LOS: { color: LedColor; blink: 'solid' | 'slow' | 'fast' | 'off'; reason: string };
  LAN: { color: LedColor; blink: 'solid' | 'slow' | 'fast' | 'off'; reason: string };
  WLAN: { color: LedColor; blink: 'solid' | 'slow' | 'fast' | 'off'; reason: string };
}

export interface OnuRuntimeState {
  onuId: string;
  label: string;
  serialNumber: string;
  gponState: GponOnuState;
  eponState: EponOnuState;
  online: boolean;
  distanceKm: number;
  rttUs: number; // ranging round-trip time (~10 us/km fiber)
  rxPowerDbm: number;
  txPowerDbm: number;
  marginDb: number;
  opticalStatus: 'PASS' | 'WARN' | 'FAIL';
  failureReason: string | null;
  registrationTimeMs: number;
  allocatedUpstreamMbps: number;
  requestedUpstreamMbps: number;
  userVlan: number;
  uplinkVlan: number;
  pppoeStatus: 'n/a' | 'connected' | 'disconnected';
  voipStatus: 'disabled' | 'idle' | 'in-call';
  bipErrors: number;
  fecCorrected: number;
  fecUncorrected: number;
  dyingGaspSent: boolean;
  leds: OnuLedMap;
  source: SourceBadge;
}

export interface PonAlarmLog {
  seq: number;
  simTimeMs: number;
  severity: 'info' | 'warn' | 'critical';
  code:
    | 'ONU_ONLINE'
    | 'ONU_OFFLINE'
    | 'LOS'
    | 'LOF'
    | 'DYING_GASP'
    | 'ROGUE_ONU'
    | 'RX_LOW'
    | 'RX_HIGH'
    | 'AUTH_FAIL'
    | 'DUP_SERIAL'
    | 'DIST_EXCEEDED'
    | 'WAVELENGTH_MISMATCH'
    | 'SPLITTER_FAIL'
    | 'DBA_CONGESTION';
  onuId?: string;
  message: string;
  source: SourceBadge;
}

export interface DbaScheduleSummary {
  ponCapacityMbps: number;
  totalRequestedMbps: number;
  totalAllocatedMbps: number;
  congested: boolean;
  contentionRatio: number;
  perOnuMbps: Record<string, number>;
  source: SourceBadge;
}

export interface PonFiberPathVisual {
  feederColor: string;
  feederStatus: 'ok' | 'warn' | 'fail' | 'rogue';
  splitterStatus: 'ok' | 'fail';
  dropColors: Record<string, string>;
}

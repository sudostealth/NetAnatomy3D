import type { DeviceCategory, DeviceData, ModuleData, PortData } from '../data/schemas';
import type { OpticalBudgetResult, PonClass } from '../engine/powerBudget';
import type { CompatibilityResult } from '../engine/compatibility';

/** Truth label required on every simulated/derived/hardware measurement */
export type SourceBadge = 'datasheet' | 'typical' | 'simulated';

export interface SourcedValue<T> {
  value: T;
  source: SourceBadge;
  unit?: string;
}

export type LinkMedium = 'copper' | 'smf' | 'mmf' | 'coax' | 'wireless';
export type LinkState = 'up' | 'down' | 'flapping';
export type DuplexMode = 'full' | 'half';
export type PowerState = 'on' | 'off' | 'standby' | 'booting';
export type OpticalAlarmState = 'none' | 'low-margin' | 'los' | 'overload';

export type PayloadKind =
  | 'arp'
  | 'dhcp'
  | 'pppoe-discovery'
  | 'pppoe-session'
  | 'icmp'
  | 'tcp-http'
  | 'bgp-keepalive'
  | 'ospf-hello'
  | 'olt-ploam'
  | 'epon-mpcp';

export interface SimFrameL2 {
  srcMac: string;
  dstMac: string;
  vlan: number[];
  etherType: string;
}

export interface SimFrameL3 {
  src: string;
  dst: string;
  proto: 'icmp' | 'tcp' | 'udp' | 'ospf' | 'bgp' | 'raw';
  ttl: number;
}

export interface SimFrameL4 {
  srcPort?: number;
  dstPort?: number;
  flags?: string[];
  seq?: number;
  icmpType?: 'echo-request' | 'echo-reply' | 'time-exceeded' | 'dest-unreachable';
}

export interface SimFrame {
  l2: SimFrameL2;
  l3?: SimFrameL3;
  l4?: SimFrameL4;
  payloadKind: PayloadKind;
  sizeBytes: number;
  flowId: string;
}

export interface SimLossItem {
  id: string;
  label: string;
  lossDb: number;
  kind: 'splitter' | 'attenuator' | 'splice' | 'connector' | 'dirty-ferrule' | 'macro-bend' | 'apc-upc-mismatch' | 'other';
  source: SourceBadge;
}

export interface SimPort {
  id: string;
  label: string;
  type: PortData['type'];
  medium: LinkMedium;
  adminUp: boolean;
  linkState: LinkState;
  speedGbps: number;
  duplex: DuplexMode;
  mac: string;
  ip?: string;
  vlanPvid?: number;
  taggedVlans?: number[];
  /** Passive pass-through port (ODF, patch panel, splitter, attenuator) */
  passive?: boolean;
  /** Optional peer port on passive internal mapping (e.g. ODF front <-> rear) */
  internalPeerPortId?: string;
  /** Attached optical transceiver module metadata when applicable */
  moduleRef?: string;
  txPowerDbm?: SourcedValue<number>;
  rxPowerDbm?: SourcedValue<number>;
  rxSensitivityDbm?: SourcedValue<number>;
  overloadDbm?: SourcedValue<number>;
  opticalAlarm: OpticalAlarmState;
  /** Hardware counters */
  rxFrames: number;
  txFrames: number;
  rxBytes: number;
  txBytes: number;
  crcErrors: number;
  drops: number;
  ber: number;
  sourceMeta?: {
    speedSource: SourceBadge;
  };
}

export interface SimLinkEndpoint {
  deviceId: string;
  portId: string;
}

export interface SimLink {
  id: string;
  label?: string;
  a: SimLinkEndpoint;
  b: SimLinkEndpoint;
  medium: LinkMedium;
  lengthKm: number;
  connectors: number;
  splices: number;
  lossItems: SimLossItem[];
  state: LinkState;
  speedGbps: number;
  duplex: DuplexMode;
  errorRate: number;
  ponClass?: PonClass;
  wavelengthNm?: 1310 | 1490 | 1550 | 1270 | 1577 | 850;
  /** Computed optical budget (always sourced from engine/powerBudget.ts) */
  opticalBudget?: SourcedValue<OpticalBudgetResult>;
  /** Computed compatibility check (always sourced from engine/compatibility.ts) */
  compatibility?: SourcedValue<CompatibilityResult>;
}

export interface SimRouteEntry {
  prefix: string;
  nextHop: string;
  outPortId: string;
  metric?: number;
}

export interface SimDeviceConfig {
  hostname: string;
  mgmtIp?: string;
  macBase?: string;
  vlans?: number[];
  routes?: SimRouteEntry[];
  /** Optional firewall ACL drop predicates by L3 dst IP or payload kind */
  aclDenyPayload?: PayloadKind[];
  aclDenyDstIps?: string[];
  /** Enable BGP/OSPF keepalive ticks */
  bgpEnabled?: boolean;
  ospfEnabled?: boolean;
  /** Passive attenuation override for attenuator/splitter devices */
  insertionLossDb?: number;
  /** Custom arbitrary device settings */
  extra?: Record<string, string | number | boolean>;
}

export type LedColor = 'green' | 'amber' | 'red' | 'blue' | 'cyan' | 'off';

export interface SimLedState {
  color: LedColor;
  blink?: 'solid' | 'slow' | 'fast';
  reason?: string;
}

export interface SimDeviceLogEntry {
  seq: number;
  simTimeMs: number;
  severity: 'info' | 'warn' | 'error' | 'debug';
  facility: string;
  message: string;
  source: SourceBadge;
}

export interface SimDeviceRuntime {
  uptimeMs: number;
  cpuPct: number;
  tempC: number;
  macTable: Record<string, { portId: string; vlan: number; learnedAtMs: number }>;
  arpTable: Record<string, { mac: string; portId: string; learnedAtMs: number }>;
  onuRegistered?: boolean;
  onuDistanceKm?: number;
  leds: Record<string, SimLedState>;
  logs: SimDeviceLogEntry[];
  /** Per-flow seen set to protect against runaway forwarding loops */
  seenFlows: Record<string, number>;
}

export interface SimDevice {
  id: string;
  /** Reference ID into /src/data catalog (e.g. 'mikrotik-ccr2004-1g-12s-2xs') */
  modelRef: string;
  category: DeviceCategory;
  powerState: PowerState;
  config: SimDeviceConfig;
  ports: Record<string, SimPort>;
  runtime: SimDeviceRuntime;
  /** Ordered list of registered behavior module IDs attached to this device */
  behaviors: string[];
  /** Optional truth badge for model specs */
  specSource: SourceBadge;
}

export interface SimSceneGraph {
  version: 1;
  name: string;
  seed: number;
  devices: Record<string, SimDevice>;
  links: Record<string, SimLink>;
}

export type SimEventKind =
  | 'power'
  | 'link'
  | 'optical'
  | 'frame-tx'
  | 'frame-rx'
  | 'frame-drop'
  | 'frame-deliver'
  | 'loop-guard'
  | 'config'
  | 'command'
  | 'tick'
  | 'alarm';

export interface SimEvent {
  seq: number;
  simTimeMs: number;
  kind: SimEventKind;
  severity: 'info' | 'warn' | 'error' | 'debug';
  deviceId?: string;
  portId?: string;
  linkId?: string;
  flowId?: string;
  message: string;
  source: SourceBadge;
  meta?: Record<string, string | number | boolean>;
}

export interface PacketTraceHop {
  seq: number;
  simTimeMs: number;
  flowId: string;
  deviceId: string;
  hostname: string;
  inPortId?: string;
  outPortId?: string;
  action: 'originate' | 'forward' | 'flood' | 'deliver' | 'drop' | 'loop-drop' | 'passive-pass';
  reason: string;
  ttl?: number;
  payloadKind: PayloadKind;
  source: SourceBadge;
}

export type SimSpeed = 1 | 2 | 10;

export interface SimClockState {
  running: boolean;
  speed: SimSpeed;
  simTimeMs: number;
  tickCount: number;
  queuedEvents: number;
}

export interface SimSnapshot {
  scene: SimSceneGraph;
  clock: SimClockState;
  eventLog: SimEvent[];
  packetTrace: PacketTraceHop[];
  canUndo: boolean;
  canRedo: boolean;
  snapshotCount: number;
  stats: {
    deviceCount: number;
    linkCount: number;
    linksUp: number;
    linksDown: number;
    linksFlapping: number;
    totalDrops: number;
    totalCrcErrors: number;
  };
}

export interface DeviceCatalogLookup {
  getDeviceModel(modelRef: string): DeviceData | undefined;
  getModuleModel?(moduleRef: string): ModuleData | undefined;
}

export interface CommandResult {
  ok: boolean;
  output: string[];
  source: SourceBadge;
}

export interface SerializedSimState {
  version: 1;
  scene: SimSceneGraph;
  simTimeMs: number;
  tickCount: number;
  rngState: number;
  eventSeq: number;
  eventLog: SimEvent[];
  packetTrace: PacketTraceHop[];
}

export interface SimEventFilter {
  kind?: SimEventKind;
  severity?: SimEvent['severity'];
  deviceId?: string;
  flowId?: string;
  sinceMs?: number;
}

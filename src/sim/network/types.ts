import type { SourceBadge } from '../types';

/** Explicitly declared unsupported features so UI & docs always label them accurately */
export const NOT_SIMULATED_FEATURES = [
  { area: 'L2', feature: 'PVST+ / MSTP per-VLAN instances', status: 'not simulated' as const },
  { area: 'L2', feature: 'VXLAN / EVPN overlay fabric', status: 'not simulated' as const },
  { area: 'L2', feature: 'MACsec (802.1AE) encryption', status: 'not simulated' as const },
  { area: 'L3', feature: 'Full OSPF LSA flooding / SPF Dijkstra graph', status: 'not simulated' as const },
  { area: 'L3', feature: 'Full BGP Internet DFZ table & communities', status: 'not simulated' as const },
  { area: 'L3', feature: 'IPsec IKEv2 cryptographic packet transform', status: 'not simulated' as const },
  { area: 'BNG', feature: 'Live external FreeRADIUS UDP sockets', status: 'not simulated' as const },
  { area: 'BNG', feature: 'Kernel HTB / CAKE packet scheduler timing', status: 'not simulated' as const },
] as const;

// ==================== L2 Types ====================

export type SwitchPortMode = 'access' | 'trunk' | 'hybrid' | 'qinq-edge';

export interface SwitchPortVlanConfig {
  portId: string;
  mode: SwitchPortMode;
  pvid: number;
  nativeVlan?: number;
  allowedVlans?: number[];
  /** Service VLAN pushed/popped when mode === 'qinq-edge' (802.1ad) */
  sVlan?: number;
  /** Port isolation: isolated ports cannot forward to other isolated ports */
  isolated?: boolean;
  /** Storm control ceiling in frames per second (broadcast / multicast / unknown-unicast) */
  stormLimitFps?: number;
  /** Bridge port membership (defaults to 'br0') */
  bridge?: string;
}

export interface MacTableEntry {
  mac: string;
  portId: string;
  vlan: number;
  learnedAtMs: number;
  dynamic: boolean;
}

export type StpPortRole = 'root' | 'designated' | 'alternate' | 'disabled';
export type StpPortState = 'forwarding' | 'blocking' | 'learning' | 'listening' | 'disabled';

export interface StpBridgeConfig {
  deviceId: string;
  hostname: string;
  priority: number; // default 32768
  bridgeMac: string;
  portIds: string[];
}

export interface StpLinkConfig {
  id: string;
  aDeviceId: string;
  aPortId: string;
  bDeviceId: string;
  bPortId: string;
  cost: number; // e.g. 4 for 1G, 2 for 10G, 19 for 100M
  up: boolean;
}

export interface StpPortResult {
  deviceId: string;
  portId: string;
  role: StpPortRole;
  state: StpPortState;
  costToRoot: number;
}

export interface StpTopologyResult {
  rootBridgeId: string;
  loopDetected: boolean;
  blockedPorts: Array<{ deviceId: string; portId: string }>;
  ports: Record<string, StpPortResult>; // key: `${deviceId}:${portId}`
  topologyChanges: number;
  source: SourceBadge;
}

export interface LacpMemberState {
  portId: string;
  adminUp: boolean;
  linkUp: boolean;
  key: number;
  mode: 'active' | 'passive';
  partnerSystemId?: string;
  partnerKey?: number;
  bundled: boolean;
}

export interface LacpBondResult {
  bondId: string;
  up: boolean;
  bundledPorts: string[];
  standbyPorts: string[];
  aggregateGbps: number;
  selectedPortId?: string;
  reason: string;
  source: SourceBadge;
}

export interface HubForwardResult {
  forwardedPorts: string[];
  collisionOccurred: boolean;
  collisionCount: number;
  broadcastFrameCount: number;
  source: SourceBadge;
}

export interface RepeaterResult {
  outPortId: string | null;
  regenerated: boolean;
  addedLatencyMs: number;
  source: SourceBadge;
}

export interface L2ForwardDecision {
  action: 'forward' | 'flood' | 'drop';
  outPorts: Array<{ portId: string; vlans: number[]; action: 'untag' | 'tag' | 'qinq-push' | 'qinq-pop' | 'pass' }>;
  reason: string;
  stormDropped?: boolean;
  source: SourceBadge;
}

// ==================== L3 Types ====================

export type RouteProtocol = 'connected' | 'static' | 'ospf' | 'bgp';

export interface RouteEntry {
  prefix: string; // CIDR e.g. '10.10.0.0/24'
  nextHop: string;
  outPortId: string;
  protocol: RouteProtocol;
  adminDistance: number;
  metric: number;
  localPref?: number;
  asPath?: number[];
  routingMark?: string;
}

export interface PolicyRouteRule {
  id: string;
  srcCidr?: string;
  dstCidr?: string;
  routingMark?: string;
  targetOutPortId: string;
  targetNextHop: string;
  hits: number;
}

export interface L3LookupResult {
  matched: boolean;
  route?: RouteEntry;
  ecmpCandidates: RouteEntry[];
  reason: string;
  policyMatchedId?: string;
  source: SourceBadge;
}

export type OspfNeighborState = 'Down' | 'Init' | '2-Way' | 'Full';

export interface OspfNeighbor {
  routerId: string;
  ip: string;
  area: string;
  state: OspfNeighborState;
  lastHelloMs: number;
  advertisedPrefixes: string[];
}

export type BgpFsmState = 'Idle' | 'Connect' | 'Active' | 'OpenSent' | 'Established';

export interface BgpPeer {
  peerIp: string;
  remoteAs: number;
  localAs: number;
  state: BgpFsmState;
  prefixesReceived: Array<{ prefix: string; asPath: number[]; localPref: number; nextHop: string }>;
  prefixesAdvertised: string[];
  keepaliveCount: number;
}

export interface DhcpLease {
  ip: string;
  mac: string;
  hostname?: string;
  leasedAtMs: number;
  expiresAtMs: number;
  relayAgentIp?: string;
}

export type NatAction = 'masquerade' | 'src-nat' | 'dst-nat' | 'cgnat';

export interface NatRule {
  id: string;
  action: NatAction;
  srcCidr?: string;
  dstIp?: string;
  dstPort?: number;
  toAddress: string;
  toPort?: number;
  hits: number;
}

export interface ConntrackEntry {
  id: string;
  proto: 'tcp' | 'udp' | 'icmp';
  origSrc: string;
  origSrcPort: number;
  origDst: string;
  origDstPort: number;
  translatedSrc?: string;
  translatedSrcPort?: number;
  translatedDst?: string;
  translatedDstPort?: number;
  state: 'new' | 'established' | 'related' | 'invalid';
  natKind?: NatAction;
  createdAtMs: number;
  lastSeenMs: number;
}

export interface CgnatPortBlock {
  subscriberIp: string;
  publicIp: string;
  portStart: number;
  portEnd: number;
  blockSize: number;
}

export interface TunnelInterfaceConfig {
  id: string;
  kind: 'eoip' | 'gre' | 'vlan';
  localIp?: string;
  remoteIp?: string;
  tunnelId?: number;
  vlanId?: number;
  parentPortId?: string;
  mtu: number;
}

// ==================== Firewall / Security / LB Types ====================

export type FirewallChain = 'input' | 'forward' | 'output';
export type FirewallAction = 'accept' | 'drop' | 'reject';
export type ConntrackState = 'new' | 'established' | 'related' | 'invalid';

export interface FirewallRule {
  id: string;
  chain: FirewallChain;
  table?: 'filter' | 'raw';
  order: number;
  action: FirewallAction;
  srcCidr?: string;
  dstCidr?: string;
  srcAddressList?: string;
  dstAddressList?: string;
  inPortId?: string;
  outPortId?: string;
  proto?: 'icmp' | 'tcp' | 'udp' | 'any';
  dstPort?: number;
  connectionStates?: ConntrackState[];
  comment?: string;
  packets: number;
  bytes: number;
}

export interface FirewallEvalResult {
  action: FirewallAction;
  table: 'filter' | 'raw';
  matchedRuleId: string | null;
  reason: string;
  source: SourceBadge;
}

export type SecurityInspectMode = 'allow' | 'block' | 'inspect';

export interface IdsIpsResult {
  action: 'allow' | 'block' | 'alert';
  signature?: string;
  severity?: 'low' | 'medium' | 'high';
  note: string;
  source: SourceBadge;
}

export interface LoadBalancerBackend {
  id: string;
  ip: string;
  healthy: boolean;
  activeConnections: number;
  totalAssigned: number;
}

export interface LoadBalancerResult {
  backend: LoadBalancerBackend | null;
  algorithm: 'round-robin' | 'least-connections';
  nextCursor: number;
  reason: string;
  source: SourceBadge;
}

// ==================== Subscriber Edge / BNG Types ====================

export type SubscriberServiceKind = 'pppoe' | 'pptp' | 'l2tp' | 'dedicated-ip';

export type PppoeStage = 'idle' | 'PADI' | 'PADO' | 'PADR' | 'PADS' | 'AUTH' | 'ESTABLISHED' | 'TERMINATED';

export interface IspPackage {
  id: string;
  name: string;
  downloadMbps: number;
  uploadMbps: number;
  monthlyBdt: number;
  service: SubscriberServiceKind;
  poolName: string;
  vlanId: number;
  dualVlanId?: number;
  burstLimitMbps?: number;
  source: SourceBadge;
}

export interface SubscriberSecret {
  username: string;
  password: string;
  service: SubscriberServiceKind;
  packageId: string;
  authMethod: 'pap' | 'chap' | 'any';
  staticIp?: string;
  disabled?: boolean;
}

export interface ActiveSubscriberSession {
  sessionId: string;
  username: string;
  service: SubscriberServiceKind;
  callerMac: string;
  ip: string;
  vlanId: number;
  packageId: string;
  downloadMbps: number;
  uploadMbps: number;
  monthlyBdt: number;
  authSource: 'local' | 'radius';
  stage: PppoeStage;
  startedAtMs: number;
  uptimeMs: number;
  rxBytes: number;
  txBytes: number;
  lastLogoutReason?: string;
}

export interface RadiusAuthResponse {
  result: 'Access-Accept' | 'Access-Reject';
  username: string;
  framedIp?: string;
  rateLimitStr?: string;
  reason: string;
  source: SourceBadge;
}

export interface TokenBucketState {
  rateMbps: number;
  burstBytes: number;
  tokensBytes: number;
  lastRefillMs: number;
  droppedBytes: number;
  forwardedBytes: number;
}

export interface ThroughputTestResult {
  requestedMbps: number;
  achievedMbps: number;
  droppedPct: number;
  cappedByQueue: boolean;
  source: SourceBadge;
}

export interface PcqShareResult {
  totalCapacityMbps: number;
  activeFlows: number;
  perFlowMbps: number;
  source: SourceBadge;
}

// ==================== Animated Frame Packet Visualization ====================

export interface AnimatedPacketVisual {
  id: string;
  flowId: string;
  fromDeviceId: string;
  toDeviceId: string;
  kind: 'unicast' | 'broadcast' | 'flood' | 'drop' | 'pppoe' | 'bgp' | 'ospf';
  label: string;
  color: string;
  timestampMs: number;
}

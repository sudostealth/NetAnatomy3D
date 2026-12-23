import type { SourceBadge } from '../types';

export type CliVendor = 'routeros' | 'olt' | 'cisco' | 'huawei';

export type CliMode =
  | 'root'
  | 'global-config'
  | 'config-if'
  | 'config-vlan'
  | 'config-router'
  | 'vrp-system';

export interface CliCommandDoc {
  id: string;
  vendor: CliVendor;
  syntax: string;
  tokens: string[]; // grammar prefix tokens for matching, completion & '?' help
  summary: string;
  example: string;
  exampleOutput: string;
  mutates?: boolean;
  mode?: CliMode | 'any';
  source: SourceBadge;
}

export interface CliInterfaceState {
  name: string;
  type: 'ether' | 'sfp' | 'vlan' | 'bridge' | 'eoip' | 'pon';
  adminUp: boolean;
  linkUp: boolean;
  speed: string;
  vlanId?: number;
  parent?: string;
  tunnelId?: number;
  remoteAddress?: string;
  pvid?: number;
  bridge?: string;
  switchportMode?: 'access' | 'trunk';
  accessVlan?: number;
  trunkAllowedVlans?: number[];
  comment?: string;
  rxPackets: number;
  txPackets: number;
  rxBytes: number;
  txBytes: number;
}

export interface CliIpAddress {
  id: number;
  address: string; // e.g. '10.10.0.2/30'
  iface: string;
  disabled?: boolean;
}

export interface CliBridgePort {
  id: number;
  bridge: string;
  iface: string;
  pvid: number;
}

export interface CliRoute {
  id: number;
  dst: string; // CIDR
  gateway: string;
  distance: number;
  protocol: 'connected' | 'static' | 'ospf' | 'bgp';
}

export interface CliFirewallRule {
  id: number;
  table: 'filter' | 'nat';
  chain: 'input' | 'forward' | 'output' | 'srcnat' | 'dstnat';
  action: 'accept' | 'drop' | 'reject' | 'masquerade' | 'src-nat' | 'dst-nat';
  srcAddress?: string;
  dstAddress?: string;
  srcAddressList?: string;
  dstAddressList?: string;
  protocol?: string;
  dstPort?: number;
  toAddresses?: string;
  comment?: string;
  packets: number;
  bytes: number;
}

export interface CliAddressListEntry {
  id: number;
  list: string;
  address: string;
}

export interface CliPppProfile {
  name: string;
  localAddress: string;
  remoteAddress: string; // pool name
  rateLimit: string; // e.g. '10M/10M'
}

export interface CliPppSecret {
  name: string;
  password: string;
  service: 'pppoe' | 'pptp' | 'l2tp' | 'any';
  profile: string;
  disabled?: boolean;
}

export interface CliPppActive {
  id: number;
  name: string;
  service: 'pppoe' | 'pptp' | 'l2tp';
  callerId: string;
  address: string;
  profile: string;
  uptime: string;
}

export interface CliSimpleQueue {
  id: number;
  name: string;
  target: string;
  maxLimit: string; // e.g. '10M/10M'
  packets: number;
}

export interface CliIpPool {
  name: string;
  ranges: string; // e.g. '100.64.10.2-100.64.10.254'
}

export interface CliDhcpServer {
  name: string;
  iface: string;
  pool: string;
  disabled?: boolean;
}

export interface CliOspfNetwork {
  network: string;
  area: string;
}

export interface CliBgpPeer {
  name: string;
  remoteAddress: string;
  remoteAs: number;
  localAs: number;
  state: 'Idle' | 'Established';
}

export interface CliOnuEntry {
  id: string; // e.g. '1/1'
  serialOrMac: string;
  ponPort: string;
  state: 'working' | 'offline' | 'LOS' | 'auto-find';
  rxDbm: number;
  txDbm: number;
  tempC: number;
  voltageV: number;
  vlan?: number;
  rateLimitMbps?: number;
  bound: boolean;
}

export interface CliLogEntry {
  time: string;
  severity: 'info' | 'warning' | 'error';
  topic: string;
  message: string;
}

export interface CliDeviceState {
  hostname: string;
  vendor: CliVendor;
  model: string;
  version: string;
  uptime: string;
  cpuLoadPct: number;
  freeMemoryMb: number;
  totalMemoryMb: number;
  boardTempC: number;
  interfaces: CliInterfaceState[];
  bridgePorts: CliBridgePort[];
  ipAddresses: CliIpAddress[];
  routes: CliRoute[];
  vlans: Array<{ id: number; name: string }>;
  firewallRules: CliFirewallRule[];
  addressLists: CliAddressListEntry[];
  pppProfiles: CliPppProfile[];
  pppSecrets: CliPppSecret[];
  pppActive: CliPppActive[];
  queues: CliSimpleQueue[];
  ipPools: CliIpPool[];
  dhcpServers: CliDhcpServer[];
  ospfNetworks: CliOspfNetwork[];
  bgpPeers: CliBgpPeer[];
  onus: CliOnuEntry[];
  macTable: Array<{ mac: string; vlan: number; port: string; type: 'dynamic' | 'static' }>;
  logs: CliLogEntry[];
  nextId: number;
}

export interface CliExecResult {
  ok: boolean;
  lines: string[];
  prompt: string;
  mutated: boolean;
  notSimulated?: boolean;
  rebooted?: boolean;
  clearScreen?: boolean;
}

export interface CliDiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

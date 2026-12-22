import { SimulationEngine } from '../engine';
import { BngServer } from './subscriber';
import { FirewallEngine } from './security';
import { NatEngine } from './l3';
import { SwitchMacTable } from './l2';
import type { IspPackage, RouteEntry, StpBridgeConfig, StpLinkConfig, SwitchPortVlanConfig } from './types';

/**
 * ISP NOC Engineering Practice Lab (GNS3 CHR reference topology):
 *   IIG -> NOC-CORE -> NTTN -> POP (BNG) -> Access Switch -> Customers
 *
 * Customers:
 *   1. Dedicated IP Corporate (VLAN 200, 103.84.210.10/30, 100 Mbps DIA - 12,000 BDT)
 *   2. PPPoE Home/Plus/Pro subscribers (VLAN 100, pool 100.64.10.2-254)
 *   3. PPTP Remote Office (VLAN 500, pool 172.16.50.10-50)
 *   4. Corporate Dual-VLAN (VLAN 300 Data + VLAN 400 Voice/Mgmt, 50 Mbps - 8,500 BDT)
 */
export const ISP_NOC_PACKAGES: IspPackage[] = [
  {
    id: 'pkg-home-10',
    name: 'Home 10 Mbps',
    downloadMbps: 10,
    uploadMbps: 10,
    monthlyBdt: 500,
    service: 'pppoe',
    poolName: 'pppoe-pool',
    vlanId: 100,
    source: 'typical',
  },
  {
    id: 'pkg-plus-20',
    name: 'Plus 20 Mbps',
    downloadMbps: 20,
    uploadMbps: 20,
    monthlyBdt: 800,
    service: 'pppoe',
    poolName: 'pppoe-pool',
    vlanId: 100,
    source: 'typical',
  },
  {
    id: 'pkg-pro-50',
    name: 'Pro 50 Mbps',
    downloadMbps: 50,
    uploadMbps: 50,
    monthlyBdt: 1500,
    service: 'pppoe',
    poolName: 'pppoe-pool',
    vlanId: 100,
    source: 'typical',
  },
  {
    id: 'pkg-pptp-20',
    name: 'Remote Office PPTP 20 Mbps',
    downloadMbps: 20,
    uploadMbps: 10,
    monthlyBdt: 2500,
    service: 'pptp',
    poolName: 'pptp-pool',
    vlanId: 500,
    source: 'typical',
  },
  {
    id: 'pkg-corp-dia-100',
    name: 'Corporate Dedicated IP 100 Mbps',
    downloadMbps: 100,
    uploadMbps: 100,
    monthlyBdt: 12000,
    service: 'dedicated-ip',
    poolName: 'corp-dia-pool',
    vlanId: 200,
    source: 'typical',
  },
  {
    id: 'pkg-corp-dual-50',
    name: 'Corporate Dual-VLAN 50 Mbps',
    downloadMbps: 50,
    uploadMbps: 50,
    monthlyBdt: 8500,
    service: 'dedicated-ip',
    poolName: 'corp-dual-pool',
    vlanId: 300,
    dualVlanId: 400,
    source: 'typical',
  },
];

export interface IspNocNodeLayout {
  id: string;
  label: string;
  role: string;
  ip: string;
  x: number;
  y: number;
  color: string;
  tier: 'upstream' | 'core' | 'transport' | 'pop' | 'access' | 'customer';
}

export const ISP_NOC_LAYOUT: IspNocNodeLayout[] = [
  { id: 'iig', label: 'IIG-GW', role: 'Upstream BGP AS58717', ip: '103.84.200.1', x: 90, y: 200, color: '#A78BFA', tier: 'upstream' },
  { id: 'noc-core', label: 'NOC-CORE', role: 'CCR2116 Core + OSPF/BGP', ip: '103.84.200.2', x: 250, y: 200, color: '#22D3EE', tier: 'core' },
  { id: 'nttn', label: 'NTTN-RING', role: 'Metro Transport (L2/DWDM)', ip: '10.10.0.1', x: 410, y: 200, color: '#38BDF8', tier: 'transport' },
  { id: 'pop-bng', label: 'POP-BNG', role: 'CHR / ME60 PPPoE+CGNAT', ip: '10.10.0.2', x: 575, y: 200, color: '#34D399', tier: 'pop' },
  { id: 'acc-sw', label: 'ACCESS-SW', role: 'CRS326 VLAN Switch', ip: '10.99.99.2', x: 740, y: 200, color: '#FBBF24', tier: 'access' },
  { id: 'cust-dia', label: 'CORP-DIA', role: 'Dedicated IP · VLAN 200', ip: '103.84.210.10', x: 915, y: 70, color: '#22D3EE', tier: 'customer' },
  { id: 'cust-pppoe', label: 'PPPoE-HOME', role: 'Home/Plus/Pro · VLAN 100', ip: '100.64.10.2', x: 915, y: 155, color: '#34D399', tier: 'customer' },
  { id: 'cust-pptp', label: 'PPTP-REMOTE', role: 'VPN Tunnel · VLAN 500', ip: '172.16.50.10', x: 915, y: 245, color: '#F59E0B', tier: 'customer' },
  { id: 'cust-dual', label: 'CORP-DUAL', role: 'Dual VLAN 300+400', ip: '10.30.0.10', x: 915, y: 335, color: '#C084FC', tier: 'customer' },
];

export const ISP_NOC_ACCESS_VLANS: SwitchPortVlanConfig[] = [
  { portId: 'sfp1', mode: 'trunk', pvid: 999, nativeVlan: 999, allowedVlans: [100, 200, 300, 400, 500, 999] },
  { portId: 'eth1', mode: 'access', pvid: 200, isolated: false }, // Dedicated IP Corporate
  { portId: 'eth2', mode: 'access', pvid: 100, isolated: true, stormLimitFps: 50 }, // PPPoE Home
  { portId: 'eth3', mode: 'access', pvid: 500, isolated: true }, // PPTP Remote
  { portId: 'eth4', mode: 'trunk', pvid: 300, nativeVlan: 300, allowedVlans: [300, 400] }, // Corporate Dual-VLAN
];

export const ISP_NOC_STP_BRIDGES: StpBridgeConfig[] = [
  { deviceId: 'noc-core', hostname: 'NOC-CORE', priority: 4096, bridgeMac: '02:00:00:00:00:01', portIds: ['p1', 'p2'] },
  { deviceId: 'nttn', hostname: 'NTTN-RING', priority: 8192, bridgeMac: '02:00:00:00:00:02', portIds: ['p1', 'p2', 'p3'] },
  { deviceId: 'acc-sw', hostname: 'ACCESS-SW', priority: 32768, bridgeMac: '02:00:00:00:00:03', portIds: ['p1', 'p2'] },
];

export const ISP_NOC_STP_LINKS = (enableLoop = false): StpLinkConfig[] => [
  { id: 'stp-1', aDeviceId: 'noc-core', aPortId: 'p1', bDeviceId: 'nttn', bPortId: 'p1', cost: 2, up: true },
  { id: 'stp-2', aDeviceId: 'nttn', aPortId: 'p2', bDeviceId: 'acc-sw', bPortId: 'p1', cost: 4, up: true },
  { id: 'stp-loop', aDeviceId: 'noc-core', aPortId: 'p2', bDeviceId: 'acc-sw', bPortId: 'p2', cost: 4, up: enableLoop },
];

export interface IspNocLabBundle {
  sim: SimulationEngine;
  bng: BngServer;
  firewall: FirewallEngine;
  nat: NatEngine;
  accessMacTable: SwitchMacTable;
  coreRoutes: RouteEntry[];
  bngRoutes: RouteEntry[];
}

export function buildIspNocPracticeLab(seed = 2026): IspNocLabBundle {
  const sim = new SimulationEngine({ seed, name: 'ISP NOC Engineering Practice Lab (GNS3 CHR)' });

  const coreRoutes: RouteEntry[] = [
    { prefix: '0.0.0.0/0', nextHop: '103.84.200.1', outPortId: 'sfp-iig', protocol: 'bgp', adminDistance: 20, metric: 0, localPref: 200, asPath: [58717] },
    { prefix: '103.84.210.0/24', nextHop: '10.10.0.2', outPortId: 'sfp-nttn', protocol: 'ospf', adminDistance: 110, metric: 10 },
    { prefix: '100.64.10.0/24', nextHop: '10.10.0.2', outPortId: 'sfp-nttn', protocol: 'ospf', adminDistance: 110, metric: 10 },
    { prefix: '172.16.50.0/24', nextHop: '10.10.0.2', outPortId: 'sfp-nttn', protocol: 'ospf', adminDistance: 110, metric: 10 },
    { prefix: '10.30.0.0/24', nextHop: '10.10.0.2', outPortId: 'sfp-nttn', protocol: 'ospf', adminDistance: 110, metric: 10 },
  ];

  const bngRoutes: RouteEntry[] = [
    { prefix: '0.0.0.0/0', nextHop: '10.10.0.1', outPortId: 'sfp-up', protocol: 'ospf', adminDistance: 110, metric: 10 },
    { prefix: '103.84.210.8/30', nextHop: '0.0.0.0', outPortId: 'sfp-acc', protocol: 'connected', adminDistance: 0, metric: 0 },
    { prefix: '100.64.10.0/24', nextHop: '0.0.0.0', outPortId: 'sfp-acc', protocol: 'connected', adminDistance: 0, metric: 0 },
    { prefix: '172.16.50.0/24', nextHop: '0.0.0.0', outPortId: 'sfp-acc', protocol: 'connected', adminDistance: 0, metric: 0 },
    { prefix: '10.30.0.0/24', nextHop: '0.0.0.0', outPortId: 'sfp-acc', protocol: 'connected', adminDistance: 0, metric: 0 },
  ];

  // Add devices to shared simulation engine
  sim.addDevice(
    sim.createDevice({
      id: 'iig',
      modelRef: 'juniper-mx204',
      category: 'router',
      hostname: 'IIG-GW',
      mgmtIp: '103.84.200.1',
      ports: [{ id: 'sfp-core', type: 'SFP+', medium: 'smf', speedGbps: 10, ip: '103.84.200.1' }],
      config: { bgpEnabled: true, routes: [{ prefix: '103.84.210.0/24', nextHop: '103.84.200.2', outPortId: 'sfp-core' }] },
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'noc-core',
      modelRef: 'mikrotik-ccr2116-12g-4s+',
      category: 'router',
      hostname: 'NOC-CORE',
      mgmtIp: '103.84.200.2',
      ports: [
        { id: 'sfp-iig', type: 'SFP+', medium: 'smf', speedGbps: 10, ip: '103.84.200.2' },
        { id: 'sfp-nttn', type: 'SFP+', medium: 'smf', speedGbps: 10, ip: '10.10.0.1' },
      ],
      config: {
        bgpEnabled: true,
        ospfEnabled: true,
        routes: coreRoutes.map((r) => ({ prefix: r.prefix, nextHop: r.nextHop, outPortId: r.outPortId, metric: r.metric })),
      },
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'nttn',
      modelRef: 'mikrotik-crs326-24g-2s+',
      category: 'switch',
      hostname: 'NTTN-RING',
      mgmtIp: '10.10.0.254',
      ports: [
        { id: 'sfp-core', type: 'SFP+', medium: 'smf', speedGbps: 10, taggedVlans: [100, 200, 300, 400, 500, 999] },
        { id: 'sfp-pop', type: 'SFP+', medium: 'smf', speedGbps: 10, taggedVlans: [100, 200, 300, 400, 500, 999] },
      ],
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'pop-bng',
      modelRef: 'huawei-me60-x8',
      category: 'bras',
      hostname: 'POP-BNG',
      mgmtIp: '10.10.0.2',
      ports: [
        { id: 'sfp-up', type: 'SFP+', medium: 'smf', speedGbps: 10, ip: '10.10.0.2' },
        { id: 'sfp-acc', type: 'SFP+', medium: 'smf', speedGbps: 10, ip: '103.84.210.9', taggedVlans: [100, 200, 300, 400, 500, 999] },
      ],
      config: {
        ospfEnabled: true,
        routes: bngRoutes.map((r) => ({ prefix: r.prefix, nextHop: r.nextHop, outPortId: r.outPortId, metric: r.metric })),
      },
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'acc-sw',
      modelRef: 'mikrotik-crs326-24g-2s+',
      category: 'switch',
      hostname: 'ACCESS-SW',
      mgmtIp: '10.99.99.2',
      ports: [
        { id: 'sfp1', type: 'SFP+', medium: 'smf', speedGbps: 10, vlanPvid: 999, taggedVlans: [100, 200, 300, 400, 500, 999] },
        { id: 'eth1', type: 'RJ45', medium: 'copper', speedGbps: 1, vlanPvid: 200 },
        { id: 'eth2', type: 'RJ45', medium: 'copper', speedGbps: 1, vlanPvid: 100 },
        { id: 'eth3', type: 'RJ45', medium: 'copper', speedGbps: 1, vlanPvid: 500 },
        { id: 'eth4', type: 'RJ45', medium: 'copper', speedGbps: 1, vlanPvid: 300, taggedVlans: [300, 400] },
      ],
    }),
  );

  // Customers
  sim.addDevice(
    sim.createDevice({
      id: 'cust-dia',
      modelRef: 'mikrotik-rb5009',
      category: 'router',
      hostname: 'CORP-DIA',
      mgmtIp: '103.84.210.10',
      ports: [{ id: 'eth1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '103.84.210.10', vlanPvid: 200 }],
      config: { routes: [{ prefix: '0.0.0.0/0', nextHop: '103.84.210.9', outPortId: 'eth1' }] },
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'cust-pppoe',
      modelRef: 'mikrotik-hex-rb750gr3',
      category: 'router',
      hostname: 'PPPoE-HOME',
      mgmtIp: '100.64.10.2',
      ports: [{ id: 'eth1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '100.64.10.2', vlanPvid: 100 }],
      config: { routes: [{ prefix: '0.0.0.0/0', nextHop: '10.10.0.2', outPortId: 'eth1' }] },
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'cust-pptp',
      modelRef: 'mikrotik-hex-rb750gr3',
      category: 'router',
      hostname: 'PPTP-REMOTE',
      mgmtIp: '172.16.50.10',
      ports: [{ id: 'eth1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '172.16.50.10', vlanPvid: 500 }],
      config: { routes: [{ prefix: '0.0.0.0/0', nextHop: '10.10.0.2', outPortId: 'eth1' }] },
    }),
  );

  sim.addDevice(
    sim.createDevice({
      id: 'cust-dual',
      modelRef: 'fortinet-fortigate-60f',
      category: 'firewall',
      hostname: 'CORP-DUAL',
      mgmtIp: '10.30.0.10',
      ports: [{ id: 'eth1', type: 'RJ45', medium: 'copper', speedGbps: 1, ip: '10.30.0.10', vlanPvid: 300, taggedVlans: [300, 400] }],
      config: { routes: [{ prefix: '0.0.0.0/0', nextHop: '10.10.0.2', outPortId: 'eth1' }] },
    }),
  );

  // Links (use copper/SMF lengths safely within link budget)
  const add = (id: string, label: string, a: [string, string], b: [string, string], medium: 'smf' | 'copper', km: number, speedGbps: number) =>
    sim.addLink({
      id,
      label,
      a: { deviceId: a[0], portId: a[1] },
      b: { deviceId: b[0], portId: b[1] },
      medium,
      lengthKm: km,
      connectors: 2,
      splices: medium === 'smf' ? 2 : 0,
      lossItems: [],
      state: 'up',
      speedGbps,
      duplex: 'full',
      errorRate: 0,
    });

  add('l-iig-core', 'IIG ↔ NOC-CORE (10G)', ['iig', 'sfp-core'], ['noc-core', 'sfp-iig'], 'smf', 2, 10);
  add('l-core-nttn', 'NOC-CORE ↔ NTTN (10G)', ['noc-core', 'sfp-nttn'], ['nttn', 'sfp-core'], 'smf', 12, 10);
  add('l-nttn-pop', 'NTTN ↔ POP-BNG (10G)', ['nttn', 'sfp-pop'], ['pop-bng', 'sfp-up'], 'smf', 8, 10);
  add('l-pop-acc', 'POP-BNG ↔ ACCESS-SW (10G)', ['pop-bng', 'sfp-acc'], ['acc-sw', 'sfp1'], 'smf', 0.2, 10);
  add('l-acc-dia', 'VLAN 200 (DIA)', ['acc-sw', 'eth1'], ['cust-dia', 'eth1'], 'copper', 0.03, 1);
  add('l-acc-pppoe', 'VLAN 100 (PPPoE)', ['acc-sw', 'eth2'], ['cust-pppoe', 'eth1'], 'copper', 0.04, 1);
  add('l-acc-pptp', 'VLAN 500 (PPTP)', ['acc-sw', 'eth3'], ['cust-pptp', 'eth1'], 'copper', 0.04, 1);
  add('l-acc-dual', 'VLAN 300+400 (Dual)', ['acc-sw', 'eth4'], ['cust-dual', 'eth1'], 'copper', 0.03, 1);

  // BNG packages, pools & subscribers
  const bng = new BngServer();
  bng.useRadius = true;
  for (const pkg of ISP_NOC_PACKAGES) bng.addPackage(pkg);
  bng.addPool({ name: 'pppoe-pool', startIp: '100.64.10.2', endIp: '100.64.10.254' });
  bng.addPool({ name: 'pptp-pool', startIp: '172.16.50.10', endIp: '172.16.50.50' });
  bng.addPool({ name: 'corp-dia-pool', startIp: '103.84.210.10', endIp: '103.84.210.10' });
  bng.addPool({ name: 'corp-dual-pool', startIp: '10.30.0.10', endIp: '10.30.0.20' });

  bng.addSecret({ username: 'dhk-home-101', password: 'secret', service: 'pppoe', packageId: 'pkg-home-10', authMethod: 'any' });
  bng.addSecret({ username: 'dhk-plus-202', password: 'secret', service: 'pppoe', packageId: 'pkg-plus-20', authMethod: 'chap' });
  bng.addSecret({ username: 'dhk-pro-303', password: 'secret', service: 'pppoe', packageId: 'pkg-pro-50', authMethod: 'chap' });
  bng.addSecret({ username: 'branch-pptp', password: 'vpnpass', service: 'pptp', packageId: 'pkg-pptp-20', authMethod: 'chap' });

  // Firewall policy (protect mgmt & isolate customer subnets from each other)
  const firewall = new FirewallEngine();
  firewall.addToAddressList('MGMT_ALLOWED', '10.99.99.0/24');
  firewall.addToAddressList('CUSTOMER_SUBNETS', '100.64.10.0/24');
  firewall.addToAddressList('CUSTOMER_SUBNETS', '172.16.50.0/24');
  firewall.addToAddressList('CUSTOMER_SUBNETS', '10.30.0.0/24');

  firewall.addRule({ id: 'raw-drop-bogon', chain: 'forward', table: 'raw', order: 1, action: 'drop', srcCidr: '198.18.0.0/15', comment: 'Raw drop bogon range', packets: 0, bytes: 0 });
  firewall.addRule({ id: 'accept-est', chain: 'forward', order: 10, action: 'accept', connectionStates: ['established', 'related'], comment: 'Fast-accept established', packets: 0, bytes: 0 });
  firewall.addRule({ id: 'drop-cust-to-cust', chain: 'forward', order: 20, action: 'drop', srcAddressList: 'CUSTOMER_SUBNETS', dstAddressList: 'CUSTOMER_SUBNETS', comment: 'Isolate subscriber subnets', packets: 0, bytes: 0 });
  firewall.addRule({ id: 'drop-mgmt-from-cust', chain: 'input', order: 25, action: 'drop', srcAddressList: 'CUSTOMER_SUBNETS', dstCidr: '10.99.99.0/24', comment: 'Block subscriber -> NOC mgmt', packets: 0, bytes: 0 });
  firewall.addRule({ id: 'accept-to-iig', chain: 'forward', order: 30, action: 'accept', dstCidr: '0.0.0.0/0', comment: 'Allow upstream transit', packets: 0, bytes: 0 });

  // NAT / CGNAT rules
  const nat = new NatEngine(512);
  nat.addRule({ id: 'cgnat-pppoe', action: 'cgnat', srcCidr: '100.64.10.0/24', toAddress: '103.84.211.10', hits: 0 });
  nat.addRule({ id: 'masq-pptp', action: 'masquerade', srcCidr: '172.16.50.0/24', toAddress: '103.84.211.11', hits: 0 });

  const accessMacTable = new SwitchMacTable();

  return { sim, bng, firewall, nat, accessMacTable, coreRoutes, bngRoutes };
}

import { describe, expect, it } from 'vitest';
import {
  ISP_NOC_ACCESS_VLANS,
  ISP_NOC_PACKAGES,
  ISP_NOC_STP_BRIDGES,
  ISP_NOC_STP_LINKS,
  NOT_SIMULATED_FEATURES,
  NatEngine,
  SimDhcpServer,
  SwitchMacTable,
  buildIspNocPracticeLab,
  computeStpTopology,
  describeTunnelOverhead,
  evaluateHubForward,
  evaluateIdsIps,
  evaluateL2SwitchFrame,
  evaluateLacpBond,
  evaluatePcqFairShare,
  evaluateRepeater,
  lookupL3Route,
  relayDhcpRequest,
  runQueueThroughputTest,
  selectBgpBestPath,
  selectLoadBalancerBackend,
  simulateTraceroute,
  stepBgpPeer,
  stepOspfNeighbor,
} from '../network';
import type { BgpPeer, LoadBalancerBackend, OspfNeighbor, RouteEntry } from '../network/types';

describe('Phase SIM-2 — L2 Switching, VLAN, STP, LACP, Hub & Repeater', () => {
  it('learns MAC addresses, ages them out, and forwards known unicast vs flooding unknown', () => {
    const tbl = new SwitchMacTable(5000);
    const up = new Set(['sfp1', 'eth1', 'eth2', 'eth3', 'eth4']);

    // Unknown unicast floods across matching VLAN ports (eth2 is VLAN 100 -> trunk sfp1 only)
    const f1 = evaluateL2SwitchFrame({
      inPort: ISP_NOC_ACCESS_VLANS[2], // eth2 access vlan 100 isolated
      allPorts: ISP_NOC_ACCESS_VLANS,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:aa:00:00:00:01',
      dstMac: '02:bb:00:00:00:02',
      ingressVlans: [],
      simTimeMs: 100,
    });
    expect(f1.action).toBe('flood');
    expect(f1.outPorts.map((p) => p.portId)).toEqual(['sfp1']);
    expect(f1.outPorts[0].vlans).toEqual([100]);
    expect(f1.outPorts[0].action).toBe('tag');

    // Return frame from sfp1 learns 02:bb... -> sfp1 and unicasts directly to eth2 untagged
    const f2 = evaluateL2SwitchFrame({
      inPort: ISP_NOC_ACCESS_VLANS[0], // sfp1 trunk
      allPorts: ISP_NOC_ACCESS_VLANS,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:bb:00:00:00:02',
      dstMac: '02:aa:00:00:00:01',
      ingressVlans: [100],
      simTimeMs: 200,
    });
    expect(f2.action).toBe('forward');
    expect(f2.outPorts).toEqual([{ portId: 'eth2', vlans: [], action: 'untag' }]);

    // After aging timeout, entry expires
    expect(tbl.lookup('02:aa:00:00:00:01', 100, 6000)).toBeNull();
  });

  it('strictly isolates VLANs and rejects mismatched tagged frames on access ports', () => {
    const tbl = new SwitchMacTable();
    const up = new Set(['sfp1', 'eth1', 'eth2', 'eth3', 'eth4']);

    // Access port eth1 (VLAN 200) must reject tagged VLAN 100 frame
    const bad = evaluateL2SwitchFrame({
      inPort: ISP_NOC_ACCESS_VLANS[1],
      allPorts: ISP_NOC_ACCESS_VLANS,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:aa:11:22:33:44',
      dstMac: 'ff:ff:ff:ff:ff:ff',
      ingressVlans: [100],
      simTimeMs: 0,
    });
    expect(bad.action).toBe('drop');

    // Broadcast on VLAN 200 (eth1) must NEVER leak to VLAN 100 (eth2) or VLAN 500 (eth3)
    const ok = evaluateL2SwitchFrame({
      inPort: ISP_NOC_ACCESS_VLANS[1],
      allPorts: ISP_NOC_ACCESS_VLANS,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:aa:11:22:33:44',
      dstMac: 'ff:ff:ff:ff:ff:ff',
      ingressVlans: [],
      simTimeMs: 0,
    });
    expect(ok.outPorts.map((p) => p.portId)).toEqual(['sfp1']);
  });

  it('enforces port isolation, storm control, and QinQ outer S-tag push/pop', () => {
    const tbl = new SwitchMacTable();
    const ports = [
      { portId: 'p1', mode: 'access' as const, pvid: 100, isolated: true, stormLimitFps: 10 },
      { portId: 'p2', mode: 'access' as const, pvid: 100, isolated: true },
      { portId: 'up', mode: 'trunk' as const, pvid: 1, allowedVlans: [100] },
      { portId: 'q1', mode: 'qinq-edge' as const, pvid: 700, sVlan: 700 },
      { portId: 'qup', mode: 'trunk' as const, pvid: 1, allowedVlans: [700] },
    ];
    const up = new Set(ports.map((p) => p.portId));

    // Port isolation prevents p1 -> p2 broadcast
    const iso = evaluateL2SwitchFrame({
      inPort: ports[0],
      allPorts: ports,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:01:01:01:01:01',
      dstMac: 'ff:ff:ff:ff:ff:ff',
      ingressVlans: [],
      simTimeMs: 0,
    });
    expect(iso.outPorts.map((p) => p.portId)).toEqual(['up']);

    // Storm control drops broadcast when over fps ceiling
    const storm = evaluateL2SwitchFrame({
      inPort: ports[0],
      allPorts: ports,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:01:01:01:01:01',
      dstMac: 'ff:ff:ff:ff:ff:ff',
      ingressVlans: [],
      simTimeMs: 0,
      recentStormFpsOnPort: 15,
    });
    expect(storm.action).toBe('drop');
    expect(storm.stormDropped).toBe(true);

    // QinQ pushes outer S-VLAN 700 on ingress C-VLAN 55
    const qinq = evaluateL2SwitchFrame({
      inPort: ports[3],
      allPorts: ports,
      upPortIds: up,
      macTable: tbl,
      srcMac: '02:55:55:55:55:55',
      dstMac: 'ff:ff:ff:ff:ff:ff',
      ingressVlans: [55],
      simTimeMs: 0,
    });
    expect(qinq.outPorts).toEqual([{ portId: 'qup', vlans: [700, 55], action: 'qinq-push' }]);
  });

  it('detects L2 loop in RSTP topology, blocks alternate port, and bumps topology changes', () => {
    const clean = computeStpTopology(ISP_NOC_STP_BRIDGES, ISP_NOC_STP_LINKS(false));
    expect(clean.rootBridgeId).toBe('noc-core');
    expect(clean.loopDetected).toBe(false);
    expect(clean.blockedPorts).toHaveLength(0);

    const looped = computeStpTopology(ISP_NOC_STP_BRIDGES, ISP_NOC_STP_LINKS(true), clean.topologyChanges);
    expect(looped.loopDetected).toBe(true);
    expect(looped.blockedPorts.length).toBeGreaterThanOrEqual(1);
    expect(looped.topologyChanges).toBe(clean.topologyChanges + 1);
  });

  it('handles LACP bonding, Hub collisions, and Repeater latency', () => {
    const bond = evaluateLacpBond(
      'bond0',
      [
        { portId: 'sfp1', adminUp: true, linkUp: true, key: 1, mode: 'active', partnerKey: 1, bundled: true },
        { portId: 'sfp2', adminUp: true, linkUp: true, key: 1, mode: 'active', partnerKey: 1, bundled: true },
        { portId: 'sfp3', adminUp: true, linkUp: false, key: 1, mode: 'active', partnerKey: 1, bundled: false },
      ],
      10,
      'passive',
      1,
    );
    expect(bond.up).toBe(true);
    expect(bond.aggregateGbps).toBe(20);
    expect(bond.bundledPorts).toEqual(['sfp1', 'sfp2']);

    const hub = evaluateHubForward({
      inPortId: 'p1',
      upPortIds: ['p1', 'p2', 'p3'],
      simultaneousTxCount: 2,
      prevCollisions: 0,
      prevBroadcasts: 0,
    });
    expect(hub.collisionOccurred).toBe(true);
    expect(hub.collisionCount).toBe(1);

    const rep = evaluateRepeater('p1', 'p1', 'p2', true, 0.05);
    expect(rep.regenerated).toBe(true);
    expect(rep.outPortId).toBe('p2');
    expect(rep.addedLatencyMs).toBe(0.05);
  });
});

describe('Phase SIM-2 — L3 Routing, OSPF, BGP, DHCP, NAT/CGNAT, Firewall & LB', () => {
  it('performs longest-prefix match, default route fallback, and ECMP selection', () => {
    const routes: RouteEntry[] = [
      { prefix: '0.0.0.0/0', nextHop: '103.84.200.1', outPortId: 'uplink', protocol: 'bgp', adminDistance: 20, metric: 0 },
      { prefix: '10.10.0.0/16', nextHop: '10.0.0.2', outPortId: 'eth1', protocol: 'ospf', adminDistance: 110, metric: 10 },
      { prefix: '10.10.5.0/24', nextHop: '10.0.1.2', outPortId: 'eth2', protocol: 'static', adminDistance: 1, metric: 5 },
      { prefix: '10.10.5.0/24', nextHop: '10.0.2.2', outPortId: 'eth3', protocol: 'static', adminDistance: 1, metric: 5 },
    ];
    const rEcmp0 = lookupL3Route({ dstIp: '10.10.5.42', routes, flowHash: 0 });
    const rEcmp1 = lookupL3Route({ dstIp: '10.10.5.42', routes, flowHash: 1 });
    expect(rEcmp0.ecmpCandidates).toHaveLength(2);
    expect(rEcmp0.route?.outPortId).toBe('eth2');
    expect(rEcmp1.route?.outPortId).toBe('eth3');

    const rDef = lookupL3Route({ dstIp: '8.8.8.8', routes });
    expect(rDef.route?.prefix).toBe('0.0.0.0/0');
  });

  it('transitions OSPF (Down->Init->2-Way->Full) and BGP (Idle->...->Established) + best path', () => {
    let o: OspfNeighbor = {
      routerId: '10.10.0.2',
      ip: '10.10.0.2',
      area: '0.0.0.0',
      state: 'Down',
      lastHelloMs: 0,
      advertisedPrefixes: ['100.64.10.0/24'],
    };
    o = stepOspfNeighbor(o, 'hello-rx', 1000).neighbor;
    expect(o.state).toBe('Init');
    o = stepOspfNeighbor(o, 'bidirectional-hello', 2000).neighbor;
    expect(o.state).toBe('2-Way');
    const full = stepOspfNeighbor(o, 'lsa-sync', 3000);
    expect(full.neighbor.state).toBe('Full');
    expect(full.installedRoutes[0].protocol).toBe('ospf');

    let peer: BgpPeer = {
      peerIp: '103.84.200.1',
      remoteAs: 58717,
      localAs: 139001,
      state: 'Idle',
      prefixesReceived: [],
      prefixesAdvertised: ['103.84.210.0/24'],
      keepaliveCount: 0,
    };
    peer = stepBgpPeer(peer, 'start');
    expect(peer.state).toBe('Connect');
    peer = stepBgpPeer(peer, 'tcp-open');
    expect(peer.state).toBe('OpenSent');
    peer = stepBgpPeer(peer, 'keepalive-rx');
    expect(peer.state).toBe('Established');

    const best = selectBgpBestPath([
      { prefix: '0.0.0.0/0', asPath: [58717, 174], localPref: 100, nextHop: '1.1.1.1' },
      { prefix: '0.0.0.0/0', asPath: [58717], localPref: 200, nextHop: '2.2.2.2' },
    ]);
    expect(best?.nextHop).toBe('2.2.2.2');
  });

  it('allocates DHCP server/relay leases, CGNAT port blocks, and tunnel MTU overhead', () => {
    const dhcp = new SimDhcpServer('192.168.50.10', '192.168.50.12');
    const l1 = dhcp.allocate('aa:bb:cc:00:00:01', 0, 'pc1');
    const l2 = relayDhcpRequest(dhcp, 'aa:bb:cc:00:00:02', '10.10.0.1', 0, 'pc2');
    expect(l1?.ip).toBe('192.168.50.10');
    expect(l2?.ip).toBe('192.168.50.11');
    expect(l2?.relayAgentIp).toBe('10.10.0.1');

    const nat = new NatEngine(512);
    nat.addRule({ id: 'cgnat', action: 'cgnat', srcCidr: '100.64.10.0/24', toAddress: '103.84.211.10', hits: 0 });
    const ct1 = nat.translate({ proto: 'tcp', srcIp: '100.64.10.2', srcPort: 50001, dstIp: '1.1.1.1', dstPort: 443, simTimeMs: 100 });
    const ct2 = nat.translate({ proto: 'tcp', srcIp: '100.64.10.3', srcPort: 50001, dstIp: '1.1.1.1', dstPort: 443, simTimeMs: 100 });
    expect(ct1.translatedSrc).toBe('103.84.211.10');
    expect(ct1.translatedSrcPort).not.toBe(ct2.translatedSrcPort);
    expect(nat.getCgnatBlocks()).toHaveLength(2);

    expect(describeTunnelOverhead({ id: 'gre1', kind: 'gre', localIp: '1.1.1.1', remoteIp: '2.2.2.2', mtu: 1500 }).effectiveMtu).toBe(1476);
    expect(describeTunnelOverhead({ id: 'eoip1', kind: 'eoip', tunnelId: 10, mtu: 1500 }).effectiveMtu).toBe(1458);
  });

  it('evaluates firewall isolation scenarios, IDS/IPS alerts, and load balancer fairness', () => {
    const { firewall } = buildIspNocPracticeLab(42);
    // Raw drop bogon
    const bogon = firewall.evaluate({ chain: 'forward', srcIp: '198.18.0.5', dstIp: '8.8.8.8' });
    expect(bogon.action).toBe('drop');
    expect(bogon.table).toBe('raw');

    // Customer -> Customer isolated
    const iso = firewall.evaluate({ chain: 'forward', srcIp: '100.64.10.2', dstIp: '172.16.50.10', connectionState: 'new' });
    expect(iso.action).toBe('drop');
    expect(iso.matchedRuleId).toBe('drop-cust-to-cust');

    // Subscriber -> NOC Management blocked on input chain
    const mgmt = firewall.evaluate({ chain: 'input', srcIp: '100.64.10.2', dstIp: '10.99.99.2' });
    expect(mgmt.action).toBe('drop');

    // Established connection fast-accepted
    const est = firewall.evaluate({ chain: 'forward', srcIp: '100.64.10.2', dstIp: '172.16.50.10', connectionState: 'established' });
    expect(est.action).toBe('accept');

    // Counters incremented
    expect(firewall.getRules().find((r) => r.id === 'drop-cust-to-cust')?.packets).toBe(1);

    // IDS/IPS
    expect(evaluateIdsIps({ mode: 'block', payloadKind: 'tcp-http', suspiciousSignature: 'SQLI-1' }).action).toBe('block');
    expect(evaluateIdsIps({ mode: 'inspect', payloadKind: 'tcp-http', suspiciousSignature: 'XSS-2' }).action).toBe('alert');

    // Load Balancer
    const backends: LoadBalancerBackend[] = [
      { id: 'b1', ip: '10.0.0.10', healthy: true, activeConnections: 5, totalAssigned: 5 },
      { id: 'b2', ip: '10.0.0.11', healthy: true, activeConnections: 1, totalAssigned: 1 },
      { id: 'b3', ip: '10.0.0.12', healthy: false, activeConnections: 0, totalAssigned: 0 },
    ];
    expect(selectLoadBalancerBackend(backends, 'least-connections', 0).backend?.id).toBe('b2');
    expect(selectLoadBalancerBackend(backends, 'round-robin', 0).backend?.id).toBe('b1');
    expect(selectLoadBalancerBackend(backends, 'round-robin', 1).backend?.id).toBe('b2');
  });
});

describe('Phase SIM-2 — ISP NOC Full Chain, BNG PPPoE & Rate-Limiting', () => {
  it('completes ping and traceroute across the entire ISP NOC chain (IIG -> NOC-CORE -> NTTN -> POP -> ACCESS -> CORP-DIA)', () => {
    const { sim } = buildIspNocPracticeLab(2026);
    const res = sim.runCommand('cust-dia', 'ping 103.84.200.1');
    expect(res.ok).toBe(true);
    sim.step(500);

    const trace = sim.getPacketTrace();
    const visited = new Set(trace.map((h) => h.deviceId));
    expect(visited.has('cust-dia')).toBe(true);
    expect(visited.has('acc-sw')).toBe(true);
    expect(visited.has('pop-bng')).toBe(true);
    expect(visited.has('nttn')).toBe(true);
    expect(visited.has('noc-core')).toBe(true);
    expect(visited.has('iig')).toBe(true);

    const hops = simulateTraceroute([
      { deviceId: 'pop-bng', ip: '103.84.210.9' },
      { deviceId: 'noc-core', ip: '10.10.0.1' },
      { deviceId: 'iig', ip: '103.84.200.1' },
    ]);
    expect(hops.map((h) => h.icmpType)).toEqual(['time-exceeded', 'time-exceeded', 'echo-reply']);
  });

  it('runs PPPoE discovery/auth (RADIUS accept/reject), PPTP session, accounting, and enforces token-bucket rate limits + PCQ fairness', () => {
    const { bng } = buildIspNocPracticeLab(2026);
    expect(ISP_NOC_PACKAGES.some((p) => p.monthlyBdt === 500 && p.downloadMbps === 10)).toBe(true);

    // Valid PPPoE Home 10 Mbps
    const ok = bng.connectPppoe({
      username: 'dhk-home-101',
      password: 'secret',
      callerMac: 'e0:67:b3:9a:1c:04',
      authMethod: 'chap',
      simTimeMs: 1000,
    });
    expect(ok.ok).toBe(true);
    expect(ok.stages).toEqual(['PADI', 'PADO', 'PADR', 'PADS', 'AUTH', 'ESTABLISHED']);
    expect(ok.session?.ip).toBe('100.64.10.2');
    expect(ok.radius?.result).toBe('Access-Accept');

    // Invalid password -> RADIUS reject + logout history
    const bad = bng.connectPppoe({
      username: 'dhk-pro-303',
      password: 'wrong',
      callerMac: 'e0:67:b3:9a:1c:99',
      simTimeMs: 1500,
    });
    expect(bad.ok).toBe(false);
    expect(bad.radius?.result).toBe('Access-Reject');

    // PPTP remote office session
    const pptp = bng.connectTunnelSubscriber({
      protocol: 'pptp',
      username: 'branch-pptp',
      password: 'vpnpass',
      callerMac: '48:fd:8e:12:67:aa',
      simTimeMs: 2000,
    });
    expect(pptp.ok).toBe(true);
    expect(pptp.session?.service).toBe('pptp');

    // Accounting + disconnect reason
    bng.recordAccounting('dhk-home-101', 150000, 50000, 60000);
    expect(bng.disconnect('dhk-home-101', 'user-request', 61000)).toBe(true);
    expect(bng.getLogoutHistory().some((l) => l.reason === 'user-request')).toBe(true);

    // Rate-limit token bucket caps 45 Mbps request down to ~10 Mbps
    const q = runQueueThroughputTest(10, 45, 2);
    expect(q.cappedByQueue).toBe(true);
    expect(q.achievedMbps).toBeLessThanOrEqual(10.5);
    expect(q.droppedPct).toBeGreaterThan(50);

    // PCQ fairness splits 100 Mbps evenly across 4 flows
    expect(evaluatePcqFairShare(100, 4).perFlowMbps).toBe(25);

    // Unsupported features explicitly declared
    expect(NOT_SIMULATED_FEATURES.every((f) => f.status === 'not simulated')).toBe(true);
  });
});

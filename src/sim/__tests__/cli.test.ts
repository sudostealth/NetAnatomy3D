import { describe, expect, it } from 'vitest';
import {
  CLI_COMMAND_CATALOG,
  CliSession,
  POP_RTR_SOLUTION_SCRIPT,
  createInitialCliState,
  diffConfigs,
} from '../cli';

describe('Phase SIM-4 — Grammar-Based Per-Vendor CLI Terminals', () => {
  it('builds complete POP-RTR PPPoE + VLAN config from script and verifies via /ping', () => {
    const sess = new CliSession(createInitialCliState({ vendor: 'routeros', hostname: 'FRESH' }));
    for (const cmd of POP_RTR_SOLUTION_SCRIPT) {
      const res = sess.execute(cmd);
      expect(res.ok, `Expected OK for: ${cmd} -> ${res.lines.join(' ')}`).toBe(true);
    }

    expect(sess.state.hostname).toBe('POP-RTR');
    expect(sess.state.vlans.some((v) => v.id === 100)).toBe(true);
    expect(sess.state.vlans.some((v) => v.id === 200)).toBe(true);
    expect(sess.state.bridgePorts.some((bp) => bp.iface === 'vlan100-pppoe')).toBe(true);
    expect(sess.state.pppProfiles.some((p) => p.name === 'home-10m' && p.rateLimit === '10M/10M')).toBe(true);
    expect(sess.state.firewallRules.some((r) => r.table === 'nat' && r.action === 'masquerade')).toBe(true);

    // Dial PPPoE subscriber and verify active session + ping reachability
    expect(sess.dialPppoe('dhk-home-101', 'secret', 'E0:67:B3:9A:1C:04')).toBe(true);
    const activeOut = sess.execute('/ppp active print').lines.join('\n');
    expect(activeOut).toContain('dhk-home-101');
    expect(activeOut).toContain('100.64.10.2');

    // Ping subscriber, local VLAN 200 peer, and upstream default gateway
    expect(sess.execute('/ping 100.64.10.2 count=2').ok).toBe(true);
    expect(sess.execute('/ping 103.84.210.10 count=2').ok).toBe(true);
    const upPing = sess.execute('/ping 8.8.8.8 count=2');
    expect(upPing.ok).toBe(true);
    expect(upPing.lines.some((l) => l.includes('packet-loss=0%'))).toBe(true);

    // Traceroute & torch
    expect(sess.execute('/tool traceroute 8.8.8.8').ok).toBe(true);
    expect(sess.execute('/tool torch interface=vlan100-pppoe').ok).toBe(true);
  });

  it('supports RouterOS contextual menus, abbreviations, Safe Mode rollback, and /export diff/import', () => {
    const sess = new CliSession(createInitialCliState({ vendor: 'routeros' }));
    const baseline = sess.exportConfig();

    // Enter Safe Mode, make changes, verify rollback restores snapshot
    expect(sess.toggleSafeMode().ok).toBe(true);
    expect(sess.safeModeActive).toBe(true);
    sess.execute('/ip addr add address=192.168.77.1/24 interface=ether1');
    expect(sess.state.ipAddresses.some((a) => a.address === '192.168.77.1/24')).toBe(true);

    const rolled = sess.rollbackSafeMode();
    expect(rolled.ok).toBe(true);
    expect(sess.safeModeActive).toBe(false);
    expect(sess.state.ipAddresses.some((a) => a.address === '192.168.77.1/24')).toBe(false);

    // Menu navigation & abbreviation
    sess.execute('/ip');
    expect(sess.getPrompt()).toContain('/ip');
    expect(sess.execute('addr print').ok).toBe(true);
    sess.execute('/');

    // Export, diff, and import round-trip
    sess.execute('/interface eoip add name=eoip-hq remote-address=103.84.200.1 tunnel-id=42');
    const modified = sess.exportConfig();
    const diff = diffConfigs(baseline, modified);
    expect(diff.some((d) => d.kind === 'added' && d.text.includes('eoip-hq'))).toBe(true);

    const fresh = new CliSession(createInitialCliState({ vendor: 'routeros' }));
    fresh.importConfig(modified);
    expect(fresh.state.interfaces.some((i) => i.name === 'eoip-hq')).toBe(true);
  });

  it('supports BDCOM/VSOL OLT CLI mutations reflected in show outputs', () => {
    const sess = new CliSession(createInitialCliState({ vendor: 'olt' }));
    expect(sess.execute('show gpon active-onu').lines.join('\n')).toContain('1/1');
    expect(sess.execute('show gpon inactive-onu').lines.join('\n')).toContain('1/3');
    expect(sess.execute('show gpon optical-transceiver-diagnosis').lines.join('\n')).toContain('-19.2');

    // Register, bind VLAN, rate-limit, then deregister
    expect(sess.execute('onu registration 1/3 CDAT0003E5F6').ok).toBe(true);
    expect(sess.execute('onu bind 1/3 200').ok).toBe(true);
    expect(sess.execute('onu rate-limit 1/3 50').ok).toBe(true);
    const active = sess.execute('show gpon active-onu').lines.join('\n');
    expect(active).toContain('1/3');
    expect(active).toContain('200');
    expect(active).toContain('50');

    expect(sess.execute('onu deregister 1/3').ok).toBe(true);
    expect(sess.execute('show gpon inactive-onu').lines.join('\n')).toContain('1/3');
    expect(sess.execute('show mac address-table').ok).toBe(true);
    expect(sess.execute('show logging').ok).toBe(true);
  });

  it('supports Cisco IOS config modes and Huawei VRP commands', () => {
    const ios = new CliSession(createInitialCliState({ vendor: 'cisco' }));
    expect(ios.execute('conf t').prompt).toContain('(config)#');
    expect(ios.execute('vlan 300').prompt).toContain('(config-vlan)#');
    ios.execute('name CORP');
    ios.execute('exit');
    expect(ios.execute('int Gi0/2').prompt).toContain('(config-if)#');
    ios.execute('switchport access vlan 300');
    ios.execute('exit');
    ios.execute('ip route 0.0.0.0/0 0.0.0.0 10.10.0.1');
    ios.execute('router ospf 1');
    ios.execute('network 10.10.0.0 0.0.0.3 area 0');
    ios.execute('end');

    expect(ios.execute('show vlan').lines.join('\n')).toContain('300');
    expect(ios.execute('show interface status').lines.join('\n')).toContain('Gi0/2');
    expect(ios.execute('show ip interface brief').ok).toBe(true);
    expect(ios.execute('show ip route').lines.join('\n')).toContain('10.10.0.1');
    expect(ios.execute('show running-config').lines.join('\n')).toContain('vlan 300');

    const vrp = new CliSession(createInitialCliState({ vendor: 'huawei' }));
    expect(vrp.execute('system-view').prompt).toBe('[HUAWEI-POP] ');
    expect(vrp.execute('vlan batch 100 200 300').ok).toBe(true);
    vrp.execute('quit');
    expect(vrp.execute('display interface brief').ok).toBe(true);
    expect(vrp.execute('display ip routing-table').ok).toBe(true);
    expect(vrp.execute('display ont info 0 all').lines.join('\n')).toContain('VSOL0001A1B2');
  });

  it('returns clear "not simulated on this lab" errors and powers Tab/? help from catalog', () => {
    const sess = new CliSession(createInitialCliState({ vendor: 'routeros' }));
    const unknown = sess.execute('/mpls traffic-eng print');
    expect(unknown.ok).toBe(false);
    expect(unknown.notSimulated).toBe(true);
    expect(unknown.lines[0]).toContain('not simulated on this lab');

    expect(sess.complete('/ip a').length).toBeGreaterThanOrEqual(1);
    expect(sess.help('pppoe').length).toBeGreaterThanOrEqual(1);
    expect(CLI_COMMAND_CATALOG.length).toBeGreaterThan(35);
  });
});

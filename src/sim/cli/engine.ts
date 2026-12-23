import { ipInCidr, ipToInt } from '../network/l3';
import { getDocsForVendor } from './catalog';
import type {
  CliDeviceState,
  CliDiffLine,
  CliExecResult,
  CliMode,
  CliVendor,
} from './types';

function cloneState(s: CliDeviceState): CliDeviceState {
  return JSON.parse(JSON.stringify(s)) as CliDeviceState;
}

/** Tokenizer supporting quoted values and key=value pairs without regex hacks */
export function tokenizeCli(input: string): string[] {
  const tokens: string[] = [];
  let cur = '';
  let quote: string | null = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ' ' || ch === '\t') {
      if (cur.length > 0) {
        tokens.push(cur);
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur.length > 0) tokens.push(cur);
  return tokens;
}

/** Parse key=value arguments into a lowercase-keyed map */
function parseKvArgs(tokens: string[]): { kv: Record<string, string>; positional: string[] } {
  const kv: Record<string, string> = {};
  const positional: string[] = [];
  for (const t of tokens) {
    const eq = t.indexOf('=');
    if (eq > 0) {
      kv[t.slice(0, eq).toLowerCase()] = t.slice(eq + 1);
    } else {
      positional.push(t);
    }
  }
  return { kv, positional };
}

/** Match an input token against a canonical command token via prefix abbreviation */
function tokenMatches(inputTok: string, canonical: string): boolean {
  const lowIn = inputTok.toLowerCase();
  const lowCan = canonical.toLowerCase();
  return lowCan === lowIn || lowCan.startsWith(lowIn);
}

/** Compute simple line-by-line diff between two config exports */
export function diffConfigs(beforeText: string, afterText: string): CliDiffLine[] {
  const a = beforeText.split('\n');
  const b = afterText.split('\n');
  const aSet = new Set(a);
  const bSet = new Set(b);
  const out: CliDiffLine[] = [];
  for (const line of a) {
    if (!bSet.has(line)) out.push({ kind: 'removed', text: line });
  }
  for (const line of b) {
    if (!aSet.has(line)) out.push({ kind: 'added', text: line });
    else out.push({ kind: 'same', text: line });
  }
  return out;
}

export function createInitialCliState(params: {
  hostname?: string;
  vendor: CliVendor;
  model?: string;
}): CliDeviceState {
  const vendor = params.vendor;
  const hostname =
    params.hostname ??
    (vendor === 'routeros'
      ? 'POP-RTR'
      : vendor === 'olt'
        ? 'BDCOM-OLT'
        : vendor === 'cisco'
          ? 'SW-CORE'
          : 'HUAWEI-POP');
  const model =
    params.model ??
    (vendor === 'routeros'
      ? 'CCR2116-12G-4S+'
      : vendor === 'olt'
        ? 'GP3600-08'
        : vendor === 'cisco'
          ? 'Catalyst 2960-X'
          : 'MA5608T');

  return {
    hostname,
    vendor,
    model,
    version:
      vendor === 'routeros'
        ? '7.15.3 (stable)'
        : vendor === 'olt'
          ? 'OLT-OS 10.1.0F'
          : vendor === 'cisco'
            ? 'IOS 15.2(7)E'
            : 'VRP V800R018',
    uptime: '4d12h18m',
    cpuLoadPct: 7,
    freeMemoryMb: 15240,
    totalMemoryMb: 16384,
    boardTempC: 44,
    interfaces: [
      { name: 'sfp-sfpplus1', type: 'sfp', adminUp: true, linkUp: true, speed: '10G', rxPackets: 1240, txPackets: 980, rxBytes: 184200, txBytes: 141900 },
      { name: 'ether1', type: 'ether', adminUp: true, linkUp: true, speed: '1G', rxPackets: 840, txPackets: 620, rxBytes: 98200, txBytes: 76400 },
      { name: 'ether2', type: 'ether', adminUp: true, linkUp: true, speed: '1G', rxPackets: 510, txPackets: 430, rxBytes: 64100, txBytes: 51200 },
      { name: 'Gi0/1', type: 'ether', adminUp: true, linkUp: true, speed: '1G', switchportMode: 'trunk', trunkAllowedVlans: [100, 200], rxPackets: 920, txPackets: 880, rxBytes: 112000, txBytes: 101000 },
      { name: 'Gi0/2', type: 'ether', adminUp: true, linkUp: true, speed: '1G', switchportMode: 'access', accessVlan: 100, rxPackets: 320, txPackets: 290, rxBytes: 38000, txBytes: 33000 },
      { name: 'gpon0/1', type: 'pon', adminUp: true, linkUp: true, speed: '2.5G/1.25G', rxPackets: 4100, txPackets: 6200, rxBytes: 512000, txBytes: 820000 },
    ],
    bridgePorts: [],
    ipAddresses: [{ id: 1, address: '10.10.0.2/30', iface: 'sfp-sfpplus1' }],
    routes: [
      { id: 1, dst: '10.10.0.0/30', gateway: 'sfp-sfpplus1', distance: 0, protocol: 'connected' },
    ],
    vlans: [{ id: 1, name: 'default' }],
    firewallRules: [],
    addressLists: [],
    pppProfiles: [],
    pppSecrets: [],
    pppActive: [],
    queues: [],
    ipPools: [],
    dhcpServers: [],
    ospfNetworks: [],
    bgpPeers: [],
    onus: [
      { id: '1/1', serialOrMac: 'VSOL0001A1B2', ponPort: 'gpon0/1', state: 'working', rxDbm: -19.2, txDbm: 2.3, tempC: 41, voltageV: 3.3, vlan: 100, rateLimitMbps: 20, bound: true },
      { id: '1/2', serialOrMac: 'BDCM0002C3D4', ponPort: 'gpon0/1', state: 'LOS', rxDbm: -38.4, txDbm: 0, tempC: 39, voltageV: 3.28, vlan: 100, rateLimitMbps: 10, bound: true },
      { id: '1/3', serialOrMac: 'CDAT0003E5F6', ponPort: 'gpon0/1', state: 'auto-find', rxDbm: -21.5, txDbm: 2.1, tempC: 40, voltageV: 3.31, bound: false },
    ],
    macTable: [
      { mac: 'e0:67:b3:9a:1c:04', vlan: 100, port: 'gpon0/1', type: 'dynamic' },
      { mac: '74:9d:79:4b:22:d1', vlan: 200, port: 'sfp-sfpplus1', type: 'dynamic' },
    ],
    logs: [
      { time: '00:00:01', severity: 'info', topic: 'system', message: `${hostname} (${model}) booted successfully` },
      { time: '00:00:04', severity: 'info', topic: 'interface', message: 'sfp-sfpplus1 link up (10G full)' },
    ],
    nextId: 2,
  };
}

/** Built-in POP-RTR lab solution script (ISP NOC practice lab) */
export const POP_RTR_SOLUTION_SCRIPT: string[] = [
  '/system identity set name=POP-RTR',
  '/interface bridge add name=br-pppoe',
  '/interface vlan add name=vlan100-pppoe vlan-id=100 interface=sfp-sfpplus1',
  '/interface vlan add name=vlan200-dia vlan-id=200 interface=sfp-sfpplus1',
  '/interface bridge port add bridge=br-pppoe interface=vlan100-pppoe pvid=100',
  '/ip address add address=100.64.10.1/24 interface=br-pppoe',
  '/ip address add address=103.84.210.9/30 interface=vlan200-dia',
  '/ip route add dst-address=0.0.0.0/0 gateway=10.10.0.1',
  '/ip pool add name=pppoe-pool ranges=100.64.10.2-100.64.10.254',
  '/ppp profile add name=home-10m local-address=100.64.10.1 remote-address=pppoe-pool rate-limit=10M/10M',
  '/ppp secret add name=dhk-home-101 password=secret service=pppoe profile=home-10m',
  '/ip firewall address-list add list=SUBSCRIBERS address=100.64.10.0/24',
  '/ip firewall nat add chain=srcnat action=masquerade src-address=100.64.10.0/24',
  '/ip firewall filter add chain=forward action=drop src-address-list=SUBSCRIBERS dst-address-list=SUBSCRIBERS comment="Isolate subscribers"',
  '/queue simple add name=q-dia target=103.84.210.10/32 max-limit=100M/100M',
  '/routing ospf network add network=10.10.0.0/30 area=0.0.0.0',
];

function nowTimeStamp(state: CliDeviceState): string {
  const s = state.logs.length + 1;
  return `00:00:${String(s % 60).padStart(2, '0')}`;
}

export class CliSession {
  state: CliDeviceState;
  private baseline: CliDeviceState;
  private safeModeSnapshot: CliDeviceState | null = null;
  private routerOsMenu = '';
  private mode: CliMode = 'root';
  private activeIface: string | null = null;
  private activeVlan: number | null = null;
  private activeOspf = false;

  constructor(initial: CliDeviceState) {
    this.state = cloneState(initial);
    this.baseline = cloneState(initial);
  }

  get safeModeActive(): boolean {
    return this.safeModeSnapshot !== null;
  }

  getPrompt(): string {
    if (this.state.vendor === 'routeros') {
      const safe = this.safeModeActive ? '<SAFE> ' : '';
      const menu = this.routerOsMenu ? ` ${this.routerOsMenu}` : '';
      return `${safe}[admin@${this.state.hostname}]${menu}> `;
    }
    if (this.state.vendor === 'olt') return `${this.state.hostname}# `;
    if (this.state.vendor === 'cisco') {
      const suffix =
        this.mode === 'global-config'
          ? '(config)#'
          : this.mode === 'config-if'
            ? '(config-if)#'
            : this.mode === 'config-vlan'
              ? '(config-vlan)#'
              : this.mode === 'config-router'
                ? '(config-router)#'
                : '#';
      return `${this.state.hostname}${suffix} `;
    }
    return this.mode === 'vrp-system' ? `[${this.state.hostname}] ` : `<${this.state.hostname}> `;
  }

  private log(severity: 'info' | 'warning' | 'error', topic: string, message: string): void {
    this.state.logs.push({ time: nowTimeStamp(this.state), severity, topic, message });
    if (this.state.logs.length > 200) this.state.logs.shift();
  }

  /** Toggle RouterOS Safe Mode (Ctrl+X). Committing keeps changes; rollback restores snapshot. */
  toggleSafeMode(): CliExecResult {
    if (this.state.vendor !== 'routeros') {
      return { ok: false, lines: ['Safe Mode is only available on MikroTik RouterOS.'], prompt: this.getPrompt(), mutated: false };
    }
    if (!this.safeModeSnapshot) {
      this.safeModeSnapshot = cloneState(this.state);
      this.log('info', 'system', 'Safe Mode taken');
      return { ok: true, lines: ['[Safe Mode taken — Ctrl+X to commit, reboot/rollback reverts changes]'], prompt: this.getPrompt(), mutated: false };
    }
    this.safeModeSnapshot = null;
    this.log('info', 'system', 'Safe Mode released (changes committed)');
    return { ok: true, lines: ['[Safe Mode released — changes committed]'], prompt: this.getPrompt(), mutated: false };
  }

  rollbackSafeMode(): CliExecResult {
    if (!this.safeModeSnapshot) {
      return { ok: false, lines: ['Safe Mode is not active.'], prompt: this.getPrompt(), mutated: false };
    }
    this.state = cloneState(this.safeModeSnapshot);
    this.safeModeSnapshot = null;
    this.log('warning', 'system', 'Safe Mode rolled back uncommitted changes');
    return { ok: true, lines: ['[Safe Mode rolled back to pre-session snapshot]'], prompt: this.getPrompt(), mutated: true };
  }

  resetDevice(): CliExecResult {
    this.state = cloneState(this.baseline);
    this.safeModeSnapshot = null;
    this.routerOsMenu = '';
    this.mode = 'root';
    this.activeIface = null;
    this.activeVlan = null;
    return { ok: true, lines: ['Device reset to baseline state.'], prompt: this.getPrompt(), mutated: true };
  }

  loadLabSolution(): CliExecResult {
    const out: string[] = [];
    if (this.state.vendor === 'routeros') {
      for (const cmd of POP_RTR_SOLUTION_SCRIPT) {
        const res = this.execute(cmd);
        out.push(`> ${cmd}`, ...res.lines);
      }
      // Simulate 1 active PPPoE subscriber dialed in
      this.dialPppoe('dhk-home-101', 'secret', 'E0:67:B3:9A:1C:04');
      out.push('Loaded POP-RTR lab solution with active PPPoE session dhk-home-101.');
    } else if (this.state.vendor === 'olt') {
      out.push(...this.execute('onu registration 1/3 CDAT0003E5F6').lines);
      out.push(...this.execute('onu bind 1/3 100').lines);
      out.push(...this.execute('onu rate-limit 1/3 50').lines);
    } else if (this.state.vendor === 'cisco') {
      for (const c of ['conf t', 'vlan 100', 'exit', 'vlan 200', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.10.0.1', 'end']) {
        out.push(...this.execute(c).lines);
      }
    } else {
      out.push(...this.execute('vlan batch 100 200 300').lines);
    }
    return { ok: true, lines: out, prompt: this.getPrompt(), mutated: true };
  }

  dialPppoe(username: string, password: string, callerId: string): boolean {
    const secret = this.state.pppSecrets.find((s) => s.name === username && !s.disabled);
    if (!secret || secret.password !== password) {
      this.log('warning', 'pppoe', `auth failed for ${username}`);
      return false;
    }
    const profile = this.state.pppProfiles.find((p) => p.name === secret.profile);
    const pool = profile ? this.state.ipPools.find((pl) => pl.name === profile.remoteAddress) : undefined;
    const baseIp = pool?.ranges.split('-')[0] ?? `100.64.10.${this.state.pppActive.length + 2}`;
    this.state.pppActive.push({
      id: this.state.nextId++,
      name: username,
      service: secret.service === 'any' ? 'pppoe' : secret.service,
      callerId,
      address: baseIp,
      profile: secret.profile,
      uptime: '00:00:12',
    });
    this.log('info', 'pppoe', `${username} connected (${baseIp}, profile=${secret.profile})`);
    return true;
  }

  /** Context-aware Tab completion using the single-source-of-truth catalog */
  complete(partial: string): string[] {
    const trimmed = partial.trimStart();
    const docs = getDocsForVendor(this.state.vendor);
    const matches = docs
      .map((d) => d.tokens.join(' '))
      .filter((cmd) => cmd.toLowerCase().startsWith(trimmed.toLowerCase()));
    return [...new Set(matches)].slice(0, 8);
  }

  /** Context '?' help lines */
  help(partial = ''): string[] {
    const trimmed = partial.trim().toLowerCase();
    const docs = getDocsForVendor(this.state.vendor).filter(
      (d) => !trimmed || d.syntax.toLowerCase().includes(trimmed) || d.tokens.join(' ').toLowerCase().startsWith(trimmed),
    );
    if (docs.length === 0) return ['No matching commands in catalog.'];
    return docs.map((d) => `${d.syntax.padEnd(54)} ${d.summary}`);
  }

  /** Export running configuration as executable vendor script */
  exportConfig(): string {
    const s = this.state;
    if (s.vendor === 'routeros') {
      const lines = [
        `# RouterOS ${s.version} running export`,
        `/system identity set name=${s.hostname}`,
      ];
      for (const iface of s.interfaces) {
        if (iface.type === 'bridge') lines.push(`/interface bridge add name=${iface.name}`);
        if (iface.type === 'vlan') lines.push(`/interface vlan add name=${iface.name} vlan-id=${iface.vlanId} interface=${iface.parent}`);
        if (iface.type === 'eoip') lines.push(`/interface eoip add name=${iface.name} remote-address=${iface.remoteAddress} tunnel-id=${iface.tunnelId}`);
      }
      for (const bp of s.bridgePorts) {
        lines.push(`/interface bridge port add bridge=${bp.bridge} interface=${bp.iface} pvid=${bp.pvid}`);
      }
      for (const ip of s.ipAddresses) {
        lines.push(`/ip address add address=${ip.address} interface=${ip.iface}`);
      }
      for (const r of s.routes) {
        if (r.protocol === 'static') lines.push(`/ip route add dst-address=${r.dst} gateway=${r.gateway} distance=${r.distance}`);
      }
      for (const p of s.ipPools) {
        lines.push(`/ip pool add name=${p.name} ranges=${p.ranges}`);
      }
      for (const d of s.dhcpServers) {
        lines.push(`/ip dhcp-server add name=${d.name} interface=${d.iface} address-pool=${d.pool}`);
      }
      for (const al of s.addressLists) {
        lines.push(`/ip firewall address-list add list=${al.list} address=${al.address}`);
      }
      for (const fw of s.firewallRules) {
        const parts = [`/ip firewall ${fw.table} add chain=${fw.chain} action=${fw.action}`];
        if (fw.srcAddress) parts.push(`src-address=${fw.srcAddress}`);
        if (fw.dstAddress) parts.push(`dst-address=${fw.dstAddress}`);
        if (fw.srcAddressList) parts.push(`src-address-list=${fw.srcAddressList}`);
        if (fw.dstAddressList) parts.push(`dst-address-list=${fw.dstAddressList}`);
        if (fw.comment) parts.push(`comment="${fw.comment}"`);
        lines.push(parts.join(' '));
      }
      for (const pp of s.pppProfiles) {
        lines.push(`/ppp profile add name=${pp.name} local-address=${pp.localAddress} remote-address=${pp.remoteAddress} rate-limit=${pp.rateLimit}`);
      }
      for (const ps of s.pppSecrets) {
        lines.push(`/ppp secret add name=${ps.name} password=${ps.password} service=${ps.service} profile=${ps.profile}`);
      }
      for (const q of s.queues) {
        lines.push(`/queue simple add name=${q.name} target=${q.target} max-limit=${q.maxLimit}`);
      }
      for (const o of s.ospfNetworks) {
        lines.push(`/routing ospf network add network=${o.network} area=${o.area}`);
      }
      for (const b of s.bgpPeers) {
        lines.push(`/routing bgp peer add name=${b.name} remote-address=${b.remoteAddress} remote-as=${b.remoteAs}`);
      }
      return lines.join('\n');
    }
    if (s.vendor === 'cisco') {
      const lines = [`! Cisco IOS ${s.version}`, `hostname ${s.hostname}`];
      for (const v of s.vlans) if (v.id !== 1) lines.push(`vlan ${v.id}`);
      for (const r of s.routes) if (r.protocol === 'static') lines.push(`ip route ${r.dst} ${r.gateway}`);
      return lines.join('\n');
    }
    if (s.vendor === 'huawei') {
      const lines = [`# Huawei VRP ${s.version}`, `sysname ${s.hostname}`];
      if (s.vlans.length > 1) lines.push(`vlan batch ${s.vlans.filter((v) => v.id !== 1).map((v) => v.id).join(' ')}`);
      return lines.join('\n');
    }
    return s.onus.map((o) => `onu registration ${o.id} ${o.serialOrMac}`).join('\n');
  }

  /** Import/restore configuration text by executing non-comment lines */
  importConfig(script: string): CliExecResult {
    const lines = script.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('!'));
    const out: string[] = [];
    for (const cmd of lines) {
      const r = this.execute(cmd);
      if (!r.ok) out.push(`ERR (${cmd}): ${r.lines.join(' ')}`);
    }
    out.push(`Imported ${lines.length} configuration line(s).`);
    return { ok: true, lines: out, prompt: this.getPrompt(), mutated: true };
  }

  execute(rawInput: string): CliExecResult {
    const input = rawInput.trim();
    if (!input) return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    if (input === 'clear' || input === 'cls') {
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false, clearScreen: true };
    }
    if (input === '?' || input.endsWith(' ?')) {
      return { ok: true, lines: this.help(input.replace('?', '')), prompt: this.getPrompt(), mutated: false };
    }

    if (this.state.vendor === 'routeros') return this.execRouterOs(input);
    if (this.state.vendor === 'olt') return this.execOlt(input);
    if (this.state.vendor === 'cisco') return this.execCisco(input);
    return this.execHuawei(input);
  }

  private isIpReachable(dst: string): { ok: boolean; via: string; hopCount: number } {
    if (ipToInt(dst) === -1) return { ok: false, via: 'invalid ip', hopCount: 0 };
    const matchedIp = this.state.ipAddresses.find((a) => ipInCidr(dst, a.address));
    if (matchedIp) return { ok: true, via: matchedIp.iface, hopCount: 1 };
    const matchedPpp = this.state.pppActive.find((p) => p.address === dst);
    if (matchedPpp) return { ok: true, via: `pppoe-${matchedPpp.name}`, hopCount: 1 };
    const matchedRoute = this.state.routes.find((r) => ipInCidr(dst, r.dst));
    if (matchedRoute) return { ok: true, via: matchedRoute.gateway, hopCount: matchedRoute.dst === '0.0.0.0/0' ? 3 : 2 };
    return { ok: false, via: 'no route to host', hopCount: 0 };
  }

  private execRouterOs(input: string): CliExecResult {
    // Handle contextual menu prefixing
    let cmd = input;
    if (cmd === '..') {
      const parts = this.routerOsMenu.split('/').filter(Boolean);
      parts.pop();
      this.routerOsMenu = parts.length ? '/' + parts.join('/') : '';
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    }
    if (cmd === '/') {
      this.routerOsMenu = '';
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    }
    if (!cmd.startsWith('/') && this.routerOsMenu) {
      cmd = `${this.routerOsMenu} ${cmd}`;
    }

    const toks = tokenizeCli(cmd);
    const t0 = toks[0]?.toLowerCase() ?? '';
    const t1 = toks[1]?.toLowerCase() ?? '';
    const t2 = toks[2]?.toLowerCase() ?? '';
    const t3 = toks[3]?.toLowerCase() ?? '';

    // Standalone menu navigation
    const knownMenus = ['/ip', '/ip address', '/ip route', '/ip pool', '/interface', '/interface bridge', '/interface vlan', '/ppp', '/queue', '/routing', '/system'];
    const joinedLow = toks.map((t) => t.toLowerCase()).join(' ');
    if (knownMenus.includes(joinedLow)) {
      this.routerOsMenu = joinedLow;
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    }

    // /export
    if (tokenMatches(t0, '/export')) {
      return { ok: true, lines: this.exportConfig().split('\n'), prompt: this.getPrompt(), mutated: false };
    }

    // /log print
    if (tokenMatches(t0, '/log') && tokenMatches(t1, 'print')) {
      return {
        ok: true,
        lines: this.state.logs.map((l) => `${l.time} ${l.severity} ${l.topic}: ${l.message}`),
        prompt: this.getPrompt(),
        mutated: false,
      };
    }

    // /ping <ip>
    if (tokenMatches(t0, '/ping')) {
      const { kv, positional } = parseKvArgs(toks.slice(1));
      const dst = positional[0] ?? kv.address ?? '';
      const count = Math.min(5, Math.max(1, Number(kv.count ?? 3)));
      const reach = this.isIpReachable(dst);
      if (!reach.ok) {
        return { ok: false, lines: [`PING ${dst}: timeout (${reach.via})`], prompt: this.getPrompt(), mutated: false };
      }
      const lines = Array.from({ length: count }, (_, i) => `${i}  ${dst.padEnd(15)} 56  ${64 - reach.hopCount}  ${reach.hopCount * 1.2}ms  echo-reply via ${reach.via}`);
      lines.push(`sent=${count} received=${count} packet-loss=0%`);
      return { ok: true, lines, prompt: this.getPrompt(), mutated: false };
    }

    // /tool traceroute | torch
    if (tokenMatches(t0, '/tool') && tokenMatches(t1, 'traceroute')) {
      const dst = toks[2] ?? '';
      const reach = this.isIpReachable(dst);
      if (!reach.ok) return { ok: false, lines: [`traceroute ${dst}: unreachable`], prompt: this.getPrompt(), mutated: false };
      const lines = [
        `1  ${reach.via.padEnd(15)} 1.1ms`,
        ...(reach.hopCount >= 2 ? [`2  ${dst.padEnd(15)} 2.8ms`] : []),
      ];
      return { ok: true, lines, prompt: this.getPrompt(), mutated: false };
    }
    if (tokenMatches(t0, '/tool') && tokenMatches(t1, 'torch')) {
      const { kv } = parseKvArgs(toks.slice(2));
      const iface = kv.interface ?? 'sfp-sfpplus1';
      return {
        ok: true,
        lines: [
          `Torch on ${iface} (simplified snapshot):`,
          'SRC              DST              PROTO   TX/RX',
          '100.64.10.2      1.1.1.1          udp/53  128kbps/192kbps',
          '103.84.210.10    103.84.200.1     tcp/443 18.4Mbps/42.1Mbps',
        ],
        prompt: this.getPrompt(),
        mutated: false,
      };
    }

    // /system resource|identity|reboot
    if (tokenMatches(t0, '/system')) {
      if (tokenMatches(t1, 'resource') && tokenMatches(t2, 'print')) {
        const s = this.state;
        return {
          ok: true,
          lines: [
            `uptime: ${s.uptime}`,
            `version: ${s.version}`,
            `cpu-load: ${s.cpuLoadPct}%`,
            `free-memory: ${s.freeMemoryMb}MiB / ${s.totalMemoryMb}MiB`,
            `board-temperature: ${s.boardTempC}C`,
            `model: ${s.model}`,
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'identity') && tokenMatches(t2, 'set')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name) return { ok: false, lines: ['Expected name=<hostname>'], prompt: this.getPrompt(), mutated: false };
        this.state.hostname = kv.name;
        this.log('info', 'system', `identity changed to ${kv.name}`);
        return { ok: true, lines: [`identity changed to ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'reboot')) {
        if (this.safeModeActive) return { ...this.rollbackSafeMode(), rebooted: true };
        this.state.uptime = '0s';
        this.log('warning', 'system', 'router rebooted via CLI');
        return { ok: true, lines: ['System rebooted (uptime reset to 0s).'], prompt: this.getPrompt(), mutated: true, rebooted: true };
      }
    }

    // /interface ...
    if (tokenMatches(t0, '/interface')) {
      if (tokenMatches(t1, 'print')) {
        return {
          ok: true,
          lines: [
            '#   NAME              TYPE     STATE   SPEED',
            ...this.state.interfaces.map(
              (i, idx) => `${String(idx).padEnd(3)} ${i.name.padEnd(17)} ${i.type.padEnd(8)} ${(i.linkUp ? 'UP' : 'DOWN').padEnd(7)} ${i.speed}`,
            ),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'bridge') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name) return { ok: false, lines: ['Expected name=<bridge>'], prompt: this.getPrompt(), mutated: false };
        this.state.interfaces.push({ name: kv.name, type: 'bridge', adminUp: true, linkUp: true, speed: '-', rxPackets: 0, txPackets: 0, rxBytes: 0, txBytes: 0 });
        this.log('info', 'bridge', `created bridge ${kv.name}`);
        return { ok: true, lines: [`added bridge ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'bridge') && tokenMatches(t2, 'port') && tokenMatches(t3, 'add')) {
        const { kv } = parseKvArgs(toks.slice(4));
        if (!kv.bridge || !kv.interface) return { ok: false, lines: ['Expected bridge=<br> interface=<if>'], prompt: this.getPrompt(), mutated: false };
        this.state.bridgePorts.push({ id: this.state.nextId++, bridge: kv.bridge, iface: kv.interface, pvid: Number(kv.pvid ?? 1) });
        this.log('info', 'bridge', `port ${kv.interface} joined ${kv.bridge} (pvid=${kv.pvid ?? 1})`);
        return { ok: true, lines: [`added bridge port ${kv.interface} -> ${kv.bridge}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'vlan') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        const vid = Number(kv['vlan-id']);
        if (!kv.name || !kv.interface || !Number.isInteger(vid) || vid < 1 || vid > 4094) {
          return { ok: false, lines: ['Expected name=<name> vlan-id=<1-4094> interface=<parent>'], prompt: this.getPrompt(), mutated: false };
        }
        this.state.interfaces.push({ name: kv.name, type: 'vlan', vlanId: vid, parent: kv.interface, adminUp: true, linkUp: true, speed: '10G', rxPackets: 0, txPackets: 0, rxBytes: 0, txBytes: 0 });
        if (!this.state.vlans.some((v) => v.id === vid)) this.state.vlans.push({ id: vid, name: kv.name });
        this.log('info', 'vlan', `created ${kv.name} (id=${vid}) on ${kv.interface}`);
        return { ok: true, lines: [`added vlan interface ${kv.name} (id=${vid})`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'eoip') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name || !kv['remote-address']) return { ok: false, lines: ['Expected name=<n> remote-address=<ip> tunnel-id=<id>'], prompt: this.getPrompt(), mutated: false };
        this.state.interfaces.push({ name: kv.name, type: 'eoip', remoteAddress: kv['remote-address'], tunnelId: Number(kv['tunnel-id'] ?? 1), adminUp: true, linkUp: true, speed: '-', rxPackets: 0, txPackets: 0, rxBytes: 0, txBytes: 0 });
        return { ok: true, lines: [`added eoip tunnel ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
    }

    // /ip ...
    if (tokenMatches(t0, '/ip')) {
      if (tokenMatches(t1, 'address')) {
        if (tokenMatches(t2, 'add')) {
          const { kv } = parseKvArgs(toks.slice(3));
          if (!kv.address || !kv.interface) return { ok: false, lines: ['Expected address=<cidr> interface=<iface>'], prompt: this.getPrompt(), mutated: false };
          const id = this.state.nextId++;
          this.state.ipAddresses.push({ id, address: kv.address, iface: kv.interface });
          this.state.routes.push({ id: this.state.nextId++, dst: kv.address, gateway: kv.interface, distance: 0, protocol: 'connected' });
          this.log('info', 'ip', `assigned ${kv.address} to ${kv.interface}`);
          return { ok: true, lines: [`added ip address #${id} (${kv.address} on ${kv.interface})`], prompt: this.getPrompt(), mutated: true };
        }
        if (tokenMatches(t2, 'print')) {
          return {
            ok: true,
            lines: [
              '#   ADDRESS             INTERFACE',
              ...this.state.ipAddresses.map((a, idx) => `${String(idx).padEnd(3)} ${a.address.padEnd(19)} ${a.iface}`),
            ],
            prompt: this.getPrompt(),
            mutated: false,
          };
        }
      }
      if (tokenMatches(t1, 'route')) {
        if (tokenMatches(t2, 'add')) {
          const { kv } = parseKvArgs(toks.slice(3));
          const dst = kv['dst-address'];
          if (!dst || !kv.gateway) return { ok: false, lines: ['Expected dst-address=<cidr> gateway=<ip>'], prompt: this.getPrompt(), mutated: false };
          this.state.routes.push({ id: this.state.nextId++, dst, gateway: kv.gateway, distance: Number(kv.distance ?? 1), protocol: 'static' });
          return { ok: true, lines: [`added static route ${dst} via ${kv.gateway}`], prompt: this.getPrompt(), mutated: true };
        }
        if (tokenMatches(t2, 'print')) {
          return {
            ok: true,
            lines: [
              'DST-ADDRESS         GATEWAY          PROTO      DIST',
              ...this.state.routes.map((r) => `${r.dst.padEnd(19)} ${r.gateway.padEnd(16)} ${r.protocol.padEnd(10)} ${r.distance}`),
            ],
            prompt: this.getPrompt(),
            mutated: false,
          };
        }
      }
      if (tokenMatches(t1, 'pool') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name || !kv.ranges) return { ok: false, lines: ['Expected name=<pool> ranges=<start-end>'], prompt: this.getPrompt(), mutated: false };
        this.state.ipPools.push({ name: kv.name, ranges: kv.ranges });
        return { ok: true, lines: [`added ip pool ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'dhcp-server') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name || !kv.interface || !kv['address-pool']) return { ok: false, lines: ['Expected name=<n> interface=<if> address-pool=<pool>'], prompt: this.getPrompt(), mutated: false };
        this.state.dhcpServers.push({ name: kv.name, iface: kv.interface, pool: kv['address-pool'] });
        return { ok: true, lines: [`added dhcp-server ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'firewall')) {
        if (tokenMatches(t2, 'address-list') && tokenMatches(t3, 'add')) {
          const { kv } = parseKvArgs(toks.slice(4));
          if (!kv.list || !kv.address) return { ok: false, lines: ['Expected list=<name> address=<ip/cidr>'], prompt: this.getPrompt(), mutated: false };
          this.state.addressLists.push({ id: this.state.nextId++, list: kv.list, address: kv.address });
          return { ok: true, lines: [`added address-list ${kv.list} -> ${kv.address}`], prompt: this.getPrompt(), mutated: true };
        }
        if ((tokenMatches(t2, 'filter') || tokenMatches(t2, 'nat')) && tokenMatches(t3, 'add')) {
          const table = tokenMatches(t2, 'nat') ? 'nat' : 'filter';
          const { kv } = parseKvArgs(toks.slice(4));
          if (!kv.chain || !kv.action) return { ok: false, lines: ['Expected chain=<c> action=<a>'], prompt: this.getPrompt(), mutated: false };
          const id = this.state.nextId++;
          this.state.firewallRules.push({
            id,
            table,
            chain: kv.chain as 'input' | 'forward' | 'output' | 'srcnat' | 'dstnat',
            action: kv.action as 'accept' | 'drop' | 'reject' | 'masquerade' | 'src-nat' | 'dst-nat',
            srcAddress: kv['src-address'],
            dstAddress: kv['dst-address'],
            srcAddressList: kv['src-address-list'],
            dstAddressList: kv['dst-address-list'],
            toAddresses: kv['to-addresses'],
            comment: kv.comment,
            packets: 0,
            bytes: 0,
          });
          return { ok: true, lines: [`added ${table} rule #${id}`], prompt: this.getPrompt(), mutated: true };
        }
        if ((tokenMatches(t2, 'filter') || tokenMatches(t2, 'nat')) && tokenMatches(t3, 'print')) {
          const table = tokenMatches(t2, 'nat') ? 'nat' : 'filter';
          const rules = this.state.firewallRules.filter((r) => r.table === table);
          return {
            ok: true,
            lines: rules.length
              ? rules.map((r) => `#${r.id} chain=${r.chain} action=${r.action} pkts=${r.packets}${r.comment ? ` ; ${r.comment}` : ''}`)
              : [`(no ${table} rules)`],
            prompt: this.getPrompt(),
            mutated: false,
          };
        }
      }
    }

    // /ppp ...
    if (tokenMatches(t0, '/ppp')) {
      if (tokenMatches(t1, 'profile') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name) return { ok: false, lines: ['Expected name=<profile>'], prompt: this.getPrompt(), mutated: false };
        this.state.pppProfiles.push({ name: kv.name, localAddress: kv['local-address'] ?? '100.64.10.1', remoteAddress: kv['remote-address'] ?? 'pppoe-pool', rateLimit: kv['rate-limit'] ?? '10M/10M' });
        return { ok: true, lines: [`added ppp profile ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'secret') && tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name || !kv.password) return { ok: false, lines: ['Expected name=<user> password=<pass>'], prompt: this.getPrompt(), mutated: false };
        this.state.pppSecrets.push({ name: kv.name, password: kv.password, service: (kv.service as 'pppoe' | 'pptp' | 'l2tp' | 'any') ?? 'pppoe', profile: kv.profile ?? 'default' });
        return { ok: true, lines: [`added ppp secret ${kv.name}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'active') && tokenMatches(t2, 'print')) {
        return {
          ok: true,
          lines: this.state.pppActive.length
            ? [
                '#  NAME              SERVICE  ADDRESS         PROFILE',
                ...this.state.pppActive.map((a, idx) => `${String(idx).padEnd(2)} ${a.name.padEnd(17)} ${a.service.padEnd(8)} ${a.address.padEnd(15)} ${a.profile}`),
              ]
            : ['(no active PPP sessions)'],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
    }

    // /queue simple add|print
    if (tokenMatches(t0, '/queue') && tokenMatches(t1, 'simple')) {
      if (tokenMatches(t2, 'add')) {
        const { kv } = parseKvArgs(toks.slice(3));
        if (!kv.name || !kv.target || !kv['max-limit']) return { ok: false, lines: ['Expected name=<n> target=<cidr> max-limit=<u/d>'], prompt: this.getPrompt(), mutated: false };
        this.state.queues.push({ id: this.state.nextId++, name: kv.name, target: kv.target, maxLimit: kv['max-limit'], packets: 0 });
        return { ok: true, lines: [`added simple queue ${kv.name} (${kv['max-limit']})`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t2, 'print')) {
        return {
          ok: true,
          lines: this.state.queues.map((q) => `${q.name.padEnd(14)} target=${q.target.padEnd(18)} max-limit=${q.maxLimit}`),
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
    }

    // /routing ospf|bgp
    if (tokenMatches(t0, '/routing')) {
      if (tokenMatches(t1, 'ospf') && tokenMatches(t2, 'network') && tokenMatches(t3, 'add')) {
        const { kv } = parseKvArgs(toks.slice(4));
        if (!kv.network) return { ok: false, lines: ['Expected network=<cidr> area=<area>'], prompt: this.getPrompt(), mutated: false };
        this.state.ospfNetworks.push({ network: kv.network, area: kv.area ?? '0.0.0.0' });
        return { ok: true, lines: [`added ospf network ${kv.network} area=${kv.area ?? '0.0.0.0'}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'bgp') && tokenMatches(t2, 'peer') && tokenMatches(t3, 'add')) {
        const { kv } = parseKvArgs(toks.slice(4));
        if (!kv.name || !kv['remote-address'] || !kv['remote-as']) return { ok: false, lines: ['Expected name=<n> remote-address=<ip> remote-as=<as>'], prompt: this.getPrompt(), mutated: false };
        this.state.bgpPeers.push({ name: kv.name, remoteAddress: kv['remote-address'], remoteAs: Number(kv['remote-as']), localAs: 139001, state: 'Established' });
        return { ok: true, lines: [`added bgp peer ${kv.name} (AS${kv['remote-as']})`], prompt: this.getPrompt(), mutated: true };
      }
    }

    return { ok: false, lines: [`Command not simulated on this lab: "${input}" (type ? for supported commands)`], prompt: this.getPrompt(), mutated: false, notSimulated: true };
  }

  private execOlt(input: string): CliExecResult {
    const toks = tokenizeCli(input);
    const t0 = toks[0]?.toLowerCase() ?? '';
    const t1 = toks[1]?.toLowerCase() ?? '';
    const t2 = toks[2]?.toLowerCase() ?? '';

    if (tokenMatches(t0, 'show')) {
      if ((t1 === 'gpon' || t1 === 'epon') && tokenMatches(t2, 'active-onu')) {
        const rows = this.state.onus.filter((o) => o.state === 'working');
        return {
          ok: true,
          lines: [
            'OnuId  SN/MAC          State     Rx(dBm)  VLAN  Rate(M)',
            ...rows.map((o) => `${o.id.padEnd(6)} ${o.serialOrMac.padEnd(15)} ${o.state.padEnd(9)} ${String(o.rxDbm).padEnd(8)} ${String(o.vlan ?? '-').padEnd(5)} ${o.rateLimitMbps ?? '-'}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if ((t1 === 'gpon' || t1 === 'epon') && tokenMatches(t2, 'inactive-onu')) {
        const rows = this.state.onus.filter((o) => o.state !== 'working');
        return {
          ok: true,
          lines: [
            'OnuId  SN/MAC          State      Bound',
            ...rows.map((o) => `${o.id.padEnd(6)} ${o.serialOrMac.padEnd(15)} ${o.state.padEnd(10)} ${o.bound}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if ((t1 === 'gpon' || t1 === 'epon') && tokenMatches(t2, 'optical-transceiver-diagnosis')) {
        return {
          ok: true,
          lines: [
            'OnuId  RxPower(dBm)  TxPower(dBm)  Temp(C)  Volt(V)  Status',
            ...this.state.onus.map((o) => `${o.id.padEnd(6)} ${String(o.rxDbm).padEnd(13)} ${String(o.txDbm).padEnd(13)} ${String(o.tempC).padEnd(8)} ${String(o.voltageV).padEnd(8)} ${o.state}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'mac')) {
        return {
          ok: true,
          lines: [
            'MAC                 VLAN   PORT       TYPE',
            ...this.state.macTable.map((m) => `${m.mac.padEnd(19)} ${String(m.vlan).padEnd(6)} ${m.port.padEnd(10)} ${m.type}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'logging')) {
        return { ok: true, lines: this.state.logs.map((l) => `${l.time} ${l.severity} ${l.topic}: ${l.message}`), prompt: this.getPrompt(), mutated: false };
      }
    }

    if (tokenMatches(t0, 'onu')) {
      const id = toks[2];
      const arg = toks[3];
      if (tokenMatches(t1, 'registration') && id && arg) {
        const existing = this.state.onus.find((o) => o.id === id);
        if (existing) {
          existing.serialOrMac = arg;
          existing.state = 'working';
          existing.bound = true;
        } else {
          this.state.onus.push({ id, serialOrMac: arg, ponPort: 'gpon0/1', state: 'working', rxDbm: -19.8, txDbm: 2.2, tempC: 40, voltageV: 3.3, bound: true });
        }
        this.log('info', 'pon', `ONU ${id} (${arg}) registered`);
        return { ok: true, lines: [`ONU ${id} registered (working)`], prompt: this.getPrompt(), mutated: true };
      }
      if ((tokenMatches(t1, 'bind') || tokenMatches(t1, 'vlan')) && id && arg) {
        const onu = this.state.onus.find((o) => o.id === id);
        if (!onu) return { ok: false, lines: [`ONU ${id} not found`], prompt: this.getPrompt(), mutated: false };
        onu.vlan = Number(arg);
        onu.bound = true;
        return { ok: true, lines: [`ONU ${id} VLAN set to ${arg}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'rate-limit') && id && arg) {
        const onu = this.state.onus.find((o) => o.id === id);
        if (!onu) return { ok: false, lines: [`ONU ${id} not found`], prompt: this.getPrompt(), mutated: false };
        onu.rateLimitMbps = Number(arg);
        return { ok: true, lines: [`ONU ${id} rate-limit set to ${arg} Mbps`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t1, 'deregister') && id) {
        const onu = this.state.onus.find((o) => o.id === id);
        if (!onu) return { ok: false, lines: [`ONU ${id} not found`], prompt: this.getPrompt(), mutated: false };
        onu.state = 'offline';
        onu.bound = false;
        this.log('warning', 'pon', `ONU ${id} deregistered`);
        return { ok: true, lines: [`ONU ${id} deregistered`], prompt: this.getPrompt(), mutated: true };
      }
    }

    return { ok: false, lines: [`Command not simulated on this lab: "${input}" (type ? for supported OLT commands)`], prompt: this.getPrompt(), mutated: false, notSimulated: true };
  }

  private execCisco(input: string): CliExecResult {
    const toks = tokenizeCli(input);
    const t0 = toks[0]?.toLowerCase() ?? '';
    const t1 = toks[1]?.toLowerCase() ?? '';
    const t2 = toks[2]?.toLowerCase() ?? '';

    if (tokenMatches(t0, 'end')) {
      this.mode = 'root';
      this.activeIface = null;
      this.activeVlan = null;
      this.activeOspf = false;
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    }
    if (tokenMatches(t0, 'exit')) {
      this.mode = this.mode === 'global-config' ? 'root' : this.mode === 'root' ? 'root' : 'global-config';
      this.activeIface = null;
      this.activeVlan = null;
      this.activeOspf = false;
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    }
    if (tokenMatches(t0, 'configure') && tokenMatches(t1, 'terminal')) {
      this.mode = 'global-config';
      return { ok: true, lines: ['Enter configuration commands, one per line. End with CNTL/Z or end.'], prompt: this.getPrompt(), mutated: false };
    }

    if (this.mode === 'global-config' || this.mode === 'config-vlan' || this.mode === 'config-if' || this.mode === 'config-router') {
      if (tokenMatches(t0, 'vlan') && t1) {
        const vid = Number(t1);
        if (!this.state.vlans.some((v) => v.id === vid)) this.state.vlans.push({ id: vid, name: `VLAN${String(vid).padStart(4, '0')}` });
        this.activeVlan = vid;
        this.mode = 'config-vlan';
        return { ok: true, lines: [`VLAN ${vid} selected`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t0, 'interface') && t1) {
        this.activeIface = t1;
        this.mode = 'config-if';
        return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
      }
      if (this.mode === 'config-if' && tokenMatches(t0, 'switchport') && this.activeIface) {
        const iface = this.state.interfaces.find((i) => i.name.toLowerCase() === this.activeIface!.toLowerCase());
        if (iface && tokenMatches(t1, 'access') && tokenMatches(t2, 'vlan')) {
          iface.switchportMode = 'access';
          iface.accessVlan = Number(toks[3] ?? 1);
          return { ok: true, lines: [`${iface.name} access vlan ${iface.accessVlan}`], prompt: this.getPrompt(), mutated: true };
        }
        if (iface && tokenMatches(t1, 'mode')) {
          iface.switchportMode = toks[2] === 'trunk' ? 'trunk' : 'access';
          return { ok: true, lines: [`${iface.name} mode ${iface.switchportMode}`], prompt: this.getPrompt(), mutated: true };
        }
      }
      if (tokenMatches(t0, 'router') && tokenMatches(t1, 'ospf')) {
        this.activeOspf = true;
        this.mode = 'config-router';
        return { ok: true, lines: ['Entered OSPF config mode'], prompt: this.getPrompt(), mutated: false };
      }
      if (this.mode === 'config-router' && this.activeOspf && tokenMatches(t0, 'network') && t1) {
        this.state.ospfNetworks.push({ network: t1, area: toks[4] ?? '0' });
        return { ok: true, lines: [`OSPF network ${t1} added`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t0, 'ip') && tokenMatches(t1, 'route') && t2) {
        const gw = toks[4] ?? toks[3];
        this.state.routes.push({ id: this.state.nextId++, dst: t2, gateway: gw, distance: 1, protocol: 'static' });
        return { ok: true, lines: [`ip route ${t2} via ${gw}`], prompt: this.getPrompt(), mutated: true };
      }
      if (tokenMatches(t0, 'name') && this.activeVlan && t1) {
        const v = this.state.vlans.find((x) => x.id === this.activeVlan);
        if (v) v.name = t1;
        return { ok: true, lines: [], prompt: this.getPrompt(), mutated: true };
      }
    }

    if (tokenMatches(t0, 'show')) {
      if (tokenMatches(t1, 'ip') && tokenMatches(t2, 'interface')) {
        return {
          ok: true,
          lines: [
            'Interface        IP-Address      Status   Protocol',
            ...this.state.interfaces.map((i) => {
              const ip = this.state.ipAddresses.find((a) => a.iface === i.name)?.address ?? 'unassigned';
              return `${i.name.padEnd(16)} ${ip.padEnd(15)} ${(i.adminUp ? 'up' : 'down').padEnd(8)} ${i.linkUp ? 'up' : 'down'}`;
            }),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'vlan')) {
        return {
          ok: true,
          lines: [
            'VLAN  Name                Status',
            ...this.state.vlans.map((v) => `${String(v.id).padEnd(5)} ${v.name.padEnd(19)} active`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'interface') && tokenMatches(t2, 'status')) {
        return {
          ok: true,
          lines: [
            'Port            Status      Vlan   Speed',
            ...this.state.interfaces.map((i) => `${i.name.padEnd(15)} ${(i.linkUp ? 'connected' : 'notconnect').padEnd(11)} ${String(i.accessVlan ?? (i.switchportMode === 'trunk' ? 'trunk' : 1)).padEnd(6)} ${i.speed}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'ip') && tokenMatches(t2, 'route')) {
        return {
          ok: true,
          lines: this.state.routes.map((r) => `${r.protocol[0].toUpperCase()}  ${r.dst} [${r.distance}/0] via ${r.gateway}`),
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'running-config')) {
        return { ok: true, lines: this.exportConfig().split('\n'), prompt: this.getPrompt(), mutated: false };
      }
      if (tokenMatches(t1, 'logging')) {
        return { ok: true, lines: this.state.logs.map((l) => `${l.time} ${l.severity} ${l.topic}: ${l.message}`), prompt: this.getPrompt(), mutated: false };
      }
    }

    return { ok: false, lines: [`Command not simulated on this lab: "${input}" (type ? for supported IOS commands)`], prompt: this.getPrompt(), mutated: false, notSimulated: true };
  }

  private execHuawei(input: string): CliExecResult {
    const toks = tokenizeCli(input);
    const t0 = toks[0]?.toLowerCase() ?? '';
    const t1 = toks[1]?.toLowerCase() ?? '';
    const t2 = toks[2]?.toLowerCase() ?? '';

    if (tokenMatches(t0, 'system-view')) {
      this.mode = 'vrp-system';
      return { ok: true, lines: ['Enter system view, return user view with Ctrl+Z or quit.'], prompt: this.getPrompt(), mutated: false };
    }
    if (tokenMatches(t0, 'quit')) {
      this.mode = 'root';
      return { ok: true, lines: [], prompt: this.getPrompt(), mutated: false };
    }
    if (tokenMatches(t0, 'vlan') && tokenMatches(t1, 'batch')) {
      const created: number[] = [];
      for (const idStr of toks.slice(2)) {
        const vid = Number(idStr);
        if (Number.isInteger(vid) && vid >= 1 && vid <= 4094) {
          if (!this.state.vlans.some((v) => v.id === vid)) this.state.vlans.push({ id: vid, name: `VLAN${vid}` });
          created.push(vid);
        }
      }
      return { ok: true, lines: [`Created VLANs: ${created.join(', ')}`], prompt: this.getPrompt(), mutated: true };
    }
    if (tokenMatches(t0, 'display')) {
      if (tokenMatches(t1, 'interface')) {
        return {
          ok: true,
          lines: [
            'Interface         PHY   Protocol  Speed',
            ...this.state.interfaces.map((i) => `${i.name.padEnd(17)} ${(i.linkUp ? 'up' : 'down').padEnd(5)} ${(i.linkUp ? 'up' : 'down').padEnd(9)} ${i.speed}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'ip') && tokenMatches(t2, 'routing-table')) {
        return {
          ok: true,
          lines: [
            'Destination/Mask   Proto   Pre  NextHop',
            ...this.state.routes.map((r) => `${r.dst.padEnd(18)} ${r.protocol.padEnd(7)} ${String(r.distance).padEnd(4)} ${r.gateway}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'ont') && tokenMatches(t2, 'info')) {
        return {
          ok: true,
          lines: [
            'ONT-ID  SN              State     Rx(dBm)',
            ...this.state.onus.map((o) => `${o.id.padEnd(7)} ${o.serialOrMac.padEnd(15)} ${o.state.padEnd(9)} ${o.rxDbm}`),
          ],
          prompt: this.getPrompt(),
          mutated: false,
        };
      }
      if (tokenMatches(t1, 'current-configuration')) {
        return { ok: true, lines: this.exportConfig().split('\n'), prompt: this.getPrompt(), mutated: false };
      }
    }

    return { ok: false, lines: [`Command not simulated on this lab: "${input}" (type ? for supported VRP commands)`], prompt: this.getPrompt(), mutated: false, notSimulated: true };
  }
}

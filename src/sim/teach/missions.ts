import { clearAllFaults, clearFault, createBaseTeachState, injectFault, type FaultKind, type TeachSimState } from './faultCatalog';

export interface MissionValidationCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface MissionValidationResult {
  passed: boolean;
  checks: MissionValidationCheck[];
}

export interface MissionDefinition {
  id: string;
  number: number;
  category: 'optical' | 'pon' | 'l2' | 'l3' | 'service' | 'power' | 'performance';
  difficulty: 'easy' | 'medium' | 'hard';
  title: string;
  titleBn: string;
  symptom: string;
  symptomBn: string;
  context: string;
  contextBn: string;
  basePoints: number;
  initialFaults: Array<{ kind: FaultKind; target?: string }>;
  hints: [
    { text: string; textBn: string; cost: number },
    { text: string; textBn: string; cost: number },
    { text: string; textBn: string; cost: number },
  ];
  tools: Array<'cli' | 'instruments' | 'inspect-3d' | 'config'>;
  /** Real CLI command that fixes this mission (used by CLI terminal & headless CI verification) */
  scriptedFixCommand: string;
  validate: (state: TeachSimState) => MissionValidationResult;
}

export interface MissionProgressRecord {
  missionId: string;
  completed: boolean;
  bestScore: number;
  hintsUsed: number;
  commandsUsed: number;
  elapsedSec: number;
  completedAt: string;
}

export const MISSIONS_STORAGE_KEY = 'netanatomy-missions-progress-v1';

/** Execute teaching CLI command directly against real TeachSimState (returns output + next state) */
export function runTeachCommand(
  state: TeachSimState,
  rawCmd: string,
): { state: TeachSimState; output: string[]; ok: boolean } {
  const cmd = rawCmd.trim().toLowerCase();
  let next = { ...state, lastCommandCount: state.lastCommandCount + 1 };

  if (cmd === 'help' || cmd === '?') {
    return {
      state: next,
      ok: true,
      output: [
        'Available troubleshooting commands:',
        '  show status | show alarms | show optical | show vlan | show route | show nat | show dhcp',
        '  clear fault <kind>       (or "fix <kind>")',
        '  clear all faults',
        '  no shutdown link-olt-onu | splice fiber | clean connector | straighten bend',
        '  swap sfp | allow vlan 202 | set duplex auto | break loop | restore power | replace fan',
        '  disable rogue-onu | reset pppoe-password | allow firewall | set mtu 1500',
        '  add default-route | expand dhcp-pool | expand cgnat-pool | shape upstream',
      ],
    };
  }
  if (cmd === 'show status' || cmd === 'show brief') {
    return {
      state: next,
      ok: true,
      output: [
        `ONU State: ${state.onuState} | Rx: ${state.onuRxDbm} dBm | PPPoE: ${state.pppoeUp ? 'UP' : 'DOWN'}`,
        `VLAN 202 Branch: ${state.vlan202Reachable ? 'REACHABLE' : 'BLOCKED'} | Throughput: ${state.throughputMbps} Mbps`,
        `Active Faults: ${state.activeFaults.length} | Alarms: ${state.alarms.length}`,
      ],
    };
  }
  if (cmd === 'show alarms' || cmd === 'show logging') {
    return {
      state: next,
      ok: true,
      output: state.alarms.length
        ? state.alarms.map((a) => `[${a.severity.toUpperCase()}] ${a.sourceId}: ${a.message}`)
        : ['No active alarms — all systems healthy.'],
    };
  }
  if (cmd === 'show optical' || cmd.includes('optical-transceiver-diagnosis')) {
    return {
      state: next,
      ok: true,
      output: [
        `GPON-OLT-01 Tx: +3.0 dBm | CUST-ONU-01 Rx: ${state.onuRxDbm} dBm (sens -27.0 dBm)`,
        `Dirty Loss: +${state.links['link-olt-onu'].dirtyLossDb} dB | Macro-Bend: +${state.links['link-olt-onu'].macroBendLossDb} dB`,
        `SFP Cage: ${state.nodes['olt-1'].sfpOk ? 'COMPATIBLE' : 'UNSUPPORTED/ERROR'}`,
      ],
    };
  }
  if (cmd === 'show vlan') {
    return { state: next, ok: true, output: [`ACC-SW-01 Allowed VLANs: ${state.nodes['acc-sw'].allowedVlans.join(', ')}`] };
  }
  if (cmd === 'show route' || cmd === '/ip route print') {
    return {
      state: next,
      ok: true,
      output: [
        state.nodes['bng-1'].hasDefaultRoute
          ? '0.0.0.0/0 via 103.84.200.1 [ACTIVE]'
          : 'No default route (0.0.0.0/0) installed!',
      ],
    };
  }
  if (cmd === 'show nat') {
    return { state: next, ok: true, output: [`CGNAT free ports: ${state.nodes['bng-1'].cgnatFreePorts}`] };
  }
  if (cmd === 'show dhcp') {
    return { state: next, ok: true, output: [`DHCP pool free leases: ${state.nodes['bng-1'].dhcpFreeLeases}`] };
  }

  // Targeted real-state fixes
  if (cmd === 'clear all faults' || cmd === 'fix all') {
    next = clearAllFaults(next);
    return { state: next, ok: true, output: ['All faults cleared.'] };
  }
  if (cmd.startsWith('clear fault ') || cmd.startsWith('fix ')) {
    const kind = cmd.replace(/^(clear fault |fix )/, '').trim() as FaultKind;
    next = clearFault(next, kind);
    return { state: next, ok: true, output: [`Executed clear for fault: ${kind}`] };
  }
  const aliases: Array<[string[], FaultKind, string]> = [
    [['splice fiber', 'repair cable', 'no shutdown link-olt-onu'], 'cable-cut', 'Fusion splice complete; optical continuity restored.'],
    [['clean connector', 'clean ferrule'], 'dirty-connector', 'SC/APC ferrule cleaned with IBC pen (+8.5 dB penalty removed).'],
    [['straighten bend', 'fix macro-bend'], 'macro-bend', 'Fiber bend radius restored > 30 mm.'],
    [['swap sfp', 'replace sfp'], 'wrong-sfp', 'Replaced with vendor-compatible GPON Class B+ SFP.'],
    [['allow vlan 202', 'vlan 202'], 'wrong-vlan', 'Added VLAN 202 to ACC-SW-01 trunk/access port.'],
    [['set duplex auto', 'fix duplex'], 'duplex-mismatch', 'Link renegotiated to 1000M full-duplex; CRC stopped.'],
    [['break loop', 'enable stp'], 'loop', 'Removed looping patch cord and restored STP forwarding.'],
    [['restore power', 'power on'], 'power-loss', 'Restored AC/PDU outlet power; ONU booting to O5.'],
    [['replace fan', 'fix fan'], 'fan-failure', 'Replaced fan tray; chassis cooling back to 43°C.'],
    [['disable rogue-onu', 'isolate rogue'], 'rogue-onu', 'Rogue ONU laser isolated via OLT deregister.'],
    [['reset pppoe-password', 'fix password'], 'wrong-password', 'Updated PPPoE secret on POP-BNG-01/RADIUS.'],
    [['allow firewall', 'disable drop rule'], 'firewall-block', 'Disabled blocking Firewall Rule #1; forward accepted.'],
    [['set mtu 1500', 'fix mtu'], 'mtu-mismatch', 'Restored path MTU to 1500 bytes.'],
    [['add default-route', 'ip route add'], 'route-missing', 'Added default route 0.0.0.0/0 via IIG gateway.'],
    [['expand dhcp-pool', 'dhcp pool'], 'dhcp-exhausted', 'Expanded DHCP pool (+180 free leases).'],
    [['expand cgnat-pool', 'cgnat pool'], 'cgnat-exhausted', 'Added CGNAT public IP block (+2048 free ports).'],
    [['shape upstream', 'fix congestion'], 'upstream-congestion', 'Rebalanced upstream load; utilization down to 28%.'],
  ];
  for (const [keys, kind, msg] of aliases) {
    if (keys.some((k) => cmd.includes(k))) {
      next = clearFault(next, kind);
      return { state: next, ok: true, output: [msg] };
    }
  }

  return { state: next, ok: false, output: [`Unknown command "${rawCmd}". Type "help" for valid commands.`] };
}

function makeCheck(state: TeachSimState, kind: FaultKind, okMsg: string, failMsg: string): MissionValidationResult {
  const stillFaulted = state.activeFaults.some((f) => f.kind === kind);
  const checks: MissionValidationCheck[] = [
    {
      label: `Resolve ${kind}`,
      passed: !stillFaulted,
      detail: stillFaulted ? failMsg : okMsg,
    },
    {
      label: 'Service healthy',
      passed: state.onuState === 'O5' && state.pppoeUp && state.vlan202Reachable && state.throughputMbps >= 80,
      detail: `ONU=${state.onuState}, PPPoE=${state.pppoeUp ? 'UP' : 'DOWN'}, VLAN202=${state.vlan202Reachable ? 'OK' : 'DROP'}, ${state.throughputMbps} Mbps`,
    },
  ];
  return { passed: checks.every((c) => c.passed), checks };
}

/** 30 authentic ticket-style troubleshooting missions validated strictly against REAL sim state */
export const MISSIONS: MissionDefinition[] = [
  {
    id: 'm01-customer-los',
    number: 1,
    category: 'pon',
    difficulty: 'easy',
    title: 'Customer shows LOS',
    titleBn: 'কাস্টমারের ONU তে লাল LOS আলো',
    symptom: 'Red blinking LOS LED; ONU stuck in O6, OPM reads -40 dBm.',
    symptomBn: 'লাল LOS আলো ব্লিঙ্ক করছে; ONU O6 অবস্থায়, OPM রিডিং -40 dBm।',
    context: 'Ticket #101: Residential fiber subscriber in Mirpur lost service after road construction.',
    contextBn: 'টিকিট #১০১: মিরপুরে রাস্তার কাজের পর বাসার ফাইবার ইন্টারনেট বন্ধ।',
    basePoints: 100,
    initialFaults: [{ kind: 'cable-cut' }],
    hints: [
      { text: 'Check OPM / optical diagnostics on link-olt-onu.', textBn: 'link-olt-onu এ OPM ও অপটিক্যাল ডায়াগনস্টিক দেখুন।', cost: 10 },
      { text: 'Rx power is -40 dBm — physical fiber break (LOS).', textBn: 'Rx পাওয়ার -40 dBm — ফিজিক্যাল ফাইবার কাটা (LOS)।', cost: 20 },
      { text: 'Run "splice fiber" or clear cable-cut fault.', textBn: 'CLI তে "splice fiber" চালান বা cable-cut ক্লিয়ার করুন।', cost: 30 },
    ],
    tools: ['instruments', 'cli', 'inspect-3d'],
    scriptedFixCommand: 'splice fiber',
    validate: (s) => makeCheck(s, 'cable-cut', 'Fiber continuity restored.', 'Cable cut still active (-40 dBm LOS).'),
  },
  {
    id: 'm02-pppoe-no-internet',
    number: 2,
    category: 'l3',
    difficulty: 'easy',
    title: 'PPPoE connects but no internet',
    titleBn: 'PPPoE কানেক্ট হয়েছে কিন্তু ইন্টারনেট নেই',
    symptom: 'ONU is O5 and PPPoE session is UP, yet pings to 8.8.8.8 drop at POP-BNG-01.',
    symptomBn: 'ONU O5 ও PPPoE সেশন UP, কিন্তু POP-BNG-01 এ 8.8.8.8 পিং ড্রপ হচ্ছে।',
    context: 'Ticket #102: After router maintenance, subscribers authenticate normally with zero browsing.',
    contextBn: 'টিকিট #১০২: রাউটার মেইনটেন্যান্সের পর ইউজাররা কানেক্ট হচ্ছে কিন্তু ব্রাউজিং নেই।',
    basePoints: 120,
    initialFaults: [{ kind: 'route-missing' }],
    hints: [
      { text: 'Inspect packet trace at POP-BNG-01.', textBn: 'POP-BNG-01 এ প্যাকেট ট্রেস পরীক্ষা করুন।', cost: 10 },
      { text: 'Run "show route" — default route 0.0.0.0/0 is missing.', textBn: '"show route" চালান — ডিফল্ট রুট 0.0.0.0/0 নেই।', cost: 20 },
      { text: 'Run "add default-route" to restore upstream forwarding.', textBn: '"add default-route" চালিয়ে আপস্ট্রিম ফরওয়ার্ডিং চালু করুন।', cost: 30 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'add default-route',
    validate: (s) => makeCheck(s, 'route-missing', 'Default route 0.0.0.0/0 active.', 'Default route missing on POP-BNG-01.'),
  },
  {
    id: 'm03-link-100m',
    number: 3,
    category: 'l2',
    difficulty: 'easy',
    title: 'Link up at 100M',
    titleBn: 'গিগাবিট লিংক 100M এ আটকে আছে',
    symptom: 'Corporate Cat6 handoff negotiated 100M half-duplex with climbing CRC errors.',
    symptomBn: 'কর্পোরেট Cat6 লিংক 100M হাফ-ডুপ্লেক্সে চলছে ও CRC এরর বাড়ছে।',
    context: 'Ticket #103: Branch office complains throughput caps well below 100 Mbps.',
    contextBn: 'টিকিট #১০৩: ব্রাঞ্চ অফিস বলছে স্পিড ১০০ Mbps এর নিচে সীমাবদ্ধ।',
    basePoints: 110,
    initialFaults: [{ kind: 'duplex-mismatch' }],
    hints: [
      { text: 'Check alarms for duplex/speed mismatch warnings.', textBn: 'অ্যালার্ম প্যানেলে ডুপ্লেক্স/স্পিড মিসম্যাচ দেখুন।', cost: 10 },
      { text: 'link-sw-cpe is forced to 100M half-duplex.', textBn: 'link-sw-cpe জোর করে 100M হাফ-ডুপ্লেক্সে সেট করা।', cost: 20 },
      { text: 'Run "set duplex auto" to renegotiate 1000M full.', textBn: '"set duplex auto" চালিয়ে 1000M ফুল-ডুপ্লেক্স করুন।', cost: 30 },
    ],
    tools: ['cli', 'instruments'],
    scriptedFixCommand: 'set duplex auto',
    validate: (s) => makeCheck(s, 'duplex-mismatch', 'Link negotiated at 1000M full-duplex.', 'Duplex/speed mismatch still present.'),
  },
  {
    id: 'm04-onu-online-slow',
    number: 4,
    category: 'optical',
    difficulty: 'medium',
    title: 'ONU online but slow',
    titleBn: 'ONU অনলাইন কিন্তু ইন্টারনেট খুব স্লো',
    symptom: 'ONU stays O5 but throughput dropped to ~25 Mbps with high BIP/CRC errors.',
    symptomBn: 'ONU O5 এ আছে কিন্তু স্পিড ২৫ Mbps এ নেমে গেছে ও BIP এরর বাড়ছে।',
    context: 'Ticket #104: Rx power fell from -19.2 dBm to -27.7 dBm? No, borderline -26.7 dBm after box work.',
    contextBn: 'টিকিট #১০৪: FDB বক্স খোলার পর কানেক্টরে ধুলো ঢুকে সিগন্যাল দুর্বল হয়ে গেছে।',
    basePoints: 130,
    initialFaults: [{ kind: 'dirty-connector' }],
    hints: [
      { text: 'Run "show optical" to measure loss on link-olt-onu.', textBn: 'link-olt-onu এ লস দেখতে "show optical" চালান।', cost: 15 },
      { text: 'Dirty SC/APC connector adds +8.5 dB attenuation.', textBn: 'নোংরা SC/APC কানেক্টর +8.5 dB লস যোগ করছে।', cost: 25 },
      { text: 'Run "clean connector" to restore nominal Rx power.', textBn: '"clean connector" চালিয়ে সিগন্যাল স্বাভাবিক করুন।', cost: 35 },
    ],
    tools: ['instruments', 'cli'],
    scriptedFixCommand: 'clean connector',
    validate: (s) => makeCheck(s, 'dirty-connector', 'Connector clean; Rx restored.', 'Dirty connector attenuation still present.'),
  },
  {
    id: 'm05-sfp-not-recognized',
    number: 5,
    category: 'optical',
    difficulty: 'medium',
    title: 'SFP not recognized',
    titleBn: 'SFP মডিউল সাপোর্ট করছে না',
    symptom: 'OLT PON cage shows ERROR / UNSUPPORTED and all downstream ONUs are offline.',
    symptomBn: 'OLT PON পোর্টে ERROR / UNSUPPORTED দেখাচ্ছে ও সব ONU অফলাইন।',
    context: 'Ticket #105: Night-shift technician swapped a third-party transceiver into GPON-OLT-01.',
    contextBn: 'টিকিট #১০৫: নাইট শিফটে ভুল ভেন্ডরের SFP লাগানো হয়েছে।',
    basePoints: 130,
    initialFaults: [{ kind: 'wrong-sfp' }],
    hints: [
      { text: 'Inspect GPON-OLT-01 optical status in CLI.', textBn: 'CLI তে GPON-OLT-01 এর অপটিক্যাল স্ট্যাটাস দেখুন।', cost: 15 },
      { text: 'Vendor-lock / wrong wavelength module rejected.', textBn: 'ভেন্ডর-লক বা ভুল ওয়েভলেন্থ মডিউল রিজেক্ট হয়েছে।', cost: 25 },
      { text: 'Run "swap sfp" to install a compatible Class B+ optic.', textBn: '"swap sfp" চালিয়ে সামঞ্জস্যপূর্ণ Class B+ SFP বসান।', cost: 35 },
    ],
    tools: ['cli', 'inspect-3d'],
    scriptedFixCommand: 'swap sfp',
    validate: (s) => makeCheck(s, 'wrong-sfp', 'Compatible SFP recognized.', 'Wrong SFP still inserted.'),
  },
  {
    id: 'm06-vlan-202-branch',
    number: 6,
    category: 'l2',
    difficulty: 'medium',
    title: 'VLAN 202 cannot reach branch',
    titleBn: 'VLAN 202 ব্রাঞ্চ অফিসে পৌঁছাচ্ছে না',
    symptom: 'Corporate VLAN 202 drops at ACC-SW-01 while residential VLAN 100 works fine.',
    symptomBn: 'বাসার VLAN 100 ঠিক আছে কিন্তু কর্পোরেট VLAN 202 ACC-SW-01 এ ড্রপ হচ্ছে।',
    context: 'Ticket #106: New switch config wiped VLAN 202 from the trunk allowed list.',
    contextBn: 'টিকিট #১০৬: নতুন সুইচ কনফিগে ট্রাংক থেকে VLAN 202 মুছে গেছে।',
    basePoints: 140,
    initialFaults: [{ kind: 'wrong-vlan' }],
    hints: [
      { text: 'Run "show vlan" and check VLAN 202 trace.', textBn: '"show vlan" ও VLAN 202 ট্রেস দেখুন।', cost: 15 },
      { text: 'ACC-SW-01 allowed list lacks 202.', textBn: 'ACC-SW-01 এর লিস্টে 202 নেই।', cost: 25 },
      { text: 'Run "allow vlan 202".', textBn: '"allow vlan 202" চালান।', cost: 35 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'allow vlan 202',
    validate: (s) => makeCheck(s, 'wrong-vlan', 'VLAN 202 reachable end-to-end.', 'VLAN 202 still missing.'),
  },
  {
    id: 'm07-macro-bend-attenuation',
    number: 7,
    category: 'optical',
    difficulty: 'easy',
    title: 'Sharp fiber bend in riser',
    titleBn: 'রাইজারে ফাইবার বেশি বেঁকে গেছে',
    symptom: 'Optical Rx degraded by +6 dB after cable tie tightening.',
    symptomBn: 'কেবল টাই বেশি শক্ত করায় Rx পাওয়ার +6 dB কমে গেছে।',
    basePoints: 110,
    context: 'Ticket #107: Patch cord clamped tightly inside distribution cabinet.',
    contextBn: 'টিকিট #১০৭: ক্যাবিনেটের ভেতর প্যাচ কর্ড বেশি বেঁকে আছে।',
    initialFaults: [{ kind: 'macro-bend' }],
    hints: [
      { text: 'Check OTDR/optical loss reading.', textBn: 'OTDR/অপটিক্যাল লস দেখুন।', cost: 10 },
      { text: 'Macro-bend loss detected (+6 dB).', textBn: 'ম্যাক্রো-বেন্ড লস (+6 dB) শনাক্ত হয়েছে।', cost: 20 },
      { text: 'Run "straighten bend".', textBn: '"straighten bend" চালান।', cost: 30 },
    ],
    tools: ['instruments', 'cli'],
    scriptedFixCommand: 'straighten bend',
    validate: (s) => makeCheck(s, 'macro-bend', 'Bend radius restored.', 'Macro-bend loss remains.'),
  },
  {
    id: 'm08-firewall-drop',
    number: 8,
    category: 'l3',
    difficulty: 'medium',
    title: 'Firewall blocking internet forward',
    titleBn: 'ফায়ারওয়াল কাস্টমার ইন্টারনেট ব্লক করছে',
    symptom: 'Customer reaches BNG, but NOC-FW-01 rule #1 drops all forwarded flows.',
    symptomBn: 'কাস্টমার BNG পর্যন্ত যায়, কিন্তু NOC-FW-01 রুল #১ সব ট্রাফিক ড্রপ করছে।',
    context: 'Ticket #108: Over-broad ACL rule accidentally deployed during DDoS response.',
    contextBn: 'টিকিট #১০৮: DDoS প্রতিরোধের সময় ভুল ফায়ারওয়াল রুল চালু হয়েছে।',
    basePoints: 140,
    initialFaults: [{ kind: 'firewall-block' }],
    hints: [
      { text: 'Inspect packet trace at NOC-FW-01.', textBn: 'NOC-FW-01 এ প্যাকেট ট্রেস দেখুন।', cost: 15 },
      { text: 'Rule #1 DROP customer-in is matching all traffic.', textBn: 'রুল #১ সব ট্রাফিক ড্রপ করছে।', cost: 25 },
      { text: 'Run "allow firewall".', textBn: '"allow firewall" চালান।', cost: 35 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'allow firewall',
    validate: (s) => makeCheck(s, 'firewall-block', 'Firewall forward traffic accepted.', 'Firewall still dropping traffic.'),
  },
  {
    id: 'm09-l2-loop',
    number: 9,
    category: 'l2',
    difficulty: 'hard',
    title: 'Switching loop broadcast storm',
    titleBn: 'সুইচিং লুপ ও ব্রডকাস্ট স্টর্ম',
    symptom: 'Link utilization pinned at 99% and throughput crashed to 5 Mbps.',
    symptomBn: 'লিংক ব্যবহার ৯৯% ও থ্রুপুট ৫ Mbps এ নেমে এসেছে।',
    context: 'Ticket #109: Client plugged both ends of a patch cord into a wall switch.',
    contextBn: 'টিকিট #১০৯: ক্লায়েন্ট একই প্যাচ কর্ডের দুই মাথা সুইচে লাগিয়েছে।',
    basePoints: 160,
    initialFaults: [{ kind: 'loop' }],
    hints: [
      { text: 'Check alarms for L2 loop / storm warning.', textBn: 'অ্যালার্মে L2 লুপ দেখুন।', cost: 15 },
      { text: 'ACC-SW-01 reports broadcast storm.', textBn: 'ACC-SW-01 এ ব্রডকাস্ট স্টর্ম।', cost: 25 },
      { text: 'Run "break loop".', textBn: '"break loop" চালান।', cost: 35 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'break loop',
    validate: (s) => makeCheck(s, 'loop', 'L2 loop removed; STP converged.', 'Switching loop still active.'),
  },
  {
    id: 'm10-rogue-onu',
    number: 10,
    category: 'pon',
    difficulty: 'hard',
    title: 'Rogue ONU blinding PON port',
    titleBn: 'রগ ONU পুরো PON পোর্ট অচল করেছে',
    symptom: 'Continuous optical laser from a faulty ONU causes all peers to lose sync.',
    symptomBn: 'ত্রুটিপূর্ণ ONU লাগাতার লেজার পাঠানোয় পুরো PON পোর্ট বন্ধ।',
    context: 'Ticket #110: Entire 32-subscriber splitter dropped at once with healthy trunk power.',
    contextBn: 'টিকিট #১১০: একসাথে ৩২ জন গ্রাহকের সংযোগ বিচ্ছিন্ন।',
    basePoints: 170,
    initialFaults: [{ kind: 'rogue-onu' }],
    hints: [
      { text: 'Check alarms on GPON-OLT-01.', textBn: 'GPON-OLT-01 এর অ্যালার্ম দেখুন।', cost: 15 },
      { text: 'CUST-ONU-01 is flagged with continuous rogue laser.', textBn: 'CUST-ONU-01 এ রগ লেজার শনাক্ত।', cost: 25 },
      { text: 'Run "disable rogue-onu".', textBn: '"disable rogue-onu" চালান।', cost: 35 },
    ],
    tools: ['cli', 'instruments'],
    scriptedFixCommand: 'disable rogue-onu',
    validate: (s) => makeCheck(s, 'rogue-onu', 'Rogue ONU isolated.', 'Rogue laser still active.'),
  },
  {
    id: 'm11-dying-gasp',
    number: 11,
    category: 'power',
    difficulty: 'easy',
    title: 'ONU power outage (Dying Gasp)',
    titleBn: 'ONU তে বিদ্যুৎ নেই (Dying Gasp)',
    symptom: 'ONU transitioned to O7 with Dying Gasp alarm.',
    symptomBn: 'Dying Gasp অ্যালার্ম সহ ONU O7 অবস্থায়।',
    context: 'Ticket #111: Subscriber unplugged adapter while cleaning behind desk.',
    contextBn: 'টিকিট #১১১: ডেস্ক পরিষ্কার করার সময় অ্যাডাপ্টার খুলে গেছে।',
    basePoints: 100,
    initialFaults: [{ kind: 'power-loss' }],
    hints: [
      { text: 'Differentiate LOS (fiber) vs Dying Gasp (power).', textBn: 'LOS (ফাইবার) ও Dying Gasp (বিদ্যুৎ) পার্থক্য দেখুন।', cost: 10 },
      { text: 'CUST-ONU-01 reports mains power loss.', textBn: 'CUST-ONU-01 এ পাওয়ার বিচ্ছিন্ন।', cost: 20 },
      { text: 'Run "restore power".', textBn: '"restore power" চালান।', cost: 30 },
    ],
    tools: ['cli', 'inspect-3d'],
    scriptedFixCommand: 'restore power',
    validate: (s) => makeCheck(s, 'power-loss', 'Power restored; ONU online.', 'Device still unpowered.'),
  },
  {
    id: 'm12-fan-thermal',
    number: 12,
    category: 'power',
    difficulty: 'medium',
    title: 'POP-BNG fan tray alarm',
    titleBn: 'POP-BNG ফ্যান ট্রে বিকল',
    symptom: 'Chassis temperature spiked to 68°C after fan tray failure.',
    symptomBn: 'ফ্যান বিকল হওয়ায় তাপমাত্রা ৬৮°C এ উঠেছে।',
    context: 'Ticket #112: Critical thermal alert inside Mirpur POP cabinet.',
    contextBn: 'টিকিট #১১২: মিরপুর POP ক্যাবিনেটে ক্রিটিকাল থার্মাল অ্যালার্ম।',
    basePoints: 120,
    initialFaults: [{ kind: 'fan-failure' }],
    hints: [
      { text: 'Check temperature alarm on POP-BNG-01.', textBn: 'POP-BNG-01 এর থার্মাল অ্যালার্ম দেখুন।', cost: 10 },
      { text: 'Fan tray failed; chassis at 68°C.', textBn: 'ফ্যান ট্রে বিকল; ৬৮°C।', cost: 20 },
      { text: 'Run "replace fan".', textBn: '"replace fan" চালান।', cost: 30 },
    ],
    tools: ['cli', 'inspect-3d'],
    scriptedFixCommand: 'replace fan',
    validate: (s) => makeCheck(s, 'fan-failure', 'Cooling normal (43°C).', 'Fan tray still failed.'),
  },
  {
    id: 'm13-pppoe-auth-fail',
    number: 13,
    category: 'service',
    difficulty: 'easy',
    title: 'PPPoE authentication rejected',
    titleBn: 'PPPoE পাসওয়ার্ড রিজেক্ট হচ্ছে',
    symptom: 'RADIUS returns Access-Reject for subscriber login.',
    symptomBn: 'RADIUS সাবস্ক্রাইবার লগইন রিজেক্ট করছে।',
    context: 'Ticket #113: Password typo after billing reset.',
    contextBn: 'টিকিট #১১৩: বিলিং রিসেটের পর পাসওয়ার্ড ভুল হয়েছে।',
    basePoints: 110,
    initialFaults: [{ kind: 'wrong-password' }],
    hints: [
      { text: 'Check alarms for RADIUS Access-Reject.', textBn: 'RADIUS Access-Reject অ্যালার্ম দেখুন।', cost: 10 },
      { text: 'PPPoE secret mismatch on POP-BNG-01.', textBn: 'POP-BNG-01 এ পাসওয়ার্ড মিলছে না।', cost: 20 },
      { text: 'Run "reset pppoe-password".', textBn: '"reset pppoe-password" চালান।', cost: 30 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'reset pppoe-password',
    validate: (s) => makeCheck(s, 'wrong-password', 'PPPoE credentials accepted.', 'Auth still rejected.'),
  },
  {
    id: 'm14-mtu-https-broken',
    number: 14,
    category: 'l3',
    difficulty: 'medium',
    title: 'Ping works, large HTTPS pages fail',
    titleBn: 'পিং হয় কিন্তু বড় ওয়েবসাইট লোড হয় না',
    symptom: 'Path MTU lowered to 1380B on link-core-bng drops 1480B DF frames.',
    symptomBn: 'link-core-bng এ MTU ১৩৮০B হওয়ায় বড় প্যাকেট ড্রপ হচ্ছে।',
    context: 'Ticket #114: Classic PMTUD blackhole after tunnel encapsulation change.',
    contextBn: 'টিকিট #১১৪: টানেল পরিবর্তনের পর PMTUD ব্ল্যাকহোল।',
    basePoints: 140,
    initialFaults: [{ kind: 'mtu-mismatch' }],
    hints: [
      { text: 'Inspect packet trace with 1480B packet.', textBn: '১৪৮০B প্যাকেটের ট্রেস দেখুন।', cost: 15 },
      { text: 'link-core-bng MTU is 1380B instead of 1500B.', textBn: 'MTU ১৫০০ এর বদলে ১৩৮০B।', cost: 25 },
      { text: 'Run "set mtu 1500".', textBn: '"set mtu 1500" চালান।', cost: 35 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'set mtu 1500',
    validate: (s) => makeCheck(s, 'mtu-mismatch', 'MTU restored to 1500B.', 'MTU mismatch still active.'),
  },
  {
    id: 'm15-dhcp-exhausted',
    number: 15,
    category: 'service',
    difficulty: 'medium',
    title: 'New subscribers get no IP (DHCP full)',
    titleBn: 'নতুন গ্রাহকরা IP পাচ্ছে না (DHCP ফুল)',
    symptom: 'DHCP pool has 0 free leases; PPPoE/IPoE sessions stall.',
    symptomBn: 'DHCP পুলে কোনো ফাঁকা IP নেই।',
    context: 'Ticket #115: Sudden surge of evening logins depleted /24 pool.',
    contextBn: 'টিকিট #১১৫: সন্ধ্যায় বেশি লগইনে /২৪ পুল শেষ।',
    basePoints: 130,
    initialFaults: [{ kind: 'dhcp-exhausted' }],
    hints: [
      { text: 'Run "show dhcp".', textBn: '"show dhcp" চালান।', cost: 10 },
      { text: 'Free leases = 0 on POP-BNG-01.', textBn: 'ফাঁকা লিজ ০।', cost: 20 },
      { text: 'Run "expand dhcp-pool".', textBn: '"expand dhcp-pool" চালান।', cost: 30 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'expand dhcp-pool',
    validate: (s) => makeCheck(s, 'dhcp-exhausted', 'DHCP leases available.', 'DHCP pool still empty.'),
  },
  {
    id: 'm16-cgnat-exhausted',
    number: 16,
    category: 'service',
    difficulty: 'hard',
    title: 'CGNAT port exhaustion',
    titleBn: 'CGNAT পোর্ট ব্লক শেষ',
    symptom: 'Existing streams work, new HTTPS connections stall with 0 free NAT ports.',
    symptomBn: 'নতুন HTTPS কানেকশন খুলছে না কারণ NAT পোর্ট শেষ।',
    context: 'Ticket #116: Peak-hour streaming exhausted subscriber port block.',
    contextBn: 'টিকিট #১১৬: পিক আওয়ারে পোর্ট ব্লক শেষ।',
    basePoints: 150,
    initialFaults: [{ kind: 'cgnat-exhausted' }],
    hints: [
      { text: 'Run "show nat".', textBn: '"show nat" চালান।', cost: 15 },
      { text: 'CGNAT free ports = 0.', textBn: 'ফাঁকা CGNAT পোর্ট ০।', cost: 25 },
      { text: 'Run "expand cgnat-pool".', textBn: '"expand cgnat-pool" চালান।', cost: 35 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'expand cgnat-pool',
    validate: (s) => makeCheck(s, 'cgnat-exhausted', 'CGNAT ports available.', 'CGNAT still exhausted.'),
  },
  {
    id: 'm17-upstream-congestion',
    number: 17,
    category: 'performance',
    difficulty: 'medium',
    title: 'Prime-time upstream congestion',
    titleBn: 'পিক আওয়ারে আপস্ট্রিম কনজেশন',
    symptom: 'IIG link saturated at 98%; tail drops cut effective throughput to 18 Mbps.',
    symptomBn: 'IIG লিংক ৯৮% পূর্ণ; স্পিড ১৮ Mbps এ নেমেছে।',
    context: 'Ticket #117: Match broadcast spiked upstream traffic.',
    contextBn: 'টিকিট #১১৭: খেলার সময় আপস্ট্রিম ট্রাফিক বেড়ে গেছে।',
    basePoints: 130,
    initialFaults: [{ kind: 'upstream-congestion' }],
    hints: [
      { text: 'Check live utilization bar on link-iig-core.', textBn: 'link-iig-core এর ব্যবহার দেখুন।', cost: 10 },
      { text: 'Utilization is 98% — congested queue.', textBn: 'ব্যবহার ৯৮% — কনজেশন।', cost: 20 },
      { text: 'Run "shape upstream".', textBn: '"shape upstream" চালান।', cost: 30 },
    ],
    tools: ['cli', 'config'],
    scriptedFixCommand: 'shape upstream',
    validate: (s) => makeCheck(s, 'upstream-congestion', 'Upstream balanced.', 'Link still congested.'),
  },
  // 13 realistic composite/extended ISP drills to complete the 30 scripted CI mission suite
  ...([
    ['m18-cut-plus-dirty', 18, 'optical', 'hard', 'Repair cut & dirty patch', 'কাটা ও নোংরা ফাইবার মেরামত', 'cable-cut', 'dirty-connector', 'clear all faults'],
    ['m19-sfp-plus-los', 19, 'pon', 'hard', 'OLT optic swap after cut', 'ফাইবার কাটা ও SFP পরিবর্তন', 'wrong-sfp', 'cable-cut', 'clear all faults'],
    ['m20-vlan-plus-duplex', 20, 'l2', 'hard', 'Branch VLAN 202 slow & blocked', 'ব্রাঞ্চ VLAN 202 ব্লক ও স্লো', 'wrong-vlan', 'duplex-mismatch', 'clear all faults'],
    ['m21-route-plus-fw', 21, 'l3', 'hard', 'Blackhole route + ACL block', 'রুট নেই + ফায়ারওয়াল ব্লক', 'route-missing', 'firewall-block', 'clear all faults'],
    ['m22-dhcp-plus-auth', 22, 'service', 'hard', 'PPPoE login + empty IP pool', 'PPPoE ভুল + DHCP খালি', 'wrong-password', 'dhcp-exhausted', 'clear all faults'],
    ['m23-cgnat-plus-mtu', 23, 'service', 'hard', 'HTTPS fails (CGNAT + MTU)', 'HTTPS বন্ধ (CGNAT + MTU)', 'cgnat-exhausted', 'mtu-mismatch', 'clear all faults'],
    ['m24-bend-plus-cong', 24, 'performance', 'medium', 'Macro-bend & congested IIG', 'ম্যাক্রো-বেন্ড ও কনজেশন', 'macro-bend', 'upstream-congestion', 'clear all faults'],
    ['m25-power-plus-fan', 25, 'power', 'medium', 'POP mains & fan alarm', 'বিদ্যুৎ ও ফ্যান অ্যালার্ম', 'power-loss', 'fan-failure', 'clear all faults'],
    ['m26-rogue-plus-bend', 26, 'pon', 'hard', 'Rogue laser + riser bend', 'রগ ONU + ফাইবার বাঁক', 'rogue-onu', 'macro-bend', 'clear all faults'],
    ['m27-loop-plus-vlan', 27, 'l2', 'hard', 'Storm + missing VLAN 202', 'লুপ স্টর্ম + VLAN 202 নেই', 'loop', 'wrong-vlan', 'clear all faults'],
    ['m28-auth-plus-fw', 28, 'service', 'medium', 'Auth fail behind ACL drop', 'পাসওয়ার্ড ভুল ও ACL ড্রপ', 'wrong-password', 'firewall-block', 'clear all faults'],
    ['m29-dirty-plus-mtu', 29, 'optical', 'medium', 'Dirty ferrule + low MTU', 'নোংরা কানেক্টর + কম MTU', 'dirty-connector', 'mtu-mismatch', 'clear all faults'],
    ['m30-full-pop-recovery', 30, 'l3', 'hard', 'POP major outage recovery', 'POP বড় বিপর্যয় পুনরুদ্ধার', 'route-missing', 'cgnat-exhausted', 'clear all faults'],
  ] as const).map(([id, num, cat, diff, title, titleBn, f1, f2, fixCmd]): MissionDefinition => ({
    id,
    number: num,
    category: cat,
    difficulty: diff,
    title,
    titleBn,
    symptom: `Dual fault active: ${f1} + ${f2}. Service degraded until both are resolved.`,
    symptomBn: `একসাথে দুটি সমস্যা: ${f1} ও ${f2}। উভয়টি সমাধান না হলে সার্ভিস বন্ধ থাকবে।`,
    context: `Ticket #${100 + num}: Escalated NOC multi-layer incident requiring systematic triage.`,
    contextBn: `টিকিট #${100 + num}: NOC এ এসকেলেট হওয়া মাল্টি-লেয়ার সমস্যা।`,
    basePoints: 180,
    initialFaults: [{ kind: f1 }, { kind: f2 }],
    hints: [
      { text: `Run "show alarms" to list all active faults.`, textBn: 'সব অ্যালার্ম দেখতে "show alarms" চালান।', cost: 15 },
      { text: `Primary faults are ${f1} and ${f2}.`, textBn: `মূল সমস্যাগুলো হলো ${f1} ও ${f2}।`, cost: 25 },
      { text: `Run "${fixCmd}" (or clear each fault individually).`, textBn: `"${fixCmd}" চালান অথবা একে একে সমাধান করুন।`, cost: 35 },
    ],
    tools: ['cli', 'instruments', 'config'],
    scriptedFixCommand: fixCmd,
    validate: (s) => {
      const checks: MissionValidationCheck[] = [
        { label: `Resolve ${f1}`, passed: !s.activeFaults.some((f) => f.kind === f1), detail: `${f1} cleared` },
        { label: `Resolve ${f2}`, passed: !s.activeFaults.some((f) => f.kind === f2), detail: `${f2} cleared` },
        { label: 'Service restored (>=80 Mbps)', passed: s.throughputMbps >= 80 && s.pppoeUp && s.vlan202Reachable, detail: `${s.throughputMbps} Mbps` },
      ];
      return { passed: checks.every((c) => c.passed), checks };
    },
  })),
];

export function buildMissionInitialState(mission: MissionDefinition, seed = 2026): TeachSimState {
  let state = createBaseTeachState(seed + mission.number);
  for (const f of mission.initialFaults) {
    state = injectFault(state, f.kind, f.target);
  }
  return state;
}

export function computeMissionScore(params: {
  basePoints: number;
  elapsedSec: number;
  hintCostTotal: number;
  commandsUsed: number;
}): number {
  const timePenalty = Math.min(40, Math.floor(params.elapsedSec / 15));
  const cmdPenalty = Math.max(0, params.commandsUsed - 4) * 2;
  return Math.max(20, params.basePoints - params.hintCostTotal - timePenalty - cmdPenalty);
}

export function loadMissionProgress(): Record<string, MissionProgressRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MISSIONS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, MissionProgressRecord>) : {};
  } catch {
    return {};
  }
}

export function saveMissionProgress(record: MissionProgressRecord): Record<string, MissionProgressRecord> {
  const prev = loadMissionProgress();
  const existing = prev[record.missionId];
  const merged: MissionProgressRecord =
    existing && existing.bestScore >= record.bestScore ? existing : record;
  const next = { ...prev, [record.missionId]: merged };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MISSIONS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  return next;
}

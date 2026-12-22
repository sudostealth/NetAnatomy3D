import type {
  LedBehaviorSpec,
  LedColor,
  LedDeviceType,
  LedRole,
  LedScenarioId,
  LedScenarioMeta,
} from './types';

export const ALL_LED_SCENARIOS: LedScenarioMeta[] = [
  {
    id: 'normal',
    labelEn: 'Normal',
    labelBn: 'স্বাভাবিক',
    severity: 'ok',
    visualPatternEn: 'PWR solid · SYS breathing/slow · LINK/PON active · LOS/ALM dark',
    visualPatternBn: 'PWR স্থির · SYS ধীর ব্লিঙ্ক · LINK/PON সচল · LOS/ALM বন্ধ',
    nocActionEn: 'Record baseline Rx power (-16 to -25 dBm for GPON) and confirm zero CRC/BIP8 errors.',
    nocActionBn: 'বেসলাইন Rx পাওয়ার (-16 থেকে -25 dBm GPON) নথিভুক্ত করুন এবং শূন্য CRC/BIP8 ত্রুটি নিশ্চিত করুন।',
    focusRoles: ['pwr', 'pon', 'link'],
  },
  {
    id: 'booting',
    labelEn: 'Booting',
    labelBn: 'বুট হচ্ছে',
    severity: 'info',
    visualPatternEn: 'Sequential POST: PWR blinks → SYS sweeps → Port LEDs flash → Ready',
    visualPatternBn: 'ক্রমিক POST: PWR ব্লিঙ্ক → SYS সুইপ → পোর্ট LED ফ্ল্যাশ → প্রস্তুত',
    nocActionEn: 'Wait 45–120 s for OS boot and routing/OMCI convergence before treating links as down.',
    nocActionBn: 'লিংক ডাউন ধরার আগে OS বুট ও OMCI/রাউটিং স্থির হতে ৪৫–১২০ সেকেন্ড অপেক্ষা করুন।',
    focusRoles: ['pwr', 'sys', 'usr'],
  },
  {
    id: 'link-down',
    labelEn: 'Link down',
    labelBn: 'লিংক ডাউন',
    severity: 'warn',
    visualPatternEn: 'PWR solid · Port/PON LINK dark · LOS dark',
    visualPatternBn: 'PWR স্থির · পোর্ট/PON লিংক বন্ধ · LOS বন্ধ',
    nocActionEn: 'Verify patch cord seating, check admin shutdown state, and inspect SFP EEPROM/DOM.',
    nocActionBn: 'প্যাচ কর্ড ঠিকমতো বসা আছে কিনা দেখুন, admin অবস্থা ও SFP EEPROM/DOM যাচাই করুন।',
    focusRoles: ['link', 'pon', 'fx'],
  },
  {
    id: 'link-flapping',
    labelEn: 'Link flapping',
    labelBn: 'লিংক ফ্ল্যাপিং',
    severity: 'warn',
    visualPatternEn: 'PWR solid · LINK/PON fast amber flash (4 Hz)',
    visualPatternBn: 'PWR স্থির · LINK/PON দ্রুত হলুদ ব্লিঙ্ক (৪ Hz)',
    nocActionEn: 'Clean fiber ferrules, check loose RJ45 latch, or swap marginal ONU power adapter.',
    nocActionBn: 'ফাইবার ফেরুল পরিষ্কার করুন, ঢিলা RJ45 ক্লিপ বা দুর্বল ONU অ্যাডাপ্টার পরীক্ষা করুন।',
    focusRoles: ['link', 'pon', 'fx'],
  },
  {
    id: '100m-negotiation',
    labelEn: '100M negotiation',
    labelBn: '100M নেগোসিয়েশন',
    severity: 'warn',
    visualPatternEn: 'LINK/LAN turns solid/flickering amber (degraded from 1G green)',
    visualPatternBn: 'LINK/LAN সবুজের বদলে হলুদ আলোয় জ্বলে (1G থেকে 100M-এ নামা)',
    nocActionEn: 'Run copper TDR cable-test: an open blue (4-5) or brown (7-8) pair forces 100M fallback.',
    nocActionBn: 'TDR কেবল-টেস্ট চালান: নীল (৪-৫) বা বাদামী (৭-৮) পেয়ার কাটা থাকলে 100M-এ নেমে যায়।',
    focusRoles: ['link', 'fx'],
  },
  {
    id: 'high-traffic',
    labelEn: 'High traffic',
    labelBn: 'উচ্চ ট্রাফিক',
    severity: 'info',
    visualPatternEn: 'LINK/PON/ACT LEDs flicker rapidly proportional to throughput load',
    visualPatternBn: 'থ্রুপুট লোড অনুযায়ী LINK/PON/ACT LED দ্রুত ঝিলিক দেয়',
    nocActionEn: 'Monitor interface utilization, CPU/ASIC queues, and optical Rx/CRC counters for congestion.',
    nocActionBn: 'কনজেশন দেখতে ইন্টারফেস লোড, CPU/ASIC কিউ ও অপটিক্যাল CRC কাউন্টার পর্যবেক্ষণ করুন।',
    focusRoles: ['link', 'act', 'pon'],
  },
  {
    id: 'los',
    labelEn: 'LOS',
    labelBn: 'LOS (সিগন্যাল লস)',
    severity: 'critical',
    visualPatternEn: 'LOS/ALM fast red blink (4 Hz) · PON dark · PWR solid',
    visualPatternBn: 'LOS/ALM দ্রুত লাল ব্লিঙ্ক (৪ Hz) · PON বন্ধ · PWR স্থির',
    nocActionEn: 'Inspect SC/APC cord, check bend radius (<30 mm), measure optical power with OPM/VFL.',
    nocActionBn: 'SC/APC কর্ড ও বাঁকানো ব্যাসার্ধ (<৩০ mm) পরীক্ষা করুন এবং OPM/VFL দিয়ে সিগন্যাল মাপুন।',
    focusRoles: ['los', 'alm', 'pon'],
  },
  {
    id: 'rogue-onu',
    labelEn: 'Rogue ONU',
    labelBn: 'Rogue ONU',
    severity: 'critical',
    visualPatternEn: 'LOS double-flash red · PON amber fast contention flash',
    visualPatternBn: 'LOS লাল ডাবল-ফ্ল্যাশ · PON দ্রুত হলুদ কনটেনশন ব্লিঙ্ক',
    nocActionEn: 'Run rogue-ONU detection on the OLT, disable suspect ONUs one-by-one, replace bad laser.',
    nocActionBn: 'OLT-তে rogue-ONU শনাক্ত চালান, সন্দেহভাজন ONU একে একে বন্ধ করে নষ্ট লেজার বদলান।',
    focusRoles: ['los', 'pon', 'alm'],
  },
  {
    id: 'overheat',
    labelEn: 'Overheat',
    labelBn: 'অতিরিক্ত গরম',
    severity: 'critical',
    visualPatternEn: 'SYS/USR/ALM fast red/amber flash · Cooling fans spin at 100% RPM',
    visualPatternBn: 'SYS/USR/ALM দ্রুত লাল/হলুদ ব্লিঙ্ক · ফ্যান ১০০% গতিতে ঘোরে',
    nocActionEn: 'Check fan RPM, clear dust from intake vents, inspect 10G copper SFP+ DOM temp (>75 °C).',
    nocActionBn: 'ফ্যান RPM ও এয়ার ভেন্টের ধুলা পরিষ্কার করুন এবং SFP+ DOM তাপমাত্রা (>৭৫ °C) যাচাই করুন।',
    focusRoles: ['alm', 'sys', 'usr'],
  },
  {
    id: 'psu-fail',
    labelEn: 'PSU failure',
    labelBn: 'PSU ব্যর্থতা',
    severity: 'critical',
    visualPatternEn: 'PWR2 off/red · PWR1 green · ALM slow amber blink (1 Hz)',
    visualPatternBn: 'PWR2 বন্ধ/লাল · PWR1 সবুজ · ALM ধীর হলুদ ব্লিঙ্ক (১ Hz)',
    nocActionEn: 'Check redundant AC/DC breaker, UPS feed, and swap faulted hot-plug PSU module.',
    nocActionBn: 'ব্যাকআপ AC/DC ব্রেকার, UPS লাইন পরীক্ষা করুন এবং নষ্ট PSU মডিউল প্রতিস্থাপন করুন।',
    focusRoles: ['pwr2', 'pwr', 'alm'],
  },
  {
    id: 'firmware-upgrade',
    labelEn: 'Firmware upgrade',
    labelBn: 'ফার্মওয়্যার আপগ্রেড',
    severity: 'warn',
    visualPatternEn: 'SYS/USR/PON double-flash amber/blue — DO NOT power cycle',
    visualPatternBn: 'SYS/USR/PON হলুদ/নীল ডাবল-ফ্ল্যাশ — পাওয়ার বন্ধ করবেন না',
    nocActionEn: 'Keep power uninterrupted until upgrade completes and automatic reboot settles.',
    nocActionBn: 'আপগ্রেড ও স্বয়ংক্রিয় রিবুট শেষ না হওয়া পর্যন্ত কোনোভাবেই বিদ্যুৎ সংযোগ কাটবেন না।',
    focusRoles: ['sys', 'usr', 'status'],
  },
];

export const SCENARIO_META_MAP: Record<LedScenarioId, LedScenarioMeta> = ALL_LED_SCENARIOS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<LedScenarioId, LedScenarioMeta>,
);

export function normalizeScenarioId(raw: string): LedScenarioId {
  switch (raw) {
    case 'overheating':
      return 'overheat';
    case 'flapping':
      return 'link-flapping';
    case 'normal':
    case 'booting':
    case 'link-down':
    case 'link-flapping':
    case '100m-negotiation':
    case 'high-traffic':
    case 'los':
    case 'rogue-onu':
    case 'overheat':
    case 'psu-fail':
    case 'firmware-upgrade':
      return raw;
    default:
      return 'normal';
  }
}

export function mapCategoryToLedDeviceType(category: string): LedDeviceType {
  switch (category) {
    case 'router':
      return 'router';
    case 'switch':
      return 'switch';
    case 'olt':
      return 'olt';
    case 'onu':
      return 'onu';
    case 'media-converter':
      return 'media-converter';
    case 'access-point':
      return 'access-point';
    case 'firewall':
      return 'firewall';
    case 'bras':
      return 'bras';
    case 'wlc':
      return 'wlc';
    case 'load-balancer':
      return 'load-balancer';
    case 'modem':
      return 'modem';
    case 'hub-repeater-bridge':
      return 'hub-repeater-bridge';
    case 'sdn-controller':
      return 'sdn-controller';
    case 'test-instrument':
      return 'test-instrument';
    case 'rack':
      return 'rack';
    case 'pdu':
      return 'pdu';
    case 'ups':
      return 'ups';
    case 'fan-tray':
      return 'fan-tray';
    case 'cable-management':
      return 'cable-management';
    case 'iot-gateway':
      return 'iot-gateway';
    case 'server-appliance':
      return 'server-appliance';
    default:
      return 'switch';
  }
}

export function inferLedRole(label: string, id = ''): LedRole {
  const s = `${label} ${id}`.toUpperCase();
  if (s.includes('PWR2') || s.includes('PSU2') || s.includes('PS2')) return 'pwr2';
  if (s.includes('PWR') || s.includes('POWER') || s.includes('DC') || s.includes('PSU1')) return 'pwr';
  if (s.includes('LOS')) return 'los';
  if (s.includes('ALM') || s.includes('ALARM') || s.includes('FAULT') || s.includes('ERR')) return 'alm';
  if (s.includes('PON')) return 'pon';
  if (s.includes('FX')) return 'fx';
  if (s.includes('USR') || s.includes('USER')) return 'usr';
  if (s.includes('SYS') || s.includes('RUN') || s.includes('NET')) return 'sys';
  if (s.includes('WLAN') || s.includes('WIFI') || s.includes('2.4G') || s.includes('5G')) return 'wlan';
  if (s.includes('WPS')) return 'wps';
  if (s.includes('TEL') || s.includes('POTS') || s.includes('FXS')) return 'tel';
  if (s.includes('USB')) return 'usb';
  if (s.includes('MGMT')) return 'mgmt';
  if (s.includes('ACT')) return 'act';
  if (s.includes('LINK') || s.includes('LAN') || s.includes('WAN') || s.includes('ETH') || s.includes('SFP')) return 'link';
  if (s.includes('STATUS') || s.includes('RING')) return 'status';
  return 'generic';
}

export function normalizeBaseLedColor(rawColor: string): LedColor {
  const c = rawColor.toLowerCase();
  if (c.includes('blue') || c.includes('cyan')) return 'blue';
  if (c.includes('amber') || c.includes('yellow') || c.includes('orange')) return 'amber';
  if (c.includes('red')) return 'red';
  if (c.includes('white')) return 'white';
  return 'green';
}

function makeSpec(
  color: LedColor,
  pattern: LedBehaviorSpec['pattern'],
  tone: LedBehaviorSpec['tone'],
  stateLabelEn: string,
  stateLabelBn: string,
  meaningEn: string,
  meaningBn: string,
  documented: boolean,
): LedBehaviorSpec {
  return { color, pattern, tone, stateLabelEn, stateLabelBn, meaningEn, meaningBn, documented };
}

/**
 * Resolves exact LED visual behavior for any (deviceType, role, scenario).
 * Never throws; always returns a deterministic spec marked documented or generic.
 */
export function resolveLedBehavior(
  deviceType: LedDeviceType,
  role: LedRole,
  scenario: LedScenarioId,
  baseColor: LedColor = 'green',
  powerOn = true,
  isVerified = false,
): LedBehaviorSpec {
  if (!powerOn) {
    return makeSpec(
      baseColor,
      'off',
      'off',
      'Off',
      'বন্ধ',
      'No chassis power',
      'পাওয়ার বন্ধ আছে',
      true,
    );
  }

  // Documented baseline behaviors per role
  const vendorStandardRole =
    role === 'pwr' ||
    role === 'pwr2' ||
    role === 'pon' ||
    role === 'los' ||
    role === 'alm' ||
    role === 'link' ||
    role === 'act' ||
    role === 'fx' ||
    role === 'sys' ||
    role === 'usr' ||
    role === 'status';

  // Mark less-common scenario/device combinations explicitly as generic
  const isGenericScenario =
    !isVerified ||
    !vendorStandardRole ||
    scenario === 'firmware-upgrade' ||
    scenario === 'high-traffic' ||
    (scenario === '100m-negotiation' && (deviceType === 'olt' || deviceType === 'access-point')) ||
    (scenario === 'rogue-onu' && deviceType !== 'olt' && deviceType !== 'onu');

  const docFlag = !isGenericScenario;

  // Power rails
  if (role === 'pwr2') {
    if (scenario === 'psu-fail') {
      return makeSpec('red', 'off', 'fail', 'Off (PSU2 Failed)', 'বন্ধ (PSU2 ব্যর্থ)', 'Secondary power feed lost', 'দ্বিতীয় পাওয়ার সাপ্লাই বিচ্ছিন্ন', true);
    }
    if (scenario === 'booting') {
      return makeSpec('green', 'slow', 'info', 'Slow Blink (POST)', 'ধীর ব্লিঙ্ক (POST)', 'Checking backup rail', 'ব্যাকআপ রেইল পরীক্ষা হচ্ছে', docFlag);
    }
    return makeSpec(baseColor === 'blue' ? 'blue' : 'green', 'solid', 'ok', 'Solid', 'স্থির জ্বলছে', 'Backup PSU rail healthy', 'ব্যাকআপ PSU স্বাভাবিক', docFlag);
  }

  if (role === 'pwr') {
    if (scenario === 'psu-fail') {
      return makeSpec(
        deviceType === 'router' ||
          deviceType === 'olt' ||
          deviceType === 'switch' ||
          deviceType === 'firewall' ||
          deviceType === 'bras' ||
          deviceType === 'load-balancer' ||
          deviceType === 'sdn-controller'
          ? 'amber'
          : 'red',
        'slow',
        'warn',
        'Slow Blink (Degraded)',
        'ধীর ব্লিঙ্ক (সমস্যা)',
        'Primary rail degraded or backup missing',
        'প্রধান বা ব্যাকআপ পাওয়ারে ত্রুটি',
        docFlag,
      );
    }
    if (scenario === 'booting') {
      return makeSpec('green', 'slow', 'info', 'Power POST', 'পাওয়ার POST', 'Power rails stabilizing', 'পাওয়ার রেইল স্থির হচ্ছে', docFlag);
    }
    if (scenario === 'firmware-upgrade') {
      return makeSpec(baseColor === 'blue' ? 'blue' : 'green', 'solid', 'info', 'Solid (Do not unplug)', 'স্থির (বন্ধ করবেন না)', 'Keep power on during flash', 'ফ্ল্যাশের সময় পাওয়ার চালু রাখুন', docFlag);
    }
    const pwrCol = deviceType === 'access-point' ? 'white' : baseColor === 'blue' ? 'blue' : 'green';
    return makeSpec(pwrCol, 'solid', 'ok', 'Solid', 'স্থির জ্বলছে', 'Power rail nominal', 'পাওয়ার স্বাভাবিক', docFlag);
  }

  // LOS / Alarm / Fault LEDs
  if (role === 'los' || role === 'alm') {
    if (scenario === 'los') {
      return makeSpec('red', 'fast', 'fail', 'Red Fast (4 Hz)', 'লাল দ্রুত (৪ Hz)', 'Loss of incoming optical signal', 'অপটিক্যাল সিগন্যাল হারিয়েছে', true);
    }
    if (scenario === 'rogue-onu') {
      return makeSpec('red', 'double-flash', 'fail', 'Red Double-Flash', 'লাল ডাবল-ফ্ল্যাশ', 'Rogue ONU laser contention', 'Rogue ONU লেজার সংঘর্ষ', docFlag);
    }
    if (scenario === 'overheat') {
      return makeSpec('red', 'fast', 'fail', 'Red Thermal Alert', 'লাল তাপমাত্রা সতর্কতা', 'Chassis/optic temp above limit', 'চ্যাসিস/অপটিক অতিরিক্ত গরম', docFlag);
    }
    if (scenario === 'psu-fail') {
      return makeSpec('amber', 'slow', 'warn', 'Amber Slow (1 Hz)', 'হলুদ ধীর (১ Hz)', 'Redundant power alarm', 'রিডান্ড্যান্ট পাওয়ার অ্যালার্ম', docFlag);
    }
    if (scenario === 'booting') {
      return makeSpec('amber', 'double-flash', 'info', 'Self-Test Flash', 'সেলফ-টেস্ট ফ্ল্যাশ', 'POST LED check', 'POST LED পরীক্ষা', docFlag);
    }
    if (scenario === 'firmware-upgrade') {
      return makeSpec('amber', 'double-flash', 'warn', 'Upgrade Active', 'আপগ্রেড চলছে', 'Flash write in progress', 'ফার্মওয়্যার লেখা হচ্ছে', false);
    }
    return makeSpec('red', 'off', 'ok', 'Off (Healthy)', 'বন্ধ (স্বাভাবিক)', 'No active fault alarm', 'কোনো ত্রুটি অ্যালার্ম নেই', true);
  }

  // PON Optical LED
  if (role === 'pon') {
    if (scenario === 'los' || scenario === 'link-down') {
      return makeSpec('green', 'off', 'fail', 'Off (No Sync)', 'বন্ধ (সিঙ্ক নেই)', 'No optical downstream carrier', 'ডাউনস্ট্রিম অপটিক্যাল সিগন্যাল নেই', true);
    }
    if (scenario === 'rogue-onu') {
      return makeSpec('amber', 'fast', 'fail', 'Amber Fast (Contention)', 'হলুদ দ্রুত (সংঘর্ষ)', 'Upstream 1310 nm jammed', 'আপস্ট্রিম ১৩১০ nm ব্যাহত', docFlag);
    }
    if (scenario === 'link-flapping') {
      return makeSpec('amber', 'fast', 'warn', 'Amber Fast (4 Hz)', 'হলুদ দ্রুত (৪ Hz)', 'Intermittent optical ranging drops', 'বারবার অপটিক্যাল সংযোগ বিচ্ছিন্ন', docFlag);
    }
    if (scenario === 'high-traffic') {
      return makeSpec('green', 'random', 'ok', 'Rapid Flicker', 'দ্রুত ঝিলিক', 'Heavy PON burst traffic', 'উচ্চ PON বার্স্ট ট্রাফিক', docFlag);
    }
    if (scenario === 'booting') {
      return makeSpec('green', 'slow', 'info', 'Ranging...', 'রেঞ্জিং চলছে...', 'Waiting for OLT discovery', 'OLT ডিসকভারি অপেক্ষমাণ', docFlag);
    }
    if (scenario === 'firmware-upgrade') {
      return makeSpec('amber', 'double-flash', 'warn', 'Flashing', 'ফ্ল্যাশিং', 'Updating firmware image', 'ফার্মওয়্যার আপডেট হচ্ছে', false);
    }
    if (scenario === 'overheat') {
      return makeSpec('amber', 'solid', 'warn', 'Solid Amber (Hot)', 'স্থির হলুদ (গরম)', 'Optic approaching thermal limit', 'অপটিক তাপমাত্রা সীমার কাছাকাছি', docFlag);
    }
    return makeSpec('green', 'random', 'ok', 'Active (Green)', 'সচল (সবুজ)', 'PON registered & passing traffic', 'PON নিবন্ধিত ও ডেটা চালু', true);
  }

  // Link / Activity / Fiber FX LEDs
  if (role === 'link' || role === 'act' || role === 'fx' || role === 'mgmt') {
    if (scenario === 'link-down' || scenario === 'los') {
      return makeSpec('green', 'off', 'warn', 'Off (Down)', 'বন্ধ (ডাউন)', 'No carrier detected on port', 'পোর্টে কোনো লিংক নেই', true);
    }
    if (scenario === '100m-negotiation') {
      return makeSpec('amber', 'random', 'warn', 'Amber (100M)', 'হলুদ (100M)', 'Degraded to 100BASE-TX (check pairs 4-5, 7-8)', '100M-এ নেমে গেছে (৪-৫, ৭-৮ পিন দেখুন)', docFlag);
    }
    if (scenario === 'link-flapping') {
      return makeSpec('amber', 'fast', 'warn', 'Amber Fast (4 Hz)', 'হলুদ দ্রুত (৪ Hz)', 'Rapid link up/down flaps', 'দ্রুত লিংক আসা-যাওয়া করছে', docFlag);
    }
    if (scenario === 'high-traffic') {
      return makeSpec('green', 'random', 'ok', 'High Activity', 'উচ্চ ডেটা প্রবাহ', 'Sustained packet throughput', 'একটানা উচ্চ প্যাকেট প্রবাহ', docFlag);
    }
    if (scenario === 'booting') {
      return makeSpec('green', 'double-flash', 'info', 'PHY Init', 'PHY শুরু হচ্ছে', 'Initializing Ethernet PHY', 'ইথারনেট PHY প্রস্তুত হচ্ছে', docFlag);
    }
    if (scenario === 'rogue-onu') {
      return makeSpec('amber', 'slow', 'warn', 'Amber Slow', 'হলুদ ধীর', 'PON contention affecting traffic', 'PON সমস্যায় ট্রাফিক বিঘ্নিত', docFlag);
    }
    if (scenario === 'firmware-upgrade') {
      return makeSpec('blue', 'slow', 'info', 'Slow Blue', 'ধীর নীল', 'Upgrade hold', 'আপগ্রেড চলাকালে অপেক্ষমাণ', false);
    }
    return makeSpec(baseColor === 'amber' ? 'amber' : 'green', role === 'act' ? 'random' : 'solid', 'ok', 'Link Up', 'লিংক সচল', 'Carrier locked at rated speed', 'পূর্ণ গতিতে লিংক সচল', docFlag);
  }

  // System / User / Status / Ring LEDs
  if (role === 'sys' || role === 'usr' || role === 'status' || role === 'generic') {
    if (scenario === 'booting') {
      return makeSpec('blue', 'fast', 'info', 'Boot Sweep (4 Hz)', 'বুট সুইপ (৪ Hz)', 'Loading OS kernel & config', 'OS কার্নেল ও কনফিগ লোড হচ্ছে', docFlag);
    }
    if (scenario === 'firmware-upgrade') {
      return makeSpec('amber', 'double-flash', 'warn', 'Double-Flash (Upgrade)', 'ডাবল-ফ্ল্যাশ (আপগ্রেড)', 'Do not power off during flash', 'আপগ্রেডের সময় পাওয়ার কাটবেন না', false);
    }
    if (scenario === 'overheat') {
      return makeSpec('red', 'fast', 'fail', 'Red Fast (Overheat)', 'লাল দ্রুত (গরম)', 'CPU/chassis temperature critical', 'তাপমাত্রা বিপজ্জনক সীমায়', docFlag);
    }
    if (scenario === 'psu-fail') {
      return makeSpec('amber', 'slow', 'warn', 'Amber Slow (PSU)', 'হলুদ ধীর (PSU)', 'Power redundancy lost', 'ব্যাকআপ পাওয়ার নেই', docFlag);
    }
    if (scenario === 'los' || scenario === 'rogue-onu') {
      return makeSpec('amber', 'slow', 'warn', 'Amber Alert', 'হলুদ সতর্কতা', 'Upstream/optical fault active', 'আপস্ট্রিম/অপটিক্যাল ত্রুটি সক্রিয়', docFlag);
    }
    if (scenario === 'link-flapping') {
      return makeSpec('amber', 'fast', 'warn', 'Amber Warning', 'হলুদ সতর্কতা', 'Interface flapping detected', 'ইন্টারফেস ফ্ল্যাপ শনাক্ত হয়েছে', docFlag);
    }
    if (scenario === 'high-traffic') {
      return makeSpec(deviceType === 'access-point' ? 'blue' : 'green', 'breathing', 'ok', 'Breathing (Load)', 'ব্রিথিং (লোড)', 'Active high load', 'উচ্চ লোডে স্বাভাবিক চলছে', docFlag);
    }
    const okColor = deviceType === 'access-point' ? 'blue' : baseColor;
    return makeSpec(okColor, role === 'status' ? 'breathing' : 'slow', 'ok', role === 'status' ? 'Breathing' : 'Heartbeat (1 Hz)', role === 'status' ? 'ব্রিথিং' : 'হার্টবিট (১ Hz)', 'System CPU running normally', 'সিস্টেম স্বাভাবিক চলছে', docFlag);
  }

  // WLAN / WPS / TEL / USB secondary LEDs
  if (scenario === 'booting') {
    return makeSpec('blue', 'double-flash', 'info', 'Init', 'শুরু হচ্ছে', 'Peripheral initializing', 'পেরিফেরাল চালু হচ্ছে', false);
  }
  if (scenario === 'firmware-upgrade') {
    return makeSpec('amber', 'double-flash', 'warn', 'Upgrade', 'আপগ্রেড', 'Firmware flashing', 'ফার্মওয়্যার আপডেট হচ্ছে', false);
  }
  if (scenario === 'overheat') {
    return makeSpec('amber', 'off', 'warn', 'Off (Thermal Save)', 'বন্ধ (তাপ সুরক্ষা)', 'Disabled to reduce heat', 'তাপ কমাতে বন্ধ আছে', false);
  }
  if (scenario === 'high-traffic' && role === 'wlan') {
    return makeSpec('green', 'random', 'ok', 'Active Wi-Fi', 'সক্রিয় Wi-Fi', 'Heavy wireless traffic', 'উচ্চ ওয়্যারলেস ট্রাফিক', docFlag);
  }
  if (role === 'wps' && scenario === 'normal') {
    return makeSpec('green', 'off', 'off', 'Idle', 'নিষ্ক্রিয়', 'WPS pairing inactive', 'WPS পেয়ারিং বন্ধ', docFlag);
  }
  if (role === 'usb' && scenario === 'normal') {
    return makeSpec('green', 'off', 'off', 'No Device', 'সংযুক্ত নয়', 'No USB peripheral inserted', 'কোনো USB ডিভাইস নেই', docFlag);
  }
  return makeSpec(baseColor, role === 'wlan' ? 'random' : 'solid', 'ok', 'Ready', 'প্রস্তুত', 'Peripheral enabled', 'পেরিফেরাল সক্রিয়', docFlag);
}

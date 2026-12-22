import type { AppLanguage } from '../../store/useAppStore';
import type {
  CompatibilityRuleData,
  FaultScenarioData,
  GlossaryEntryData,
  LessonData,
} from '../schemas';
import rulesBn from './bn/rules.json';
import glossaryBn from './bn/glossary.json';
import faultsBn from './bn/faults.json';
import lessonsBn from './bn/lessons.json';
import partsBn from './bn/parts.json';

type RuleOverlay = Record<
  string,
  { title?: string; description?: string; fixSuggestion?: string }
>;

type GlossaryOverlay = Record<
  string,
  { fullName?: string; definition?: string; ispContext?: string }
>;

type FaultOverlay = Record<
  string,
  {
    title?: string;
    symptom?: string;
    ticketContext?: string;
    badgeTitle?: string;
    rootCauseExplanation?: string;
    nocResolution?: string[];
    inspectableParts?: Record<
      string,
      { label?: string; readingLabel?: string; observation?: string }
    >;
    choices?: Record<string, { label?: string; feedback?: string }>;
  }
>;

type LessonOverlay = Record<
  string,
  {
    title?: string;
    subtitle?: string;
    badgeTitle?: string;
    summary?: string;
    sections?: Array<{ heading?: string; body?: string; keyRule?: string }>;
    cameraHint?: string;
    tryIt?: { prompt?: string; hint?: string };
    quiz?: Record<
      string,
      { question?: string; options?: string[]; explanation?: string }
    >;
  }
>;

type PartOverlay = Record<
  string,
  {
    title?: string;
    subtitle?: string;
    whatIsIt?: string;
    whereUsedInIsp?: string;
    howToIdentify?: string;
    commonFaults?: string[];
    explodeLabels?: string[];
    hotspots?: Record<string, { label?: string; description?: string }>;
  }
>;

const RULES_BN = rulesBn as RuleOverlay;
const GLOSSARY_BN = glossaryBn as GlossaryOverlay;
const FAULTS_BN = faultsBn as FaultOverlay;
const LESSONS_BN = lessonsBn as LessonOverlay;
const PARTS_BN = partsBn as PartOverlay;

export function localizeRule(rule: CompatibilityRuleData, lang: AppLanguage): CompatibilityRuleData {
  if (lang !== 'bn') return rule;
  const ov = RULES_BN[rule.id];
  if (!ov) return rule;
  return {
    ...rule,
    title: ov.title || rule.title,
    description: ov.description || rule.description,
    fixSuggestion: ov.fixSuggestion || rule.fixSuggestion,
  };
}

export function localizeGlossaryEntry(
  entry: GlossaryEntryData,
  lang: AppLanguage,
): GlossaryEntryData {
  if (lang !== 'bn') return entry;
  const ov = GLOSSARY_BN[entry.id];
  if (!ov) return entry;
  return {
    ...entry,
    fullName: ov.fullName || entry.fullName,
    definition: ov.definition || entry.definition,
    ispContext: ov.ispContext || entry.ispContext,
  };
}

export function localizeFaultScenario(
  fault: FaultScenarioData,
  lang: AppLanguage,
): FaultScenarioData {
  if (lang !== 'bn') return fault;
  const ov = FAULTS_BN[fault.id];
  if (!ov) return fault;
  return {
    ...fault,
    title: ov.title || fault.title,
    symptom: ov.symptom || fault.symptom,
    ticketContext: ov.ticketContext || fault.ticketContext,
    badgeTitle: ov.badgeTitle || fault.badgeTitle,
    rootCauseExplanation: ov.rootCauseExplanation || fault.rootCauseExplanation,
    nocResolution: ov.nocResolution?.length ? ov.nocResolution : fault.nocResolution,
    inspectableParts: fault.inspectableParts.map((part) => {
      const pOv = ov.inspectableParts?.[part.id];
      if (!pOv) return part;
      return {
        ...part,
        label: pOv.label || part.label,
        readingLabel: pOv.readingLabel || part.readingLabel,
        observation: pOv.observation || part.observation,
      };
    }),
    choices: fault.choices.map((choice) => {
      const cOv = ov.choices?.[choice.id];
      if (!cOv) return choice;
      return {
        ...choice,
        label: cOv.label || choice.label,
        feedback: cOv.feedback || choice.feedback,
      };
    }),
  };
}

export function localizeLesson(lesson: LessonData, lang: AppLanguage): LessonData {
  if (lang !== 'bn') return lesson;
  const ov = LESSONS_BN[lesson.id];
  if (!ov) return lesson;
  return {
    ...lesson,
    title: ov.title || lesson.title,
    subtitle: ov.subtitle || lesson.subtitle,
    badgeTitle: ov.badgeTitle || lesson.badgeTitle,
    summary: ov.summary || lesson.summary,
    sections: lesson.sections.map((sec, idx) => {
      const sOv = ov.sections?.[idx];
      if (!sOv) return sec;
      return {
        ...sec,
        heading: sOv.heading || sec.heading,
        body: sOv.body || sec.body,
        keyRule: sOv.keyRule || sec.keyRule,
      };
    }),
    scene: {
      ...lesson.scene,
      cameraHint: ov.cameraHint || lesson.scene.cameraHint,
    },
    tryIt: {
      ...lesson.tryIt,
      prompt: ov.tryIt?.prompt || lesson.tryIt.prompt,
      hint: ov.tryIt?.hint || lesson.tryIt.hint,
    },
    quiz: lesson.quiz.map((q) => {
      const qOv = ov.quiz?.[q.id];
      if (!qOv) return q;
      return {
        ...q,
        question: qOv.question || q.question,
        options: qOv.options?.length === q.options.length ? qOv.options : q.options,
        explanation: qOv.explanation || q.explanation,
      };
    }),
  };
}

interface LocalizablePart {
  id: string;
  title: string;
  subtitle: string;
  whatIsIt: string;
  whereUsedInIsp: string;
  howToIdentify: string | string[];
  commonFaults: string[];
  explodeSequence: Array<{ label: string }>;
  hotspots: Array<{ id: string; label: string }>;
}

export function localizePart<T extends LocalizablePart>(part: T, lang: AppLanguage): T {
  if (lang !== 'bn') return part;
  const ov = PARTS_BN[part.id];
  if (!ov) return part;
  const nextHowToIdentify = ov.howToIdentify
    ? Array.isArray(part.howToIdentify)
      ? [ov.howToIdentify]
      : ov.howToIdentify
    : part.howToIdentify;
  return {
    ...part,
    title: ov.title || part.title,
    subtitle: ov.subtitle || part.subtitle,
    whatIsIt: ov.whatIsIt || part.whatIsIt,
    whereUsedInIsp: ov.whereUsedInIsp || part.whereUsedInIsp,
    howToIdentify: nextHowToIdentify,
    commonFaults: ov.commonFaults?.length ? ov.commonFaults : part.commonFaults,
    explodeSequence: part.explodeSequence.map((item, idx) => ({
      ...item,
      label: ov.explodeLabels?.[idx] || item.label,
    })),
    hotspots: part.hotspots.map((h) => {
      const hOv = ov.hotspots?.[h.id];
      if (!hOv) return h;
      return {
        ...h,
        label: hOv.label || h.label,
      };
    }),
  };
}

const ROLE_BN_MAP: Record<string, string> = {
  'Core Router': 'কোর রাউটার',
  'Edge Router': 'এজ রাউটার',
  'BRAS / Core Router': 'BRAS / কোর রাউটার',
  'Access Switch': 'অ্যাক্সেস সুইচ',
  'Aggregation Switch': 'অ্যাগ্রিগেশন সুইচ',
  'GPON OLT': 'GPON OLT',
  'EPON OLT': 'EPON OLT',
  'XPON ONU': 'XPON ONU',
  'GPON ONU': 'GPON ONU',
  'EPON ONU': 'EPON ONU',
  'Media Converter': 'মিডিয়া কনভার্টার',
  'PLC Splitter': 'PLC স্প্লিটার',
  'Access Point': 'অ্যাক্সেস পয়েন্ট',
  'Dual-Band AC1200 GPON HGU Home Gateway ONT': 'ডুয়াল-ব্যান্ড AC1200 GPON HGU হোম গেটওয়ে ONT',
  'Pure Layer-2 GPON Bridge SFU ONU': 'পিওর লেয়ার-২ GPON ব্রিজ SFU ONU',
  'Compact EPON Access Platform': 'কমপ্যাক্ট EPON অ্যাক্সেস প্ল্যাটফর্ম',
  'Asymmetric Unbalanced Tap Coupler for Daisy-Chained Road FTTH': 'ডেইজি-চেইন FTTH রাস্তার জন্য আনব্যালান্সড ট্যাপ কাপলার',
  'Benchtop physical-layer calibration fixture showing copper, SC/APC, and SFP+ MSA port geometry at 1:1 scale.': '১:১ স্কেলে কপার, SC/APC ও SFP+ MSA পোর্ট জ্যামিতি যাচাইয়ের ক্যালিব্রেশন ফিক্সচার।',
  'Router': 'রাউটার',
  'Switch': 'সুইচ',
  'ONU': 'ONU',
  'OLT': 'OLT',
  'Firewall': 'ফায়ারওয়াল',
  'BRAS/BNG': 'BRAS/BNG',
  'Access Controller / WLC': 'অ্যাক্সেস কন্ট্রোলার / WLC',
  'Load Balancer': 'লোড ব্যালান্সার',
  'Modem / CPE': 'মডেম / CPE',
  'SDN Controller': 'SDN কন্ট্রোলার',
  'ODF': 'ODF',
  'Patch Panel': 'প্যাচ প্যানেল',
  'Optical Attenuator': 'অপটিক্যাল অ্যাটেনুয়েটর',
  'WDM Coupler': 'WDM কাপলার',
  'Splice Closure': 'স্প্লাইস ক্লোজার',
  'FDB / NAP Box': 'FDB / NAP বক্স',
  'Coaxial Splitter': 'কোএক্সিয়াল স্প্লিটার',
  'Test Instrument': 'টেস্ট যন্ত্রপাতি',
  '19-inch Rack': '১৯-ইঞ্চি র‍্যাক',
  'PDU': 'PDU',
  'UPS': 'UPS',
  'Fan Tray': 'ফ্যান ট্রে',
  'Cable Management': 'কেবল ম্যানেজমেন্ট',
  'IoT Gateway': 'IoT গেটওয়ে',
  'Service Appliance': 'সার্ভিস অ্যাপ্লায়েন্স',
  'Legacy Layer-1 Ethernet Hub (Shared Collision Domain)': 'পুরনো লেয়ার-১ ইথারনেট হাব (শেয়ার্ড কলিশন ডোমেইন)',
  'Inline Ethernet Copper Repeater / Extender': 'ইনলাইন ইথারনেট কপার রিপিটার / এক্সটেন্ডার',
  'Inline Optical Repeater / O-E-O 3R Regenerator': 'ইনলাইন অপটিক্যাল রিপিটার / O-E-O 3R রিজেনারেটর',
  'Transparent Layer-2 Bridge (Collision-Domain Separator)': 'ট্রান্সপারেন্ট লেয়ার-২ ব্রিজ (কলিশন-ডোমেইন পৃথককারী)',
  'Residential / SME Edge Gateway (NAT + DHCP + Wi-Fi)': 'হোম / SME এজ গেটওয়ে (NAT + DHCP + Wi-Fi)',
  'Branch / Enterprise Next-Generation Firewall (NGFW) & SD-WAN Edge': 'ব্রাঞ্চ / এন্টারপ্রাইজ নেক্সট-জেনারেশন ফায়ারওয়াল (NGFW) ও SD-WAN এজ',
  'Carrier BRAS / BNG Chassis (PPPoE / IPoE Subscriber Termination)': 'ক্যারিয়ার BRAS / BNG চ্যাসিস (PPPoE / IPoE গ্রাহক টার্মিনেশন)',
  'Hardware Wireless LAN Controller (WLC) for Managed APs': 'ম্যানেজড AP-এর জন্য হার্ডওয়্যার ওয়্যারলেস LAN কন্ট্রোলার (WLC)',
  'Hardware Application Delivery Controller (L4–L7 Load Balancer)': 'হার্ডওয়্যার অ্যাপ্লিকেশন ডেলিভারি কন্ট্রোলার (L4–L7 লোড ব্যালান্সার)',
  'Legacy Copper Broadband VDSL2+ Modem / Bridge CPE': 'কপার ব্রডব্যান্ড VDSL2+ মডেম / ব্রিজ CPE',
  'HFC Coaxial Cable Broadband Modem (DOCSIS 3.1)': 'HFC কোএক্সিয়াল কেবল ব্রডব্যান্ড মডেম (DOCSIS 3.1)',
  '1U SDN Controller & Network Automation Appliance': '1U SDN কন্ট্রোলার ও নেটওয়ার্ক অটোমেশন অ্যাপ্লায়েন্স',
  'Rackmount Optical Distribution Frame (ODF · 24F SC/APC)': 'র‍্যাকমাউন্ট অপটিক্যাল ডিস্ট্রিবিউশন ফ্রেম (ODF · 24F SC/APC)',
  '1U Slidable Fiber Patch Panel (LC/UPC · 2× CCH Panels)': '1U স্লাইডেবল ফাইবার প্যাচ প্যানেল (LC/UPC · ২× CCH প্যানেল)',
  '1U 24-Port Cat6 Unshielded RJ45 Patch Panel': '1U ২৪-পোর্ট Cat6 আনশিল্ডেড RJ45 প্যাচ প্যানেল',
  'Fixed 5 dB Inline SC/APC Optical Attenuator': 'ফিক্সড ৫ dB ইনলাইন SC/APC অপটিক্যাল অ্যাটেনুয়েটর',
  'Fixed 10 dB Inline SC/APC Optical Attenuator': 'ফিক্সড ১০ dB ইনলাইন SC/APC অপটিক্যাল অ্যাটেনুয়েটর',
  'Variable Optical Attenuator (0–30 dB Manual Dial · LC/UPC)': 'ভ্যারিয়েবল অপটিক্যাল অ্যাটেনুয়েটর (০–৩০ dB ম্যানুয়াল ডায়াল · LC/UPC)',
  'Passive 8-Channel CWDM Optical Multiplexer / Demultiplexer': 'প্যাসিভ ৮-চ্যানেল CWDM অপটিক্যাল মাল্টিপ্লেক্সার / ডিমাল্টিপ্লেক্সার',
  'Dense WDM (100 GHz C-Band) LGX Mux/Demux Module': 'ডেন্স WDM (১০০ GHz C-ব্যান্ড) LGX মাক্স/ডিমাক্স মডিউল',
  'Passive PON + CATV Overlay WDM Filter (FWDM)': 'প্যাসিভ PON + CATV ওভারলে WDM ফিল্টার (FWDM)',
  'Outdoor Aerial / Manhole Fiber Optic Splice Closure (96F)': 'আউটডোর এরিয়াল / ম্যানহোল ফাইবার অপটিক স্প্লাইস ক্লোজার (96F)',
  'Last-Mile FTTH Fiber Distribution Box / NAP (1×16 Splitter)': 'লাস্ট-মাইল FTTH ফাইবার ডিস্ট্রিবিউশন বক্স / NAP (১×১৬ স্প্লিটার)',
  '75Ω F-Type 4-Way CATV / DOCSIS Coaxial Splitter': '৭৫Ω F-টাইপ ৪-ওয়ে CATV / DOCSIS কোএক্সিয়াল স্প্লিটার',
  'Handheld FTTH Optical Power Meter (OPM)': 'হ্যান্ডহেল্ড FTTH অপটিক্যাল পাওয়ার মিটার (OPM)',
  'Handheld Stabilized Optical Light Source (OLS)': 'হ্যান্ডহেল্ড স্ট্যাবিলাইজড অপটিক্যাল লাইট সোর্স (OLS)',
  'Handheld FTTH / PON OTDR (Optical Time-Domain Reflectometer)': 'হ্যান্ডহেল্ড FTTH / PON OTDR (অপটিক্যাল টাইম-ডোমেইন রিফ্লেক্টোমিটার)',
  'Handheld 650 nm Red Laser Visual Fault Locator (VFL)': 'হ্যান্ডহেল্ড ৬৫০ nm লাল লেজার ভিজ্যুয়াল ফল্ট লোকেটর (VFL)',
  'Non-Intrusive Live Optical Fiber Identifier (800–1700 nm)': 'নন-ইনট্রুসিভ লাইভ অপটিক্যাল ফাইবার আইডেন্টিফায়ার (৮০০–১৭০০ nm)',
  'Handheld Copper / PoE / Coax Network Cable Tester': 'হ্যান্ডহেল্ড কপার / PoE / কোএক্স নেটওয়ার্ক কেবল টেস্টার',
  '1U Hardware Protocol Analyzer / Inline Packet Capture Sniffer': '1U হার্ডওয়্যার প্রোটোকল অ্যানালাইজার / প্যাকেট ক্যাপচার স্নিফার',
  '42U 19-Inch Data Center / ISP POP Server Rack Cabinet': '42U ১৯-ইঞ্চি ডেটা সেন্টার / ISP POP সার্ভার র‍্যাক ক্যাবিনেট',
  '1U Horizontal Rack Power Distribution Unit (12× IEC C13)': '1U হরাইজন্টাল র‍্যাক পাওয়ার ডিস্ট্রিবিউশন ইউনিট (১২× IEC C13)',
  '2U Online Double-Conversion Rackmount UPS (Zero Transfer Time)': '2U অনলাইন ডাবল-কনভার্সন র‍্যাকমাউন্ট UPS (জিরো ট্রান্সফার টাইম)',
  '1U Active Exhaust / Rack Cabinet Fan Tray': '1U অ্যাক্টিভ এক্সহস্ট / র‍্যাক ক্যাবিনেট ফ্যান ট্রে',
  '1U Horizontal Brush Cable Management & Airflow Seal Panel': '1U হরাইজন্টাল ব্রাশ কেবল ম্যানেজমেন্ট ও এয়ারফ্লো সিল প্যানেল',
  'Outdoor IP67 LoRaWAN IoT Backhaul Gateway (8/16-Ch)': 'আউটডোর IP67 LoRaWAN IoT ব্যাকহল গেটওয়ে (৮/১৬-চ্যানেল)',
  'ISP AAA / RADIUS / TACACS+ Subscriber Authentication Appliance': 'ISP AAA / RADIUS / TACACS+ গ্রাহক অথেনটিকেশন অ্যাপ্লায়েন্স',
  'ISP Local CDN Cache & Multi-Access Edge Computing (MEC) Node': 'ISP লোকাল CDN ক্যাশ ও MEC এজ কম্পিউট নোড',
  '1U Inline Intrusion Detection & Prevention System (IDS/IPS)': '1U ইনলাইন ইন্ট্রুশন ডিটেকশন ও প্রিভেনশন সিস্টেম (IDS/IPS)',
  '1U Dedicated Hardware IPsec / WireGuard VPN Gateway Appliance': '1U ডেডিকেটেড হার্ডওয়্যার IPsec / WireGuard VPN গেটওয়ে অ্যাপ্লায়েন্স',
  '5G Standalone Core Server Appliance (AMF, SMF, UPF Functions)': '5G স্ট্যান্ডঅ্যালোন কোর সার্ভার অ্যাপ্লায়েন্স (AMF, SMF, UPF)',
  '5G Standalone Core AMF Server Appliance (Control Plane)': '5G স্ট্যান্ডঅ্যালোন কোর AMF সার্ভার অ্যাপ্লায়েন্স (কন্ট্রোল প্লেন)',
  '5G Standalone Core SMF Server Appliance (Session Management)': '5G স্ট্যান্ডঅ্যালোন কোর SMF সার্ভার অ্যাপ্লায়েন্স (সেশন ম্যানেজমেন্ট)',
};

export function localizeDeviceRole(role: string, lang: AppLanguage): string {
  if (lang !== 'bn' || !role) return role;
  if (ROLE_BN_MAP[role]) return ROLE_BN_MAP[role];
  return role
    .replace(/Core Router/gi, 'কোর রাউটার')
    .replace(/Edge Router/gi, 'এজ রাউটার')
    .replace(/Aggregation Switch/gi, 'অ্যাগ্রিগেশন সুইচ')
    .replace(/Access Switch/gi, 'অ্যাক্সেস সুইচ')
    .replace(/Subscriber/gi, 'গ্রাহক')
    .replace(/Media Converter/gi, 'মিডিয়া কনভার্টার')
    .replace(/Access Point/gi, 'অ্যাক্সেস পয়েন্ট')
    .replace(/Distribution/gi, 'ডিস্ট্রিবিউশন')
    .replace(/Fiber/gi, 'ফাইবার')
    .replace(/Splitter/gi, 'স্প্লিটার')
    .replace(/Switch/gi, 'সুইচ')
    .replace(/Router/gi, 'রাউটার');
}

export function getBanglaDataCoverageSummary() {
  return {
    rules: Object.keys(RULES_BN).length,
    glossary: Object.keys(GLOSSARY_BN).length,
    faults: Object.keys(FAULTS_BN).length,
    lessons: Object.keys(LESSONS_BN).length,
    parts: Object.keys(PARTS_BN).length,
  };
}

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

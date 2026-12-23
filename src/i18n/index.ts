import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANG_STORAGE_KEY, type AppLanguage } from '../store/useAppStore';

import enCommon from './locales/en/common.json';
import enHome from './locales/en/home.json';
import enCatalog from './locales/en/catalog.json';
import enDevice from './locales/en/device.json';
import enLabs from './locales/en/labs.json';
import enLearn from './locales/en/learn.json';
import enFaults from './locales/en/faults.json';
import enGlossary from './locales/en/glossary.json';
import enFooter from './locales/en/footer.json';
import enErrors from './locales/en/errors.json';
import enLayers from './locales/en/layers.json';

export const I18N_NAMESPACES = [
  'common',
  'home',
  'catalog',
  'device',
  'labs',
  'learn',
  'faults',
  'glossary',
  'footer',
  'errors',
  'layers',
] as const;

export type I18nNamespace = (typeof I18N_NAMESPACES)[number];

const bnLoaders: Record<I18nNamespace, () => Promise<{ default: Record<string, unknown> }>> = {
  common: () => import('./locales/bn/common.json'),
  home: () => import('./locales/bn/home.json'),
  catalog: () => import('./locales/bn/catalog.json'),
  device: () => import('./locales/bn/device.json'),
  labs: () => import('./locales/bn/labs.json'),
  learn: () => import('./locales/bn/learn.json'),
  faults: () => import('./locales/bn/faults.json'),
  glossary: () => import('./locales/bn/glossary.json'),
  footer: () => import('./locales/bn/footer.json'),
  errors: () => import('./locales/bn/errors.json'),
  layers: () => import('./locales/bn/layers.json'),
};

const loadedBnNamespaces = new Set<I18nNamespace>();
let bnBundlePromise: Promise<void> | null = null;

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY) === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

export async function loadBnNamespace(ns: I18nNamespace): Promise<void> {
  if (loadedBnNamespaces.has(ns)) return;
  const mod = await bnLoaders[ns]();
  i18n.addResourceBundle('bn', ns, mod.default, true, true);
  loadedBnNamespaces.add(ns);
}

export async function loadAllBnNamespaces(): Promise<void> {
  if (loadedBnNamespaces.size === I18N_NAMESPACES.length) return;
  if (!bnBundlePromise) {
    bnBundlePromise = Promise.all(I18N_NAMESPACES.map((ns) => loadBnNamespace(ns)))
      .then(() => undefined)
      .finally(() => {
        bnBundlePromise = null;
      });
  }
  await bnBundlePromise;
}

export function syncDocumentMeta(lang: AppLanguage): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;

  const title = i18n.t('meta.title', {
    ns: 'common',
    lng: lang,
    defaultValue: 'NetAnatomy 3D — Network Hardware & FTTH Inspector',
  });
  const description = i18n.t('meta.description', {
    ns: 'common',
    lng: lang,
    defaultValue:
      'Interactive 3D network hardware anatomy, port compatibility, and FTTH optical budget learning lab for ISP and NOC engineers.',
  });

  document.title = title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', description);
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', title);
  const ogDesc = document.querySelector('meta[property="og:description"]');
  if (ogDesc) ogDesc.setAttribute('content', description);
}

let bnFontLoaded = false;

export async function switchAppLanguage(lang: AppLanguage): Promise<void> {
  if (lang === 'bn') {
    await Promise.all([
      loadAllBnNamespaces(),
      bnFontLoaded
        ? Promise.resolve()
        : import('../ui/fonts-bn.css').then(() => {
            bnFontLoaded = true;
          }),
    ]);
  }
  await i18n.changeLanguage(lang);
  syncDocumentMeta(lang);
}

const initialLng = readInitialLanguage();

void i18n.use(initReactI18next).init({
  resources: {
    en: {
      common: enCommon,
      home: enHome,
      catalog: enCatalog,
      device: enDevice,
      labs: enLabs,
      learn: enLearn,
      faults: enFaults,
      glossary: enGlossary,
      footer: enFooter,
      errors: enErrors,
      layers: enLayers,
    },
  },
  ns: [...I18N_NAMESPACES],
  defaultNS: 'common',
  fallbackNS: 'common',
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

// Sync initial document metadata immediately
syncDocumentMeta('en');

// If user previously chose Bangla, lazy-load bn JSONs immediately without blocking initial paint
if (initialLng === 'bn') {
  void switchAppLanguage('bn');
}

i18n.on('languageChanged', (lng) => {
  syncDocumentMeta(lng === 'bn' ? 'bn' : 'en');
});

export default i18n;

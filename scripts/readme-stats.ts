import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, 'docs/readme-stats.json');

function readJson<T = unknown>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8')) as T;
}

function loadJsonItemsFromDir(relDir: string): unknown[] {
  const dir = path.join(ROOT, relDir);
  if (!fs.existsSync(dir)) return [];
  const items: unknown[] = [];
  for (const entry of fs.readdirSync(dir).sort()) {
    if (!entry.endsWith('.json')) continue;
    const raw = JSON.parse(fs.readFileSync(path.join(dir, entry), 'utf8'));
    if (Array.isArray(raw)) {
      items.push(...raw);
    } else if (raw && typeof raw === 'object' && 'id' in raw) {
      items.push(raw);
    }
  }
  return items;
}

function countFiles(relDir: string, extRe: RegExp): number {
  const dir = path.join(ROOT, relDir);
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      total += countFiles(path.relative(ROOT, full), extRe);
    } else if (extRe.test(entry.name)) {
      total += 1;
    }
  }
  return total;
}

function countSourceFiles(relDir: string): number {
  return countFiles(relDir, /\.(ts|tsx|css|json)$/);
}

function countI18nKeys(obj: unknown): number {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return 0;
  let total = 0;
  for (const val of Object.values(obj)) {
    if (typeof val === 'string') total += 1;
    else if (val && typeof val === 'object' && !Array.isArray(val)) total += countI18nKeys(val);
  }
  return total;
}

function main() {
  const pkg = readJson<{ name: string; version: string; license?: string; engines?: { node?: string } }>('package.json');
  const devices = loadJsonItemsFromDir('src/data/devices') as Array<{
    id: string;
    category?: string;
    unverified?: boolean;
  }>;
  const brands = readJson<Array<{ id: string }>>('src/data/brands/brands.json');
  const modules = loadJsonItemsFromDir('src/data/modules') as Array<{ unverified?: boolean }>;
  const cables = loadJsonItemsFromDir('src/data/cables');
  const connectors = loadJsonItemsFromDir('src/data/connectors');
  const rules = readJson<unknown[]>('src/data/rules/index.json');
  const lessons = readJson<Array<{ id: string }>>('src/data/education/lessons.json');
  const faults = readJson<Array<{ id: string }>>('src/data/education/faults.json');
  const glossary = readJson<Array<{ id: string }>>('src/data/education/glossary.json');
  const partsCount = countFiles('src/data/parts', /\.json$/);

  const layersQuizzes = readJson<{
    questions: unknown[];
    dragDrop: unknown[];
    tickets: unknown[];
  }>('src/data/layers/quizzes.json');
  const layersDevices = readJson<unknown[]>('src/data/layers/deviceMapping.json');
  const layersHeaders = readJson<unknown[]>('src/data/layers/headers.json');

  // Count teach missions & fault catalog entries by regex scan (avoids importing browser-side deps)
  const missionsSrc = fs.readFileSync(path.join(ROOT, 'src/sim/teach/missions.ts'), 'utf8');
  const missionMatches = [...new Set(missionsSrc.match(/'m\d{2}-[a-z0-9-]+'/g) ?? [])];
  const faultCatalogSrc = fs.readFileSync(path.join(ROOT, 'src/sim/teach/faultCatalog.ts'), 'utf8');
  const faultKindBlock = faultCatalogSrc.match(/export type FaultKind =([\s\S]*?);/)?.[1] ?? '';
  const teachFaultKinds = (faultKindBlock.match(/'[^']+'/g) ?? []).length;

  // Count locales & UI keys
  const enLocaleDir = path.join(ROOT, 'src/i18n/locales/en');
  const enLocaleFiles = fs.existsSync(enLocaleDir)
    ? fs.readdirSync(enLocaleDir).filter((f) => f.endsWith('.json'))
    : [];
  let i18nUiKeys = 0;
  for (const f of enLocaleFiles) {
    i18nUiKeys += countI18nKeys(JSON.parse(fs.readFileSync(path.join(enLocaleDir, f), 'utf8')));
  }

  const localeDirs = fs
    .readdirSync(path.join(ROOT, 'src/i18n/locales'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const unitTestFiles = countFiles('src/sim/__tests__', /\.test\.ts$/) + countFiles('src/tests', /\.test\.ts$/);
  const e2eTestFiles = countFiles('tests/e2e', /\.spec\.ts$/);
  const thumbFiles = countFiles('public/thumbs', /\.svg$/);

  const deviceGroups = devices.reduce<Record<string, number>>((acc, d) => {
    const k = d.category ?? 'other';
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  const stats = {
    generatedAt: new Date().toISOString(),
    packageName: pkg.name,
    version: pkg.version,
    license: pkg.license ?? null,
    nodeRuntimeSampled: process.version,
    counts: {
      devices: devices.length,
      devicesUnverified: devices.filter((d) => d.unverified).length,
      vendors: brands.length,
      opticsModules: modules.length,
      opticsUnverified: modules.filter((m) => m.unverified).length,
      cables: cables.length,
      connectors: connectors.length,
      parts: partsCount,
      compatibilityRules: rules.length,
      lessons: lessons.length,
      faultScenarios: faults.length,
      glossaryTerms: glossary.length,
      teachFaultKinds,
      teachMissions: missionMatches.length,
      layerDevicesMapped: layersDevices.length,
      layerHeaders: layersHeaders.length,
      layerQuizQuestions: layersQuizzes.questions.length,
      layerDragDropItems: layersQuizzes.dragDrop.length,
      layerTickets: layersQuizzes.tickets.length,
      i18nNamespaces: enLocaleFiles.length,
      i18nUiKeysPerLocale: i18nUiKeys,
      languages: localeDirs.length,
      languageCodes: localeDirs,
      unitTestFiles,
      e2eTestFiles,
      thumbnailsGenerated: thumbFiles,
      srcFiles: countSourceFiles('src'),
    },
    categories: Object.entries(deviceGroups)
      .sort((a, b) => b[1] - a[1])
      .reduce<Record<string, number>>((acc, [k, v]) => {
        acc[k] = v;
        return acc;
      }, {}),
  };

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, `${JSON.stringify(stats, null, 2)}\n`, 'utf8');
  console.log(`[readme:stats] Wrote ${path.relative(ROOT, OUT_PATH)}`);
  console.log(JSON.stringify(stats.counts, null, 2));
}

main();

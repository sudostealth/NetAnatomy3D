import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const EN_DIR = path.join(ROOT, 'src/i18n/locales/en');
const BN_DIR = path.join(ROOT, 'src/i18n/locales/bn');
const BN_DATA_DIR = path.join(ROOT, 'src/data/i18n/bn');

const NAMESPACES = [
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

type FlatMap = Record<string, string>;

function flattenObject(obj: unknown, prefix = '', out: FlatMap = {}): FlatMap {
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
    return out;
  }
  for (const [key, val] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof val === 'string') {
      out[fullKey] = val;
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      flattenObject(val, fullKey, out);
    }
  }
  return out;
}

function loadJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function main() {
  let totalEnKeys = 0;
  let totalBnCovered = 0;
  let hasErrors = false;

  console.log('\nNetAnatomy 3D — i18n Bangla (bn) Coverage Report');
  console.log('================================================');
  console.log(`${'Namespace'.padEnd(14)} ${'EN'.padStart(5)} ${'BN'.padStart(5)} ${'Missing'.padStart(8)} ${'Empty'.padStart(6)} ${'Coverage'.padStart(10)}`);
  console.log('-'.repeat(54));

  for (const ns of NAMESPACES) {
    const enPath = path.join(EN_DIR, `${ns}.json`);
    const bnPath = path.join(BN_DIR, `${ns}.json`);
    if (!fs.existsSync(enPath) || !fs.existsSync(bnPath)) {
      console.error(`Missing locale file for namespace: ${ns}`);
      hasErrors = true;
      continue;
    }

    const enFlat = flattenObject(loadJson(enPath));
    const bnFlat = flattenObject(loadJson(bnPath));

    const enKeys = Object.keys(enFlat);
    const missing = enKeys.filter((k) => !(k in bnFlat));
    const empty = enKeys.filter((k) => k in bnFlat && bnFlat[k].trim().length === 0);
    const covered = enKeys.length - missing.length - empty.length;
    const pct = enKeys.length > 0 ? ((covered / enKeys.length) * 100).toFixed(1) : '100.0';

    totalEnKeys += enKeys.length;
    totalBnCovered += covered;

    console.log(
      `${ns.padEnd(14)} ${String(enKeys.length).padStart(5)} ${String(covered).padStart(5)} ${String(missing.length).padStart(8)} ${String(empty.length).padStart(6)} ${(pct + '%').padStart(10)}`,
    );

    if (missing.length > 0) {
      hasErrors = true;
      console.error(`  ↳ Missing bn keys in "${ns}": ${missing.join(', ')}`);
    }
    if (empty.length > 0) {
      hasErrors = true;
      console.error(`  ↳ Empty bn values in "${ns}": ${empty.join(', ')}`);
    }
  }

  const totalPct = totalEnKeys > 0 ? ((totalBnCovered / totalEnKeys) * 100).toFixed(1) : '100.0';
  console.log('-'.repeat(54));
  console.log(
    `${'TOTAL UI'.padEnd(14)} ${String(totalEnKeys).padStart(5)} ${String(totalBnCovered).padStart(5)} ${String(totalEnKeys - totalBnCovered).padStart(8)} ${'0'.padStart(6)} ${(totalPct + '%').padStart(10)}`,
  );

  // Check data overlay coverage
  console.log('\nStructured Data Overlays (bn)');
  console.log('-----------------------------');
  const checks: Array<{ name: string; srcCount: number; bnPath: string }> = [
    {
      name: 'compatibilityRules',
      srcCount: (loadJson(path.join(ROOT, 'src/data/rules/index.json')) as unknown[]).length,
      bnPath: path.join(BN_DATA_DIR, 'rules.json'),
    },
    {
      name: 'glossary',
      srcCount: (loadJson(path.join(ROOT, 'src/data/education/glossary.json')) as unknown[]).length,
      bnPath: path.join(BN_DATA_DIR, 'glossary.json'),
    },
    {
      name: 'faultScenarios',
      srcCount: (loadJson(path.join(ROOT, 'src/data/education/faults.json')) as unknown[]).length,
      bnPath: path.join(BN_DATA_DIR, 'faults.json'),
    },
    {
      name: 'lessons',
      srcCount: (loadJson(path.join(ROOT, 'src/data/education/lessons.json')) as unknown[]).length,
      bnPath: path.join(BN_DATA_DIR, 'lessons.json'),
    },
    {
      name: 'parts',
      srcCount: fs
        .readdirSync(path.join(ROOT, 'src/data/parts'))
        .filter((f) => f.endsWith('.json')).length,
      bnPath: path.join(BN_DATA_DIR, 'parts.json'),
    },
  ];

  let totalDataSrc = 0;
  let totalDataBn = 0;
  for (const chk of checks) {
    if (!fs.existsSync(chk.bnPath)) {
      console.error(`  ✗ Missing data overlay file: ${chk.bnPath}`);
      hasErrors = true;
      continue;
    }
    const overlayObj = loadJson(chk.bnPath) as Record<string, unknown>;
    const bnCount = Object.keys(overlayObj).length;
    totalDataSrc += chk.srcCount;
    totalDataBn += Math.min(bnCount, chk.srcCount);
    const pct = chk.srcCount > 0 ? ((Math.min(bnCount, chk.srcCount) / chk.srcCount) * 100).toFixed(1) : '100.0';
    console.log(`${chk.name.padEnd(20)} ${bnCount}/${chk.srcCount} (${pct}%)`);
    if (bnCount < chk.srcCount) {
      hasErrors = true;
      console.error(`  ↳ Incomplete bn overlay for ${chk.name}: ${bnCount} of ${chk.srcCount}`);
    }
  }

  const dataPct = totalDataSrc > 0 ? ((totalDataBn / totalDataSrc) * 100).toFixed(1) : '100.0';
  console.log(`TOTAL DATA           ${totalDataBn}/${totalDataSrc} (${dataPct}%)`);

  // Quick scan for obvious hardcoded English UI sentences in localized routes
  const scanFiles = [
    'src/ui/Navbar.tsx',
    'src/ui/Footer.tsx',
    'src/ui/LandingPage.tsx',
    'src/features/catalog/CatalogPage.tsx',
    'src/features/learn/LearnPage.tsx',
    'src/features/learn/FaultLabView.tsx',
    'src/features/learn/GlossaryDirectory.tsx',
  ];

  const techWhitelist = new RegExp(
    '^(OLT|ONU|ONT|SFP\\+?|SFP28|QSFP\\+?|RJ45|SC/APC|SC/UPC|LC/APC|LC/UPC|APC|UPC|PLC|ODF|ODN|VLAN|PPPoE|BGP|OSPF|LOS|DDM|DOM|BiDi|WDM|FTTH|ISP|NOC|BRAS|BNG|IIG|NTTN|CLI|LED|PSU|SMF|MMF|dBm|dB|nm|mm|km|Gbps|Mbps|FX LINK|NetAnatomy 3D|GitHub|Ctrl K|EN|বাংলা|০১২|012)$',
    'i',
  );

  const hardcodedHits: string[] = [];
  for (const rel of scanFiles) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const lines = fs.readFileSync(abs, 'utf8').split(/\r?\n/);
    lines.forEach((line, idx) => {
      // Match simple JSX text content between >...< on a single line with 3+ English words
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
      const matches = line.match(/>([A-Za-z][A-Za-z0-9 ,.&/'’:-]{14,})</g);
      if (!matches) return;
      for (const m of matches) {
        const inner = m.slice(1, -1).trim();
        if (inner.includes('{') || inner.includes('}')) continue;
        if (techWhitelist.test(inner)) continue;
        // Require at least 3 alphabetical words to avoid CSS/icon names
        if ((inner.match(/[A-Za-z]{2,}/g) ?? []).length >= 3) {
          hardcodedHits.push(`${rel}:${idx + 1}: "${inner}"`);
        }
      }
    });
  }

  console.log('\nHardcoded UI Sentence Scan');
  console.log('--------------------------');
  if (hardcodedHits.length === 0) {
    console.log('PASS — 0 obvious hardcoded English UI sentences found in core routes.');
  } else {
    hasErrors = true;
    console.error(`Found ${hardcodedHits.length} potential hardcoded sentence(s):`);
    for (const hit of hardcodedHits) {
      console.error(`  - ${hit}`);
    }
  }

  console.log('');
  if (hasErrors) {
    process.exit(1);
  }
}

main();

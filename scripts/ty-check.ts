import fs from 'node:fs';
import path from 'node:path';

interface Violation {
  file: string;
  line: number;
  rule: string;
  detail: string;
}

const SRC_DIR = path.resolve(process.cwd(), 'src');
const violations: Violation[] = [];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (/\.(tsx|ts|css)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC_DIR);

for (const file of files) {
  const rel = path.relative(process.cwd(), file);
  const text = fs.readFileSync(file, 'utf8');
  const lines = text.split('\n');

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return;
    }

    // 1. Disallow HTML font-size < 12px (text-[0..11px])
    const tinyMatch = line.match(/text-\[(?:[0-9]|1[0-1])(?:\.[0-9]+)?px\]/);
    if (tinyMatch) {
      violations.push({
        file: rel,
        line: lineNo,
        rule: 'min-font-size',
        detail: `Found ${tinyMatch[0]} (< 12px minimum readable floor)`,
      });
    }

    // 2. Disallow hard-coded deprecated/unapproved fonts
    if (/\b(?:Plus Jakarta Sans|Space Grotesk|Hind Siliguri|Roboto|Arial)\b/i.test(line) && !file.endsWith('fonts.css') && !file.endsWith('fonts-bn.css')) {
      violations.push({
        file: rel,
        line: lineNo,
        rule: 'hardcoded-font',
        detail: `Hard-coded unapproved font family: ${trimmed.slice(0, 80)}`,
      });
    }

    // 3. Disallow thin/extralight/light weights on dark UI
    const thinMatch = line.match(/\bfont-(thin|extralight|light)\b/);
    if (thinMatch) {
      violations.push({
        file: rel,
        line: lineNo,
        rule: 'no-thin-weight',
        detail: `Found ${thinMatch[0]} (weights 400–700 only on dark surfaces)`,
      });
    }

    // 4. Disallow uppercase outside the allowed .ty-eyebrow class (or Bangla reset selector)
    if (
      /\buppercase\b/.test(line) &&
      !line.includes('ty-eyebrow') &&
      !line.includes('text-transform: none') &&
      !line.includes("[class*='uppercase']")
    ) {
      violations.push({
        file: rel,
        line: lineNo,
        rule: 'no-uppercase',
        detail: `Found uppercase outside .ty-eyebrow: ${trimmed.slice(0, 80)}`,
      });
    }

    // 5. Check data-readout elements carry tabular-nums when className is on same line
    if (line.includes('data-readout') && line.includes('className=') && !line.includes('tabular-nums') && !file.endsWith('.css')) {
      violations.push({
        file: rel,
        line: lineNo,
        rule: 'readout-tabular-nums',
        detail: `Element with data-readout should include tabular-nums`,
      });
    }
  });
}

if (violations.length > 0) {
  console.error(`ty:check FAILED with ${violations.length} violation(s):`);
  for (const v of violations.slice(0, 60)) {
    console.error(`  ${v.file}:${v.line} [${v.rule}] ${v.detail}`);
  }
  if (violations.length > 60) {
    console.error(`  ...and ${violations.length - 60} more.`);
  }
  process.exit(1);
}

console.log(`ty:check OK (0 violations across ${files.length} files)`);

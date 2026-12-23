import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CHECK_URLS = process.argv.includes('--check-urls');

const FILES = ['README.md', 'README.bn.md'];

function slugifyHeading(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

function collectAnchors(md: string): Set<string> {
  const anchors = new Set<string>();
  const lines = md.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^#{1,6}\s+(.+)$/);
    if (m) {
      anchors.add(slugifyHeading(m[1]));
    }
    const idMatches = line.matchAll(/(?:id|name)=["']([^"']+)["']/g);
    for (const im of idMatches) anchors.add(im[1]);
  }
  return anchors;
}

async function checkExternalUrl(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(6000) });
    return res.ok || res.status === 405; // Some hosts reject HEAD with 405
  } catch {
    return false;
  }
}

async function main() {
  let errors = 0;
  let warnings = 0;

  // Check asset budgets in docs/readme-assets
  const assetDir = path.join(ROOT, 'docs/readme-assets');
  if (fs.existsSync(assetDir)) {
    for (const f of fs.readdirSync(assetDir)) {
      const full = path.join(assetDir, f);
      const st = fs.statSync(full);
      if (!st.isFile()) continue;
      if (f.endsWith('.svg') && st.size > 150 * 1024) {
        console.error(`[readme:lint] SVG exceeds 150 KB: ${f} (${(st.size / 1024).toFixed(1)} KB)`);
        errors++;
      }
      if ((f.endsWith('.gif') || f.endsWith('.webp')) && st.size > 8 * 1024 * 1024) {
        console.error(`[readme:lint] Media exceeds 8 MB: ${f} (${(st.size / (1024 * 1024)).toFixed(2)} MB)`);
        errors++;
      }
    }
  }

  for (const relFile of FILES) {
    const abs = path.join(ROOT, relFile);
    if (!fs.existsSync(abs)) {
      console.error(`[readme:lint] Missing file: ${relFile}`);
      errors++;
      continue;
    }
    const content = fs.readFileSync(abs, 'utf8');
    const lineCount = content.split(/\r?\n/).length;
    console.log(`[readme:lint] Checking ${relFile} (${lineCount} lines)`);

    // Disallowed HTML tags on GitHub Markdown (outside fenced code blocks)
    const stripped = content.replace(/```[\s\S]*?```/g, '');
    if (/<script\b|<iframe\b|<style\b/i.test(stripped)) {
      console.error(`[readme:lint] ${relFile}: contains disallowed <script>, <style>, or <iframe> tag`);
      errors++;
    }

    // Check <img ...> tags have alt text & local src exists
    const imgMatches = [...stripped.matchAll(/<img\b[^>]*>/gi)];
    for (const im of imgMatches) {
      const tag = im[0];
      if (!/\balt=["'][^"']+["']/i.test(tag)) {
        console.error(`[readme:lint] ${relFile}: <img> missing non-empty alt text: ${tag.slice(0, 80)}`);
        errors++;
      }
      const srcMatch = tag.match(/\bsrc=["']([^"']+)["']/i);
      if (srcMatch) {
        const src = srcMatch[1];
        if (!/^https?:\/\//i.test(src) && !src.startsWith('data:')) {
          const clean = src.split('#')[0].split('?')[0];
          const resolved = path.resolve(path.dirname(abs), clean);
          if (!fs.existsSync(resolved)) {
            console.error(`[readme:lint] ${relFile}: broken local image path: ${src}`);
            errors++;
          }
        }
      }
    }

    // Check <source srcset="..."> local paths
    const srcSetMatches = [...stripped.matchAll(/\bsrcset=["']([^"']+)["']/gi)];
    for (const sm of srcSetMatches) {
      const src = sm[1].trim().split(/\s+/)[0];
      if (!/^https?:\/\//i.test(src)) {
        const resolved = path.resolve(path.dirname(abs), src.split('#')[0]);
        if (!fs.existsSync(resolved)) {
          console.error(`[readme:lint] ${relFile}: broken srcset path: ${src}`);
          errors++;
        }
      }
    }

    // Check Markdown image syntax ![alt](src)
    const mdImgs = [...stripped.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
    for (const m of mdImgs) {
      const alt = m[1].trim();
      const src = m[2].trim();
      if (!alt) {
        console.error(`[readme:lint] ${relFile}: Markdown image missing alt text: ${src}`);
        errors++;
      }
      if (!/^https?:\/\//i.test(src)) {
        const resolved = path.resolve(path.dirname(abs), src.split('#')[0]);
        if (!fs.existsSync(resolved)) {
          console.error(`[readme:lint] ${relFile}: broken Markdown image path: ${src}`);
          errors++;
        }
      }
    }

    // Check anchor links resolve to headings or explicit id/name anchors
    const anchors = collectAnchors(content);
    const anchorLinks = [...stripped.matchAll(/(?:\]\(#([^)]+)\)|href=["']#([^"']+)["'])/g)];
    for (const al of anchorLinks) {
      const id = (al[1] ?? al[2] ?? '').trim();
      if (id && !anchors.has(id) && !anchors.has(id.toLowerCase())) {
        console.warn(`[readme:lint] ${relFile}: anchor "#${id}" not matched explicitly (may rely on GitHub emoji slugging)`);
        warnings++;
      }
    }

    if (CHECK_URLS) {
      const urls = [...new Set([...stripped.matchAll(/https:\/\/img\.shields\.io\/[^\s"')]+/g)].map((m) => m[0]))];
      for (const u of urls.slice(0, 20)) {
        const ok = await checkExternalUrl(u);
        if (!ok) {
          console.warn(`[readme:lint] Badge URL unreachable: ${u}`);
          warnings++;
        }
      }
    }
  }

  console.log(`[readme:lint] Summary: ${errors} error(s), ${warnings} warning(s).`);
  if (errors > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[readme:lint] Fatal:', err);
  process.exit(1);
});

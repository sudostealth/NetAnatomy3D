import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs/readme-assets');
const BASE_URL = process.env.APP_URL ?? 'http://127.0.0.1:3000';
const PREINSTALLED_SHELL = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

interface ShotSpec {
  file: string;
  route: string;
  width: number;
  height: number;
  waitMs?: number;
  bangla?: boolean;
  explode?: boolean;
  afterLoad?: (page: import('@playwright/test').Page) => Promise<void>;
}

const SHOTS: ShotSpec[] = [
  { file: 'home.png', route: '/', width: 1440, height: 900, waitMs: 1400 },
  { file: 'catalog.png', route: '/catalog', width: 1440, height: 900, waitMs: 1100 },
  { file: 'device-ccr2004.png', route: '/device/mikrotik-ccr2004-1g-12s-2xs', width: 1440, height: 900, waitMs: 2200 },
  {
    file: 'device-explode.png',
    route: '/device/mikrotik-ccr2004-1g-12s-2xs',
    width: 1440,
    height: 900,
    waitMs: 1800,
    afterLoad: async (page) => {
      const btn = page.getByRole('button', { name: /explode/i }).first();
      if (await btn.isVisible().catch(() => false)) {
        await btn.click();
        await page.waitForTimeout(400);
        const slider = page.locator('input[type="range"]').first();
        if (await slider.isVisible().catch(() => false)) {
          await slider.fill('0.75');
          await page.waitForTimeout(900);
        }
      }
    },
  },
  { file: 'parts-lab.png', route: '/lab', width: 1440, height: 900, waitMs: 1900 },
  { file: 'connect.png', route: '/connect', width: 1440, height: 900, waitMs: 1600 },
  { file: 'learn.png', route: '/learn', width: 1440, height: 900, waitMs: 1500 },
  { file: 'layers-lab.png', route: '/layers', width: 1440, height: 900, waitMs: 1300 },
  {
    file: 'layers-hop.png',
    route: '/layers',
    width: 1440,
    height: 900,
    waitMs: 900,
    afterLoad: async (page) => {
      const hopBtn = page.getByRole('button', { name: /hop-by-hop/i }).first();
      if (await hopBtn.isVisible().catch(() => false)) {
        await hopBtn.click();
        await page.waitForTimeout(600);
      }
    },
  },
  { file: 'bangla-home.png', route: '/', width: 1440, height: 900, waitMs: 1600, bangla: true },
  { file: 'mobile-home.png', route: '/', width: 390, height: 844, waitMs: 1300 },
];

function hasFfmpeg(): boolean {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function convertToWebp(pngPath: string, webpPath: string, maxWidth?: number) {
  const args = ['-y', '-i', pngPath];
  if (maxWidth) args.push('-vf', `scale='min(${maxWidth},iw)':-1`);
  args.push('-q:v', '84', webpPath);
  execFileSync('ffmpeg', args, { stdio: 'ignore' });
}

async function generateSocialPreview(browser: import('@playwright/test').Browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
  const bannerSvg = fs.readFileSync(path.join(OUT_DIR, 'banner-dark.svg'), 'utf8');
  const html = `<!doctype html>
  <html><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1280px; height: 640px;
      background: radial-gradient(circle at 20% 20%, rgba(34,211,238,0.16), transparent 45%),
                  radial-gradient(circle at 82% 80%, rgba(167,139,250,0.18), transparent 45%),
                  #0B0F17;
      display: flex; flex-direction: column; justify-content: center; align-items: center;
      font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #F8FAFC;
      padding: 40px;
    }
    .frame { width: 1200px; border-radius: 20px; overflow: hidden; box-shadow: 0 24px 64px rgba(0,0,0,0.6); }
    .meta {
      margin-top: 34px; display: flex; gap: 36px; align-items: center;
      font-family: ui-monospace, Menlo, monospace; font-size: 18px; color: #CBD5E1;
    }
    .meta span b { color: #22D3EE; }
  </style></head><body>
    <div class="frame">${bannerSvg}</div>
    <div class="meta">
      <span><b>90</b> Devices</span>
      <span><b>22</b> Vendors</span>
      <span><b>13</b> Optics</span>
      <span><b>30</b> Missions</span>
      <span><b>EN + বাংলা</b></span>
    </div>
  </body></html>`;
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT_DIR, 'social-preview.png'), fullPage: false });
  await page.close();
  console.log('[readme:capture] Generated docs/readme-assets/social-preview.png');
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const executablePath =
    process.env.PLAYWRIGHT_EXECUTABLE_PATH ??
    (fs.existsSync(PREINSTALLED_SHELL) ? PREINSTALLED_SHELL : undefined);

  const browser = await chromium.launch({
    executablePath,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  await generateSocialPreview(browser);

  const ffmpegOk = hasFfmpeg();
  const capturedPngs: string[] = [];

  for (const shot of SHOTS) {
    const context = await browser.newContext({
      viewport: { width: shot.width, height: shot.height },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    await context.addInitScript((isBn) => {
      try {
        window.localStorage.setItem('netanatomy-preloader-seen', '1');
        window.localStorage.setItem('netanatomy-lang', isBn ? 'bn' : 'en');
      } catch {
        // ignore storage errors
      }
    }, Boolean(shot.bangla));

    const page = await context.newPage();
    try {
      await page.goto(`${BASE_URL}${shot.route}`, { waitUntil: 'domcontentloaded', timeout: 25_000 });
      await page.waitForTimeout(shot.waitMs ?? 1200);
      if (shot.afterLoad) await shot.afterLoad(page);

      const pngPath = path.join(OUT_DIR, shot.file);
      await page.screenshot({ path: pngPath, fullPage: false, timeout: 20_000 });
      capturedPngs.push(pngPath);

      if (ffmpegOk) {
        const webpName = shot.file.replace(/\.png$/, '.webp');
        convertToWebp(pngPath, path.join(OUT_DIR, webpName), shot.width > 960 ? 1280 : undefined);
        fs.unlinkSync(pngPath);
        console.log(`[readme:capture] Saved ${webpName}`);
      } else {
        console.log(`[readme:capture] Saved ${shot.file}`);
      }
    } catch (err) {
      console.warn(`[readme:capture] Skipped ${shot.file}: ${(err as Error).message}`);
    } finally {
      await context.close();
    }
  }

  // Create animated demo.gif + demo-poster.png from the key screenshots using ffmpeg
  if (ffmpegOk) {
    const frames = ['home.webp', 'device-ccr2004.webp', 'device-explode.webp', 'parts-lab.webp', 'connect.webp', 'layers-lab.webp']
      .map((f) => path.join(OUT_DIR, f))
      .filter((p) => fs.existsSync(p));

    if (frames.length >= 2) {
      fs.copyFileSync(frames[0], path.join(OUT_DIR, 'demo-poster.webp'));
      const listPath = path.join(OUT_DIR, '.demo-frames.txt');
      const lines = frames.flatMap((f) => [`file '${f}'`, 'duration 1.6']);
      lines.push(`file '${frames[frames.length - 1]}'`);
      fs.writeFileSync(listPath, lines.join('\n'), 'utf8');
      try {
        execFileSync(
          'ffmpeg',
          [
            '-y',
            '-f', 'concat',
            '-safe', '0',
            '-i', listPath,
            '-vf', 'scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer',
            '-loop', '0',
            path.join(OUT_DIR, 'demo.gif'),
          ],
          { stdio: 'ignore' },
        );
        // Save demo-poster.png as well
        execFileSync(
          'ffmpeg',
          ['-y', '-i', frames[0], '-vf', 'scale=960:-1', path.join(OUT_DIR, 'demo-poster.png')],
          { stdio: 'ignore' },
        );
        console.log('[readme:capture] Generated demo.gif & demo-poster.png');
      } catch (e) {
        console.warn(`[readme:capture] Could not build demo.gif: ${(e as Error).message}`);
      } finally {
        if (fs.existsSync(listPath)) fs.unlinkSync(listPath);
      }
    }
  }

  await browser.close();
  console.log(`[readme:capture] Done (${capturedPngs.length}/${SHOTS.length} screenshots captured).`);
}

main().catch((err) => {
  console.error('[readme:capture] Fatal:', err);
  process.exit(1);
});

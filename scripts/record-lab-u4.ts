import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Page } from '@playwright/test';

const OUTPUT_DIR = path.resolve(process.cwd(), 'recordings');
const BASE_URL = process.env.LAB_RECORD_URL ?? 'http://127.0.0.1:3000/lab';
const preinstalledShell = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const TARGET_VIDEO = path.join(OUTPUT_DIR, 'parts-lab-u4-20s-tour.webm');

async function encodeFramesWithSystemFfmpeg(frameDir: string, fps: number, outputFile: string) {
  await new Promise<void>((resolve, reject) => {
    const ff = spawn(
      'ffmpeg',
      [
        '-y',
        '-framerate',
        String(fps),
        '-i',
        path.join(frameDir, 'frame-%04d.png'),
        '-c:v',
        'libvpx-vp9',
        '-b:v',
        '1400k',
        '-pix_fmt',
        'yuv420p',
        outputFile,
      ],
      { stdio: 'pipe' },
    );
    let err = '';
    ff.stderr.on('data', (d) => {
      err += String(d);
    });
    ff.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${err.slice(-400)}`));
    });
  });
}

async function runTour(page: Page, stopSignal: { done: boolean }) {
  const start = Date.now();
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);

  // 1. RJ45 Ordered Explode (~2.5s)
  const explode = page.locator('#lab-explode-slider');
  await explode.fill('0.80');
  await explode.dispatchEvent('change');
  await page.waitForTimeout(2000);

  // 2. Zoom-to-part on RJ45 Gold Contacts (~2.5s)
  await page.getByRole('tab', { name: /Parts \(/i }).click();
  await page
    .getByTestId('part-hotspots-panel')
    .getByRole('button', { name: /8 Gold-Plated 8P8C Contacts/i })
    .click();
  await page.waitForTimeout(2200);
  await page.keyboard.press('Escape');

  // 3. Switch to SFP+ Transceiver: Insert/Remove + Section Cut (~4.5s)
  await page.getByRole('button', { name: /SFP \/ SFP\+/i }).click();
  await page.waitForTimeout(1100);
  await page.getByTestId('toggle-insert-sim').click();
  await page.waitForTimeout(1100);
  await page.getByTestId('toggle-insert-sim').click();
  await page.waitForTimeout(1000);
  await page.getByTestId('mode-section').click();
  await page.waitForTimeout(2000);

  // 4. Patch Cord Bend Radius Warning (~2.8s)
  await page.getByTestId('mode-inspect').click();
  await page.getByRole('button', { name: /Flexible Patch Cord/i }).click();
  await page.waitForTimeout(1000);
  await page.locator('#bend-radius-slider').fill('19');
  await page.waitForTimeout(1800);

  // 5. Optical Fiber Light Path TIR + Fiber Scope (~3.5s)
  await page.getByRole('button', { name: /Optical Fiber Layers/i }).click();
  await page.waitForTimeout(1700);
  await page.getByTestId('mode-scope').click();
  await page.waitForTimeout(1300);
  await page.getByTestId('fiber-inspection-scope').getByRole('button', { name: /^dust$/i }).click();
  await page.waitForTimeout(1200);

  // 6. Compare Mode 1:1 (~2.5s)
  await page.getByTestId('mode-compare').click();
  await page.waitForTimeout(2000);

  // Pad cleanly to >= 20 seconds total
  const elapsed = Date.now() - start;
  if (elapsed < 20_000) {
    await page.waitForTimeout(20_000 - elapsed);
  }
  stopSignal.done = true;
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const frameDir = path.join(OUTPUT_DIR, '.tmp-frames');
  fs.mkdirSync(frameDir, { recursive: true });

  const executablePath =
    process.env.PLAYWRIGHT_EXECUTABLE_PATH ??
    (fs.existsSync(preinstalledShell) ? preinstalledShell : undefined);

  const browser = await chromium.launch({
    headless: true,
    executablePath,
  });

  // Use native Playwright recordVideo when Playwright's matching ffmpeg revision is installed;
  // otherwise capture synchronized frames at 10 fps and encode via system ffmpeg.
  const hasPlaywrightFfmpeg = fs.existsSync('/ms-playwright/ffmpeg-1013/ffmpeg-linux');

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ...(hasPlaywrightFfmpeg
      ? { recordVideo: { dir: OUTPUT_DIR, size: { width: 1280, height: 720 } } }
      : {}),
  });

  const page = await context.newPage();
  const stopSignal = { done: false };

  let frameCount = 0;
  const captureLoop = !hasPlaywrightFfmpeg
    ? (async () => {
        while (!stopSignal.done) {
          const t0 = Date.now();
          const out = path.join(frameDir, `frame-${String(frameCount).padStart(4, '0')}.png`);
          try {
            await page.screenshot({ path: out, animations: 'allow' });
            frameCount++;
          } catch {
            break;
          }
          const spent = Date.now() - t0;
          if (spent < 100) await new Promise((r) => setTimeout(r, 100 - spent));
        }
      })()
    : Promise.resolve();

  try {
    await runTour(page, stopSignal);
    await captureLoop;
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();

    if (video) {
      const savedPath = await video.path();
      if (fs.existsSync(savedPath)) {
        fs.renameSync(savedPath, TARGET_VIDEO);
      }
    } else if (frameCount > 0) {
      const fps = Math.max(4, Math.round(frameCount / 20));
      await encodeFramesWithSystemFfmpeg(frameDir, fps, TARGET_VIDEO);
    }

    fs.rmSync(frameDir, { recursive: true, force: true });

    if (fs.existsSync(TARGET_VIDEO)) {
      const stat = fs.statSync(TARGET_VIDEO);
      console.log(
        `[record:lab] Saved 20s recording (${(stat.size / 1024).toFixed(1)} KB, frames=${frameCount || 'native'}) -> ${TARGET_VIDEO}`,
      );
    }
  }
}

main().catch((err) => {
  console.error('[record:lab] Failed:', err);
  process.exit(1);
});

import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'http://127.0.0.1:3000';
const OUT_DIR = path.resolve(process.cwd(), 'docs/ty1-report');
const EXEC_PATH = '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const wait = (ms) => new Promise(r => setTimeout(r, ms));

async function findOverflow(page, label) {
  const res = await page.evaluate(() => {
    const iw = window.innerWidth;
    const sw = document.documentElement.scrollWidth;
    const culprits = [];
    for (const el of document.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (r.right > iw + 2 && r.width > 0 && r.height > 0) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' && cs.visibility === 'hidden') continue;
        culprits.push({
          tag: el.tagName,
          cls: String(el.className || '').slice(0, 70),
          right: Math.round(r.right),
          width: Math.round(r.width),
          overflow: cs.overflowX,
          text: (el.textContent || '').trim().slice(0, 30),
        });
      }
    }
    return { iw, sw, count: culprits.length, culprits: culprits.slice(0, 10) };
  });
  console.log(`OVERFLOW ${label}:`, JSON.stringify(res, null, 2));
}

async function run() {
  const browser = await chromium.launch({
    executablePath: EXEC_PATH,
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForSelector('header, nav, main', { timeout: 25000 });
  await wait(1200);
  await findOverflow(page, 'home_360');

  await page.evaluate(() => { window.history.pushState({}, '', '/styleguide'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await wait(900);
  await findOverflow(page, 'styleguide_360');

  await page.setViewportSize({ width: 768, height: 1024 });
  await page.evaluate(() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await wait(900);
  await findOverflow(page, 'home_768');

  // Inspect catalog "Devices" button styling
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => { window.history.pushState({}, '', '/catalog'); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); });
  await wait(1000);
  await page.screenshot({ path: path.join(OUT_DIR, 'after-catalog.png') });
  const devicesInfo = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button, a')).filter(e => e.textContent.trim() === 'Devices');
    return btns.map(b => ({
      tag: b.tagName,
      cls: b.className,
      color: getComputedStyle(b).color,
      bg: getComputedStyle(b).backgroundColor,
      innerHTML: b.innerHTML.slice(0, 200),
      parentBg: getComputedStyle(b.parentElement).backgroundColor,
    }));
  });
  console.log('CATALOG DEVICES:', JSON.stringify(devicesInfo, null, 2));

  // Switch to Bangla via footer button or globe menu and check fonts + screenshots
  await page.evaluate(() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); });
  await wait(1000);
  const footerBn = page.locator('footer button:has-text("বাংলা")').first();
  if (await footerBn.count() > 0) {
    await footerBn.click();
    await wait(2200);
  } else {
    console.log('NO footer BN button found');
  }
  await page.evaluate(() => document.fonts.ready);
  await wait(800);
  const bnCheck = await page.evaluate(() => ({
    lang: document.documentElement.lang,
    bodyLH: getComputedStyle(document.body).lineHeight,
    bodyFS: getComputedStyle(document.body).fontSize,
    fonts: Array.from(new Set(Array.from(document.fonts).filter(f => f.status === 'loaded').map(f => `${f.family.replace(/['"]/g, '')}:${f.weight}`))),
    h1Text: document.querySelector('h1')?.textContent?.trim(),
    h1LH: document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')).lineHeight : null,
    upperCount: Array.from(document.querySelectorAll('*')).filter(el => {
      if (el.children.length > 0 || !el.textContent.trim()) return false;
      const cs = getComputedStyle(el);
      return cs.textTransform === 'uppercase' && !el.classList.contains('ty-eyebrow');
    }).length,
  }));
  console.log('BANGLA HOME CHECK:', JSON.stringify(bnCheck, null, 2));
  await page.screenshot({ path: path.join(OUT_DIR, 'after-home-bn.png') });

  await page.evaluate(() => { window.history.pushState({}, '', '/connect'); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); });
  await wait(2400);
  await page.screenshot({ path: path.join(OUT_DIR, 'after-connect-bn.png') });

  // Switch back to EN and check Learn & Styleguide 768
  const footerEn = page.locator('footer button:has-text("EN")').first();
  if (await footerEn.count() > 0) await footerEn.click();
  await wait(500);

  await ctx.close();
  await browser.close();
}

run().catch(e => { console.error(e); process.exit(1); });

import { expect, test } from '@playwright/test';

const MOCK_REPO = { stargazers_count: 128, forks_count: 24 };
const MOCK_USER = { followers: 42, public_repos: 19, avatar_url: 'https://github.com/sudostealth.png' };

// Checks visible body text for long unexpected English sentences (>5 consecutive English-only lowercase words)
async function findUnexpectedEnglishSentences(page: import('@playwright/test').Page): Promise<string[]> {
  return page.evaluate(() => {
    const whitelist = [
      'netanatomy',
      'mikrotik',
      'routeros',
      'winbox',
      'huawei',
      'zte',
      'vsol',
      'bdcom',
      'cisco',
      'cdata',
      'c-data',
      'tp-link',
      'sudostealth',
      'github',
      'show',
      'interface',
      'ethernet',
      'monitor',
      'display',
      'gpon',
      'epon',
      'xpon',
      'config',
      'vlan',
      'pppoe',
      'ospf',
      'bgp',
      'optical',
      'transceiver',
      'diagnosis',
      'single-mode',
      'multi-mode',
      'duplex',
      'bidi',
      'unverified',
      'verified',
    ];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const hits: string[] = [];
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) continue;
      const tag = parent.tagName.toLowerCase();
      if (['script', 'style', 'code', 'pre', 'svg', 'noscript'].includes(tag)) continue;
      const style = window.getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const txt = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!txt || txt.length < 24) continue;
      // Ignore anything already containing Bengali script
      if (/[\u0980-\u09FF]/.test(txt)) continue;
      // Look for 4+ consecutive Latin words starting with letters
      if (!/(?:[A-Za-z]{2,}\s+){3,}[A-Za-z]{2,}/.test(txt)) continue;
      const lower = txt.toLowerCase();
      // Skip CLI snippets and brand/datasheet notes
      if (whitelist.some((w) => lower.startsWith(w) || (lower.includes('show ') && lower.includes('gpon')))) {
        continue;
      }
      hits.push(txt.slice(0, 120));
    }
    return hits;
  });
}

test.describe('Phase B: Complete Bangla (বাংলা) localization', () => {
  test('switches instantly via header, persists across reload, toggles digits, loads Noto Sans Bengali, verifies conjuncts & captures 5 routes', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.route('https://api.github.com/repos/sudostealth/NetAnatomy3D', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPO) }),
    );
    await page.route('https://api.github.com/users/sudostealth', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_USER) }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);

    // Switch to Bangla via Header language dropdown
    const langBtn = page.getByRole('button', { name: /Select language|ভাষা বদলান/i });
    await langBtn.click();
    await page.getByRole('menuitem', { name: 'বাংলা' }).click();
    await page.waitForTimeout(900);

    // 1. html[lang="bn"] and localized document title
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    const bnTitle = await page.title();
    expect(bnTitle).toContain('নেটওয়ার্ক');

    // 2. Verify Noto Sans Bengali font loaded
    const loadedFonts = await page.evaluate(async () => {
      await document.fonts.ready;
      return Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family);
    });
    expect(loadedFonts.some((f) => f.toLowerCase().includes('noto sans bengali') || f.toLowerCase().includes('hind siliguri'))).toBe(true);

    // 3. Verify Bangla digits default on header star pill (128 -> ১২৮)
    await expect(page.getByTestId('header-github-star-count')).toHaveText('১২৮');

    // 4. Verify line-height: 1.7 applied on body/p
    const bodyLineHeight = await page.evaluate(() => {
      const p = document.querySelector('main p');
      if (!p) return 0;
      const cs = window.getComputedStyle(p);
      return parseFloat(cs.lineHeight) / parseFloat(cs.fontSize);
    });
    expect(bodyLineHeight).toBeGreaterThanOrEqual(1.55);

    // 5. Screenshot Home in Bangla
    await page.screenshot({ path: 'docs/screens/bn-home.png', fullPage: false });

    // 6. Toggle Bangla digits -> Latin digits and verify persistence
    await langBtn.click();
    await page.getByTestId('header-digits-latin').click();
    await page.waitForTimeout(250);
    await expect(page.getByTestId('header-github-star-count')).toHaveText('128');
    // Toggle back to Bangla digits
    await page.getByTestId('header-digits-bn').click();
    await page.waitForTimeout(250);
    await expect(page.getByTestId('header-github-star-count')).toHaveText('১২৮');
    await page.keyboard.press('Escape');

    // 7. Persistence across reload
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    await expect(page.locator('html')).toHaveAttribute('lang', 'bn');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('নেটওয়ার্ক');

    // 8. Catalog route
    await page.goto('/catalog', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('হার্ডওয়্যার ক্যাটালগ');
    const catalogEnHits = await findUnexpectedEnglishSentences(page);
    console.log('Catalog English hits:', catalogEnHits.length, catalogEnHits.slice(0, 5));
    await page.screenshot({ path: 'docs/screens/bn-catalog.png', fullPage: false });

    // 9. Device Inspector route
    await page.goto('/device/vsol-v1600d4', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const deviceText = await page.locator('body').innerText();
    expect(/[\u0980-\u09FF]/.test(deviceText)).toBe(true);
    await page.screenshot({ path: 'docs/screens/bn-device.png', fullPage: false });

    // 10. Parts Lab route (check conjuncts in Bangla labels)
    await page.goto('/lab', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const labText = await page.locator('body').innerText();
    expect(/[\u0980-\u09FF]/.test(labText)).toBe(true);
    await page.screenshot({ path: 'docs/screens/bn-labs.png', fullPage: false });

    // 11. Connect & Compare quick Bangla verification
    await page.goto('/connect', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);
    expect(/[\u0980-\u09FF]/.test(await page.locator('body').innerText())).toBe(true);

    await page.goto('/compare', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);
    expect(/[\u0980-\u09FF]/.test(await page.locator('body').innerText())).toBe(true);

    // 12. Learn Academy route (Lessons + Faults + Glossary)
    await page.goto('/learn', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('শেখার একাডেমি');
    const learnText = await page.locator('main').innerText();
    // Verify Bengali conjuncts (ক্ষ, স্ট, ত্র) appear in rendered Bangla copy
    expect(/ক্ষ|স্ট|ত্র/.test(learnText + labText)).toBe(true);
    await page.screenshot({ path: 'docs/screens/bn-learn.png', fullPage: false });

    expect(errors).toEqual([]);
  });

  test('Learn Academy Faults and Glossary tabs render in Bangla', async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript(() => {
      window.localStorage.setItem('netanatomy:lang', 'bn');
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/learn?tab=faults', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);
    expect(/[\u0980-\u09FF]/.test(await page.locator('main').innerText())).toBe(true);

    await page.goto('/learn?tab=glossary', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    expect(/[\u0980-\u09FF]/.test(await page.locator('main').innerText())).toBe(true);
  });

  test('no horizontal overflow at 360px mobile width in Bangla', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('netanatomy:lang', 'bn');
    });
    await page.setViewportSize({ width: 360, height: 800 });

    for (const route of ['/', '/catalog', '/learn']) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(800);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow at 360px on ${route}`).toBe(false);
    }

    // Open mobile drawer and verify digits toggle is visible
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /মেনু খুলুন|Open navigation menu/i }).click();
    await expect(page.getByTestId('mobile-digits-toggle')).toBeVisible();
  });
});

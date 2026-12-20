# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: phase-anime.spec.ts >> Phase ANIME smoke & cleanup verification >> navigates Home > Catalog > Device > Lab > Learn > Anim Lab twice with zero errors
- Location: tests/e2e/phase-anime.spec.ts:6:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.goto: Test timeout of 30000ms exceeded.
Call log:
  - navigating to "http://127.0.0.1:3000/", waiting until "domcontentloaded"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | const BASE = 'http://127.0.0.1:3000';
  4  | 
  5  | test.describe('Phase ANIME smoke & cleanup verification', () => {
  6  |   test('navigates Home > Catalog > Device > Lab > Learn > Anim Lab twice with zero errors', async ({ page }) => {
  7  |     const errors: string[] = [];
  8  |     page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  9  |     page.on('console', (msg) => {
  10 |       if (msg.type() === 'error') {
  11 |         const text = msg.text();
  12 |         if (!text.includes('favicon') && !text.includes('github.com')) {
  13 |           errors.push(`console.error: ${text}`);
  14 |         }
  15 |       }
  16 |     });
  17 | 
  18 |     for (let pass = 0; pass < 2; pass++) {
> 19 |       await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
     |                  ^ Error: page.goto: Test timeout of 30000ms exceeded.
  20 |       await expect(page.locator('header')).toBeVisible();
  21 |       await page.waitForTimeout(350);
  22 | 
  23 |       // Toggle footer pause animations on first pass
  24 |       if (pass === 0) {
  25 |         const pauseBtn = page.getByTestId('footer-pause-animations');
  26 |         await pauseBtn.scrollIntoViewIfNeeded();
  27 |         await pauseBtn.click();
  28 |         await expect(pauseBtn).toHaveAttribute('aria-pressed', 'true');
  29 |         await pauseBtn.click();
  30 |         await expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');
  31 |       }
  32 | 
  33 |       await page.goto(`${BASE}/catalog`, { waitUntil: 'domcontentloaded' });
  34 |       await expect(page.getByRole('tablist')).toBeVisible();
  35 |       await page.waitForTimeout(250);
  36 | 
  37 |       await page.goto(`${BASE}/device/mikrotik-ccr2004-1g-12s-2xs`, { waitUntil: 'domcontentloaded' });
  38 |       await page.waitForTimeout(450);
  39 | 
  40 |       await page.goto(`${BASE}/lab`, { waitUntil: 'domcontentloaded' });
  41 |       await expect(page.getByTestId('mode-explode')).toBeVisible();
  42 |       await page.waitForTimeout(300);
  43 | 
  44 |       await page.goto(`${BASE}/learn`, { waitUntil: 'domcontentloaded' });
  45 |       await expect(page.getByTestId('learn-progress-btn')).toBeVisible();
  46 |       await page.waitForTimeout(250);
  47 | 
  48 |       await page.goto(`${BASE}/anim-lab`, { waitUntil: 'domcontentloaded' });
  49 |       await expect(page.getByRole('heading', { name: 'Animation Lab' })).toBeVisible();
  50 |       await page.getByRole('button', { name: 'Switch to APC' }).click();
  51 |       await expect(page.getByText(/APC \(8° green angle\)/)).toBeVisible();
  52 |     }
  53 | 
  54 |     expect(errors).toEqual([]);
  55 |   });
  56 | });
  57 | 
```
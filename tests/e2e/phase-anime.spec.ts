import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:3000';

test.describe('Phase ANIME smoke & cleanup verification', () => {
  test('navigates Home > Catalog > Device > Lab > Learn > Anim Lab twice with zero errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('favicon') && !text.includes('github.com')) {
          errors.push(`console.error: ${text}`);
        }
      }
    });

    for (let pass = 0; pass < 2; pass++) {
      await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('header')).toBeVisible();
      await page.waitForTimeout(350);

      // Toggle footer pause animations on first pass
      if (pass === 0) {
        const pauseBtn = page.getByTestId('footer-pause-animations');
        await pauseBtn.scrollIntoViewIfNeeded();
        await pauseBtn.click();
        await expect(pauseBtn).toHaveAttribute('aria-pressed', 'true');
        await pauseBtn.click();
        await expect(pauseBtn).toHaveAttribute('aria-pressed', 'false');
      }

      await page.goto(`${BASE}/catalog`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('tablist')).toBeVisible();
      await page.waitForTimeout(250);

      await page.goto(`${BASE}/device/mikrotik-ccr2004-1g-12s-2xs`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(450);

      await page.goto(`${BASE}/lab`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('mode-explode')).toBeVisible();
      await page.waitForTimeout(300);

      await page.goto(`${BASE}/learn`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('learn-progress-btn')).toBeVisible();
      await page.waitForTimeout(250);

      await page.goto(`${BASE}/anim-lab`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Animation Lab' })).toBeVisible();
      await page.getByRole('button', { name: 'Switch to APC' }).click();
      await expect(page.getByText(/APC \(8° green angle\)/)).toBeVisible();
    }

    expect(errors).toEqual([]);
  });
});

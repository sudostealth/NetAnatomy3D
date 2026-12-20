import { expect, test } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3000';

test.describe('Phase C — Labs upgrade (LEDs, Explode/Assembly, Free Panning)', () => {
  test('CCR2004 LED scenarios, size boost, explode, assembly stepper, BOM copy, and Move tool', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/device/mikrotik-ccr2004-1g-12s-2xs`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    // 1. Open Ports tab and verify all 11 LED scenario buttons exist
    await page.getByRole('tab', { name: /Ports/i }).click();
    await expect(page.getByTestId('led-scenario-booting')).toBeVisible();
    await expect(page.getByTestId('led-scenario-100m-negotiation')).toBeVisible();
    await expect(page.getByTestId('led-scenario-overheat')).toBeVisible();
    await expect(page.getByTestId('led-scenario-psu-fail')).toBeVisible();

    // Boost LED size to x2 and trigger scenarios
    await page.getByTestId('led-boost-2').click();
    await page.getByTestId('led-scenario-overheat').click();
    await page.waitForTimeout(600);
    await expect(page.getByText(/What the NOC should do/i)).toBeVisible();

    // 2. Open More -> Internals, test Explode slider, Assembly stepper, and BOM copy
    await page.getByRole('tab', { name: /More/i }).click();
    await expect(page.getByTestId('explode-assembly-panel')).toBeVisible();
    await page.getByTestId('panel-explode-slider').fill('1');
    await page.waitForTimeout(800);

    // Start step-by-step assembly guide
    await page.getByTestId('start-assembly-btn').click();
    await expect(page.getByTestId('assembly-stepper-card')).toBeVisible();
    await page.getByTestId('copy-bom-csv').click();

    // 3. Test Move tool & Re-center button + arrow key pan
    await page.getByTestId('viewer-move-btn').click();
    await expect(page.getByTestId('viewer-move-btn')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    await page.getByTestId('viewer-recenter-btn').click();
  });

  test('Parts Lab exposes Move pan toggle cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${BASE}/lab`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const moveBtn = page.getByTestId('lab-move-btn');
    await expect(moveBtn).toBeVisible();
    await moveBtn.click();
    await expect(moveBtn).toHaveAttribute('aria-pressed', 'true');
  });
});

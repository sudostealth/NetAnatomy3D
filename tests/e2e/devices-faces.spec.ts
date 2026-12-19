import { expect, test } from '@playwright/test';

const HERO_DEVICES = [
  { id: 'mikrotik-ccr2004-1g-12s-2xs', firstPreset: 'Front', secondPreset: 'Rear' },
  { id: 'huawei-ma5608t', firstPreset: 'Front', secondPreset: 'Rear' },
  { id: 'huawei-echolife-hg8145v5', firstPreset: 'Rear', secondPreset: 'Bottom' },
  { id: 'vsol-v1600d4', firstPreset: 'Front', secondPreset: 'Rear' },
  { id: 'ubiquiti-unifi-u6-pro', firstPreset: 'Top', secondPreset: 'Bottom' },
] as const;

test.describe('Phase U2: Data-Driven Reference Devices, Blueprint/Photo Modes & 6-Face Viewer', () => {
  test('renders 6-face blueprint contact sheet at /devices-gallery', async ({ page }, testInfo) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/devices-gallery', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { name: /All 43 Devices/i })).toBeVisible();
    await expect(page.getByText('MikroTik CCR2004-1G-12S+2XS')).toBeVisible();
    await expect(page.getByText('Ubiquiti UniFi U6 Pro Wi-Fi 6 AP')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('verify-gallery.png') });

    expect(pageErrors).toEqual([]);
  });

  for (const hero of HERO_DEVICES) {
    test(`verifies 6-face presets and WebGL views for ${hero.id}`, async ({ page }, testInfo) => {
      test.setTimeout(60_000);
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));
      page.on('console', (msg) => {
        if (msg.type() === 'error' || msg.text().includes('unmount a root')) {
          consoleErrors.push(msg.text());
        }
      });

      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/device/${hero.id}`, { waitUntil: 'networkidle' });

      await expect(page.locator('canvas')).toBeVisible();
      await expect(page.getByText('6-Face Hardware Map')).toBeVisible();

      // Snap to first face preset (e.g. Front / Top)
      await page.getByRole('button', { name: new RegExp(`^${hero.firstPreset}`) }).first().click();
      await page.waitForTimeout(950);
      await page.screenshot({ path: testInfo.outputPath(`verify-${hero.id}-a.png`) });

      // Snap to second face preset (e.g. Rear / Bottom)
      await page.getByRole('button', { name: new RegExp(`^${hero.secondPreset}`) }).first().click();
      await page.waitForTimeout(950);
      await page.screenshot({ path: testInfo.outputPath(`verify-${hero.id}-b.png`) });

      if (hero.id === 'mikrotik-ccr2004-1g-12s-2xs') {
        // Verify Left missing face renders ghost incomplete overlay cleanly without errors
        await page.getByRole('button', { name: /^Left/ }).first().click();
        await page.waitForTimeout(850);
        await page.screenshot({ path: testInfo.outputPath('verify-ccr2004-left-ghost.png') });

        // Switch back to Front and toggle Blueprint orthographic CAD mode
        await page.getByRole('button', { name: /^Front/ }).first().click();
        await page.waitForTimeout(750);
        await page.getByRole('button', { name: 'Blueprint' }).click();
        await page.waitForTimeout(700);
        await expect(page.getByText(/Blueprint Ortho/i)).toBeVisible();
        await expect(page.getByText('W: 443 mm')).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath('verify-ccr2004-blueprint.png') });

        // Switch back to Photo mode and verify numbered hotspot pin + Labels + Measure
        await page.getByRole('button', { name: 'Photo' }).click();
        await page.waitForTimeout(450);
        const firstPin = page.getByRole('button', { name: /^Hotspot 1:/ }).first();
        await expect(firstPin).toBeVisible();
        await firstPin.click();

        await page.getByRole('button', { name: 'Labels' }).click();
        await page.waitForTimeout(300);
        await expect(page.getByRole('button', { name: 'Labels' })).toHaveAttribute('aria-pressed', 'true');

        await page.getByRole('button', { name: 'Measure' }).click();
        await expect(page.getByText('Click point 1 on chassis')).toBeVisible();
      }

      expect(pageErrors).toEqual([]);
      expect(consoleErrors.filter((t) => t.includes('unmount'))).toEqual([]);
    });
  }
});

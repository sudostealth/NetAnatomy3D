import { expect, test } from '@playwright/test';

test.describe('Phase UX-3: Catalog & Device Inspector Redesign', () => {
  test('verifies /catalog desktop layout, segmented control, brand chips, and Filters drawer', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/catalog', { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);

    // Header + secondary gallery link + centered search
    await expect(page.getByRole('heading', { name: /Network Hardware Catalog/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /6-Face Blueprint Gallery/i })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: /Search hardware catalog/i })).toBeVisible();

    // Animated segmented control
    const tablist = page.getByRole('tablist', { name: /Catalog resource type/i });
    await expect(tablist.getByRole('tab', { name: /Devices/i })).toBeVisible();
    await expect(tablist.getByRole('tab', { name: /Optics/i })).toBeVisible();
    await expect(tablist.getByRole('tab', { name: /Cables/i })).toBeVisible();
    await expect(tablist.getByRole('tab', { name: /Connectors/i })).toBeVisible();

    // Brand chips & category row
    await expect(page.getByRole('group', { name: /Filter by brand/i })).toBeVisible();
    await expect(page.getByRole('group', { name: /Device category filter/i })).toBeVisible();

    // Wait for thumbnails to finish decoding before desktop screenshot
    await expect(async () => {
      const stats = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img'));
        return {
          total: imgs.length,
          loaded: imgs.filter((img) => img.complete && img.naturalWidth > 0).length,
        };
      });
      expect(stats.total).toBeGreaterThan(0);
      expect(stats.loaded).toBeGreaterThan(0);
    }).toPass({ timeout: 10_000 });
    await page.screenshot({ path: 'docs/screens/ux3-catalog-desktop.png', fullPage: false });

    // Open right Filters drawer and apply filters
    await page.getByTestId('catalog-filters-btn').click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await drawer.getByLabel(/Minimum Link Speed/i).selectOption('10');
    await drawer.getByLabel(/Port \/ Transceiver Cage/i).selectOption('SFP+');
    await drawer.getByRole('button', { name: /Show \d+ devices/i }).click();
    await expect(drawer).toBeHidden();

    // Removable active filter chips appear
    const chips = page.getByTestId('active-filter-chips');
    await expect(chips).toBeVisible();
    await expect(chips.getByRole('button', { name: /Min 10G\+/i })).toBeVisible();
    await expect(chips.getByRole('button', { name: /Port: SFP\+/i })).toBeVisible();

    // Remove one chip and verify clear all
    await chips.getByRole('button', { name: /Port: SFP\+/i }).click();
    await expect(chips.getByRole('button', { name: /Port: SFP\+/i })).toBeHidden();
    await chips.getByRole('button', { name: /Clear all/i }).click();
    await expect(chips).toBeHidden();

    // Switch segmented control to Optics and search
    await tablist.getByRole('tab', { name: /Optics/i }).click();
    await expect(tablist.getByRole('tab', { name: /Optics/i })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.getByRole('searchbox', { name: /Search hardware catalog/i }).fill('SFP+');
    await page.waitForTimeout(150);

    expect(pageErrors).toEqual([]);
  });

  test('verifies /catalog mobile viewport has zero horizontal overflow', async ({ page }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/catalog', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);

    await page.screenshot({ path: 'docs/screens/ux3-catalog-mobile.png', fullPage: false });
    expect(pageErrors).toEqual([]);
  });

  test('verifies /device/:id 65/35 viewer-first layout, floating toolbar, 6 tabs, and accordions', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/device/mikrotik-ccr2004-1g-12s-2xs', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    // Canvas & 6-tab row visible
    await expect(page.locator('canvas')).toBeVisible();
    const inspectorTabs = page.getByRole('tablist', { name: /Device inspector sections/i });
    for (const label of ['Overview', 'Ports', 'Modules', 'Connect', 'Learn', 'More']) {
      await expect(inspectorTabs.getByRole('tab', { name: label, exact: true })).toBeVisible();
    }

    // Single verification status chip near title with details popover
    const statusChip = page.getByRole('button', { name: /^(Verified|Partly verified)$/ });
    await expect(statusChip).toBeVisible();
    await statusChip.click();
    await expect(page.getByRole('dialog', { name: /Verification details/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Verification details/i })).toBeHidden();

    // Capture desktop overview screenshot with toolbar visible
    await page.mouse.move(320, 420);
    await page.waitForTimeout(200);
    const toolbar = page.getByTestId('viewer-floating-toolbar');
    await expect(toolbar).toHaveAttribute('data-visible', 'true');
    await page.screenshot({ path: 'docs/screens/ux3-device-desktop.png', fullPage: false });

    // Faceplate map accordion is closed by default, opens calmly on click
    const faceplateBtn = page.getByRole('button', { name: /Faceplate map/i });
    await expect(faceplateBtn).toHaveAttribute('aria-expanded', 'false');
    await faceplateBtn.click();
    await expect(faceplateBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText(/Reference photo needed/i).first()).toBeVisible();

    // Floating toolbar View dropdown & Tools popover
    await page.getByTestId('viewer-view-dropdown').click();
    await expect(page.getByRole('menu')).toBeVisible();
    await page.getByRole('menuitem', { name: 'Rear' }).click();
    await expect(page.getByTestId('viewer-view-dropdown')).toContainText('Rear');

    await page.getByTestId('viewer-tools-btn').click();
    await expect(page.getByTestId('viewer-tools-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('viewer-tools-popover')).toBeHidden();

    // Auto-hide check after 3s idle
    await page.waitForTimeout(3300);
    await expect(toolbar).toHaveAttribute('data-visible', 'false');

    // Ports tab: searchable + grouped list
    await inspectorTabs.getByRole('tab', { name: 'Ports', exact: true }).click();
    await page.waitForTimeout(250);
    await expect(page.getByText(/sfp-sfpplus1/i).first()).toBeVisible();
    await page.screenshot({ path: 'docs/screens/ux3-device-ports.png', fullPage: false });

    // More tab: Internals, Config CLI, Faults sub-switcher
    await inspectorTabs.getByRole('tab', { name: 'More', exact: true }).click();
    const moreGroup = page.getByRole('group', { name: /Additional inspector sections/i });
    await expect(moreGroup.getByRole('button', { name: 'Internals' })).toBeVisible();
    await expect(moreGroup.getByRole('button', { name: 'Config CLI' })).toBeVisible();
    await expect(moreGroup.getByRole('button', { name: 'Faults' })).toBeVisible();
    await moreGroup.getByRole('button', { name: 'Config CLI' }).click();
    await expect(page.getByText('/interface ethernet monitor sfp-sfpplus1 once')).toBeVisible();
    await moreGroup.getByRole('button', { name: 'Faults' }).click();
    await expect(page.getByText(/Field Faults Playbook/i)).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});

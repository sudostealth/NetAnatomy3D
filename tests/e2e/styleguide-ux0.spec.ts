import { expect, test } from '@playwright/test';

test.describe('Phase UX-0 Calm Design System & Styleguide', () => {
  test('renders /styleguide tokens, interactive tabs, accordion, and drawer without errors', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/styleguide', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(350);

    await expect(
      page.getByRole('heading', { name: /Calm Design System/i }),
    ).toBeVisible();
    await expect(page.getByText('#0B0F17').first()).toBeVisible();
    await expect(page.getByText('#22D3EE').first()).toBeVisible();
    await expect(page.getByText('#A78BFA').first()).toBeVisible();

    // Tabs interaction
    const portsTab = page.getByRole('tab', { name: /Port Matrix/i });
    await portsTab.click();
    await expect(portsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/10GBASE-LR · 1310nm/i)).toBeVisible();

    // Accordion interaction
    const accordionTrigger = page
      .getByRole('button', { name: /Optical Budget Assumptions/i })
      .first();
    await accordionTrigger.click();
    await expect(page.getByText(/0\.35 dB\/km/i)).toBeVisible();

    // Drawer opens and closes cleanly on Escape
    await page.getByRole('button', { name: /Open Slide-Over Drawer/i }).click();
    const drawerDialog = page.getByRole('dialog');
    await expect(drawerDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(drawerDialog).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('renders calm design system cleanly across /catalog, /learn, and /connect', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });

    await page.goto('/catalog', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /Hardware Catalog/i })).toBeVisible();

    await page.goto('/learn', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Learn Academy/i }),
    ).toBeVisible();

    await page.goto('/connect', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /3D Port-to-Port Compatibility Lab/i }),
    ).toBeVisible();

    expect(errors).toEqual([]);
  });
});

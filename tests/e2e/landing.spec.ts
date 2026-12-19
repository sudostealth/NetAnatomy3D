import { expect, test } from '@playwright/test';

test.describe('NetAnatomy 3D Landing Page & Shell (Phase UX-2)', () => {
  test('renders simplified header, single-focus hero, Labs dropdown, sections, and footer at 1440px desktop', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    await expect(
      page.getByRole('heading', {
        name: /Understand network hardware by touching it\./i,
      }),
    ).toBeVisible();
    await expect(page.getByTestId('hero-3d-stage')).toBeVisible();
    await expect(page.getByTestId('hero-stats')).toBeVisible();
    await expect(page.getByText(/Built by sudostealth/i)).toBeVisible();
    await expect(
      page.getByText(/Specs for educational use\. Brand names belong to their owners; no affiliation\./i),
    ).toBeVisible();

    // Open Labs mega menu dropdown and verify 3D Lab + Parts Lab entries
    const labsBtn = page.getByRole('button', { name: /^Labs$/i });
    await labsBtn.click();
    await expect(page.getByRole('menuitem', { name: /3D Lab/i })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Parts Lab/i })).toBeVisible();
    await page.keyboard.press('Escape');

    // Open language icon dropdown
    await page.getByRole('button', { name: /Select language/i }).click();
    await expect(page.getByRole('menuitem', { name: /বাংলা/i })).toBeVisible();
    await page.keyboard.press('Escape');

    // Capture desktop above-the-fold hero screenshot
    await page.screenshot({
      path: 'docs/screens/landing-desktop-hero.png',
      fullPage: false,
    });

    // Trigger once-only scroll reveals across all sections before full-page screenshot
    const maxScroll = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y <= maxScroll; y += 520) {
      await page.evaluate((pos) => window.scrollTo(0, pos), y);
      await page.waitForTimeout(180);
    }
    await page.waitForTimeout(450);

    // Capture desktop footer screenshot while scrolled at bottom (verifies frosted shrunk header)
    await page.screenshot({
      path: 'docs/screens/landing-desktop-footer.png',
      fullPage: false,
    });

    // Capture full desktop page screenshot with every revealed section visible
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    await page.screenshot({
      path: 'docs/screens/landing-desktop-full.png',
      fullPage: true,
    });

    // Test Ctrl+K command palette opens and closes
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: /Quick command palette/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Quick command palette/i })).toBeHidden();

    expect(errors).toEqual([]);
  });

  test('renders responsive layout and slide-in mobile drawer at 390px viewport', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    await expect(
      page.getByRole('heading', {
        name: /Understand network hardware by touching it\./i,
      }),
    ).toBeVisible();
    await expect(page.getByTestId('hero-3d-stage')).toBeVisible();
    await expect(page.getByText(/Built by sudostealth/i)).toBeVisible();

    await page.screenshot({
      path: 'docs/screens/landing-mobile-hero.png',
      fullPage: false,
    });

    // Test mobile slide-in drawer
    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    const drawer = page.getByRole('dialog', { name: /Mobile navigation drawer/i });
    await expect(drawer).toBeVisible();
    await page.getByRole('button', { name: /Close navigation menu/i }).click();
    await expect(drawer).toBeHidden();

    await page.screenshot({
      path: 'docs/screens/landing-mobile-full.png',
      fullPage: true,
    });

    expect(errors).toEqual([]);
  });
});

import { expect, test } from '@playwright/test';

test.describe('Phase UX-1 Ambient Background & Motion System', () => {
  test('renders hero vs subtle backdrop intensity, low-quality toggle, and captures visuals', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);

    const backdrop = page.getByTestId('ambient-backdrop');
    await expect(backdrop).toBeVisible();
    await expect(backdrop).toHaveAttribute('data-intensity', 'hero');
    await expect(backdrop).toHaveAttribute('data-canvas-active', 'true');
    await expect(backdrop).toHaveAttribute('data-animation-state', 'running');

    // Low quality toggle disables ambient canvas
    const lowQualityBtn = page.getByRole('button', { name: /Low Quality:/i });
    await lowQualityBtn.scrollIntoViewIfNeeded();
    await lowQualityBtn.click();
    await expect(backdrop).toHaveAttribute('data-canvas-active', 'false');
    await expect(backdrop.locator('canvas')).toHaveCount(0);

    // Re-enable high quality
    await lowQualityBtn.click();
    await expect(backdrop).toHaveAttribute('data-canvas-active', 'true');

    // Navigate to /catalog -> intensity drops to subtle (40%)
    await page.goto('/catalog', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('ambient-backdrop')).toHaveAttribute(
      'data-intensity',
      'subtle',
    );

    // Styleguide Motion section
    await page.goto('/styleguide', { waitUntil: 'domcontentloaded' });
    await expect(
      page.getByRole('heading', { name: /Motion System Presets/i }),
    ).toBeVisible();
    await page.getByRole('button', { name: /Replay Presets/i }).click();

    expect(errors).toEqual([]);
  });

  test('disables ambient canvas and pauses animations under prefers-reduced-motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);

    const backdrop = page.getByTestId('ambient-backdrop');
    await expect(backdrop).toBeVisible();
    await expect(backdrop).toHaveAttribute('data-canvas-active', 'false');
    await expect(backdrop).toHaveAttribute('data-animation-state', 'paused');
    await expect(backdrop.locator('canvas')).toHaveCount(0);
  });
});

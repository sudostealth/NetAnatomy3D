import { expect, test } from '@playwright/test';

test.describe('Phase UX-4: Simplified Parts Lab & Learn Academy', () => {
  test('verifies Parts Lab desktop layout, variant controls, RJ45 stepper, 6-icon mode dock, and 4 inspector tabs', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/lab', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);

    // Left rail + Variant segmented control + circular color swatches + RJ45 bottom stepper
    await expect(page.getByRole('navigation', { name: 'Parts switcher' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Variant' })).toBeVisible();
    const swatches = page.getByRole('group', { name: 'Color swatches' });
    await expect(swatches).toBeVisible();
    const firstSwatchText = (await swatches.getByRole('button').first().innerText()).trim();
    expect(firstSwatchText).toBe('');

    const stepper = page.getByTestId('assembly-stepper');
    await expect(stepper).toBeVisible();
    await expect(stepper.getByRole('button', { name: /Mated/i })).toBeVisible();
    await expect(stepper.getByRole('button', { name: /Plug/i })).toBeVisible();
    await expect(stepper.getByRole('button', { name: /Jack/i })).toBeVisible();

    // 4 inspector tabs only
    const tabs = page.getByRole('tablist', { name: 'Part documentation tabs' });
    for (const label of ['About', 'Specs', 'Parts', 'Quiz']) {
      await expect(tabs.getByRole('tab', { name: label, exact: true })).toBeVisible();
    }

    // Open Explode mode panel above 6-icon dock
    await page.getByTestId('mode-explode').click();
    await expect(page.getByTestId('explode-panel')).toBeVisible();
    await page.screenshot({ path: 'docs/screens/ux4-lab-desktop.png', fullPage: false });

    // Switch through Section, Insert, Measure panels
    await page.getByTestId('mode-section').click();
    await expect(page.getByTestId('section-cut-panel')).toBeVisible();
    await page.getByTestId('mode-insert').click();
    await expect(page.getByTestId('walkthrough-panel')).toBeVisible();
    await page.getByTestId('mode-measure').click();
    await expect(page.getByTestId('measure-tool-panel')).toBeVisible();
    await page.getByTestId('mode-explode').click();

    // Specs tab shows 5 rows initially + expands on click
    await tabs.getByRole('tab', { name: 'Specs', exact: true }).click();
    const specRowsBefore = await page.getByTestId('part-specs-panel').locator('dt').count();
    expect(specRowsBefore).toBeLessThanOrEqual(5);
    const showAllBtn = page.getByRole('button', { name: /Show all specs/i });
    if (await showAllBtn.isVisible()) {
      await showAllBtn.click();
      const specRowsAfter = await page.getByTestId('part-specs-panel').locator('dt').count();
      expect(specRowsAfter).toBeGreaterThan(specRowsBefore);
    }

    // Parts tab hotspot click glides in + Esc returns smoothly
    await tabs.getByRole('tab', { name: 'Parts', exact: true }).click();
    await page.getByTestId('part-hotspots-panel').getByRole('button').first().click();
    await expect(page.getByText(/Zoomed Feature/i)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText(/Zoomed Feature/i)).toBeHidden();

    // Scope & Compare modes reachable from dock
    await page.getByTestId('mode-scope').click();
    await expect(page.getByTestId('fiber-inspection-scope')).toBeVisible();
    await page.getByTestId('mode-compare').click();
    await expect(page.getByTestId('compare-mode-viewport')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('verifies Parts Lab inspector starts collapsed on mobile and opens via thin handle', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/lab', { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);

    const handle = page.getByTestId('lab-inspector-handle');
    await expect(handle).toBeVisible();
    await expect(handle).toHaveAttribute('aria-expanded', 'false');
    await page.screenshot({ path: 'docs/screens/ux4-lab-mobile.png', fullPage: false });

    await handle.click();
    await expect(page.getByRole('complementary', { name: 'Part inspector panel' })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('verifies Learn Academy static gradient, progress popover, timeline, 1-question quiz, fault card, and A-Z glossary', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/learn', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    // Static soft gradient only (no moving network canvas)
    const backdrop = page.getByTestId('ambient-backdrop');
    await expect(backdrop).toHaveAttribute('data-static-gradient', 'true');
    await expect(backdrop).toHaveAttribute('data-canvas-active', 'false');

    // Title + single progress bar + Progress popover
    await expect(page.getByRole('heading', { name: /Learn Academy/i })).toBeVisible();
    await expect(page.getByText(/of 6 lessons/i)).toBeVisible();
    await page.getByTestId('learn-progress-btn').click();
    await expect(page.getByRole('dialog', { name: /Academy progress and badges/i })).toBeVisible();
    await page.keyboard.press('Escape');

    // Left vertical timeline & Field rule callout
    await expect(page.getByRole('navigation', { name: 'Course lessons' })).toBeVisible();
    await expect(page.getByText(/Field rule:/i).first()).toBeVisible();
    await page.screenshot({ path: 'docs/screens/ux4-learn-desktop.png', fullPage: false });

    // Guided flow: Learn -> Try it -> Quiz (one question per screen)
    await page.getByRole('button', { name: /Continue to Try it/i }).click();
    await expect(page.getByRole('heading', { name: /Try it in 3D/i })).toBeVisible();
    await page.getByRole('button', { name: /Start Quiz/i }).click();
    await expect(page.getByText(/Question 1 of 3/i)).toBeVisible();
    await page.screenshot({ path: 'docs/screens/ux4-learn-quiz.png', fullPage: false });

    // Fault Scenarios: one scenario at a time
    const sectionTabs = page.getByRole('tablist', { name: 'Learn sections' });
    await sectionTabs.getByRole('tab', { name: 'Faults' }).click();
    await expect(page.getByText(/Scenario 1 of/i)).toBeVisible();
    await page.screenshot({ path: 'docs/screens/ux4-learn-faults.png', fullPage: false });

    // Glossary: searchable list with A-Z jump
    await sectionTabs.getByRole('tab', { name: 'Glossary' }).click();
    await expect(page.getByRole('navigation', { name: /Glossary A to Z jump/i })).toBeVisible();
    await page.screenshot({ path: 'docs/screens/ux4-learn-glossary.png', fullPage: false });

    expect(errors).toEqual([]);
  });
});

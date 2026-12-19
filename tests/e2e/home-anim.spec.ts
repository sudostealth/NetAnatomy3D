import { expect, test } from '@playwright/test';

test.describe('Phase HOME-ANIM: Home Page Networking Scroll & Mouse Interactions', () => {
  test('desktop 1440px: scroll line, rack-unit dots, pinned story + Break it, horizontal brands, NOC CLI, footer fiber line', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(700);

    // 1. Fiber scroll-progress line under header & right-edge 5 rack-unit ticks
    await expect(page.getByTestId('scroll-fiber-progress')).toBeVisible();
    const rackNav = page.getByTestId('rack-unit-nav');
    await expect(rackNav).toBeVisible();
    await expect(rackNav.getByRole('button')).toHaveCount(5);

    // 2. Hero empty click triggers PING ripple safely with no error
    await page.mouse.click(420, 140);
    await page.waitForTimeout(300);

    // 3. Brand horizontal scroll rail
    const brandSection = page.getByTestId('brand-scroll-section');
    await expect(brandSection).toBeVisible();
    await brandSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    await page.screenshot({ path: 'docs/screens/home-anim-brands.png', fullPage: false });

    // 4. Pinned Fiber Link Story (steps 1 -> 5 + Break it + Skip animation)
    const story = page.getByTestId('fiber-link-story');
    await expect(story).toHaveAttribute('data-mode', 'pinned');
    await page.getByTestId('story-step-btn-5').scrollIntoViewIfNeeded();
    await page.getByTestId('story-step-btn-5').click();
    await page.waitForTimeout(450);

    await expect(page.getByTestId('onu-rx-reading')).toContainText('-21.4 dBm');
    await expect(page.getByTestId('onu-los-led')).toHaveAttribute('data-status', 'ok');

    // Click "Break it" -> drops Rx and flips LOS LED red
    await page.getByTestId('break-fiber-btn').click();
    await page.waitForTimeout(350);
    await expect(page.getByTestId('onu-rx-reading')).toContainText('-34.8 dBm');
    await expect(page.getByTestId('onu-los-led')).toHaveAttribute('data-status', 'fault');

    await page.screenshot({ path: 'docs/screens/home-anim-fiber-fault.png', fullPage: false });

    // Click "Skip animation" scrolls smoothly past story to Learn
    await page.getByTestId('skip-fiber-story').click();
    await page.waitForTimeout(550);

    // 5. NOC terminal tabs & viewport-triggered typing
    const nocSection = page.getByTestId('noc-terminal-section');
    await nocSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    await expect(nocSection).toContainText('show gpon');
    await page.getByTestId('noc-tab-mikrotik-sfp').click();
    await page.waitForTimeout(650);
    await expect(nocSection).toContainText('/interface ethernet monitor');
    await page.screenshot({ path: 'docs/screens/home-anim-noc-cli.png', fullPage: false });

    // 6. Footer top fiber line draws on view
    const footer = page.getByTestId('site-footer');
    await footer.scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await expect(page.getByTestId('footer-fiber-line')).toBeVisible();
    await expect(page.getByTestId('footer-github-pill')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('reduced-motion degrades pinned fiber story to 5 static stacked cards', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(450);

    const story = page.getByTestId('fiber-link-story');
    await expect(story).toHaveAttribute('data-mode', 'static');
    await expect(page.getByTestId('fiber-static-card-1')).toBeVisible();
    await expect(page.getByTestId('fiber-static-card-5')).toBeVisible();

    // Custom cursor is disabled on reduced motion
    await expect(page.getByTestId('custom-cursor')).toHaveCount(0);

    expect(errors).toEqual([]);
  });

  test('mobile 390px renders cleanly without horizontal overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(600);

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 2,
    );
    expect(hasOverflow).toBe(false);
    await page.screenshot({ path: 'docs/screens/home-anim-mobile.png', fullPage: false });

    expect(errors).toEqual([]);
  });
});

import { expect, test } from '@playwright/test';

const MOCK_REPO = {
  stargazers_count: 128,
  forks_count: 24,
};

const MOCK_USER = {
  followers: 42,
  public_repos: 19,
  avatar_url: 'https://github.com/sudostealth.png',
};

test.describe('Phase A: Footer redesign & GitHub integration', () => {
  test('renders header Star pill, footer profile card, interactive canvas, Bangla digits, and captures desktop + mobile screenshots', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.route('https://api.github.com/repos/sudostealth/NetAnatomy3D', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_REPO),
      }),
    );

    await page.route('https://api.github.com/users/sudostealth', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_USER),
      }),
    );

    // Desktop 1440×900
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(950); // Allow count-up animation to complete

    // Header Star pill with live count
    const headerStar = page.getByTestId('header-github-star');
    await expect(headerStar).toBeVisible();
    await expect(headerStar).toHaveAttribute('href', 'https://github.com/sudostealth/NetAnatomy3D');
    await expect(headerStar).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(page.getByTestId('header-github-star-count')).toHaveText('128');

    // No horizontal overflow at desktop
    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(desktopOverflow).toBe(false);

    // Screenshot header on desktop
    await page.screenshot({ path: 'docs/screens/phase-a-header-desktop.png', fullPage: false });

    // Scroll to bottom so the full footer including top fiber edge is visible
    const footer = page.getByTestId('site-footer');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1050); // Allow profile card stat chips count-up + fiber line draw

    // Verify all existing footer links remain intact
    for (const label of [
      'Catalog',
      '3D Lab',
      'Parts Lab',
      'Connect',
      'Compare',
      'Learning Path',
      'Fault Scenarios',
      'Glossary',
      'Design System',
      'Docs',
      'Report a wrong spec',
      'Changelog',
      'GitHub Repository',
    ]) {
      await expect(footer.getByRole('link', { name: new RegExp(label, 'i') }).first()).toBeVisible();
    }

    // Verify canvas & profile card stats
    await expect(page.getByTestId('footer-network-canvas')).toBeVisible();
    await expect(page.getByTestId('github-profile-card')).toBeVisible();
    await expect(page.getByTestId('profile-stat-stars')).toContainText('128');
    await expect(page.getByTestId('profile-stat-followers')).toContainText('42');
    await expect(page.getByTestId('profile-stat-repos')).toContainText('19');
    await expect(page.getByTestId('footer-github-star-count')).toHaveText('128');

    // Trigger mouse pointer spotlight / MAC-learning links inside footer
    const footerBox = await footer.boundingBox();
    if (footerBox) {
      await page.mouse.move(footerBox.x + footerBox.width * 0.52, footerBox.y + footerBox.height * 0.48);
      await page.waitForTimeout(300);
    }

    await page.screenshot({ path: 'docs/screens/phase-a-footer-desktop.png', fullPage: false });

    // Test Bangla language switch in footer -> digits localize to Bangla
    const langSwitch = page.getByTestId('footer-language-switch');
    await langSwitch.getByRole('button', { name: 'বাংলা' }).click();
    await page.waitForTimeout(200);
    await expect(page.getByTestId('header-github-star-count')).toHaveText('১২৮');
    await expect(page.getByTestId('footer-github-star-count')).toHaveText('১২৮');
    await expect(page.getByTestId('profile-stat-followers')).toContainText('৪২');
    await expect(page.getByTestId('profile-stat-repos')).toContainText('১৯');

    // Switch back to EN for mobile check
    await langSwitch.getByRole('button', { name: 'EN' }).click();
    await page.waitForTimeout(150);

    // Click magnetic back-to-top -> light pulse appears
    await page.getByTestId('footer-back-to-top').click();
    await expect(page.getByTestId('back-to-top-pulse')).toBeVisible();

    // Mobile 390×844
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);

    // Header Star pill hidden on mobile top bar, visible inside slide-in drawer
    await expect(page.getByTestId('header-github-star')).toBeHidden();
    await page.getByRole('button', { name: /Open navigation menu/i }).click();
    await expect(page.getByTestId('mobile-drawer-github-star')).toBeVisible();
    await page.getByRole('button', { name: /Close navigation menu/i }).click();

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(950);

    await page.screenshot({ path: 'docs/screens/phase-a-footer-mobile.png', fullPage: false });

    const mobileOverflow = await page.evaluate(() => {
      const vw = window.innerWidth;
      const offenders = Array.from(document.querySelectorAll('*'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.right > vw + 1 && getComputedStyle(el).position !== 'fixed';
        })
        .slice(0, 8)
        .map((el) => `${el.tagName}.${(el.className || '').toString().slice(0, 40)} right=${Math.round(el.getBoundingClientRect().right)}`);
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: vw,
        footerScrollWidth: document.querySelector('[data-testid="site-footer"]')?.scrollWidth ?? 0,
        offenders,
      };
    });
    expect(mobileOverflow.footerScrollWidth).toBeLessThanOrEqual(mobileOverflow.innerWidth + 1);
    expect(mobileOverflow.scrollWidth, JSON.stringify(mobileOverflow)).toBeLessThanOrEqual(
      mobileOverflow.innerWidth + 1,
    );
    expect(errors).toEqual([]);
  });

  test('falls back gracefully to star icon with no number when GitHub API rate-limits and no cache exists', async ({
    page,
  }) => {
    await page.route('https://api.github.com/**', (route) =>
      route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"rate limit"}' }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/catalog', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(450);

    const headerStar = page.getByTestId('header-github-star');
    await expect(headerStar).toBeVisible();
    await expect(page.getByTestId('header-github-star-count')).toHaveCount(0);

    const footerRepo = page.getByTestId('footer-github-repo-link');
    await footerRepo.scrollIntoViewIfNeeded();
    await expect(footerRepo).toBeVisible();
    await expect(page.getByTestId('footer-github-star-count')).toHaveCount(0);
  });

  test('keeps last cached GitHub values on API failure and formats 1.2k compact counts', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'netanatomy:github-stats:v1',
        JSON.stringify({
          timestamp: Date.now() - 2 * 60 * 60 * 1000, // stale (>60m)
          data: {
            stars: 1240,
            forks: 88,
            followers: 310,
            public_repos: 27,
            avatar_url: 'https://github.com/sudostealth.png',
          },
        }),
      );
    });

    await page.route('https://api.github.com/**', (route) =>
      route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"rate limit"}' }),
    );

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/catalog', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(950);

    await expect(page.getByTestId('header-github-star-count')).toHaveText('1.2k');
    await page.getByTestId('site-footer').scrollIntoViewIfNeeded();
    await page.waitForTimeout(950);
    await expect(page.getByTestId('footer-github-star-count')).toHaveText('1.2k');
  });
});

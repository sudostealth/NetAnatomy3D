import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const SHOT_DIR = path.resolve(process.cwd(), '.tmp-lab-u4-shots');

test.describe('Phase U4 Parts Lab — All 10 Mechanisms & Visual Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test.afterAll(() => {
    if (!process.env.KEEP_U4_SHOTS) {
      fs.rmSync(SHOT_DIR, { recursive: true, force: true });
    }
  });

  test('exercises all 10 interactive mechanisms cleanly with zero runtime errors', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/lab', { waitUntil: 'networkidle' });
    await page.waitForTimeout(900);

    // 1. Zoom-to-part + Macro Mode (click Parts tab -> select a hotspot -> verify Zoomed state & Esc reset)
    await page.getByRole('tab', { name: /Parts \(/i }).click();
    await page.getByTestId('part-hotspots-panel').getByRole('button', { name: /8 Gold-Plated 8P8C Contacts/i }).click();
    await page.waitForTimeout(900);
    await expect(page.getByText(/Zoomed Feature/i)).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '01-zoom-to-part-macro.png') });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);

    // 2. Ordered Explode Slider (RJ45 -> boot > latch > housing > contacts > wire guide)
    const explodeSlider = page.locator('#lab-explode-slider');
    await explodeSlider.fill('0.85');
    await explodeSlider.dispatchEvent('change');
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(SHOT_DIR, '02-ordered-explode.png') });
    await explodeSlider.fill('0');

    // 3. Section Cut Mode (Switch to SFP+ Transceiver and slice Y-axis)
    await page.getByRole('button', { name: /SFP \/ SFP\+/i }).click();
    await page.waitForTimeout(500);
    await page.getByTestId('mode-section').click();
    await page.waitForTimeout(600);
    await expect(page.getByTestId('section-cut-panel')).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '03-section-cut.png') });
    await page.getByTestId('mode-inspect').click();

    // 4. Insert / Remove Simulation & Patch Cord Bend Radius Warning
    await page.getByTestId('toggle-insert-sim').click(); // Eject SFP+
    await page.waitForTimeout(650);
    await page.getByTestId('toggle-insert-sim').click(); // Re-insert SFP+
    await page.waitForTimeout(650);
    await expect(page.getByText(/CLICK · Latched & Seated/i)).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '04-insert-remove-sfp.png') });

    await page.getByRole('button', { name: /Flexible Patch Cord/i }).click();
    await page.waitForTimeout(500);
    const bendSlider = page.locator('#bend-radius-slider');
    await bendSlider.fill('19');
    await page.waitForTimeout(550);
    await expect(page.getByText(/macro-bend loss/i)).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '04b-bend-radius-warning.png') });

    // 5. Assembly Walkthrough (RJ45 T568B Crimp & Fusion Splice)
    await page.getByTestId('mode-walkthrough').click();
    await page.waitForTimeout(500);
    await expect(page.getByTestId('walkthrough-panel')).toBeVisible();
    await page.getByRole('button', { name: /Next Step/i }).click();
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /Next Step/i }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOT_DIR, '05-assembly-walkthrough.png') });

    // 6. Measure Tool (Switch to Optical Connectors & Snap 2 features)
    await page.getByRole('button', { name: /Optical Connectors/i }).click();
    await page.waitForTimeout(450);
    await page.getByTestId('mode-measure').click();
    await page.waitForTimeout(450);
    const measurePanel = page.getByTestId('measure-tool-panel');
    await expect(measurePanel).toBeVisible();
    await measurePanel.getByRole('button', { name: /Ferrule End-Face/i }).click();
    await measurePanel.getByRole('button', { name: /Ferrule Collar/i }).click();
    await page.waitForTimeout(500);
    await expect(measurePanel.getByText(/7\.40 mm/i)).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '06-measure-tool.png') });

    // 7. Fiber Inspection Scope (IEC 61300-3-35: Clean -> Dust -> Oil + UPC vs APC)
    await page.getByTestId('mode-scope').click();
    await page.waitForTimeout(400);
    const scopePanel = page.getByTestId('fiber-inspection-scope');
    await expect(scopePanel).toBeVisible();
    await scopePanel.getByRole('button', { name: /^dust$/i }).click();
    await expect(scopePanel.getByText('IEC FAIL')).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '07-fiber-inspection-scope.png') });

    // 8. Light Path Mode (Fiber Cross-Section BiDi TIR + PLC Splitter 1:16)
    await page.getByRole('button', { name: /Optical Fiber Layers/i }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOT_DIR, '08-light-path-tir.png') });

    // 9. Cross-Sections (UTP Cat6a Foil + Fiber Cross Section)
    await page.getByRole('button', { name: /UTP \/ S-FTP Cable/i }).click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /Cat6a \(Foil\)/i }).click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(SHOT_DIR, '09-cross-section-cat6a.png') });

    // 10. Compare Mode (LC vs SC and SFP+ vs QSFP+)
    await page.getByTestId('mode-compare').click();
    await page.waitForTimeout(600);
    await expect(page.getByTestId('compare-mode-viewport')).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, '10-compare-mode.png') });

    expect(errors).toEqual([]);
  });
});

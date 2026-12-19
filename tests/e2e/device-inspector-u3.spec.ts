import { expect, test } from '@playwright/test';

test.describe('Phase U3: Deep 8-Tab Device Inspector, 2D SVG Faceplate & Engineering Workflows', () => {
  test('verifies 2D SVG callouts, all 8 tabs, LED scenarios, and wrong-info modal on MikroTik CCR2004', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/device/mikrotik-ccr2004-1g-12s-2xs', { waitUntil: 'networkidle' });

    // 1. 2D CAD Faceplate SVG + bidirectional callout sync
    await expect(page.getByText(/2D CAD Faceplate/i)).toBeVisible();
    const callout1 = page.getByRole('button', { name: /^2D Callout 1:/ }).first();
    await expect(callout1).toBeVisible();
    await callout1.click();

    // Also verify missing face renders REFERENCE INCOMPLETE cleanly in 2D SVG
    await page
      .getByRole('group', { name: '2D faceplate face selector' })
      .getByRole('button', { name: 'Left' })
      .click();
    await expect(page.getByText(/LEFT · REFERENCE INCOMPLETE/i)).toBeVisible();

    // Return to Front for remaining checks
    await page
      .getByRole('group', { name: '2D faceplate face selector' })
      .getByRole('button', { name: 'Front' })
      .click();

    // 2. Ports tab: physical port matrix + LED state legend + 7-scenario live simulator
    await page.getByRole('tab', { name: 'Ports' }).click();
    await expect(page.getByText(/Physical Port Matrix/i)).toBeVisible();
    await expect(page.getByText('sfp-sfpplus1').first()).toBeVisible();
    await expect(page.getByText(/LED State Legend/i)).toBeVisible();

    await page.getByRole('button', { name: 'Overheat' }).click();
    await expect(page.getByText(/LED Simulator: Overheating/i)).toBeVisible();
    await page.getByRole('button', { name: 'PSU Fail' }).click();
    await expect(page.getByText(/LED Simulator: PSU \/ Redundant Fail/i)).toBeVisible();
    await page.screenshot({ path: '.tmp-verify/u3-ports-led.png' });

    // Reset back to Normal LED state
    await page.getByRole('button', { name: 'Normal' }).click();

    // 3. Internals tab: X-Ray toggle + Block Diagram + Not publicly documented transparency
    await page.getByRole('tab', { name: 'Internals' }).click();
    await expect(page.getByText(/Hardware Subsystem Block Diagram/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Open-Case 3D X-Ray/i })).toBeVisible();
    await page.getByRole('button', { name: /Open-Case 3D X-Ray/i }).click();
    await expect(page.getByRole('button', { name: /Close X-Ray/i })).toBeVisible();
    await page.screenshot({ path: '.tmp-verify/u3-internals-xray.png' });
    await page.getByRole('button', { name: /Close X-Ray/i }).click();

    // 4. Config tab: vendor CLI switcher + copy + expected output + how to read it
    await page.getByRole('tab', { name: 'Config' }).click();
    await expect(page.getByText(/NOC CLI Verification/i)).toBeVisible();
    await expect(page.getByText('/interface ethernet monitor sfp-sfpplus1 once')).toBeVisible();
    await expect(page.getByText(/What Output To Expect/i).first()).toBeVisible();
    await expect(page.getByText(/How To Read It/i).first()).toBeVisible();
    await page
      .getByRole('group', { name: 'Vendor CLI family' })
      .getByRole('button', { name: /Huawei \/ ZTE/i })
      .click();
    await expect(page.getByText('show gpon onu-optical-transceiver-diagnosis')).toBeVisible();
    await page.screenshot({ path: '.tmp-verify/u3-config-cli.png' });

    // 5. Faults tab: 5+ structured scenarios + severity filter + Simulate 3D LED
    await page.getByRole('tab', { name: 'Faults' }).click();
    await expect(page.getByText(/Field Faults Playbook/i)).toBeVisible();
    await expect(page.getByText(/Link Up But Negotiated Speed Stuck at 100 Mbps/i)).toBeVisible();
    await page.getByRole('button', { name: /Simulate 3D LED/i }).first().click();

    // 6. Connect tab: inline What plugs into this port + Optical Power Budget + Cable Picker
    await page.getByRole('tab', { name: 'Connect' }).click();
    await expect(page.getByText(/What Plugs Into This Port\?/i)).toBeVisible();
    await expect(page.getByText(/Optical Power-Budget Calculator/i)).toBeVisible();
    await expect(page.getByText(/Wavelength & Cable Picker/i)).toBeVisible();
    await page.screenshot({ path: '.tmp-verify/u3-connect-budget.png' });

    // 7. Modules & Learn tabs
    await page.getByRole('tab', { name: 'Modules' }).click();
    await expect(page.getByText(/Inspect Optical \/ Copper Transceiver/i)).toBeVisible();
    await page.getByRole('tab', { name: 'Learn' }).click();
    await expect(page.getByText(/Quick Check \(3 Questions\)/i)).toBeVisible();

    // 8. Report wrong info modal opens & closes cleanly
    await page.getByRole('button', { name: /Report wrong info/i }).click();
    await expect(page.getByRole('heading', { name: /Report Incorrect Hardware Spec/i })).toBeVisible();
    await page.getByRole('button', { name: 'Close report modal' }).click();

    expect(pageErrors).toEqual([]);
  });

  test('verifies GPON OLT CLI defaults and honest Not publicly documented internals on Huawei MA5608T', async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/device/huawei-ma5608t', { waitUntil: 'networkidle' });

    await page.getByRole('tab', { name: 'Config' }).click();
    await expect(page.getByText('display ont optical-info 0 all')).toBeVisible();

    await page.getByRole('tab', { name: 'Internals' }).click();
    await expect(page.getByText(/Not publicly documented/i).first()).toBeVisible();

    expect(pageErrors).toEqual([]);
  });
});

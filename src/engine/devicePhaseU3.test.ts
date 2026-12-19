import { describe, expect, it } from 'vitest';
import { getDeviceById, getDevices, getModules } from '../data/loader';
import { getReferenceDeviceById } from '../data/referenceLoader';
import type { LedScenario } from '../store/useAppStore';
import {
  buildCategoryFaultPlaybook,
  buildDeviceInternalsSpec,
  buildDeviceLedLegend,
  buildExpandedPortInventory,
  buildVendorCliPlaybook,
} from './devicePhaseU3';

const ALL_SCENARIOS: LedScenario[] = [
  'normal',
  'link-down',
  'los',
  'flapping',
  'rogue-onu',
  'overheating',
  'psu-fail',
];

describe('Phase U3 device inspection engine helpers', () => {
  const devices = getDevices();
  const modules = getModules();

  it('builds physical port inventory rows with OS interface names for every catalog device', () => {
    for (const dev of devices) {
      const ref = getReferenceDeviceById(dev.id);
      const rows = buildExpandedPortInventory(dev, ref, modules);
      expect(rows.length).toBeGreaterThanOrEqual(1);
      for (const row of rows) {
        expect(row.silkscreenLabel.length).toBeGreaterThan(0);
        expect(row.osName.length).toBeGreaterThan(0);
        expect(row.speedList.length).toBeGreaterThanOrEqual(1);
        expect(['verified', 'typical', 'unverified']).toContain(row.provenance.kind);
      }
    }

    const ccr = getDeviceById('mikrotik-ccr2004-1g-12s-2xs')!;
    const ccrRows = buildExpandedPortInventory(ccr, getReferenceDeviceById(ccr.id), modules);
    expect(ccrRows.some((r) => r.osName === 'sfp-sfpplus1')).toBe(true);
    expect(ccrRows.some((r) => r.osName === 'sfp28-1')).toBe(true);
    expect(ccrRows.some((r) => r.osName === 'ether1')).toBe(true);
  });

  it('marks undocumented internal silicon strictly as "Not publicly documented" without guessing', () => {
    for (const dev of devices) {
      const spec = buildDeviceInternalsSpec(dev, getReferenceDeviceById(dev.id));
      expect(spec.blocks.length).toBeGreaterThanOrEqual(3);
      for (const block of spec.blocks) {
        if (!block.documented) {
          expect(block.value.toLowerCase()).toContain('not publicly documented');
        }
      }
    }

    // Active router/switch devices expose the 7 subsystem slots (CPU, Switch ASIC, RAM, Flash, PHYs, PSU, Cooling)
    const ccr = getDeviceById('mikrotik-ccr2004-1g-12s-2xs')!;
    const ccrSpec = buildDeviceInternalsSpec(ccr, getReferenceDeviceById(ccr.id));
    expect(ccrSpec.blocks.map((b) => b.id)).toEqual([
      'cpu',
      'switchChip',
      'ram',
      'flash',
      'phys',
      'psu',
      'fans',
    ]);
  });

  it('provides at least 5 real structured faults per category with test/fix steps', () => {
    for (const dev of devices) {
      const faults = buildCategoryFaultPlaybook(dev);
      expect(faults.length).toBeGreaterThanOrEqual(5);
      for (const flt of faults) {
        expect(flt.symptoms.length).toBeGreaterThan(10);
        expect(flt.cause.length).toBeGreaterThan(10);
        expect(flt.testStep.length).toBeGreaterThan(10);
        expect(flt.fix.length).toBeGreaterThan(10);
      }
    }
  });

  it('generates multi-vendor CLI playbooks with expected output and interpretation guides', () => {
    const mikrotik = getDeviceById('mikrotik-ccr2004-1g-12s-2xs')!;
    const mtPlaybook = buildVendorCliPlaybook(mikrotik);
    expect(mtPlaybook.primaryFamily).toBe('MikroTik RouterOS');
    expect(mtPlaybook.families).toContain('Huawei / ZTE / VSOL / BDCOM OLT CLI');
    expect(mtPlaybook.commands.some((c) => c.command.includes('/interface ethernet monitor'))).toBe(
      true,
    );

    const huaweiOlt = getDeviceById('huawei-ma5608t')!;
    const oltPlaybook = buildVendorCliPlaybook(huaweiOlt);
    expect(oltPlaybook.primaryFamily).toBe('Huawei / ZTE / VSOL / BDCOM OLT CLI');
    expect(oltPlaybook.commands.every((c) => c.expectedOutput.length > 0 && c.howToRead.length >= 2)).toBe(
      true,
    );
  });

  it('renders LED legend rows cleanly across all 7 simulator scenarios and power-off state', () => {
    const olt = getDeviceById('huawei-ma5608t')!;
    const ref = getReferenceDeviceById(olt.id);
    for (const scenario of ALL_SCENARIOS) {
      const rowsOn = buildDeviceLedLegend(olt, ref, scenario, true);
      expect(rowsOn.length).toBeGreaterThanOrEqual(1);
      for (const r of rowsOn) {
        expect(r.solidMeaning.length).toBeGreaterThan(3);
        expect(r.nocAction.length).toBeGreaterThan(3);
      }
    }

    const rowsOff = buildDeviceLedLegend(olt, ref, 'normal', false);
    expect(rowsOff.every((r) => r.currentStateTone === 'off')).toBe(true);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { DeviceSchema, type DeviceData } from '../../data/schemas';
import { ReferenceDeviceSchema } from '../../data/referenceSchema';

const MC_IDS = [
  'tp-link-mc220l',
  'mc-1000-sc-sm-bidi-a',
  'mc-1000-sc-sm-bidi-b',
  'generic-mc-1g-dual-sc-utp',
  'generic-mc-sfp-to-sfp',
];

function loadAccessDevices(): DeviceData[] {
  const raw = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'src/data/devices/access-mc-splitters.json'), 'utf8'),
  );
  return raw.map((d: unknown) => DeviceSchema.parse(d));
}

describe('Phase FID-0 Batch 1 — Media Converter Hardware Fidelity', () => {
  const devices = loadAccessDevices();

  it('includes all 5 distinct Media Converter SKUs', () => {
    for (const id of MC_IDS) {
      expect(devices.some((d) => d.id === id), `missing MC SKU ${id}`).toBe(true);
    }
  });

  it('matches reference JSON dimensions (±0.5 mm), LED count, and port count for every MC', () => {
    for (const id of MC_IDS) {
      const dev = devices.find((d) => d.id === id)!;
      const refPath = path.resolve(process.cwd(), 'src/data/reference', `${id}.json`);
      expect(fs.existsSync(refPath), `missing reference JSON for ${id}`).toBe(true);

      const ref = ReferenceDeviceSchema.parse(JSON.parse(fs.readFileSync(refPath, 'utf8')));

      // Dimensions within ±0.5 mm
      expect(Math.abs(dev.dimensionsMM.width - ref.dimensionsMM.width)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(dev.dimensionsMM.height - ref.dimensionsMM.height)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(dev.dimensionsMM.depth - ref.dimensionsMM.depth)).toBeLessThanOrEqual(0.5);

      // LED count parity
      const devLeds = dev.faces?.front.elements.filter((e) => e.kind === 'led').length ?? 0;
      const refLeds = ref.faces.front.elements.filter((e) => e.kind === 'led').length;
      expect(devLeds).toBe(refLeds);
      expect(devLeds).toBe(dev.leds.length);

      // Port count parity (front ports excluding rear dc-jack)
      const devPorts = dev.faces?.front.elements.filter((e) => e.kind === 'port').length ?? 0;
      const refPorts = ref.faces.front.elements.filter(
        (e) => e.kind === 'port' || e.kind === 'sfp-cage',
      ).length;
      expect(devPorts).toBe(refPorts);
      expect(devPorts).toBe(dev.ports.length);
    }
  });

  it('uses dark sheetMetalBlack finish and physical 6-face details (vents, screws, feet, DC jack)', () => {
    for (const id of MC_IDS) {
      const dev = devices.find((d) => d.id === id)!;
      expect(dev.faces).toBeDefined();
      for (const face of ['front', 'rear', 'top', 'bottom', 'left', 'right'] as const) {
        expect(dev.faces![face].material?.finish).toBe('sheetMetalBlack');
      }
      expect(dev.faces!.left.elements.some((e) => e.kind === 'vent')).toBe(true);
      expect(dev.faces!.right.elements.some((e) => e.kind === 'vent')).toBe(true);
      expect(dev.faces!.top.elements.filter((e) => e.kind === 'screw').length).toBeGreaterThanOrEqual(4);
      expect(dev.faces!.bottom.elements.filter((e) => e.kind === 'foot').length).toBeGreaterThanOrEqual(4);
      expect(
        dev.faces!.rear.elements.some((e) => e.kind === 'port' && e.props?.subtype === 'dc-barrel'),
      ).toBe(true);
      // Verify no truncated rear label
      const rearLabels = dev.faces!.rear.elements.filter((e) => e.kind === 'label');
      for (const lbl of rearLabels) {
        const text = String(lbl.props?.labelText ?? '');
        expect(text.endsWith('(1')).toBe(false);
      }
    }
  });

  it('has zero invented hybrid SKU names beside real manufacturer brands across MCs', () => {
    for (const id of MC_IDS) {
      const dev = devices.find((d) => d.id === id)!;
      if (dev.brand === 'tp-link') {
        expect(dev.model).toBe('MC220L');
      } else {
        expect(dev.brand).toBe('generic');
        expect(dev.model.toLowerCase()).toContain('reference design');
      }
    }
  });
});

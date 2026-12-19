import { describe, expect, it } from 'vitest';
import { getParts, getPartById } from '../../data/loader';
import { LAB_PARTS, getLabPartById } from '../../three/builders/parts/partCatalog';
import { getOrderedExplodeProgress } from '../../three/labGeometry';
import { evaluateFiberEndface } from './FiberInspectionScopePanel';

describe('Phase U4 Parts Lab — Data-Driven Catalog, Specs & Mechanisms', () => {
  it('loads all 8 parts dynamically from /src/data/parts/*.json with required knowledge fields', () => {
    const jsonParts = getParts();
    expect(jsonParts.length).toBe(8);
    expect(LAB_PARTS.length).toBe(8);

    for (const part of jsonParts) {
      expect(part.whatIsIt.length).toBeGreaterThan(20);
      expect(part.whereUsedInIsp.length).toBeGreaterThan(15);
      expect(part.howToIdentify.length).toBeGreaterThanOrEqual(2);
      expect(part.specs.length).toBeGreaterThanOrEqual(2);
      expect(part.commonFaults.length).toBeGreaterThanOrEqual(1);
      expect(part.quiz.length).toBeGreaterThanOrEqual(2);
      expect(part.snapPoints.length).toBeGreaterThanOrEqual(2);
      expect(part.explodeSequence.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('encodes verified reference dimensions across RJ45, Fiber Connectors, and Transceivers', () => {
    const rj45 = getPartById('rj45-assembly');
    expect(rj45).toBeDefined();
    const rj45SpecStr = rj45!.specs.map((s) => `${s.label}:${s.value}`).join(' ');
    expect(rj45SpecStr).toContain('1.016 mm');
    expect(rj45SpecStr).toContain('11.68 mm');

    const fiberConn = getLabPartById('fiber-connector');
    const fcSpecStr = fiberConn.specs.map((s) => `${s.label}:${s.value}`).join(' ');
    expect(fcSpecStr).toContain('2.50 mm');
    expect(fcSpecStr).toContain('1.25 mm');
    expect(fcSpecStr).toContain('6.25 mm');
    expect(fcSpecStr).toContain('12.5 mm');
    expect(fcSpecStr).toContain('8°');

    const sfp = getLabPartById('transceiver-module');
    const sfpSpecStr = sfp.specs.map((s) => `${s.label}:${s.value}`).join(' ');
    expect(sfpSpecStr).toContain('13.7 mm');
    expect(sfpSpecStr).toContain('8.5 mm');
    expect(sfpSpecStr).toContain('56.5 mm');
    expect(sfpSpecStr).toContain('20-pin');
    expect(sfpSpecStr).toContain('18.35 mm');
  });

  it('separates ordered explode layers strictly in mechanical sequence', () => {
    // At explode = 0.25, earlier order (1: boot) has separated noticeably more than order 5 (wire guide)
    const bootProgress = getOrderedExplodeProgress(0.25, 1, 5);
    const housingProgress = getOrderedExplodeProgress(0.25, 3, 5);
    const guideProgress = getOrderedExplodeProgress(0.25, 5, 5);

    expect(bootProgress).toBeGreaterThan(housingProgress);
    expect(housingProgress).toBeGreaterThanOrEqual(guideProgress);
    expect(getOrderedExplodeProgress(0, 1, 5)).toBe(0);
    expect(getOrderedExplodeProgress(1, 5, 5)).toBe(1);
  });

  it('evaluates IEC 61300-3-35 end-face inspection rules and UPC vs APC return loss correctly', () => {
    const cleanApc = evaluateFiberEndface('clean', 'APC');
    expect(cleanApc.passed).toBe(true);
    expect(cleanApc.returnLossDb).toBe(-60);
    expect(cleanApc.polishAngleDeg).toBe(8);

    const cleanUpc = evaluateFiberEndface('clean', 'UPC');
    expect(cleanUpc.passed).toBe(true);
    expect(cleanUpc.returnLossDb).toBe(-50);
    expect(cleanUpc.polishAngleDeg).toBe(0);

    expect(evaluateFiberEndface('dust', 'APC').passed).toBe(false);
    expect(evaluateFiberEndface('scratch', 'UPC').passed).toBe(false);
    const oil = evaluateFiberEndface('oil', 'APC');
    expect(oil.passed).toBe(false);
    expect(oil.contactStatus).toBe('FAIL');
  });
});

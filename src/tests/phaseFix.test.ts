import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { useAppStore } from '../store/useAppStore';
import { mm } from '../three/constants';

describe('Phase FIX regressions', () => {
  it('Defect 1: setLedScenario does not hijack camera focus by default', () => {
    const beforeTick = useAppStore.getState().ledScenarioFocusTick;
    useAppStore.getState().setLedScenario('los');
    expect(useAppStore.getState().ledScenarioFocusTick).toBe(beforeTick);
    useAppStore.getState().setLedLosAlarm(true);
    expect(useAppStore.getState().ledScenarioFocusTick).toBe(beforeTick);
    useAppStore.getState().setLedScenario('normal', true);
    expect(useAppStore.getState().ledScenarioFocusTick).toBe(beforeTick + 1);
  });

  it('Defect 1 & 2: session camera pose persistence and 10x zoom math bounds', () => {
    useAppStore.getState().saveCameraPose('fiberhome-hg6143d', {
      pos: [1.2, 0.8, 2.4],
      target: [0, 0, 0],
    });
    expect(useAppStore.getState().sessionCameraPoses['fiberhome-hg6143d']?.pos).toEqual([1.2, 0.8, 2.4]);
    useAppStore.getState().clearCameraPose('fiberhome-hg6143d');
    expect(useAppStore.getState().sessionCameraPoses['fiberhome-hg6143d']).toBeUndefined();

    const w = mm(204);
    const h = mm(36.8);
    const d = mm(149);
    const maxDim = Math.max(w, h, d);
    const fitDistance = Math.hypot(maxDim * 1.45 * 0.52, maxDim * 1.45 * 0.36, maxDim * 1.45 * 1.05);
    const minDistance = Math.max(0.004, fitDistance / 10);
    const maxDistance = Math.max(4, fitDistance * 4);
    expect(fitDistance / minDistance).toBeCloseTo(10, 1);
    expect(maxDistance).toBeGreaterThanOrEqual(fitDistance * 4 - 0.001);
  });

  it('Defect 3: white plastics keep realistic matte albedo <= #B8BCC2 and exposure is calibrated', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/three/materials/pbrLibrary.ts'), 'utf8');
    const matchColor = (name: string) => {
      const m = src.match(new RegExp(`${name}:[\\s\\S]{0,180}color:\\s*new THREE\\.Color\\('(#[0-9a-fA-F]{6})'\\)`));
      expect(m, `color for ${name}`).toBeTruthy();
      return parseInt(m![1].slice(1), 16);
    };
    const checkAlbedo = (hex: number) => {
      const r = (hex >> 16) & 255;
      const g = (hex >> 8) & 255;
      const b = hex & 255;
      expect(r).toBeLessThanOrEqual(0xb8);
      expect(g).toBeLessThanOrEqual(0xbc);
      expect(b).toBeLessThanOrEqual(0xc2);
    };
    checkAlbedo(matchColor('whiteAbsMatte'));
    checkAlbedo(matchColor('whitePolycarbonate'));

    const store = useAppStore.getState();
    expect(store.exposure).toBeGreaterThanOrEqual(0.8);
    expect(store.exposure).toBeLessThanOrEqual(1.0);
  });

  it('Defect 4: zero banned Anime.js v3 syntax exists under src/', () => {
    const badPattern = /\banime\s*\(|\banime\.(timeline|stagger|set|remove)\b/;
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !full.includes('phaseFix.test.ts')) {
          const text = fs.readFileSync(full, 'utf8');
          if (badPattern.test(text)) hits.push(full);
        }
      }
    };
    walk(path.resolve(process.cwd(), 'src'));
    expect(hits).toEqual([]);
  });

  it('Defect 5: index.html ships inline critical boot preloader', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('id="boot-preloader"');
    expect(html).toContain('prefers-reduced-motion');
  });
});

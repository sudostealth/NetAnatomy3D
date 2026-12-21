import { describe, expect, it } from 'vitest';
import { getCables, getDeviceById, getModuleById } from '../data/loader';
import {
  classifyEngineReason,
  CONNECT_SCENARIOS,
  evaluateLayeredCompatibility,
  type EngineReasonCode,
} from './layeredCompatibility';
import { resolveSlotToPort, type CompatibilityResult } from './compatibility';

const SAMPLE_REASONS: Array<{ text: string; expectedCode: EngineReasonCode; expectedLayer: string }> = [
  { text: 'Select physical ports on both endpoints to check compatibility.', expectedCode: 'missing-endpoint', expectedLayer: 'connector' },
  { text: 'Endpoint A: 10GBASE-LR (SFP+) is unsupported in sfp1 (accepts SFP).', expectedCode: 'slot-module-unsupported', expectedLayer: 'connector' },
  { text: 'Non-network interface mismatch: CONSOLE (serial) cannot link to eth0 (copper).', expectedCode: 'special-port-mismatch', expectedLayer: 'connector' },
  { text: 'SERIAL ports (A ↔ B) are management/utility interfaces, not packet network links.', expectedCode: 'special-port-utility', expectedLayer: 'connector' },
  { text: 'DAC twinax cable cannot plug into RJ45 port.', expectedCode: 'dac-wrong-port', expectedLayer: 'connector' },
  { text: 'Cannot insert a DAC cable while an optical transceiver module occupies the SFP+ cage.', expectedCode: 'dac-module-installed', expectedLayer: 'connector' },
  { text: 'Passive DAC reach exceeded (7 m > 5 m reliable limit).', expectedCode: 'dac-reach-exceeded', expectedLayer: 'speed' },
  { text: 'Empty optical cage on sfp1: no SFP/SFP+/QSFP+ module inserted.', expectedCode: 'empty-cage', expectedLayer: 'connector' },
  { text: 'Medium mismatch: COPPER (RJ45) cannot connect directly to SMF (SC/APC).', expectedCode: 'medium-mismatch', expectedLayer: 'medium' },
  { text: 'Copper RJ45 ports require twisted-pair UTP/STP cable, not OS2.', expectedCode: 'copper-wrong-cable', expectedLayer: 'medium' },
  { text: 'Single-mode optics (fx) cannot use OM3 (MMF) fiber.', expectedCode: 'smf-wrong-cable', expectedLayer: 'medium' },
  { text: 'Multi-mode optics (sfp1) cannot use OS2 (SMF) fiber.', expectedCode: 'mmf-wrong-cable', expectedLayer: 'medium' },
  { text: 'Connector shape mismatch: endpoints (SC ↔ LC) do not fit cable (RJ45 ↔ RJ45).', expectedCode: 'connector-cable-mismatch', expectedLayer: 'connector' },
  { text: 'Incompatible connectors: RJ45 cannot mate with SC/APC.', expectedCode: 'connector-rj45-optical', expectedLayer: 'connector' },
  { text: 'Speed mismatch: sfp1 (10G) and sfp2 (1G) share no common rate.', expectedCode: 'speed-mismatch', expectedLayer: 'speed' },
  { text: 'Cable distance (120 m) exceeds Cat6 limit (100 m).', expectedCode: 'cable-distance-exceeded', expectedLayer: 'speed' },
  { text: 'Cat5e caps link at 1G despite higher port capability (10G).', expectedCode: 'cat5e-speed-cap-warn', expectedLayer: 'speed' },
  { text: 'Cat5e (max 1G) cannot sustain a 10G Ethernet link.', expectedCode: 'cat5e-speed-fail', expectedLayer: 'speed' },
  { text: 'Cat6 UTP supports 10GBASE-T only up to 55 m (requested 80 m).', expectedCode: 'cat6-10g-distance', expectedLayer: 'speed' },
  { text: 'Duplex optic (1G LX) requires a 2-fiber duplex cable, not a 1-core simplex cord.', expectedCode: 'duplex-on-simplex', expectedLayer: 'wavelength' },
  { text: 'BiDi wavelength collision: both ends transmit at 1310 nm and receive at 1550 nm.', expectedCode: 'bidi-collision', expectedLayer: 'wavelength' },
  { text: 'Duplex vs BiDi mismatch: 1310/1310 nm cannot pair with 1310/1550 nm.', expectedCode: 'duplex-vs-bidi', expectedLayer: 'wavelength' },
  { text: 'Wavelength mismatch: Port A (Tx 1270/Rx 1330 nm) vs Port B (Tx 1490/Rx 1310 nm).', expectedCode: 'wavelength-mismatch', expectedLayer: 'wavelength' },
  { text: 'PON protocol mismatch: EPON cannot register with GPON.', expectedCode: 'pon-protocol-mismatch', expectedLayer: 'wavelength' },
  { text: 'SC/APC Pigtail has a bare 250/900 µm fiber end requiring fusion splicing.', expectedCode: 'pigtail-bare-end', expectedLayer: 'connector' },
  { text: 'Connector shape mismatch (LC vs SC): requires a hybrid LC-to-SC patch cord.', expectedCode: 'connector-hybrid-needed', expectedLayer: 'connector' },
  { text: 'APC ↔ UPC polish mismatch (APC / UPC–UPC / APC): physically mates but causes high return loss & 3–5 dB attenuation.', expectedCode: 'polish-mismatch-cable', expectedLayer: 'polish' },
  { text: 'APC ↔ UPC polish mismatch (APC vs UPC): physically mates but introduces ~3–5 dB loss and severe back-reflection.', expectedCode: 'polish-mismatch-direct', expectedLayer: 'polish' },
  { text: 'PoE voltage/standard mismatch: passive 24V PoE vs IEEE 802.3at (48V active).', expectedCode: 'poe-voltage-mismatch', expectedLayer: 'poe' },
  { text: 'Target AP requires PoE (at), but gi1 provides no PoE power.', expectedCode: 'poe-missing-pse', expectedLayer: 'poe' },
  { text: 'PoE class deficit: switch port delivers max 15.4 W (af), but device requires 25.5 W (at).', expectedCode: 'poe-class-deficit', expectedLayer: 'poe' },
  { text: 'Switch PoE budget exceeded: 25.5 W needed, only 10 W remaining.', expectedCode: 'poe-budget-exceeded', expectedLayer: 'poe' },
  { text: 'Direct OLT-to-ONU PON patch without a passive splitter causes optical receiver overload (> -8 dBm).', expectedCode: 'pon-direct-overload-warn', expectedLayer: 'budget' },
  { text: 'Logical PON reach exceeded (22 km > 20 km GPON/EPON limit).', expectedCode: 'pon-reach-exceeded', expectedLayer: 'budget' },
  { text: 'Optical receiver overload: Rx 1.5 dBm exceeds -8 dBm max threshold.', expectedCode: 'pon-overload-fail', expectedLayer: 'budget' },
  { text: 'Optical LOS: Rx -30 dBm is below receiver sensitivity (-27 dBm).', expectedCode: 'pon-los-fail', expectedLayer: 'budget' },
  { text: 'Thin optical margin (1.5 dB above -27 dBm): high LOS risk on fiber aging or bends.', expectedCode: 'pon-budget-warn', expectedLayer: 'budget' },
  { text: 'Compatible GPON/GPON link · Healthy optical budget: Rx -18 dBm (9 dB margin above sensitivity).', expectedCode: 'pon-ok', expectedLayer: 'budget' },
];

describe('layeredCompatibility', () => {
  it('maps every engine reason string to the expected reasonCode and layer', () => {
    for (const sample of SAMPLE_REASONS) {
      const dummy: CompatibilityResult = {
        ok: sample.expectedCode === 'pon-ok',
        severity: sample.expectedCode === 'pon-ok' ? 'ok' : 'fail',
        reason: sample.text,
        whyItMatters: '',
        fix: '',
      };
      const hit = classifyEngineReason(dummy);
      expect(hit.code, sample.text).toBe(sample.expectedCode);
      expect(hit.layer, sample.text).toBe(sample.expectedLayer);
    }
  });

  it('evaluates every defined CONNECT_SCENARIOS entry with real dataset IDs and exact verdict', () => {
    for (const sc of CONNECT_SCENARIOS) {
      const devA = getDeviceById(sc.deviceAId);
      const devB = getDeviceById(sc.deviceBId);
      expect(devA, `deviceA ${sc.deviceAId}`).toBeDefined();
      expect(devB, `deviceB ${sc.deviceBId}`).toBeDefined();
      if (!devA || !devB) continue;

      const epA =
        sc.kindA === 'port'
          ? { port: devA.ports.find((p) => p.id === sc.targetAId)!, deviceCategory: devA.category }
          : (() => {
              const slot = devA.slots.find((s) => s.id === sc.targetAId)!;
              const mod = sc.modAId ? getModuleById(sc.modAId) : undefined;
              return { port: resolveSlotToPort(slot, mod), slot, module: mod, deviceCategory: devA.category };
            })();

      const epB =
        sc.kindB === 'port'
          ? { port: devB.ports.find((p) => p.id === sc.targetBId)!, deviceCategory: devB.category }
          : (() => {
              const slot = devB.slots.find((s) => s.id === sc.targetBId)!;
              const mod = sc.modBId ? getModuleById(sc.modBId) : undefined;
              return { port: resolveSlotToPort(slot, mod), slot, module: mod, deviceCategory: devB.category };
            })();

      const allCables = getCables();
      const cable = sc.cableId ? allCables.find((c) => c.id === sc.cableId) : undefined;
      if (sc.cableId) expect(cable, `cable ${sc.cableId}`).toBeDefined();

      const report = evaluateLayeredCompatibility(epA, epB, cable, { requireSplitterForPon: true });
      expect(report.verdict, `scenario ${sc.id}: ${report.result.reason}`).toBe(sc.expectedVerdict);

      // Verify exact 7 ordered layers
      expect(report.layers.map((l) => l.id)).toEqual([
        'connector',
        'medium',
        'speed',
        'wavelength',
        'polish',
        'poe',
        'budget',
      ]);

      // On FAIL, all subsequent layers must be marked not-evaluated
      if (report.verdict === 'FAIL') {
        const failIdx = report.layers.findIndex((l) => l.status === 'fail');
        expect(failIdx).toBeGreaterThanOrEqual(0);
        for (let i = failIdx + 1; i < report.layers.length; i++) {
          expect(report.layers[i].status).toBe('not-evaluated');
        }
      }
    }
  });
});

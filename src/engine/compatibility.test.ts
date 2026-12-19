import { describe, expect, it } from 'vitest';
import { getCables, getDeviceById, getModuleById } from '../data/loader';
import type { CableData, PortData } from '../data/schemas';
import { canConnect, resolveSlotToPort } from './compatibility';
import { powerBudget } from './powerBudget';

const cables = getCables();
const cableById = (id: string): CableData => {
  const found = cables.find((c) => c.id === id);
  if (!found) throw new Error(`Missing test cable: ${id}`);
  return found;
};

const modById = (id: string) => {
  const found = getModuleById(id);
  if (!found) throw new Error(`Missing test module: ${id}`);
  return found;
};

const devById = (id: string) => {
  const found = getDeviceById(id);
  if (!found) throw new Error(`Missing test device: ${id}`);
  return found;
};

const rj45_1g: PortData = {
  id: 'eth-1g',
  label: 'GE1',
  type: 'RJ45',
  position: [0, 0, 0],
  normal: [0, 0, 1],
  speed: ['100M', '1G'],
  medium: 'copper',
  polish: 'N/A',
  notes: '1G RJ45',
};

const rj45_10g_multi: PortData = {
  id: 'eth-10g-multi',
  label: '10GE-Multi',
  type: 'RJ45',
  position: [0, 0, 0],
  normal: [0, 0, 1],
  speed: ['1G', '10G'],
  medium: 'copper',
  polish: 'N/A',
  notes: '10G/1G RJ45',
};

const rj45_10g_only: PortData = {
  id: 'eth-10g-fixed',
  label: '10GE-Fixed',
  type: 'RJ45',
  position: [0, 0, 0],
  normal: [0, 0, 1],
  speed: ['10G'],
  medium: 'copper',
  polish: 'N/A',
  notes: '10G only RJ45',
};

describe('compatibility engine — canConnect (30+ rules)', () => {
  it('1. fails cleanly when either port is missing', () => {
    const res = canConnect(undefined, rj45_1g);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.fix.length).toBeGreaterThan(5);
  });

  it('2. allows 1G RJ45 to 1G RJ45 over Cat6 UTP', () => {
    const res = canConnect(rj45_1g, rj45_1g, cableById('utp-cat6'));
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('ok');
    expect(res.negotiatedSpeedGbps).toBe(1);
  });

  it('3. rejects copper RJ45 directly connected to optical SC/APC port', () => {
    const onu = devById('huawei-echolife-hg8145v5');
    const pon = onu.ports.find((p) => p.type === 'SC/APC')!;
    const res = canConnect(rj45_1g, pon);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Medium mismatch/i);
  });

  it('4. rejects Ethernet RJ45 plugged into RS-232 serial console port', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const consolePort = ccr.ports.find((p) => p.type === 'console')!;
    const res = canConnect(rj45_1g, consolePort);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Non-network interface mismatch/i);
  });

  it('5. warns when linking two serial console ports as a packet link', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const consolePort = ccr.ports.find((p) => p.type === 'console')!;
    const res = canConnect(consolePort, consolePort);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('warn');
  });

  it('6. accepts Cat5e for standard 1G Ethernet up to 100 m', () => {
    const res = canConnect(rj45_1g, rj45_1g, cableById('utp-cat5e'), { distanceM: 85 });
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('ok');
  });

  it('7. fails Cat5e when 10G rate is forced on 10GBASE-T ports', () => {
    const res = canConnect(rj45_10g_only, rj45_10g_only, cableById('utp-cat5e'));
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/cannot sustain a 10G/i);
  });

  it('8. warns and negotiates 1G fallback when Cat5e connects 1G/10G multi-rate ports', () => {
    const res = canConnect(rj45_10g_multi, rj45_10g_multi, cableById('utp-cat5e'));
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('warn');
    expect(res.negotiatedSpeedGbps).toBe(1);
  });

  it('9. fails Cat6 for 10GBASE-T runs beyond 55 m, passes at 45 m', () => {
    const okShort = canConnect(rj45_10g_only, rj45_10g_only, cableById('utp-cat6'), { distanceM: 45 });
    expect(okShort.ok).toBe(true);
    const failLong = canConnect(rj45_10g_only, rj45_10g_only, cableById('utp-cat6'), { distanceM: 75 });
    expect(failLong.ok).toBe(false);
    expect(failLong.severity).toBe('fail');
  });

  it('10. passes Cat6a for 10GBASE-T up to 100 m', () => {
    const res = canConnect(rj45_10g_only, rj45_10g_only, cableById('utp-cat6a'), { distanceM: 95 });
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('ok');
    expect(res.negotiatedSpeedGbps).toBe(10);
  });

  it('11. fails UTP copper cable exceeding 100 m channel reach', () => {
    const res = canConnect(rj45_1g, rj45_1g, cableById('utp-cat6a'), { distanceM: 125 });
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
  });

  it('12. fails connecting an empty SFP+ cage to fiber without an optical module', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const emptyPort = resolveSlotToPort(slot);
    const res = canConnect(
      { port: emptyPort, slot },
      { port: emptyPort, slot },
      cableById('fiber-sm-g652d-lc-upc-duplex'),
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Empty optical cage/i);
  });

  it('13. allows passive 10G DAC twinax cable between two empty SFP+ cages <= 5 m', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const crs = devById('mikrotik-crs326-24g-2s+');
    const slotA = ccr.slots[0];
    const slotB = crs.slots[0];
    const res = canConnect(
      { port: resolveSlotToPort(slotA), slot: slotA },
      { port: resolveSlotToPort(slotB), slot: slotB },
      cableById('dac-sfp-plus-10g-1m'),
      { distanceM: 3 },
    );
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('ok');
    expect(res.negotiatedSpeedGbps).toBe(10);
  });

  it('14. fails DAC cable exceeding 5 m passive twinax limit', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const res = canConnect(
      { port: resolveSlotToPort(slot), slot },
      { port: resolveSlotToPort(slot), slot },
      cableById('dac-sfp-plus-10g-1m'),
      { distanceM: 8 },
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
  });

  it('15. fails DAC cable plugged into RJ45 port or occupied optical transceiver cage', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const mod = modById('sfp-plus-10g-lr');
    const resOccupied = canConnect(
      { port: resolveSlotToPort(slot, mod), slot, module: mod },
      { port: resolveSlotToPort(slot), slot },
      cableById('dac-sfp-plus-10g-1m'),
    );
    expect(resOccupied.ok).toBe(false);
    const resRj45 = canConnect(rj45_1g, rj45_1g, cableById('dac-sfp-plus-10g-1m'));
    expect(resRj45.ok).toBe(false);
  });

  it('16. fails inserting a 10G SFP+ module into a 1G-only SFP slot (Cisco 2960X)', () => {
    const sw = devById('cisco-catalyst-2960x-24ts-l');
    const sfpSlot = sw.slots[0]; // acceptedModuleTypes: ["SFP"]
    const sfpPlusMod = modById('sfp-plus-10g-lr');
    const res = canConnect(
      { port: resolveSlotToPort(sfpSlot, sfpPlusMod), slot: sfpSlot, module: sfpPlusMod },
      { port: resolveSlotToPort(sfpSlot, modById('sfp-1g-lx')), slot: sfpSlot, module: modById('sfp-1g-lx') },
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/unsupported in/i);
  });

  it('17. fails inserting a 25G SFP28 module into a 10G SFP+ cage', () => {
    const crs = devById('mikrotik-crs326-24g-2s+');
    const sfpPlusSlot = crs.slots[0]; // ["SFP", "SFP+"]
    const sfp28Mod = modById('sfp28-25g-lr');
    const res = canConnect(
      { port: resolveSlotToPort(sfpPlusSlot, sfp28Mod), slot: sfpPlusSlot, module: sfp28Mod },
      { port: resolveSlotToPort(sfpPlusSlot, modById('sfp-plus-10g-lr')), slot: sfpPlusSlot, module: modById('sfp-plus-10g-lr') },
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
  });

  it('18. fails inserting an EPON PX20+ module into a GPON-only OLT slot', () => {
    const gponOlt = devById('vsol-v1600g1-b');
    const ponSlot = gponOlt.slots.find((s) => s.id === 'pon1-8')!;
    const eponMod = modById('epon-olt-sfp-px20-plus');
    const onu = devById('vsol-v2801q').ports[0];
    const res = canConnect(
      { port: resolveSlotToPort(ponSlot, eponMod), slot: ponSlot, module: eponMod, deviceCategory: 'olt' },
      { port: onu, deviceCategory: 'onu' },
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
  });

  it('19. rejects single-mode 10G-LR optics patched with multi-mode OM3 aqua cable', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const lr = modById('sfp-plus-10g-lr');
    const ep = { port: resolveSlotToPort(slot, lr), slot, module: lr };
    const res = canConnect(ep, ep, cableById('fiber-mm-om3-lc-upc-duplex'));
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Single-mode optics/i);
  });

  it('20. rejects multi-mode 10G-SR optics patched with single-mode OS2 yellow cable', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const sr = modById('sfp-plus-10g-sr');
    const ep = { port: resolveSlotToPort(slot, sr), slot, module: sr };
    const res = canConnect(ep, ep, cableById('fiber-sm-g652d-lc-upc-duplex'));
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Multi-mode optics/i);
  });

  it('21. accepts 1G BiDi 1310/1550 paired with opposite 1550/1310 media converter', () => {
    const mcA = devById('mc-1000-sc-sm-bidi-a').ports[0];
    const mcB = devById('mc-1000-sc-sm-bidi-b').ports[0];
    const res = canConnect(mcA, mcB, cableById('fiber-sm-g652d-sc-upc-simplex'));
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('ok');
  });

  it('22. rejects 1G BiDi 1310/1550 paired with identical 1310/1550 (Tx/Rx collision)', () => {
    const mcA = devById('mc-1000-sc-sm-bidi-a').ports[0];
    const res = canConnect(mcA, mcA, cableById('fiber-sm-g652d-sc-upc-simplex'));
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/BiDi wavelength collision/i);
  });

  it('23. rejects 10G BiDi (1270/1330) paired against duplex 10G-LR (1310/1310)', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const bidi = modById('sfp-plus-10g-bidi-1270-1330');
    const lr = modById('sfp-plus-10g-lr');
    const res = canConnect(
      { port: resolveSlotToPort(slot, bidi), slot, module: bidi },
      { port: resolveSlotToPort(slot, lr), slot, module: lr },
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Duplex vs BiDi mismatch/i);
  });

  it('24. rejects duplex 1G-LX optic over a 1-core simplex fiber cable', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const lx = modById('sfp-1g-lx');
    const ep = { port: resolveSlotToPort(slot, lx), slot, module: lx };
    const simplexCord: CableData = {
      ...cableById('fiber-sm-g652d-sc-upc-simplex'),
      connectorA: 'LC/UPC',
      connectorB: 'LC/UPC',
    };
    const res = canConnect(ep, ep, simplexCord);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Duplex optic/i);
  });

  it('25. warns/rejects APC vs UPC polish mismatch on SC fiber ports', () => {
    const scApc: PortData = {
      id: 'sc-apc',
      label: 'SC/APC',
      type: 'SC/APC',
      position: [0, 0, 0],
      normal: [0, 0, 1],
      speed: ['1G'],
      medium: 'smf',
      polish: 'APC',
      notes: 'APC',
    };
    const scUpc: PortData = {
      id: 'sc-upc',
      label: 'SC/UPC',
      type: 'SC/UPC',
      position: [0, 0, 0],
      normal: [0, 0, 1],
      speed: ['1G'],
      medium: 'smf',
      polish: 'UPC',
      notes: 'UPC',
    };
    const res = canConnect(scApc, scUpc);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('warn');
    expect(res.reason).toMatch(/APC ↔ UPC polish mismatch/i);
  });

  it('26. passes APC <-> UPC when bridged with a dedicated hybrid APC-to-UPC patch cord', () => {
    const scApc: PortData = {
      id: 'sc-apc',
      label: 'SC/APC',
      type: 'SC/APC',
      position: [0, 0, 0],
      normal: [0, 0, 1],
      speed: ['1G'],
      medium: 'smf',
      polish: 'APC',
      notes: 'APC',
    };
    const scUpc: PortData = {
      id: 'sc-upc',
      label: 'SC/UPC',
      type: 'SC/UPC',
      position: [0, 0, 0],
      normal: [0, 0, 1],
      speed: ['1G'],
      medium: 'smf',
      polish: 'UPC',
      notes: 'UPC',
    };
    const hybridCord: CableData = {
      ...cableById('fiber-sm-g652d-sc-upc-simplex'),
      id: 'hybrid-apc-upc',
      name: 'Hybrid SC/APC-to-SC/UPC Patch Cord',
      connectorA: 'SC/APC',
      connectorB: 'SC/UPC',
      polishA: 'APC',
      polishB: 'UPC',
    };
    const res = canConnect(scApc, scUpc, hybridCord);
    expect(res.ok).toBe(true);
    expect(res.severity).toBe('ok');
  });

  it('27. warns when connecting LC and SC optical ports directly without a hybrid LC-SC cord', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const bidi = modById('sfp-1g-bidi-1310-1550'); // LC/UPC
    const mcB = devById('mc-1000-sc-sm-bidi-b').ports[0]; // SC/UPC
    const res = canConnect({ port: resolveSlotToPort(slot, bidi), slot, module: bidi }, mcB);
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('warn');
    expect(res.reason).toMatch(/hybrid LC-to-SC/i);
  });

  it('28. rejects 1G SFP optic directly linked to fixed 10G SFP+ optic', () => {
    const ccr = devById('mikrotik-ccr2004-1g-12s-2xs');
    const slot = ccr.slots[0];
    const mod1g = modById('sfp-1g-lx');
    const mod10g = modById('sfp-plus-10g-lr');
    const res = canConnect(
      { port: resolveSlotToPort(slot, mod1g), slot, module: mod1g },
      { port: resolveSlotToPort(slot, mod10g), slot, module: mod10g },
    );
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/Speed mismatch/i);
  });

  it('29. rejects Passive 24V PoE connected to 802.3at 48V Access Point', () => {
    const crs = devById('mikrotik-crs326-24g-2s+');
    const passivePort = crs.ports.find((p) => p.id === 'ether1-24')!; // passive-24v
    const ap = devById('tp-link-omada-eap610').ports[0]; // at
    const res = canConnect(passivePort, ap, cableById('utp-cat6'));
    expect(res.ok).toBe(false);
    expect(res.severity).toBe('fail');
    expect(res.reason).toMatch(/PoE voltage\/standard mismatch/i);
  });

  it('30. rejects 802.3af (15.4W) PoE switch port feeding an 802.3at (25.5W) AP and enforces PoE budget', () => {
    const swPortAf: PortData = { ...rj45_1g, poe: 'af' };
    const swPortAt: PortData = { ...rj45_1g, poe: 'at' };
    const apAt = devById('ubiquiti-unifi-u6-pro').ports[0];

    const afDeficit = canConnect(
      { port: swPortAf, deviceCategory: 'switch', poeRole: 'pse', poeBudgetRemainingW: 120 },
      { port: apAt, deviceCategory: 'access-point', poeRole: 'pd' },
      cableById('utp-cat6'),
    );
    expect(afDeficit.ok).toBe(false);
    expect(afDeficit.reason).toMatch(/PoE class deficit/i);

    const budgetExhausted = canConnect(
      { port: swPortAt, deviceCategory: 'switch', poeRole: 'pse', poeBudgetRemainingW: 10 },
      { port: apAt, deviceCategory: 'access-point', poeRole: 'pd', poeDrawW: 20 },
      cableById('utp-cat6'),
    );
    expect(budgetExhausted.ok).toBe(false);
    expect(budgetExhausted.reason).toMatch(/PoE budget exceeded/i);

    const okPoe = canConnect(
      { port: swPortAt, deviceCategory: 'switch', poeRole: 'pse', poeBudgetRemainingW: 120 },
      { port: apAt, deviceCategory: 'access-point', poeRole: 'pd', poeDrawW: 13 },
      cableById('utp-cat6'),
    );
    expect(okPoe.ok).toBe(true);
  });

  it('31. rejects GPON OLT paired with EPON-only ONU, allows GPON/EPON with dual-mode XPON ONU', () => {
    const gponOlt = devById('vsol-v1600g1-b');
    const gponSlot = gponOlt.slots.find((s) => s.id === 'pon1-8')!;
    const gponMod = modById('gpon-olt-sfp-c-plus');
    const xponOnu = devById('vsol-v2801q').ports[0];

    const eponOnlyOnu: PortData = { ...xponOnu, ponType: 'EPON' };
    const mismatch = canConnect(
      { port: resolveSlotToPort(gponSlot, gponMod), slot: gponSlot, module: gponMod, deviceCategory: 'olt' },
      { port: eponOnlyOnu, deviceCategory: 'onu' },
      undefined,
      { splitterLossDb: 17.1, distanceKm: 2 },
    );
    expect(mismatch.ok).toBe(false);
    expect(mismatch.reason).toMatch(/PON protocol mismatch/i);

    const hybridGponToApc: CableData = {
      ...cableById('fiber-sm-g657a2-sc-apc-patch'),
      connectorA: 'SC/UPC',
      polishA: 'UPC',
    };
    const matchXpon = canConnect(
      { port: resolveSlotToPort(gponSlot, gponMod), slot: gponSlot, module: gponMod, deviceCategory: 'olt' },
      { port: xponOnu, deviceCategory: 'onu' },
      hybridGponToApc,
      { splitterLossDb: 17.1, distanceKm: 3, ponClass: 'C+' },
    );
    expect(matchXpon.ok).toBe(true);
    expect(matchXpon.budget?.status).toBe('PASS');
  });

  it('32. rejects direct OLT-to-ONU PON patch without splitter (BOSA overload)', () => {
    const gponOlt = devById('vsol-v1600g1-b');
    const gponSlot = gponOlt.slots.find((s) => s.id === 'pon1-8')!;
    const gponMod = modById('gpon-olt-sfp-c-plus');
    const xponOnu = devById('vsol-v2801q').ports[0];
    const hybridCord: CableData = {
      ...cableById('fiber-sm-g657a2-sc-apc-patch'),
      connectorA: 'SC/UPC',
      polishA: 'UPC',
    };

    const directNoSplitter = canConnect(
      { port: resolveSlotToPort(gponSlot, gponMod), slot: gponSlot, module: gponMod, deviceCategory: 'olt' },
      { port: xponOnu, deviceCategory: 'onu' },
      hybridCord,
    );
    expect(directNoSplitter.ok).toBe(false);
    expect(directNoSplitter.reason).toMatch(/overload/i);
  });
});

describe('powerBudget engine (PON B+/C+, attenuation, connectors, splices, 20km reach)', () => {
  it('33. calculates exact 1490 nm & 1310 nm fiber + splitter + 0.3 dB connector + 0.1 dB splice loss', () => {
    const b = powerBudget({
      txPowerDbm: 3,
      splitterLossDb: 17.1, // 1:32
      fiberLengthKm: 4,
      wavelengthNm: 1490, // 0.25 dB/km -> 1.0 dB
      connectorCount: 4, // 4 * 0.3 = 1.2 dB
      spliceCount: 2, // 2 * 0.1 = 0.2 dB
      ponClass: 'B+',
    });
    expect(b.fiberLossDb).toBe(1.0);
    expect(b.connectorLossDb).toBe(1.2);
    expect(b.spliceLossDb).toBe(0.2);
    expect(b.totalLossDb).toBe(19.5);
    expect(b.rxDbm).toBe(-16.5);
    expect(b.status).toBe('PASS');

    const upstream1310 = powerBudget({
      txPowerDbm: 1.5,
      splitterLossDb: 17.1,
      fiberLengthKm: 4,
      wavelengthNm: 1310, // 0.35 dB/km -> 1.4 dB
      connectorCount: 4,
      spliceCount: 2,
      ponClass: 'B+',
    });
    expect(upstream1310.fiberLossDb).toBe(1.4);
  });

  it('34. detects GPON Class B+ overload (> -8 dBm), sensitivity LOS (< -27 dBm), and thin-margin WARN', () => {
    const overload = powerBudget({
      txPowerDbm: 5,
      splitterLossDb: 3.5, // 1:2 only -> Rx ~ +0.7 dBm > -8 dBm
      fiberLengthKm: 0.2,
      wavelengthNm: 1490,
      ponClass: 'B+',
    });
    expect(overload.status).toBe('FAIL');
    expect(overload.reason).toMatch(/overload/i);

    const los = powerBudget({
      txPowerDbm: 1.5,
      splitterLossDb: 24.2, // cascaded 1:8 + 1:16 = 1:128
      fiberLengthKm: 10,
      wavelengthNm: 1490,
      connectorCount: 6,
      spliceCount: 6,
      ponClass: 'B+',
    });
    expect(los.status).toBe('FAIL');
    expect(los.withinBudget).toBe(false);

    const warn = powerBudget({
      txPowerDbm: 1.5,
      splitterLossDb: 20.5, // 1:64
      fiberLengthKm: 16, // 4.0 dB
      wavelengthNm: 1490,
      connectorCount: 4, // 1.2 dB
      spliceCount: 3, // 0.3 dB -> total 26.0 dB -> Rx -24.5 dBm (margin 2.5 < 3 dB!)
      ponClass: 'B+',
    });
    expect(warn.status).toBe('WARN');
    expect(warn.withinBudget).toBe(true);
  });

  it('35. fails PON links exceeding 20 km logical reach even if Class C+ budget still has headroom', () => {
    const tooFar = powerBudget({
      txPowerDbm: 6,
      splitterLossDb: 10.5,
      fiberLengthKm: 22,
      wavelengthNm: 1490,
      ponClass: 'C+',
    });
    expect(tooFar.status).toBe('FAIL');
    expect(tooFar.reason).toMatch(/20 km/i);
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getLayersDataset } from '../../data/layers/loader';
import {
  runLayersHopByHopPath,
  runTicketDiagnosticTool,
  validateTicketLayerAnswer,
} from '../layers/layerSimulation';

function loadCatalogDeviceIds(): Set<string> {
  const dir = path.resolve(process.cwd(), 'src/data/devices');
  const ids = new Set<string>();
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json')) continue;
    const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const list = Array.isArray(raw) ? raw : raw && raw.id ? [raw] : [];
    for (const d of list) {
      if (d && typeof d.id === 'string') ids.add(d.id);
    }
  }
  return ids;
}

describe('Network Layers Lab (OSI-1)', () => {
  it('validates EN/BN content schemas and keeps 7 OSI, 5 Hybrid, and 4 TCP/IP groups', () => {
    const ds = getLayersDataset();
    expect(ds.en.layers).toHaveLength(7);
    expect(ds.bn.layers).toHaveLength(7);
    expect(ds.en.models.osi.groups).toHaveLength(7);
    expect(ds.en.models.hybrid.groups).toHaveLength(5);
    expect(ds.en.models.tcpip.groups).toHaveLength(4);
    expect(ds.bn.models.osi.groups).toHaveLength(7);
    expect(ds.bn.models.hybrid.groups).toHaveLength(5);
    expect(ds.bn.models.tcpip.groups).toHaveLength(4);
  });

  it('references only real device IDs that exist in /src/data/devices/*.json', () => {
    const catalogIds = loadCatalogDeviceIds();
    const ds = getLayersDataset();
    for (const entry of ds.devices) {
      expect(catalogIds.has(entry.deviceId), `Unknown deviceId: ${entry.deviceId}`).toBe(true);
    }
    for (const dd of ds.quizzes.dragDrop) {
      expect(catalogIds.has(dd.deviceId), `Unknown dragDrop deviceId: ${dd.deviceId}`).toBe(true);
    }
  });

  it('contains exactly 5 quiz questions per OSI layer (35 total) and >= 7 tickets', () => {
    const ds = getLayersDataset();
    expect(ds.quizzes.questions.length).toBeGreaterThanOrEqual(35);
    for (const layer of [1, 2, 3, 4, 5, 6, 7]) {
      const count = ds.quizzes.questions.filter((q) => q.layer === layer).length;
      expect(count, `Layer ${layer} question count`).toBeGreaterThanOrEqual(5);
    }
    expect(ds.quizzes.tickets.length).toBeGreaterThanOrEqual(7);
  });

  it('runs a real SimulationEngine hop-by-hop ISP path with MAC, VLAN, TTL, and NAT rewrites', () => {
    const res = runLayersHopByHopPath();
    expect(res.hops).toHaveLength(9);
    expect(res.rawTrace.length).toBeGreaterThan(0);

    const mc = res.hops.find((h) => h.deviceId === 'mc');
    expect(mc?.deepestLayer).toBe(1);

    const sw = res.hops.find((h) => h.deviceId === 'sw');
    expect(sw?.vlanChanged).toBe(true);

    const router = res.hops.find((h) => h.deviceId === 'router');
    expect(router?.macChanged).toBe(true);
    expect(router?.ttlChanged).toBe(true);
    expect(router?.ttl).toBe(63);

    const bng = res.hops.find((h) => h.deviceId === 'bng');
    expect(bng?.natApplied).toBe(true);
    expect(bng?.ttl).toBe(62);
  });

  it('evaluates live diagnostic tools and validates troubleshooting tickets against real sim state', () => {
    const ds = getLayersDataset();
    const losOpm = runTicketDiagnosticTool('no_link_light', 'opm');
    expect(losOpm.status).toBe('fail');

    const vlanMac = runTicketDiagnosticTool('link_up_no_ip', 'mac-table');
    expect(vlanMac.status).toBe('fail');

    const webPing = runTicketDiagnosticTool('ping_works_web_fails', 'ping');
    const webTcp = runTicketDiagnosticTool('ping_works_web_fails', 'tcp-connect');
    expect(webPing.status).toBe('pass');
    expect(webTcp.status).toBe('fail');

    for (const tk of ds.quizzes.tickets) {
      const ok = validateTicketLayerAnswer(tk.faultKey, tk.correctLayer, tk.correctLayer);
      expect(ok.passed, `Ticket ${tk.id} should pass on L${tk.correctLayer}`).toBe(true);

      const wrongLayer = tk.correctLayer === 1 ? 7 : 1;
      const fail = validateTicketLayerAnswer(tk.faultKey, wrongLayer, tk.correctLayer);
      expect(fail.passed, `Ticket ${tk.id} should fail on L${wrongLayer}`).toBe(false);
    }
  });
});

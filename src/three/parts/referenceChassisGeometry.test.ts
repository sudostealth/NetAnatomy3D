import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getDeviceById, getDeviceHotspots, getDevices } from '../../data/loader';
import {
  countReferenceInterfaces,
  expandReferenceElement,
  getAllReferenceDevices,
  getReferenceDeviceById,
} from '../../data/referenceLoader';
import { MM_TO_SCENE } from '../constants';
import {
  createDiscApChassisGeometry,
  createExactChassisBodyGeometry,
} from './ChassisShell';
import { REF_FACE_NAMES, deriveChassisShapeProfile } from './coords';

describe('Reference-driven 3D procedural chassis geometry & interface counts', () => {
  const allRefs = getAllReferenceDevices();
  const allDevices = getDevices();

  it('provides a ReferenceDevice ground-truth specification for all 43 devices', () => {
    expect(allRefs.length).toBe(43);
    for (const dev of allDevices) {
      expect(getReferenceDeviceById(dev.id), `Missing reference JSON for ${dev.id}`).toBeDefined();
    }
  });

  it('builds 3D chassis bounding boxes matching reference dimensionsMM within ±0.5 mm for all 43 devices', () => {
    const size = new THREE.Vector3();

    for (const ref of allRefs) {
      const dev = getDeviceById(ref.deviceId);
      const profile = deriveChassisShapeProfile(ref, dev);

      const geo = profile.isDisc
        ? createDiscApChassisGeometry(ref.dimensionsMM.width, ref.dimensionsMM.height)
        : createExactChassisBodyGeometry(
            ref.dimensionsMM.width,
            ref.dimensionsMM.height,
            ref.dimensionsMM.depth,
            profile.cornerRadiusMM,
            profile.bevelMM,
          );

      geo.computeBoundingBox();
      expect(geo.boundingBox, `No bounding box for ${ref.deviceId}`).not.toBeNull();
      geo.boundingBox!.getSize(size);

      const builtW = size.x / MM_TO_SCENE;
      const builtH = size.y / MM_TO_SCENE;
      const builtD = size.z / MM_TO_SCENE;

      expect(Math.abs(builtW - ref.dimensionsMM.width), `${ref.deviceId} width mismatch`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(builtH - ref.dimensionsMM.height), `${ref.deviceId} height mismatch`).toBeLessThanOrEqual(0.5);
      expect(Math.abs(builtD - ref.dimensionsMM.depth), `${ref.deviceId} depth mismatch`).toBeLessThanOrEqual(0.5);

      geo.dispose();
    }
  });

  it('verifies MikroTik CCR2004-1G-12S+2XS exact dimensions, ports, PSUs, fans, and missing faces', () => {
    const ccr = getReferenceDeviceById('mikrotik-ccr2004-1g-12s-2xs');
    expect(ccr).toBeDefined();
    expect(ccr!.dimensionsMM).toEqual({
      width: 443,
      height: 44,
      depth: 224,
      rackUnits: 1,
    });

    const counts = countReferenceInterfaces(ccr!);
    expect(counts.copperPorts).toBe(1);
    expect(counts.consolePorts).toBe(1);
    expect(counts.sfpCages).toBe(14); // 12x SFP+ + 2x SFP28
    expect(counts.psuModules).toBe(2);
    expect(counts.fans).toBe(2);

    const missingFaces = REF_FACE_NAMES.filter(
      (f) => ccr!.faces[f].coverageStatus === 'missing',
    );
    expect(missingFaces).toEqual(['top', 'bottom', 'left', 'right']);
  });

  it('expands multi-row and vertical port banks and validates interface counts across key devices', () => {
    const crs326 = getReferenceDeviceById('mikrotik-crs326-24g-2s+');
    expect(crs326).toBeDefined();
    const crsCounts = countReferenceInterfaces(crs326!);
    expect(crsCounts.copperPorts).toBe(24);
    expect(crsCounts.sfpCages).toBe(2);

    const etherBank = crs326!.faces.front.elements.find((e) => e.id === 'ether1-24');
    expect(etherBank).toBeDefined();
    const expanded24 = expandReferenceElement(etherBank!, 'front');
    expect(expanded24.rows).toBe(2);
    expect(expanded24.cols).toBe(12);
    expect(expanded24.instances).toHaveLength(24);

    const hapAx2 = getReferenceDeviceById('mikrotik-hap-ax2');
    expect(hapAx2).toBeDefined();
    const vertBank = hapAx2!.faces.rear.elements.find((e) => e.id === 'ether2-5');
    expect(vertBank).toBeDefined();
    const expandedVert = expandReferenceElement(vertBank!, 'rear');
    expect(expandedVert.rows).toBe(4);
    expect(expandedVert.cols).toBe(1);
    expect(expandedVert.instances).toHaveLength(4);

    const ma5608t = getReferenceDeviceById('huawei-ma5608t');
    expect(ma5608t).toBeDefined();
    const maCounts = countReferenceInterfaces(ma5608t!);
    expect(maCounts.sfpCages).toBe(20); // 4x uplink SFP/SFP+ + 16x GPON OLT ports (line-card carriers excluded)
  });

  it('computes finite 6-face aligned hotspots for every device', () => {
    for (const dev of allDevices) {
      const hotspots = getDeviceHotspots(dev);
      expect(hotspots.length, `No hotspots for ${dev.id}`).toBeGreaterThan(0);
      for (const h of hotspots) {
        expect(h.position.every(Number.isFinite)).toBe(true);
        expect(h.normal.every(Number.isFinite)).toBe(true);
      }
    }
  });
});

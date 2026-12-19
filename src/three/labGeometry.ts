import * as THREE from 'three';
import { mm } from './constants';

export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(radius, w * 0.45, h * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);
  return shape;
}

/**
 * Creates a centered beveled solid prism extruded along Z with optional corner rounding.
 */
export function createBeveledBoxGeometry(
  widthMm: number,
  heightMm: number,
  depthMm: number,
  cornerRadiusMm = 0.6,
  bevelMm = 0.22,
  curveSegments = 8,
): THREE.BufferGeometry {
  const w = mm(Math.max(0.5, widthMm - bevelMm * 2));
  const h = mm(Math.max(0.5, heightMm - bevelMm * 2));
  const depth = mm(Math.max(0.4, depthMm - bevelMm * 2));
  const bevel = mm(bevelMm);

  const shape = createRoundedRectShape(w, h, mm(cornerRadiusMm));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0.0001,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: Math.max(2, Math.round(curveSegments / 2)),
    curveSegments,
  });

  geo.center();
  geo.computeVertexNormals();
  if (geo.attributes.uv && geo.index) {
    geo.computeTangents();
  }
  return geo;
}

/**
 * Creates a hollow rectangular sleeve/cage extruded along Z with outer rounded walls
 * and a rectangular inner cutout (no overlapping z-fighting cavities!).
 */
export function createHollowBeveledFrameGeometry(
  outerWMm: number,
  outerHMm: number,
  innerWMm: number,
  innerHMm: number,
  depthMm: number,
  cornerRadiusMm = 0.5,
  bevelMm = 0.16,
  curveSegments = 6,
): THREE.BufferGeometry {
  const outerShape = createRoundedRectShape(
    mm(outerWMm - bevelMm * 2),
    mm(outerHMm - bevelMm * 2),
    mm(cornerRadiusMm),
  );
  const hw = mm(innerWMm) / 2;
  const hh = mm(innerHMm) / 2;
  const hole = new THREE.Path();
  hole.moveTo(-hw, -hh);
  hole.lineTo(-hw, hh);
  hole.lineTo(hw, hh);
  hole.lineTo(hw, -hh);
  hole.closePath();
  outerShape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outerShape, {
    depth: mm(Math.max(0.5, depthMm - bevelMm * 2)),
    bevelEnabled: bevelMm > 0,
    bevelThickness: mm(bevelMm),
    bevelSize: mm(bevelMm),
    bevelSegments: 2,
    curveSegments,
  });
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a photoreal tapered ribbed strain-relief boot using LatheGeometry (oriented along +Z).
 */
export function createStrainReliefBootGeometry(
  rearRadiusMm: number,
  frontRadiusMm: number,
  lengthMm: number,
  radialSegments = 24,
  ribCount = 4,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const totalSteps = 22;
  const halfL = lengthMm / 2;

  pts.push(new THREE.Vector2(mm(rearRadiusMm * 0.65), mm(-halfL)));
  for (let i = 0; i <= totalSteps; i++) {
    const t = i / totalSteps;
    const baseR = THREE.MathUtils.lerp(rearRadiusMm, frontRadiusMm, Math.pow(t, 0.8));
    // Molded flex-relief ribs in middle 55% of boot
    const inRibZone = t > 0.14 && t < 0.72;
    const ribDip = inRibZone ? Math.sin(((t - 0.14) / 0.58) * Math.PI * ribCount * 2) * 0.28 : 0;
    const r = Math.max(0.4, baseR + ribDip);
    pts.push(new THREE.Vector2(mm(r), mm(-halfL + t * lengthMm)));
  }
  pts.push(new THREE.Vector2(mm(frontRadiusMm * 0.72), mm(halfL)));

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  // Lathe revolves around Y; rotate +90deg around X so boot aligns along Z
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a precision zirconia ceramic ferrule with tapered tip chamfer and optional 8-degree APC face!
 */
export function createPrecisionFerruleGeometry(
  diameterMm: number,
  lengthMm: number,
  apcAngleDeg = 0,
  radialSegments = 28,
): THREE.BufferGeometry {
  const r = diameterMm / 2;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(mm(0.12), mm(-lengthMm / 2)),
    new THREE.Vector2(mm(r * 0.76), mm(-lengthMm / 2)),
    new THREE.Vector2(mm(r), mm(-lengthMm / 2 + 0.55)),
    new THREE.Vector2(mm(r), mm(lengthMm / 2 - 0.2)),
    new THREE.Vector2(mm(r * 0.94), mm(lengthMm / 2)),
    new THREE.Vector2(mm(0.12), mm(lengthMm / 2)),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.rotateX(-Math.PI / 2); // Tip points toward -Z (mating direction)

  if (apcAngleDeg !== 0) {
    const tanA = Math.tan(THREE.MathUtils.degToRad(apcAngleDeg));
    const pos = geo.attributes.position;
    const frontThreshold = -mm(lengthMm / 2 - 0.8);
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i);
      if (z < frontThreshold) {
        const y = pos.getY(i);
        const weight = THREE.MathUtils.clamp(
          (frontThreshold - z) / mm(0.8),
          0,
          1,
        );
        pos.setZ(i, z + y * tanA * weight);
      }
    }
    pos.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Computes ordered staggered explode progress [0..1] for sequential mechanical disassembly:
 * order 1 separates earliest, order N separates last!
 */
export function getOrderedExplodeProgress(
  explode: number,
  order: number,
  totalOrders = 5,
): number {
  if (explode <= 0.001) return 0;
  const clamped = THREE.MathUtils.clamp(explode, 0, 1);
  const start = ((order - 1) / Math.max(1, totalOrders)) * 0.55;
  const end = Math.min(1, start + 0.5);
  return THREE.MathUtils.smoothstep(clamped, start, end);
}

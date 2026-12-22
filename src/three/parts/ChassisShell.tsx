import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { ReferenceDevice, ReferenceElement } from '../../data/referenceSchema';
import type { DeviceData, FaceName } from '../../data/schemas';
import { HARDWARE_STANDARDS_MM, mm } from '../constants';
import { getFinishMaterial, getPbrMaterialLibrary } from '../materials/pbrLibrary';
import {
  REF_FACE_NAMES,
  REF_FACE_ROTATION,
  deriveChassisShapeProfile,
  refFaceToScenePos,
} from './coords';

interface ChassisShellProps {
  reference: ReferenceDevice;
  device: DeviceData;
  showBody: boolean;
  showInternals: boolean;
  explodeAmount: number;
  xrayMode: boolean;
  blueprintMode?: boolean;
  clippingPlanes?: THREE.Plane[];
  hidePlaceholderInternals?: boolean;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

const TEMP_OBJ = new THREE.Object3D();
const TEMP_QUAT = new THREE.Quaternion();
const TEMP_EULER = new THREE.Euler();

export function createExactChassisBodyGeometry(
  wMm: number,
  hMm: number,
  dMm: number,
  cornerRadiusMm: number,
  bevelMm: number,
): THREE.BufferGeometry {
  const w = mm(wMm);
  const h = mm(hMm);
  const d = mm(dMm);
  const bevel = mm(Math.min(bevelMm, hMm * 0.14, dMm * 0.14, wMm * 0.14));
  const hw = Math.max(0.002, w / 2 - bevel);
  const hh = Math.max(0.002, h / 2 - bevel);
  const cr = Math.max(0.0005, Math.min(mm(cornerRadiusMm), hw * 0.88, hh * 0.88));

  const shape = new THREE.Shape();
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);

  const depthCore = Math.max(0.002, d - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthCore,
    bevelEnabled: bevel > 0.0002,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();

  // Compute subtle edge ambient occlusion in vertex colors
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  if (pos && box) {
    const size = new THREE.Vector3();
    box.getSize(size);
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const nx = size.x > 0 ? Math.abs(pos.getX(i)) / (size.x / 2) : 0;
      const ny = size.y > 0 ? Math.abs(pos.getY(i)) / (size.y / 2) : 0;
      const nz = size.z > 0 ? Math.abs(pos.getZ(i)) / (size.z / 2) : 0;
      const seam = 1.0 - Math.max(0, (nx * ny + ny * nz + nx * nz - 1.55) * 0.14);
      const shade = Math.max(0.84, Math.min(1.0, seam));
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade;
      colors[i * 3 + 2] = shade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  return geo;
}

export function createDomeClosureGeometry(diameterMm: number, heightMm: number): THREE.BufferGeometry {
  const R = mm(diameterMm / 2);
  const H = mm(heightMm);
  const halfH = H / 2;
  const bodyTopY = halfH - R;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -halfH),
    new THREE.Vector2(R * 0.94, -halfH),
    new THREE.Vector2(R * 0.98, -halfH + mm(24)),
    // Clamp collar bulge near base
    new THREE.Vector2(R * 1.12, -halfH + mm(34)),
    new THREE.Vector2(R * 1.12, -halfH + mm(66)),
    new THREE.Vector2(R * 1.0, -halfH + mm(74)),
    // Main vertical ribbed barrel
    new THREE.Vector2(R * 1.0, bodyTopY),
  ];

  // Smooth hemispherical dome cap
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const theta = (i / steps) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, Math.cos(theta) * R), bodyTopY + Math.sin(theta) * R));
  }

  const geo = new THREE.LatheGeometry(pts, 32);
  geo.computeVertexNormals();
  return geo;
}

export function createVflPenGeometry(diameterMm: number, heightMm: number): THREE.BufferGeometry {
  const R = mm(diameterMm / 2);
  const H = mm(heightMm);
  const halfH = H / 2;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -halfH),
    new THREE.Vector2(R * 0.85, -halfH),
    new THREE.Vector2(R * 0.96, -halfH + mm(4)),
    // Rear tail cap
    new THREE.Vector2(R * 0.96, -halfH + mm(18)),
    new THREE.Vector2(R * 0.88, -halfH + mm(20)),
    // Main knurled barrel
    new THREE.Vector2(R * 1.0, -halfH + mm(24)),
    new THREE.Vector2(R * 1.0, halfH - mm(42)),
    // Grip rings near top
    new THREE.Vector2(R * 0.92, halfH - mm(38)),
    new THREE.Vector2(R * 1.02, halfH - mm(34)),
    new THREE.Vector2(R * 0.92, halfH - mm(30)),
    new THREE.Vector2(R * 1.02, halfH - mm(26)),
    // Tapered aluminum emitter head
    new THREE.Vector2(R * 0.88, halfH - mm(18)),
    new THREE.Vector2(R * 0.62, halfH - mm(4)),
    new THREE.Vector2(R * 0.52, halfH),
    new THREE.Vector2(0, halfH),
  ];

  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

export function createDiscApChassisGeometry(diameterMm: number, heightMm: number): THREE.BufferGeometry {
  const R = mm(diameterMm / 2);
  const H = mm(heightMm);
  const halfH = H / 2;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -halfH + mm(2.5)),
    new THREE.Vector2(R * 0.48, -halfH + mm(2.5)),
    new THREE.Vector2(R * 0.52, -halfH),
    new THREE.Vector2(R * 0.78, -halfH + mm(1.2)),
    new THREE.Vector2(R * 0.96, -halfH + mm(5.5)),
    new THREE.Vector2(R, -halfH + H * 0.36),
    new THREE.Vector2(R * 0.97, -halfH + H * 0.56),
    new THREE.Vector2(R * 0.76, halfH * 0.85),
    new THREE.Vector2(R * 0.42, halfH * 0.98),
    new THREE.Vector2(0, halfH),
  ];

  return new THREE.LatheGeometry(pts, 48);
}

function ScrewInstanced({
  screws,
}: {
  screws: Array<{ pos: [number, number, number]; rot: [number, number, number]; sizeMm: number }>;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const headRef = useRef<THREE.InstancedMesh>(null);
  const slotRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!headRef.current || !slotRef.current) return;
    screws.forEach((item, idx) => {
      const s = Math.max(0.7, item.sizeMm / 3.5);
      TEMP_EULER.set(item.rot[0], item.rot[1], item.rot[2]);
      TEMP_QUAT.setFromEuler(TEMP_EULER);

      TEMP_OBJ.position.set(...item.pos);
      TEMP_OBJ.quaternion.copy(TEMP_QUAT);
      TEMP_OBJ.scale.set(s, s, s);
      TEMP_OBJ.updateMatrix();
      headRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);

      // Slightly proud Phillips cross recess
      const offset = new THREE.Vector3(0, 0, mm(0.42)).applyQuaternion(TEMP_QUAT);
      TEMP_OBJ.position.set(item.pos[0] + offset.x, item.pos[1] + offset.y, item.pos[2] + offset.z);
      TEMP_OBJ.updateMatrix();
      slotRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);
    });
    headRef.current.instanceMatrix.needsUpdate = true;
    slotRef.current.instanceMatrix.needsUpdate = true;
  }, [screws]);

  if (screws.length === 0) return null;

  return (
    <group name="chassis-screws">
      <instancedMesh
        ref={headRef}
        args={[undefined, undefined, screws.length]}
        material={mats.nickelPlated}
        castShadow
      >
        <cylinderGeometry args={[mm(1.8), mm(1.8), mm(0.8), 14]} />
      </instancedMesh>
      <instancedMesh
        ref={slotRef}
        args={[undefined, undefined, screws.length]}
        material={mats.cavityDark}
      >
        <boxGeometry args={[mm(2.0), mm(0.48), mm(0.3)]} />
      </instancedMesh>
    </group>
  );
}

function VentSlotsInstanced({
  vents,
}: {
  vents: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    wMm: number;
    hMm: number;
    shape: ReferenceElement['shape'];
    isHoneycomb: boolean;
  }>;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const slotRef = useRef<THREE.InstancedMesh>(null);

  const slotTransforms = useMemo(() => {
    const out: Array<{ pos: [number, number, number]; rot: [number, number, number]; sx: number; sy: number }> = [];
    for (const v of vents) {
      TEMP_EULER.set(v.rot[0], v.rot[1], v.rot[2]);
      TEMP_QUAT.setFromEuler(TEMP_EULER);

      if (v.isHoneycomb || v.shape === 'round') {
        const cols = Math.max(3, Math.min(18, Math.floor(v.wMm / 5.2)));
        const rows = Math.max(2, Math.min(8, Math.floor(v.hMm / 5.2)));
        const dx = v.wMm / cols;
        const dy = v.hMm / rows;
        const dotSize = Math.min(dx, dy) * 0.58;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const stagger = r % 2 === 1 ? dx * 0.25 : -dx * 0.1;
            const lx = mm(-v.wMm / 2 + (c + 0.5) * dx + stagger);
            const ly = mm(-v.hMm / 2 + (r + 0.5) * dy);
            const localVec = new THREE.Vector3(lx, ly, mm(0.16)).applyQuaternion(TEMP_QUAT);
            out.push({
              pos: [v.pos[0] + localVec.x, v.pos[1] + localVec.y, v.pos[2] + localVec.z],
              rot: v.rot,
              sx: mm(dotSize),
              sy: mm(dotSize),
            });
          }
        }
      } else {
        const cols = Math.max(3, Math.min(22, Math.floor(v.wMm / 4.2)));
        const rows = v.hMm > 20 ? 2 : 1;
        const dx = v.wMm / cols;
        const dy = v.hMm / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const lx = mm(-v.wMm / 2 + (c + 0.5) * dx);
            const ly = mm(-v.hMm / 2 + (r + 0.5) * dy);
            const localVec = new THREE.Vector3(lx, ly, mm(0.16)).applyQuaternion(TEMP_QUAT);
            out.push({
              pos: [v.pos[0] + localVec.x, v.pos[1] + localVec.y, v.pos[2] + localVec.z],
              rot: v.rot,
              sx: mm(Math.min(2.2, dx * 0.55)),
              sy: mm(Math.max(2.6, dy * 0.78)),
            });
          }
        }
      }
    }
    return out;
  }, [vents]);

  useLayoutEffect(() => {
    if (!slotRef.current) return;
    slotTransforms.forEach((s, idx) => {
      TEMP_OBJ.position.set(...s.pos);
      TEMP_OBJ.rotation.set(...s.rot);
      TEMP_OBJ.scale.set(s.sx, s.sy, mm(0.8));
      TEMP_OBJ.updateMatrix();
      slotRef.current!.setMatrixAt(idx, TEMP_OBJ.matrix);
    });
    slotRef.current.instanceMatrix.needsUpdate = true;
  }, [slotTransforms]);

  if (slotTransforms.length === 0) return null;

  return (
    <group name="chassis-vents">
      <instancedMesh
        ref={slotRef}
        args={[undefined, undefined, slotTransforms.length]}
        material={mats.cavityDark}
      >
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
    </group>
  );
}

function EiaRackEar({
  side,
  dims,
  earWidthMm,
  earHeightMm,
}: {
  side: 'left' | 'right';
  dims: { width: number; height: number; depth: number };
  earWidthMm: number;
  earHeightMm: number;
}) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);

  // EIA-310 standard: 482.6 mm total rack mount span, 465.1 mm hole center-to-center
  const totalSpanMm = Math.max(dims.width + earWidthMm * 2, HARDWARE_STANDARDS_MM.RACK_19_WIDTH);
  const actualEarW = (totalSpanMm - dims.width) / 2;
  const xCenterMm = (side === 'left' ? -1 : 1) * (dims.width / 2 + actualEarW / 2);
  const holeXFromCenterMm = (side === 'left' ? -1 : 1) * (HARDWARE_STANDARDS_MM.RACK_19_HOLE_SPACING / 2);
  const earZMm = dims.depth / 2 - 4;
  const ruCount = Math.max(1, Math.round(earHeightMm / HARDWARE_STANDARDS_MM.RACK_1U_HEIGHT));

  const slotYsMm = useMemo(() => {
    const list: number[] = [];
    for (let u = 0; u < ruCount; u++) {
      const centerU = (u - (ruCount - 1) / 2) * HARDWARE_STANDARDS_MM.RACK_1U_HEIGHT;
      list.push(centerU + 15.875, centerU - 15.875);
    }
    return list;
  }, [ruCount]);

  return (
    <group name={`eia310-rack-ear-${side}`}>
      {/* L-bracket flange */}
      <mesh
        position={[mm(xCenterMm), 0, mm(earZMm)]}
        material={mats.slatePowderCoat}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[mm(actualEarW), mm(earHeightMm), mm(2.6)]} />
      </mesh>
      {/* Side return flange bolted to chassis wall */}
      <mesh
        position={[
          mm((side === 'left' ? -1 : 1) * (dims.width / 2 + 1.2)),
          0,
          mm(earZMm - 11),
        ]}
        material={mats.slatePowderCoat}
        castShadow
      >
        <boxGeometry args={[mm(2.4), mm(earHeightMm * 0.92), mm(22)]} />
      </mesh>
      {/* EIA-310 slotted mounting apertures */}
      {slotYsMm.map((sy, idx) => (
        <mesh
          key={idx}
          position={[mm(holeXFromCenterMm), mm(sy), mm(earZMm + 0.5)]}
          material={mats.cavityDark}
        >
          <boxGeometry args={[mm(9.5), mm(6.2), mm(2.8)]} />
        </mesh>
      ))}
    </group>
  );
}

export function ChassisShell({
  reference,
  device,
  showBody,
  showInternals,
  explodeAmount,
  xrayMode,
  blueprintMode = false,
  clippingPlanes,
  hidePlaceholderInternals = false,
  onMeasureClick,
}: ChassisShellProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const { invalidate } = useThree();
  const topCoverRef = useRef<THREE.Group>(null);
  const currentExplodeRef = useRef(0);

  const dims = reference.dimensionsMM;
  const W = mm(dims.width);
  const H = mm(dims.height);
  const D = mm(dims.depth);

  const profile = useMemo(() => deriveChassisShapeProfile(reference, device), [device, reference]);
  const isDome = device.category === 'splice-closure';
  const isPen =
    device.category === 'test-instrument' &&
    dims.width <= 32 &&
    dims.depth <= 32 &&
    dims.height >= 120;

  const bodyGeometry = useMemo(() => {
    if (isDome) {
      return createDomeClosureGeometry(Math.min(dims.width, dims.depth), dims.height);
    }
    if (isPen) {
      return createVflPenGeometry(Math.min(dims.width, dims.depth), dims.height);
    }
    if (profile.isDisc) {
      return createDiscApChassisGeometry(dims.width, dims.height);
    }
    return createExactChassisBodyGeometry(
      dims.width,
      dims.height,
      dims.depth,
      profile.cornerRadiusMM,
      profile.bevelMM,
    );
  }, [device.category, dims.depth, dims.height, dims.width, isDome, isPen, profile]);

  useEffect(() => () => bodyGeometry.dispose(), [bodyGeometry]);

  const topLidEdgesGeo = useMemo(() => {
    const lidGeo = new THREE.BoxGeometry(W * 0.96, mm(0.8), D * 0.92);
    const edges = new THREE.EdgesGeometry(lidGeo);
    lidGeo.dispose();
    return edges;
  }, [D, W]);

  useEffect(() => () => topLidEdgesGeo.dispose(), [topLidEdgesGeo]);

  const blueprintEdgeGeo = useMemo(() => new THREE.EdgesGeometry(bodyGeometry, 24), [bodyGeometry]);
  useEffect(() => () => blueprintEdgeGeo.dispose(), [blueprintEdgeGeo]);

  const bodyMaterial = useMemo(() => {
    if (blueprintMode) {
      return new THREE.MeshStandardMaterial({
        color: '#0d223f',
        metalness: 0.15,
        roughness: 0.72,
        transparent: true,
        opacity: 0.88,
      });
    }
    if (xrayMode) {
      const m = mats.clearPolycarbonate.clone();
      m.opacity = 0.24;
      return m;
    }
    const finish = device.faces?.top?.material?.finish;
    if (finish) return getFinishMaterial(finish);
    if (profile.isDisc) return mats.whitePolycarbonate;
    if (profile.isPlastic) return mats.whiteAbsMatte;
    return mats.slatePowderCoat;
  }, [blueprintMode, device.faces?.top?.material?.finish, mats, profile.isDisc, profile.isPlastic, xrayMode]);

  const frontTrimMaterial = useMemo(() => {
    if (blueprintMode) return bodyMaterial;
    if (xrayMode) return bodyMaterial;
    const finish = device.faces?.front?.material?.finish;
    if (finish) return getFinishMaterial(finish);
    if (profile.isPlastic) return mats.whiteAbsMatte;
    return mats.blackAnodized;
  }, [blueprintMode, bodyMaterial, device.faces?.front?.material?.finish, mats, profile.isPlastic, xrayMode]);

  useEffect(() => {
    if (bodyMaterial) {
      bodyMaterial.clippingPlanes = clippingPlanes ?? null;
      bodyMaterial.needsUpdate = true;
    }
    if (frontTrimMaterial && frontTrimMaterial !== bodyMaterial) {
      frontTrimMaterial.clippingPlanes = clippingPlanes ?? null;
      frontTrimMaterial.needsUpdate = true;
    }
    return () => {
      if (blueprintMode || xrayMode) {
        bodyMaterial.dispose();
      }
    };
  }, [blueprintMode, bodyMaterial, clippingPlanes, frontTrimMaterial, xrayMode]);

  // Extract screws, vents, rack ears, feet, keyholes purely from ReferenceDevice faces
  const { screws, vents, rackEars, feet, keyholes, ceilingRing, hasDinClip } = useMemo(() => {
    const sList: Array<{ pos: [number, number, number]; rot: [number, number, number]; sizeMm: number }> = [];
    const vList: Array<{
      pos: [number, number, number];
      rot: [number, number, number];
      wMm: number;
      hMm: number;
      shape: ReferenceElement['shape'];
      isHoneycomb: boolean;
    }> = [];
    const ears: Array<{ side: 'left' | 'right'; wMm: number; hMm: number }> = [];
    const feetPts: Array<[number, number, number]> = [];
    const khPts: Array<{ pos: [number, number, number]; rot: [number, number, number] }> = [];
    let ring: { pos: [number, number, number]; diameterMm: number } | null = null;
    let dinClip = false;

    for (const face of REF_FACE_NAMES) {
      const fd = reference.faces[face];
      if (fd.coverageStatus === 'missing') continue;
      for (const el of fd.elements) {
        if (el.kind === 'screw') {
          sList.push({
            pos: refFaceToScenePos(face, el.position.x, el.position.y, 0.12, dims),
            rot: REF_FACE_ROTATION[face],
            sizeMm: el.size.widthMM,
          });
        } else if (el.kind === 'vent') {
          vList.push({
            pos: refFaceToScenePos(face, el.position.x, el.position.y, 0.08, dims),
            rot: REF_FACE_ROTATION[face],
            wMm: el.size.widthMM,
            hMm: el.size.heightMM,
            shape: el.shape,
            isHoneycomb: el.notes.toLowerCase().includes('honeycomb'),
          });
        } else if (el.kind === 'rack-ear' && face === 'front') {
          ears.push({
            side: el.position.x < dims.width / 2 ? 'left' : 'right',
            wMm: el.size.widthMM,
            hMm: el.size.heightMM,
          });
        } else if (el.kind === 'mounting-hole') {
          const desc = `${el.material} ${el.notes}`.toLowerCase();
          if (desc.includes('foot') || desc.includes('elastomer')) {
            feetPts.push(refFaceToScenePos(face, el.position.x, el.position.y, -0.3, dims));
          } else if (profile.isDisc && el.size.widthMM >= 60) {
            ring = {
              pos: refFaceToScenePos(face, el.position.x, el.position.y, -1.6, dims),
              diameterMm: el.size.widthMM,
            };
          } else {
            khPts.push({
              pos: refFaceToScenePos(face, el.position.x, el.position.y, 0.1, dims),
              rot: REF_FACE_ROTATION[face],
            });
          }
          if (/\bdin[\s-]?rail\b/i.test(desc)) dinClip = true;
        }
      }
    }

    if (device.formFactor === 'compact' && /\bdin[\s-]?rail\b/i.test(reference.notes)) {
      dinClip = true;
    }

    return {
      screws: sList,
      vents: vList,
      rackEars: ears,
      feet: feetPts,
      keyholes: khPts,
      ceilingRing: ring,
      hasDinClip: dinClip,
    };
  }, [device.formFactor, dims, profile.isDisc, reference.faces, reference.notes]);

  useFrame((_, delta) => {
    const targetY = explodeAmount * Math.max(mm(34), H * 1.15);
    if (topCoverRef.current) {
      const prev = topCoverRef.current.position.y;
      const next = THREE.MathUtils.damp(prev, targetY, 8, delta);
      topCoverRef.current.position.y = next;
      if (Math.abs(next - targetY) > 0.0005 || Math.abs(explodeAmount - currentExplodeRef.current) > 0.001) {
        currentExplodeRef.current = explodeAmount;
        invalidate();
      }
    }
  });

  const showInteriorDetails = showInternals && (xrayMode || explodeAmount > 0.03 || !showBody);

  return (
    <group name={`chassis-shell-${reference.deviceId}`}>
      {showBody && (
        <group>
          {/* Core dimensioned body matching reference.dimensionsMM within < 0.05 mm */}
          <mesh
            name="chassis-core-body"
            geometry={bodyGeometry}
            material={bodyMaterial}
            castShadow={!xrayMode && !blueprintMode}
            receiveShadow={!blueprintMode}
            onClick={onMeasureClick}
          />

          {/* Blueprint technical edge lines */}
          {blueprintMode && (
            <lineSegments geometry={blueprintEdgeGeo}>
              <lineBasicMaterial color="#38bdf8" transparent opacity={0.78} />
            </lineSegments>
          )}

          {/* Distinct front anodized faceplate collar for metal/rack enclosures */}
          {!profile.isDisc && !isDome && !isPen && !xrayMode && !blueprintMode && (
            <mesh
              position={[0, 0, D / 2 - mm(0.6)]}
              material={frontTrimMaterial}
              castShadow
              receiveShadow
              onClick={onMeasureClick}
            >
              <boxGeometry args={[W - mm(3.6), H - mm(3.6), mm(1.5)]} />
            </mesh>
          )}

          {/* Top cover seam lines (non-disc, non-dome, non-pen) — lifted 0.35 mm above shell to eliminate z-fighting */}
          {!profile.isDisc && !isDome && !isPen && !xrayMode && (
            <group ref={topCoverRef}>
              <mesh
                position={[0, H / 2 + mm(0.35), 0]}
                material={bodyMaterial}
                castShadow={!blueprintMode}
                receiveShadow
                onClick={onMeasureClick}
              >
                <boxGeometry args={[W * 0.96, mm(0.65), D * 0.92]} />
              </mesh>
              <lineSegments position={[0, H / 2 + mm(0.72), 0]} geometry={topLidEdgesGeo}>
                <lineBasicMaterial
                  color={blueprintMode ? '#38bdf8' : '#0b1018'}
                  transparent
                  opacity={blueprintMode ? 0.55 : 0.42}
                />
              </lineSegments>
            </group>
          )}

          {/* EIA-310 Rack Ears */}
          {rackEars.map((ear) => (
            <EiaRackEar
              key={ear.side}
              side={ear.side}
              dims={dims}
              earWidthMm={ear.wMm}
              earHeightMm={ear.hMm}
            />
          ))}

          {/* Instanced Screws & Vents */}
          <ScrewInstanced screws={screws} />
          <VentSlotsInstanced vents={vents} />

          {/* Elastomer feet recessed slightly so bounding box stays exact */}
          {feet.map((pos, idx) => (
            <mesh key={idx} position={pos} material={mats.rubberBoot} castShadow>
              <cylinderGeometry args={[mm(4.5), mm(5.0), mm(0.8), 16]} />
            </mesh>
          ))}

          {/* Wall-mount keyholes */}
          {keyholes.map((kh, idx) => (
            <group key={idx} position={kh.pos} rotation={kh.rot}>
              <mesh position={[0, -mm(2.2), 0]} material={mats.cavityDark}>
                <circleGeometry args={[mm(3.4), 16]} />
              </mesh>
              <mesh position={[0, mm(2.2), 0]} material={mats.cavityDark}>
                <boxGeometry args={[mm(3.0), mm(6.2), mm(0.4)]} />
              </mesh>
            </group>
          ))}

          {/* Ceiling AP twist-lock mount ring */}
          {ceilingRing && (
            <mesh
              position={ceilingRing.pos}
              rotation={[Math.PI / 2, 0, 0]}
              material={mats.galvanizedSteel}
            >
              <torusGeometry args={[mm(ceilingRing.diameterMm / 2), mm(2.0), 10, 42]} />
            </mesh>
          )}

          {/* Optional DIN rail clip on industrial/compact enclosures */}
          {hasDinClip && (
            <mesh
              position={[0, 0, -D / 2 - mm(2.5)]}
              material={mats.galvanizedSteel}
              castShadow
            >
              <boxGeometry args={[mm(35), mm(Math.min(dims.height * 0.85, 42)), mm(5)]} />
            </mesh>
          )}
        </group>
      )}

      {/* Internal Mainboard, SoC Heatsink, Internal Bus (fallback when ExplodeAssemblyGroup inactive) */}
      {showInteriorDetails && !hidePlaceholderInternals && (
        <group name="chassis-internals">
          {device.parts && device.parts.length > 0 ? (
            device.parts.map((part) => {
              const partMat =
                part.kind === 'mainboard'
                  ? mats.pcbDarkGreen
                  : part.kind === 'psu'
                    ? mats.galvanizedSteel
                    : part.kind === 'heatsink' || part.kind === 'sfp-cage'
                      ? mats.brushedAluminium
                      : mats.slatePowderCoat;
              return (
                <mesh
                  key={part.id}
                  position={[
                    mm(part.position[0] + part.explodeOffset[0] * explodeAmount),
                    mm(part.position[1] + part.explodeOffset[1] * explodeAmount),
                    mm(part.position[2] + part.explodeOffset[2] * explodeAmount),
                  ]}
                  material={partMat}
                  castShadow
                  receiveShadow
                >
                  <boxGeometry args={[mm(part.size[0]), mm(part.size[1]), mm(part.size[2])]} />
                </mesh>
              );
            })
          ) : (
            <group position={[0, -H * 0.22, 0]}>
              <mesh material={mats.pcbDarkGreen} receiveShadow>
                <boxGeometry args={[W * 0.86, mm(1.6), D * 0.82]} />
              </mesh>
              <mesh position={[0, mm(4), 0]} material={mats.blackAnodized} castShadow>
                <boxGeometry
                  args={[Math.min(W * 0.24, mm(54)), mm(6), Math.min(D * 0.24, mm(54))]}
                />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
}

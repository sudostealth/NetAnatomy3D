import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type { DeviceData } from '../../../data/schemas';
import { mm } from '../../constants';
import { getFinishMaterial, getPbrMaterialLibrary } from '../../materials/pbrLibrary';

interface ChassisBodyProps {
  device: DeviceData;
  showBody: boolean;
  showInternals: boolean;
  explodeAmount: number;
  xrayMode: boolean;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

function applyEdgeAmbientOcclusion(geometry: THREE.BufferGeometry): void {
  const pos = geometry.attributes.position;
  if (!pos) return;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box) return;
  const size = new THREE.Vector3();
  box.getSize(size);

  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const nx = size.x > 0 ? Math.abs(pos.getX(i)) / (size.x / 2) : 0;
    const ny = size.y > 0 ? Math.abs(pos.getY(i)) / (size.y / 2) : 0;
    const nz = size.z > 0 ? Math.abs(pos.getZ(i)) / (size.z / 2) : 0;
    const seamDarken = 1.0 - Math.max(0, (nx * ny + ny * nz + nx * nz - 1.55) * 0.14);
    const shade = Math.max(0.82, Math.min(1.0, seamDarken));
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function createBeveledBodyGeometry(
  wMm: number,
  hMm: number,
  dMm: number,
  cornerRadiusMm: number,
): THREE.BufferGeometry {
  const w = mm(wMm);
  const h = mm(hMm);
  const d = mm(dMm);
  const bevel = mm(Math.min(1.3, hMm * 0.06, cornerRadiusMm * 0.45));
  const r = Math.min(mm(cornerRadiusMm), w * 0.45, h * 0.45);

  const hw = Math.max(0.01, w / 2 - bevel);
  const hh = Math.max(0.01, h / 2 - bevel);
  const cr = Math.max(0.001, Math.min(r, hw * 0.9, hh * 0.9));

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

  const depthCore = Math.max(0.01, d - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthCore,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.center();
  applyEdgeAmbientOcclusion(geo);
  return geo;
}

function createDiscApGeometry(diameterMm: number, heightMm: number): THREE.BufferGeometry {
  const R = mm(diameterMm / 2);
  const H = mm(heightMm);
  const halfH = H / 2;

  // Lathe profile: flat mounting recess base, tapered saucer skirt, smooth domed crown
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0, -halfH + mm(3.5)),
    new THREE.Vector2(R * 0.48, -halfH + mm(3.5)),
    new THREE.Vector2(R * 0.52, -halfH),
    new THREE.Vector2(R * 0.78, -halfH + mm(1.5)),
    new THREE.Vector2(R * 0.96, -halfH + mm(6)),
    new THREE.Vector2(R, -halfH + H * 0.36),
    new THREE.Vector2(R * 0.97, -halfH + H * 0.56),
    new THREE.Vector2(R * 0.76, halfH * 0.85),
    new THREE.Vector2(R * 0.42, halfH * 0.98),
    new THREE.Vector2(0, halfH),
  ];

  const geo = new THREE.LatheGeometry(pts, 48);
  applyEdgeAmbientOcclusion(geo);
  return geo;
}

export function ChassisBody({
  device,
  showBody,
  showInternals,
  explodeAmount,
  xrayMode,
  onMeasureClick,
}: ChassisBodyProps) {
  const mats = useMemo(() => getPbrMaterialLibrary(), []);
  const topCoverRef = useRef<THREE.Group>(null);
  const partsGroupRefs = useRef<Array<THREE.Group | null>>([]);

  const dims = device.dimensionsMM;
  const W = mm(dims.width);
  const H = mm(dims.height);
  const D = mm(dims.depth);

  const shapeType = device.shape?.type ?? (device.category === 'access-point' && Math.abs(dims.width - dims.depth) < 4 && dims.width > 165 ? 'disc' : 'box');
  const cornerRadius = device.shape?.cornerRadiusMM ?? (shapeType === 'roundedBox' ? 6 : 1.6);

  const isPlastic =
    device.category === 'onu' ||
    device.category === 'access-point' ||
    device.category === 'splitter';

  const defaultBodyMat = useMemo(() => {
    const faceMat = device.faces?.top?.material?.finish;
    if (faceMat) return getFinishMaterial(faceMat);
    if (shapeType === 'disc') return mats.whitePolycarbonate;
    if (isPlastic) return mats.whiteAbsMatte;
    return mats.slatePowderCoat;
  }, [device.faces?.top?.material?.finish, isPlastic, mats.slatePowderCoat, mats.whiteAbsMatte, mats.whitePolycarbonate, shapeType]);

  const frontMat = useMemo(() => {
    const faceMat = device.faces?.front?.material?.finish;
    if (faceMat) return getFinishMaterial(faceMat);
    if (isPlastic) return mats.whiteAbsMatte;
    return mats.blackAnodized;
  }, [device.faces?.front?.material?.finish, isPlastic, mats.blackAnodized, mats.whiteAbsMatte]);

  const bodyGeometry = useMemo(() => {
    if (shapeType === 'disc') {
      return createDiscApGeometry(dims.width, dims.height);
    }
    return createBeveledBodyGeometry(dims.width, dims.height, dims.depth, cornerRadius);
  }, [cornerRadius, dims.depth, dims.height, dims.width, shapeType]);

  useEffect(() => () => bodyGeometry.dispose(), [bodyGeometry]);

  const xrayShellMat = useMemo(() => {
    const m = mats.clearPolycarbonate.clone();
    m.opacity = 0.24;
    return m;
  }, [mats.clearPolycarbonate]);

  useEffect(() => () => xrayShellMat.dispose(), [xrayShellMat]);

  useFrame((_, delta) => {
    if (topCoverRef.current) {
      const targetY = explodeAmount * Math.max(mm(36), H * 1.15);
      topCoverRef.current.position.y = THREE.MathUtils.damp(
        topCoverRef.current.position.y,
        targetY,
        8,
        delta,
      );
    }

    if (device.parts) {
      device.parts.forEach((part, idx) => {
        const g = partsGroupRefs.current[idx];
        if (!g) return;
        const tx = mm(part.position[0] + part.explodeOffset[0] * explodeAmount);
        const ty = mm(part.position[1] + part.explodeOffset[1] * explodeAmount);
        const tz = mm(part.position[2] + part.explodeOffset[2] * explodeAmount);
        g.position.x = THREE.MathUtils.damp(g.position.x, tx, 8, delta);
        g.position.y = THREE.MathUtils.damp(g.position.y, ty, 8, delta);
        g.position.z = THREE.MathUtils.damp(g.position.z, tz, 8, delta);
      });
    }
  });

  const activeShellMat = xrayMode ? xrayShellMat : defaultBodyMat;
  const activeFrontMat = xrayMode ? xrayShellMat : frontMat;

  const hasCustomParts = Boolean(device.parts && device.parts.length > 0);
  const showInteriorSubAssemblies = showInternals && (xrayMode || explodeAmount > 0.04 || !showBody);

  return (
    <group>
      {/* Main solid/beveled chassis body */}
      {showBody && (
        <group>
          <mesh
            geometry={bodyGeometry}
            material={activeShellMat}
            castShadow={!xrayMode}
            receiveShadow
            onClick={onMeasureClick}
          />

          {/* Distinct Front Faceplate Trim for rack/metal equipment */}
          {shapeType !== 'disc' && !xrayMode && (
            <mesh
              position={[0, 0, D / 2 - mm(0.8)]}
              material={activeFrontMat}
              castShadow
              receiveShadow
              onClick={onMeasureClick}
            >
              <boxGeometry args={[W - mm(3.2), H - mm(3.2), mm(1.8)]} />
            </mesh>
          )}

          {/* Animated detachable top cover seam when exploding */}
          {explodeAmount > 0.02 && !hasCustomParts && (
            <group ref={topCoverRef}>
              <mesh
                position={[0, H / 2 - mm(1.0), 0]}
                material={activeShellMat}
                castShadow
                onClick={onMeasureClick}
              >
                <boxGeometry args={[W * 0.96, mm(2.0), D * 0.96]} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* Internal Hardware Assemblies (Mainboard, Heatsink, PSU, Fans, SFP cages) */}
      {showInteriorSubAssemblies && (
        <group>
          {hasCustomParts ? (
            device.parts!.map((part, idx) => {
              const partMat =
                part.kind === 'mainboard'
                  ? mats.pcbDarkGreen
                  : part.kind === 'psu'
                    ? mats.galvanizedSteel
                    : part.kind === 'heatsink' || part.kind === 'sfp-cage'
                      ? mats.brushedAluminium
                      : part.kind === 'linecard'
                        ? mats.slatePowderCoat
                        : part.kind === 'cover'
                          ? activeShellMat
                          : mats.blackAnodized;

              return (
                <group
                  key={part.id}
                  ref={(el) => {
                    partsGroupRefs.current[idx] = el;
                  }}
                  position={[mm(part.position[0]), mm(part.position[1]), mm(part.position[2])]}
                >
                  <mesh material={partMat} castShadow receiveShadow>
                    <boxGeometry args={[mm(part.size[0]), mm(part.size[1]), mm(part.size[2])]} />
                  </mesh>
                </group>
              );
            })
          ) : (
            <group position={[0, -H * 0.25, 0]}>
              {/* Default internal PCB + CPU heatsink + SFP bus */}
              <mesh material={mats.pcbDarkGreen} receiveShadow>
                <boxGeometry args={[W * 0.86, mm(1.6), D * 0.8]} />
              </mesh>
              <mesh position={[0, mm(4), 0]} material={mats.blackAnodized} castShadow>
                <boxGeometry args={[Math.min(W * 0.24, mm(48)), mm(6), Math.min(D * 0.24, mm(48))]} />
              </mesh>
            </group>
          )}
        </group>
      )}
    </group>
  );
}

import * as THREE from 'three';
import type { ReferenceDevice } from '../../data/referenceSchema';
import type { DeviceData, FaceName } from '../../data/schemas';
import { mm } from '../constants';
import type { ChassisShapeProfile } from './types';

export const REF_FACE_NAMES: FaceName[] = ['front', 'rear', 'top', 'bottom', 'left', 'right'];

export const REF_FACE_ROTATION: Record<FaceName, [number, number, number]> = {
  front: [0, 0, 0],
  rear: [0, Math.PI, 0],
  top: [-Math.PI / 2, 0, 0],
  bottom: [Math.PI / 2, 0, 0],
  left: [0, -Math.PI / 2, 0],
  right: [0, Math.PI / 2, 0],
};

export const REF_FACE_NORMAL: Record<FaceName, [number, number, number]> = {
  front: [0, 0, 1],
  rear: [0, 0, -1],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  left: [-1, 0, 0],
  right: [1, 0, 0],
};

export function getRefFaceDimensionsMm(
  face: FaceName,
  dims: { width: number; height: number; depth: number },
): { widthMM: number; heightMM: number } {
  switch (face) {
    case 'front':
    case 'rear':
      return { widthMM: dims.width, heightMM: dims.height };
    case 'top':
    case 'bottom':
      return { widthMM: dims.width, heightMM: dims.depth };
    case 'left':
    case 'right':
      return { widthMM: dims.depth, heightMM: dims.height };
  }
}

/**
 * Converts ReferenceDevice coordinates (origin at face's bottom-left corner,
 * +X right, +Y up when viewing the face perpendicularly) into 3D mm centered at chassis origin.
 */
export function refFaceToCenterMm(
  face: FaceName,
  xFromBottomLeftMm: number,
  yFromBottomLeftMm: number,
  outwardOffsetMm: number,
  dims: { width: number; height: number; depth: number },
): [number, number, number] {
  const halfW = dims.width / 2;
  const halfH = dims.height / 2;
  const halfD = dims.depth / 2;

  switch (face) {
    case 'front':
      return [-halfW + xFromBottomLeftMm, -halfH + yFromBottomLeftMm, halfD + outwardOffsetMm];
    case 'rear':
      return [halfW - xFromBottomLeftMm, -halfH + yFromBottomLeftMm, -halfD - outwardOffsetMm];
    case 'top':
      return [-halfW + xFromBottomLeftMm, halfH + outwardOffsetMm, halfD - yFromBottomLeftMm];
    case 'bottom':
      return [-halfW + xFromBottomLeftMm, -halfH - outwardOffsetMm, -halfD + yFromBottomLeftMm];
    case 'left':
      return [-halfW - outwardOffsetMm, -halfH + yFromBottomLeftMm, -halfD + xFromBottomLeftMm];
    case 'right':
      return [halfW + outwardOffsetMm, -halfH + yFromBottomLeftMm, halfD - xFromBottomLeftMm];
  }
}

export function refFaceToScenePos(
  face: FaceName,
  xFromBottomLeftMm: number,
  yFromBottomLeftMm: number,
  outwardOffsetMm: number,
  dims: { width: number; height: number; depth: number },
): [number, number, number] {
  const [mx, my, mz] = refFaceToCenterMm(
    face,
    xFromBottomLeftMm,
    yFromBottomLeftMm,
    outwardOffsetMm,
    dims,
  );
  return [mm(mx), mm(my), mm(mz)];
}

export function getRefFaceCenterScene(
  face: FaceName,
  outwardOffsetMm: number,
  dims: { width: number; height: number; depth: number },
): [number, number, number] {
  const { widthMM, heightMM } = getRefFaceDimensionsMm(face, dims);
  return refFaceToScenePos(face, widthMM / 2, heightMM / 2, outwardOffsetMm, dims);
}

/**
 * Infers physical chassis style strictly from ReferenceDevice dimensions, form factor, and DeviceData category.
 * Zero device ID hardcoding.
 */
export function deriveChassisShapeProfile(
  reference: ReferenceDevice,
  device?: DeviceData,
): ChassisShapeProfile {
  const dims = reference.dimensionsMM;
  const hasRackEars =
    Boolean(dims.rackUnits && dims.rackUnits >= 1) ||
    reference.faces.front.elements.some((el) => el.kind === 'rack-ear') ||
    device?.formFactor === '1U' ||
    device?.formFactor === '2U' ||
    device?.formFactor === '3U';

  const isDisc =
    device?.shape?.type === 'disc' ||
    (device?.category === 'access-point' &&
      Math.abs(dims.width - dims.depth) <= 4 &&
      dims.width >= 150 &&
      dims.height <= 45 &&
      reference.faces.front.intentionallyEmpty === true);

  const isPlastic =
    isDisc ||
    device?.category === 'onu' ||
    device?.category === 'access-point' ||
    device?.category === 'splitter' ||
    reference.faces.top.elements.some((e) => e.color.toLowerCase().includes('dark slate'));

  if (isDisc) {
    return {
      kind: 'disc-ap',
      cornerRadiusMM: dims.width / 2,
      bevelMM: 0,
      isRack: false,
      isPlastic: true,
      isDisc: true,
    };
  }

  if (hasRackEars) {
    return {
      kind: 'rack',
      cornerRadiusMM: 1.5,
      bevelMM: Math.min(1.0, dims.height * 0.03),
      isRack: true,
      isPlastic: false,
      isDisc: false,
    };
  }

  if (isPlastic) {
    return {
      kind: 'desktop-plastic',
      cornerRadiusMM: Math.min(6, dims.height * 0.22),
      bevelMM: Math.min(1.6, dims.height * 0.06),
      isRack: false,
      isPlastic: true,
      isDisc: false,
    };
  }

  return {
    kind: 'desktop-metal',
    cornerRadiusMM: Math.min(2.4, dims.height * 0.08),
    bevelMM: Math.min(1.1, dims.height * 0.045),
    isRack: false,
    isPlastic: false,
    isDisc: false,
  };
}

export function getPrimaryRefFacingFace(cameraPosition: THREE.Vector3): FaceName {
  const dir = cameraPosition.clone().normalize();
  let bestFace: FaceName = 'front';
  let bestDot = -Infinity;

  for (const face of REF_FACE_NAMES) {
    const [nx, ny, nz] = REF_FACE_NORMAL[face];
    const dot = dir.x * nx + dir.y * ny + dir.z * nz;
    if (dot > bestDot) {
      bestDot = dot;
      bestFace = face;
    }
  }
  return bestFace;
}

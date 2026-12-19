import * as THREE from 'three';
import type { DeviceData, FaceName } from '../../../data/schemas';
import { mm } from '../../constants';

export const FACE_NAMES: FaceName[] = ['front', 'rear', 'top', 'bottom', 'left', 'right'];

export const FACE_LABELS: Record<FaceName, string> = {
  front: 'Front',
  rear: 'Rear',
  top: 'Top',
  bottom: 'Bottom',
  left: 'Left',
  right: 'Right',
};

export const FACE_ROTATION: Record<FaceName, [number, number, number]> = {
  front: [0, 0, 0],
  rear: [0, Math.PI, 0],
  top: [-Math.PI / 2, 0, 0],
  bottom: [Math.PI / 2, 0, 0],
  left: [0, -Math.PI / 2, 0],
  right: [0, Math.PI / 2, 0],
};

export const FACE_NORMAL: Record<FaceName, [number, number, number]> = {
  front: [0, 0, 1],
  rear: [0, 0, -1],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
  left: [-1, 0, 0],
  right: [1, 0, 0],
};

export function getFaceDimensionsMm(
  face: FaceName,
  dims: DeviceData['dimensionsMM'],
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
 * Converts a face's 2D coordinates (x, y in mm from the face's top-left corner,
 * with +x right and +y down when looking perpendicular at that face)
 * into 3D coordinates in millimeters relative to device center.
 */
export function faceToCenterMm(
  face: FaceName,
  xMm: number,
  yMm: number,
  outwardOffsetMm: number,
  dims: DeviceData['dimensionsMM'],
): [number, number, number] {
  const halfW = dims.width / 2;
  const halfH = dims.height / 2;
  const halfD = dims.depth / 2;

  switch (face) {
    case 'front':
      return [-halfW + xMm, halfH - yMm, halfD + outwardOffsetMm];
    case 'rear':
      return [halfW - xMm, halfH - yMm, -halfD - outwardOffsetMm];
    case 'top':
      return [-halfW + xMm, halfH + outwardOffsetMm, -halfD + yMm];
    case 'bottom':
      return [-halfW + xMm, -halfH - outwardOffsetMm, halfD - yMm];
    case 'left':
      return [-halfW - outwardOffsetMm, halfH - yMm, -halfD + xMm];
    case 'right':
      return [halfW + outwardOffsetMm, halfH - yMm, halfD - xMm];
  }
}

export function faceToScenePos(
  face: FaceName,
  xMm: number,
  yMm: number,
  outwardOffsetMm: number,
  dims: DeviceData['dimensionsMM'],
): [number, number, number] {
  const [mx, my, mz] = faceToCenterMm(face, xMm, yMm, outwardOffsetMm, dims);
  return [mm(mx), mm(my), mm(mz)];
}

export function getFaceCenterScene(
  face: FaceName,
  outwardOffsetMm: number,
  dims: DeviceData['dimensionsMM'],
): [number, number, number] {
  const { widthMM, heightMM } = getFaceDimensionsMm(face, dims);
  return faceToScenePos(face, widthMM / 2, heightMM / 2, outwardOffsetMm, dims);
}

/**
 * Determines the face most directly facing the camera.
 */
export function getPrimaryFacingFace(cameraPosition: THREE.Vector3): FaceName {
  const dir = cameraPosition.clone().normalize();
  let bestFace: FaceName = 'front';
  let bestDot = -Infinity;

  for (const face of FACE_NAMES) {
    const [nx, ny, nz] = FACE_NORMAL[face];
    const dot = dir.x * nx + dir.y * ny + dir.z * nz;
    if (dot > bestDot) {
      bestDot = dot;
      bestFace = face;
    }
  }
  return bestFace;
}

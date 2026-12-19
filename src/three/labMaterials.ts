import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { detectSoftwareWebGL } from './glSupport';
import { getPbrMaterialLibrary } from './materials/pbrLibrary';

export interface LabMaterialSet {
  polycarbonateClear: THREE.MeshPhysicalMaterial;
  anisotropicMetal: THREE.MeshPhysicalMaterial;
  springFingerMetal: THREE.MeshPhysicalMaterial;
  goldContact: THREE.MeshStandardMaterial;
  copperWire: THREE.MeshStandardMaterial;
  zirconiaCeramic: THREE.MeshPhysicalMaterial;
  silicaCoreGlass: THREE.MeshPhysicalMaterial;
  pcbSolderMask: THREE.MeshStandardMaterial;
  matteBlackBody: THREE.MeshStandardMaterial;
  glossyBootBlue: THREE.MeshPhysicalMaterial;
  glossyBootGreen: THREE.MeshPhysicalMaterial;
  glossyBootYellow: THREE.MeshPhysicalMaterial;
  glossyBootAqua: THREE.MeshPhysicalMaterial;
  glossyBootOrange: THREE.MeshPhysicalMaterial;
  glossyBootGrey: THREE.MeshPhysicalMaterial;
  glossyBootBlack: THREE.MeshPhysicalMaterial;
  pvcJacketBlue: THREE.MeshStandardMaterial;
  pvcJacketYellow: THREE.MeshStandardMaterial;
  pvcJacketAqua: THREE.MeshStandardMaterial;
  pvcJacketOrange: THREE.MeshStandardMaterial;
  pvcJacketGrey: THREE.MeshStandardMaterial;
  pvcJacketGreen: THREE.MeshStandardMaterial;
  pvcJacketBlack: THREE.MeshStandardMaterial;
  aramidKevlar: THREE.MeshStandardMaterial;
  sectionCapAmber: THREE.MeshStandardMaterial;
  laserBeamCyan: THREE.MeshBasicMaterial;
  laserBeamBlue: THREE.MeshBasicMaterial;
  laserBeamGreen: THREE.MeshBasicMaterial;
  laserBeamAmber: THREE.MeshBasicMaterial;
}

function createFinePvcBumpMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 128);

  let seed = 1337;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < img.data.length; i += 4) {
    const v = 108 + Math.floor(nextRand() * 44);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

function createBrushedAnisoNormal(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, 256, 256);

  let seed = 4242;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < 256; y++) {
    const shade = 114 + Math.floor(Math.sin(y * 1.45) * 9 + (nextRand() - 0.5) * 18);
    ctx.fillStyle = `rgb(128, ${shade}, 255)`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

let cachedPair: { gpu: LabMaterialSet | null; sw: LabMaterialSet | null } = {
  gpu: null,
  sw: null,
};

export function getLabMaterialSet(isSoftwareGl = detectSoftwareWebGL()): LabMaterialSet {
  const key = isSoftwareGl ? 'sw' : 'gpu';
  if (cachedPair[key]) return cachedPair[key]!;

  const base = getPbrMaterialLibrary();
  const pvcBump = createFinePvcBumpMap();
  const anisoNormal = createBrushedAnisoNormal();

  const makeBootMat = (hex: string) =>
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      metalness: 0.04,
      roughness: 0.2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.15,
    });

  const makePvcMat = (hex: string) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(hex),
      metalness: 0.02,
      roughness: 0.62,
      bumpMap: pvcBump,
      bumpScale: 0.0024,
    });

  const set: LabMaterialSet = {
    polycarbonateClear: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#e2f1ff'),
      metalness: 0.0,
      roughness: isSoftwareGl ? 0.14 : 0.07,
      ior: 1.49,
      thickness: isSoftwareGl ? 0 : 0.45,
      transmission: isSoftwareGl ? 0 : 0.88,
      transparent: true,
      opacity: isSoftwareGl ? 0.38 : 0.96,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      attenuationColor: new THREE.Color('#bae6fd'),
      attenuationDistance: 0.8,
      depthWrite: false,
      envMapIntensity: 1.35,
    }),
    anisotropicMetal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#c2ccd6'),
      metalness: 0.94,
      roughness: 0.25,
      anisotropy: 0.82,
      anisotropyRotation: 0.25,
      normalMap: anisoNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      envMapIntensity: 1.35,
    }),
    springFingerMetal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d2dae2'),
      metalness: 0.96,
      roughness: 0.2,
      anisotropy: 0.65,
      envMapIntensity: 1.4,
    }),
    goldContact: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f0c048'),
      metalness: 1.0,
      roughness: 0.25,
      envMapIntensity: 1.45,
    }),
    copperWire: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#cf7936'),
      metalness: 0.98,
      roughness: 0.22,
      envMapIntensity: 1.25,
    }),
    zirconiaCeramic: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#f8fafc'),
      metalness: 0.0,
      roughness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.15,
    }),
    silicaCoreGlass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#a5e1ff'),
      metalness: 0.0,
      roughness: 0.06,
      ior: 1.468,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.36 : 0.86,
      clearcoat: 1.0,
      depthWrite: false,
    }),
    pcbSolderMask: base.pcbDarkGreen,
    matteBlackBody: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1c222b'),
      metalness: 0.06,
      roughness: 0.66,
      bumpMap: pvcBump,
      bumpScale: 0.0018,
    }),
    glossyBootBlue: makeBootMat('#1d6fd6'),
    glossyBootGreen: makeBootMat('#16a34a'),
    glossyBootYellow: makeBootMat('#eab308'),
    glossyBootAqua: makeBootMat('#06b6d4'),
    glossyBootOrange: makeBootMat('#ea580c'),
    glossyBootGrey: makeBootMat('#64748b'),
    glossyBootBlack: makeBootMat('#1e2430'),
    pvcJacketBlue: makePvcMat('#1d6fd6'),
    pvcJacketYellow: makePvcMat('#dfb112'),
    pvcJacketAqua: makePvcMat('#14b8cb'),
    pvcJacketOrange: makePvcMat('#df6b1f'),
    pvcJacketGrey: makePvcMat('#64748b'),
    pvcJacketGreen: makePvcMat('#16a34a'),
    pvcJacketBlack: makePvcMat('#171b22'),
    aramidKevlar: base.aramidYarn,
    sectionCapAmber: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f59e0b'),
      roughness: 0.4,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    laserBeamCyan: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#22d3ee').multiplyScalar(1.35),
      toneMapped: false,
    }),
    laserBeamBlue: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8').multiplyScalar(1.35),
      toneMapped: false,
    }),
    laserBeamGreen: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#34d399').multiplyScalar(1.35),
      toneMapped: false,
    }),
    laserBeamAmber: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fbbf24').multiplyScalar(1.35),
      toneMapped: false,
    }),
  };

  cachedPair[key] = set;
  return set;
}

export function getBootMaterial(set: LabMaterialSet, color = 'blue'): THREE.MeshPhysicalMaterial {
  switch (color) {
    case 'green':
      return set.glossyBootGreen;
    case 'yellow':
      return set.glossyBootYellow;
    case 'aqua':
    case 'cyan':
      return set.glossyBootAqua;
    case 'orange':
      return set.glossyBootOrange;
    case 'grey':
      return set.glossyBootGrey;
    case 'black':
      return set.glossyBootBlack;
    case 'blue':
    default:
      return set.glossyBootBlue;
  }
}

export function getJacketMaterial(set: LabMaterialSet, color = 'blue'): THREE.MeshStandardMaterial {
  switch (color) {
    case 'green':
      return set.pvcJacketGreen;
    case 'yellow':
      return set.pvcJacketYellow;
    case 'aqua':
    case 'cyan':
      return set.pvcJacketAqua;
    case 'orange':
      return set.pvcJacketOrange;
    case 'grey':
      return set.pvcJacketGrey;
    case 'black':
      return set.pvcJacketBlack;
    case 'blue':
    default:
      return set.pvcJacketBlue;
  }
}

/**
 * Clones or returns a base material configured for active Section Cut clipping planes
 * and Zoom-to-Part dimming without mutating shared singleton library materials.
 */
export function useLabPartMaterial<T extends THREE.Material>(
  base: T,
  partKey: string,
  options: {
    clippingPlanes?: THREE.Plane[];
    selectedPartKey?: string | null;
    dimUnselected?: boolean;
    doubleSideOnClip?: boolean;
  },
): T {
  const { clippingPlanes, selectedPartKey, dimUnselected, doubleSideOnClip = true } = options;
  const hasClip = Boolean(clippingPlanes && clippingPlanes.length > 0);
  const isDimmed = Boolean(dimUnselected && selectedPartKey && selectedPartKey !== partKey);

  const derived = useMemo(() => {
    if (!hasClip && !isDimmed) return base;
    const clone = base.clone();
    if (hasClip && clippingPlanes) {
      clone.clippingPlanes = clippingPlanes;
      clone.clipShadows = true;
      if (doubleSideOnClip) {
        clone.side = THREE.DoubleSide;
      }
    }
    if (isDimmed) {
      clone.transparent = true;
      clone.opacity = Math.min(clone.opacity || 1, 0.24);
      clone.depthWrite = false;
    }
    clone.needsUpdate = true;
    return clone as T;
  }, [base, clippingPlanes, doubleSideOnClip, hasClip, isDimmed]);

  useEffect(() => {
    return () => {
      if (derived !== base) {
        derived.dispose();
      }
    };
  }, [base, derived]);

  return derived;
}

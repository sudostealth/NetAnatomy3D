import * as THREE from 'three';

export interface PbrMaterialLibrary {
  brushedAluminium: THREE.MeshPhysicalMaterial;
  blackAnodized: THREE.MeshPhysicalMaterial;
  absPlasticMatte: THREE.MeshStandardMaterial;
  absPlasticGlossy: THREE.MeshPhysicalMaterial;
  goldPlatedContact: THREE.MeshStandardMaterial;
  zirconiaFerruleWhite: THREE.MeshPhysicalMaterial;
  cableJacketBlue: THREE.MeshStandardMaterial;
  cableJacketGreen: THREE.MeshStandardMaterial;
  cableJacketYellow: THREE.MeshStandardMaterial;
  cableJacketAqua: THREE.MeshStandardMaterial;
  cableJacketOrange: THREE.MeshStandardMaterial;
  cableJacketGrey: THREE.MeshStandardMaterial;
  cableJacketBlack: THREE.MeshStandardMaterial;
  rubberBoot: THREE.MeshStandardMaterial;
  pcbDarkGreen: THREE.MeshStandardMaterial;
  scGreenHousing: THREE.MeshStandardMaterial;
  lcBlueHousing: THREE.MeshStandardMaterial;
  fallbackGhostChassis: THREE.MeshStandardMaterial;
  clearPolycarbonate: THREE.MeshPhysicalMaterial;
  copperConductor: THREE.MeshStandardMaterial;
  silicaGlass: THREE.MeshPhysicalMaterial;
  aramidYarn: THREE.MeshStandardMaterial;
  nickelPlated: THREE.MeshStandardMaterial;
  slatePowderCoat: THREE.MeshStandardMaterial;
  whiteAbsMatte: THREE.MeshStandardMaterial;
  darkAbsMatte: THREE.MeshStandardMaterial;
  whitePolycarbonate: THREE.MeshPhysicalMaterial;
  galvanizedSteel: THREE.MeshStandardMaterial;
  sheetMetalBlack: THREE.MeshStandardMaterial;
  cavityDark: THREE.MeshStandardMaterial;
  brassTerminal: THREE.MeshStandardMaterial;
  laserPulseCyan: THREE.MeshBasicMaterial;
  laserPulseRed: THREE.MeshBasicMaterial;
}

function createBrushedNormalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const shade = 118 + Math.floor(Math.sin(y * 1.7) * 8 + (Math.random() - 0.5) * 16);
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

function createMicroGrainNormalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(128, 128);

  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = 122 + Math.floor(Math.random() * 12);
    img.data[i + 1] = 122 + Math.floor(Math.random() * 12);
    img.data[i + 2] = 255;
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

function createJacketTexture(hexBase: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hexBase;
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let i = 0; i < 64; i += 4) {
    ctx.fillRect(0, i, 64, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createLabelStickerTexture(
  title: string,
  subtitle: string,
  specsLine: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#bcc2c9';
  ctx.fillRect(0, 0, 512, 192);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 42);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('NETANATOMY MSA OPTIC', 16, 28);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(title, 16, 84);

  ctx.fillStyle = '#334155';
  ctx.font = '20px monospace';
  ctx.fillText(subtitle, 16, 120);

  ctx.fillStyle = '#475569';
  ctx.font = '18px monospace';
  ctx.fillText(specsLine, 16, 156);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 508, 188);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let cachedLibrary: PbrMaterialLibrary | null = null;

export function getPbrMaterialLibrary(): PbrMaterialLibrary {
  if (cachedLibrary) return cachedLibrary;

  const brushedNormal = createBrushedNormalTexture();
  const microGrainNormal = createMicroGrainNormalTexture();

  cachedLibrary = {
    brushedAluminium: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#95a0ac'),
      metalness: 0.94,
      roughness: 0.34,
      anisotropy: 0.65,
      normalMap: brushedNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      envMapIntensity: 0.85,
    }),
    blackAnodized: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#1d232c'),
      metalness: 0.88,
      roughness: 0.38,
      clearcoat: 0.12,
      clearcoatRoughness: 0.45,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      envMapIntensity: 0.85,
    }),
    absPlasticMatte: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#272d37'),
      metalness: 0.02,
      roughness: 0.72,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.1, 0.1),
      envMapIntensity: 0.55,
    }),
    absPlasticGlossy: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#14181f'),
      metalness: 0.02,
      roughness: 0.24,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.7,
    }),
    goldPlatedContact: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d4a644'),
      metalness: 0.98,
      roughness: 0.22,
      envMapIntensity: 0.95,
    }),
    zirconiaFerruleWhite: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#c8cdd4'),
      metalness: 0.0,
      roughness: 0.22,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.6,
    }),
    cableJacketBlue: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#1d6fd6'),
      metalness: 0.02,
      roughness: 0.48,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    cableJacketGreen: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#1a9c5b'),
      metalness: 0.02,
      roughness: 0.46,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    cableJacketYellow: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#e2b617'),
      metalness: 0.02,
      roughness: 0.46,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    cableJacketAqua: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#1cb8cc'),
      metalness: 0.02,
      roughness: 0.46,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    cableJacketOrange: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#e06c1f'),
      metalness: 0.02,
      roughness: 0.48,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    cableJacketGrey: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#6b7280'),
      metalness: 0.02,
      roughness: 0.52,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    cableJacketBlack: new THREE.MeshStandardMaterial({
      map: createJacketTexture('#16191f'),
      metalness: 0.02,
      roughness: 0.56,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
    }),
    rubberBoot: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#14171c'),
      metalness: 0.0,
      roughness: 0.88,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.2, 0.2),
    }),
    pcbDarkGreen: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#0c3b28'),
      metalness: 0.2,
      roughness: 0.45,
    }),
    scGreenHousing: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#199b56'),
      metalness: 0.05,
      roughness: 0.36,
    }),
    lcBlueHousing: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1e6bd6'),
      metalness: 0.05,
      roughness: 0.36,
    }),
    fallbackGhostChassis: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2a3545'),
      metalness: 0.35,
      roughness: 0.55,
    }),
    clearPolycarbonate: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#d9ecff'),
      metalness: 0.0,
      roughness: 0.12,
      transparent: true,
      opacity: 0.42,
      clearcoat: 0.9,
      depthWrite: false,
    }),
    copperConductor: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#c87533'),
      metalness: 0.96,
      roughness: 0.22,
    }),
    silicaGlass: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#9bd8ff'),
      metalness: 0.0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.38,
      clearcoat: 1.0,
      depthWrite: false,
    }),
    aramidYarn: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e3b23c'),
      metalness: 0.05,
      roughness: 0.78,
    }),
    nickelPlated: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#a4aeb8'),
      metalness: 0.96,
      roughness: 0.28,
      envMapIntensity: 0.88,
    }),
    slatePowderCoat: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#343c47'),
      metalness: 0.48,
      roughness: 0.58,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      envMapIntensity: 0.65,
    }),
    whiteAbsMatte: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#b0b6be'),
      metalness: 0.0,
      roughness: 0.68,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      envMapIntensity: 0.5,
    }),
    darkAbsMatte: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#1f252e'),
      metalness: 0.02,
      roughness: 0.7,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.1, 0.1),
      envMapIntensity: 0.5,
    }),
    whitePolycarbonate: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#b8bcc2'),
      metalness: 0.0,
      roughness: 0.52,
      clearcoat: 0.18,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.55,
    }),
    galvanizedSteel: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#6f7985'),
      metalness: 0.88,
      roughness: 0.38,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.12, 0.12),
      envMapIntensity: 0.75,
    }),
    sheetMetalBlack: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#171b21'),
      metalness: 0.76,
      roughness: 0.48,
      normalMap: microGrainNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      envMapIntensity: 0.65,
    }),
    cavityDark: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#090c11'),
      metalness: 0.1,
      roughness: 0.85,
    }),
    brassTerminal: new THREE.MeshStandardMaterial({
      color: new THREE.Color('#d2a23b'),
      metalness: 0.92,
      roughness: 0.24,
    }),
    laserPulseCyan: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      toneMapped: false,
    }),
    laserPulseRed: new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ef4444'),
      toneMapped: false,
    }),
  };

  return cachedLibrary;
}

export function getFinishMaterial(
  finish:
    | 'brushedAluminium'
    | 'blackAnodized'
    | 'slatePowderCoat'
    | 'whiteAbsMatte'
    | 'darkAbsMatte'
    | 'whitePolycarbonate'
    | 'galvanizedSteel'
    | 'clearPolycarbonate'
    | 'sheetMetalBlack',
): THREE.Material {
  const lib = getPbrMaterialLibrary();
  return lib[finish] ?? lib.brushedAluminium;
}

const ledMaterialCache = new Map<string, THREE.MeshStandardMaterial>();

export function getLedMaterial(
  color: 'green' | 'amber' | 'red' | 'blue' | 'cyan' | 'white',
  active: boolean,
): THREE.MeshStandardMaterial {
  const key = `${color}:${active ? 'on' : 'off'}`;
  const existing = ledMaterialCache.get(key);
  if (existing) return existing;

  const palette: Record<typeof color, string> = {
    green: '#22e568',
    amber: '#f5a623',
    red: '#ef4444',
    blue: '#38bdf8',
    cyan: '#06b6d4',
    white: '#f8fafc',
  };

  const hex = palette[color];
  const mat = new THREE.MeshStandardMaterial({
    color: active ? new THREE.Color(hex) : new THREE.Color('#181d24'),
    emissive: active ? new THREE.Color(hex) : new THREE.Color('#000000'),
    emissiveIntensity: active ? 1.55 : 0,
    roughness: 0.24,
    metalness: 0.06,
    toneMapped: true,
  });

  ledMaterialCache.set(key, mat);
  return mat;
}

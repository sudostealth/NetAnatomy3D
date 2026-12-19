import * as THREE from 'three';
import type { DeviceData } from '../data/schemas';
import { detectSoftwareWebGL } from './glSupport';

const THUMB_WIDTH = 360;
const THUMB_HEIGHT = 180;

const thumbnailCache = new Map<string, string>();
const pendingQueue: Array<{
  device: DeviceData;
  resolve: (url: string) => void;
}> = [];
let isProcessing = false;

let sharedRenderer: THREE.WebGLRenderer | null = null;
let sharedScene: THREE.Scene | null = null;
let sharedCamera: THREE.PerspectiveCamera | null = null;

function categoryAccentHex(category: DeviceData['category']): string {
  switch (category) {
    case 'olt':
    case 'onu':
      return '#10b981';
    case 'splitter':
    case 'media-converter':
      return '#8b5cf6';
    case 'access-point':
      return '#f59e0b';
    default:
      return '#22d3ee';
  }
}

function buildFallbackSvgDataUrl(device: DeviceData): string {
  const accent = categoryAccentHex(device.category);
  const isLightBody =
    device.category === 'onu' ||
    device.category === 'access-point' ||
    device.brand === 'mikrotik';
  const isAp = device.category === 'access-point';
  const isRack = device.formFactor === '1U' || device.formFactor === '2U';

  const topFill = isLightBody ? '#334155' : '#1e293b';
  const frontFill = isLightBody ? '#1e293b' : '#111827';
  const sideFill = isLightBody ? '#0f172a' : '#0b101b';
  const stroke = isLightBody ? '#64748b' : '#334155';

  let chassisMarkup = '';

  if (isAp) {
    // Saucer / ceiling-mount AP isometric ellipse
    chassisMarkup = `
      <ellipse cx="180" cy="118" rx="82" ry="26" fill="rgba(0,0,0,0.45)" />
      <ellipse cx="180" cy="100" rx="84" ry="26" fill="#1e293b" stroke="${stroke}" stroke-width="1.2" />
      <ellipse cx="180" cy="88" rx="84" ry="26" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1" />
      <ellipse cx="180" cy="88" rx="34" ry="10.5" fill="none" stroke="${accent}" stroke-width="2.4" opacity="0.95" />
      <ellipse cx="180" cy="88" rx="34" ry="10.5" fill="none" stroke="${accent}" stroke-width="6" opacity="0.18" />
    `;
  } else {
    // Perspective 3D chassis (rackmount 1U/2U, OLT, desktop ONU, splitter, media converter)
    const rawW = Math.max(116, Math.min(238, device.dimensionsMM.width * 0.56));
    const rawH = isRack
      ? Math.max(30, Math.min(54, device.dimensionsMM.height * 0.78))
      : Math.max(34, Math.min(60, device.dimensionsMM.height * 1.15));
    const cx = 180;
    const cy = 96;
    const x0 = cx - rawW / 2;
    const y0 = cy - rawH / 2 + 12;
    const x1 = x0 + rawW;
    const y1 = y0 + rawH;
    const skewX = isRack ? 26 : 30;
    const skewY = isRack ? -24 : -26;

    // Ground shadow polygon
    const shadow = `<polygon points="${(x0 - 8).toFixed(1)},${(y1 + 6).toFixed(1)} ${(x1 + 10).toFixed(1)},${(y1 + 6).toFixed(1)} ${(x1 + skewX + 12).toFixed(1)},${(y1 + skewY + 12).toFixed(1)} ${(x0 + skewX - 6).toFixed(1)},${(y1 + skewY + 12).toFixed(1)}" fill="rgba(0,0,0,0.48)" />`;

    // Rack ears
    const ears = isRack
      ? `
        <rect x="${(x0 - 11).toFixed(1)}" y="${(y0 + 1).toFixed(1)}" width="11" height="${(rawH - 2).toFixed(1)}" rx="1.5" fill="#1e293b" stroke="${stroke}" stroke-width="1"/>
        <rect x="${x1.toFixed(1)}" y="${(y0 + 1).toFixed(1)}" width="11" height="${(rawH - 2).toFixed(1)}" rx="1.5" fill="#1e293b" stroke="${stroke}" stroke-width="1"/>
        <circle cx="${(x0 - 5.5).toFixed(1)}" cy="${(y0 + 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
        <circle cx="${(x0 - 5.5).toFixed(1)}" cy="${(y1 - 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
        <circle cx="${(x1 + 5.5).toFixed(1)}" cy="${(y0 + 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
        <circle cx="${(x1 + 5.5).toFixed(1)}" cy="${(y1 - 8).toFixed(1)}" r="1.6" fill="#0B0F17"/>
      `
      : '';

    // Top face & side face
    const topFace = `<polygon points="${x0.toFixed(1)},${y0.toFixed(1)} ${x1.toFixed(1)},${y0.toFixed(1)} ${(x1 + skewX).toFixed(1)},${(y0 + skewY).toFixed(1)} ${(x0 + skewX).toFixed(1)},${(y0 + skewY).toFixed(1)}" fill="${topFill}" stroke="${stroke}" stroke-width="1"/>`;
    const sideFace = `<polygon points="${x1.toFixed(1)},${y0.toFixed(1)} ${(x1 + skewX).toFixed(1)},${(y0 + skewY).toFixed(1)} ${(x1 + skewX).toFixed(1)},${(y1 + skewY).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}" fill="${sideFill}" stroke="${stroke}" stroke-width="1"/>`;
    const frontFace = `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${rawW.toFixed(1)}" height="${rawH.toFixed(1)}" rx="2.5" fill="${frontFill}" stroke="${stroke}" stroke-width="1.2"/>`;

    // Subtle vent lines on top face
    const vents = Array.from({ length: 6 }, (_, i) => {
      const t = 0.2 + i * 0.1;
      const vx0 = x0 + 20 + t * skewX;
      const vx1 = x1 - 24 + t * skewX;
      const vy = y0 + t * skewY;
      return `<line x1="${vx0.toFixed(1)}" y1="${vy.toFixed(1)}" x2="${vx1.toFixed(1)}" y2="${vy.toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`;
    }).join('');

    // Accent strip along front top edge
    const accentBar = `<rect x="${(x0 + 1).toFixed(1)}" y="${(y0 + 1).toFixed(1)}" width="${(rawW - 2).toFixed(1)}" height="2.4" fill="${accent}" opacity="0.88"/>`;

    // Ports along front faceplate
    const totalCount = Math.max(2, device.ports.length + device.slots.length);
    const drawCount = Math.min(14, totalCount);
    const padX = 16;
    const usableW = rawW - padX * 2 - 14;
    const step = usableW / Math.max(1, drawCount);
    const portW = Math.max(5.5, Math.min(11, step * 0.68));
    const portH = Math.max(7, Math.min(13, rawH * 0.36));
    const portY = y0 + (rawH - portH) / 2 + 2;

    const portsMarkup = Array.from({ length: drawCount }, (_, idx) => {
      const px = x0 + padX + 12 + idx * step;
      const isFiber = idx < device.slots.length || device.category === 'olt' || device.category === 'splitter';
      const portStroke = isFiber ? accent : '#475569';
      return `<rect x="${px.toFixed(1)}" y="${portY.toFixed(1)}" width="${portW.toFixed(1)}" height="${portH.toFixed(1)}" rx="1" fill="#070b14" stroke="${portStroke}" stroke-width="0.9"/>`;
    }).join('');

    // Status LED dots on left of faceplate
    const leds = `
      <circle cx="${(x0 + 9).toFixed(1)}" cy="${(y0 + rawH * 0.38).toFixed(1)}" r="1.7" fill="#34D399"/>
      <circle cx="${(x0 + 9).toFixed(1)}" cy="${(y0 + rawH * 0.62).toFixed(1)}" r="1.7" fill="${accent}"/>
    `;

    chassisMarkup = `${shadow}${ears}${topFace}${vents}${sideFace}${frontFace}${accentBar}${leds}${portsMarkup}`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${THUMB_WIDTH}" height="${THUMB_HEIGHT}" viewBox="0 0 ${THUMB_WIDTH} ${THUMB_HEIGHT}">
    <defs>
      <radialGradient id="glow" cx="50%" cy="46%" r="54%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.16"/>
        <stop offset="65%" stop-color="#172033" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#0B0F17" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0D1422"/>
        <stop offset="100%" stop-color="#090D16"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <rect width="100%" height="100%" fill="url(#glow)"/>
    <g stroke="rgba(148,163,184,0.08)" stroke-width="1">
      <line x1="0" y1="142" x2="${THUMB_WIDTH}" y2="142"/>
      <line x1="0" y1="162" x2="${THUMB_WIDTH}" y2="162"/>
      <line x1="60" y1="126" x2="0" y2="180"/>
      <line x1="120" y1="126" x2="80" y2="180"/>
      <line x1="180" y1="126" x2="180" y2="180"/>
      <line x1="240" y1="126" x2="280" y2="180"/>
      <line x1="300" y1="126" x2="${THUMB_WIDTH}" y2="180"/>
    </g>
    ${chassisMarkup}
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function ensureOffscreenContext() {
  if (sharedRenderer && sharedScene && sharedCamera) {
    return true;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = THUMB_WIDTH;
    canvas.height = THUMB_HEIGHT;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'low-power',
    });
    renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#080d1a');

    const ambient = new THREE.AmbientLight('#cbd5e1', 1.15);
    const key = new THREE.DirectionalLight('#ffffff', 1.9);
    key.position.set(2.5, 3.2, 4);
    const rim = new THREE.PointLight('#22d3ee', 1.5);
    rim.position.set(-2.5, 1.4, 2.2);
    scene.add(ambient, key, rim);

    const camera = new THREE.PerspectiveCamera(34, THUMB_WIDTH / THUMB_HEIGHT, 0.05, 40);

    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    return true;
  } catch {
    return false;
  }
}

function renderDeviceIntoOffscreen(device: DeviceData): string {
  if (!sharedRenderer || !sharedScene || !sharedCamera) {
    return buildFallbackSvgDataUrl(device);
  }

  const group = new THREE.Group();
  const scale = 0.004;
  const w = Math.max(0.28, device.dimensionsMM.width * scale);
  const h = Math.max(0.11, device.dimensionsMM.height * scale);
  const d = Math.max(0.22, device.dimensionsMM.depth * scale);

  const isLightBody =
    device.category === 'onu' ||
    device.category === 'access-point' ||
    device.brand === 'mikrotik';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isLightBody ? '#e2e8f0' : '#1b263b',
    metalness: isLightBody ? 0.15 : 0.65,
    roughness: isLightBody ? 0.4 : 0.35,
  });

  const accentHex = categoryAccentHex(device.category);
  const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const portMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    metalness: 0.4,
    roughness: 0.5,
  });

  const geometries: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const bodyMesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), bodyMat);
  group.add(bodyMesh);

  // Accent strip along front top
  const trimMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(w * 0.96, Math.max(0.014, h * 0.1), 0.01)),
    accentMat,
  );
  trimMesh.position.set(0, h * 0.44, d * 0.5 + 0.004);
  group.add(trimMesh);

  // Rack ears for 1U/2U chassis
  if (device.formFactor === '1U' || device.formFactor === '2U') {
    const earMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      metalness: 0.75,
      roughness: 0.3,
    });
    const earGeom = track(new THREE.BoxGeometry(0.07, h * 0.92, 0.018));
    const leftEar = new THREE.Mesh(earGeom, earMat);
    leftEar.position.set(-w * 0.5 - 0.035, 0, d * 0.44);
    const rightEar = new THREE.Mesh(earGeom, earMat);
    rightEar.position.set(w * 0.5 + 0.035, 0, d * 0.44);
    group.add(leftEar, rightEar);
  }

  // Front port blocks
  const count = Math.min(12, Math.max(2, device.ports.length + device.slots.length));
  const span = w * 0.78;
  const portW = Math.min(0.055, (span / count) * 0.72);
  const portH = Math.min(0.055, h * 0.44);
  const portGeom = track(new THREE.BoxGeometry(portW, portH, 0.018));

  for (let i = 0; i < count; i += 1) {
    const px = -span * 0.5 + (i + 0.5) * (span / count);
    const portMesh = new THREE.Mesh(portGeom, portMat);
    portMesh.position.set(px, -h * 0.06, d * 0.5 + 0.005);
    group.add(portMesh);
  }

  // Ground subtle grid plane under miniature chassis
  const grid = new THREE.GridHelper(3.4, 14, '#1e3a5f', '#0f172a');
  grid.position.y = -h * 0.55;
  group.add(grid);

  sharedScene.add(group);

  const maxDim = Math.max(w, h, d);
  const dist = maxDim * 1.48;
  sharedCamera.position.set(dist * 0.55, dist * 0.38, dist * 1.05);
  sharedCamera.lookAt(0, 0, 0);

  sharedRenderer.render(sharedScene, sharedCamera);
  const dataUrl = sharedRenderer.domElement.toDataURL('image/png');

  sharedScene.remove(group);
  for (const g of geometries) g.dispose();
  bodyMat.dispose();
  accentMat.dispose();
  portMat.dispose();

  return dataUrl;
}

function drainQueue() {
  if (isProcessing) return;
  if (pendingQueue.length === 0) return;

  isProcessing = true;
  if (detectSoftwareWebGL() || !ensureOffscreenContext()) {
    while (pendingQueue.length > 0) {
      const next = pendingQueue.shift();
      if (!next) break;
      const cached = thumbnailCache.get(next.device.id);
      if (cached) {
        next.resolve(cached);
      } else {
        const svgUrl = buildFallbackSvgDataUrl(next.device);
        thumbnailCache.set(next.device.id, svgUrl);
        next.resolve(svgUrl);
      }
    }
    isProcessing = false;
    return;
  }

  const next = pendingQueue.shift();
  if (!next) {
    isProcessing = false;
    return;
  }

  requestAnimationFrame(() => {
    const cached = thumbnailCache.get(next.device.id);
    if (cached) {
      next.resolve(cached);
    } else {
      const url = renderDeviceIntoOffscreen(next.device);
      thumbnailCache.set(next.device.id, url);
      next.resolve(url);
    }
    isProcessing = false;
    if (pendingQueue.length > 0) {
      drainQueue();
    }
  });
}

export function getCachedDeviceThumbnail(deviceId: string): string | undefined {
  return thumbnailCache.get(deviceId);
}

export function requestDeviceThumbnail(device: DeviceData): Promise<string> {
  const cached = thumbnailCache.get(device.id);
  if (cached) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve) => {
    pendingQueue.push({ device, resolve });
    drainQueue();
  });
}

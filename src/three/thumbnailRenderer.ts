import * as THREE from 'three';
import type { DeviceData } from '../data/schemas';
import { detectSoftwareWebGL } from './glSupport';
import { buildDeviceThumbnailDataUrl } from './thumbnailSvg';

const THUMB_WIDTH = 360;
const THUMB_HEIGHT = 180;

const thumbnailCache = new Map<string, string>();
const pendingQueue: Array<{
  device: DeviceData;
  theme: 'dark' | 'light';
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
      return '#64748b';
    case 'media-converter':
      return '#38bdf8';
    case 'access-point':
      return '#f59e0b';
    default:
      return '#22d3ee';
  }
}

function cacheKey(deviceId: string, theme: 'dark' | 'light'): string {
  return `${deviceId}:${theme}`;
}

function buildFallbackSvgDataUrl(device: DeviceData, theme: 'dark' | 'light'): string {
  return buildDeviceThumbnailDataUrl(device, theme);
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

function renderDeviceIntoOffscreen(device: DeviceData, theme: 'dark' | 'light'): string {
  if (!sharedRenderer || !sharedScene || !sharedCamera) {
    return buildFallbackSvgDataUrl(device, theme);
  }
  sharedScene.background = new THREE.Color(theme === 'light' ? '#DCE2EB' : '#080d1a');

  const group = new THREE.Group();
  const scale = 0.004;
  const w = Math.max(0.28, device.dimensionsMM.width * scale);
  const h = Math.max(0.11, device.dimensionsMM.height * scale);
  const d = Math.max(0.22, device.dimensionsMM.depth * scale);

  const isLightBody =
    device.category === 'onu' ||
    device.category === 'access-point' ||
    device.brand === 'mikrotik';
  const isSheetMetal = device.faces?.front?.material?.finish === 'sheetMetalBlack';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: isSheetMetal ? '#171b21' : isLightBody ? '#e2e8f0' : '#1b263b',
    metalness: isSheetMetal ? 0.76 : isLightBody ? 0.15 : 0.65,
    roughness: isSheetMetal ? 0.48 : isLightBody ? 0.4 : 0.35,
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
  const grid = new THREE.GridHelper(
    3.4,
    14,
    theme === 'light' ? '#8A99AE' : '#1e3a5f',
    theme === 'light' ? '#BCC7D6' : '#0f172a',
  );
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
      const key = cacheKey(next.device.id, next.theme);
      const cached = thumbnailCache.get(key);
      if (cached) {
        next.resolve(cached);
      } else {
        const svgUrl = buildFallbackSvgDataUrl(next.device, next.theme);
        thumbnailCache.set(key, svgUrl);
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
    const key = cacheKey(next.device.id, next.theme);
    const cached = thumbnailCache.get(key);
    if (cached) {
      next.resolve(cached);
    } else {
      const url = renderDeviceIntoOffscreen(next.device, next.theme);
      thumbnailCache.set(key, url);
      next.resolve(url);
    }
    isProcessing = false;
    if (pendingQueue.length > 0) {
      drainQueue();
    }
  });
}

export function getCachedDeviceThumbnail(
  deviceId: string,
  theme: 'dark' | 'light' = 'dark',
): string | undefined {
  return thumbnailCache.get(cacheKey(deviceId, theme));
}

export function requestDeviceThumbnail(
  device: DeviceData,
  theme: 'dark' | 'light' = 'dark',
): Promise<string> {
  const key = cacheKey(device.id, theme);
  const cached = thumbnailCache.get(key);
  if (cached) {
    return Promise.resolve(cached);
  }

  return new Promise((resolve) => {
    pendingQueue.push({ device, theme, resolve });
    drainQueue();
  });
}

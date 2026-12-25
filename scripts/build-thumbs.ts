import fs from 'node:fs';
import path from 'node:path';
import type { DeviceData } from '../src/data/schemas';
import { buildDeviceThumbnailSvg } from '../src/three/thumbnailSvg';

const DEVICES_DIR = path.resolve(process.cwd(), 'src/data/devices');
const OUT_DIR = path.resolve(process.cwd(), 'public/thumbs');

fs.mkdirSync(OUT_DIR, { recursive: true });

const files = fs
  .readdirSync(DEVICES_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort();

let count = 0;
for (const file of files) {
  const fullPath = path.join(DEVICES_DIR, file);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const list: DeviceData[] = Array.isArray(raw) ? raw : raw?.id ? [raw] : [];
  for (const device of list) {
    if (!device?.id) continue;
    fs.writeFileSync(
      path.join(OUT_DIR, `${device.id}-360.svg`),
      buildDeviceThumbnailSvg(device, 360, 180, 'dark'),
      'utf8',
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${device.id}-720.svg`),
      buildDeviceThumbnailSvg(device, 720, 360, 'dark'),
      'utf8',
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${device.id}-360-light.svg`),
      buildDeviceThumbnailSvg(device, 360, 180, 'light'),
      'utf8',
    );
    fs.writeFileSync(
      path.join(OUT_DIR, `${device.id}-720-light.svg`),
      buildDeviceThumbnailSvg(device, 720, 360, 'light'),
      'utf8',
    );
    count += 1;
  }
}

console.log(`build:thumbs OK — generated ${count * 4} thumbnails (${count} devices × 360/720 × dark/light) in public/thumbs/`);

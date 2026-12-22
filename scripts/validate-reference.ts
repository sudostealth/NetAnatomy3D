import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { DeviceSchema, type FaceName } from '../src/data/schemas';
import { ReferenceDeviceSchema, type ReferenceDevice } from '../src/data/referenceSchema';

const DATA_ROOT = path.resolve(process.cwd(), 'src/data');
const DEVICES_DIR = path.join(DATA_ROOT, 'devices');
const REFERENCE_DIR = path.join(DATA_ROOT, 'reference');

const FACE_ORDER: FaceName[] = ['front', 'rear', 'left', 'right', 'top', 'bottom'];

function loadAllDevices() {
  const files = fs
    .readdirSync(DEVICES_DIR)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const devices = [];
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(DEVICES_DIR, file), 'utf-8'));
    const arr = Array.isArray(raw) ? raw : [raw];
    devices.push(...z.array(DeviceSchema).parse(arr));
  }
  return devices;
}

function expectedFaceDims(
  face: FaceName,
  dims: { width: number; height: number; depth: number },
): [number, number] {
  if (face === 'front' || face === 'rear') return [dims.width, dims.height];
  if (face === 'left' || face === 'right') return [dims.depth, dims.height];
  return [dims.width, dims.depth];
}

function main() {
  const devices = loadAllDevices();
  if (!fs.existsSync(REFERENCE_DIR)) {
    throw new Error(`Missing reference directory: ${REFERENCE_DIR}`);
  }

  const refFiles = new Set(
    fs
      .readdirSync(REFERENCE_DIR)
      .filter((f) => f.endsWith('.json') && !f.endsWith('.parts.json'))
      .map((f) => f.replace(/\.json$/, '')),
  );

  const missingIds: string[] = [];
  let totalFaces = 0;
  let verifiedFaces = 0;
  let partialFaces = 0;
  let missingFaces = 0;
  let totalElements = 0;
  let verifiedDevices = 0;

  for (const dev of devices) {
    if (!refFiles.has(dev.id)) {
      missingIds.push(dev.id);
      continue;
    }

    const rawRef = JSON.parse(
      fs.readFileSync(path.join(REFERENCE_DIR, `${dev.id}.json`), 'utf-8'),
    );
    const parsed: ReferenceDevice = ReferenceDeviceSchema.parse(rawRef);

    if (parsed.deviceId !== dev.id) {
      throw new Error(`Reference file ${dev.id}.json has mismatched deviceId "${parsed.deviceId}"`);
    }
    if (parsed.verified) verifiedDevices++;

    for (const face of FACE_ORDER) {
      totalFaces++;
      const f = parsed.faces[face];
      const [expW, expH] = expectedFaceDims(face, parsed.dimensionsMM);
      if (Math.abs(f.widthMM - expW) > 1.0 || Math.abs(f.heightMM - expH) > 1.0) {
        throw new Error(
          `${dev.id}.${face}: expected dimensions ${expW}x${expH} mm, got ${f.widthMM}x${f.heightMM} mm`,
        );
      }

      if (f.coverageStatus === 'verified') verifiedFaces++;
      else if (f.coverageStatus === 'partial') partialFaces++;
      else missingFaces++;

      const seenIds = new Set<string>();
      for (const el of f.elements) {
        totalElements++;
        if (seenIds.has(el.id)) {
          throw new Error(`${dev.id}.${face}: duplicate element id "${el.id}"`);
        }
        seenIds.add(el.id);

        if (el.position.y < -15 || el.position.y > f.heightMM + 15) {
          throw new Error(
            `${dev.id}.${face}.${el.id}: Y=${el.position.y} out of face height [0..${f.heightMM}]`,
          );
        }
      }
    }

    refFiles.delete(dev.id);
  }

  if (missingIds.length > 0) {
    throw new Error(`Missing reference JSON files for ${missingIds.length} device(s): ${missingIds.join(', ')}`);
  }

  if (refFiles.size > 0) {
    throw new Error(`Orphan reference JSON file(s) with no matching device: ${[...refFiles].join(', ')}`);
  }

  console.log(
    `[validate:reference] OK — ${devices.length} devices (${verifiedDevices} fully verified, ${devices.length - verifiedDevices} unverified/partial), ${totalFaces} faces (verified=${verifiedFaces}, partial=${partialFaces}, missing=${missingFaces}), ${totalElements} elements validated with Zod.`,
  );
}

main();

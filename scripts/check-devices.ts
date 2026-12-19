import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { DeviceSchema, type FaceName } from '../src/data/schemas';

const DEVICES_DIR = path.resolve(process.cwd(), 'src/data/devices');
const FACE_NAMES: FaceName[] = ['front', 'rear', 'top', 'bottom', 'left', 'right'];

function expectedFaceDims(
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

function main() {
  const files = fs.readdirSync(DEVICES_DIR).filter((f) => f.endsWith('.json'));
  const errors: string[] = [];
  let deviceCount = 0;

  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(DEVICES_DIR, file), 'utf-8'));
    const list = Array.isArray(raw) ? raw : [raw];
    const parsed = z.array(DeviceSchema).parse(list);

    for (const dev of parsed) {
      deviceCount += 1;
      if (!dev.faces) {
        errors.push(`[${dev.id}] Missing "faces" 6-face specification.`);
        continue;
      }

      const matchedTargetIds = new Set<string>();

      for (const face of FACE_NAMES) {
        const faceData = dev.faces[face];
        const expected = expectedFaceDims(face, dev.dimensionsMM);

        if (
          Math.abs(faceData.widthMM - expected.widthMM) > 0.6 ||
          Math.abs(faceData.heightMM - expected.heightMM) > 0.6
        ) {
          errors.push(
            `[${dev.id}.${face}] Face dims ${faceData.widthMM}×${faceData.heightMM} mm do not match dimensionsMM (${expected.widthMM}×${expected.heightMM} mm).`,
          );
        }

        if (faceData.elements.length === 0 && faceData.intentionallyEmpty !== true) {
          errors.push(
            `[${dev.id}.${face}] Face has 0 elements without intentionallyEmpty: true.`,
          );
        }

        for (const el of faceData.elements) {
          const allowOutOfBoundsX = el.kind === 'rackEar';
          if (
            (!allowOutOfBoundsX && (el.x < -1 || el.x > faceData.widthMM + 1)) ||
            el.y < -1 ||
            el.y > faceData.heightMM + 1
          ) {
            errors.push(
              `[${dev.id}.${face}] Element "${el.id}" (${el.kind}) at (${el.x}, ${el.y}) exceeds face bounds ${faceData.widthMM}×${faceData.heightMM} mm.`,
            );
          }

          if (el.portId) matchedTargetIds.add(el.portId);
          matchedTargetIds.add(el.id);
        }
      }

      for (const port of dev.ports) {
        if (!matchedTargetIds.has(port.id)) {
          errors.push(
            `[${dev.id}] Port "${port.id}" has no matching element on any of the 6 faces.`,
          );
        }
      }

      for (const slot of dev.slots) {
        if (!matchedTargetIds.has(slot.id)) {
          errors.push(
            `[${dev.id}] Slot "${slot.id}" has no matching element on any of the 6 faces.`,
          );
        }
      }
    }
  }

  if (errors.length > 0) {
    console.error(`[check:devices] FAILED (${errors.length} issue(s)):\n` + errors.join('\n'));
    process.exit(1);
  }

  console.log(`[check:devices] OK — verified 6 faces, dimensions, bounds, and port/slot mappings for all ${deviceCount} devices.`);
}

main();

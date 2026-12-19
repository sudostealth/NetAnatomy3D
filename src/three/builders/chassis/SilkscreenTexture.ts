import * as THREE from 'three';
import type { DeviceData, DeviceFaceData, FaceName } from '../../../data/schemas';

const textureCache = new Map<string, THREE.CanvasTexture>();

function isLightSurface(finish?: string): boolean {
  return (
    finish === 'whiteAbsMatte' ||
    finish === 'whitePolycarbonate' ||
    finish === 'brushedAluminium' ||
    finish === 'galvanizedSteel'
  );
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGroundSymbol(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.lineWidth = Math.max(1.5, size * 0.14);
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.42);
  ctx.lineTo(cx, cy + size * 0.05);
  ctx.moveTo(cx - size * 0.42, cy + size * 0.05);
  ctx.lineTo(cx + size * 0.42, cy + size * 0.05);
  ctx.moveTo(cx - size * 0.28, cy + size * 0.26);
  ctx.lineTo(cx + size * 0.28, cy + size * 0.26);
  ctx.moveTo(cx - size * 0.14, cy + size * 0.46);
  ctx.lineTo(cx + size * 0.14, cy + size * 0.46);
  ctx.stroke();
  ctx.restore();
}

function drawLaserTriangle(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.lineWidth = Math.max(1.5, size * 0.12);
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.45);
  ctx.lineTo(cx + size * 0.45, cy + size * 0.38);
  ctx.lineTo(cx - size * 0.45, cy + size * 0.38);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy + size * 0.08, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Generates a high-DPI transparent silkscreen CanvasTexture for one face.
 * Draws only technical labels, port numbers, group brackets, and safety icons —
 * strictly zero vendor logos.
 */
export function getFaceSilkscreenTexture(
  device: DeviceData,
  faceName: FaceName,
  faceData: DeviceFaceData,
): THREE.CanvasTexture | null {
  const key = `${device.id}:${faceName}:${faceData.widthMM}x${faceData.heightMM}:${faceData.elements.length}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const pxPerMm = Math.max(
    2,
    Math.min(8, 1800 / faceData.widthMM, 1024 / faceData.heightMM),
  );
  const width = Math.max(64, Math.round(faceData.widthMM * pxPerMm));
  const height = Math.max(64, Math.round(faceData.heightMM * pxPerMm));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  const lightBg = isLightSurface(faceData.material?.finish);
  const inkPrimary = lightBg ? 'rgba(15, 23, 42, 0.88)' : 'rgba(226, 232, 240, 0.9)';
  const inkMuted = lightBg ? 'rgba(51, 65, 85, 0.72)' : 'rgba(148, 163, 184, 0.78)';
  const accentStroke = lightBg ? 'rgba(15, 23, 42, 0.22)' : 'rgba(56, 189, 248, 0.38)';

  const toPx = (mmVal: number) => mmVal * pxPerMm;

  // Subtle perimeter panel seam inset
  ctx.strokeStyle = lightBg ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = Math.max(1, pxPerMm * 0.35);
  ctx.strokeRect(
    toPx(1.5),
    toPx(1.5),
    width - toPx(3),
    height - toPx(3),
  );

  let drewAnything = false;

  for (const el of faceData.elements) {
    const cx = toPx(el.x);
    const cy = toPx(el.y);
    const props = el.props ?? {};
    const labelText = typeof props.labelText === 'string' ? props.labelText : undefined;

    if (el.kind === 'stickerArea') {
      drewAnything = true;
      const sw = toPx(el.w ?? 42);
      const sh = toPx(el.h ?? 22);
      const sx = cx - sw / 2;
      const sy = cy - sh / 2;

      ctx.fillStyle = '#e8edf2';
      drawRoundedRect(ctx, sx, sy, sw, sh, toPx(1.2));
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(1, pxPerMm * 0.25);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      const headerSize = Math.max(8, Math.round(sh * 0.18));
      ctx.font = `bold ${headerSize}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(labelText ?? `${device.model}`, sx + sw * 0.06, sy + sh * 0.08);

      ctx.fillStyle = '#334155';
      const subSize = Math.max(7, Math.round(sh * 0.14));
      ctx.font = `${subSize}px "JetBrains Mono", monospace`;
      ctx.fillText(`PWR: ${device.powerInput.slice(0, 22)}`, sx + sw * 0.06, sy + sh * 0.32);
      ctx.fillText(`S/N: NA-${device.id.slice(0, 8).toUpperCase()}`, sx + sw * 0.06, sy + sh * 0.50);

      // Stylized barcode stripes
      const barY = sy + sh * 0.72;
      const barH = sh * 0.2;
      let bx = sx + sw * 0.06;
      const maxBx = sx + sw * 0.92;
      ctx.fillStyle = '#0f172a';
      let idx = 0;
      while (bx < maxBx) {
        const bw = ((idx * 7 + 3) % 3 + 1) * Math.max(1, sw * 0.011);
        if (bx + bw > maxBx) break;
        ctx.fillRect(bx, barY, bw, barH);
        bx += bw + Math.max(1, sw * 0.012);
        idx++;
      }
      continue;
    }

    if (el.kind === 'label') {
      drewAnything = true;
      const fontMm = typeof props.fontSizeMM === 'number' ? props.fontSizeMM : 3.2;
      const fontPx = Math.max(9, Math.round(toPx(fontMm)));
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 ${fontPx}px "JetBrains Mono", monospace`;
      ctx.textAlign = (props.align as CanvasTextAlign) ?? 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText ?? device.model, cx, cy);
      if (typeof props.subLabel === 'string') {
        ctx.fillStyle = inkMuted;
        ctx.font = `500 ${Math.max(8, Math.round(fontPx * 0.72))}px "JetBrains Mono", monospace`;
        ctx.fillText(props.subLabel, cx, cy + fontPx * 0.95);
      }
      continue;
    }

    if (el.kind === 'groundStud') {
      drewAnything = true;
      ctx.strokeStyle = inkPrimary;
      drawGroundSymbol(ctx, cx - toPx(7.5), cy, toPx(4.8));
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 ${Math.max(8, Math.round(toPx(2.4)))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText ?? 'GND', cx + toPx(5), cy);
      continue;
    }

    if (el.kind === 'button') {
      drewAnything = true;
      const bh = toPx(el.h ?? 5);
      ctx.fillStyle = inkPrimary;
      ctx.font = `600 ${Math.max(7, Math.round(toPx(2.1)))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(labelText ?? 'RST', cx, Math.max(toPx(2.8), cy - bh * 0.75));
      continue;
    }

    if (el.kind === 'led' && labelText && !props.isRing) {
      drewAnything = true;
      const lh = toPx(el.h ?? 4);
      ctx.fillStyle = inkMuted;
      ctx.font = `600 ${Math.max(7, Math.round(toPx(2.0)))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const textY = cy + lh * 0.7;
      if (textY < height - toPx(1.5)) {
        ctx.fillText(labelText, cx, textY);
      }
      continue;
    }

    if (el.kind === 'port') {
      drewAnything = true;
      const pw = toPx(el.w ?? 14);
      const ph = toPx(el.h ?? 11);
      const subtype = props.subtype;

      // Group bracket line above multi-port banks
      if ((props.portCount ?? 1) > 1) {
        ctx.strokeStyle = accentStroke;
        ctx.lineWidth = Math.max(1, pxPerMm * 0.25);
        const topY = Math.max(toPx(4.5), cy - ph / 2 - toPx(2.4));
        ctx.beginPath();
        ctx.moveTo(cx - pw * 0.46, topY + toPx(1.2));
        ctx.lineTo(cx - pw * 0.46, topY);
        ctx.lineTo(cx + pw * 0.46, topY);
        ctx.lineTo(cx + pw * 0.46, topY + toPx(1.2));
        ctx.stroke();
      }

      if (labelText) {
        ctx.fillStyle = inkPrimary;
        ctx.font = `600 ${Math.max(7, Math.round(toPx(2.15)))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        const aboveY = cy - ph / 2 - toPx(2.6);
        if (aboveY > toPx(2.5)) {
          ctx.textBaseline = 'bottom';
          ctx.fillText(labelText, cx, aboveY + toPx(0.8));
        } else {
          ctx.textBaseline = 'top';
          const belowY = Math.min(height - toPx(2.5), cy + ph / 2 + toPx(1.2));
          ctx.fillText(labelText, cx, belowY);
        }
      }

      if (subtype === 'scApc' || subtype === 'scUpc' || subtype === 'pon-sc') {
        ctx.strokeStyle = '#f59e0b';
        ctx.fillStyle = '#f59e0b';
        const iconX = cx + pw / 2 + toPx(3.2);
        if (iconX < width - toPx(3)) {
          drawLaserTriangle(ctx, iconX, cy, toPx(3.6));
        }
      }
      continue;
    }

    if (el.kind === 'psu-bay' || el.kind === 'line-card-slot') {
      drewAnything = true;
      const bw = toPx(el.w ?? 60);
      const bh = toPx(el.h ?? 30);
      ctx.strokeStyle = accentStroke;
      ctx.lineWidth = Math.max(1, pxPerMm * 0.3);
      ctx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);
      if (labelText) {
        ctx.fillStyle = inkPrimary;
        ctx.font = `600 ${Math.max(8, Math.round(toPx(2.4)))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(labelText, cx - bw / 2 + toPx(2.5), cy - bh / 2 + toPx(2));
      }
    }
  }

  if (!drewAnything) {
    // Still render subtle corner seam only on structural non-empty faces
    if (faceData.intentionallyEmpty) return null;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}

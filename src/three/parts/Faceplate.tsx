import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { ReferenceDevice, ReferenceFace } from '../../data/referenceSchema';
import type { FaceName } from '../../data/schemas';
import { expandReferenceElement } from '../../data/referenceLoader';
import { mm } from '../constants';
import { REF_FACE_NAMES, REF_FACE_ROTATION, getRefFaceCenterScene } from './coords';

interface FaceplateProps {
  reference: ReferenceDevice;
  showLabels: boolean;
  showMissingOverlay?: boolean;
  isPlastic?: boolean;
  isDisc?: boolean;
  blueprintMode?: boolean;
  onMeasureClick?: (e: ThreeEvent<MouseEvent>) => void;
}

interface GeneratedFaceTextures {
  diffuse: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function createFaceSilkscreenTextures(
  reference: ReferenceDevice,
  face: FaceName,
  faceData: ReferenceFace,
  isPlastic: boolean,
): GeneratedFaceTextures | null {
  if (typeof document === 'undefined') return null;

  const wMm = faceData.widthMM;
  const hMm = faceData.heightMM;
  const pxPerMm = wMm > 320 ? 4 : wMm > 150 ? 5.5 : 8;
  const cw = Math.max(256, Math.min(2048, Math.round(wMm * pxPerMm)));
  const ch = Math.max(128, Math.min(1024, Math.round(hMm * pxPerMm)));

  const diffuseCanvas = document.createElement('canvas');
  diffuseCanvas.width = cw;
  diffuseCanvas.height = ch;
  const ctx = diffuseCanvas.getContext('2d');
  if (!ctx) return null;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = cw;
  bumpCanvas.height = ch;
  const bCtx = bumpCanvas.getContext('2d');
  if (!bCtx) return null;

  ctx.clearRect(0, 0, cw, ch);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, cw, ch);

  const inkColor = isPlastic ? '#1e293b' : '#e2e8f0';
  const subInkColor = isPlastic ? '#475569' : '#94a3b8';

  const toCanvasX = (xMm: number) => (xMm / wMm) * cw;
  // bottom-left Y-up -> canvas top-left Y-down
  const toCanvasY = (yMm: number) => ((hMm - yMm) / hMm) * ch;

  let drewAny = false;

  for (const el of faceData.elements) {
    // Keep logo-area blank of vendor trademarks per Phase U2 spec
    if (el.kind === 'logo-area') {
      const lx = toCanvasX(el.position.x);
      const ly = toCanvasY(el.position.y);
      const bw = Math.max(16, (el.size.widthMM / wMm) * cw);
      const bh = Math.max(6, (el.size.heightMM / hMm) * ch);
      ctx.strokeStyle = isPlastic ? 'rgba(100,116,139,0.22)' : 'rgba(148,163,184,0.20)';
      ctx.lineWidth = 1;
      ctx.strokeRect(lx - bw / 2, ly - bh / 2, bw, bh);
      drewAny = true;
      continue;
    }

    if (
      el.kind === 'screw' ||
      el.kind === 'rack-ear' ||
      el.kind === 'vent' ||
      el.kind === 'mounting-hole' ||
      el.kind === 'sticker' ||
      el.kind === 'psu' ||
      el.kind === 'fan'
    ) {
      continue;
    }

    const parsed = expandReferenceElement(el, face);
    if (parsed.isLineCardCarrier) {
      const cx = toCanvasX(el.position.x);
      const cy = toCanvasY(el.position.y);
      const bh = (el.size.heightMM / hMm) * ch;
      const bw = (el.size.widthMM / wMm) * cw;
      ctx.fillStyle = subInkColor;
      ctx.font = `600 ${Math.max(9, Math.round(pxPerMm * 2.1))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const title = el.label.split('·')[0]?.trim() ?? '';
      if (title) {
        ctx.fillText(title, cx - bw / 2 + 8, cy - bh / 2 + 3);
        drewAny = true;
      }
      continue;
    }

    if (!el.label) continue;
    drewAny = true;

    if (el.kind === 'label') {
      const cx = toCanvasX(el.position.x);
      const cy = toCanvasY(el.position.y);
      const fontSize = Math.max(10, Math.min(24, Math.round(pxPerMm * 2.8)));
      ctx.fillStyle = inkColor;
      ctx.font = `700 ${fontSize}px "Space Grotesk", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.label, cx, cy);

      bCtx.fillStyle = '#c8c8c8';
      bCtx.font = ctx.font;
      bCtx.textAlign = 'center';
      bCtx.textBaseline = 'middle';
      bCtx.fillText(el.label, cx, cy);
      continue;
    }

    // Port / cage / LED / console / USB / button silkscreen label directly above element
    const baseY = toCanvasY(el.position.y + el.size.heightMM / 2 + 2.4);
    const clampedY = Math.max(10, Math.min(ch - 8, baseY));
    const fontSize = Math.max(8, Math.min(14, Math.round(pxPerMm * 1.95)));
    ctx.fillStyle = inkColor;
    ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (parsed.count > 1 && el.kind !== 'led') {
      // Draw individual numbered port captions above each bank column
      const cols = parsed.cols;
      const startNumMatch = el.label.match(/(\d+)/);
      const startNum = startNumMatch ? Number(startNumMatch[1]) : 1;
      for (let c = 0; c < cols; c++) {
        const inst = parsed.instances[c * parsed.rows];
        if (!inst) continue;
        const px = toCanvasX(el.position.x + inst.dxMm);
        const caption =
          parsed.rows > 1
            ? `${startNum + c * 2}/${startNum + c * 2 + 1}`
            : `${startNum + c}`;
        ctx.fillText(caption, px, clampedY);
        bCtx.fillStyle = '#b4b4b4';
        bCtx.font = ctx.font;
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(caption, px, clampedY);
      }
      // Bank header
      const headerY = Math.max(7, clampedY - fontSize - 1);
      ctx.fillStyle = subInkColor;
      ctx.font = `600 ${Math.max(7, fontSize - 2)}px "JetBrains Mono", monospace`;
      ctx.fillText(el.label, toCanvasX(el.position.x), headerY);
    } else {
      const cx = toCanvasX(el.position.x);
      ctx.fillText(el.label, cx, clampedY);
      bCtx.fillStyle = '#b4b4b4';
      bCtx.font = ctx.font;
      bCtx.textAlign = 'center';
      bCtx.textBaseline = 'middle';
      bCtx.fillText(el.label, cx, clampedY);
    }
  }

  // Subtle model identifier in top corner of front face (never trademarked vendor logo)
  if (face === 'front' && !faceData.intentionallyEmpty && faceData.coverageStatus !== 'missing') {
    const padX = Math.max(12, toCanvasX(10));
    const padY = Math.min(ch - 8, 12);
    ctx.fillStyle = subInkColor;
    ctx.font = `600 ${Math.max(8, Math.round(pxPerMm * 1.65))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(reference.model, padX, padY);
    drewAny = true;
  }

  if (!drewAny) return null;

  const diffuse = new THREE.CanvasTexture(diffuseCanvas);
  diffuse.colorSpace = THREE.SRGBColorSpace;
  diffuse.anisotropy = 4;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;

  return { diffuse, bump };
}

function createMissingFaceTexture(face: FaceName, faceData: ReferenceFace): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;

  const w = Math.max(256, Math.min(1024, Math.round(faceData.widthMM * 3)));
  const h = Math.max(128, Math.min(512, Math.round(faceData.heightMM * 3)));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
  ctx.fillRect(0, 0, w, h);

  // Diagonal architectural hatch lines
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.24)';
  ctx.lineWidth = 1.5;
  const step = 20;
  for (let x = -h; x < w + h; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + h, h);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.setLineDash([]);

  // Center ghost badge
  const badgeW = Math.min(w * 0.84, 240);
  const badgeH = Math.min(h * 0.68, 44);
  ctx.fillStyle = 'rgba(7, 11, 20, 0.84)';
  ctx.fillRect((w - badgeW) / 2, (h - badgeH) / 2, badgeW, badgeH);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect((w - badgeW) / 2, (h - badgeH) / 2, badgeW, badgeH);

  ctx.fillStyle = '#fbbf24';
  ctx.font = `700 ${Math.max(10, Math.min(14, Math.round(badgeH * 0.34)))}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${face.toUpperCase()}: REFERENCE INCOMPLETE`, w / 2, h / 2 - badgeH * 0.14);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 ${Math.max(8, Math.min(11, Math.round(badgeH * 0.24)))}px "JetBrains Mono", monospace`;
  ctx.fillText('No invented ports · Supply datasheet', w / 2, h / 2 + badgeH * 0.2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Faceplate({
  reference,
  showLabels,
  showMissingOverlay = true,
  isPlastic = false,
  isDisc = false,
  blueprintMode = false,
  onMeasureClick,
}: FaceplateProps) {
  const dims = reference.dimensionsMM;

  const facePlanes = useMemo(() => {
    return REF_FACE_NAMES.map((face) => {
      const fd = reference.faces[face];
      const offsetMm = isDisc && face === 'bottom' ? -2.6 : isDisc && face === 'top' ? 0.28 : 0.24;
      const pos = getRefFaceCenterScene(face, offsetMm, dims);
      const rot = REF_FACE_ROTATION[face];
      const w = mm(fd.widthMM);
      const h = mm(fd.heightMM);

      const silk =
        fd.coverageStatus !== 'missing' && showLabels
          ? createFaceSilkscreenTextures(reference, face, fd, isPlastic)
          : null;
      const missingTex =
        fd.coverageStatus === 'missing' && showMissingOverlay
          ? createMissingFaceTexture(face, fd)
          : null;

      return {
        face,
        pos,
        rot,
        w,
        h,
        silk,
        missingTex,
      };
    });
  }, [dims, isDisc, isPlastic, reference, showLabels, showMissingOverlay]);

  useEffect(() => {
    return () => {
      for (const p of facePlanes) {
        p.silk?.diffuse.dispose();
        p.silk?.bump.dispose();
        p.missingTex?.dispose();
      }
    };
  }, [facePlanes]);

  return (
    <group name={`faceplates-${reference.deviceId}`}>
      {facePlanes.map((p) => (
        <group key={p.face}>
          {p.silk && !blueprintMode && (
            <mesh position={p.pos} rotation={p.rot} onClick={onMeasureClick}>
              <planeGeometry args={[p.w, p.h]} />
              <meshStandardMaterial
                map={p.silk.diffuse}
                bumpMap={p.silk.bump}
                bumpScale={0.004}
                roughness={0.55}
                metalness={0.05}
                transparent
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-1}
                alphaTest={0.03}
              />
            </mesh>
          )}
          {p.missingTex && (
            <mesh
              name={`missing-overlay-${p.face}`}
              position={p.pos}
              rotation={p.rot}
              onClick={onMeasureClick}
            >
              <planeGeometry args={[p.w * 0.96, p.h * 0.9]} />
              <meshBasicMaterial
                map={p.missingTex}
                transparent
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-2}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}

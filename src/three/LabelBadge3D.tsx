import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';

export type LabelBadgeTone = 'cyan' | 'amber' | 'red' | 'slate' | 'emerald' | 'violet';

interface LabelBadge3DProps {
  position: [number, number, number] | THREE.Vector3;
  text: string;
  subtitle?: string;
  tone?: LabelBadgeTone;
  heightScale?: number;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerOver?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (e: ThreeEvent<PointerEvent>) => void;
}

const TONE_COLORS: Record<
  LabelBadgeTone,
  { border: string; text: string; subtext: string; bg: string }
> = {
  cyan: {
    border: 'rgba(34, 211, 238, 0.85)',
    text: '#a5f3fc',
    subtext: '#94a3b8',
    bg: 'rgba(7, 11, 20, 0.94)',
  },
  amber: {
    border: 'rgba(251, 191, 36, 0.85)',
    text: '#fde68a',
    subtext: '#fcd34d',
    bg: 'rgba(10, 14, 22, 0.94)',
  },
  red: {
    border: 'rgba(248, 113, 113, 0.92)',
    text: '#fecaca',
    subtext: '#fca5a5',
    bg: 'rgba(69, 10, 10, 0.94)',
  },
  emerald: {
    border: 'rgba(52, 211, 153, 0.85)',
    text: '#a7f3d0',
    subtext: '#6ee7b7',
    bg: 'rgba(6, 20, 18, 0.94)',
  },
  violet: {
    border: 'rgba(167, 139, 250, 0.85)',
    text: '#ddd6fe',
    subtext: '#c4b5fd',
    bg: 'rgba(10, 12, 26, 0.94)',
  },
  slate: {
    border: 'rgba(148, 163, 184, 0.6)',
    text: '#e2e8f0',
    subtext: '#94a3b8',
    bg: 'rgba(7, 11, 20, 0.94)',
  },
};

const WORLD_POS = new THREE.Vector3();

/**
 * Pure Three.js Sprite + CanvasTexture label badge.
 * Replaces drei <Html> in R3F canvases to prevent React 19 nested createRoot/unmount race errors.
 */
export function LabelBadge3D({
  position,
  text,
  subtitle,
  tone = 'slate',
  heightScale = 0.03,
  onClick,
  onPointerOver,
  onPointerOut,
}: LabelBadge3DProps) {
  const spriteRef = useRef<THREE.Sprite>(null);
  const effectiveHeightScale = subtitle ? Math.max(heightScale, 0.044) : heightScale;

  const { texture, aspect } = useMemo(() => {
    const palette = TONE_COLORS[tone];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fontSize = 26;
    const subFontSize = 21;
    const font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
    const subFont = `500 ${subFontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

    let measuredWidth = Math.max(120, text.length * 16);
    if (ctx) {
      ctx.font = font;
      measuredWidth = ctx.measureText(text).width;
      if (subtitle) {
        ctx.font = subFont;
        measuredWidth = Math.max(measuredWidth, ctx.measureText(subtitle).width);
      }
    }

    const padX = 24;
    const width = Math.min(1024, Math.max(96, Math.ceil(measuredWidth + padX * 2)));
    const height = subtitle ? 86 : 56;
    canvas.width = width;
    canvas.height = height;

    if (ctx) {
      ctx.clearRect(0, 0, width, height);
      const r = 10;
      const bw = 2.5;
      ctx.beginPath();
      ctx.roundRect(bw, bw, width - bw * 2, height - bw * 2, r);
      ctx.fillStyle = palette.bg;
      ctx.fill();
      ctx.lineWidth = bw;
      ctx.strokeStyle = palette.border;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = font;
      ctx.fillStyle = palette.text;
      if (subtitle) {
        ctx.fillText(text, width / 2, height * 0.34);
        ctx.font = subFont;
        ctx.fillStyle = palette.subtext;
        ctx.fillText(subtitle, width / 2, height * 0.70);
      } else {
        ctx.fillText(text, width / 2, height / 2 + 1);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;

    return { texture: tex, aspect: width / height };
  }, [subtitle, text, tone]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  useFrame(({ camera }) => {
    const sprite = spriteRef.current;
    if (!sprite) return;
    sprite.getWorldPosition(WORLD_POS);
    const dist = Math.max(0.12, camera.position.distanceTo(WORLD_POS));
    const worldH = dist * effectiveHeightScale;
    sprite.scale.set(worldH * aspect, worldH, 1);
  });

  const posArray: [number, number, number] =
    position instanceof THREE.Vector3 ? [position.x, position.y, position.z] : position;

  return (
    <sprite
      ref={spriteRef}
      position={posArray}
      renderOrder={120}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick(e);
            }
          : undefined
      }
      onPointerOver={
        onClick || onPointerOver
          ? (e) => {
              e.stopPropagation();
              if (onClick) document.body.style.cursor = 'pointer';
              onPointerOver?.(e);
            }
          : undefined
      }
      onPointerOut={
        onClick || onPointerOut
          ? (e) => {
              if (onClick) document.body.style.cursor = 'auto';
              onPointerOut?.(e);
            }
          : undefined
      }
    >
      <spriteMaterial
        map={texture}
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
      />
    </sprite>
  );
}

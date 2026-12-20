import { useEffect, useRef } from 'react';
import { createTimeline, stagger, utils, useAmbientMotionEnabled, useMotionReduced } from './index';

interface DotGridCanvasProps {
  cols?: number;
  rows?: number;
  /** Visual intensity: 'hero' (brighter) | 'footer' (subtler) */
  variant?: 'hero' | 'footer';
  /** Allow empty-space clicks to spawn a ping ripple with latency tag */
  interactiveClick?: boolean;
  className?: string;
}

interface Ripple {
  col: number;
  row: number;
  startTime: number;
  x: number;
  y: number;
  ms: number;
}

/**
 * Geometric Anime.js-choreographed dot grid (default 21x11).
 * - Entry ripple staggered from center
 * - Slow geometric scan wave every 6 seconds
 * - Cursor proximity push/scale smoothed with utils.damp
 * - Empty-space click emits outward grid ripple with subtle latency badge
 * Pauses automatically when off-screen, tab hidden, reduced motion, or low-quality mode.
 */
export function DotGridCanvas({
  cols = 21,
  rows = 11,
  variant = 'hero',
  interactiveClick = false,
  className = '',
}: DotGridCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ambientEnabled = useAmbientMotionEnabled();
  const reduced = useMotionReduced();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const total = cols * rows;
    // Per-dot proxy state animated by Anime.js timelines + cursor physics
    const baseScale = Array.from({ length: total }, () => ({ s: 0.72, o: 0.22 }));
    const scanState = Array.from({ length: total }, () => ({ boost: 0 }));
    const curOffX = new Float32Array(total);
    const curOffY = new Float32Array(total);
    const curScaleExtra = new Float32Array(total);

    const pointer = { x: -9999, y: -9999, active: false };
    const ripples: Ripple[] = [];
    let visible = true;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.02 },
          )
        : null;
    io?.observe(canvas);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      pointer.active =
        pointer.x >= -80 &&
        pointer.x <= rect.width + 80 &&
        pointer.y >= -80 &&
        pointer.y <= rect.height + 80;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onClick = (e: MouseEvent) => {
      if (!interactiveClick || reduced) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('a, button, input, select, textarea, [role="button"]')) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      const lx = e.clientX - rect.left;
      const ly = e.clientY - rect.top;
      if (lx < 0 || ly < 0 || lx > rect.width || ly > rect.height) return;
      const col = Math.round((lx / rect.width) * (cols - 1));
      const row = Math.round((ly / rect.height) * (rows - 1));
      ripples.push({
        col,
        row,
        startTime: performance.now(),
        x: lx,
        y: ly,
        ms: 8 + Math.floor(Math.random() * 14),
      });
      if (ripples.length > 4) ripples.shift();
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerleave', onPointerLeave, { passive: true });
    if (interactiveClick) {
      window.addEventListener('click', onClick);
    }

    // Entry center-outward ripple timeline using Anime.js v4 stagger({ grid, from: 'center' })
    const entryTl = ambientEnabled
      ? createTimeline({ autoplay: true }).add(baseScale, {
          s: [
            { to: 1.55, duration: 420, ease: 'outQuad' },
            { to: 0.9, duration: 680, ease: 'inOutQuad' },
          ],
          o: [
            { to: variant === 'hero' ? 0.62 : 0.36, duration: 420, ease: 'outQuad' },
            { to: variant === 'hero' ? 0.24 : 0.14, duration: 680, ease: 'inOutQuad' },
          ],
          delay: stagger(38, { grid: [cols, rows], from: 'center' }),
        })
      : null;

    // Periodic 6-second slow geometric scan wave timeline
    const scanTl = ambientEnabled
      ? createTimeline({ loop: true, loopDelay: 4400 }).add(scanState, {
          boost: [
            { to: 1, duration: 520, ease: 'inOutQuad' },
            { to: 0, duration: 900, ease: 'outQuad' },
          ],
          delay: stagger(42, { grid: [cols, rows], from: 'first', axis: 'x' }),
        })
      : null;

    const maxRadius = variant === 'hero' ? 140 : 120;
    const baseOpacity = variant === 'hero' ? 0.22 : 0.13;
    const baseRadius = variant === 'hero' ? 1.85 : 1.5;

    const drawFrame = (now: number) => {
      if (visible) {
        ctx.clearRect(0, 0, width, height);
        const padX = Math.max(24, width * 0.04);
        const padY = Math.max(22, height * 0.08);
        const stepX = (width - padX * 2) / Math.max(1, cols - 1);
        const stepY = (height - padY * 2) / Math.max(1, rows - 1);

        // Expire old click ripples
        for (let r = ripples.length - 1; r >= 0; r--) {
          if (now - ripples[r].startTime > 2200) {
            ripples.splice(r, 1);
          }
        }

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const bx = padX + c * stepX;
            const by = padY + r * stepY;

            // Cursor proximity repulsion + scale smoothed via animejs utils.damp
            let targetOx = 0;
            let targetOy = 0;
            let targetExtra = 0;

            if (ambientEnabled && pointer.active) {
              const dx = bx - pointer.x;
              const dy = by - pointer.y;
              const dist = Math.hypot(dx, dy);
              if (dist < maxRadius && dist > 0.01) {
                const influence = 1 - dist / maxRadius;
                const push = influence * influence * (variant === 'hero' ? 13 : 8);
                targetOx = (dx / dist) * push;
                targetOy = (dy / dist) * push;
                targetExtra = influence * 1.15;
              }
            }

            // Click ping ripple propagating across grid cells by Euclidean distance
            let rippleGlow = 0;
            for (const rip of ripples) {
              const cellDist = Math.hypot(c - rip.col, r - rip.row);
              const age = now - rip.startTime;
              const ringDelay = cellDist * 55;
              const local = age - ringDelay;
              if (local > 0 && local < 520) {
                const wave = Math.sin((local / 520) * Math.PI);
                rippleGlow = Math.max(rippleGlow, wave);
              }
            }

            curOffX[idx] = utils.damp(curOffX[idx], targetOx, 10, 0.016);
            curOffY[idx] = utils.damp(curOffY[idx], targetOy, 10, 0.016);
            curScaleExtra[idx] = utils.damp(curScaleExtra[idx], targetExtra, 12, 0.016);

            const st = baseScale[idx];
            const scan = ambientEnabled ? scanState[idx].boost : 0;
            const rad =
              baseRadius *
              (ambientEnabled ? st.s : 1) *
              (1 + curScaleExtra[idx] * 0.55 + scan * 0.42 + rippleGlow * 0.9);
            const alpha = Math.min(
              0.92,
              (ambientEnabled ? st.o : baseOpacity) +
                curScaleExtra[idx] * 0.28 +
                scan * 0.24 +
                rippleGlow * 0.55,
            );

            ctx.beginPath();
            ctx.arc(bx + curOffX[idx], by + curOffY[idx], rad, 0, Math.PI * 2);
            if (rippleGlow > 0.25 || scan > 0.35 || curScaleExtra[idx] > 0.45) {
              ctx.fillStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
            } else {
              ctx.fillStyle = `rgba(148, 163, 184, ${alpha.toFixed(3)})`;
            }
            ctx.fill();
          }
        }

        // Tiny latency ping tags for active click ripples
        if (interactiveClick && ripples.length > 0) {
          ctx.font = '10px "JetBrains Mono", monospace';
          for (const rip of ripples) {
            const age = now - rip.startTime;
            if (age < 1300) {
              const a = Math.max(0, 1 - age / 1300);
              const ly = rip.y - 10 - (age / 1300) * 18;
              ctx.fillStyle = `rgba(34, 211, 238, ${(a * 0.85).toFixed(3)})`;
              ctx.fillText(`PING ${rip.ms}ms`, rip.x + 8, ly);
            }
          }
        }
      }

      if (ambientEnabled) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    // Always draw at least one crisp static frame even when reduced/low-quality
    drawFrame(performance.now());

    return () => {
      cancelAnimationFrame(rafId);
      entryTl?.revert();
      scanTl?.revert();
      ro?.disconnect();
      io?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      if (interactiveClick) {
        window.removeEventListener('click', onClick);
      }
    };
  }, [ambientEnabled, cols, interactiveClick, reduced, variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none h-full w-full ${className}`}
    />
  );
}

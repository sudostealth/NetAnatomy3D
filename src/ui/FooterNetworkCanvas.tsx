import { useEffect, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';

interface FooterNetworkCanvasProps {
  /** Normalized cursor position in footer CSS px; null when pointer is outside */
  pointerRef: React.RefObject<{ x: number; y: number; active: boolean }>;
  active: boolean;
  staticMode: boolean;
}

interface NodePoint {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
}

const NODE_COUNT = 14;
const CONNECT_RADIUS = 140;

function createSeededNodes(width: number, height: number): NodePoint[] {
  const nodes: NodePoint[] = [];
  // Deterministic soft grid jitter so layout looks balanced on every viewport
  const cols = 7;
  const rows = 2;
  for (let i = 0; i < NODE_COUNT; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols) % rows;
    const cellW = width / cols;
    const cellH = height / rows;
    const jitterX = Math.sin(i * 12.9898) * 0.28 + 0.5;
    const jitterY = Math.cos(i * 78.233) * 0.24 + 0.5;
    const x = col * cellW + cellW * jitterX;
    const y = row * cellH + cellH * jitterY;
    nodes.push({
      homeX: x,
      homeY: y,
      x,
      y,
      vx: 0,
      vy: 0,
      radius: i % 3 === 0 ? 2.4 : 1.7,
      phase: i * 0.85,
    });
  }
  return nodes;
}

/**
 * Calm mouse-reactive footer canvas:
 * - 14 tiny nodes at ~12% opacity
 * - Faint hairline mesh between neighbors
 * - Soft lerped radial cyan cursor spotlight
 * - Nodes within 140px drift softly toward pointer & connect (MAC learning feel)
 * - Automatically paused when off-screen or in reduced-motion/low-quality/touch mode
 */
export function FooterNetworkCanvas({
  pointerRef,
  active,
  staticMode,
}: FooterNetworkCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const theme = useAppStore((s) => s.theme);
  const isLight = theme === 'light';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    let width = parent.clientWidth || 1200;
    let height = parent.clientHeight || 420;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let nodes: NodePoint[] = createSeededNodes(width, height);

    const smoothPointer = {
      x: width * 0.65,
      y: height * 0.45,
      intensity: 0,
    };

    const resize = () => {
      const nextW = parent.clientWidth || width;
      const nextH = parent.clientHeight || height;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      if (Math.abs(nextW - width) < 1 && Math.abs(nextH - height) < 1 && dpr === nextDpr) {
        return;
      }
      width = nextW;
      height = nextH;
      dpr = nextDpr;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      nodes = createSeededNodes(width, height);
    };

    // Initial size
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawFrame = (timeSec: number, animated: boolean) => {
      ctx.clearRect(0, 0, width, height);

      const pointer = pointerRef.current;
      const targetActive = animated && pointer.active;
      const lerp = 0.085;
      if (targetActive) {
        smoothPointer.x += (pointer.x - smoothPointer.x) * lerp;
        smoothPointer.y += (pointer.y - smoothPointer.y) * lerp;
      }
      smoothPointer.intensity += ((targetActive ? 1 : 0) - smoothPointer.intensity) * 0.06;

      // Soft lerped cyan cursor spotlight
      if (smoothPointer.intensity > 0.01) {
        const spot = ctx.createRadialGradient(
          smoothPointer.x,
          smoothPointer.y,
          0,
          smoothPointer.x,
          smoothPointer.y,
          260
        );
        if (isLight) {
          spot.addColorStop(0, `rgba(14, 116, 144, ${(0.07 * smoothPointer.intensity).toFixed(4)})`);
          spot.addColorStop(0.5, `rgba(71, 85, 105, ${(0.025 * smoothPointer.intensity).toFixed(4)})`);
          spot.addColorStop(1, 'rgba(236, 239, 243, 0)');
        } else {
          spot.addColorStop(0, `rgba(34, 211, 238, ${(0.085 * smoothPointer.intensity).toFixed(4)})`);
          spot.addColorStop(0.5, `rgba(167, 139, 250, ${(0.028 * smoothPointer.intensity).toFixed(4)})`);
          spot.addColorStop(1, 'rgba(11, 15, 23, 0)');
        }
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, width, height);
      }

      // Update node positions gently
      for (const node of nodes) {
        const driftX = animated ? Math.sin(timeSec * 0.35 + node.phase) * 8 : 0;
        const driftY = animated ? Math.cos(timeSec * 0.28 + node.phase * 1.1) * 6 : 0;
        let goalX = node.homeX + driftX;
        let goalY = node.homeY + driftY;

        if (targetActive) {
          const dx = smoothPointer.x - node.homeX;
          const dy = smoothPointer.y - node.homeY;
          const dist = Math.hypot(dx, dy);
          if (dist < CONNECT_RADIUS && dist > 1) {
            const pull = (1 - dist / CONNECT_RADIUS) * 20;
            goalX += (dx / dist) * pull;
            goalY += (dy / dist) * pull;
          }
        }

        if (animated) {
          node.x += (goalX - node.x) * 0.07;
          node.y += (goalY - node.y) * 0.07;
        } else {
          node.x = node.homeX;
          node.y = node.homeY;
        }
      }

      // Subtle base node-to-node links (~12% opacity)
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          if (dist < 220) {
            const alpha = (1 - dist / 220) * (isLight ? 0.14 : 0.12);
            ctx.strokeStyle = isLight
              ? `rgba(15, 23, 42, ${alpha.toFixed(4)})`
              : `rgba(148, 163, 184, ${alpha.toFixed(4)})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Hairline links from cursor to nodes within 140px (switch learning MAC)
      if (smoothPointer.intensity > 0.01) {
        for (const node of nodes) {
          const dist = Math.hypot(node.x - smoothPointer.x, node.y - smoothPointer.y);
          if (dist < CONNECT_RADIUS) {
            const alpha = (1 - dist / CONNECT_RADIUS) * (isLight ? 0.36 : 0.42) * smoothPointer.intensity;
            ctx.strokeStyle = isLight
              ? `rgba(14, 116, 144, ${alpha.toFixed(4)})`
              : `rgba(34, 211, 238, ${alpha.toFixed(4)})`;
            ctx.beginPath();
            ctx.moveTo(smoothPointer.x, smoothPointer.y);
            ctx.lineTo(node.x, node.y);
            ctx.stroke();
          }
        }
      }

      // Draw tiny nodes (12% base opacity, subtly brighter near pointer)
      for (const node of nodes) {
        let boost = 0;
        if (smoothPointer.intensity > 0.01) {
          const dist = Math.hypot(node.x - smoothPointer.x, node.y - smoothPointer.y);
          if (dist < CONNECT_RADIUS) {
            boost = (1 - dist / CONNECT_RADIUS) * smoothPointer.intensity;
          }
        }
        const alpha = Math.min(0.8, 0.12 + boost * 0.58);
        ctx.fillStyle =
          boost > 0.15
            ? isLight
              ? `rgba(14, 116, 144, ${alpha.toFixed(4)})`
              : `rgba(34, 211, 238, ${alpha.toFixed(4)})`
            : isLight
              ? `rgba(15, 23, 42, ${(alpha * 1.15).toFixed(4)})`
              : `rgba(148, 163, 184, ${alpha.toFixed(4)})`;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius + boost * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(parent);

    // Static fallback: single paint, no RAF loop
    if (staticMode) {
      drawFrame(0, false);
      return () => {
        observer.disconnect();
      };
    }

    if (!active) {
      drawFrame(0, false);
      return () => {
        observer.disconnect();
      };
    }

    let rafId = 0;
    const loop = (now: number) => {
      drawFrame(now / 1000, true);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [pointerRef, active, staticMode, isLight]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="footer-network-canvas"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}

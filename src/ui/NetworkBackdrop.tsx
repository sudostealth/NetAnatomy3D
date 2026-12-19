import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { useAppStore } from '../store/useAppStore';
import { getAndDecayScrollVelocity, subscribePing } from '../features/home/anim/homeAnimBus';

interface AmbientNode {
  bx: number; // normalized 0..1 base x
  by: number; // normalized 0..1 base y
  x: number;
  y: number;
  depth: 0.2 | 0.4 | 0.8;
  radius: number;
  phase: number;
  speed: number;
  tint: 'cyan' | 'violet' | 'slate';
  flashAt: number;
  latencyMs: number;
}

interface AmbientEdge {
  a: number;
  b: number;
}

interface ActivePulse {
  edgeIdx: number;
  progress: number; // 0..1
  duration: number; // seconds
  reverse: boolean;
}

// 15 calm, well-spaced deterministic nodes (within 12–18 target range)
const AMBIENT_NODES_DEF: Array<{
  bx: number;
  by: number;
  radius: number;
  tint: 'cyan' | 'violet' | 'slate';
}> = [
  { bx: 0.12, by: 0.16, radius: 1.6, tint: 'cyan' },
  { bx: 0.24, by: 0.09, radius: 1.4, tint: 'slate' },
  { bx: 0.34, by: 0.24, radius: 1.8, tint: 'violet' },
  { bx: 0.16, by: 0.48, radius: 1.5, tint: 'slate' },
  { bx: 0.08, by: 0.78, radius: 1.7, tint: 'cyan' },
  { bx: 0.28, by: 0.84, radius: 1.5, tint: 'violet' },
  { bx: 0.48, by: 0.14, radius: 1.6, tint: 'cyan' },
  { bx: 0.56, by: 0.32, radius: 1.9, tint: 'slate' },
  { bx: 0.49, by: 0.72, radius: 1.6, tint: 'slate' },
  { bx: 0.68, by: 0.18, radius: 2.0, tint: 'cyan' },
  { bx: 0.79, by: 0.28, radius: 1.8, tint: 'violet' },
  { bx: 0.91, by: 0.14, radius: 1.5, tint: 'slate' },
  { bx: 0.86, by: 0.52, radius: 2.1, tint: 'cyan' },
  { bx: 0.72, by: 0.66, radius: 1.7, tint: 'violet' },
  { bx: 0.89, by: 0.82, radius: 1.6, tint: 'slate' },
];

const AMBIENT_EDGES: AmbientEdge[] = [
  { a: 0, b: 1 },
  { a: 0, b: 2 },
  { a: 0, b: 3 },
  { a: 1, b: 2 },
  { a: 1, b: 6 },
  { a: 2, b: 7 },
  { a: 3, b: 4 },
  { a: 3, b: 5 },
  { a: 4, b: 5 },
  { a: 5, b: 8 },
  { a: 6, b: 7 },
  { a: 6, b: 9 },
  { a: 7, b: 8 },
  { a: 7, b: 10 },
  { a: 8, b: 13 },
  { a: 9, b: 10 },
  { a: 9, b: 11 },
  { a: 10, b: 12 },
  { a: 10, b: 13 },
  { a: 11, b: 12 },
  { a: 12, b: 13 },
  { a: 12, b: 14 },
  { a: 13, b: 14 },
];

interface PingWave {
  x: number;
  y: number;
  startAt: number;
  maxRadius: number;
  durationMs: number;
}

const DEPTH_LAYERS: ReadonlyArray<0.2 | 0.4 | 0.8> = [0.2, 0.4, 0.8];

function createNodes(): AmbientNode[] {
  return AMBIENT_NODES_DEF.map((def, i) => ({
    ...def,
    x: def.bx,
    y: def.by,
    depth: DEPTH_LAYERS[i % 3],
    phase: i * 1.13,
    speed: 0.14 + (i % 4) * 0.03,
    flashAt: -10000,
    latencyMs: 0,
  }));
}

function nextPulseInterval(): number {
  // Single pulse every 4–6 seconds
  return 4.0 + Math.random() * 2.0;
}

export function NetworkBackdrop() {
  const location = useLocation();
  const qualityMode = useAppStore((s) => s.qualityMode);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [isOnScreen, setIsOnScreen] = useState(true);

  const isHero = location.pathname === '/';
  const isLearn = location.pathname.startsWith('/learn');
  const intensity = isHero ? 1.0 : 0.4;
  const lowQuality = qualityMode === 'low';
  const disableCanvas = lowQuality || reducedMotion || isLearn;
  const shouldAnimate = !disableCanvas && !tabHidden && isOnScreen;

  // Listen to prefers-reduced-motion & visibilitychange
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMq = () => setReducedMotion(mq.matches);
    updateMq();
    mq.addEventListener('change', updateMq);

    const onVis = () => setTabHidden(document.hidden);
    onVis();
    document.addEventListener('visibilitychange', onVis);

    return () => {
      mq.removeEventListener('change', updateMq);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Pause animation if backdrop element is ever off-screen
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsOnScreen(entry.isIntersecting);
      },
      { threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Lightweight 2D canvas renderer: 15 nodes (3 parallax depths) + hairline links + ONE pulse + PING ripples
  useEffect(() => {
    if (disableCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nodes = createNodes();
    const ripples: PingWave[] = [];
    let width = 1;
    let height = 1;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let nextPulseIn = 1.6;
    let pulse: ActivePulse | null = null;
    let lastEdgeIdx = -1;
    let smoothScrollY = window.scrollY;

    const unsubPing = subscribePing((x, y, ts) => {
      if (!isHero) return;
      ripples.push({
        x,
        y,
        startAt: ts,
        maxRadius: Math.hypot(width, height) * 0.62,
        durationMs: 1150,
      });
      if (ripples.length > 3) ripples.shift();
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (nowMs: number) => {
      ctx.clearRect(0, 0, width, height);

      // Smooth 3-layer scroll parallax offset on Home page only
      if (isHero) {
        smoothScrollY += (window.scrollY - smoothScrollY) * 0.12;
      } else {
        smoothScrollY = 0;
      }

      // Update gentle organic drift + parallax depth offset
      for (const n of nodes) {
        const parallaxOffsetY = isHero
          ? -((smoothScrollY * n.depth * 0.08) % (height * 0.35))
          : 0;
        n.x = n.bx * width + Math.sin(elapsed * n.speed + n.phase) * 14;
        n.y =
          n.by * height +
          Math.cos(elapsed * (n.speed * 0.85) + n.phase * 1.2) * 10 +
          parallaxOffsetY;
      }

      // 1. Hairline edges at 10–15% opacity (scaled by route intensity)
      const lineAlpha = 0.145 * intensity;
      ctx.lineWidth = 1.0;
      ctx.strokeStyle = `rgba(148, 163, 184, ${lineAlpha.toFixed(3)})`;
      ctx.beginPath();
      for (const e of AMBIENT_EDGES) {
        const na = nodes[e.a];
        const nb = nodes[e.b];
        ctx.moveTo(na.x, na.y);
        ctx.lineTo(nb.x, nb.y);
      }
      ctx.stroke();

      // 2. ONE slow traveling data pulse every 4–6s (slightly faster while scrolling)
      if (pulse) {
        const e = AMBIENT_EDGES[pulse.edgeIdx];
        const na = pulse.reverse ? nodes[e.b] : nodes[e.a];
        const nb = pulse.reverse ? nodes[e.a] : nodes[e.b];
        const t = pulse.progress;
        const headX = na.x + (nb.x - na.x) * t;
        const headY = na.y + (nb.y - na.y) * t;
        const tailT = Math.max(0, t - 0.24);
        const tailX = na.x + (nb.x - na.x) * tailT;
        const tailY = na.y + (nb.y - na.y) * tailT;
        const fadeEnv = Math.sin(t * Math.PI);
        const pAlpha = 0.45 * fadeEnv * intensity;

        const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
        grad.addColorStop(0, 'rgba(34, 211, 238, 0)');
        grad.addColorStop(1, `rgba(34, 211, 238, ${pAlpha.toFixed(3)})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(headX, headY);
        ctx.stroke();

        const glow = ctx.createRadialGradient(headX, headY, 0, headX, headY, 8);
        glow.addColorStop(0, `rgba(34, 211, 238, ${(0.58 * fadeEnv * intensity).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(headX, headY, 8, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Expanding PING ripples (Hero click empty space)
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const age = nowMs - r.startAt;
        if (age >= r.durationMs) {
          ripples.splice(i, 1);
          continue;
        }
        const prog = age / r.durationMs;
        const eased = 1 - Math.pow(1 - prog, 2.2);
        const radius = eased * r.maxRadius;
        const alpha = (1 - prog) * 0.36;

        ctx.strokeStyle = `rgba(34, 211, 238, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Trigger node flash + latency tag when wave front crosses a node
        for (const n of nodes) {
          const dist = Math.hypot(n.x - r.x, n.y - r.y);
          if (Math.abs(dist - radius) < 26 && nowMs - n.flashAt > 900) {
            n.flashAt = nowMs;
            n.latencyMs = Math.max(1, Math.round(dist / 36));
          }
        }
      }

      // 4. Tiny quiet nodes + ping flash & latency tag (fade after 1.2s)
      ctx.font = '500 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      for (const n of nodes) {
        const flashAge = nowMs - n.flashAt;
        const flashing = flashAge >= 0 && flashAge < 1200;
        const flashEnv = flashing ? Math.max(0, 1 - flashAge / 1200) : 0;

        const dotAlpha = (n.tint === 'slate' ? 0.13 : 0.15) * intensity + flashEnv * 0.78;
        const drawRadius = n.radius + flashEnv * 2.2;

        ctx.fillStyle = flashing
          ? `rgba(34, 211, 238, ${Math.min(1, dotAlpha).toFixed(3)})`
          : n.tint === 'cyan'
            ? `rgba(34, 211, 238, ${dotAlpha.toFixed(3)})`
            : n.tint === 'violet'
              ? `rgba(167, 139, 250, ${dotAlpha.toFixed(3)})`
              : `rgba(226, 232, 240, ${dotAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(n.x, n.y, drawRadius, 0, Math.PI * 2);
        ctx.fill();

        if (flashing) {
          const halo = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, 14);
          halo.addColorStop(0, `rgba(34, 211, 238, ${(flashEnv * 0.42).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(34, 211, 238, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 14, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(165, 243, 252, ${(flashEnv * 0.92).toFixed(3)})`;
          ctx.fillText(`${n.latencyMs} ms`, n.x + 8, n.y - 6);
        }
      }
    };

    resize();
    drawFrame(performance.now());

    window.addEventListener('resize', resize, { passive: true });

    if (!shouldAnimate) {
      return () => {
        unsubPing();
        window.removeEventListener('resize', resize);
      };
    }

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const vel = getAndDecayScrollVelocity(dt);
      const speedBoost = 1 + Math.min(1.6, vel / 650);

      if (pulse) {
        pulse.progress += (dt * speedBoost) / pulse.duration;
        if (pulse.progress >= 1) {
          pulse = null;
          nextPulseIn = nextPulseInterval();
        }
      } else {
        nextPulseIn -= dt * (1 + Math.min(1.2, vel / 900));
        if (nextPulseIn <= 0) {
          let edgeIdx = Math.floor(Math.random() * AMBIENT_EDGES.length);
          if (edgeIdx === lastEdgeIdx && AMBIENT_EDGES.length > 1) {
            edgeIdx = (edgeIdx + 1) % AMBIENT_EDGES.length;
          }
          lastEdgeIdx = edgeIdx;
          pulse = {
            edgeIdx,
            progress: 0,
            duration: 1.9 + Math.random() * 0.5,
            reverse: Math.random() > 0.5,
          };
        }
      }

      drawFrame(now);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      unsubPing();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [disableCanvas, intensity, isHero, shouldAnimate]);

  const blobState = shouldAnimate ? 'running' : 'paused';

  // On hero: radial fade keeps the ambient network concentrated away from left-column hero text
  const networkMaskStyle = isHero
    ? {
        WebkitMaskImage:
          'radial-gradient(ellipse 68% 72% at 76% 42%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 45%, rgba(0,0,0,0) 88%)',
        maskImage:
          'radial-gradient(ellipse 68% 72% at 76% 42%, rgba(0,0,0,1) 0%, rgba(0,0,0,0.75) 45%, rgba(0,0,0,0) 88%)',
      }
    : {
        WebkitMaskImage:
          'radial-gradient(ellipse 85% 85% at 50% 50%, rgba(0,0,0,0.45) 0%, rgba(0,0,0,1) 100%)',
        maskImage:
          'radial-gradient(ellipse 85% 85% at 50% 50%, rgba(0,0,0,0.45) 0%, rgba(0,0,0,1) 100%)',
      };

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="ambient-backdrop"
      data-intensity={isHero ? 'hero' : 'subtle'}
      data-canvas-active={String(!disableCanvas)}
      data-animation-state={shouldAnimate ? 'running' : 'paused'}
      data-static-gradient={String(isLearn)}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#0B0F17]"
    >
      {/* Layer 1: Soft gradient mesh — two slow-drifting blurred blobs (cyan + violet at 6–8%) */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-500 ease-out"
        style={{ opacity: intensity }}
      >
        <div
          className={reducedMotion || isLearn ? '' : 'ambient-blob-a'}
          style={{
            position: 'absolute',
            top: '-12%',
            left: '6%',
            width: '54vw',
            height: '54vw',
            maxWidth: '760px',
            maxHeight: '760px',
            borderRadius: '9999px',
            background:
              'radial-gradient(circle, rgba(34, 211, 238, 0.08) 0%, rgba(34, 211, 238, 0.025) 48%, transparent 72%)',
            filter: 'blur(90px)',
            animationPlayState: blobState,
          }}
        />
        <div
          className={reducedMotion || isLearn ? '' : 'ambient-blob-b'}
          style={{
            position: 'absolute',
            right: '-6%',
            bottom: '-8%',
            width: '52vw',
            height: '52vw',
            maxWidth: '720px',
            maxHeight: '720px',
            borderRadius: '9999px',
            background:
              'radial-gradient(circle, rgba(167, 139, 250, 0.075) 0%, rgba(167, 139, 250, 0.02) 48%, transparent 72%)',
            filter: 'blur(100px)',
            animationPlayState: blobState,
          }}
        />
      </div>

      {/* Layer 2: Faint fine dot grid (3% opacity) */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(rgba(226, 232, 240, 0.03) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Layer 3: Subtle ambient hairline network (disabled on Low quality or reduced motion) */}
      {!disableCanvas && (
        <canvas
          ref={canvasRef}
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={networkMaskStyle}
        />
      )}

      {/* Layer 4: Text-safety vignette so paragraph areas stay darker than perimeter */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 60% at 50% 44%, rgba(11, 15, 23, 0.56) 0%, rgba(11, 15, 23, 0.24) 64%, rgba(11, 15, 23, 0) 100%)',
        }}
      />

      {/* Extra left-column darkening on hero so headline/subcopy never compete with network */}
      {isHero && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(11, 15, 23, 0.6) 0%, rgba(11, 15, 23, 0.28) 44%, rgba(11, 15, 23, 0) 74%)',
          }}
        />
      )}
    </div>
  );
}

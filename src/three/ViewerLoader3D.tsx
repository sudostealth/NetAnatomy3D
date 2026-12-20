import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Html, useProgress } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { mm } from './constants';

interface WireframeSilhouetteProps {
  dimsMm: { width: number; height: number; depth: number };
}

function WireframeSilhouette({ dimsMm }: WireframeSilhouetteProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const w = Math.max(0.08, mm(dimsMm.width));
  const h = Math.max(0.03, mm(dimsMm.height));
  const d = Math.max(0.08, mm(dimsMm.depth));

  useFrame(({ clock }) => {
    const mat = meshRef.current?.material as THREE.MeshBasicMaterial | undefined;
    if (mat) {
      mat.opacity = 0.25 + 0.22 * (0.5 + 0.5 * Math.sin(clock.getElapsedTime() * 2.8));
    }
  });

  return (
    <mesh ref={meshRef} name="viewer-loading-wireframe">
      <boxGeometry args={[w, h, d]} />
      <meshBasicMaterial color="#22d3ee" wireframe transparent opacity={0.38} />
    </mesh>
  );
}

export function ViewerLoader3D({
  dimsMm,
  label,
}: {
  dimsMm: { width: number; height: number; depth: number };
  label?: string;
}) {
  const { active, progress, item } = useProgress();
  const pct = active ? Math.round(progress) : 0;

  return (
    <group>
      <WireframeSilhouette dimsMm={dimsMm} />
      <Html center distanceFactor={1.8}>
        <div
          data-testid="viewer-3d-loader"
          className="pointer-events-none flex min-w-[180px] flex-col items-center gap-2 rounded-[12px] border border-[#22D3EE]/30 bg-[#0B0F17]/92 px-4 py-3 text-center shadow-[0_8px_28px_rgba(0,0,0,0.45)]"
        >
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full origin-left bg-[#22D3EE] transition-transform duration-200 ease-out"
              style={{ transform: `scaleX(${Math.max(0.08, pct / 100)})` }}
            />
          </div>
          <div className="flex w-full items-center justify-between gap-3 font-mono text-[10.5px] text-slate-300">
            <span className="truncate">{label || (item ? item.split('/').pop() : 'Preparing 3D')}</span>
            <span className="text-[#22D3EE] tabular-nums">{pct}%</span>
          </div>
        </div>
      </Html>
    </group>
  );
}

/**
 * Compiles scene shaders asynchronously on real GPUs after the device model mounts
 * to eliminate first-frame stutter. Skipped on software WebGL to avoid timeouts.
 */
export function ShaderWarmup({
  isSoftwareGl,
  triggerKey,
}: {
  isSoftwareGl: boolean;
  triggerKey: string;
}) {
  const { gl, scene, camera, invalidate } = useThree();

  useEffect(() => {
    if (isSoftwareGl) return;
    let cancelled = false;
    const anyGl = gl as THREE.WebGLRenderer & {
      compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<void>;
    };
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      if (typeof anyGl.compileAsync === 'function') {
        void anyGl.compileAsync(scene, camera).then(() => {
          if (!cancelled) invalidate();
        }).catch(() => {
          // ignore if context lost during route change
        });
      }
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [camera, gl, invalidate, isSoftwareGl, scene, triggerKey]);

  return null;
}

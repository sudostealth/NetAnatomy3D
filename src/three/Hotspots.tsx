import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import type { DeviceHotspotView } from '../data/loader';
import { mm } from './constants';
import { useAppStore } from '../store/useAppStore';
import { useLocale } from '../lib/i18nFormat';

export type HotspotOverlayRefMap = MutableRefObject<Map<string, HTMLDivElement | null>>;

interface HotspotsProps {
  hotspots: DeviceHotspotView[];
  overlayRefs: HotspotOverlayRefMap;
}

const TEMP_WORLD_POS = new THREE.Vector3();
const TEMP_PROJ = new THREE.Vector3();
const TEMP_WORLD_NORM = new THREE.Vector3();
const TEMP_CAM_FWD = new THREE.Vector3();
const TEMP_TO_CAM = new THREE.Vector3();
const TEMP_MAT3 = new THREE.Matrix3();

function useVisibleHotspots(hotspots: DeviceHotspotView[]) {
  const measureMode = useAppStore((s) => s.measureMode);
  const layers = useAppStore((s) => s.layers);

  return useMemo(() => {
    if (measureMode) return [];
    return hotspots.filter((h) => {
      if (h.kind === 'led') return layers.leds;
      if (h.kind === 'hardware') return layers.body || layers.ports;
      return layers.ports;
    });
  }, [hotspots, layers.body, layers.leds, layers.ports, measureMode]);
}

/**
 * 3D anchor layer inside R3F <Canvas>. Renders 1.15 mm surface indicator dots
 * and projects hotspot screen coordinates directly onto DOM overlay refs
 * (avoiding drei <Html> createRoot/unmount races in React 19).
 */
export function Hotspots({ hotspots, overlayRefs }: HotspotsProps) {
  const { invalidate, size } = useThree();
  const layerRef = useRef<THREE.Group>(null);
  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const hoveredHotspotId = useAppStore((s) => s.hoveredHotspotId);

  const visibleHotspots = useVisibleHotspots(hotspots);

  const computedHotspots = useMemo(() => {
    return visibleHotspots.map((hotspot) => {
      const n = new THREE.Vector3(...hotspot.normal);
      if (n.lengthSq() < 0.0001) {
        n.set(0, 0, 1);
      } else {
        n.normalize();
      }
      const localPos = new THREE.Vector3(
        mm(hotspot.position[0]),
        mm(hotspot.position[1]),
        mm(hotspot.position[2]),
      ).addScaledVector(n, 0.018);

      return { hotspot, localPos, localNormal: n };
    });
  }, [visibleHotspots]);

  useEffect(() => {
    invalidate();
  }, [computedHotspots, hoveredHotspotId, invalidate, selectedHotspotId, size.height, size.width]);

  useFrame(({ camera, size: vpSize }) => {
    if (!layerRef.current || computedHotspots.length === 0) return;

    layerRef.current.updateWorldMatrix(true, false);
    const layerMatrix = layerRef.current.matrixWorld;
    TEMP_MAT3.getNormalMatrix(layerMatrix);

    const isOrtho = Boolean((camera as THREE.OrthographicCamera).isOrthographicCamera);
    camera.getWorldDirection(TEMP_CAM_FWD);

    const state = useAppStore.getState();
    const selId = state.selectedHotspotId;
    const hovId = state.hoveredHotspotId;

    for (let i = 0; i < computedHotspots.length; i++) {
      const { hotspot, localPos, localNormal } = computedHotspots[i];
      const el = overlayRefs.current.get(hotspot.id);
      if (!el) continue;

      TEMP_WORLD_POS.copy(localPos).applyMatrix4(layerMatrix);
      TEMP_WORLD_NORM.copy(localNormal).applyMatrix3(TEMP_MAT3).normalize();

      if (isOrtho) {
        TEMP_TO_CAM.copy(TEMP_CAM_FWD).negate();
      } else {
        TEMP_TO_CAM.copy(camera.position).sub(TEMP_WORLD_POS);
        const forwardDist = -TEMP_TO_CAM.dot(TEMP_CAM_FWD);
        if (forwardDist <= 0.01) {
          el.style.display = 'none';
          continue;
        }
        TEMP_TO_CAM.normalize();
      }

      TEMP_PROJ.copy(TEMP_WORLD_POS).project(camera);
      if (
        !Number.isFinite(TEMP_PROJ.x) ||
        !Number.isFinite(TEMP_PROJ.y) ||
        TEMP_PROJ.z < -1.05 ||
        TEMP_PROJ.z > 1.05 ||
        TEMP_PROJ.x < -1.15 ||
        TEMP_PROJ.x > 1.15 ||
        TEMP_PROJ.y < -1.15 ||
        TEMP_PROJ.y > 1.15
      ) {
        el.style.display = 'none';
        continue;
      }

      const x = (TEMP_PROJ.x * 0.5 + 0.5) * vpSize.width;
      const y = (-TEMP_PROJ.y * 0.5 + 0.5) * vpSize.height;

      const facingDot = TEMP_WORLD_NORM.dot(TEMP_TO_CAM);
      const occluded = facingDot < 0.06;
      const active = selId === hotspot.id || hovId === hotspot.id;

      el.style.display = 'flex';
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.opacity = active ? '1' : occluded ? '0.16' : '0.96';
      el.style.pointerEvents = occluded && !active ? 'none' : 'auto';
      el.style.zIndex = active ? '30' : occluded ? '5' : '15';
    }
  });

  if (computedHotspots.length === 0) return null;

  return (
    <group ref={layerRef} name="hotspots-layer">
      {computedHotspots.map(({ hotspot, localPos }) => {
        const active = selectedHotspotId === hotspot.id || hoveredHotspotId === hotspot.id;
        return (
          <mesh key={hotspot.id} position={localPos}>
            <sphereGeometry args={[mm(1.15), 8, 8]} />
            <meshBasicMaterial
              color={active ? '#22d3ee' : '#94a3b8'}
              transparent
              opacity={active ? 0.95 : 0.7}
              toneMapped={false}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/**
 * Pure React DOM sibling overlay projected in sync with <Hotspots>.
 */
export function HotspotsOverlay({ hotspots, overlayRefs }: HotspotsProps) {
  const { n } = useLocale('device');
  const selectedHotspotId = useAppStore((s) => s.selectedHotspotId);
  const hoveredHotspotId = useAppStore((s) => s.hoveredHotspotId);
  const setSelectedHotspotId = useAppStore((s) => s.setSelectedHotspotId);
  const setHoveredHotspotId = useAppStore((s) => s.setHoveredHotspotId);
  const setHoveredFaceElementId = useAppStore((s) => s.setHoveredFaceElementId);

  const visibleHotspots = useVisibleHotspots(hotspots);

  if (visibleHotspots.length === 0) return null;

  const handleHover = (id: string | null) => {
    setHoveredHotspotId(id);
    setHoveredFaceElementId(id);
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {visibleHotspots.map((hotspot, idx) => {
        const indexNumber = idx + 1;
        const isSelected = selectedHotspotId === hotspot.id;
        const isHovered = hoveredHotspotId === hotspot.id;
        const pinClass = isSelected
          ? 'border-cyan-200 bg-cyan-400 text-slate-950 shadow-[0_0_10px_rgba(34,211,238,0.75)] scale-110'
          : isHovered
            ? 'border-cyan-300 bg-slate-900/95 text-cyan-200 shadow-[0_0_8px_rgba(34,211,238,0.45)] scale-105'
            : 'border-slate-400/70 bg-[#070b14]/90 text-slate-200 hover:border-cyan-300 hover:text-cyan-200';

        return (
          <div
            key={hotspot.id}
            ref={(node) => {
              if (node) {
                overlayRefs.current.set(hotspot.id, node);
              } else {
                overlayRefs.current.delete(hotspot.id);
              }
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 items-center justify-center"
          >
            <button
              type="button"
              aria-label={`Hotspot ${indexNumber}: ${hotspot.label}`}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedHotspotId(hotspot.id);
              }}
              onMouseEnter={() => handleHover(hotspot.id)}
              onMouseLeave={() => handleHover(null)}
              className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full border px-1 font-mono text-[9px] font-bold leading-none transition-colors duration-150 select-none cursor-pointer ${pinClass}`}
            >
              {n(indexNumber)}
            </button>

            {(isHovered || isSelected) && (
              <div className="pointer-events-none absolute left-1/2 bottom-full mb-1 -translate-x-1/2 select-none flex flex-col items-center">
                <div className="rounded border border-cyan-400/55 bg-[#070b14]/95 px-2.5 py-1 text-[11px] text-slate-100 shadow-lg whitespace-nowrap">
                  <div className="font-semibold text-cyan-300">{hotspot.label}</div>
                  <div className="font-mono text-[9.5px] uppercase text-slate-400">
                    #{n(indexNumber)} · {hotspot.kind}
                  </div>
                </div>
                <svg width="2" height="12" viewBox="0 0 2 12" className="overflow-visible" aria-hidden="true">
                  <line x1="1" y1="0" x2="1" y2="12" stroke="#22d3ee" strokeWidth="1.25" strokeOpacity="0.8" />
                </svg>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

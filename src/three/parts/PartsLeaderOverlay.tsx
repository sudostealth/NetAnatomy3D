import { useEffect, useMemo, useRef, useState } from 'react';
import { animate, createDrawable, stagger, ANIME_EASES, useMotionReduced } from '../../anim';
import type { DevicePartsTree } from '../../data/partsTreeSchema';
import { useAppStore } from '../../store/useAppStore';
import { useLocale } from '../../lib/i18nFormat';
import {
  subscribeProjectedParts,
  type ProjectedPartPoint,
} from './partsProjectionBus';

interface PartsLeaderOverlayProps {
  tree: DevicePartsTree;
}

/**
 * Pure HTML + SVG leader-line overlay rendered outside WebGL so Bangla (বাংলা)
 * typography stays crisp with zero SDF/troika glyph failures.
 * Never uses backdrop-blur over WebGL.
 */
export function PartsLeaderOverlay({ tree }: PartsLeaderOverlayProps) {
  const { isBn, n } = useLocale('device');
  const reduced = useMotionReduced();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [overlayWidth, setOverlayWidth] = useState(900);
  const [points, setPoints] = useState<ProjectedPartPoint[]>([]);
  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const assemblyMode = useAppStore((s) => s.assemblyMode);
  const hoveredPartId = useAppStore((s) => s.explodedPartHoverId);
  const selectedPartId = useAppStore((s) => s.selectedPartId);
  const setHoveredPartId = useAppStore((s) => s.setExplodedPartHoverId);
  const setSelectedPartId = useAppStore((s) => s.setSelectedPartId);

  useEffect(() => {
    return subscribeProjectedParts(setPoints);
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setOverlayWidth(el.clientWidth || 900);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const active = assemblyMode || explodeAmount > 0.1;

  useEffect(() => {
    if (!active || reduced || !svgRef.current) return;
    const lines = svgRef.current.querySelectorAll('.leader-draw');
    if (lines.length === 0) return;
    const drawables = createDrawable(lines);
    const anim = animate(drawables, {
      draw: ['0 0', '0 1'],
      duration: 420,
      delay: stagger(32, { from: 'first' }),
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [active, reduced, tree.deviceId]);

  const partMap = useMemo(() => {
    const m = new Map(tree.parts.map((p) => [p.id, p]));
    return m;
  }, [tree.parts]);

  const activeFocusPart = useMemo(() => {
    const id = hoveredPartId ?? selectedPartId;
    return id ? partMap.get(id) ?? null : null;
  }, [hoveredPartId, partMap, selectedPartId]);

  if (!active || points.length === 0) return null;

  const visiblePts = points.filter((p) => p.visible);

  // Split into left/right rails by anchor X around viewport midpoint to avoid overlap
  const layoutItems = (() => {
    if (visiblePts.length === 0) return [];
    const sortedByX = [...visiblePts].sort((a, b) => a.x - b.x);
    const midIdx = Math.ceil(sortedByX.length / 2);
    const leftPts = sortedByX.slice(0, midIdx).sort((a, b) => a.y - b.y);
    const rightPts = sortedByX.slice(midIdx).sort((a, b) => a.y - b.y);

    const resolveRailY = (items: ProjectedPartPoint[]) => {
      const gap = 30;
      const topPad = 56;
      const placed: Array<{ pt: ProjectedPartPoint; ly: number }> = [];
      let prevY = topPad - gap;
      for (const pt of items) {
        const ly = Math.max(pt.y, prevY + gap);
        placed.push({ pt, ly });
        prevY = ly;
      }
      return placed;
    };

    const leftPlaced = resolveRailY(leftPts).map((it) => ({ ...it, side: 'left' as const }));
    const rightPlaced = resolveRailY(rightPts).map((it) => ({ ...it, side: 'right' as const }));
    return [...leftPlaced, ...rightPlaced];
  })();

  const leftEdgeX = 210;
  const rightEdgeX = Math.max(leftEdgeX + 60, overlayWidth - 210);

  return (
    <div
      ref={containerRef}
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
      aria-label={isBn ? 'অংশের লেবেল ও নির্দেশিকা' : 'Exploded parts leader labels'}
    >
      {/* Subtle generic disclaimer chip when layout is illustrative */}
      {!tree.documentedLayout && (
        <div className="pointer-events-none absolute top-3 left-3 rounded-full border border-[#FBBF24]/40 bg-[#0B0F17]/92 px-3 py-1 text-[13px] text-[#FDE68A]">
          {isBn
            ? 'সাধারণ অভ্যন্তরীণ লেআউট (উদাহরণস্বরূপ)'
            : 'Generic internal layout (illustrative)'}
        </div>
      )}

      {/* SVG Elbow Leader lines connecting anchor dots to non-overlapping side rail pills */}
      <svg ref={svgRef} className="absolute inset-0 h-full w-full" aria-hidden="true">
        {layoutItems.map(({ pt, ly, side }) => {
          const isFocused = hoveredPartId === pt.id || selectedPartId === pt.id;
          const stroke = isFocused ? '#22D3EE' : 'rgba(148,163,184,0.42)';
          const polylinePoints =
            side === 'left'
              ? `${pt.x},${pt.y} ${Math.max(leftEdgeX + 12, pt.x - 18)},${ly} ${leftEdgeX},${ly}`
              : `${pt.x},${pt.y} ${Math.min(rightEdgeX - 12, pt.x + 18)},${ly} ${rightEdgeX},${ly}`;
          return (
            <g key={pt.id}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isFocused ? 4 : 2.8}
                fill={isFocused ? '#22D3EE' : 'rgba(226,232,240,0.75)'}
              />
              <polyline
                className="leader-draw"
                points={polylinePoints}
                fill="none"
                stroke={stroke}
                strokeWidth={isFocused ? 1.8 : 1}
              />
            </g>
          );
        })}
      </svg>

      {/* Non-overlapping left & right HTML label rails (crisp Bangla fonts) */}
      <div className="pointer-events-none absolute inset-y-0 left-3 w-[198px]">
        {layoutItems
          .filter((it) => it.side === 'left')
          .map(({ pt, ly }) => {
            const part = partMap.get(pt.id);
            if (!part) return null;
            const isFocused = hoveredPartId === pt.id || selectedPartId === pt.id;
            const label = isBn ? part.name.bn : part.name.en;
            return (
              <button
                key={pt.id}
                type="button"
                onMouseEnter={() => setHoveredPartId(pt.id)}
                onMouseLeave={() => setHoveredPartId(null)}
                onClick={() => setSelectedPartId(selectedPartId === pt.id ? null : pt.id)}
                style={{ top: `${ly}px`, transform: 'translateY(-50%)' }}
                className={`pointer-events-auto absolute left-0 flex max-w-[198px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isFocused
                    ? 'z-20 border-[#22D3EE] bg-[#0B0F17]/95 text-[#22D3EE]'
                    : 'border-white/15 bg-[#0B0F17]/88 text-slate-200 hover:border-[#22D3EE]/60'
                }`}
              >
                <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#22D3EE]/20 font-mono text-[13px] font-bold text-[#22D3EE] tabular-nums">
                  {n(pt.order)}
                </span>
                <span className="truncate">{label}</span>
                {!part.documented && (
                  <span
                    title={isBn ? 'উদাহরণস্বরূপ অবস্থান' : 'Generic illustrative part'}
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]"
                  />
                )}
              </button>
            );
          })}
      </div>

      <div className="pointer-events-none absolute inset-y-0 right-3 w-[198px]">
        {layoutItems
          .filter((it) => it.side === 'right')
          .map(({ pt, ly }) => {
            const part = partMap.get(pt.id);
            if (!part) return null;
            const isFocused = hoveredPartId === pt.id || selectedPartId === pt.id;
            const label = isBn ? part.name.bn : part.name.en;
            return (
              <button
                key={pt.id}
                type="button"
                onMouseEnter={() => setHoveredPartId(pt.id)}
                onMouseLeave={() => setHoveredPartId(null)}
                onClick={() => setSelectedPartId(selectedPartId === pt.id ? null : pt.id)}
                style={{ top: `${ly}px`, transform: 'translateY(-50%)' }}
                className={`pointer-events-auto absolute right-0 flex max-w-[198px] items-center gap-1.5 rounded-full border px-2 py-0.5 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isFocused
                    ? 'z-20 border-[#22D3EE] bg-[#0B0F17]/95 text-[#22D3EE]'
                    : 'border-white/15 bg-[#0B0F17]/88 text-slate-200 hover:border-[#22D3EE]/60'
                }`}
              >
                <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#22D3EE]/20 font-mono text-[13px] font-bold text-[#22D3EE] tabular-nums">
                  {n(pt.order)}
                </span>
                <span className="truncate">{label}</span>
                {!part.documented && (
                  <span
                    title={isBn ? 'উদাহরণস্বরূপ অবস্থান' : 'Generic illustrative part'}
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]"
                  />
                )}
              </button>
            );
          })}
      </div>

      {/* Compact Hover / Selection Info Card */}
      {activeFocusPart && (
        <div
          data-testid="part-hover-card"
          className="pointer-events-auto absolute bottom-20 left-4 z-20 max-w-xs rounded-[14px] border border-[#22D3EE]/40 bg-[#0B0F17]/95 p-3.5 text-xs text-slate-200 space-y-1.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="font-semibold text-slate-100">
              {n(activeFocusPart.assemblyOrder)}. {isBn ? activeFocusPart.name.bn : activeFocusPart.name.en}
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[13px] font-medium shrink-0 ${
                activeFocusPart.documented
                  ? 'bg-[#34D399]/15 text-[#34D399]'
                  : 'bg-[#FBBF24]/15 text-[#FDE68A]'
              }`}
            >
              {activeFocusPart.documented
                ? isBn
                  ? 'যাচাইকৃত'
                  : 'Verified'
                : isBn
                  ? 'জেনেরিক'
                  : 'Generic'}
            </span>
          </div>
          <p className="text-[13px] leading-relaxed text-slate-300">
            {isBn ? activeFocusPart.function.bn : activeFocusPart.function.en}
          </p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-white/[0.08] pt-2 text-[13px]">
            <div>
              <dt className="text-[var(--text-muted)]">{isBn ? 'স্পেক' : 'Spec'}</dt>
              <dd className="font-mono text-slate-200 truncate">{activeFocusPart.keySpec}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{isBn ? 'উপাদান' : 'Material'}</dt>
              <dd className="text-slate-200 truncate">{activeFocusPart.material}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{isBn ? 'ফাস্টেনার' : 'Fasteners'}</dt>
              <dd className="text-slate-200 truncate">{activeFocusPart.fasteners}</dd>
            </div>
            <div>
              <dt className="text-[var(--text-muted)]">{isBn ? 'টুল' : 'Tool'}</dt>
              <dd className="text-slate-200 truncate">{activeFocusPart.tool}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}

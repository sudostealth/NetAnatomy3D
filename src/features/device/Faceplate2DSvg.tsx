import { useMemo } from 'react';
import { Upload } from 'lucide-react';
import { expandReferenceElement } from '../../data/referenceLoader';
import type { ReferenceDevice, ReferenceElement } from '../../data/referenceSchema';
import type { DeviceHotspotView } from '../../data/loader';
import type { FaceName } from '../../data/schemas';
import { FACE_LABELS, FACE_NAMES } from '../../three/builders/chassis/faceCoordinates';
import { useAppStore } from '../../store/useAppStore';

interface Faceplate2DSvgProps {
  deviceName: string;
  deviceUnverified?: boolean;
  reference?: ReferenceDevice;
  hotspots: DeviceHotspotView[];
  activeFace: FaceName;
  selectedHotspotId: string | null;
  hoveredHotspotId: string | null;
  onSelectFace: (face: FaceName) => void;
  onSelectCallout: (hotspotId: string, face: FaceName) => void;
  onHoverCallout: (hotspotId: string | null) => void;
  onRequestReport?: (face: FaceName) => void;
}

function resolveCalloutForElement(
  el: ReferenceElement,
  face: FaceName,
  hotspotIndexById: Map<string, { hotspot: DeviceHotspotView; indexNumber: number }>,
): { hotspotId: string; indexNumber: number } | null {
  const parsed = expandReferenceElement(el, face);
  const direct =
    hotspotIndexById.get(parsed.linkedId) ?? hotspotIndexById.get(el.id);
  if (direct) {
    return { hotspotId: direct.hotspot.id, indexNumber: direct.indexNumber };
  }
  return null;
}

export function Faceplate2DSvg({
  deviceName,
  reference,
  hotspots,
  activeFace,
  selectedHotspotId,
  hoveredHotspotId,
  onSelectFace,
  onSelectCallout,
  onHoverCallout,
  onRequestReport,
}: Faceplate2DSvgProps) {
  const theme = useAppStore((s) => s.theme);
  const isLight = theme === 'light';
  const cadBg = isLight ? '#F8FAFC' : '#060c18';
  const cadLine = isLight ? '#0E7490' : '#38bdf8';
  const cadDimText = isLight ? '#0E7490' : '#7dd3fc';
  const cadShellFill = isLight ? '#E8EEF5' : '#0d1726';
  const cadEarFill = isLight ? '#DCE4EE' : '#131f31';
  const cadPanelFill = isLight ? '#CBD5E1' : '#070b14';
  const cadLabelFill = isLight ? '#334155' : '#94a3b8';

  const hotspotIndexById = useMemo(() => {
    const map = new Map<string, { hotspot: DeviceHotspotView; indexNumber: number }>();
    hotspots.forEach((h, idx) => {
      map.set(h.id, { hotspot: h, indexNumber: idx + 1 });
    });
    return map;
  }, [hotspots]);

  const faceData = reference?.faces[activeFace];

  const padX = 24;
  const padTop = 22;
  const padBottom = 18;
  const faceW = faceData?.widthMM ?? 180;
  const faceH = faceData?.heightMM ?? 44;

  // Include space for EIA rack ears if present on front face
  const hasRackEars = Boolean(
    faceData?.elements.some((el) => el.kind === 'rack-ear'),
  );
  const earPad = hasRackEars ? 22 : 0;
  const svgW = faceW + padX * 2 + earPad * 2;
  const svgH = Math.max(faceH + padTop + padBottom, 76);

  const originX = padX + earPad;
  const originY = padTop + Math.max(0, (svgH - padTop - padBottom - faceH) / 2);

  // Flip reference bottom-left Y (mm up) to SVG top-left Y (down)
  const toSvgX = (xMm: number) => originX + xMm;
  const toSvgY = (yMm: number) => originY + (faceH - yMm);

  const callouts = useMemo(() => {
    if (!faceData || faceData.coverageStatus === 'missing') return [];
    const seen = new Set<string>();
    const list: Array<{
      hotspotId: string;
      indexNumber: number;
      label: string;
      svgX: number;
      svgY: number;
    }> = [];

    for (const el of faceData.elements) {
      const match = resolveCalloutForElement(el, activeFace, hotspotIndexById);
      if (!match || seen.has(match.hotspotId)) continue;
      seen.add(match.hotspotId);
      list.push({
        hotspotId: match.hotspotId,
        indexNumber: match.indexNumber,
        label: el.label || match.hotspotId,
        svgX: originX + el.position.x,
        svgY: originY + (faceH - el.position.y),
      });
    }
    return list;
  }, [activeFace, faceData, faceH, hotspotIndexById, originX, originY]);

  const isMissingFace = !faceData || faceData.coverageStatus === 'missing';

  return (
    <div className="rounded-[12px] border border-white/[0.06] bg-[#0B0F17]/90 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-slate-200">
            2D Faceplate · {FACE_LABELS[activeFace]}
          </div>
          <p className="font-mono text-[13px] text-slate-400 tabular-nums">
            {faceW.toFixed(1)} × {faceH.toFixed(1)} mm · Click a callout to focus 3D
          </p>
        </div>

        <div className="flex flex-wrap gap-1" role="group" aria-label="2D faceplate face selector">
          {FACE_NAMES.map((face) => {
            const missing = reference?.faces[face].coverageStatus === 'missing';
            const active = face === activeFace;
            return (
              <button
                key={face}
                type="button"
                onClick={() => onSelectFace(face)}
                className={`rounded-[6px] px-1.5 py-0.5 font-mono text-[13px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#22D3EE] text-[#0B0F17] font-semibold'
                    : missing
                      ? 'bg-[#172033]/60 text-[var(--text-muted)] hover:text-slate-300'
                      : 'bg-[#172033] text-slate-300 hover:text-white'
                }`}
              >
                {FACE_LABELS[face]}
              </button>
            );
          })}
        </div>
      </div>

      {isMissingFace ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-white/[0.12] bg-[#111827]/50 px-4 py-8 text-center">
          <p className="text-xs font-medium text-slate-300">
            Reference photo needed ({FACE_LABELS[activeFace]} face)
          </p>
          <p className="max-w-[36ch] text-[13px] text-[var(--text-muted)]">
            This face is kept blank until verified datasheet art or a field photo is supplied.
          </p>
          {onRequestReport && (
            <button
              type="button"
              onClick={() => onRequestReport(activeFace)}
              className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Submit reference / report
            </button>
          )}
        </div>
      ) : (
      <div
        className={`overflow-hidden rounded-[10px] border p-2 ${
          isLight ? 'border-slate-300/80 bg-[#F8FAFC]' : 'border-white/[0.06] bg-[#060c18]'
        }`}
      >
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto max-h-[210px]"
          role="img"
          aria-label={`2D orthographic ${activeFace} faceplate blueprint for ${deviceName}`}
        >

          {/* Top Width Dimension Line */}
          <line
            x1={originX}
            y1={originY - 9}
            x2={originX + faceW}
            y2={originY - 9}
            stroke={cadLine}
            strokeWidth="0.7"
            strokeOpacity="0.7"
          />
          <line
            x1={originX}
            y1={originY - 12}
            x2={originX}
            y2={originY - 5}
            stroke={cadLine}
            strokeWidth="0.7"
          />
          <line
            x1={originX + faceW}
            y1={originY - 12}
            x2={originX + faceW}
            y2={originY - 5}
            stroke={cadLine}
            strokeWidth="0.7"
          />
          <rect
            x={originX + faceW / 2 - 22}
            y={originY - 15}
            width="44"
            height="10"
            rx="2"
            fill={cadBg}
          />
          <text
            x={originX + faceW / 2}
            y={originY - 8}
            textAnchor="middle"
            fill={cadDimText}
            fontSize="6.2"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            {faceW.toFixed(0)} mm
          </text>

          {/* Left Height Dimension Line */}
          <line
            x1={originX - 10}
            y1={originY}
            x2={originX - 10}
            y2={originY + faceH}
            stroke={cadLine}
            strokeWidth="0.7"
            strokeOpacity="0.7"
          />
          <text
            x={originX - 12}
            y={originY + faceH / 2 + 2}
            textAnchor="end"
            fill={cadDimText}
            fontSize="5.6"
            fontFamily="JetBrains Mono, ui-monospace, monospace"
          >
            {faceH.toFixed(0)}
          </text>

          {/* Active Face Elements */}
          {faceData && (
            <g>
              {/* Main Face Shell Outline */}
              <rect
                x={originX}
                y={originY}
                width={faceW}
                height={faceH}
                rx="2"
                fill={cadShellFill}
                stroke={cadLine}
                strokeWidth="0.9"
              />

              {/* Physical Elements */}
              {faceData.elements.map((el) => {
                if (el.kind === 'logo-area') {
                  const x = toSvgX(el.position.x) - el.size.widthMM / 2;
                  const y = toSvgY(el.position.y) - el.size.heightMM / 2;
                  return (
                    <rect
                      key={el.id}
                      x={x}
                      y={y}
                      width={el.size.widthMM}
                      height={el.size.heightMM}
                      fill="none"
                      stroke="#475569"
                      strokeWidth="0.4"
                      strokeDasharray="2 2"
                    />
                  );
                }

                const parsed = expandReferenceElement(el, activeFace);
                const cx = toSvgX(el.position.x);
                const cy = toSvgY(el.position.y);

                if (el.kind === 'rack-ear') {
                  const isLeft = el.position.x < faceW / 2;
                  const earW = Math.min(19, el.size.widthMM);
                  const earX = isLeft ? originX - earW : originX + faceW;
                  return (
                    <rect
                      key={el.id}
                      x={earX}
                      y={originY + 1}
                      width={earW}
                      height={Math.max(6, faceH - 2)}
                      fill={cadEarFill}
                      stroke="#64748b"
                      strokeWidth="0.7"
                    />
                  );
                }

                if (el.kind === 'vent') {
                  return (
                    <rect
                      key={el.id}
                      x={cx - el.size.widthMM / 2}
                      y={cy - el.size.heightMM / 2}
                      width={el.size.widthMM}
                      height={el.size.heightMM}
                      rx="1"
                      fill={cadPanelFill}
                      stroke="#475569"
                      strokeWidth="0.5"
                      strokeDasharray="1.5 1.2"
                    />
                  );
                }

                if (el.kind === 'fan') {
                  const r = Math.min(el.size.widthMM, el.size.heightMM) / 2;
                  return (
                    <g key={el.id}>
                      <rect
                        x={cx - el.size.widthMM / 2}
                        y={cy - el.size.heightMM / 2}
                        width={el.size.widthMM}
                        height={el.size.heightMM}
                        rx="1.5"
                        fill={cadEarFill}
                        stroke="#64748b"
                        strokeWidth="0.6"
                      />
                      <circle cx={cx} cy={cy} r={r * 0.78} fill={cadPanelFill} stroke={isLight ? '#475569' : '#94a3b8'} strokeWidth="0.6" />
                      <circle cx={cx} cy={cy} r={r * 0.22} fill="#475569" />
                    </g>
                  );
                }

                if (el.kind === 'psu') {
                  return (
                    <g key={el.id}>
                      <rect
                        x={cx - el.size.widthMM / 2}
                        y={cy - el.size.heightMM / 2}
                        width={el.size.widthMM}
                        height={el.size.heightMM}
                        rx="1.5"
                        fill={cadEarFill}
                        stroke={isLight ? '#475569' : '#94a3b8'}
                        strokeWidth="0.7"
                      />
                      <rect
                        x={cx - 7}
                        y={cy - 5}
                        width="14"
                        height="10"
                        rx="1"
                        fill={cadPanelFill}
                        stroke="#64748b"
                        strokeWidth="0.5"
                      />
                    </g>
                  );
                }

                if (el.kind === 'led') {
                  const strokeCol =
                    el.color.toLowerCase().includes('red')
                      ? '#ef4444'
                      : el.color.toLowerCase().includes('amber')
                        ? '#f59e0b'
                        : el.color.toLowerCase().includes('blue') || el.color.toLowerCase().includes('cyan')
                          ? '#22d3ee'
                          : '#22c55e';
                  return (
                    <g key={el.id}>
                      <rect
                        x={cx - el.size.widthMM / 2}
                        y={cy - el.size.heightMM / 2}
                        width={Math.max(el.size.widthMM, 3)}
                        height={Math.max(el.size.heightMM, 3)}
                        rx="1"
                        fill={strokeCol}
                        fillOpacity="0.35"
                        stroke={strokeCol}
                        strokeWidth="0.6"
                      />
                    </g>
                  );
                }

                if (el.kind === 'antenna') {
                  return (
                    <circle
                      key={el.id}
                      cx={cx}
                      cy={cy}
                      r={Math.max(2.5, Math.min(el.size.widthMM, el.size.heightMM) / 2)}
                      fill="#1e293b"
                      stroke="#94a3b8"
                      strokeWidth="0.7"
                    />
                  );
                }

                // Ports, SFP cages, console, usb, dc-jack, sticker, switches, buttons
                return (
                  <g key={el.id}>
                    {parsed.instances.map((inst) => {
                      const ix = cx + inst.dxMm;
                      const iy = cy - inst.dyMm;
                      const w = Math.max(inst.cellWidthMM, 3.2);
                      const h = Math.max(inst.cellHeightMM, 3.2);
                      const fill =
                        parsed.subtype === 'scApc' || parsed.subtype === 'pon-sc'
                          ? '#14532d'
                          : parsed.subtype === 'scUpc'
                            ? '#1e3a8a'
                            : el.kind === 'console'
                              ? '#164e63'
                              : el.kind === 'sticker'
                                ? '#e2e8f0'
                                : '#09111d';
                      const stroke =
                        el.kind === 'sfp-cage'
                          ? '#cbd5e1'
                          : parsed.subtype === 'scApc'
                            ? '#22c55e'
                            : el.kind === 'console'
                              ? '#22d3ee'
                              : '#94a3b8';

                      return el.shape === 'round' ? (
                        <circle
                          key={`${el.id}-${inst.instanceIndex}`}
                          cx={ix}
                          cy={iy}
                          r={Math.min(w, h) / 2}
                          fill={fill}
                          stroke={stroke}
                          strokeWidth="0.7"
                        />
                      ) : (
                        <rect
                          key={`${el.id}-${inst.instanceIndex}`}
                          x={ix - w / 2}
                          y={iy - h / 2}
                          width={w}
                          height={h}
                          rx="0.9"
                          fill={fill}
                          stroke={stroke}
                          strokeWidth="0.7"
                        />
                      );
                    })}
                    {el.label && el.kind !== 'screw' && el.kind !== 'mounting-hole' && (
                      <text
                        x={cx}
                        y={Math.min(originY + faceH - 1.5, cy + el.size.heightMM / 2 + 5.2)}
                        textAnchor="middle"
                        fill={cadLabelFill}
                        fontSize="3.8"
                        fontFamily="JetBrains Mono, ui-monospace, monospace"
                      >
                        {el.label.slice(0, 12)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Interactive Numbered Callout Pins Synced 1:1 with 3D Hotspots */}
              {callouts.map((c) => {
                const selected = selectedHotspotId === c.hotspotId;
                const hovered = hoveredHotspotId === c.hotspotId;
                const radius = Math.max(4.6, Math.min(7.2, faceW * 0.024));
                return (
                  <g
                    key={c.hotspotId}
                    role="button"
                    tabIndex={0}
                    aria-label={`2D Callout ${c.indexNumber}: ${c.label}`}
                    onClick={() => onSelectCallout(c.hotspotId, activeFace)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectCallout(c.hotspotId, activeFace);
                      }
                    }}
                    onMouseEnter={() => onHoverCallout(c.hotspotId)}
                    onMouseLeave={() => onHoverCallout(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={c.svgX}
                      cy={c.svgY}
                      r={radius}
                      fill={
                        selected
                          ? isLight ? '#0E7490' : '#22d3ee'
                          : hovered
                            ? '#0284c7'
                            : isLight ? '#0F172A' : '#070b14'
                      }
                      fillOpacity={selected ? 0.98 : 0.92}
                      stroke={selected || hovered ? (isLight ? '#0891b2' : '#a5f3fc') : cadLine}
                      strokeWidth={selected ? 1.1 : 0.7}
                    />
                    <text
                      x={c.svgX}
                      y={c.svgY + radius * 0.34}
                      textAnchor="middle"
                      fill={selected ? (isLight ? '#FFFFFF' : '#070b14') : '#e0f2fe'}
                      fontSize={radius * 0.95}
                      fontWeight="700"
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                    >
                      {c.indexNumber}
                    </text>
                  </g>
                );
              })}
            </g>
          )}
        </svg>
      </div>
      )}
    </div>
  );
}

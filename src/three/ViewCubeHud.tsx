import { useState } from 'react';
import { Camera, DraftingCompass, Layers, Orbit, Ruler, Tag, X } from 'lucide-react';
import { useAppStore, type CameraPreset, type ViewerLayersState } from '../store/useAppStore';

const PRESET_BUTTONS: Array<{ id: CameraPreset; label: string; keyHint: string }> = [
  { id: 'iso', label: 'Iso', keyHint: '0' },
  { id: 'front', label: 'Front', keyHint: '1' },
  { id: 'rear', label: 'Rear', keyHint: '2' },
  { id: 'top', label: 'Top', keyHint: '3' },
  { id: 'bottom', label: 'Bottom', keyHint: '4' },
  { id: 'left', label: 'Left', keyHint: '5' },
  { id: 'right', label: 'Right', keyHint: '6' },
];

const LAYER_ITEMS: Array<{ key: keyof ViewerLayersState; label: string }> = [
  { key: 'body', label: 'Chassis Body' },
  { key: 'ports', label: 'Ports & Cages' },
  { key: 'leds', label: 'LEDs' },
  { key: 'labels', label: 'Silkscreen & Labels' },
  { key: 'internals', label: 'Internals (X-Ray / Explode)' },
];

function computeCubeRotation(preset: CameraPreset): { rx: number; ry: number } {
  switch (preset) {
    case 'front':
      return { rx: 0, ry: 0 };
    case 'rear':
      return { rx: 0, ry: 180 };
    case 'top':
      return { rx: -90, ry: 0 };
    case 'bottom':
      return { rx: 90, ry: 0 };
    case 'left':
      return { rx: 0, ry: 90 };
    case 'right':
      return { rx: 0, ry: -90 };
    case 'iso':
    default:
      return { rx: -22, ry: -32 };
  }
}

export function ViewCubeHud() {
  const [layersOpen, setLayersOpen] = useState(false);

  const cameraPreset = useAppStore((s) => s.cameraPreset);
  const setCameraPreset = useAppStore((s) => s.setCameraPreset);
  const walkAroundActive = useAppStore((s) => s.walkAroundActive);
  const setWalkAroundActive = useAppStore((s) => s.setWalkAroundActive);
  const showFaceLabels = useAppStore((s) => s.showFaceLabels);
  const setShowFaceLabels = useAppStore((s) => s.setShowFaceLabels);
  const measureMode = useAppStore((s) => s.measureMode);
  const setMeasureMode = useAppStore((s) => s.setMeasureMode);
  const measurePointsMm = useAppStore((s) => s.measurePointsMm);
  const clearMeasurePoints = useAppStore((s) => s.clearMeasurePoints);
  const layers = useAppStore((s) => s.layers);
  const toggleLayer = useAppStore((s) => s.toggleLayer);
  const renderMode = useAppStore((s) => s.renderMode);
  const setRenderMode = useAppStore((s) => s.setRenderMode);

  const cubeRot = computeCubeRotation(cameraPreset);

  let measuredDistanceMm: number | null = null;
  if (measurePointsMm.length === 2) {
    const [a, b] = measurePointsMm;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    measuredDistanceMm = Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  return (
    <div className="pointer-events-none absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
      {/* Interactive 3D ViewCube + Face Presets */}
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-white/15 bg-[#0c121b]/95 p-2 shadow-xl">
        {/* Mini CSS 3D Orientation Cube */}
        <div
          className="relative flex h-12 w-12 shrink-0 items-center justify-center"
          style={{ perspective: '160px' }}
          title="3D Face Orientation Gizmo"
        >
          <div
            className="relative h-7 w-7 transition-transform duration-300"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${cubeRot.rx}deg) rotateY(${cubeRot.ry}deg)`,
            }}
          >
            {(
              [
                { face: 'front', text: 'F', tr: 'translateZ(14px)' },
                { face: 'rear', text: 'R', tr: 'rotateY(180deg) translateZ(14px)' },
                { face: 'top', text: 'T', tr: 'rotateX(90deg) translateZ(14px)' },
                { face: 'bottom', text: 'B', tr: 'rotateX(-90deg) translateZ(14px)' },
                { face: 'left', text: 'L', tr: 'rotateY(-90deg) translateZ(14px)' },
                { face: 'right', text: 'R', tr: 'rotateY(90deg) translateZ(14px)' },
              ] as const
            ).map((side) => (
              <button
                key={side.face}
                type="button"
                onClick={() => setCameraPreset(side.face)}
                aria-label={`Snap camera to ${side.face} face`}
                style={{ transform: side.tr }}
                className={`absolute inset-0 flex items-center justify-center border font-mono text-[13px] font-bold transition-colors ${
                  cameraPreset === side.face
                    ? 'border-cyan-300 bg-cyan-500/35 text-cyan-100'
                    : 'border-slate-500/70 bg-slate-800/95 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {side.text}
              </button>
            ))}
          </div>
        </div>

        {/* 7 Preset Face Buttons (Keys 0-6) */}
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-7">
          {PRESET_BUTTONS.map((btn) => {
            const active = cameraPreset === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setCameraPreset(btn.id)}
                title={`${btn.label} view (Key ${btn.keyHint})`}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-400 text-slate-950 font-semibold'
                    : 'border border-white/10 bg-[#141c28] text-slate-300 hover:bg-[#1a2433]'
                }`}
              >
                <span>{btn.label}</span>
                <span className={`font-mono text-[13px] ${active ? 'text-slate-900' : 'text-[var(--text-muted)]'}`}>
                  {btn.keyHint}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Bar: Photo/Blueprint, Walk-Around, Labels, Measure, Layers */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 rounded-lg border border-white/15 bg-[#0c121b]/95 px-2.5 py-1.5 shadow-xl">
        <div
          className="inline-flex rounded border border-white/10 bg-[#141c28] p-0.5"
          role="group"
          aria-label="Viewer render mode"
        >
          <button
            type="button"
            onClick={() => setRenderMode('photo')}
            aria-pressed={renderMode === 'photo'}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[13px] font-medium transition-colors ${
              renderMode === 'photo'
                ? 'bg-cyan-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Camera className="h-3 w-3" aria-hidden="true" />
            Photo
          </button>
          <button
            type="button"
            onClick={() => setRenderMode('blueprint')}
            aria-pressed={renderMode === 'blueprint'}
            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[13px] font-medium transition-colors ${
              renderMode === 'blueprint'
                ? 'bg-sky-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <DraftingCompass className="h-3 w-3" aria-hidden="true" />
            Blueprint
          </button>
        </div>

        <button
          type="button"
          onClick={() => setWalkAroundActive(!walkAroundActive)}
          aria-pressed={walkAroundActive}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition-colors ${
            walkAroundActive
              ? 'bg-cyan-400 text-slate-950 font-semibold'
              : 'border border-white/10 bg-[#141c28] text-slate-300 hover:bg-[#1a2433]'
          }`}
        >
          <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
          Walk-around
        </button>

        <button
          type="button"
          onClick={() => setShowFaceLabels(!showFaceLabels)}
          aria-pressed={showFaceLabels}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition-colors ${
            showFaceLabels
              ? 'border border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
              : 'border border-white/10 bg-[#141c28] text-slate-300 hover:bg-[#1a2433]'
          }`}
        >
          <Tag className="h-3.5 w-3.5" aria-hidden="true" />
          Labels
        </button>

        <button
          type="button"
          onClick={() => setMeasureMode(!measureMode)}
          aria-pressed={measureMode}
          className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition-colors ${
            measureMode
              ? 'border border-amber-400/55 bg-amber-500/20 text-amber-200'
              : 'border border-white/10 bg-[#141c28] text-slate-300 hover:bg-[#1a2433]'
          }`}
        >
          <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
          Measure
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setLayersOpen((o) => !o)}
            aria-expanded={layersOpen}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[13px] font-medium transition-colors ${
              layersOpen
                ? 'border border-violet-400/55 bg-violet-500/20 text-violet-200'
                : 'border border-white/10 bg-[#141c28] text-slate-300 hover:bg-[#1a2433]'
            }`}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Layers
          </button>

          {layersOpen && (
            <div className="absolute right-0 top-full mt-1.5 w-52 rounded-lg border border-white/15 bg-[#0c121b]/95 p-2.5 shadow-2xl space-y-1.5">
              <div className="text-[13px] font-semibold tracking-wider text-slate-400">
                Visibility Layers
              </div>
              {LAYER_ITEMS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between rounded px-1.5 py-1 text-xs text-slate-200 hover:bg-white/5"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={layers[item.key]}
                    onChange={() => toggleLayer(item.key)}
                    className="accent-cyan-400"
                  />
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live 2-point Measure HUD Readout */}
      {measureMode && (
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-amber-400/45 bg-[#0c121b]/95 px-2.5 py-1.5 font-mono text-[13px] text-amber-200 shadow-lg">
          <span>
            {measurePointsMm.length === 0 && 'Click point 1 on chassis'}
            {measurePointsMm.length === 1 && 'Click point 2 to measure mm'}
            {measurePointsMm.length === 2 &&
              measuredDistanceMm !== null &&
              `Distance: ${measuredDistanceMm.toFixed(1)} mm`}
          </span>
          {measurePointsMm.length > 0 && (
            <button
              type="button"
              onClick={clearMeasurePoints}
              aria-label="Clear measurement"
              className="rounded border border-amber-400/40 p-0.5 text-amber-200 hover:bg-amber-500/20"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

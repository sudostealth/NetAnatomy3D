import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { ArrowLeft, CheckCircle2, ClipboardCopy, Eye, Layers, Upload, XCircle } from 'lucide-react';
import { getDevices } from '../../data/loader';
import type { DeviceData, FaceName } from '../../data/schemas';
import { ChassisBuilder } from '../../three/builders/chassis/ChassisBuilder';
import { Stage } from '../../three/Stage';
import { detectSoftwareWebGL } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { mm } from '../../three/constants';

const FACE_PRESETS: Array<{ id: FaceName; label: string; dir: [number, number, number] }> = [
  { id: 'front', label: 'Front', dir: [0, 0, 1] },
  { id: 'rear', label: 'Rear', dir: [0, 0, -1] },
  { id: 'left', label: 'Left', dir: [-1, 0, 0] },
  { id: 'right', label: 'Right', dir: [1, 0, 0] },
  { id: 'top', label: 'Top', dir: [0, 1, 0.04] },
  { id: 'bottom', label: 'Bottom', dir: [0, -1, 0.04] },
];

const CHECKLIST_ITEMS = [
  { id: 'dims', label: 'Overall dimensions match datasheet (±0.5 mm)' },
  { id: 'finish', label: 'Body color, finish & sheet-metal/ABS texture match' },
  { id: 'ports', label: 'Exact front/rear port count & left-to-right order' },
  { id: 'subtypes', label: 'Port subtypes accurate (SC/UPC, SC/APC, SFP, RJ45)' },
  { id: 'leds', label: 'LED count, color, small bezel & labels match' },
  { id: 'switches', label: 'DIP switches, slide switches & reset buttons present' },
  { id: 'vents', label: 'Side cooling vents & corner chassis screws present' },
  { id: 'power', label: 'Power jack (DC barrel / terminal / AC) on right face' },
  { id: 'bottom', label: 'Rubber feet / mounting holes & sticker area present' },
  { id: 'naming', label: 'SKU naming authentic (no hybrid brand names)' },
];

function CameraPresetRig({
  face,
  maxExtentMm,
}: {
  face: FaceName;
  maxExtentMm: number;
}) {
  const { camera } = useThree();
  const initializedRef = useRef<string>('');

  useEffect(() => {
    const preset = FACE_PRESETS.find((p) => p.id === face) ?? FACE_PRESETS[0];
    const key = `${face}:${maxExtentMm}`;
    if (initializedRef.current === key) return;
    initializedRef.current = key;
    const dist = Math.max(1.2, mm(maxExtentMm) * 2.25);
    camera.position.set(preset.dir[0] * dist, preset.dir[1] * dist, preset.dir[2] * dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }, [camera, face, maxExtentMm]);

  return null;
}

export function FidelityReviewPage() {
  const sceneTheme = useSceneTheme();
  const devices = useMemo(() => {
    const all = getDevices();
    return [...all].sort((a, b) => {
      const aMc = a.category === 'media-converter' ? 0 : 1;
      const bMc = b.category === 'media-converter' ? 0 : 1;
      if (aMc !== bMc) return aMc - bMc;
      return a.id.localeCompare(b.id);
    });
  }, []);

  const [selectedId, setSelectedId] = useState<string>(() => {
    return devices.some((d) => d.id === 'tp-link-mc220l')
      ? 'tp-link-mc220l'
      : devices[0]?.id ?? '';
  });
  const [face, setFace] = useState<FaceName>('front');
  const [overlayMode, setOverlayMode] = useState<'side-by-side' | 'overlay'>('side-by-side');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.45);
  const [refPhotoUrl, setRefPhotoUrl] = useState<string | null>(null);
  const [refPhotoName, setRefPhotoName] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [checks, setChecks] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    CHECKLIST_ITEMS.forEach((item) => {
      initial[item.id] = false;
    });
    return initial;
  });

  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);

  useEffect(() => {
    return () => {
      if (refPhotoUrl) URL.revokeObjectURL(refPhotoUrl);
    };
  }, [refPhotoUrl]);

  const device: DeviceData | undefined = useMemo(
    () => devices.find((d) => d.id === selectedId),
    [devices, selectedId],
  );

  const maxExtentMm = device
    ? Math.max(device.dimensionsMM.width, device.dimensionsMM.height, device.dimensionsMM.depth)
    : 100;

  const checkedCount = Object.values(checks).filter(Boolean).length;
  const scorePct = Math.round((checkedCount / CHECKLIST_ITEMS.length) * 100);
  const passed = scorePct >= 90;

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (refPhotoUrl) URL.revokeObjectURL(refPhotoUrl);
    setRefPhotoUrl(URL.createObjectURL(file));
    setRefPhotoName(file.name);
  };

  const handleCopyReport = async () => {
    if (!device) return;
    const report = {
      deviceId: device.id,
      brand: device.brand,
      model: device.model,
      face,
      scorePct,
      status: passed ? 'PASS' : 'NEEDS_WORK',
      checks,
      referencePhoto: refPhotoName || null,
      reviewedAt: new Date().toISOString(),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted iframe
    }
  };

  if (!device) return null;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
        <div className="flex items-center gap-3">
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-slate-700/80 bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Catalog
          </Link>
          <div>
            <p className="ty-eyebrow text-xs text-cyan-400">Dev Fidelity Review</p>
            <h1 className="text-xl font-semibold text-white">Hardware Side-by-Side Inspector</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select device to inspect"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-[10px] border border-slate-700 bg-[#111827] px-3 py-2 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
          >
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                [{d.category}] {d.id} — {d.model}
              </option>
            ))}
          </select>

          <span
            className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-2 text-xs font-semibold ${
              passed
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
            }`}
          >
            {passed ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4" aria-hidden="true" />
            )}
            Score: {scorePct}% ({passed ? 'PASS' : 'Need >= 90%'})
          </span>

          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] bg-cyan-400 px-3 py-2 text-xs font-semibold text-[#0B0F17] transition-colors hover:bg-cyan-300"
          >
            <ClipboardCopy className="h-3.5 w-3.5" aria-hidden="true" />
            {copied ? 'Copied JSON' : 'Copy Report'}
          </button>
        </div>
      </div>

      {/* Toolbar: Face presets & Overlay controls */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-slate-800 bg-[#0F1522] p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-2 text-xs font-medium text-slate-400">Face preset:</span>
          {FACE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setFace(p.id)}
              className={`cursor-pointer rounded-[8px] px-2.5 py-1.5 text-xs font-medium transition-colors ${
                face === p.id
                  ? 'bg-cyan-400 text-[#0B0F17]'
                  : 'bg-[#182032] text-slate-300 hover:bg-slate-700'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-[8px] bg-[#182032] p-1">
            <button
              type="button"
              onClick={() => setOverlayMode('side-by-side')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                overlayMode === 'side-by-side' ? 'bg-slate-700 text-white' : 'text-slate-400'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Side-by-side
            </button>
            <button
              type="button"
              onClick={() => setOverlayMode('overlay')}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-[6px] px-2.5 py-1 text-xs font-medium ${
                overlayMode === 'overlay' ? 'bg-slate-700 text-white' : 'text-slate-400'
              }`}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              Overlay
            </button>
          </div>

          {overlayMode === 'overlay' && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Opacity {Math.round(overlayOpacity * 100)}%</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                className="w-28 accent-cyan-400"
              />
            </label>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        {/* Comparison Viewports */}
        <div
          className={`grid gap-4 ${
            overlayMode === 'side-by-side' ? 'md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {overlayMode === 'side-by-side' && (
            <div className="flex min-h-[420px] flex-col rounded-[14px] border border-slate-800 bg-[#0D121D] p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  Private Reference Photo (Local Only)
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-slate-700 bg-[#151C2B] px-2.5 py-1 text-xs font-medium text-cyan-300 hover:border-cyan-400/50">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Load Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                </label>
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFile(e.dataTransfer.files?.[0]);
                }}
                className="relative flex flex-1 items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-slate-700 bg-[#090D16]"
              >
                {refPhotoUrl ? (
                  <img
                    src={refPhotoUrl}
                    alt={refPhotoName || 'Local reference photo'}
                    className="max-h-[380px] w-full object-contain"
                  />
                ) : (
                  <div className="px-6 text-center">
                    <p className="text-sm font-medium text-slate-300">
                      Drop local reference photo here
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Stays 100% in your browser memory. Never uploaded, committed, or shipped.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live 3D / Software GL Fallback Viewport */}
          <div className="relative flex min-h-[420px] flex-col rounded-[14px] border border-slate-800 bg-[#0D121D] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                3D Model ({device.dimensionsMM.width} × {device.dimensionsMM.height} ×{' '}
                {device.dimensionsMM.depth} mm)
              </span>
              {overlayMode === 'overlay' && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] border border-slate-700 bg-[#151C2B] px-2.5 py-1 text-xs font-medium text-cyan-300 hover:border-cyan-400/50">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Load Overlay Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                  />
                </label>
              )}
            </div>

            <div
              className="relative flex-1 overflow-hidden rounded-[10px]"
              style={{ backgroundColor: sceneTheme.isLight ? sceneTheme.bg : '#080C14' }}
            >
              {isSoftwareGl ? (
                <div className="flex h-full min-h-[360px] flex-col items-center justify-center gap-3 p-4">
                  <img
                    src={`/thumbs/${device.id}-720${sceneTheme.isLight ? '-light' : ''}.svg`}
                    alt={`${device.name} hardware preview`}
                    className="max-h-[280px] w-full object-contain"
                  />
                  <p className="text-xs text-slate-400">
                    Software WebGL detected — showing 720px face-accurate preview. Open on GPU for interactive 3D orbit.
                  </p>
                </div>
              ) : (
                <Canvas
                  shadows
                  dpr={[1, 2]}
                  camera={{ fov: 35, near: 0.05, far: 50, position: [0.3, 0.25, 0.9] }}
                >
                  <color attach="background" args={[sceneTheme.isLight ? sceneTheme.bg : '#080c14']} />
                  <ambientLight intensity={sceneTheme.isLight ? 0.65 : 0.45} />
                  <directionalLight position={[3, 4, 5]} intensity={sceneTheme.isLight ? 1.45 : 1.6} castShadow />
                  <directionalLight position={[-3, 2, -4]} intensity={sceneTheme.isLight ? 0.65 : 0.7} />
                  <Environment resolution={128} frames={1}>
                    <Lightformer
                      intensity={2.2}
                      position={[0, 4, 2]}
                      scale={[6, 2, 1]}
                      color="#f8fafc"
                    />
                    <Lightformer
                      intensity={1.1}
                      position={[-4, 1, 2]}
                      scale={[4, 3, 1]}
                      color="#cbd5e1"
                    />
                  </Environment>
                  <CameraPresetRig face={face} maxExtentMm={maxExtentMm} />
                  <ChassisBuilder device={device} />
                  <Stage
                    deviceHeightMm={device.dimensionsMM.height}
                    maxExtentMm={maxExtentMm}
                    lowQuality={false}
                  />
                  <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
                </Canvas>
              )}

              {overlayMode === 'overlay' && refPhotoUrl && (
                <img
                  src={refPhotoUrl}
                  alt="Reference overlay"
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  style={{ opacity: overlayOpacity }}
                />
              )}
            </div>
          </div>
        </div>

        {/* Checklist & Specs Panel */}
        <aside className="flex flex-col gap-4 rounded-[14px] border border-slate-800 bg-[#0F1522] p-4">
          <div>
            <h2 className="text-sm font-semibold text-white">{device.name}</h2>
            <p className="mt-1 text-xs text-slate-400">
              Brand: <span className="text-slate-200">{device.brand}</span> · Model:{' '}
              <span className="text-slate-200">{device.model}</span>
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Finish: <span className="text-slate-200">{device.faces?.front.material?.finish ?? 'default'}</span> ·{' '}
              Ports: <span className="text-slate-200">{device.ports.length}</span> · LEDs:{' '}
              <span className="text-slate-200">{device.leds.length}</span>
            </p>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <h3 className="mb-2 text-xs font-semibold text-slate-300">
              Fidelity Checklist ({checkedCount}/{CHECKLIST_ITEMS.length})
            </h3>
            <ul className="space-y-2">
              {CHECKLIST_ITEMS.map((item) => {
                const active = Boolean(checks[item.id]);
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-[8px] border border-slate-800/80 bg-[#131A29] px-2.5 py-2 text-xs text-slate-200 transition-colors hover:border-slate-600">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) =>
                          setChecks((prev) => ({ ...prev, [item.id]: e.target.checked }))
                        }
                        className="mt-0.5 accent-cyan-400"
                      />
                      <span>{item.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-slate-800 pt-3">
            <Link
              to={`/device/${device.id}`}
              className="inline-flex w-full items-center justify-center rounded-[10px] border border-slate-700 bg-[#151D2E] px-3 py-2 text-xs font-medium text-cyan-300 transition-colors hover:border-cyan-400/60"
            >
              Open Full Device Inspector
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

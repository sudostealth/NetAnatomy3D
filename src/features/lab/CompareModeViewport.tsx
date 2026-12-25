import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { mm } from '../../three/constants';
import { Lights } from '../../three/Lights';
import { Stage } from '../../three/Stage';
import { LabelBadge3D } from '../../three/LabelBadge3D';
import { isWebGLAvailable } from '../../three/glSupport';
import { useSceneTheme } from '../../three/useSceneTheme';
import { ErrorBoundary } from '../../ui/ErrorBoundary';
import { FiberConnectorBuilder } from '../../three/builders/parts/FiberConnectorBuilder';
import { UtpCableBuilder } from '../../three/builders/parts/UtpCableBuilder';
import { TransceiverModuleBuilder } from '../../three/builders/parts/TransceiverModuleBuilder';

export type ComparePresetId = 'lc-vs-sc' | 'upc-vs-apc' | 'cat6-vs-cat6a' | 'sfp-vs-qsfp';

interface ComparePresetSpec {
  id: ComparePresetId;
  title: string;
  leftTitle: string;
  rightTitle: string;
  leftFacts: string[];
  rightFacts: string[];
  scaleNote: string;
  separationMm: number;
  camDistMm: number;
}

export const COMPARE_PRESETS: ComparePresetSpec[] = [
  {
    id: 'lc-vs-sc',
    title: 'LC vs SC Connector',
    leftTitle: 'LC Duplex (1.25 mm)',
    rightTitle: 'SC Simplex (2.5 mm)',
    leftFacts: ['Ferrule OD: 1.25 mm', 'Duplex Pitch: 6.25 mm', 'Used in SFP/SFP+ cages'],
    rightFacts: ['Ferrule OD: 2.50 mm', 'Duplex Pitch: 12.5 mm', 'Used in ODF & ONU BOSA'],
    scaleNote: 'True 1:1 millimeter scale · LC ferrule is half SC diameter',
    separationMm: 36,
    camDistMm: 78,
  },
  {
    id: 'upc-vs-apc',
    title: 'UPC vs APC Polish',
    leftTitle: 'SC/UPC (0° Blue)',
    rightTitle: 'SC/APC (8° Green)',
    leftFacts: ['End-face: 0° convex dome', 'Return Loss: >= 50 dB', 'Metro & Ethernet optics'],
    rightFacts: ['End-face: 8° angled bevel', 'Return Loss: >= 60 dB', 'FTTH PON / CATV / RFoG'],
    scaleNote: 'True 1:1 millimeter scale · Never cross-mate Blue UPC into Green APC',
    separationMm: 38,
    camDistMm: 78,
  },
  {
    id: 'cat6-vs-cat6a',
    title: 'Cat6 vs Cat6a Cable',
    leftTitle: 'Cat6 UTP (250 MHz)',
    rightTitle: 'Cat6a F/UTP (500 MHz)',
    leftFacts: ['Center cross-spline', 'Unshielded pairs', '10GBASE-T up to 55 m'],
    rightFacts: ['Spline + metallic foil shield', 'Higher OD (~7.7 mm)', '10GBASE-T full 100 m'],
    scaleNote: 'True 1:1 millimeter scale · Cat6a adds overall foil + thicker jacket',
    separationMm: 22,
    camDistMm: 75,
  },
  {
    id: 'sfp-vs-qsfp',
    title: 'SFP+ vs QSFP+ Optic',
    leftTitle: 'SFP+ (10G · 13.7 mm)',
    rightTitle: 'QSFP+ (40G · 18.35 mm)',
    leftFacts: ['13.7 × 8.5 × 56.5 mm', '20-pin gold card edge', '1× 10G serial lane'],
    rightFacts: ['18.35 × 8.5 × 72 mm', '38-pin gold card edge', '4× 10G parallel lanes'],
    scaleNote: 'True 1:1 millimeter scale · Notice QSFP+ wider chassis & deeper cage',
    separationMm: 34,
    camDistMm: 112,
  },
];

interface CompareModeViewportProps {
  lowQuality: boolean;
}

export function CompareModeViewport({ lowQuality }: CompareModeViewportProps) {
  const sceneTheme = useSceneTheme();
  const [presetId, setPresetId] = useState<ComparePresetId>('lc-vs-sc');
  const webglOk = useMemo(() => isWebGLAvailable(), []);

  const preset = useMemo(
    () => COMPARE_PRESETS.find((p) => p.id === presetId) ?? COMPARE_PRESETS[0],
    [presetId],
  );

  const halfSep = mm(preset.separationMm / 2);
  const camZ = mm(preset.camDistMm);

  return (
    <div
      className="flex h-full flex-col"
      style={{ backgroundColor: sceneTheme.isLight ? sceneTheme.bg : '#090d14' }}
      data-testid="compare-mode-viewport"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d131d] px-4 py-2.5">
        <div className="flex flex-wrap gap-1.5">
          {COMPARE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPresetId(p.id)}
              className={`rounded border px-3 py-1 text-xs font-medium transition-colors ${
                presetId === p.id
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-white/10 bg-[#141c28] text-slate-300 hover:border-white/25'
              }`}
            >
              {p.title}
            </button>
          ))}
        </div>
        <span className="font-mono text-[13px] text-slate-400">{preset.scaleNote}</span>
      </div>

      <div className="relative flex-1 min-h-[280px]">
        {webglOk ? (
          <ErrorBoundary
            fallback={
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Compare 3D viewport unavailable.
              </div>
            }
          >
            <Canvas
              key={preset.id}
              shadows={!lowQuality}
              dpr={lowQuality ? 1 : [1, 1.5]}
              camera={{ position: [camZ * 0.45, camZ * 0.35, camZ], fov: 36, near: 0.01, far: 30 }}
              gl={{
                antialias: !lowQuality,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.1,
              }}
            >
              <color attach="background" args={[sceneTheme.isLight ? sceneTheme.bg : '#090d14']} />
              <Lights lowQuality={lowQuality} studioBoost />

              <group position={[-halfSep, 0, 0]}>
                {preset.id === 'lc-vs-sc' && (
                  <FiberConnectorBuilder
                    variant="LC"
                    polish="UPC"
                    duplex
                    dustCap={false}
                    showAdapter={false}
                    explode={0}
                    lowQuality={lowQuality}
                  />
                )}
                {preset.id === 'upc-vs-apc' && (
                  <FiberConnectorBuilder
                    variant="SC"
                    polish="UPC"
                    dustCap={false}
                    showAdapter={false}
                    explode={0}
                    lowQuality={lowQuality}
                  />
                )}
                {preset.id === 'cat6-vs-cat6a' && (
                  <UtpCableBuilder variant="cat6" color="blue" explode={0.45} lowQuality={lowQuality} />
                )}
                {preset.id === 'sfp-vs-qsfp' && (
                  <TransceiverModuleBuilder
                    variant="SFP+"
                    color="blue"
                    explode={0}
                    inserted={false}
                    lowQuality={lowQuality}
                  />
                )}
                <LabelBadge3D
                  position={[0, mm(18), 0]}
                  text={preset.leftTitle}
                  tone="cyan"
                  heightScale={0.032}
                />
              </group>

              <group position={[halfSep, 0, 0]}>
                {preset.id === 'lc-vs-sc' && (
                  <FiberConnectorBuilder
                    variant="SC"
                    polish="APC"
                    duplex={false}
                    dustCap={false}
                    showAdapter={false}
                    explode={0}
                    lowQuality={lowQuality}
                  />
                )}
                {preset.id === 'upc-vs-apc' && (
                  <FiberConnectorBuilder
                    variant="SC"
                    polish="APC"
                    dustCap={false}
                    showAdapter={false}
                    explode={0}
                    lowQuality={lowQuality}
                  />
                )}
                {preset.id === 'cat6-vs-cat6a' && (
                  <UtpCableBuilder variant="cat6a" color="aqua" explode={0.45} lowQuality={lowQuality} />
                )}
                {preset.id === 'sfp-vs-qsfp' && (
                  <TransceiverModuleBuilder
                    variant="QSFP+"
                    color="yellow"
                    explode={0}
                    inserted={false}
                    lowQuality={lowQuality}
                  />
                )}
                <LabelBadge3D
                  position={[0, mm(18), 0]}
                  text={preset.rightTitle}
                  tone="emerald"
                  heightScale={0.032}
                />
              </group>

              <Stage deviceHeightMm={30} maxExtentMm={130} lowQuality={lowQuality} />
              <OrbitControls makeDefault enableDamping={!lowQuality} maxPolarAngle={Math.PI * 0.49} />
            </Canvas>
          </ErrorBoundary>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            WebGL unavailable — review side-by-side millimeter specifications below.
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-white/10 bg-[#0d131d] p-3 text-xs">
        <div className="rounded border border-sky-500/25 bg-[#121925] p-2.5 space-y-1">
          <div className="font-semibold text-sky-300">{preset.leftTitle}</div>
          <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
            {preset.leftFacts.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
        <div className="rounded border border-emerald-500/25 bg-[#121925] p-2.5 space-y-1">
          <div className="font-semibold text-emerald-300">{preset.rightTitle}</div>
          <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
            {preset.rightFacts.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

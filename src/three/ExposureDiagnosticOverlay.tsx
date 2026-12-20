import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface LuminanceStats {
  bins: number[];
  clippedPct: number;
  nearWhitePct: number;
  meanLum: number;
  sampledAt: number;
}

export function ExposureDiagnosticOverlay({
  canvasContainerRef,
}: {
  canvasContainerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const enabled = useAppStore((s) => s.exposureDiagnostic);
  const setEnabled = useAppStore((s) => s.setExposureDiagnostic);
  const exposure = useAppStore((s) => s.exposure);
  const [stats, setStats] = useState<LuminanceStats | null>(null);
  const [falseColorUrl, setFalseColorUrl] = useState<string | null>(null);
  const [showFalseColor, setShowFalseColor] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setStats(null);
      setFalseColorUrl(null);
      return;
    }

    const sample = () => {
      const glCanvas = canvasContainerRef.current?.querySelector('canvas');
      if (!glCanvas || glCanvas.width === 0 || glCanvas.height === 0) return;

      const sampleW = 160;
      const sampleH = Math.max(90, Math.round((glCanvas.height / glCanvas.width) * sampleW));
      const off = document.createElement('canvas');
      off.width = sampleW;
      off.height = sampleH;
      const ctx = off.getContext('2d');
      if (!ctx) return;

      try {
        ctx.drawImage(glCanvas, 0, 0, sampleW, sampleH);
        const img = ctx.getImageData(0, 0, sampleW, sampleH);
        const d = img.data;
        const bins = new Array<number>(24).fill(0);
        let clipped = 0;
        let nearWhite = 0;
        let sum = 0;
        const total = sampleW * sampleH;

        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sum += lum;
          const idx = Math.min(23, Math.floor((lum / 256) * 24));
          bins[idx]++;

          if (r === 255 && g === 255 && b === 255) {
            clipped++;
            if (showFalseColor) {
              d[i] = 255;
              d[i + 1] = 20;
              d[i + 2] = 60;
              d[i + 3] = 210;
            }
          } else if (r >= 245 && g >= 245 && b >= 245) {
            nearWhite++;
            if (showFalseColor) {
              d[i] = 255;
              d[i + 1] = 190;
              d[i + 2] = 0;
              d[i + 3] = 185;
            }
          } else if (showFalseColor) {
            const v = Math.round(lum * 0.65);
            d[i] = v;
            d[i + 1] = v;
            d[i + 2] = Math.min(255, v + 22);
            d[i + 3] = 160;
          }
        }

        if (showFalseColor) {
          ctx.putImageData(img, 0, 0);
          setFalseColorUrl(off.toDataURL('image/png'));
        } else {
          setFalseColorUrl(null);
        }

        setStats({
          bins,
          clippedPct: Number(((clipped / total) * 100).toFixed(2)),
          nearWhitePct: Number(((nearWhite / total) * 100).toFixed(2)),
          meanLum: Number((sum / total).toFixed(1)),
          sampledAt: Date.now(),
        });
      } catch {
        // tainted canvas guard
      }
    };

    sample();
    const id = window.setInterval(sample, 750);
    return () => window.clearInterval(id);
  }, [canvasContainerRef, enabled, exposure, showFalseColor]);

  if (!enabled) return null;

  const maxBin = stats ? Math.max(1, ...stats.bins) : 1;
  const pass = (stats?.clippedPct ?? 0) < 3;

  return (
    <>
      {showFalseColor && falseColorUrl && (
        <img
          src={falseColorUrl}
          alt="Exposure false-color overlay"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-80"
        />
      )}
      <div
        data-testid="exposure-diagnostic-overlay"
        className="absolute top-12 left-3 z-20 w-56 rounded-[12px] border border-white/15 bg-[#0b0f17]/92 p-3 text-[11px] text-slate-200 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2 pb-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
            Luminance / Clip
          </span>
          <button
            type="button"
            onClick={() => setEnabled(false)}
            aria-label="Close exposure overlay"
            className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex h-10 items-end gap-[2px] rounded bg-white/[0.04] p-1">
          {(stats?.bins ?? new Array<number>(24).fill(0)).map((count, i) => (
            <div
              key={i}
              className={`flex-1 rounded-t-[1px] ${
                i >= 23 ? 'bg-rose-400' : i >= 21 ? 'bg-amber-400' : 'bg-cyan-400/75'
              }`}
              style={{ height: `${Math.max(4, Math.round((count / maxBin) * 100))}%` }}
            />
          ))}
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1 font-mono text-[10px] tabular-nums">
          <span className="text-slate-400">Clipped 255:</span>
          <span className={`text-right font-semibold ${pass ? 'text-emerald-400' : 'text-rose-400'}`}>
            {stats ? `${stats.clippedPct}%` : '—'}
          </span>
          <span className="text-slate-400">Near ≥245:</span>
          <span className="text-right text-amber-300">
            {stats ? `${stats.nearWhitePct}%` : '—'}
          </span>
          <span className="text-slate-400">Mean lum:</span>
          <span className="text-right text-slate-200">{stats ? stats.meanLum : '—'}</span>
          <span className="text-slate-400">EV mult:</span>
          <span className="text-right text-cyan-300">{exposure.toFixed(2)}</span>
        </div>

        <button
          type="button"
          onClick={() => setShowFalseColor((v) => !v)}
          className={`mt-2 w-full rounded-[8px] border px-2 py-1 text-[10px] font-medium cursor-pointer ${
            showFalseColor
              ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
              : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10'
          }`}
        >
          {showFalseColor ? 'Hide False Color' : 'Show False Color'}
        </button>
      </div>
    </>
  );
}

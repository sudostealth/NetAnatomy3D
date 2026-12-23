import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { animate, ANIME_EASES, useMotionReduced } from '../../../anim';
import { getLayersLocaleDoc } from '../../../data/layers/loader';
import type { LayerModelId } from '../../../data/layers/schema';

export function ModelCompareScene({
  locale,
  activeModel,
  onSelectModel,
}: {
  locale: 'en' | 'bn';
  activeModel: LayerModelId;
  onSelectModel: (m: LayerModelId) => void;
}) {
  const { t } = useTranslation('layers');
  const doc = getLayersLocaleDoc(locale);
  const reducedMotion = useMotionReduced();
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reducedMotion || !gridRef.current) return;
    const anim = animate(gridRef.current, {
      opacity: [0.75, 1],
      translateY: [6, 0],
      duration: 280,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [activeModel, reducedMotion]);

  const spanStyle = (layers: number[]) => {
    const maxL = Math.max(...layers);
    const minL = Math.min(...layers);
    const rowStart = 8 - maxL; // L7 is row 1
    const rowEnd = 9 - minL;
    return { gridRow: `${rowStart} / ${rowEnd}` };
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">{t('compare.heading')}</h3>
          <p className="mt-1 text-xs text-slate-400">{t('compare.sub')}</p>
        </div>
        <div className="flex gap-1.5">
          {(['osi', 'hybrid', 'tcpip'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onSelectModel(m)}
              className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
                activeModel === m
                  ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                  : 'border-white/10 text-slate-300 hover:bg-white/5'
              }`}
            >
              {t(`models.${m}`)}
            </button>
          ))}
        </div>
      </div>

      <div ref={gridRef} className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {(['osi', 'hybrid', 'tcpip'] as const).map((modelKey) => {
          const model = doc.models[modelKey];
          const isFocus = activeModel === modelKey;
          return (
            <div
              key={modelKey}
              className={`rounded-xl border p-3 transition-colors ${
                isFocus ? 'border-[#22D3EE]/60 bg-[#0F1828]' : 'border-white/10 bg-[#0B0F17]/75'
              }`}
            >
              <div className="mb-2.5">
                <div className="text-xs font-semibold text-white">{model.title}</div>
                <div className="text-xs text-slate-400">{model.standard}</div>
              </div>

              <div className="grid grid-rows-7 gap-1.5" style={{ minHeight: '350px' }}>
                {model.groups.map((grp) => (
                  <div
                    key={grp.id}
                    style={spanStyle(grp.layers)}
                    className={`flex flex-col justify-center rounded-lg border px-3 py-2 text-xs ${
                      isFocus
                        ? 'border-[#22D3EE]/40 bg-[#22D3EE]/10 text-slate-100'
                        : 'border-white/10 bg-white/[0.03] text-slate-300'
                    }`}
                  >
                    <div className="font-semibold">{grp.name}</div>
                    <div className="mt-0.5 text-xs text-slate-400">{grp.summary}</div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import { Pause, Play, RotateCcw, StepForward } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface TimelineBarProps {
  step: number;
  totalSteps: number;
  playing: boolean;
  speed: number;
  reducedMotion: boolean;
  onTogglePlay: () => void;
  onStep: () => void;
  onReset: () => void;
  onScrub: (step: number) => void;
  onSpeedChange: (speed: number) => void;
}

export function TimelineBar({
  step,
  totalSteps,
  playing,
  speed,
  reducedMotion,
  onTogglePlay,
  onStep,
  onReset,
  onScrub,
  onSpeedChange,
}: TimelineBarProps) {
  const { t } = useTranslation('layers');

  return (
    <div className="mt-4 flex flex-col gap-3 rounded-xl border border-white/10 bg-[#0B0F17]/80 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[#22D3EE] px-3 text-xs font-semibold text-[#0B0F17] transition-colors hover:bg-[#38DFFA]"
          >
            {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{playing ? t('controls.pause') : t('controls.play')}</span>
          </button>
          <button
            type="button"
            onClick={onStep}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
          >
            <StepForward className="h-3.5 w-3.5" />
            <span>{t('controls.step')}</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label={t('controls.reset')}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/[0.04] text-slate-300 transition-colors hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium tabular-nums text-slate-400">
            {t('controls.stepCounter', { current: step + 1, total: totalSteps })}
          </span>
          <label className="flex items-center gap-1.5 text-xs text-slate-400">
            <span>{t('controls.speed')}</span>
            <select
              value={speed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
              className="h-7 cursor-pointer rounded-md border border-white/15 bg-[#121A2A] px-2 text-xs text-slate-200 outline-none focus:border-[#22D3EE]"
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
            </select>
          </label>
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={Math.max(0, totalSteps - 1)}
        step={1}
        value={step}
        onChange={(e) => onScrub(Number(e.target.value))}
        aria-label={t('controls.stepCounter', { current: step + 1, total: totalSteps })}
        className="h-1.5 w-full cursor-pointer accent-[#22D3EE]"
      />

      {reducedMotion && (
        <p className="text-xs text-slate-400">{t('controls.reducedMotionNote')}</p>
      )}
    </div>
  );
}

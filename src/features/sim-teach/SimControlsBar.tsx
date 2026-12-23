import { useTranslation } from 'react-i18next';
import {
  Camera,
  Flame,
  PanelBottomOpen,
  Pause,
  Play,
  RotateCcw,
  StepForward,
} from 'lucide-react';
import type { SimSpeed } from '../../sim/types';

interface SimControlsBarProps {
  running: boolean;
  speed: SimSpeed;
  simTimeMs: number;
  alarmCount: number;
  hasSnapshot: boolean;
  onToggleRun: () => void;
  onStep: () => void;
  onSpeed: (speed: SimSpeed) => void;
  onReset: () => void;
  onSaveSnapshot: () => void;
  onRestoreSnapshot: () => void;
  onBreakIt: () => void;
  onOpenMobileSheet?: () => void;
}

export function SimControlsBar({
  running,
  speed,
  simTimeMs,
  alarmCount,
  hasSnapshot,
  onToggleRun,
  onStep,
  onSpeed,
  onReset,
  onSaveSnapshot,
  onRestoreSnapshot,
  onBreakIt,
  onOpenMobileSheet,
}: SimControlsBarProps) {
  const { i18n } = useTranslation();
  const isBn = i18n.language?.startsWith('bn');

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-white/[0.08] bg-[#111827] px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleRun}
          className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
            running
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
          }`}
        >
          {running ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          {running ? (isBn ? 'পজ' : 'Pause') : isBn ? 'চালান' : 'Play'}
        </button>

        <button
          type="button"
          onClick={onStep}
          className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-[#172033] cursor-pointer"
        >
          <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
          {isBn ? 'স্টেপ' : 'Step'}
        </button>

        <div className="inline-flex items-center rounded-[8px] border border-white/[0.1] bg-[#0B0F17] p-0.5">
          {([1, 2, 10] as SimSpeed[]).map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onSpeed(spd)}
              className={`rounded-[6px] px-2 py-1 font-mono text-xs cursor-pointer ${
                speed === spd ? 'bg-[#22D3EE]/20 text-[#22D3EE]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>

        <span className="ml-1 font-mono text-xs text-slate-400">
          t={(simTimeMs / 1000).toFixed(1)}s
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onSaveSnapshot}
          className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-[#172033] cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          {isBn ? 'স্ন্যাপশট' : 'Snapshot'}
        </button>
        {hasSnapshot && (
          <button
            type="button"
            onClick={onRestoreSnapshot}
            className="inline-flex items-center gap-1 rounded-[8px] border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1.5 text-xs text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
          >
            {isBn ? 'পুনরুদ্ধার' : 'Restore'}
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-[#172033] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          {isBn ? 'রিসেট' : 'Reset'}
        </button>
        <button
          type="button"
          onClick={onBreakIt}
          className="inline-flex items-center gap-1 rounded-[8px] border border-rose-500/50 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
        >
          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
          {isBn ? 'ব্রেক ইট!' : 'Break it'}
        </button>

        {onOpenMobileSheet && (
          <button
            type="button"
            onClick={onOpenMobileSheet}
            className="inline-flex lg:hidden items-center gap-1 rounded-[8px] border border-[#22D3EE]/40 bg-[#22D3EE]/12 px-2.5 py-1.5 text-xs text-[#22D3EE] cursor-pointer"
          >
            <PanelBottomOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {isBn ? 'প্যানেল' : 'Inspector'} ({alarmCount})
          </button>
        )}
      </div>
    </div>
  );
}

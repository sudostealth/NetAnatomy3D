import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Focus,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Wrench,
} from 'lucide-react';
import { animate, ANIME_EASES } from '../../anim';
import type { DeviceData } from '../../data/schemas';
import {
  formatPartsBomAsCsv,
  formatPartsBomAsText,
  getDevicePartsTree,
} from '../../data/partsTreeLoader';
import { useAppStore } from '../../store/useAppStore';
import { useLocale } from '../../lib/i18nFormat';
import { playMechanicalClick } from '../lab/labAudio';

interface ExplodeAssemblyPanelProps {
  device: DeviceData;
}

export function ExplodeAssemblyPanel({ device }: ExplodeAssemblyPanelProps) {
  const { isBn, n } = useLocale('device');
  const tree = useMemo(() => getDevicePartsTree(device), [device]);
  const totalParts = tree.parts.length;

  const explodeAmount = useAppStore((s) => s.explodeAmount);
  const setExplodeAmount = useAppStore((s) => s.setExplodeAmount);
  const hoveredPartId = useAppStore((s) => s.explodedPartHoverId);
  const setHoveredPartId = useAppStore((s) => s.setExplodedPartHoverId);
  const selectedPartId = useAppStore((s) => s.selectedPartId);
  const setSelectedPartId = useAppStore((s) => s.setSelectedPartId);
  const isolatedPartId = useAppStore((s) => s.isolatedPartId);
  const setIsolatedPartId = useAppStore((s) => s.setIsolatedPartId);
  const hiddenPartIds = useAppStore((s) => s.hiddenPartIds);
  const toggleHiddenPartId = useAppStore((s) => s.toggleHiddenPartId);
  const resetPartVisibility = useAppStore((s) => s.resetPartVisibility);

  const assemblyMode = useAppStore((s) => s.assemblyMode);
  const setAssemblyMode = useAppStore((s) => s.setAssemblyMode);
  const assemblyStep = useAppStore((s) => s.assemblyStep);
  const setAssemblyStep = useAppStore((s) => s.setAssemblyStep);
  const assemblyPlaying = useAppStore((s) => s.assemblyPlaying);
  const setAssemblyPlaying = useAppStore((s) => s.setAssemblyPlaying);
  const assemblyDirection = useAppStore((s) => s.assemblyDirection);
  const setAssemblyDirection = useAppStore((s) => s.setAssemblyDirection);

  const [copiedKind, setCopiedKind] = useState<'text' | 'csv' | null>(null);
  const [explodePlaying, setExplodePlaying] = useState(false);
  const scrubAnimRef = useRef<ReturnType<typeof animate> | null>(null);

  const playExplodeTimeline = (target: 0 | 1) => {
    scrubAnimRef.current?.revert();
    const startVal = useAppStore.getState().explodeAmount;
    const proxy = { v: startVal };
    setExplodePlaying(true);
    const anim = animate(proxy, {
      v: target,
      duration: Math.max(300, Math.abs(target - startVal) * 900),
      ease: ANIME_EASES.inOutCubic,
      onUpdate: () => setExplodeAmount(proxy.v),
      onComplete: () => {
        setExplodeAmount(target);
        setExplodePlaying(false);
      },
    });
    scrubAnimRef.current = anim;
  };

  useEffect(() => {
    return () => {
      scrubAnimRef.current?.revert();
    };
  }, []);

  // Auto-advance step timer during Play mode
  useEffect(() => {
    if (!assemblyMode || !assemblyPlaying) return;
    const timer = window.setInterval(() => {
      const current = useAppStore.getState().assemblyStep;
      if (current >= totalParts) {
        setAssemblyPlaying(false);
        return;
      }
      const next = current + 1;
      setAssemblyStep(next);
      playMechanicalClick(next === totalParts ? 'screw' : 'seat');
    }, 1350);
    return () => window.clearInterval(timer);
  }, [assemblyMode, assemblyPlaying, setAssemblyPlaying, setAssemblyStep, totalParts]);

  const activeAssemblyPart = useMemo(() => {
    if (!assemblyMode || assemblyStep <= 0) return null;
    if (assemblyDirection === 'assemble') {
      return tree.parts.find((p) => p.assemblyOrder === assemblyStep) ?? null;
    }
    const targetOrder = totalParts - assemblyStep + 1;
    return tree.parts.find((p) => p.assemblyOrder === targetOrder) ?? null;
  }, [assemblyDirection, assemblyMode, assemblyStep, totalParts, tree.parts]);

  const copyBom = async (kind: 'text' | 'csv') => {
    const content =
      kind === 'csv'
        ? formatPartsBomAsCsv(tree)
        : formatPartsBomAsText(device.name, tree);
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1800);
    } catch {
      // Fallback ignored cleanly inside restricted iframes
      setCopiedKind(kind);
      window.setTimeout(() => setCopiedKind(null), 1800);
    }
  };

  return (
    <div className="space-y-4 text-xs" data-testid="explode-assembly-panel">
      {/* Honest illustrative notice */}
      {!tree.documentedLayout && (
        <div className="rounded-[12px] border border-[#FBBF24]/35 bg-[#FBBF24]/10 px-3 py-2 text-[13px] leading-relaxed text-[#FDE68A]">
          {isBn
            ? tree.disclaimer?.bn ?? 'সাধারণ অভ্যন্তরীণ লেআউট (উদাহরণস্বরূপ)।'
            : tree.disclaimer?.en ?? 'Generic internal layout (illustrative).'}
        </div>
      )}

      {/* Explode Slider + Quick Assembly Trigger */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0F17] p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
            <Layers className="h-3.5 w-3.5 text-[#22D3EE]" aria-hidden="true" />
            {isBn ? 'এক্সপ্লোড ভিউ (০–১০০%)' : 'Explode View (0–100%)'}
          </span>
          <span className="font-mono text-[13px] text-[#22D3EE] tabular-nums">
            {n(`${Math.round(explodeAmount * 100)}%`)}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={explodeAmount}
          aria-label={isBn ? 'এক্সপ্লোড স্লাইডার' : 'Explode slider'}
          data-testid="panel-explode-slider"
          onChange={(e) => {
            scrubAnimRef.current?.revert();
            setExplodePlaying(false);
            setExplodeAmount(Number(e.target.value));
          }}
          className="w-full accent-[#22D3EE]"
        />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="explode-play-btn"
            onClick={() => {
              if (explodePlaying) {
                scrubAnimRef.current?.revert();
                setExplodePlaying(false);
              } else {
                playExplodeTimeline(explodeAmount >= 0.96 ? 0 : 1);
              }
            }}
            className="inline-flex items-center gap-1 rounded-[8px] border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2.5 py-1 text-[13px] font-medium text-[#22D3EE] hover:bg-[#22D3EE]/20 cursor-pointer"
          >
            {explodePlaying ? (
              <Pause className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Play className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{explodePlaying ? (isBn ? 'বিরতি' : 'Pause') : isBn ? 'চালান' : 'Play'}</span>
          </button>
          <button
            type="button"
            data-testid="explode-assemble-btn"
            onClick={() => playExplodeTimeline(0)}
            className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#172033] px-2.5 py-1 text-[13px] text-slate-200 hover:bg-[#1e293b] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{isBn ? 'জোড়া লাগান' : 'Assemble'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setAssemblyDirection('assemble');
              setAssemblyMode(true);
              setAssemblyStep(0);
              playMechanicalClick('step');
            }}
            data-testid="start-assembly-btn"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold cursor-pointer ${
              assemblyMode && assemblyDirection === 'assemble'
                ? 'bg-[#22D3EE] text-[#0B0F17]'
                : 'border border-[#22D3EE]/40 bg-[#22D3EE]/10 text-[#22D3EE] hover:bg-[#22D3EE]/20'
            }`}
          >
            <Wrench className="h-3 w-3" aria-hidden="true" />
            {isBn ? 'অ্যাসেম্বলি গাইড' : 'Assemble Step-by-Step'}
          </button>

          <button
            type="button"
            onClick={() => {
              setAssemblyDirection('disassemble');
              setAssemblyMode(true);
              setAssemblyStep(0);
              playMechanicalClick('step');
            }}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium cursor-pointer ${
              assemblyMode && assemblyDirection === 'disassemble'
                ? 'bg-[#FBBF24] text-[#0B0F17]'
                : 'border border-white/[0.1] bg-[#172033] text-slate-200 hover:bg-[#1e293b]'
            }`}
          >
            {isBn ? 'ডিসঅ্যাসেম্বলি' : 'Disassemble'}
          </button>

          {assemblyMode && (
            <button
              type="button"
              onClick={() => setAssemblyMode(false)}
              className="ml-auto text-[13px] text-slate-400 hover:text-white cursor-pointer"
            >
              {isBn ? 'বন্ধ' : 'Exit'}
            </button>
          )}
        </div>
      </div>

      {/* Assembly / Disassembly Stepper Card */}
      {assemblyMode && (
        <div
          data-testid="assembly-stepper-card"
          className="rounded-[12px] border border-[#22D3EE]/35 bg-[#0e1a2a] p-3.5 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[13px] font-semibold text-[#22D3EE] tabular-nums">
              {assemblyDirection === 'assemble'
                ? isBn
                  ? `ধাপ ${n(assemblyStep)}/${n(totalParts)}`
                  : `Step ${assemblyStep}/${totalParts}`
                : isBn
                  ? `খোলা হচ্ছে ${n(assemblyStep)}/${n(totalParts)}`
                  : `Disassemble ${assemblyStep}/${totalParts}`}
            </span>
            <span className="text-[13px] text-slate-400">
              {activeAssemblyPart?.tool ?? '—'}
            </span>
          </div>

          <p className="text-[13px] leading-relaxed text-slate-200">
            {activeAssemblyPart
              ? activeAssemblyPart.instruction
                ? isBn
                  ? activeAssemblyPart.instruction.bn
                  : activeAssemblyPart.instruction.en
                : `${isBn ? activeAssemblyPart.name.bn : activeAssemblyPart.name.en} — ${
                    isBn ? activeAssemblyPart.function.bn : activeAssemblyPart.function.en
                  }`
              : isBn
                ? 'শুরু করতে Next অথবা Play চাপুন।'
                : 'Press Next or Play to begin the step-by-step sequence.'}
          </p>

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              disabled={assemblyStep <= 0}
              onClick={() => {
                setAssemblyPlaying(false);
                setAssemblyStep(Math.max(0, assemblyStep - 1));
                playMechanicalClick('step');
              }}
              className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#172033] px-2.5 py-1.5 text-[13px] text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'আগে' : 'Prev'}
            </button>

            <button
              type="button"
              onClick={() => {
                if (assemblyStep >= totalParts) setAssemblyStep(0);
                setAssemblyPlaying(!assemblyPlaying);
                playMechanicalClick('latch');
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-[#22D3EE] px-3 py-1.5 text-[13px] font-semibold text-[#0B0F17] cursor-pointer"
            >
              {assemblyPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  {isBn ? 'বিরতি' : 'Pause'}
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {isBn ? 'চালান' : 'Play'}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={assemblyStep >= totalParts}
              onClick={() => {
                setAssemblyPlaying(false);
                const next = Math.min(totalParts, assemblyStep + 1);
                setAssemblyStep(next);
                playMechanicalClick(
                  tree.parts.find((p) => p.assemblyOrder === next)?.kind === 'screws'
                    ? 'screw'
                    : 'seat',
                );
              }}
              className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.1] bg-[#172033] px-2.5 py-1.5 text-[13px] text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              {isBn ? 'পরে' : 'Next'}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Synced Parts List + Isolate / Hide controls */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-200">
            {isBn ? `অংশের তালিকা (${n(totalParts)})` : `Interactive Parts List (${totalParts})`}
          </h3>
          {(isolatedPartId || hiddenPartIds.length > 0) && (
            <button
              type="button"
              onClick={resetPartVisibility}
              className="inline-flex items-center gap-1 text-[13px] text-[#22D3EE] hover:underline cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              {isBn ? 'সব দেখান' : 'Show all'}
            </button>
          )}
        </div>

        <ul className="divide-y divide-white/[0.06] overflow-hidden rounded-[12px] border border-white/[0.08] bg-[#0B0F17]">
          {tree.parts.map((part) => {
            const isHovered = hoveredPartId === part.id;
            const isSelected = selectedPartId === part.id;
            const isIsolated = isolatedPartId === part.id;
            const isHidden = hiddenPartIds.includes(part.id);
            return (
              <li
                key={part.id}
                onMouseEnter={() => setHoveredPartId(part.id)}
                onMouseLeave={() => setHoveredPartId(null)}
                onClick={() => {
                  setSelectedPartId(isSelected ? null : part.id);
                  if (explodeAmount < 0.2 && !assemblyMode) setExplodeAmount(0.85);
                }}
                className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer transition-colors ${
                  isSelected || isHovered
                    ? 'bg-[#22D3EE]/12 text-slate-100'
                    : isHidden
                      ? 'opacity-45 text-[var(--text-muted)]'
                      : 'text-slate-300 hover:bg-[#172033]/60'
                }`}
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#172033] font-mono text-[13px] text-[#22D3EE] tabular-nums">
                    {n(part.assemblyOrder)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium truncate">
                      <span className="truncate">{isBn ? part.name.bn : part.name.en}</span>
                      {!part.documented && (
                        <span
                          title={isBn ? 'উদাহরণস্বরূপ অংশ' : 'Generic illustrative part'}
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]"
                        />
                      )}
                    </div>
                    <div className="text-[13px] text-[var(--text-muted)] truncate">
                      ×{n(part.qty)} · {part.keySpec}
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setIsolatedPartId(part.id);
                      if (explodeAmount < 0.2 && !assemblyMode) setExplodeAmount(0.5);
                    }}
                    title={isIsolated ? 'Un-isolate' : 'Isolate part'}
                    aria-label={isIsolated ? 'Un-isolate part' : 'Isolate part'}
                    className={`rounded p-1 cursor-pointer ${
                      isIsolated
                        ? 'bg-[#22D3EE]/20 text-[#22D3EE]'
                        : 'text-[var(--text-muted)] hover:text-slate-200'
                    }`}
                  >
                    <Focus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHiddenPartId(part.id)}
                    title={isHidden ? 'Show part' : 'Hide part'}
                    aria-label={isHidden ? 'Show part' : 'Hide part'}
                    className={`rounded p-1 cursor-pointer ${
                      isHidden
                        ? 'text-[#F87171]'
                        : 'text-[var(--text-muted)] hover:text-slate-200'
                    }`}
                  >
                    {isHidden ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* BOM Table Export */}
      <div className="space-y-2 rounded-[12px] border border-white/[0.08] bg-[#0B0F17] p-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold text-slate-200">
            {isBn ? 'বিল অব ম্যাটেরিয়ালস (BOM)' : 'BOM Export'}
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="copy-bom-text"
              onClick={() => copyBom('text')}
              className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.08] bg-[#172033] px-2.5 py-1 text-[13px] text-slate-200 hover:border-[#22D3EE]/50 cursor-pointer"
            >
              {copiedKind === 'text' ? (
                <Check className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {isBn ? 'কপি টেক্সট' : 'Copy Text'}
            </button>
            <button
              type="button"
              data-testid="copy-bom-csv"
              onClick={() => copyBom('csv')}
              className="inline-flex items-center gap-1 rounded-[8px] border border-white/[0.08] bg-[#172033] px-2.5 py-1 text-[13px] text-slate-200 hover:border-[#22D3EE]/50 cursor-pointer"
            >
              {copiedKind === 'csv' ? (
                <Check className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3" aria-hidden="true" />
              )}
              {isBn ? 'কপি CSV' : 'Copy CSV'}
            </button>
          </div>
        </div>
        <p className="text-[13px] text-[var(--text-muted)]">
          {isBn
            ? `${n(totalParts)}টি অংশ, উপাদান, স্ক্রু ও টুলসহ BOM কপি করুন।`
            : `Export all ${totalParts} parts with quantities, materials, fasteners, and required tools.`}
        </p>
      </div>
    </div>
  );
}

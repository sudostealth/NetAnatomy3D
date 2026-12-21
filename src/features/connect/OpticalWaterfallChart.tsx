import { useEffect, useMemo, useRef } from 'react';
import { animate, ANIME_EASES, useMotionReduced } from '../../anim';
import {
  PON_CLASS_DEFAULTS,
  type OpticalBudgetResult,
  type PonClass,
} from '../../engine/powerBudget';
import { useLocale } from '../../lib/i18nFormat';
import type { PonSandboxConfig } from './PonLinkSandbox3D';

interface OpticalWaterfallChartProps {
  config: PonSandboxConfig;
  budget: OpticalBudgetResult;
}

interface WaterfallStep {
  id: string;
  label: string;
  deltaDb: number;
  startDbm: number;
  endDbm: number;
  kind: 'tx' | 'loss' | 'fault' | 'rx';
}

export function OpticalWaterfallChart({ config, budget }: OpticalWaterfallChartProps) {
  const { t, n } = useLocale('labs');
  const reducedMotion = useMotionReduced();
  const barRefs = useRef<Array<HTMLDivElement | null>>([]);
  const needleRef = useRef<HTMLDivElement>(null);

  const ponClass: Exclude<PonClass, 'N/A'> =
    config.ponClass === 'N/A' ? 'B+' : config.ponClass;
  const cls = PON_CLASS_DEFAULTS[ponClass];

  // Fixed dBm axis range for clear visual comparison across presets
  const minAxis = -38;
  const maxAxis = 8;
  const range = maxAxis - minAxis;
  const toPct = (dbm: number) => Math.max(0, Math.min(100, ((dbm - minAxis) / range) * 100));

  const steps = useMemo<WaterfallStep[]>(() => {
    const out: WaterfallStep[] = [];
    let cur = config.txPowerDbm;

    out.push({
      id: 'tx',
      label: t('connect.budget.labels.tx'),
      deltaDb: config.txPowerDbm,
      startDbm: 0,
      endDbm: config.txPowerDbm,
      kind: 'tx',
    });

    const totalKm = Math.max(0.001, config.feederKm + config.dropMeters / 1000);
    const feederLoss = Number((budget.fiberLossDb * (config.feederKm / totalKm)).toFixed(2));
    const dropLoss = Number(Math.max(0, budget.fiberLossDb - feederLoss).toFixed(2));

    if (feederLoss > 0) {
      out.push({
        id: 'feeder',
        label: t('connect.budget.labels.feeder'),
        deltaDb: -feederLoss,
        startDbm: cur,
        endDbm: Number((cur - feederLoss).toFixed(2)),
        kind: 'loss',
      });
      cur -= feederLoss;
    }

    if (config.splitter1LossDb > 0) {
      out.push({
        id: 'split1',
        label: `${t('connect.budget.labels.splitter1')} (${config.splitter1Ratio})`,
        deltaDb: -config.splitter1LossDb,
        startDbm: cur,
        endDbm: Number((cur - config.splitter1LossDb).toFixed(2)),
        kind: 'loss',
      });
      cur -= config.splitter1LossDb;
    }

    if (config.splitter2LossDb > 0) {
      out.push({
        id: 'split2',
        label: `${t('connect.budget.labels.splitter2')} (${config.splitter2Ratio})`,
        deltaDb: -config.splitter2LossDb,
        startDbm: cur,
        endDbm: Number((cur - config.splitter2LossDb).toFixed(2)),
        kind: 'loss',
      });
      cur -= config.splitter2LossDb;
    }

    if (dropLoss > 0) {
      out.push({
        id: 'drop',
        label: t('connect.budget.labels.drop'),
        deltaDb: -dropLoss,
        startDbm: cur,
        endDbm: Number((cur - dropLoss).toFixed(2)),
        kind: 'loss',
      });
      cur -= dropLoss;
    }

    if (budget.connectorLossDb > 0) {
      out.push({
        id: 'conn',
        label: t('connect.budget.labels.connectors'),
        deltaDb: -budget.connectorLossDb,
        startDbm: cur,
        endDbm: Number((cur - budget.connectorLossDb).toFixed(2)),
        kind: 'loss',
      });
      cur -= budget.connectorLossDb;
    }

    if (budget.spliceLossDb > 0) {
      out.push({
        id: 'splice',
        label: t('connect.budget.labels.splices'),
        deltaDb: -budget.spliceLossDb,
        startDbm: cur,
        endDbm: Number((cur - budget.spliceLossDb).toFixed(2)),
        kind: 'loss',
      });
      cur -= budget.spliceLossDb;
    }

    if (budget.extraPenaltyDb > 0) {
      out.push({
        id: 'faults',
        label: t('connect.budget.labels.faults'),
        deltaDb: -budget.extraPenaltyDb,
        startDbm: cur,
        endDbm: Number((cur - budget.extraPenaltyDb).toFixed(2)),
        kind: 'fault',
      });
    }

    out.push({
      id: 'rx',
      label: t('connect.budget.labels.rx'),
      deltaDb: budget.rxDbm,
      startDbm: cls.sensitivityDbm,
      endDbm: budget.rxDbm,
      kind: 'rx',
    });

    return out;
  }, [budget, cls.sensitivityDbm, config, t]);

  // Animate waterfall bars smoothly via GPU-composited scaleX (Anime.js v4)
  useEffect(() => {
    if (reducedMotion) return;
    steps.forEach((_, idx) => {
      const el = barRefs.current[idx];
      if (!el) return;
      animate(el, {
        scaleX: [0.25, 1],
        duration: 420,
        delay: idx * 35,
        ease: ANIME_EASES.outExpo,
      });
    });
    if (needleRef.current) {
      animate(needleRef.current, {
        scaleY: [0.6, 1],
        duration: 380,
        ease: ANIME_EASES.outQuad,
      });
    }
  }, [budget.rxDbm, reducedMotion, steps]);

  const sensPct = toPct(cls.sensitivityDbm);
  const lowMarginPct = toPct(cls.sensitivityDbm + 3);
  const overPct = toPct(cls.overloadDbm);
  const rxPct = toPct(budget.rxDbm);

  const marginSentence =
    budget.rxDbm > cls.overloadDbm
      ? t('connect.budget.marginSentenceOverload', {
          excess: n(Math.abs(budget.rxDbm - cls.overloadDbm).toFixed(1)),
        })
      : budget.marginDb < 0
        ? t('connect.budget.marginSentenceNegative', {
            deficit: n(Math.abs(budget.marginDb).toFixed(1)),
          })
        : t('connect.budget.marginSentence', {
            margin: n(budget.marginDb.toFixed(1)),
          });

  return (
    <div className="space-y-4">
      {/* Rx Power Zone Gauge */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0F17] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
          <span className="font-medium text-[var(--text-primary)]">{t('connect.budget.gaugeTitle')}</span>
          <span
            data-readout
            className="font-mono font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap"
          >
            {n(budget.rxDbm.toFixed(2))}{'\u00A0'}dBm
          </span>
        </div>

        {/* Zone track */}
        <div className="relative h-4 w-full overflow-hidden rounded-full bg-[#172033]">
          {/* LOS (red) */}
          <div
            className="absolute inset-y-0 left-0 bg-[#ef4444]/65"
            style={{ width: `${sensPct}%` }}
          />
          {/* Low margin < 3 dB (amber) */}
          <div
            className="absolute inset-y-0 bg-[#f59e0b]/75"
            style={{ left: `${sensPct}%`, width: `${Math.max(0, lowMarginPct - sensPct)}%` }}
          />
          {/* Healthy (emerald) */}
          <div
            className="absolute inset-y-0 bg-[#22c55e]/70"
            style={{ left: `${lowMarginPct}%`, width: `${Math.max(0, overPct - lowMarginPct)}%` }}
          />
          {/* Overload (red/rose) */}
          <div
            className="absolute inset-y-0 right-0 bg-[#f43f5e]/75"
            style={{ left: `${overPct}%` }}
          />

          {/* Rx Marker Needle */}
          <div
            ref={needleRef}
            className="absolute inset-y-0 w-[3px] -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
            style={{ left: `${rxPct}%` }}
          />
        </div>

        {/* Zone Legend */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px] text-slate-400">
          <span className="whitespace-nowrap">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#ef4444]" />
            {t('connect.budget.zoneLos')} (&lt;{'\u00A0'}{n(cls.sensitivityDbm)}{'\u00A0'}dBm)
          </span>
          <span className="whitespace-nowrap">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#f59e0b]" />
            {t('connect.budget.zoneLowMargin')} (&lt;{'\u00A0'}{n(3)}{'\u00A0'}dB)
          </span>
          <span className="whitespace-nowrap">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#22c55e]" />
            {t('connect.budget.zoneHealthy')}
          </span>
          <span className="whitespace-nowrap">
            <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#f43f5e]" />
            {t('connect.budget.zoneOverload')} (&gt;{'\u00A0'}{n(cls.overloadDbm)}{'\u00A0'}dBm)
          </span>
        </div>

        <p
          className={`text-xs font-medium leading-relaxed ${
            budget.status === 'PASS'
              ? 'text-[#A7F3D0]'
              : budget.status === 'WARN'
                ? 'text-[#FDE68A]'
                : 'text-[#FECACA]'
          }`}
        >
          {marginSentence}
        </p>
      </div>

      {/* Waterfall Chart */}
      <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0F17] p-3.5 space-y-2">
        <div className="flex items-center justify-between text-[14px]">
          <span className="font-medium text-[var(--text-primary)]">{t('connect.budget.waterfallTitle')}</span>
          <span
            data-readout
            className="font-mono text-[13px] text-[var(--text-muted)] tabular-nums whitespace-nowrap"
          >
            {n(minAxis)}{'\u00A0'}dBm → +{n(maxAxis)}{'\u00A0'}dBm
          </span>
        </div>

        <div className="space-y-2">
          {steps.map((step, idx) => {
            const leftVal = step.kind === 'tx' ? Math.min(0, step.endDbm) : Math.min(step.startDbm, step.endDbm);
            const rightVal = step.kind === 'tx' ? Math.max(0, step.endDbm) : Math.max(step.startDbm, step.endDbm);
            const leftPct = toPct(leftVal);
            const widthPct = Math.max(1.8, toPct(rightVal) - leftPct);

            const barColor =
              step.kind === 'tx'
                ? 'bg-[#22D3EE]'
                : step.kind === 'fault'
                  ? 'bg-[#F87171]'
                  : step.kind === 'rx'
                    ? budget.status === 'PASS'
                      ? 'bg-[#34D399]'
                      : budget.status === 'WARN'
                        ? 'bg-[#FBBF24]'
                        : 'bg-[#F87171]'
                    : 'bg-[#FBBF24]/85';

            const valText =
              step.kind === 'tx'
                ? `+${n(step.deltaDb.toFixed(1))}\u00A0dBm`
                : step.kind === 'rx'
                  ? `${n(step.deltaDb.toFixed(2))}\u00A0dBm`
                  : `${n(step.deltaDb.toFixed(2))}\u00A0dB`;

            return (
              <div key={step.id} className="grid grid-cols-[minmax(88px,112px)_1fr_auto] items-center gap-2 text-[13px]">
                <span className="text-slate-300 leading-tight break-words">{step.label}</span>
                <div className="relative h-3.5 rounded-[4px] bg-[#131C2B]">
                  {/* Sensitivity threshold reference tick */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-px bg-[#ef4444]/45"
                    style={{ left: `${sensPct}%` }}
                  />
                  {/* Overload threshold reference tick */}
                  <div
                    className="pointer-events-none absolute inset-y-0 w-px bg-[#f43f5e]/45"
                    style={{ left: `${overPct}%` }}
                  />
                  <div
                    ref={(el) => {
                      barRefs.current[idx] = el;
                    }}
                    className={`absolute inset-y-0.5 rounded-[3px] ${barColor}`}
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      transformOrigin: step.kind === 'loss' || step.kind === 'fault' ? 'right center' : 'left center',
                    }}
                  />
                </div>
                <span
                  data-readout
                  className={`font-mono tabular-nums whitespace-nowrap text-right min-w-[68px] ${
                    step.kind === 'tx'
                      ? 'text-[#5EEAD4]'
                      : step.kind === 'fault'
                        ? 'text-[#FCA5A5]'
                        : step.kind === 'rx'
                          ? 'font-semibold text-[var(--text-primary)]'
                          : 'text-[#FDE68A]'
                  }`}
                >
                  {valText}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

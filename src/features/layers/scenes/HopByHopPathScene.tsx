import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { animate, ANIME_EASES, useMotionReduced } from '../../../anim';
import { runLayersHopByHopPath } from '../../../sim/layers/layerSimulation';
import { TimelineBar } from './TimelineBar';

const LAYER_COLORS: Record<number, string> = {
  1: '#38BDF8',
  2: '#22D3EE',
  3: '#34D399',
  4: '#A78BFA',
  5: '#F59E0B',
  6: '#F472B6',
  7: '#FB7185',
};

export function HopByHopPathScene({ locale }: { locale: 'en' | 'bn' }) {
  const { t } = useTranslation('layers');
  const reducedMotion = useMotionReduced();
  const pathResult = useMemo(() => runLayersHopByHopPath(), []);
  const hops = pathResult.hops;

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const cardRef = useRef<HTMLDivElement>(null);

  const activeHop = hops[step] ?? hops[0];

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const ms = Math.max(500, Math.round(1450 / speed));
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= hops.length - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, speed, reducedMotion, hops.length]);

  useEffect(() => {
    if (reducedMotion || !cardRef.current) return;
    const anim = animate(cardRef.current, {
      opacity: [0.65, 1],
      translateY: [6, 0],
      duration: 280,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [step, reducedMotion]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-semibold text-white">{t('hop.heading')}</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">{t('hop.sub')}</p>
      </div>

      {/* Horizontal ISP hop strip with per-device vertical OSI tower */}
      <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0B0F17]/80 p-3">
        <div className="grid min-w-[720px] grid-cols-9 gap-2">
          {hops.map((hop, idx) => {
            const isSelected = idx === step;
            const isPast = idx < step;
            return (
              <button
                key={hop.deviceId}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setStep(idx);
                }}
                className={`flex cursor-pointer flex-col items-center rounded-lg border p-2 text-center transition-colors ${
                  isSelected
                    ? 'border-[#22D3EE] bg-[#22D3EE]/12'
                    : isPast
                      ? 'border-white/15 bg-white/[0.04]'
                      : 'border-white/10 bg-transparent hover:bg-white/[0.04]'
                }`}
              >
                {/* 7-layer vertical tower */}
                <div className="mb-2 flex w-full flex-col gap-0.5">
                  {[7, 6, 5, 4, 3, 2, 1].map((ln) => {
                    const active = hop.processedLayers.includes(ln as 1 | 2 | 3 | 4 | 5 | 6 | 7);
                    return (
                      <div
                        key={`${hop.deviceId}-l${ln}`}
                        className="h-2.5 w-full rounded-[2px]"
                        style={{
                          backgroundColor: active
                            ? isSelected
                              ? LAYER_COLORS[ln]
                              : `${LAYER_COLORS[ln]}70`
                            : 'rgba(255,255,255,0.06)',
                        }}
                      />
                    );
                  })}
                </div>
                <div className="text-xs font-semibold leading-tight text-slate-100">{hop.hostname}</div>
                <div className="mt-0.5 font-mono text-xs text-slate-400">L1–L{hop.deepestLayer}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active hop header rewrite inspector */}
      <div ref={cardRef} className="rounded-xl border border-white/10 bg-[#0F1623] p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">
                {activeHop.hopIndex + 1}. {activeHop.hostname}
              </span>
              <span className="font-mono text-xs text-[#22D3EE]">L1–L{activeHop.deepestLayer}</span>
              <span className="text-xs text-slate-400">· {activeHop.traceAction}</span>
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {locale === 'bn' ? activeHop.noteBn : activeHop.note}
            </p>
          </div>
          {activeHop.deviceId !== 'pc' && activeHop.deviceId !== 'internet' && (
            <Link
              to={`/device/${activeHop.modelRef}?layer=L${activeHop.deepestLayer}`}
              className="text-xs font-medium text-[#22D3EE] underline-offset-4 hover:underline"
            >
              {t('sections.open3d')} →
            </Link>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className={`rounded-lg border p-2.5 ${activeHop.macChanged ? 'border-[#FBBF24]/60 bg-[#FBBF24]/10' : 'border-white/10 bg-[#0B0F17]'}`}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t('hop.srcMac')}</span>
              <span className={activeHop.macChanged ? 'font-semibold text-[#FBBF24]' : 'text-slate-500'}>
                {activeHop.macChanged ? t('hop.changed') : t('hop.unchanged')}
              </span>
            </div>
            <div className="mt-1 font-mono text-xs text-slate-100">{activeHop.srcMac}</div>
          </div>

          <div className={`rounded-lg border p-2.5 ${activeHop.vlanChanged ? 'border-[#22D3EE]/60 bg-[#22D3EE]/10' : 'border-white/10 bg-[#0B0F17]'}`}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t('hop.vlan')}</span>
              <span className={activeHop.vlanChanged ? 'font-semibold text-[#22D3EE]' : 'text-slate-500'}>
                {activeHop.vlanChanged ? t('hop.changed') : t('hop.unchanged')}
              </span>
            </div>
            <div className="mt-1 font-mono text-xs text-slate-100">{activeHop.vlanTag}</div>
          </div>

          <div className={`rounded-lg border p-2.5 ${activeHop.ttlChanged ? 'border-[#34D399]/60 bg-[#34D399]/10' : 'border-white/10 bg-[#0B0F17]'}`}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t('hop.ttl')}</span>
              <span className={activeHop.ttlChanged ? 'font-semibold text-[#34D399]' : 'text-slate-500'}>
                {activeHop.ttlChanged ? t('hop.changed') : t('hop.unchanged')}
              </span>
            </div>
            <div className="mt-1 font-mono text-xs text-slate-100">{activeHop.ttl}</div>
          </div>

          <div className={`rounded-lg border p-2.5 ${activeHop.natApplied ? 'border-[#A78BFA]/60 bg-[#A78BFA]/10' : 'border-white/10 bg-[#0B0F17]'}`}>
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t('hop.srcIp')}</span>
              <span className={activeHop.natApplied ? 'font-semibold text-[#A78BFA]' : 'text-slate-500'}>
                {activeHop.natApplied ? 'NAT' : t('hop.unchanged')}
              </span>
            </div>
            <div className="mt-1 font-mono text-xs text-slate-100">
              {activeHop.srcIp}:{activeHop.srcPort}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {t('hop.opticalBudget')}: <span className="font-mono text-slate-200">{pathResult.opticalBudgetSummary}</span>
          </span>
          {activeHop.opticalDbm !== undefined && (
            <span className="font-mono text-[#38BDF8]">
              {t('hop.opticalRx')}: {activeHop.opticalDbm.toFixed(1)} dBm ({t('sections.typicalBadge')})
            </span>
          )}
        </div>
      </div>

      <TimelineBar
        step={step}
        totalSteps={hops.length}
        playing={playing}
        speed={speed}
        reducedMotion={reducedMotion}
        onTogglePlay={() => {
          if (step >= hops.length - 1) setStep(0);
          setPlaying((p) => !p);
        }}
        onStep={() => {
          setPlaying(false);
          setStep((s) => (s + 1) % hops.length);
        }}
        onReset={() => {
          setPlaying(false);
          setStep(0);
        }}
        onScrub={(v) => {
          setPlaying(false);
          setStep(v);
        }}
        onSpeedChange={setSpeed}
      />
    </div>
  );
}

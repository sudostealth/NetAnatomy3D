import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { getDeviceById } from '../../data/loader';
import {
  getDevicesForLayer,
  getLayerDefinition,
  getLayerDeviceEntry,
  getLayerDeviceMappings,
  getLayerHeaders,
  getLayersLocaleDoc,
} from '../../data/layers/loader';
import type { LayerModelId, LayerNumber } from '../../data/layers/schema';
import { useLocale } from '../../lib/i18nFormat';
import { useAppStore } from '../../store/useAppStore';
import { animate, ANIME_EASES, useMotionReduced } from '../../anim';
import { EncapsulationScene } from './scenes/EncapsulationScene';
import { HopByHopPathScene } from './scenes/HopByHopPathScene';
import { PerLayerScene } from './scenes/PerLayerScene';
import { ModelCompareScene } from './scenes/ModelCompareScene';
import { PonLayersScene } from './scenes/PonLayersScene';
import { TroubleshootGame } from './activities/TroubleshootGame';
import { LayerQuizPanel } from './activities/LayerQuizPanel';

type StageMode = 'layer' | 'encap' | 'hop' | 'compare' | 'pon' | 'troubleshoot';
type RightTab = 'overview' | 'devices' | 'components' | 'protocols' | 'faults' | 'commands' | 'quiz';

const TCPIP_GROUP_LABELS: Record<string, { en: string; bn: string }> = {
  application: { en: 'Application (L5–L7)', bn: 'অ্যাপ্লিকেশন (L5–L7)' },
  transport: { en: 'Transport (L4)', bn: 'ট্রান্সপোর্ট (L4)' },
  internet: { en: 'Internet (L3)', bn: 'ইন্টারনেট (L3)' },
  link: { en: 'Link (L1–L2)', bn: 'লিংক (L1–L2)' },
};

export function LayersLabPage() {
  const { t } = useTranslation('layers');
  const { language: locale } = useLocale();
  const theme = useAppStore((s) => s.theme);
  const reducedMotion = useMotionReduced();

  const [selectedLayer, setSelectedLayer] = useState<LayerNumber>(2);
  const [modelMode, setModelMode] = useState<LayerModelId>('osi');
  const [stageMode, setStageMode] = useState<StageMode>('layer');
  const [rightTab, setRightTab] = useState<RightTab>('overview');
  const [filterDeviceId, setFilterDeviceId] = useState<string>('');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const panelRef = useRef<HTMLDivElement>(null);

  const doc = getLayersLocaleDoc(locale);
  const layerDef = getLayerDefinition(locale, selectedLayer);
  const layerHeaders = useMemo(() => getLayerHeaders(selectedLayer), [selectedLayer]);
  const layerDevices = useMemo(() => getDevicesForLayer(selectedLayer), [selectedLayer]);
  const allMappings = useMemo(() => getLayerDeviceMappings(), []);
  const filterEntry = useMemo(
    () => (filterDeviceId ? getLayerDeviceEntry(filterDeviceId) : undefined),
    [filterDeviceId],
  );

  // Ordered stack top-to-bottom (L7 -> L1)
  const orderedLayers = useMemo(() => [...doc.layers].sort((a, b) => b.number - a.number), [doc.layers]);

  useEffect(() => {
    setAnnouncement(
      t('stack.selectedAnnouncement', {
        code: layerDef.code,
        name: layerDef.name,
        pdu: layerDef.pdu,
      }),
    );
  }, [layerDef, t]);

  useEffect(() => {
    if (reducedMotion || !panelRef.current) return;
    const anim = animate(panelRef.current, {
      opacity: [0.75, 1],
      translateY: [4, 0],
      duration: 240,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [selectedLayer, rightTab, reducedMotion]);

  const handleStackKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = orderedLayers[Math.min(orderedLayers.length - 1, idx + 1)];
      setSelectedLayer(next.number);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = orderedLayers[Math.max(0, idx - 1)];
      setSelectedLayer(prev.number);
    }
  };

  const handleCopyCmd = (cmd: string) => {
    try {
      void navigator.clipboard.writeText(cmd);
      setCopiedCmd(cmd);
      window.setTimeout(() => setCopiedCmd(null), 1600);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 pt-24 pb-16 sm:px-6 lg:px-8">
      {/* Live region for keyboard screen-reader announcements */}
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Header row */}
      <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[70ch]">
          <p className="ty-eyebrow text-xs font-semibold text-[#22D3EE]">{t('eyebrow')}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            {t('title')}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{t('subtitle')}</p>
        </div>

        {/* Reference model toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">{t('models.label')}:</span>
          <div className="inline-flex rounded-lg border border-white/10 bg-[#0F1623] p-1">
            {(['osi', 'hybrid', 'tcpip'] as LayerModelId[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setModelMode(m);
                  if (stageMode === 'compare') setStageMode('compare');
                }}
                className={`h-7 cursor-pointer rounded-md px-3 text-xs font-medium transition-colors ${
                  modelMode === m
                    ? 'bg-[#22D3EE] text-[#0B0F17]'
                    : 'text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                {t(`models.${m}`)}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main 3-column Calm Lab workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[270px_minmax(0,1fr)_370px]">
        {/* LEFT: Vertical 7-layer stack + TCP/IP bracket + Filter by device */}
        <aside className="flex flex-col gap-4">
          <div className="rounded-xl border border-white/10 bg-[#0F1623] p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold text-slate-200">{t('stack.heading')}</h2>
              <span className="text-xs text-slate-400">{t('stack.hint')}</span>
            </div>

            <div className="flex flex-col gap-1.5" role="listbox" aria-label={t('stack.heading')}>
              {orderedLayers.map((l, idx) => {
                const isSelected = l.number === selectedLayer;
                const dimmed = filterEntry ? !filterEntry.layers.includes(l.number) : false;
                const showTcpLabel =
                  modelMode !== 'osi' &&
                  (idx === 0 || orderedLayers[idx - 1].tcpipGroup !== l.tcpipGroup);

                return (
                  <div key={l.number}>
                    {showTcpLabel && (
                      <div className="mt-2 mb-1 text-xs font-medium text-slate-400">
                        {locale === 'bn'
                          ? TCPIP_GROUP_LABELS[l.tcpipGroup].bn
                          : TCPIP_GROUP_LABELS[l.tcpipGroup].en}
                      </div>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onKeyDown={(e) => handleStackKeyDown(e, idx)}
                      onClick={() => setSelectedLayer(l.number)}
                      className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2.5 text-left transition-all ${
                        isSelected
                          ? 'bg-white/[0.08] text-white'
                          : dimmed
                            ? 'border-white/5 bg-transparent text-slate-500 opacity-50 hover:opacity-80'
                            : 'border-white/10 bg-[#0B0F17]/60 text-slate-200 hover:bg-white/[0.05]'
                      }`}
                      style={{
                        borderColor: isSelected ? l.colorToken : undefined,
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="font-mono text-xs font-semibold shrink-0"
                          style={{ color: l.colorToken }}
                        >
                          {l.code}
                        </span>
                        <span className="truncate text-sm font-medium">{l.shortName}</span>
                      </div>
                      <span className="ml-2 shrink-0 text-xs text-slate-400">
                        {l.number === 1
                          ? 'Bits'
                          : l.number === 2
                            ? 'Frame'
                            : l.number === 3
                              ? 'Packet'
                              : l.number === 4
                                ? 'Seg/Dgm'
                                : 'Data'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Filter by device card */}
          <div className="rounded-xl border border-white/10 bg-[#0F1623] p-3">
            <label className="block text-xs font-semibold text-slate-200">
              {t('stack.filterByDevice')}
              <select
                value={filterDeviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFilterDeviceId(id);
                  const entry = id ? getLayerDeviceEntry(id) : undefined;
                  if (entry) setSelectedLayer(entry.deepestLayer);
                }}
                className="mt-2 h-9 w-full cursor-pointer rounded-lg border border-white/15 bg-[#0B0F17] px-2.5 text-xs text-slate-100 outline-none focus:border-[#22D3EE]"
              >
                <option value="">{t('stack.allDevices')}</option>
                {allMappings.map((m) => {
                  const d = getDeviceById(m.deviceId);
                  return (
                    <option key={m.deviceId} value={m.deviceId}>
                      {d ? d.name : m.deviceId} (L1–L{m.deepestLayer})
                    </option>
                  );
                })}
              </select>
            </label>

            {filterEntry && (
              <div className="mt-3 rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-xs">
                <div className="font-semibold text-white">
                  {getDeviceById(filterEntry.deviceId)?.name ?? filterEntry.deviceId}
                </div>
                <p className="mt-1 leading-relaxed text-slate-300">
                  {locale === 'bn' ? filterEntry.roleBn : filterEntry.role}
                </p>
                <div className="mt-2 text-slate-400">
                  {t('sections.processesLayers')}:{' '}
                  <span className="font-mono text-[#22D3EE]">
                    {filterEntry.layers.map((n) => `L${n}`).join(', ')}
                  </span>
                </div>
                {filterEntry.boundaryCase && filterEntry.boundaryNote && (
                  <p className="mt-1.5 text-xs text-[#FBBF24]">
                    {t('sections.boundaryTag')}:{' '}
                    {locale === 'bn' ? filterEntry.boundaryNoteBn : filterEntry.boundaryNote}
                  </p>
                )}
                <Link
                  to={`/device/${filterEntry.deviceId}?layer=L${filterEntry.deepestLayer}`}
                  className="mt-2 inline-flex items-center gap-1 font-medium text-[#22D3EE] hover:underline"
                >
                  {t('sections.open3d')}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER STAGE: Scene selector + interactive animated stage */}
        <section className="flex min-w-0 flex-col gap-4 rounded-xl border border-white/10 bg-[#0F1623] p-4">
          <div className="flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
            {(['layer', 'encap', 'hop', 'compare', 'pon', 'troubleshoot'] as StageMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setStageMode(mode)}
                className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
                  stageMode === mode
                    ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                    : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.06]'
                }`}
              >
                {t(`modes.${mode}`)}
              </button>
            ))}
          </div>

          {stageMode === 'layer' && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="font-mono text-sm font-semibold"
                    style={{ color: layerDef.colorToken }}
                  >
                    {layerDef.code}
                  </span>
                  <h2 className="text-lg font-semibold text-white">{layerDef.name}</h2>
                  <span className="text-xs text-slate-400">· {layerDef.pdu}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{layerDef.purpose}</p>
              </div>
              <PerLayerScene layer={selectedLayer} locale={locale} />
            </div>
          )}

          {stageMode === 'encap' && <EncapsulationScene locale={locale} />}
          {stageMode === 'hop' && <HopByHopPathScene locale={locale} />}
          {stageMode === 'compare' && (
            <ModelCompareScene
              locale={locale}
              activeModel={modelMode}
              onSelectModel={setModelMode}
            />
          )}
          {stageMode === 'pon' && <PonLayersScene locale={locale} />}
          {stageMode === 'troubleshoot' && <TroubleshootGame locale={locale} />}

          <p className="mt-auto border-t border-white/10 pt-3 text-xs text-slate-400">
            {doc.standardNote}
          </p>
        </section>

        {/* RIGHT PANEL: Tabbed deep-dive reference */}
        <aside className="flex min-w-0 flex-col rounded-xl border border-white/10 bg-[#0F1623]">
          <div className="flex flex-wrap gap-1 border-b border-white/10 p-2">
            {(['overview', 'devices', 'components', 'protocols', 'faults', 'commands', 'quiz'] as RightTab[]).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setRightTab(tab)}
                  className={`h-8 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors ${
                    rightTab === tab
                      ? 'bg-[#22D3EE] text-[#0B0F17]'
                      : 'text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  {t(`tabs.${tab}`)}
                </button>
              ),
            )}
          </div>

          <div ref={panelRef} className="max-h-[720px] overflow-y-auto p-4 text-xs">
            {rightTab === 'overview' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                  <div>
                    <span className="text-slate-400">{t('sections.pdu')}: </span>
                    <span className="font-medium text-white">{layerDef.pdu}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">{t('sections.addressing')}: </span>
                    <span className="font-medium text-white">{layerDef.addressing}</span>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-white">{t('sections.functions')}</h3>
                  <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-slate-300">
                    {layerDef.functions.map((fn) => (
                      <li key={fn}>{fn}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-white">{t('sections.ispExamples')}</h3>
                  <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-slate-300">
                    {layerDef.ispExamples.map((ex) => (
                      <li key={ex}>{ex}</li>
                    ))}
                  </ul>
                </div>

                {layerDef.boundaryNotes.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-[#FBBF24]">
                      {t('sections.boundaryCases')}
                    </h3>
                    <div className="mt-1.5 flex flex-col gap-2">
                      {layerDef.boundaryNotes.map((bn) => (
                        <div
                          key={bn.item}
                          className="rounded-lg border border-[#FBBF24]/30 bg-[#FBBF24]/8 p-2.5"
                        >
                          <div className="font-semibold text-white">
                            {bn.item} · L{bn.layers.join('/L')}
                          </div>
                          <p className="mt-1 leading-relaxed text-slate-300">{bn.explanation}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {layerDef.relatedLessons.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-white">{t('sections.relatedLessons')}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {layerDef.relatedLessons.map((lid) => (
                        <Link
                          key={lid}
                          to={`/learn?lesson=${lid}`}
                          className="text-xs font-medium text-[#22D3EE] underline-offset-4 hover:underline"
                        >
                          {t('sections.openLesson')}: {lid} →
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {rightTab === 'devices' && (
              <div className="grid grid-cols-1 gap-2.5">
                {layerDevices.map((entry) => {
                  const dev = getDeviceById(entry.deviceId);
                  return (
                    <Link
                      key={entry.deviceId}
                      to={`/device/${entry.deviceId}?layer=L${selectedLayer}`}
                      className="flex gap-3 rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 transition-colors hover:border-[#22D3EE]/60"
                    >
                      <img
                        src={`/thumbs/${entry.deviceId}-360${theme === 'light' ? '-light' : ''}.svg`}
                        alt={dev?.name ?? entry.deviceId}
                        loading="lazy"
                        className="h-14 w-16 shrink-0 rounded-md border border-white/10 bg-[#070B12] object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-white">
                          {dev?.name ?? entry.deviceId}
                        </div>
                        <div className="mt-0.5 text-xs text-[#22D3EE]">
                          {t('sections.deepest')}: L{entry.deepestLayer}
                          {entry.boundaryCase ? ` · ${t('sections.boundaryTag')}` : ''}
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                          {locale === 'bn' ? entry.roleBn : entry.role}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {rightTab === 'components' && (
              <div className="flex flex-col gap-2.5">
                {layerDef.components.map((c) => (
                  <div key={c.name} className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{c.name}</span>
                      <span className="text-xs text-slate-400">{c.kind}</span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-300">{c.detail}</p>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'protocols' && (
              <div className="flex flex-col gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-white">{t('sections.standards')}</h3>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs text-slate-300">
                    {layerDef.standards.join(' · ')}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-white">{t('tabs.protocols')}</h3>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-300">
                    {layerDef.protocols.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>

                {layerHeaders.length === 0 ? (
                  <p className="text-slate-400">{t('sections.noHeaders')}</p>
                ) : (
                  layerHeaders.map((hdr) => (
                    <div key={hdr.id} className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                      <div className="font-semibold text-white">
                        {hdr.name} <span className="font-normal text-slate-400">· {hdr.standard}</span>
                      </div>
                      <p className="mt-1 text-slate-300">
                        {locale === 'bn' ? hdr.summaryBn : hdr.summary}
                      </p>
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        {hdr.fields.map((f) => (
                          <div
                            key={f.name}
                            className="rounded-md border border-white/10 bg-[#0F1623] p-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-white">{f.name}</span>
                              <span className="font-mono text-xs text-slate-400">{f.bits}</span>
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-[#22D3EE]">{f.example}</div>
                            <p className="mt-1 text-slate-300">
                              {locale === 'bn' ? f.explanationBn : f.explanation}
                            </p>
                            <div className="mt-1 text-xs text-slate-400">
                              {f.rewriteOnHop ? t('sections.rewritesOnHop') : t('sections.preservedEndToEnd')}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {rightTab === 'faults' && (
              <div className="flex flex-col gap-3">
                {layerDef.faults.map((f) => (
                  <div key={f.id} className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                    <div className="font-semibold text-white">{f.title}</div>
                    <p className="mt-1 text-slate-300">{f.symptom}</p>
                    <p className="mt-1.5 text-slate-400">
                      <span className="font-medium text-slate-300">{t('sections.likelyCause')}:</span>{' '}
                      {f.likelyCause}
                    </p>
                    <p className="mt-1 text-slate-400">
                      <span className="font-medium text-slate-300">{t('sections.checkTool')}:</span>{' '}
                      {f.checkTool}
                    </p>
                    <Link
                      to="/labs/missions"
                      className="mt-2 inline-block font-medium text-[#22D3EE] hover:underline"
                    >
                      {t('sections.openMissions')} →
                    </Link>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'commands' && (
              <div className="flex flex-col gap-2.5">
                {layerDef.cliCommands.map((cmd) => (
                  <div key={cmd.command} className="rounded-lg border border-white/10 bg-[#0B0F17] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#22D3EE]">{cmd.vendor}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyCmd(cmd.command)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs text-slate-300 hover:text-white"
                      >
                        {copiedCmd === cmd.command ? (
                          <Check className="h-3.5 w-3.5 text-[#34D399]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedCmd === cmd.command ? t('sections.copied') : t('sections.copyCmd')}
                        </span>
                      </button>
                    </div>
                    <pre className="mt-1.5 overflow-x-auto rounded bg-[#070B12] px-2.5 py-2 font-mono text-xs text-slate-100">
                      {cmd.command}
                    </pre>
                    <p className="mt-1.5 text-slate-400">{cmd.purpose}</p>
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'quiz' && <LayerQuizPanel layer={selectedLayer} locale={locale} />}
          </div>
        </aside>
      </div>
    </main>
  );
}

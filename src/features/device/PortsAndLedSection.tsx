import { useMemo, useState } from 'react';
import { Network, Search, X } from 'lucide-react';
import type { ReferenceDevice } from '../../data/referenceSchema';
import type { DeviceHotspotView } from '../../data/loader';
import type { DeviceData, FaceName, ModuleData } from '../../data/schemas';
import {
  buildDeviceLedLegend,
  buildExpandedPortInventory,
  type PhysicalPortRow,
} from '../../engine/devicePhaseU3';
import type { LedScenario } from '../../store/useAppStore';
import { useAppStore } from '../../store/useAppStore';
import { ALL_LED_SCENARIOS, normalizeScenarioId } from '../../three/led/scenarioMatrix';
import type { LedSizeBoost } from '../../three/led/types';
import { Accordion } from '../../ui/primitives';
import { GlossaryText } from '../../ui/GlossaryTerm';
import { useLocale } from '../../lib/i18nFormat';

interface PortsAndLedSectionProps {
  device: DeviceData;
  reference?: ReferenceDevice;
  modules: ModuleData[];
  hotspots: DeviceHotspotView[];
  selectedHotspotId: string | null;
  ledScenario: LedScenario;
  ledPowerOn: boolean;
  onSelectPort: (hotspotId: string, face: FaceName) => void;
  onHoverPort: (hotspotId: string | null) => void;
  onSetLedScenario: (scenario: LedScenario) => void;
  onSetLedPowerOn: (powerOn: boolean) => void;
  onOpenAnalyzer?: () => void;
}

const SIZE_BOOST_OPTIONS: LedSizeBoost[] = [1, 1.5, 2];

type PortGroupKey = 'SFP28' | 'SFP+' | 'SFP' | 'QSFP+' | 'PON / Optical' | 'RJ45' | 'Console' | 'Other';

const GROUP_ORDER: PortGroupKey[] = [
  'SFP28',
  'SFP+',
  'SFP',
  'QSFP+',
  'PON / Optical',
  'RJ45',
  'Console',
  'Other',
];

function classifyPortGroup(row: PhysicalPortRow): PortGroupKey {
  const conn = row.connector.toUpperCase();
  const label = row.silkscreenLabel.toUpperCase();
  const os = row.osName.toUpperCase();
  if (row.typicalUse === 'console' || label.includes('CON') || os.includes('CON')) {
    return 'Console';
  }
  if (conn.includes('QSFP')) return 'QSFP+';
  if (conn.includes('SFP28')) return 'SFP28';
  if (conn.includes('SFP+')) return 'SFP+';
  if (conn.includes('SFP')) return 'SFP';
  if (
    row.typicalUse === 'pon' ||
    conn.includes('SC/') ||
    conn.includes('LC/') ||
    conn.includes('FC') ||
    conn.includes('PON')
  ) {
    return 'PON / Optical';
  }
  if (conn.includes('RJ45') || conn.includes('ETHER')) return 'RJ45';
  return 'Other';
}

export function PortsAndLedSection({
  device,
  reference,
  modules,
  selectedHotspotId,
  ledScenario,
  ledPowerOn,
  onSelectPort,
  onHoverPort,
  onSetLedScenario,
  onSetLedPowerOn,
  onOpenAnalyzer,
}: PortsAndLedSectionProps) {
  const { t, isBn, n } = useLocale('device');
  const [query, setQuery] = useState('');
  const ledSizeBoost = useAppStore((s) => s.ledSizeBoost);
  const setLedSizeBoost = useAppStore((s) => s.setLedSizeBoost);
  const trafficLoad = useAppStore((s) => s.trafficLoad);
  const setTrafficLoad = useAppStore((s) => s.setTrafficLoad);
  const hoveredLedId = useAppStore((s) => s.hoveredLedId);
  const setHoveredLedId = useAppStore((s) => s.setHoveredLedId);
  const canonicalScenario = normalizeScenarioId(ledScenario);

  const inventory = useMemo(
    () => buildExpandedPortInventory(device, reference, modules),
    [device, modules, reference],
  );

  const ledRows = useMemo(
    () => buildDeviceLedLegend(device, reference, ledScenario, ledPowerOn),
    [device, ledPowerOn, ledScenario, reference],
  );

  const filteredPorts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return inventory;
    return inventory.filter((r) =>
      `${r.silkscreenLabel} ${r.osName} ${r.connector} ${r.medium} ${r.typicalUse} ${r.speedList.join(' ')} ${r.face}`
        .toLowerCase()
        .includes(q),
    );
  }, [inventory, query]);

  const groupedPorts = useMemo(() => {
    const buckets = new Map<PortGroupKey, PhysicalPortRow[]>();
    for (const row of filteredPorts) {
      const key = classifyPortGroup(row);
      const list = buckets.get(key) ?? [];
      list.push(row);
      buckets.set(key, list);
    }
    return GROUP_ORDER.filter((k) => (buckets.get(k)?.length ?? 0) > 0).map((key) => ({
      key,
      rows: buckets.get(key) ?? [],
    }));
  }, [filteredPorts]);

  return (
    <div className="space-y-5">
      {/* Searchable header */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-200">
              {t('tabs.ports')} ({n(inventory.length)})
            </h2>
            <p className="text-xs text-slate-400">
              {isBn ? 'যেকোনো পোর্টে ক্লিক করলে 3D ক্যামেরা সেখানে যাবে।' : 'Select a port to fly the 3D camera directly to it.'}
            </p>
          </div>
          {onOpenAnalyzer && (
            <button
              type="button"
              onClick={onOpenAnalyzer}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-3 py-1.5 text-xs font-medium text-[#22D3EE] hover:bg-[#22D3EE]/18 whitespace-nowrap cursor-pointer"
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              {isBn ? 'কী লাগবে?' : 'What plugs in?'}
            </button>
          )}
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isBn ? 'পোর্ট খুঁজুন (যেমন sfp, eth1, pon)...' : 'Filter ports (e.g. sfp, eth1, console, pon)...'}
            aria-label={isBn ? 'ডিভাইস পোর্ট খুঁজুন' : 'Search device ports'}
            className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] py-2 pr-9 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={isBn ? 'পোর্ট সার্চ মুছুন' : 'Clear port search'}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Grouped Searchable Port List */}
      {groupedPorts.length === 0 ? (
        <div className="rounded-[12px] bg-[#0B0F17]/70 px-4 py-6 text-center text-xs text-slate-400">
          {isBn ? `"${query}"-এর সাথে কোনো পোর্ট মেলেনি।` : `No ports match "${query}".`}
        </div>
      ) : (
        <div className="space-y-4">
          {groupedPorts.map(({ key, rows }) => (
            <div key={key} className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <h3 className="font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  {key}
                </h3>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {n(rows.length)}
                </span>
              </div>

              <div className="divide-y divide-white/[0.05] overflow-hidden rounded-[12px] bg-[#0B0F17]/80 border border-white/[0.06]">
                {rows.map((row) => {
                  const selected = selectedHotspotId === row.hotspotId;
                  const uncertain = row.provenance.kind === 'unverified';
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => onSelectPort(row.hotspotId, row.face)}
                      onMouseEnter={() => onHoverPort(row.hotspotId)}
                      onMouseLeave={() => onHoverPort(null)}
                      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#22D3EE]/14 text-slate-100'
                          : 'text-slate-300 hover:bg-[#172033]/75'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-100 truncate">
                            {row.silkscreenLabel}
                          </span>
                          <span className="font-mono text-[11px] text-[#22D3EE] truncate">
                            {row.osName}
                          </span>
                          {uncertain && (
                            <span
                              title={row.provenance.note ?? 'Unverified port specification'}
                              aria-label="Uncertain value"
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FBBF24]/85"
                            />
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                          <span>{row.connector}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{row.face}</span>
                          {row.poe !== '—' && row.poe !== 'none' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#A78BFA]">{row.poe}</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono text-[11px] text-slate-300 tabular-nums">
                        <div>{row.speedList.slice(0, 2).join(' / ')}</div>
                        <div className="text-[10px] text-slate-500 uppercase">
                          {row.typicalUse}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Calm Progressive Disclosure: LED Legend & Live Simulator */}
      <Accordion
        title={t('ports.ledLegendTitle')}
        subtitle={!ledPowerOn ? (isBn ? 'পাওয়ার বন্ধ' : 'Power Off') : t(`ports.scenarios.${canonicalScenario}`)}
        defaultOpen={true}
      >
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-400">{t('ports.ledScenarioTitle')}</span>
            <button
              type="button"
              onClick={() => onSetLedPowerOn(!ledPowerOn)}
              className={`rounded-full px-3 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                ledPowerOn
                  ? 'bg-[#34D399]/15 text-[#A7F3D0]'
                  : 'bg-[#F87171]/15 text-[#FCA5A5]'
              }`}
            >
              {ledPowerOn ? (isBn ? 'পাওয়ার: চালু' : 'Power: ON') : (isBn ? 'পাওয়ার: বন্ধ' : 'Power: OFF')}
            </button>
          </div>

          {/* All 11 Live LED Scenarios */}
          <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('ports.ledScenarioTitle')}>
            {ALL_LED_SCENARIOS.map((meta) => {
              const active = canonicalScenario === meta.id && ledPowerOn;
              const isDanger = meta.id === 'los' || meta.id === 'rogue-onu' || meta.id === 'overheat' || meta.id === 'psu-fail';
              return (
                <button
                  key={meta.id}
                  type="button"
                  data-testid={`led-scenario-${meta.id}`}
                  onClick={() => onSetLedScenario(meta.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? meta.id === 'normal'
                        ? 'bg-[#34D399] text-[#0B0F17] font-semibold'
                        : isDanger
                          ? 'bg-[#F87171] text-[#0B0F17] font-semibold'
                          : 'bg-[#FBBF24] text-[#0B0F17] font-semibold'
                      : 'bg-[#0B0F17] text-slate-300 border border-white/[0.06] hover:bg-[#172033]'
                  }`}
                >
                  {isBn ? meta.labelBn : meta.labelEn}
                </button>
              );
            })}
          </div>

          {/* LED Size Boost + Traffic Activity Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-[12px] border border-white/[0.06] bg-[#0B0F17]/75 p-2.5">
            <div className="space-y-1">
              <span className="text-[10.5px] font-medium text-slate-400">
                {isBn ? 'LED আকার বৃদ্ধি' : 'LED size boost'}
              </span>
              <div className="flex items-center gap-1" role="group" aria-label="LED size boost">
                {SIZE_BOOST_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    data-testid={`led-boost-${opt}`}
                    onClick={() => setLedSizeBoost(opt)}
                    className={`flex-1 rounded-[8px] py-1 font-mono text-[11px] font-medium cursor-pointer ${
                      ledSizeBoost === opt
                        ? 'bg-[#22D3EE] text-[#0B0F17]'
                        : 'bg-[#172033] text-slate-300 hover:text-white'
                    }`}
                  >
                    {n(`x${opt}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-medium text-slate-400">
                  {isBn ? 'ট্রাফিক লোড' : 'Traffic load'}
                </span>
                <span className="font-mono text-[#22D3EE] tabular-nums">
                  {n(`${Math.round(trafficLoad * 100)}%`)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={trafficLoad}
                aria-label={isBn ? 'ট্রাফিক লোড' : 'Traffic load'}
                onChange={(e) => setTrafficLoad(Number(e.target.value))}
                className="w-full accent-[#22D3EE]"
              />
            </div>
          </div>

          <div className="rounded-[10px] border border-[#22D3EE]/25 bg-[#0e1a2a] px-3 py-2 text-xs leading-relaxed text-slate-200">
            <span className="font-semibold text-[#22D3EE]">
              {isBn ? 'NOC-এর করণীয়: ' : 'What the NOC should do: '}
            </span>
            <GlossaryText
              text={
                !ledPowerOn
                  ? t('ports.nocActions.psu-fail')
                  : t(`ports.nocActions.${canonicalScenario}`)
              }
            />
          </div>

          <div className="divide-y divide-white/[0.06] rounded-[12px] bg-[#0B0F17]/80 text-xs">
            {ledRows.map((led) => {
              const tone =
                led.currentStateTone === 'ok'
                  ? 'text-[#34D399]'
                  : led.currentStateTone === 'warn'
                    ? 'text-[#FBBF24]'
                    : led.currentStateTone === 'fail'
                      ? 'text-[#F87171]'
                      : 'text-slate-500';
              const isHovered = hoveredLedId === led.id || (led.hotspotId && hoveredLedId === led.hotspotId);
              return (
                <div
                  key={led.id}
                  onMouseEnter={() => {
                    if (led.hotspotId) {
                      onHoverPort(led.hotspotId);
                      setHoveredLedId(led.hotspotId);
                    }
                  }}
                  onMouseLeave={() => {
                    onHoverPort(null);
                    setHoveredLedId(null);
                  }}
                  onClick={() => {
                    if (led.hotspotId) onSelectPort(led.hotspotId, 'front');
                  }}
                  className={`flex items-start justify-between gap-3 px-3.5 py-2.5 transition-colors ${
                    isHovered
                      ? 'bg-[#22D3EE]/14'
                      : led.hotspotId
                        ? 'cursor-pointer hover:bg-[#172033]/60'
                        : ''
                  }`}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 font-mono font-semibold text-slate-100">
                      <span
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/25"
                        style={{ backgroundColor: led.colorHex }}
                        aria-hidden="true"
                      />
                      <span>{led.ledName}</span>
                      {led.isGeneric && (
                        <span
                          title={isBn ? 'সাধারণ কনভেনশন' : 'Generic behavior convention'}
                          className="rounded-full bg-[#FBBF24]/15 px-1.5 py-0.5 font-sans text-[9.5px] font-medium text-[#FDE68A]"
                        >
                          {isBn ? 'জেনেরিক' : 'generic'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      <GlossaryText text={led.solidMeaning} maxHighlights={2} />
                    </p>
                  </div>
                  <span className={`font-mono text-[11px] font-medium shrink-0 ${tone}`}>
                    {led.currentStateLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </Accordion>
    </div>
  );
}

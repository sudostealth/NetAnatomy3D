import { useMemo } from 'react';
import { Link } from 'react-router';
import { Layers } from 'lucide-react';
import { getBrands, getDevices } from '../../data/loader';
import type { DeviceData } from '../../data/schemas';
import { useAppStore } from '../../store/useAppStore';
import { useLocale } from '../../lib/i18nFormat';
import { localizeDeviceRole } from '../../data/i18n';
import { Badge, Button, Card, EmptyState } from '../../ui/primitives';

export function ComparePage() {
  const { t, isBn, n } = useLocale('labs');
  const devices = getDevices();
  const brands = getBrands();
  const compareIds = useAppStore((s) => s.compareIds);
  const toggleCompareId = useAppStore((s) => s.toggleCompareId);

  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);

  const selectedDevices = useMemo(
    () =>
      compareIds
        .map((id) => devices.find((d) => d.id === id))
        .filter((d): d is DeviceData => Boolean(d)),
    [compareIds, devices],
  );

  const addableDevices = useMemo(
    () => devices.filter((d) => !compareIds.includes(d.id)),
    [compareIds, devices],
  );

  return (
    <main className="relative z-10 mx-auto max-w-[1440px] px-5 py-14 md:py-20 sm:px-6 space-y-10">
      <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <h1 className="text-[36px] sm:text-[40px] leading-[1.15] font-bold tracking-tight text-slate-100">
            {t('compare.title')}
          </h1>
          <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">
            {t('compare.subtitle')}
          </p>
        </div>

        {selectedDevices.length < 3 && (
          <div className="flex items-center gap-3">
            <label htmlFor="add-compare-device" className="text-sm text-slate-400">
              {t('compare.addDevice')}
            </label>
            <select
              id="add-compare-device"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  toggleCompareId(e.target.value);
                  e.target.value = '';
                }
              }}
              className="rounded-[12px] border border-white/[0.06] bg-[#111827] px-3.5 py-2 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
            >
              <option value="" disabled>
                {t('compare.addDevice')} ({n(`${selectedDevices.length}/3`)})...
              </option>
              {addableDevices.map((d) => (
                <option key={d.id} value={d.id}>
                  {brandMap.get(d.brand) ?? d.brand} — {d.model}
                </option>
              ))}
            </select>
          </div>
        )}
      </header>

      {selectedDevices.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" aria-hidden="true" />}
          title={t('compare.emptyTitle')}
          description={t('compare.emptyDesc')}
          action={
            <Button to="/catalog" variant="primary">
              {isBn ? 'ক্যাটালগ থেকে ডিভাইস বেছে নিন' : 'Select Devices in Catalog'}
            </Button>
          }
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full border-collapse text-left text-[15px]">
            <thead>
              <tr className="border-b border-white/[0.1] bg-[#172033]">
                <th className="min-w-[200px] whitespace-nowrap px-5 py-3.5 font-semibold text-[var(--text-primary)]">
                  {isBn ? 'বৈশিষ্ট্য' : 'Specification'}
                </th>
                {selectedDevices.map((dev) => (
                  <th key={dev.id} className="min-w-[260px] px-5 py-3.5 align-top bg-[#172033]">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[13px] font-medium text-[#5EEAD4]">
                          {brandMap.get(dev.brand) ?? dev.brand}
                        </p>
                        <Link
                          to={`/device/${dev.id}`}
                          className="ty-link text-[16px] font-semibold text-[var(--text-primary)]"
                        >
                          {dev.name}
                        </Link>
                      </div>
                      <Button variant="quiet" size="sm" onClick={() => toggleCompareId(dev.id)}>
                        {t('compare.remove')}
                      </Button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              <tr className="min-h-[44px]">
                <td className="px-5 py-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {t('compare.specs.category')}
                </td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="px-5 py-3 font-mono text-[14px] text-[var(--text-primary)]">
                    {d.model} · {d.category}
                  </td>
                ))}
              </tr>
              <tr className="min-h-[44px] bg-white/[0.02]">
                <td className="px-5 py-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {isBn ? 'ফর্ম ফ্যাক্টর' : 'Form Factor'}
                </td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="px-5 py-3 font-mono text-[14px] text-[var(--text-primary)]">
                    {d.formFactor}
                  </td>
                ))}
              </tr>
              <tr className="min-h-[44px]">
                <td className="px-5 py-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {t('compare.specs.dimensions')}
                </td>
                {selectedDevices.map((d) => (
                  <td
                    key={d.id}
                    data-readout
                    className="px-5 py-3 font-mono text-[14px] text-[var(--text-primary)] tabular-nums whitespace-nowrap"
                  >
                    {n(`${d.dimensionsMM.width} × ${d.dimensionsMM.height} × ${d.dimensionsMM.depth}`)}{'\u00A0'}mm
                  </td>
                ))}
              </tr>
              <tr className="min-h-[44px] bg-white/[0.02]">
                <td className="px-5 py-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {isBn ? 'ওজন' : 'Weight'}
                </td>
                {selectedDevices.map((d) => (
                  <td
                    key={d.id}
                    data-readout
                    className="px-5 py-3 font-mono text-[14px] text-[var(--text-primary)] tabular-nums whitespace-nowrap"
                  >
                    {d.weightKg ? `${n(d.weightKg)}\u00A0kg` : '—'}
                  </td>
                ))}
              </tr>
              <tr className="min-h-[44px]">
                <td className="px-5 py-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {t('compare.specs.power')}
                </td>
                {selectedDevices.map((d) => (
                  <td
                    key={d.id}
                    data-readout
                    className="px-5 py-3 font-mono text-[14px] text-[var(--text-primary)] tabular-nums whitespace-nowrap"
                  >
                    {d.powerInput} ({n(d.powerW)}{'\u00A0'}W)
                  </td>
                ))}
              </tr>
              <tr className="min-h-[44px] bg-white/[0.02]">
                <td className="px-5 py-3 font-medium text-[var(--text-secondary)] whitespace-nowrap">
                  {t('compare.specs.portsCount')}
                </td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="px-5 py-3 text-[var(--text-primary)] space-y-1">
                    {d.ports.map((p) => (
                      <div key={p.id} data-readout className="font-mono text-[13px] tabular-nums">
                        {p.label} ({p.speed.join('/')})
                      </div>
                    ))}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{t('compare.specs.slotsCount')}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 text-slate-200 space-y-1">
                    {d.slots.length === 0 ? (
                      <span className="text-sm text-[var(--text-muted)]">{isBn ? 'শুধু ফিক্সড পোর্ট' : 'Fixed ports only'}</span>
                    ) : (
                      d.slots.map((s) => (
                        <div key={s.id} className="font-mono text-xs">
                          {s.label} [{s.acceptedModuleTypes.join(', ')}]
                        </div>
                      ))
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{t('compare.specs.role')}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 leading-[1.6] text-slate-300">
                    {localizeDeviceRole(d.typicalIspRole, isBn ? 'bn' : 'en')}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{isBn ? 'ডেটাশিট যাচাই' : 'Datasheet Verification'}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5">
                    {d.unverified ? (
                      <Badge tone="amber">{isBn ? 'অযাচাইকৃত' : 'Unverified'}</Badge>
                    ) : (
                      <Badge tone="green">{isBn ? 'যাচাইকৃত' : 'Verified Standard'}</Badge>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Card>
      )}
    </main>
  );
}

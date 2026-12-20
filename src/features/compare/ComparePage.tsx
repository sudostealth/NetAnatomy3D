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
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] bg-[#172033]/65">
                <th className="w-52 p-5 font-semibold text-slate-300">{isBn ? 'বৈশিষ্ট্য' : 'Specification'}</th>
                {selectedDevices.map((dev) => (
                  <th key={dev.id} className="min-w-[260px] p-5 align-top">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-[#22D3EE]">
                          {brandMap.get(dev.brand) ?? dev.brand}
                        </p>
                        <Link
                          to={`/device/${dev.id}`}
                          className="text-base font-semibold text-slate-100 hover:text-[#22D3EE]"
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
              <tr>
                <td className="p-5 font-medium text-slate-400">{t('compare.specs.category')}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 font-mono text-xs text-slate-100">
                    {d.model} · {d.category}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{isBn ? 'ফর্ম ফ্যাক্টর' : 'Form Factor'}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 font-mono text-xs text-slate-100">
                    {d.formFactor}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{t('compare.specs.dimensions')}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 font-mono text-xs text-slate-100 tabular-nums">
                    {n(`${d.dimensionsMM.width} × ${d.dimensionsMM.height} × ${d.dimensionsMM.depth}`)} mm
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{isBn ? 'ওজন' : 'Weight'}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 font-mono text-xs text-slate-100 tabular-nums">
                    {d.weightKg ? `${n(d.weightKg)} kg` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{t('compare.specs.power')}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 font-mono text-xs text-slate-100 tabular-nums">
                    {d.powerInput} ({n(d.powerW)} W)
                  </td>
                ))}
              </tr>
              <tr>
                <td className="p-5 font-medium text-slate-400">{t('compare.specs.portsCount')}</td>
                {selectedDevices.map((d) => (
                  <td key={d.id} className="p-5 text-slate-200 space-y-1">
                    {d.ports.map((p) => (
                      <div key={p.id} className="font-mono text-xs">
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
                      <span className="text-sm text-slate-500">{isBn ? 'শুধু ফিক্সড পোর্ট' : 'Fixed ports only'}</span>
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

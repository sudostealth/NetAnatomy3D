import { useMemo, useState } from 'react';
import { ArrowUpRight, Grid3X3, Search } from 'lucide-react';
import { getBrandById, getDevices } from '../../data/loader';
import type { DeviceCategory, DeviceData, DeviceFaceData, FaceElementData, FaceName } from '../../data/schemas';
import { FACE_LABELS, FACE_NAMES } from '../../three/builders/chassis/faceCoordinates';
import { useLocale } from '../../lib/i18nFormat';
import { Button, Card, Pill } from '../../ui/primitives';

const CATEGORY_IDS: Array<'all' | DeviceCategory> = [
  'all',
  'router',
  'switch',
  'olt',
  'onu',
  'access-point',
  'media-converter',
  'splitter',
  'calibration',
];

function faceElementColor(el: FaceElementData): { fill: string; stroke: string } {
  switch (el.kind) {
    case 'port': {
      const sub = el.props?.subtype;
      if (sub === 'scApc') return { fill: '#10b981', stroke: '#34d399' };
      if (sub === 'scUpc' || sub === 'pon-sc' || sub === 'lc') return { fill: '#2563eb', stroke: '#60a5fa' };
      if (sub === 'sfp' || sub === 'sfpPlus' || sub === 'sfp28' || sub === 'qsfpPlus') {
        return { fill: '#0284c7', stroke: '#38bdf8' };
      }
      if (sub === 'iec-c14' || sub === 'dc-barrel' || sub === 'dc-terminal') {
        return { fill: '#f59e0b', stroke: '#fbbf24' };
      }
      return { fill: '#334155', stroke: '#94a3b8' };
    }
    case 'led':
      return {
        fill: el.props?.ledColor === 'blue' || el.props?.ledColor === 'cyan' ? '#22d3ee' : '#34d399',
        stroke: '#86efac',
      };
    case 'fan':
      return { fill: '#1e293b', stroke: '#38bdf8' };
    case 'psu-bay':
      return { fill: '#3f2e16', stroke: '#f59e0b' };
    case 'line-card-slot':
      return { fill: '#1e293b', stroke: '#a78bfa' };
    case 'vent':
      return { fill: '#090d14', stroke: '#334155' };
    case 'antenna':
      return { fill: '#cbd5e1', stroke: '#f8fafc' };
    case 'stickerArea':
      return { fill: '#cbd5e1', stroke: '#64748b' };
    case 'button':
      return { fill: '#f87171', stroke: '#fca5a5' };
    case 'groundStud':
      return { fill: '#d97706', stroke: '#fcd34d' };
    default:
      return { fill: '#1e293b', stroke: '#475569' };
  }
}

function FaceContactCard({
  device,
  face,
  faceData,
}: {
  device: DeviceData;
  face: FaceName;
  faceData?: DeviceFaceData;
}) {
  if (!faceData) {
    return (
      <div className="rounded-[12px] bg-[#F87171]/10 p-3 text-xs text-[#FECACA]">
        Missing {FACE_LABELS[face]}
      </div>
    );
  }

  const w = faceData.widthMM;
  const h = faceData.heightMM;
  const pad = 12;
  const isDisc = device.shape?.type === 'disc' && (face === 'top' || face === 'bottom');
  const finishColor =
    faceData.material?.finish === 'whiteAbsMatte' || faceData.material?.finish === 'whitePolycarbonate'
      ? '#1e293b'
      : faceData.material?.finish === 'blackAnodized'
        ? '#090d16'
        : '#111827';

  return (
    <div className="flex flex-col justify-between rounded-[12px] bg-[#0B0F17]/75 p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-1 text-xs">
        <span className="font-medium text-[#22D3EE]">
          {FACE_LABELS[face]}
        </span>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
          {Math.round(w)}×{Math.round(h)} mm
        </span>
      </div>

      <div className="flex h-24 items-center justify-center rounded-[8px] bg-[#070A10] p-1">
        <svg
          viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`}
          className="max-h-full max-w-full"
          preserveAspectRatio="xMidYMid meet"
          aria-label={`${device.model} ${face} face schematic`}
        >
          {isDisc ? (
            <circle
              cx={w / 2}
              cy={h / 2}
              r={Math.min(w, h) / 2}
              fill={finishColor}
              stroke="#475569"
              strokeWidth={Math.max(1.5, w * 0.01)}
            />
          ) : (
            <rect
              x={0}
              y={0}
              width={w}
              height={h}
              rx={device.shape?.type === 'roundedBox' ? 4 : 1.5}
              fill={finishColor}
              stroke="#475569"
              strokeWidth={Math.max(1.2, Math.max(w, h) * 0.008)}
            />
          )}

          {faceData.elements.map((el) => {
            const colors = faceElementColor(el);
            const ew = el.w ?? (el.kind === 'screw' ? 3.5 : el.kind === 'led' ? 4 : 10);
            const eh = el.h ?? (el.kind === 'screw' ? 3.5 : el.kind === 'led' ? 4 : 8);

            if (el.kind === 'led' && el.props?.isRing) {
              const r = (el.props.diameterMM ?? 38) / 2;
              return (
                <circle
                  key={el.id}
                  cx={el.x}
                  cy={el.y}
                  r={r}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth={3.5}
                />
              );
            }

            if (el.kind === 'wallBracket' && el.props?.isCeilingRing) {
              const r = (el.props.diameterMM ?? 100) / 2;
              return (
                <circle
                  key={el.id}
                  cx={el.x}
                  cy={el.y}
                  r={r}
                  fill="none"
                  stroke="#94a3b8"
                  strokeDasharray="6 4"
                  strokeWidth={2.5}
                />
              );
            }

            if (el.kind === 'fan') {
              const r = (el.props?.diameterMM ?? Math.min(ew, eh)) / 2;
              return (
                <g key={el.id}>
                  <circle cx={el.x} cy={el.y} r={r} fill={colors.fill} stroke={colors.stroke} strokeWidth={1.6} />
                  <circle cx={el.x} cy={el.y} r={r * 0.35} fill={colors.stroke} />
                </g>
              );
            }

            return (
              <rect
                key={el.id}
                x={el.x - ew / 2}
                y={el.y - eh / 2}
                width={Math.max(3, ew)}
                height={Math.max(3, eh)}
                rx={el.kind === 'foot' || el.kind === 'screw' ? ew / 2 : 1}
                fill={colors.fill}
                stroke={colors.stroke}
                strokeWidth={Math.max(0.8, Math.max(w, h) * 0.004)}
              />
            );
          })}
        </svg>
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
        <span>
          {faceData.intentionallyEmpty
            ? 'Smooth rim'
            : `${faceData.elements.length} element${faceData.elements.length === 1 ? '' : 's'}`}
        </span>
        {faceData.material?.finish && (
          <span className="truncate max-w-[90px] text-slate-500">
            {faceData.material.finish}
          </span>
        )}
      </div>
    </div>
  );
}

export function DevicesGalleryPage() {
  const { t, isBn, n } = useLocale(['labs', 'catalog']);
  const devices = getDevices();
  const [category, setCategory] = useState<'all' | DeviceCategory>('all');
  const [query, setQuery] = useState('');

  const categoryOptions = useMemo(
    () =>
      CATEGORY_IDS.map((id) => ({
        id,
        label:
          id === 'all'
            ? `${t('catalog:categories.all')} (${n(devices.length)})`
            : id === 'access-point'
              ? isBn
                ? 'অ্যাক্সেস পয়েন্ট'
                : 'Access Points'
              : t(`catalog:categories.${id}`),
      })),
    [devices.length, isBn, n, t],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return devices.filter((dev) => {
      if (category !== 'all' && dev.category !== category) return false;
      if (!q) return true;
      return (
        dev.name.toLowerCase().includes(q) ||
        dev.model.toLowerCase().includes(q) ||
        dev.brand.toLowerCase().includes(q) ||
        dev.id.toLowerCase().includes(q)
      );
    });
  }, [category, devices, query]);

  return (
    <main className="relative z-10 mx-auto max-w-[1440px] space-y-10 px-5 py-14 md:py-20 pb-24 sm:px-6">
      <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <p className="font-mono text-xs font-medium tracking-[0.14em] text-[#22D3EE] uppercase">
            {t('labs:gallery.title')}
          </p>
          <h1 className="text-[36px] sm:text-[40px] leading-[1.15] font-bold tracking-tight text-slate-100">
            {t('labs:gallery.title')} ({n(devices.length)})
          </h1>
          <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">
            {t('labs:gallery.subtitle')}
          </p>
        </div>

        <Button to="/catalog" variant="ghost">
          <Grid3X3 className="h-4 w-4" aria-hidden="true" />
          {t('labs:gallery.backToCatalog')}
        </Button>
      </header>

      <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {categoryOptions.map((opt) => (
            <Pill
              key={opt.id}
              active={category === opt.id}
              onClick={() => setCategory(opt.id)}
            >
              {opt.label}
            </Pill>
          ))}
        </div>

        <label className="relative block w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isBn ? 'মডেল বা ব্র্যান্ড খুঁজুন...' : 'Filter model or brand...'}
            className="w-full rounded-[12px] border border-white/[0.06] bg-[#0B0F17] py-2 pr-3 pl-9 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </label>
      </Card>

      <div className="space-y-6">
        {filtered.map((dev) => {
          const brand = getBrandById(dev.brand);
          return (
            <Card key={dev.id} className="p-6 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-semibold text-[#22D3EE]">{brand?.name ?? dev.brand}</span>
                    <span>·</span>
                    <span className="font-mono">{dev.formFactor}</span>
                    <span>·</span>
                    <span className="font-mono">shape: {dev.shape?.type ?? 'box'}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      {n(`${dev.dimensionsMM.width} × ${dev.dimensionsMM.height} × ${dev.dimensionsMM.depth}`)} mm
                    </span>
                  </div>
                  <h2 className="text-[20px] font-semibold text-slate-100">{dev.name}</h2>
                </div>

                <Button to={`/device/${dev.id}`} variant="ghost" size="sm">
                  {t('catalog:openIn3D')}
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {FACE_NAMES.map((face) => (
                  <FaceContactCard
                    key={`${dev.id}-${face}`}
                    device={dev}
                    face={face}
                    faceData={dev.faces?.[face]}
                  />
                ))}
              </div>
            </Card>
          );
        })}
      </div>
    </main>
  );
}

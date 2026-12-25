import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import type { CableData, PortData } from '../../data/schemas';
import { useLocale } from '../../lib/i18nFormat';
import { useAppStore } from '../../store/useAppStore';

interface PortInspectorPipProps {
  portA?: PortData;
  portB?: PortData;
  cable?: CableData;
  verdict: 'PASS' | 'WARN' | 'FAIL';
  reasonCode: string;
}

function getConnectorColor(type: string, polish: string): string {
  if (polish === 'APC') return '#22c55e';
  if (polish === 'UPC') return '#3b82f6';
  if (type === 'RJ45' || type === 'mgmt' || type === 'console') return '#94a3b8';
  if (type.includes('SFP') || type.includes('QSFP')) return '#a78bfa';
  return '#64748b';
}

function getFerruleSpec(port?: PortData): { shape: 'rj45' | 'sc' | 'lc' | 'cage' | 'other'; angleDeg: number; contacts: string; sizeLabel: string } {
  if (!port) return { shape: 'other', angleDeg: 0, contacts: '—', sizeLabel: '—' };
  const t = port.type.toUpperCase();
  if (t === 'RJ45' || t === 'MGMT' || t === 'CONSOLE') {
    return { shape: 'rj45', angleDeg: 0, contacts: '8P8C', sizeLabel: '11.7 mm' };
  }
  if (t.startsWith('SC') || t === 'PON') {
    return {
      shape: 'sc',
      angleDeg: port.polish === 'APC' ? 8 : 0,
      contacts: '1 ferrule',
      sizeLabel: '2.5 mm',
    };
  }
  if (t.startsWith('LC')) {
    return {
      shape: 'lc',
      angleDeg: port.polish === 'APC' ? 8 : 0,
      contacts: '2 ferrules',
      sizeLabel: '1.25 mm',
    };
  }
  if (t.includes('SFP') || t.includes('QSFP')) {
    return { shape: 'cage', angleDeg: 0, contacts: '20-pin', sizeLabel: 'SFP' };
  }
  return { shape: 'other', angleDeg: 0, contacts: '—', sizeLabel: t };
}

function EndFaceSvg({
  spec,
  color,
  side,
  mismatch,
  isLight,
}: {
  spec: ReturnType<typeof getFerruleSpec>;
  color: string;
  side: 'left' | 'right';
  mismatch: boolean;
  isLight: boolean;
}) {
  const isLeft = side === 'left';

  if (spec.shape === 'rj45') {
    return (
      <g transform={isLeft ? 'translate(14, 16)' : 'translate(116, 16)'}>
        {/* Jack / Plug body */}
        <rect
          x={0}
          y={4}
          width={36}
          height={28}
          rx={3}
          fill={isLight ? '#E2E8F0' : '#1e293b'}
          stroke={mismatch ? (isLight ? '#B91C1C' : '#f87171') : color}
          strokeWidth={1.6}
        />
        {/* 8 gold pins */}
        {Array.from({ length: 8 }).map((_, i) => (
          <line
            key={i}
            x1={isLeft ? 30 : 6}
            x2={isLeft ? 36 : 0}
            y1={8 + i * 2.8}
            y2={8 + i * 2.8}
            stroke="#fbbf24"
            strokeWidth={1.4}
          />
        ))}
        {/* Latch tab */}
        <rect x={isLeft ? 10 : 18} y={0} width={8} height={4} rx={1} fill="#64748b" />
      </g>
    );
  }

  if (spec.shape === 'sc' || spec.shape === 'lc') {
    const h = spec.shape === 'sc' ? 24 : 18;
    const y0 = 30 - h / 2;
    const tilt = spec.angleDeg === 8 ? (isLeft ? 4 : -4) : 0;
    const ferruleX = isLeft ? 44 : 122;
    const ferruleTipX = isLeft ? ferruleX + 12 : ferruleX - 12;

    return (
      <g>
        {/* Outer housing */}
        <rect
          x={isLeft ? 10 : 122}
          y={y0}
          width={34}
          height={h}
          rx={2.5}
          fill={color}
          fillOpacity={0.28}
          stroke={mismatch ? '#f87171' : color}
          strokeWidth={1.6}
        />
        {/* Ceramic ferrule profile showing 8° APC bevel vs 0° UPC flat */}
        <polygon
          points={
            isLeft
              ? `${ferruleX},${y0 + 4} ${ferruleTipX},${y0 + 4 + tilt} ${ferruleTipX},${y0 + h - 4 + tilt} ${ferruleX},${y0 + h - 4}`
              : `${ferruleX},${y0 + 4} ${ferruleTipX},${y0 + 4 + tilt} ${ferruleTipX},${y0 + h - 4 + tilt} ${ferruleX},${y0 + h - 4}`
          }
          fill={isLight ? '#FFFFFF' : '#e2e8f0'}
          stroke={mismatch ? (isLight ? '#B91C1C' : '#f87171') : isLight ? '#64748B' : '#94a3b8'}
          strokeWidth={1}
        />
        {/* Core laser line */}
        <line
          x1={isLeft ? 10 : 156}
          x2={ferruleTipX}
          y1={30}
          y2={30 + (spec.angleDeg === 8 ? tilt * 0.45 : 0)}
          stroke={isLight ? '#0E7490' : '#22d3ee'}
          strokeWidth={1.4}
          strokeDasharray="3 2"
        />
      </g>
    );
  }

  return (
    <g transform={isLeft ? 'translate(14, 18)' : 'translate(116, 18)'}>
      <rect
        x={0}
        y={2}
        width={36}
        height={24}
        rx={2}
        fill={isLight ? '#F1F5F9' : '#0f172a'}
        stroke={mismatch ? (isLight ? '#B91C1C' : '#f87171') : isLight ? '#475569' : '#a78bfa'}
        strokeWidth={1.6}
        strokeDasharray="3 2"
      />
      <text x={18} y={17} textAnchor="middle" fill={isLight ? '#0F172A' : '#cbd5e1'} fontSize="8" fontFamily="JetBrains Mono, ui-monospace, monospace">
        {spec.shape === 'cage' ? 'CAGE' : '?'}
      </text>
    </g>
  );
}

/**
 * Compact macro Picture-in-Picture Port Inspector showing plug vs jack shape,
 * ferrule size, APC 8° vs UPC 0° polish angle, contact count, and mismatch gap.
 */
export function PortInspectorPip({ portA, portB, cable, verdict }: PortInspectorPipProps) {
  const { t } = useLocale('labs');
  const theme = useAppStore((s) => s.theme);
  const isLight = theme === 'light';
  const specA = getFerruleSpec(portA);
  const specB = getFerruleSpec(portB);
  const colorA = getConnectorColor(portA?.type ?? '', portA?.polish ?? 'N/A');
  const colorB = getConnectorColor(portB?.type ?? '', portB?.polish ?? 'N/A');

  const shapeMismatch = specA.shape !== specB.shape;
  const polishMismatch =
    portA?.polish &&
    portB?.polish &&
    portA.polish !== 'N/A' &&
    portB.polish !== 'N/A' &&
    portA.polish !== portB.polish;

  const badgeTone =
    verdict === 'PASS'
      ? 'text-[#34D399]'
      : verdict === 'WARN'
        ? 'text-[#FBBF24]'
        : 'text-[#F87171]';

  return (
    <div
      data-testid="port-inspector-pip"
      className="w-[244px] rounded-[12px] border border-white/[0.12] bg-[#0B0F17]/95 p-2.5 text-slate-200 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.75)]"
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-slate-300">
          {t('connect.stage.portInspector')}
        </span>
        {verdict === 'PASS' ? (
          <CheckCircle2 className={`h-3.5 w-3.5 ${badgeTone}`} aria-hidden="true" />
        ) : verdict === 'WARN' ? (
          <AlertTriangle className={`h-3.5 w-3.5 ${badgeTone}`} aria-hidden="true" />
        ) : (
          <XCircle className={`h-3.5 w-3.5 ${badgeTone}`} aria-hidden="true" />
        )}
      </div>

      {/* Macro side-view SVG facing each other */}
      <svg
        viewBox="0 0 166 60"
        className={`h-[60px] w-full rounded-[8px] border ${
          isLight ? 'border-slate-300/80 bg-[#F8FAFC]' : 'border-white/[0.06] bg-[#070B11]'
        }`}
        role="img"
        aria-label={`${portA?.type ?? 'Empty'} facing ${portB?.type ?? 'Empty'}`}
      >
        {/* Center mating gap / ghost line */}
        <line
          x1={83}
          y1={8}
          x2={83}
          y2={52}
          stroke={shapeMismatch ? '#f87171' : polishMismatch ? '#fbbf24' : isLight ? '#94A3B8' : '#334155'}
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        <EndFaceSvg spec={specA} color={colorA} side="left" mismatch={shapeMismatch} isLight={isLight} />
        <EndFaceSvg spec={specB} color={colorB} side="right" mismatch={shapeMismatch} isLight={isLight} />

        {/* Mismatch X or air-gap warning dot */}
        {(shapeMismatch || polishMismatch) && (
          <g transform="translate(83, 30)">
            <circle r={8} fill={isLight ? '#FFFFFF' : '#070B11'} stroke={shapeMismatch ? '#ef4444' : '#d97706'} strokeWidth={1.4} />
            {shapeMismatch ? (
              <>
                <line x1={-3.5} y1={-3.5} x2={3.5} y2={3.5} stroke="#ef4444" strokeWidth={1.6} />
                <line x1={3.5} y1={-3.5} x2={-3.5} y2={3.5} stroke="#ef4444" strokeWidth={1.6} />
              </>
            ) : (
              <text y={3} textAnchor="middle" fill="#d97706" fontSize="9" fontWeight="bold">
                !
              </text>
            )}
          </g>
        )}
      </svg>

      {/* Compact specs row */}
      <div className="mt-2 grid grid-cols-2 gap-2 text-[13px] leading-tight">
        <div className="space-y-0.5">
          <div className="font-mono font-semibold text-[#22D3EE]">
            A · {portA?.type ?? '—'}
          </div>
          <div className="text-slate-400">
            {specA.sizeLabel} · {portA?.polish !== 'N/A' && portA?.polish ? `${portA.polish} ${specA.angleDeg}°` : specA.contacts}
          </div>
        </div>
        <div className="space-y-0.5 text-right">
          <div className="font-mono font-semibold text-[#A78BFA]">
            B · {portB?.type ?? '—'}
          </div>
          <div className="text-slate-400">
            {specB.sizeLabel} · {portB?.polish !== 'N/A' && portB?.polish ? `${portB.polish} ${specB.angleDeg}°` : specB.contacts}
          </div>
        </div>
      </div>

      {(shapeMismatch || polishMismatch || cable) && (
        <div className="mt-1.5 border-t border-white/[0.06] pt-1 text-[13px] text-slate-400 truncate">
          {shapeMismatch
            ? t('connect.stage.mismatchGhost')
            : polishMismatch
              ? `${portA?.polish} ↔ ${portB?.polish} (${t('connect.stage.ferruleAngle')})`
              : cable?.name}
        </div>
      )}
    </div>
  );
}

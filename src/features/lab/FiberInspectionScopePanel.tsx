import { useState } from 'react';
import { CheckCircle2, Microscope, XCircle } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export type EndfaceCondition = 'clean' | 'dust' | 'scratch' | 'oil';
export type ScopePolish = 'APC' | 'UPC';

export interface EndfaceEvaluation {
  passed: boolean;
  standard: 'IEC 61300-3-35';
  coreStatus: 'PASS' | 'FAIL';
  claddingStatus: 'PASS' | 'FAIL';
  contactStatus: 'PASS' | 'FAIL';
  summary: string;
  returnLossDb: number;
  polishAngleDeg: number;
}

export function evaluateFiberEndface(
  condition: EndfaceCondition,
  polish: ScopePolish,
): EndfaceEvaluation {
  const returnLossDb = polish === 'APC' ? -60 : -50;
  const polishAngleDeg = polish === 'APC' ? 8 : 0;

  switch (condition) {
    case 'clean':
      return {
        passed: true,
        standard: 'IEC 61300-3-35',
        coreStatus: 'PASS',
        claddingStatus: 'PASS',
        contactStatus: 'PASS',
        summary: 'Zero defects across Core (0–25 µm) and Cladding (25–120 µm). Safe to mate.',
        returnLossDb,
        polishAngleDeg,
      };
    case 'dust':
      return {
        passed: false,
        standard: 'IEC 61300-3-35',
        coreStatus: 'FAIL',
        claddingStatus: 'FAIL',
        contactStatus: 'PASS',
        summary: 'Airborne particles (> 3 µm) detected in Core & Cladding zones. Clean with one-click cleaner.',
        returnLossDb: returnLossDb + 14,
        polishAngleDeg,
      };
    case 'scratch':
      return {
        passed: false,
        standard: 'IEC 61300-3-35',
        coreStatus: 'FAIL',
        claddingStatus: 'FAIL',
        contactStatus: 'PASS',
        summary: 'Permanent linear scratch across 9 µm core — scatters beam & degrades return loss. Replace cord.',
        returnLossDb: returnLossDb + 18,
        polishAngleDeg,
      };
    case 'oil':
      return {
        passed: false,
        standard: 'IEC 61300-3-35',
        coreStatus: 'FAIL',
        claddingStatus: 'FAIL',
        contactStatus: 'FAIL',
        summary: 'Skin oil film spans Core through Contact zone (130–250 µm); can carbonize under laser Tx. Wet + dry wipe required.',
        returnLossDb: returnLossDb + 16,
        polishAngleDeg,
      };
  }
}

interface FiberInspectionScopePanelProps {
  initialPolish?: ScopePolish;
}

export function FiberInspectionScopePanel({
  initialPolish = 'APC',
}: FiberInspectionScopePanelProps) {
  const theme = useAppStore((s) => s.theme);
  const isLight = theme === 'light';
  const [condition, setCondition] = useState<EndfaceCondition>('clean');
  const [polish, setPolish] = useState<ScopePolish>(initialPolish);

  const evalResult = evaluateFiberEndface(condition, polish);

  return (
    <div
      className="flex h-full flex-col justify-between overflow-y-auto bg-[#090d14] p-5 text-slate-200"
      data-testid="fiber-inspection-scope"
    >
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
              <Microscope className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Fiber Inspection Scope · IEC 61300-3-35
              </h2>
              <p className="text-xs text-slate-400">
                400× end-face defect inspector &amp; UPC vs 8° APC return-loss optics
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-mono text-xs font-semibold ${
              evalResult.passed
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-red-500/60 bg-red-500/15 text-red-300'
            }`}
          >
            {evalResult.passed ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <XCircle className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{evalResult.passed ? 'IEC PASS' : 'IEC FAIL'}</span>
          </div>
        </div>

        {/* Main 2-column microscope & ray diagram */}
        <div className="grid gap-5 md:grid-cols-2">
          {/* Left: Concentric End-Face Microscope */}
          <div className="rounded-xl border border-white/10 bg-[#0d131d] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">250 µm Ferrule End-Face</span>
              <span className="font-mono text-[13px] text-slate-400">SMF 9/125 µm</span>
            </div>

            <div className="flex justify-center py-2">
              <svg
                viewBox="0 0 280 280"
                className="theme-keep-dark h-60 w-60 rounded-full border border-slate-700/80 bg-[#05080f] shadow-inner"
                role="img"
                aria-label={`Fiber scope end-face view showing ${condition} state`}
              >
                <defs>
                  <radialGradient id="ferruleShade" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#1e293b" />
                    <stop offset="70%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#060911" />
                  </radialGradient>
                </defs>

                {/* Zone D: Contact 130–250 um */}
                <circle
                  cx="140"
                  cy="140"
                  r="125"
                  fill="url(#ferruleShade)"
                  stroke="#334155"
                  strokeWidth="1.5"
                />
                {/* Zone C: Adhesive 120–130 um */}
                <circle
                  cx="140"
                  cy="140"
                  r="65"
                  fill="none"
                  stroke="#475569"
                  strokeDasharray="3 3"
                  strokeWidth="1.5"
                />
                {/* Zone B: Cladding 25–120 um */}
                <circle
                  cx="140"
                  cy="140"
                  r="60"
                  fill="#0b1526"
                  stroke="#38bdf8"
                  strokeOpacity="0.45"
                  strokeWidth="1.2"
                />
                {/* Zone A: Core 0–25 um */}
                <circle
                  cx="140"
                  cy="140"
                  r="12.5"
                  fill="#0e2a47"
                  stroke="#22d3ee"
                  strokeWidth="1.5"
                />
                {/* Actual 9 um light spot */}
                <circle cx="140" cy="140" r="4.5" fill="#38bdf8" opacity="0.85" />

                {/* Defect Overlays */}
                {condition === 'dust' && (
                  <g fill="#f8fafc" opacity="0.92">
                    <circle cx="136" cy="138" r="3.4" />
                    <circle cx="148" cy="144" r="2.6" />
                    <circle cx="122" cy="126" r="4.1" />
                    <circle cx="161" cy="118" r="3.0" />
                    <circle cx="110" cy="162" r="2.2" />
                    <circle cx="172" cy="158" r="3.5" />
                  </g>
                )}

                {condition === 'scratch' && (
                  <g>
                    <line
                      x1="92"
                      y1="106"
                      x2="188"
                      y2="178"
                      stroke="#fbbf24"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                    <line
                      x1="126"
                      y1="146"
                      x2="162"
                      y2="120"
                      stroke="#f87171"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </g>
                )}

                {condition === 'oil' && (
                  <g opacity="0.58">
                    <ellipse
                      cx="148"
                      cy="132"
                      rx="48"
                      ry="32"
                      transform="rotate(-24 148 132)"
                      fill="#fbbf24"
                    />
                    <ellipse
                      cx="134"
                      cy="148"
                      rx="36"
                      ry="20"
                      transform="rotate(15 134 148)"
                      fill="#f59e0b"
                    />
                  </g>
                )}

                {/* Reticle Labels */}
                <text x="140" y="24" textAnchor="middle" fill="#64748b" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  D: Contact 130–250 µm
                </text>
                <text x="140" y="88" textAnchor="middle" fill="#38bdf8" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  B: Cladding 25–120 µm
                </text>
                <text x="140" y="164" textAnchor="middle" fill="#22d3ee" fontSize="9" fontFamily="JetBrains Mono, ui-monospace, monospace">
                  A: Core 0–25 µm
                </text>
              </svg>
            </div>

            {/* Condition Selector */}
            <div className="grid grid-cols-4 gap-1.5">
              {(['clean', 'dust', 'scratch', 'oil'] as const).map((cond) => (
                <button
                  key={cond}
                  type="button"
                  onClick={() => setCondition(cond)}
                  className={`rounded border py-1.5 text-xs font-medium capitalize transition-colors ${
                    condition === cond
                      ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                      : 'border-white/10 bg-[#141c28] text-slate-300 hover:border-white/25'
                  }`}
                >
                  {cond}
                </button>
              ))}
            </div>
          </div>

          {/* Right: 8° APC Angle Effect & UPC vs APC Return Loss */}
          <div className="flex flex-col justify-between gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0d131d] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Polish Geometry &amp; Back-Reflection</span>
                <div className="flex gap-1">
                  {(['APC', 'UPC'] as const).map((pol) => (
                    <button
                      key={pol}
                      type="button"
                      onClick={() => setPolish(pol)}
                      className={`rounded border px-2.5 py-0.5 font-mono text-[13px] font-semibold ${
                        polish === pol
                          ? pol === 'APC'
                            ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                            : 'border-sky-400 bg-sky-500/15 text-sky-300'
                          : 'border-white/10 bg-[#141c28] text-slate-400'
                      }`}
                    >
                      {pol} ({pol === 'APC' ? '8°' : '0°'})
                    </button>
                  ))}
                </div>
              </div>

              <svg
                viewBox="0 0 320 130"
                className={`w-full rounded-lg border ${
                  isLight ? 'border-slate-300/80 bg-[#F8FAFC]' : 'border-white/10 bg-[#060911]'
                }`}
                role="img"
                aria-label={`${polish} ${evalResult.polishAngleDeg} degree reflection ray diagram`}
              >
                {/* Ceramic Ferrule Side Profile */}
                {polish === 'APC' ? (
                  <polygon
                    points="20,25 220,25 204,105 20,105"
                    fill={isLight ? '#E2E8F0' : '#1e293b'}
                    stroke={isLight ? '#64748B' : '#475569'}
                    strokeWidth="1.5"
                  />
                ) : (
                  <rect
                    x="20"
                    y="25"
                    width="195"
                    height="80"
                    fill={isLight ? '#E2E8F0' : '#1e293b'}
                    stroke={isLight ? '#64748B' : '#475569'}
                    strokeWidth="1.5"
                  />
                )}
                {/* Central 9um Core */}
                <rect x="20" y="59" width="192" height="12" fill={isLight ? '#0E7490' : '#0e7490'} opacity={isLight ? 0.28 : 0.55} />

                {/* Incident Laser Ray */}
                <line
                  x1="30"
                  y1="65"
                  x2="210"
                  y2="65"
                  stroke={isLight ? '#0E7490' : '#22d3ee'}
                  strokeWidth="2.4"
                />

                {/* Reflected Ray: 8 deg escapes into cladding vs 0 deg returns straight to laser */}
                {polish === 'APC' ? (
                  <>
                    <line
                      x1="210"
                      y1="65"
                      x2="132"
                      y2="103"
                      stroke={isLight ? '#047857' : '#34d399'}
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                    />
                    <text x="160" y="121" textAnchor="middle" fill={isLight ? '#047857' : '#34d399'} fontSize="9.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                      16° reflection escapes into cladding (&lt;= -60 dB)
                    </text>
                  </>
                ) : (
                  <>
                    <line
                      x1="210"
                      y1="62"
                      x2="34"
                      y2="62"
                      stroke={isLight ? '#B45309' : '#f59e0b'}
                      strokeWidth="2.2"
                      strokeDasharray="4 3"
                    />
                    <text x="160" y="121" textAnchor="middle" fill={isLight ? '#B45309' : '#fbbf24'} fontSize="9.5" fontFamily="JetBrains Mono, ui-monospace, monospace">
                      0° reflection travels back down core (-50 dB)
                    </text>
                  </>
                )}
              </svg>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border border-white/10 bg-[#121925] p-2.5">
                  <div className="text-[13px] text-slate-400">UPC Return Loss</div>
                  <div className="font-mono text-sm font-semibold text-sky-300">-50 dB (Blue 0°)</div>
                </div>
                <div className="rounded border border-white/10 bg-[#121925] p-2.5">
                  <div className="text-[13px] text-slate-400">APC Return Loss</div>
                  <div className="font-mono text-sm font-semibold text-emerald-300">-60 dB (Green 8°)</div>
                </div>
              </div>
            </div>

            {/* IEC Zone Breakdown */}
            <div className="rounded-xl border border-white/10 bg-[#0d131d] p-4 space-y-2.5">
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-[13px]">
                <div className="rounded border border-white/10 bg-[#121925] p-2">
                  <div className="text-slate-400">Core 0–25 µm</div>
                  <div className={evalResult.coreStatus === 'PASS' ? 'text-emerald-300 font-bold' : 'text-red-400 font-bold'}>
                    {evalResult.coreStatus}
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121925] p-2">
                  <div className="text-slate-400">Clad 25–120 µm</div>
                  <div className={evalResult.claddingStatus === 'PASS' ? 'text-emerald-300 font-bold' : 'text-red-400 font-bold'}>
                    {evalResult.claddingStatus}
                  </div>
                </div>
                <div className="rounded border border-white/10 bg-[#121925] p-2">
                  <div className="text-slate-400">Contact 130–250 µm</div>
                  <div className={evalResult.contactStatus === 'PASS' ? 'text-emerald-300 font-bold' : 'text-red-400 font-bold'}>
                    {evalResult.contactStatus}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{evalResult.summary}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

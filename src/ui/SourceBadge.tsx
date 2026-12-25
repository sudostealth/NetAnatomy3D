import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Flag,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { ProvenanceInfo } from '../engine/devicePhaseU3';

interface SourceBadgeProps {
  provenance: ProvenanceInfo;
  compact?: boolean;
}

export function SourceBadge({ provenance, compact = false }: SourceBadgeProps) {
  const toneClass =
    provenance.kind === 'verified'
      ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#A7F3D0]'
      : provenance.kind === 'typical'
        ? 'border-white/[0.16] bg-white/[0.06] text-[#E2E8F0]'
        : 'border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FDE68A]';

  const Icon =
    provenance.kind === 'verified'
      ? ShieldCheck
      : provenance.kind === 'typical'
        ? BookOpen
        : AlertTriangle;

  const badgeBody = (
    <span
      title={provenance.note ?? provenance.sourceTitle ?? provenance.label}
      className={`inline-flex items-center gap-1 rounded-[6px] border font-mono text-[13px] leading-none whitespace-nowrap shrink-0 ${toneClass} ${
        compact ? 'px-2 py-0.5' : 'px-2.5 py-1'
      }`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{provenance.label}</span>
      {provenance.kind === 'verified' && provenance.sourceUrl && (
        <ExternalLink className="h-2.5 w-2.5 opacity-80" aria-hidden="true" />
      )}
    </span>
  );

  if (provenance.kind === 'verified' && provenance.sourceUrl) {
    return (
      <a
        href={provenance.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center hover:brightness-110 transition-all"
      >
        {badgeBody}
      </a>
    );
  }

  return badgeBody;
}

export interface WrongInfoReport {
  id: string;
  deviceId: string;
  deviceName: string;
  section: string;
  note: string;
  referenceUrl?: string;
  createdAt: string;
}

const STORAGE_KEY = 'netanatomy-wrong-info-reports-v1';

function loadReports(): WrongInfoReport[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as WrongInfoReport[]) : [];
  } catch {
    return [];
  }
}

function saveReports(list: WrongInfoReport[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

interface ReportWrongInfoButtonProps {
  deviceId: string;
  deviceName: string;
  activeTab: string;
  triggerLabel?: string;
  variant?: 'badge' | 'link';
}

const REPORT_SECTIONS = [
  'Dimensions / 6-Face Layout',
  'Ports, Speeds & PoE',
  'Modules & Transceivers',
  'Internals & Block Diagram',
  'Config CLI Commands',
  'Faults Playbook',
  'Connect / Power Budget',
] as const;

export function ReportWrongInfoButton({
  deviceId,
  deviceName,
  activeTab,
  triggerLabel = 'Report wrong info',
  variant = 'badge',
}: ReportWrongInfoButtonProps) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<string>(REPORT_SECTIONS[0]);
  const [note, setNote] = useState('');
  const [referenceUrl, setReferenceUrl] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [reports, setReports] = useState<WrongInfoReport[]>([]);

  useEffect(() => {
    if (open) {
      setReports(loadReports().filter((r) => r.deviceId === deviceId));
    }
  }, [deviceId, open]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;

    const entry: WrongInfoReport = {
      id: `rep-${Date.now()}`,
      deviceId,
      deviceName,
      section,
      note: note.trim(),
      referenceUrl: referenceUrl.trim() || undefined,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    const all = loadReports();
    const next = [entry, ...all].slice(0, 50);
    saveReports(next);
    setReports(next.filter((r) => r.deviceId === deviceId));
    setNote('');
    setReferenceUrl('');
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleDelete = (repId: string) => {
    const next = loadReports().filter((r) => r.id !== repId);
    saveReports(next);
    setReports(next.filter((r) => r.deviceId === deviceId));
  };

  const handleCopyMarkdown = () => {
    const md = [
      `### Hardware Data Correction: ${deviceName} (\`${deviceId}\`)`,
      `- **Inspector Section**: ${section} (tab: \`${activeTab}\`)`,
      `- **Issue Detail**: ${note.trim() || '(describe discrepancy)'}`,
      ...(referenceUrl.trim() ? [`- **Official Reference URL**: ${referenceUrl.trim()}`] : []),
    ].join('\n');

    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(md);
    }
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 1800);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === 'link'
            ? 'inline-flex items-center gap-1.5 text-xs font-medium text-[#22D3EE] hover:underline whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-[12px] border border-white/[0.08] bg-[#172033]/70 px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors duration-[250ms] ease-out hover:text-slate-100 hover:bg-[#1e2940] whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        <Flag className="h-3 w-3" aria-hidden="true" />
        {triggerLabel}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-wrong-info-title"
        >
          <div className="w-full max-w-lg rounded-[16px] border border-white/[0.06] bg-[#111827] p-6 shadow-[var(--shadow-calm)] space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.06] pb-3.5">
              <div>
                <h2 id="report-wrong-info-title" className="text-lg font-semibold text-slate-100">
                  Report Incorrect Hardware Spec
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  {deviceName} · Saved locally or copy formatted Markdown for datasheet submission.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close report modal"
                className="rounded-[12px] p-1.5 text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Affected Section</span>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
                >
                  {REPORT_SECTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">What is wrong or unverified?</span>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Rear PSU is 2x DC -48V terminal blocks, or port SFP+12 sits on right edge..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-[var(--text-muted)] focus:border-[#22D3EE] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">Vendor Datasheet / Quick-Guide URL (Optional)</span>
                <input
                  type="url"
                  placeholder="https://vendor.com/datasheet.pdf"
                  value={referenceUrl}
                  onChange={(e) => setReferenceUrl(e.target.value)}
                  className="w-full rounded-[12px] border border-white/[0.08] bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 placeholder:text-[var(--text-muted)] focus:border-[#22D3EE] focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 rounded-[12px] border border-white/[0.08] bg-[#172033] px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#1e2940] cursor-pointer"
                >
                  {copiedMd ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                      Copied Markdown
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy Markdown
                    </>
                  )}
                </button>

                <button
                  type="submit"
                  className="rounded-[12px] bg-[#22D3EE] px-4 py-2 text-xs font-semibold text-[#0B0F17] transition-colors hover:bg-[#38DFFA] cursor-pointer"
                >
                  Save Correction Note
                </button>
              </div>

              {savedNotice && (
                <p className="rounded-[12px] border border-[#34D399]/35 bg-[#34D399]/10 px-3 py-2 text-xs text-[#A7F3D0]">
                  Saved to local review log for {deviceId}.
                </p>
              )}
            </form>

            {reports.length > 0 && (
              <div className="space-y-2 border-t border-white/[0.06] pt-3">
                <div className="text-xs font-semibold text-slate-300">
                  Saved Local Notes ({reports.length})
                </div>
                <ul className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                  {reports.map((rep) => (
                    <li
                      key={rep.id}
                      className="flex items-start justify-between gap-2 rounded-[12px] border border-white/[0.06] bg-[#0B0F17] p-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-[#FDE68A]">
                          {rep.section} · {rep.createdAt}
                        </div>
                        <p className="text-slate-300">{rep.note}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(rep.id)}
                        aria-label="Delete report note"
                        className="rounded-[8px] p-1 text-[var(--text-muted)] hover:bg-white/[0.06] hover:text-[#F87171] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

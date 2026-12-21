import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  GitPullRequest,
  History,
  Scale,
} from 'lucide-react';
import { PROJECT_CONFIG } from '../config/project';
import { getDevices, getModules } from '../data/loader';
import { CodeBlock } from './CodeBlock';
import { Accordion, Badge, Button, Card, SectionHeader } from './primitives';

const DEVICE_SCHEMA_SAMPLE = `{
  "id": "mikrotik-ccr2216-1g-12xs-2xq",
  "brand": "mikrotik",
  "model": "CCR2216-1G-12XS-2XQ",
  "name": "MikroTik Cloud Core Router CCR2216",
  "category": "router",
  "formFactor": "1U",
  "dimensionsMM": { "width": 443, "height": 44, "depth": 255 },
  "powerW": 80,
  "ports": [],
  "slots": [],
  "leds": [],
  "typicalIspRole": "100G Core / BNG / IIG Peering Router",
  "datasheetNote": "Verified from MikroTik datasheet rev 2025",
  "unverified": false
}`;

export function ResourcesPage() {
  const unverifiedDevices = useMemo(
    () => getDevices().filter((d) => d.unverified),
    [],
  );
  const unverifiedModules = useMemo(
    () => getModules().filter((m) => m.unverified),
    [],
  );

  const [copiedSample, setCopiedSample] = useState(false);
  const [targetId, setTargetId] = useState(
    unverifiedDevices[0]?.id ?? getDevices()[0]?.id ?? '',
  );
  const [fieldName, setFieldName] = useState('Tx/Rx Optical Power Range');
  const [suggestedFix, setSuggestedFix] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);

  const handleCopySample = async () => {
    try {
      await navigator.clipboard.writeText(DEVICE_SCHEMA_SAMPLE);
      setCopiedSample(true);
      window.setTimeout(() => setCopiedSample(false), 1800);
    } catch {
      setCopiedSample(false);
    }
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestedFix.trim()) return;
    setSubmittedNote(
      `Prepared spec correction report for "${targetId}" (${fieldName}): ${suggestedFix.trim()}`,
    );
  };

  return (
    <main className="relative z-10 mx-auto max-w-[1200px] space-y-20 px-5 py-14 md:py-24 sm:px-6">
      <header className="space-y-4">
        <p className="ty-eyebrow">Open hardware specs</p>
        <h1 className="text-[var(--text-h1)] leading-[var(--leading-h1)] font-bold tracking-[var(--tracking-h1)] text-[var(--text-primary)]">
          Project Resources, Contributions &amp; Verification
        </h1>
        <p className="max-w-[66ch] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
          Add new routers, OLTs, or transceivers via Zod-validated JSON schemas, review specs
          marked unverified, or prepare a spec correction report.
        </p>
      </header>

      {/* 1. How to Add a Device */}
      <section id="add-device" className="scroll-mt-24 space-y-6">
        <SectionHeader
          title="How to add a device"
          description="Every router, switch, OLT, and ONU lives in src/data/devices/*.json and is validated against DeviceSchema before build."
        />

        <Accordion
          title="Device JSON Schema Template"
          subtitle="src/data/devices/<vendor>.json · Zod validated"
          defaultOpen
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs text-[#22D3EE]">
                <FileCode2 className="h-4 w-4" aria-hidden="true" />
                <span>src/data/devices/&lt;vendor&gt;.json</span>
              </div>
              <Button variant="ghost" size="sm" onClick={handleCopySample}>
                {copiedSample ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copy JSON Template
                  </>
                )}
              </Button>
            </div>

            <CodeBlock
              code={DEVICE_SCHEMA_SAMPLE}
              label="src/data/devices/<vendor>.json"
            />

            <p className="text-sm text-slate-400">
              After appending a device entry, run{' '}
              <code className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-xs text-[#22D3EE]">
                npm run validate:data
              </code>{' '}
              to verify Zod types, millimeter coordinates, and port compatibility references.
            </p>
          </div>
        </Accordion>
      </section>

      {/* 2. Unverified Specs List */}
      <section id="unverified" className="scroll-mt-24 space-y-6">
        <SectionHeader
          title={`Unverified specs (${unverifiedDevices.length} devices · ${unverifiedModules.length} modules)`}
          description="Entries flagged unverified use community/estimated dimensions or partial datasheet measurements and welcome vendor datasheet confirmation."
        />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {unverifiedDevices.map((dev) => (
            <Card key={dev.id} className="flex flex-col justify-between p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="amber">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    Unverified
                  </Badge>
                  <span className="text-xs text-slate-400">{dev.brand}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-100">{dev.name}</h3>
                <p className="text-sm text-slate-400 line-clamp-2">{dev.datasheetNote}</p>
              </div>
              <Link
                to={`/device/${dev.id}`}
                className="text-sm font-medium text-[#22D3EE] hover:underline"
              >
                Inspect 3D chassis →
              </Link>
            </Card>
          ))}

          {unverifiedModules.map((mod) => (
            <Card key={mod.id} className="flex flex-col justify-between p-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="amber">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    Unverified Optic
                  </Badge>
                  <span className="font-mono text-xs text-slate-400">{mod.speed}</span>
                </div>
                <h3 className="text-base font-semibold text-slate-100">{mod.name}</h3>
                <p className="text-sm text-slate-400">{mod.whatIsIt}</p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                {mod.connector} · {mod.reachKm} km
              </span>
            </Card>
          ))}
        </div>
      </section>

      {/* 3. Report a Wrong Spec */}
      <section id="report" className="scroll-mt-24 space-y-6">
        <SectionHeader
          title="Report a wrong spec"
          description="Spot a mislabeled SFP+ cage, wrong optical Rx sensitivity, or chassis depth discrepancy? Draft a verified correction report."
        />

        <Card className="p-6 sm:p-8">
          <form onSubmit={handleReportSubmit} className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-sm text-slate-300">
              <span>Device or Optic</span>
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="w-full rounded-[12px] border border-white/[0.06] bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
              >
                {getDevices().map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.model})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm text-slate-300">
              <span>Spec Field</span>
              <input
                type="text"
                value={fieldName}
                onChange={(e) => setFieldName(e.target.value)}
                className="w-full rounded-[12px] border border-white/[0.06] bg-[#0B0F17] px-3.5 py-2.5 text-sm text-slate-100 focus:border-[#22D3EE] focus:outline-none"
              />
            </label>

            <label className="space-y-2 text-sm text-slate-300 sm:col-span-2">
              <span>Observed Issue &amp; Verified Correction</span>
              <textarea
                rows={3}
                required
                value={suggestedFix}
                onChange={(e) => setSuggestedFix(e.target.value)}
                placeholder="Example: SFP+ port 11 supports 25G SFP28 per official datasheet rev 3..."
                className="w-full rounded-[12px] border border-white/[0.1] bg-[#0B0F17] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#5EEAD4] focus:outline-none"
              />
            </label>

            <label className="space-y-2 text-[15px] text-[var(--text-secondary)] sm:col-span-2">
              <span>Datasheet Reference URL (optional)</span>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://vendor.example/datasheet.pdf"
                className="w-full rounded-[12px] border border-white/[0.1] bg-[#0B0F17] px-3.5 py-2.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[#5EEAD4] focus:outline-none"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
              <Button type="submit" variant="primary">
                <GitPullRequest className="h-4 w-4" aria-hidden="true" />
                Prepare Spec Report
              </Button>
              <Button
                href={PROJECT_CONFIG.githubRepoUrl}
                external
                variant="ghost"
              >
                Open GitHub Issues
              </Button>
            </div>
          </form>

          {submittedNote && (
            <div className="mt-5 flex items-center gap-2.5 rounded-[12px] bg-[#34D399]/10 px-4 py-3 text-sm text-[#A7F3D0]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submittedNote}</span>
            </div>
          )}
        </Card>
      </section>

      {/* 4. Changelog & 5. License */}
      <section className="grid gap-6 md:grid-cols-2">
        <Card id="changelog" className="scroll-mt-24 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#22D3EE]">
            <History className="h-4 w-4" aria-hidden="true" />
            <h2 className="text-[20px] font-semibold text-slate-100">Changelog</h2>
          </div>
          <ul className="space-y-3 text-sm leading-[1.6] text-slate-300">
            <li>
              <span className="font-mono text-xs text-[#22D3EE]">UX-0</span> — Calm Design System,
              progressive disclosure primitives, Inter + JetBrains Mono typography, and live{' '}
              <Link to="/styleguide" className="text-[#22D3EE] hover:underline">
                /styleguide
              </Link>.
            </li>
            <li>
              <span className="font-mono text-xs text-[#22D3EE]">v{PROJECT_CONFIG.version}</span> — Brand,
              motion &amp; live 3D FTTH hero topology overhaul, Ctrl+K command palette, EN/বাংলা
              toggle, and cached 3D catalog previews.
            </li>
            <li>
              <span className="font-mono text-xs text-slate-400">v2.5.0</span> — 6-module interactive
              academy, 4 live 3D fault troubleshooting drills, and site-wide ISP glossary.
            </li>
          </ul>
        </Card>

        <Card id="license" className="scroll-mt-24 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#A78BFA]">
            <Scale className="h-4 w-4" aria-hidden="true" />
            <h2 className="text-[20px] font-semibold text-slate-100">
              {PROJECT_CONFIG.licenseName}
            </h2>
          </div>
          <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">
            NetAnatomy 3D is open-source educational software maintained by{' '}
            <a
              href={PROJECT_CONFIG.githubProfileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#22D3EE] hover:underline"
            >
              {PROJECT_CONFIG.author}
            </a>
            . Hardware specifications are sourced from public datasheets. Brand names belong to
            their respective trademark owners.
          </p>
        </Card>
      </section>
    </main>
  );
}

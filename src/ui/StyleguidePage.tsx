import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Layers, RotateCcw, Search, Terminal } from 'lucide-react';
import { animate, ANIME_EASES, stagger, useMotionReduced } from '../anim';
import { MINUS_SIGN, NBSP } from '../lib/i18nFormat';
import { Accordion } from './Accordion';
import { Button } from './Button';
import { Callout } from './Callout';
import { CodeBlock } from './CodeBlock';
import { Badge, Card, Kbd, Pill } from './Card';
import { Drawer } from './Drawer';
import { EmptyState, Skeleton, Tooltip } from './Feedback';
import { GlossaryText } from './GlossaryTerm';
import { SectionHeader } from './SectionHeader';
import { Tabs } from './Tabs';

const COLOR_SWATCHES = [
  { name: 'Primary text', hex: '#E8ECF2', role: '15.9:1 on canvas · 14.4:1 on surface' },
  { name: 'Secondary text', hex: '#A9B3C1', role: '8.8:1 on canvas · 7.9:1 on surface' },
  { name: 'Muted text (min 13px)', hex: '#8794A6', role: '6.0:1 on canvas · 5.4:1 on surface' },
  { name: 'Link accent', hex: '#5EEAD4', role: '11.8:1 on canvas · underline on hover' },
  { name: 'Canvas background', hex: '#0B0F17', role: 'App backdrop & base surface' },
  { name: 'Glass backing (86%)', hex: 'rgba(17, 24, 39, 0.86)', role: 'Cards, panels & 3D overlays' },
  { name: 'Status healthy', hex: '#34D399', role: 'Always paired with icon or label' },
  { name: 'Status LOS / fail', hex: '#F87171', role: 'Always paired with icon or label' },
] as const;

const TYPE_SCALE = [
  { token: '--text-h1', size: 'clamp(2.25rem, 4vw + 1rem, 3.75rem)', px: '36–60px', weight: 700, lh: 1.1, label: 'H1 Display', sample: 'Inspect network hardware in 3D' },
  { token: '--text-h2', size: 'clamp(1.75rem, 1.5vw + 1rem, 2.25rem)', px: '28–36px', weight: 600, lh: 1.2, label: 'H2 Section title', sample: 'Why a fiber link goes LOS' },
  { token: '--text-h3', size: 'clamp(1.25rem, 0.5vw + 1.05rem, 1.375rem)', px: '20–22px', weight: 600, lh: 1.3, label: 'H3 Card / subsection', sample: 'MikroTik CCR2004-1G-12S+2XS' },
  { token: '--text-body', size: '1rem', px: '16px', weight: 400, lh: 1.6, label: 'Body base (max 66ch)', sample: 'Verify physical ports, compatible transceivers, and optical power budgets before stepping into the POP rack. One idea per short paragraph keeps field troubleshooting calm.' },
  { token: '--text-secondary-size', size: '0.9375rem', px: '15px', weight: 400, lh: 1.55, label: 'Secondary UI / controls / tables', sample: 'Filter by vendor, speed tier, or PON standard.' },
  { token: '--text-caption', size: '0.8125rem', px: '13px', weight: 500, lh: 1.45, label: 'Caption floor (never below 12px)', sample: '3D canvas overlay tags and subtle metadata stay readable at 13px minimum.' },
  { token: '--text-code', size: '0.875rem', px: '14px', weight: 400, lh: 1.6, label: 'Mono (CLI / port IDs / readouts only)', sample: `sfp-sfpplus1 · ${MINUS_SIGN}16.14${NBSP}dBm · 443 × 44 × 210${NBSP}mm`, mono: true },
] as const;

const WEIGHT_SAMPLES = [
  { weight: 400, name: 'Regular (400)', en: 'Standard body copy and descriptions on dark canvas.', bn: 'গাঢ় ব্যাকগ্রাউন্ডে সাধারণ অনুচ্ছেদ ও বিবরণের জন্য।' },
  { weight: 500, name: 'Medium (500)', en: 'Interactive controls, buttons, tabs, and table values.', bn: 'বাটন, ট্যাব এবং ইন্টার‍্যাক্টিভ কন্ট্রোলের জন্য।' },
  { weight: 600, name: 'SemiBold (600)', en: 'Section titles, H2/H3 headings, and key facts.', bn: 'শিরোনাম ও গুরুত্বপূর্ণ তথ্যের জন্য।' },
  { weight: 700, name: 'Bold (700)', en: 'Primary H1 page titles only.', bn: 'শুধুমাত্র প্রধান পৃষ্ঠার শিরোনামের জন্য।' },
] as const;

const SAMPLE_CLI = `/interface ethernet monitor sfp-sfpplus1 once
  status: link-ok
  sfp-rx-power: -16.14 dBm
  sfp-tx-power: 3.50 dBm
  sfp-wavelength: 1310 nm`;

const BUDGET_ROWS = [
  { element: 'OLT Class C+ launch', spec: '1490 nm downstream', value: `+3.50${NBSP}dBm` },
  { element: 'Feeder fiber (3.5 km)', spec: 'G.652D · 0.25 dB/km', value: `${MINUS_SIGN}0.88${NBSP}dB` },
  { element: 'Stage 1 PLC splitter', spec: '1:8 balanced split', value: `${MINUS_SIGN}10.50${NBSP}dB` },
  { element: 'Stage 2 PLC splitter', spec: '1:4 balanced split', value: `${MINUS_SIGN}7.20${NBSP}dB` },
  { element: 'ONU Rx power', spec: 'Healthy margin (> 15 dB)', value: `${MINUS_SIGN}16.14${NBSP}dBm` },
] as const;

const SPACING_SCALE = [4, 8, 12, 16, 24, 32, 48, 80] as const;

export function StyleguidePage() {
  const [activeTab, setActiveTab] = useState<'overview' | 'ports' | 'cli'>('overview');
  const [selectedRatio, setSelectedRatio] = useState<'1:8' | '1:16' | '1:32'>('1:8');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [motionReplayKey, setMotionReplayKey] = useState(0);
  const motionGridRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useMotionReduced();

  useEffect(() => {
    const grid = motionGridRef.current;
    if (!grid || reducedMotion) return;
    const cards = grid.querySelectorAll('.sg-motion-card');
    if (cards.length === 0) return;
    const anim = animate(cards, {
      opacity: [0, 1],
      translateY: [12, 0],
      scale: [0.98, 1],
      delay: stagger(60),
      duration: 380,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.revert();
    };
  }, [motionReplayKey, reducedMotion]);

  return (
    <main className="relative z-10 mx-auto max-w-[1200px] px-5 py-14 md:py-24 sm:px-6 space-y-20">
      {/* Hero (Single sentence-case eyebrow max per page) */}
      <header className="space-y-4">
        <p className="ty-eyebrow">Design system · Typography overhaul</p>
        <h1 className="max-w-[20ch] text-[var(--text-h1)] leading-[var(--leading-h1)] font-bold tracking-[var(--tracking-h1)] text-[var(--text-primary)]">
          Readable typography for dark hardware labs
        </h1>
        <p className="max-w-[66ch] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
          One sans family (Inter) for UI and prose, JetBrains Mono only for CLI, ports, and
          numeric readouts, and lazy-loaded Noto Sans Bengali matched to Latin height.
        </p>
      </header>

      {/* 1. Fluid Type Scale */}
      <section className="space-y-8">
        <SectionHeader
          title="Fluid type scale"
          description="Every token scales cleanly in rem units with a strict 13px caption floor across HTML controls and 3D canvas overlays."
        />

        <Card className="p-6 sm:p-8 space-y-6">
          {TYPE_SCALE.map((row) => (
            <div
              key={row.token}
              className="flex flex-col gap-2 border-b border-white/[0.08] pb-5 last:border-b-0 last:pb-0 md:flex-row md:items-baseline md:gap-8"
            >
              <div className="w-56 shrink-0 space-y-0.5">
                <div data-readout className="font-mono text-[13px] text-[#5EEAD4] tabular-nums">
                  {row.px}
                </div>
                <div className="text-[13px] text-[var(--text-muted)]">{row.label}</div>
              </div>
              <div
                className={`max-w-[66ch] ${
                  'mono' in row && row.mono
                    ? 'font-mono text-[var(--text-primary)] tabular-nums'
                    : 'text-[var(--text-primary)]'
                }`}
                style={{ fontSize: row.size, lineHeight: row.lh, fontWeight: row.weight }}
              >
                {row.sample}
              </div>
            </div>
          ))}
        </Card>
      </section>

      {/* 2. Weights & English + Bangla Pairing */}
      <section className="space-y-8">
        <SectionHeader
          title="Weights and English + Bangla pairing"
          description="Weights stay between 400 and 700 so dark-mode copy never turns spindly. Bangla uses Noto Sans Bengali with 1.75 line-height, zero italics, and +6% size-adjust to match Inter."
        />

        <div className="grid gap-4 md:grid-cols-2">
          {WEIGHT_SAMPLES.map((w) => (
            <Card key={w.weight} className="p-6 space-y-3" bordered>
              <div className="text-[13px] font-semibold text-[#5EEAD4]">{w.name}</div>
              <p
                className="text-[16px] leading-[1.6] text-[var(--text-primary)]"
                style={{ fontWeight: w.weight }}
              >
                {w.en}
              </p>
              <p
                lang="bn"
                className="text-[16px] leading-[1.75] text-[var(--text-secondary)]"
                style={{
                  fontFamily: "'Noto Sans Bengali', 'Inter', system-ui, sans-serif",
                  fontWeight: w.weight,
                  letterSpacing: 0,
                  fontStyle: 'normal',
                }}
              >
                {w.bn}
              </p>
            </Card>
          ))}
        </div>
      </section>

      {/* 3. Numbers, Units, Acronyms, Code & Callouts */}
      <section className="space-y-8">
        <SectionHeader
          title="Numbers, units, code blocks, and callouts"
          description="Every readout uses tabular numerals, a true Unicode minus sign (U+2212), and a non-breaking space between value and unit so lines never break awkwardly."
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            <Card className="p-6 space-y-3" bordered>
              <h3 className="text-[var(--text-h3)] font-semibold text-[var(--text-primary)]">
                Acronym expansion on first use
              </h3>
              <p className="max-w-[66ch] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
                <GlossaryText
                  text="When an ONU reports LOS, measure the OLT launch power and check whether an APC patch cord was plugged into a UPC adapter."
                  expandFirstUse
                />
              </p>
              <p className="text-[14px] text-[var(--text-muted)]">
                Hover or tap any dotted term to inspect its full definition and ISP context.
              </p>
            </Card>

            <Callout tone="tip" label="Tip">
              Lead with the conclusion in one short sentence, then keep supporting notes under four lines.
            </Callout>
            <Callout tone="rule" label="Field rule">
              <strong>Always clean ferrules first</strong> before blaming the splitter or replacing an optical transceiver.
            </Callout>
            <Callout tone="warning" label="Warning">
              Mating SC/APC (green 8° angle) into SC/UPC (blue 0° flat) creates air-gap loss and strong back reflection.
            </Callout>
          </div>

          <div className="min-w-0 space-y-4">
            <CodeBlock code={SAMPLE_CLI} label="RouterOS CLI · Optical monitor" />

            <Card className="overflow-hidden" bordered>
              <div className="overflow-x-auto">
                <table className="w-full text-[15px]">
                  <thead>
                    <tr className="border-b border-white/[0.1] bg-[#172033]">
                      <th className="px-4 py-3 text-left font-semibold text-[var(--text-primary)]">
                        Link element
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-[var(--text-secondary)]">
                        Specification
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-[var(--text-primary)]">
                        Level / loss
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {BUDGET_ROWS.map((row, idx) => (
                      <tr
                        key={row.element}
                        className={`h-11 border-b border-white/[0.06] last:border-b-0 ${
                          idx % 2 === 1 ? 'bg-white/[0.02]' : ''
                        }`}
                      >
                        <td className="px-4 py-2.5 text-[var(--text-primary)] whitespace-nowrap">
                          {row.element}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--text-secondary)]">{row.spec}</td>
                        <td
                          data-readout
                          className="px-4 py-2.5 text-right font-mono text-[14px] text-[var(--text-primary)] tabular-nums whitespace-nowrap"
                        >
                          {row.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* 4. Color & Contrast Tokens */}
      <section className="space-y-8">
        <SectionHeader
          title="Text contrast and surface tokens"
          description="Dark-mode text avoids pure white on long paragraphs and guarantees WCAG AA/AAA ratios over #0B0F17 canvas and 86%-opaque glass surfaces."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COLOR_SWATCHES.map((sw) => (
            <Card key={sw.name} className="p-4 space-y-3" bordered>
              <div
                className="h-14 w-full rounded-[12px] border border-white/[0.08]"
                style={{ backgroundColor: sw.hex }}
              />
              <div className="space-y-1">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {sw.name}
                </div>
                <div data-readout className="font-mono text-[13px] text-[#5EEAD4] tabular-nums">
                  {sw.hex}
                </div>
                <p className="text-[13px] text-[var(--text-muted)]">{sw.role}</p>
              </div>
            </Card>
          ))}
        </div>

        <Card className="p-6 sm:p-8 space-y-4">
          <div className="text-[16px] font-semibold text-[var(--text-primary)]">
            Spacing scale (4 / 8 / 12 / 16 / 24 / 32 / 48 / 80 px)
          </div>
          <div className="space-y-3">
            {SPACING_SCALE.map((px) => (
              <div key={px} className="flex items-center gap-4">
                <span
                  data-readout
                  className="w-14 font-mono text-[13px] text-[var(--text-muted)] tabular-nums"
                >
                  {px}{NBSP}px
                </span>
                <div
                  className="h-3 rounded-full bg-[#22D3EE]/70"
                  style={{ width: `${px * 3}px` }}
                />
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* 5. Actions, Pills & Badges */}
      <section className="space-y-8">
        <SectionHeader
          title="Buttons, tabs, pills, and badges"
          description="Buttons and tabs use 15px sentence case with weight 500–600 and visible focus rings."
        />

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-6 space-y-5">
            <h3 className="text-[var(--text-h3)] font-semibold text-[var(--text-primary)]">
              Button variants
            </h3>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary">
                Primary action
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="ghost">Ghost action</Button>
              <Button variant="quiet">Quiet action</Button>
            </div>
            <p className="text-[14px] text-[var(--text-muted)]">
              Controls use 12px radius and calm 220ms transitions.
            </p>
          </Card>

          <Card variant="raised" className="p-6 space-y-5">
            <h3 className="text-[var(--text-h3)] font-semibold text-[var(--text-primary)]">
              Interactive pills and status badges
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              {(['1:8', '1:16', '1:32'] as const).map((ratio) => (
                <Pill
                  key={ratio}
                  active={selectedRatio === ratio}
                  onClick={() => setSelectedRatio(ratio)}
                >
                  Split {ratio}
                </Pill>
              ))}
              <Tooltip content="Press Ctrl+K anywhere to jump to any device or optic.">
                <span className="inline-flex items-center gap-1.5 text-[14px] text-[var(--text-secondary)]">
                  Shortcut <Kbd>Ctrl K</Kbd>
                </span>
              </Tooltip>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge tone="green">PASS · {MINUS_SIGN}18.4{NBSP}dBm</Badge>
              <Badge tone="amber">Low margin</Badge>
              <Badge tone="red">LOS alarm</Badge>
              <Badge tone="violet">10G BiDi</Badge>
              <Badge tone="cyan">Active lab</Badge>
            </div>
          </Card>
        </div>
      </section>

      {/* 6. Progressive Disclosure */}
      <section className="space-y-8">
        <SectionHeader
          title="Tabs, accordion, and slide-over drawer"
          description="Keep primary views concise by placing reference specs and CLI output one click away."
        />

        <Card className="p-6 space-y-6">
          <Tabs
            ariaLabel="Styleguide tabs demo"
            layoutId="styleguide-tabs-demo"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Overview', icon: <Layers className="h-4 w-4" aria-hidden="true" /> },
              { id: 'ports', label: 'Port matrix', badge: 12 },
              { id: 'cli', label: 'CLI output', icon: <Terminal className="h-4 w-4" aria-hidden="true" /> },
            ]}
          />

          <div className="text-[16px] leading-[1.6] text-[var(--text-secondary)] max-w-[66ch]">
            {activeTab === 'overview' &&
              'Active tab shows concise hardware purpose first, leaving dense port matrices and thermal notes one click away.'}
            {activeTab === 'ports' && (
              <span data-readout className="font-mono text-[14px] text-[#5EEAD4] tabular-nums">
                sfp-sfpplus1 · 10GBASE-LR · 1310{NBSP}nm · Rx {MINUS_SIGN}9.8{NBSP}dBm
              </span>
            )}
            {activeTab === 'cli' && (
              <CodeBlock
                code="/interface ethernet monitor sfp-sfpplus1 once"
                label="RouterOS CLI"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" onClick={() => setDrawerOpen(true)}>
              Open slide-over drawer
            </Button>
          </div>
        </Card>

        <div className="space-y-3">
          <Accordion
            title="Optical budget assumptions"
            subtitle="Expand to inspect default G.652D fiber and splice attenuation constants"
            badge={<Badge tone="violet">Reference</Badge>}
          >
            <p className="max-w-[66ch] text-[16px] leading-[1.6] text-[var(--text-secondary)]">
              Calculations assume{' '}
              <span data-readout className="font-mono text-[14px] text-[var(--text-primary)] tabular-nums">
                0.35{NBSP}dB/km
              </span>{' '}
              at{' '}
              <span data-readout className="font-mono text-[14px] text-[var(--text-primary)] tabular-nums">
                1310{NBSP}nm
              </span>
              ,{' '}
              <span data-readout className="font-mono text-[14px] text-[var(--text-primary)] tabular-nums">
                0.25{NBSP}dB/km
              </span>{' '}
              at{' '}
              <span data-readout className="font-mono text-[14px] text-[var(--text-primary)] tabular-nums">
                1490{NBSP}nm
              </span>
              , and{' '}
              <span data-readout className="font-mono text-[14px] text-[var(--text-primary)] tabular-nums">
                0.30{NBSP}dB
              </span>{' '}
              per mated SC/APC connector.
            </p>
          </Accordion>
        </div>
      </section>

      {/* 7. Loading, Empty & Motion */}
      <section className="space-y-8">
        <SectionHeader
          title="Loading, empty, and motion presets"
          description="Calm shimmer skeletons, focused recovery actions, and compositor-only Anime.js presets."
          action={
            <Button variant="ghost" onClick={() => setMotionReplayKey((k) => k + 1)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Replay presets
            </Button>
          }
        />

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-6 space-y-4">
            <Skeleton className="h-36 w-full" rounded="card" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </Card>

          <EmptyState
            icon={<Search className="h-5 w-5" aria-hidden="true" />}
            title="No matching hardware"
            description="Adjust your vendor, speed, or PON filter to view matching routers, OLTs, and transceivers."
            action={<Button variant="primary">Reset filters</Button>}
          />
        </div>

        <div ref={motionGridRef} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-[13px] text-[#5EEAD4]">fadeUp</div>
              <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                y: 12 → 0 · 380{NBSP}ms
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">Once-only scroll and hero entrances.</p>
            </Card>
          </div>
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-[13px] text-[#5EEAD4]">stagger</div>
              <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                60{NBSP}ms step interval
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">Calm cadence for sibling card grids.</p>
            </Card>
          </div>
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-[13px] text-[#C4B5FD]">springSnap</div>
              <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                bounce 0.16 · 360{NBSP}ms
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">Active pills, tabs, and overlays.</p>
            </Card>
          </div>
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-[13px] text-[#34D399]">hoverLift</div>
              <div className="text-[15px] font-semibold text-[var(--text-primary)]">
                translateY {MINUS_SIGN}2{NBSP}px
              </div>
              <p className="text-[13px] text-[var(--text-muted)]">Subtle lift with growing shadow.</p>
            </Card>
          </div>
        </div>
      </section>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Slide-over drawer"
        subtitle="Secondary configuration and reference details stay off the main stage until requested."
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setDrawerOpen(false)}>
              Done
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-[16px] leading-[1.6] text-[var(--text-secondary)]">
          <p>
            Drawers appear over a softened backdrop with Escape and click-outside dismissal, preserving the primary context underneath.
          </p>
          <Card variant="raised" className="p-4 font-mono text-[14px] text-[#5EEAD4]">
            sfp-sfpplus1 · link-ok · 10{NBSP}Gbps · Rx {MINUS_SIGN}9.4{NBSP}dBm
          </Card>
        </div>
      </Drawer>
    </main>
  );
}

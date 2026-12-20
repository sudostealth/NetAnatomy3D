import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Layers, RotateCcw, Search, Terminal } from 'lucide-react';
import { animate, ANIME_EASES, stagger, useMotionReduced } from '../anim';
import { Accordion } from './Accordion';
import { Button } from './Button';
import { Badge, Card, Kbd, Pill } from './Card';
import { Drawer } from './Drawer';
import { EmptyState, Skeleton, Tooltip } from './Feedback';
import { SectionHeader } from './SectionHeader';
import { Tabs } from './Tabs';

const COLOR_SWATCHES = [
  { name: 'Canvas Background', hex: '#0B0F17', role: 'App backdrop & base canvas' },
  { name: 'Glass Surface (60%)', hex: 'rgba(17, 24, 39, 0.6)', role: 'Primary cards + 12px blur' },
  { name: 'Raised Surface', hex: '#172033', role: 'Elevated interactive surface' },
  { name: 'Cyan Accent', hex: '#22D3EE', role: 'Primary actions & active states' },
  { name: 'Soft Violet', hex: '#A78BFA', role: 'Highlights & optical emphasis' },
  { name: 'Status Green', hex: '#34D399', role: 'Healthy link / pass status only' },
  { name: 'Status Amber', hex: '#FBBF24', role: 'Low margin / unverified warning only' },
  { name: 'Status Red', hex: '#F87171', role: 'LOS / link fail status only' },
] as const;

const TYPE_SCALE = [
  { px: 56, label: 'Hero Display', sample: 'Calm Optical Precision' },
  { px: 40, label: 'Page Display', sample: 'Hardware Inspector & FTTH Lab' },
  { px: 28, label: 'Section Title', sample: 'End-to-End Link Path' },
  { px: 20, label: 'Card Title', sample: 'MikroTik CCR2004-1G-12S+2XS' },
  { px: 16, label: 'Body Base (min 16px, lh 1.6)', sample: 'Verify physical ports, compatible transceivers, and optical power budgets before stepping into the POP rack.' },
  { px: 14, label: 'Secondary UI / Controls', sample: 'Filter by vendor, speed tier, or PON standard.' },
  { px: 12, label: 'Caption / Numeric Value', sample: 'sfp-sfpplus1 · -17.42 dBm · 443 × 44 × 210 mm', mono: true },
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
      {/* Hero (Single page eyebrow max) */}
      <header className="space-y-4">
        <p className="font-mono text-xs font-medium tracking-[0.14em] text-[#22D3EE] uppercase">
          Phase UX-0 · Design System
        </p>
        <h1 className="text-[40px] sm:text-[56px] leading-[1.08] font-bold tracking-tight text-slate-100 max-w-[18ch]">
          Calm Design System &amp; Styleguide
        </h1>
        <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">
          Reference tokens and interactive primitives built for quiet density, progressive
          disclosure, accessible contrast, and distraction-free 3D hardware engineering.
        </p>
      </header>

      {/* 1. Color & Surface Tokens */}
      <section className="space-y-8">
        <SectionHeader
          title="Color & Surface Tokens"
          description="Deep navy-charcoal canvas, translucent 12px-blurred surfaces, one primary cyan action accent, and semantic status colors reserved strictly for live states."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COLOR_SWATCHES.map((sw) => (
            <Card key={sw.name} className="p-4 space-y-3" bordered>
              <div
                className="h-14 w-full rounded-[12px] border border-white/[0.06]"
                style={{ backgroundColor: sw.hex }}
              />
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-100">{sw.name}</div>
                <div className="font-mono text-xs text-[#22D3EE]">{sw.hex}</div>
                <p className="text-xs text-slate-400">{sw.role}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* 2. Typography & Spacing */}
      <section className="space-y-8">
        <SectionHeader
          title="Typography & Spacing Scale"
          description="Inter handles all UI copy at a minimum 16px body size and 1.6 line-height. JetBrains Mono is restricted strictly to CLI commands, port IDs, and numeric readouts."
        />

        <Card className="p-6 sm:p-8 space-y-6">
          {TYPE_SCALE.map((row) => (
            <div
              key={row.px}
              className="flex flex-col gap-2 border-b border-white/[0.06] pb-5 last:border-b-0 last:pb-0 md:flex-row md:items-baseline md:gap-8"
            >
              <div className="w-48 shrink-0 space-y-0.5">
                <div className="font-mono text-xs text-[#22D3EE] tabular-nums">{row.px}px</div>
                <div className="text-xs text-slate-400">{row.label}</div>
              </div>
              <div
                className={`max-w-[65ch] ${
                  'mono' in row && row.mono ? 'font-mono text-slate-200' : 'text-slate-100'
                }`}
                style={{ fontSize: `${row.px}px`, lineHeight: row.px >= 28 ? 1.15 : 1.6 }}
              >
                {row.sample}
              </div>
            </div>
          ))}
        </Card>

        <Card className="p-6 sm:p-8 space-y-4">
          <div className="text-base font-semibold text-slate-100">
            Spacing Scale (4 / 8 / 12 / 16 / 24 / 32 / 48 / 80 px)
          </div>
          <div className="space-y-3">
            {SPACING_SCALE.map((px) => (
              <div key={px} className="flex items-center gap-4">
                <span className="w-12 font-mono text-xs text-slate-400 tabular-nums">{px}px</span>
                <div
                  className="h-3 rounded-full bg-[#22D3EE]/70"
                  style={{ width: `${px * 3}px` }}
                />
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* 3. Actions, Pills & Badges */}
      <section className="space-y-8">
        <SectionHeader
          title="Buttons, Pills & Status Badges"
          description="One primary action per decision block, quiet secondary actions, and 999px pills for interactive selection."
        />

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="p-6 space-y-5">
            <h3 className="text-xl font-semibold text-slate-100">Button Variants</h3>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary">
                Primary Action
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button variant="ghost">Ghost Action</Button>
              <Button variant="quiet">Quiet Action</Button>
            </div>
            <p className="text-sm text-slate-400">
              Controls use 12px radius and calm 250ms ease-out transitions.
            </p>
          </Card>

          <Card variant="raised" className="p-6 space-y-5">
            <h3 className="text-xl font-semibold text-slate-100">Interactive Pills &amp; Status Badges</h3>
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
                <span className="inline-flex items-center gap-1.5 text-sm text-slate-300">
                  Shortcut <Kbd>Ctrl K</Kbd>
                </span>
              </Tooltip>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge tone="green">PASS · -18.4 dBm</Badge>
              <Badge tone="amber">Low Margin</Badge>
              <Badge tone="red">LOS Alarm</Badge>
              <Badge tone="violet">10G BiDi</Badge>
              <Badge tone="cyan">Active Lab</Badge>
            </div>
          </Card>
        </div>
      </section>

      {/* 4. Tabs, Accordion & Drawer */}
      <section className="space-y-8">
        <SectionHeader
          title="Progressive Disclosure: Tabs, Accordion & Drawer"
          description="Keep the primary stage focused by tucking dense specs, CLI output, and secondary drawers behind single-row tabs and calm expandables."
        />

        <Card className="p-6 space-y-6">
          <Tabs
            ariaLabel="Styleguide tabs demo"
            layoutId="styleguide-tabs-demo"
            value={activeTab}
            onChange={setActiveTab}
            items={[
              { id: 'overview', label: 'Overview', icon: <Layers className="h-4 w-4" aria-hidden="true" /> },
              { id: 'ports', label: 'Port Matrix', badge: 12 },
              { id: 'cli', label: 'CLI Output', icon: <Terminal className="h-4 w-4" aria-hidden="true" /> },
            ]}
          />

          <div className="text-base leading-[1.6] text-slate-300 max-w-[65ch]">
            {activeTab === 'overview' &&
              'Active tab shows concise hardware purpose and primary action first, leaving dense port matrices and thermal notes one click away.'}
            {activeTab === 'ports' && (
              <span className="font-mono text-sm text-[#22D3EE]">
                sfp-sfpplus1 · 10GBASE-LR · 1310nm · Rx -9.8 dBm
              </span>
            )}
            {activeTab === 'cli' && (
              <pre className="rounded-[12px] bg-[#0B0F17] p-4 font-mono text-xs text-slate-200 overflow-x-auto">
                /interface ethernet monitor sfp-sfpplus1 once
              </pre>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="ghost" onClick={() => setDrawerOpen(true)}>
              Open Slide-Over Drawer
            </Button>
          </div>
        </Card>

        <div className="space-y-3">
          <Accordion
            title="Optical Budget Assumptions"
            subtitle="Expand to inspect default G.652D fiber and splice attenuation constants"
            badge={<Badge tone="violet">Reference</Badge>}
          >
            <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">
              Calculations assume <span className="font-mono text-sm text-slate-100">0.35 dB/km</span> at{' '}
              <span className="font-mono text-sm text-slate-100">1310 nm</span>,{' '}
              <span className="font-mono text-sm text-slate-100">0.25 dB/km</span> at{' '}
              <span className="font-mono text-sm text-slate-100">1490 nm</span>, and{' '}
              <span className="font-mono text-sm text-slate-100">0.30 dB</span> per mated SC/APC connector.
            </p>
          </Accordion>

          <Accordion
            title="Undocumented Chassis Internals Policy"
            subtitle="Explicit marking for non-public vendor board revisions"
          >
            <p className="max-w-[65ch] text-base leading-[1.6] text-slate-300">
              Components without public vendor teardowns are explicitly labeled not publicly documented rather than estimated.
            </p>
          </Accordion>
        </div>
      </section>

      {/* 5. Skeleton & Empty State */}
      <section className="space-y-8">
        <SectionHeader
          title="Loading & Empty States"
          description="Low-contrast shimmer skeletons and focused empty states with a single recovery action."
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
            action={<Button variant="primary">Reset Filters</Button>}
          />
        </div>
      </section>

      {/* 6. Motion System Presets (Powered by Anime.js) */}
      <section className="space-y-8">
        <SectionHeader
          title="Motion System Presets"
          description="Centralized Anime.js presets: outExpo, inOut(3), springSnap, 60ms stagger, and scroll-synced timelines. Honors prefers-reduced-motion and the footer Pause toggle globally."
          action={
            <Button variant="ghost" onClick={() => setMotionReplayKey((k) => k + 1)}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Replay Presets
            </Button>
          }
        />

        <div
          ref={motionGridRef}
          className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-xs text-[#22D3EE]">fadeUp</div>
              <div className="text-sm font-semibold text-slate-100">y: 12 → 0 · 380ms</div>
              <p className="text-xs text-slate-400">Once-only scroll &amp; hero entrances.</p>
            </Card>
          </div>
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-xs text-[#22D3EE]">stagger</div>
              <div className="text-sm font-semibold text-slate-100">60ms step interval</div>
              <p className="text-xs text-slate-400">Calm cadence for sibling card grids.</p>
            </Card>
          </div>
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-xs text-[#A78BFA]">springSnap</div>
              <div className="text-sm font-semibold text-slate-100">bounce 0.16 · 360ms</div>
              <p className="text-xs text-slate-400">Active pills, tabs, and overlays.</p>
            </Card>
          </div>
          <div className="sg-motion-card rounded-[16px] transition-transform duration-[220ms] hover:-translate-y-0.5">
            <Card className="p-5 space-y-1.5 h-full">
              <div className="font-mono text-xs text-[#34D399]">hoverLift</div>
              <div className="text-sm font-semibold text-slate-100">translateY -2px</div>
              <p className="text-xs text-slate-400">Subtle lift with growing shadow.</p>
            </Card>
          </div>
        </div>
      </section>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Calm Slide-Over Drawer"
        subtitle="Secondary configuration & reference details stay off the main stage until requested."
        footer={
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setDrawerOpen(false)}>
              Done
            </Button>
          </div>
        }
      >
        <div className="space-y-4 text-base leading-[1.6] text-slate-300">
          <p>
            Drawers appear over a softened backdrop with Escape and click-outside dismissal, preserving the primary context underneath.
          </p>
          <Card variant="raised" className="p-4 font-mono text-xs text-[#22D3EE]">
            sfp-sfpplus1 · link-ok · 10Gbps · Rx -9.4 dBm
          </Card>
        </div>
      </Drawer>
    </main>
  );
}

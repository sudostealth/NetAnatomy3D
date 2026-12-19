import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Cable,
  CheckCircle2,
  Cpu,
  Layers,
} from 'lucide-react';
import {
  getBrands,
  getCompatibilityRules,
  getDevices,
  getModules,
} from '../data/loader';
import { HeroTopology3D } from '../three/HeroTopology3D';
import { Card } from './primitives';
import { fadeUp, VIEWPORT_ONCE } from './motion';
import {
  BrandScrollSection,
  CustomCursor,
  FiberLinkStory,
  HomeAnimProvider,
  LinkUpCard,
  MagneticButton,
  NocTerminalSection,
  RackUnitNav,
  SignalStat,
  TiltTeaserCard,
  WordSplitReveal,
  triggerPing,
  useHomeAnim,
} from '../features/home/anim';

const LEARN_STEPS = [
  {
    step: '01',
    title: 'Connectors & Fiber',
    body: 'Compare RJ45 pairs, OS2 vs OM4 fiber cores, and 8° APC vs 0° UPC ferrules.',
    to: '/learn?tab=lessons&lesson=lesson-connectors',
    icon: Cable,
    accent: 'text-[#22D3EE]',
  },
  {
    step: '02',
    title: 'Optics & SFP Modules',
    body: 'Check 1G/10G SFP+ wavelengths, BiDi pairs, and DDM optical power levels.',
    to: '/learn?tab=lessons&lesson=lesson-optics',
    icon: Cpu,
    accent: 'text-[#A78BFA]',
  },
  {
    step: '03',
    title: 'OLT, Splitter & ONU',
    body: 'Follow a live GPON signal from the POP chassis through splitters to the home.',
    to: '/learn?tab=lessons&lesson=lesson-pon',
    icon: Layers,
    accent: 'text-[#34D399]',
  },
] as const;

function LandingPageContent() {
  const { t } = useTranslation();
  const { disableRichMotion } = useHomeAnim();

  const brands = useMemo(() => getBrands().filter((b) => b.id !== 'netanatomy-lab'), []);
  const devices = useMemo(() => getDevices(), []);
  const modules = useMemo(() => getModules(), []);
  const rules = useMemo(() => getCompatibilityRules(), []);

  const totalPorts = useMemo(
    () => devices.reduce((acc, d) => acc + d.ports.length, 0),
    [devices],
  );

  // Mini fault teaser state
  const [pickedFaultChoice, setPickedFaultChoice] = useState<'a' | 'b' | null>(null);

  const handleHeroEmptyClick = (e: React.MouseEvent<HTMLElement>) => {
    if (disableRichMotion) return;
    const target = e.target as HTMLElement;
    if (target.closest('a, button, input, textarea, [data-testid="hero-3d-stage"]')) {
      return;
    }
    triggerPing(e.clientX, e.clientY);
  };

  return (
    <>
      <CustomCursor />
      <RackUnitNav />

      <main className="relative z-10 mx-auto max-w-[1440px] px-5 sm:px-6">
        {/* HERO — Single focus: eyebrow, H1, 1 sentence, 2 magnetic buttons, large 3D rig */}
        <section
          id="hero"
          onClick={handleHeroEmptyClick}
          className="pt-10 pb-10 md:pt-16 md:pb-14"
        >
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
            <motion.div
              initial={fadeUp.initial}
              animate={fadeUp.animate}
              transition={fadeUp.transition}
              className="space-y-6 lg:col-span-5"
            >
              <p className="font-mono text-xs font-medium tracking-[0.14em] text-[#22D3EE] uppercase">
                {t('landing.eyebrow')}
              </p>

              <WordSplitReveal
                text={t('landing.h1')}
                as="h1"
                immediate
                className="text-[38px] sm:text-[48px] lg:text-[54px] leading-[1.08] font-bold tracking-tight text-slate-100"
              />

              <p className="max-w-[52ch] text-base leading-[1.6] text-slate-300">
                {t('landing.sub')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <MagneticButton to="/catalog" variant="primary">
                  {t('landing.ctaPrimary')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </MagneticButton>
                <MagneticButton to="/lab" variant="quiet">
                  {t('landing.ctaSecondary')}
                </MagneticButton>
              </div>
            </motion.div>

            <div className="lg:col-span-7">
              <HeroTopology3D />
            </div>
          </div>

          {/* Slim single-line stats row with filling signal-strength bars */}
          <div
            data-testid="hero-stats"
            className="mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 border-t border-white/[0.06] pt-6 text-sm text-slate-400"
          >
            <SignalStat target={devices.length} label="Devices" strength={0.92} delay={0} />
            <span className="hidden h-1 w-1 rounded-full bg-slate-600 sm:inline-block" aria-hidden="true" />
            <SignalStat target={totalPorts} label="Ports" strength={0.96} delay={0.08} />
            <span className="hidden h-1 w-1 rounded-full bg-slate-600 sm:inline-block" aria-hidden="true" />
            <SignalStat target={modules.length} label="Modules" strength={0.78} delay={0.16} />
            <span className="hidden h-1 w-1 rounded-full bg-slate-600 sm:inline-block" aria-hidden="true" />
            <SignalStat target={rules.length} label="Rules" strength={0.85} delay={0.24} />
          </div>
        </section>

        {/* 1. EXPLORE BY BRAND — ~120vh pinned horizontal scroll rail on desktop */}
        <BrandScrollSection brands={brands} devices={devices} />

        {/* 2. HOW A FIBER LINK WORKS — ~300vh pinned 5-step scroll story */}
        <FiberLinkStory />

        {/* 3. LEARN STEP BY STEP — 3 crisp tilted link-up cards */}
        <section id="learn" className="py-14 md:py-20 space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <WordSplitReveal
                text="Learn step by step"
                as="h2"
                className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
              />
              <p className="max-w-[65ch] text-base text-slate-400">
                Follow short interactive 3D lessons from physical connectors up to full FTTH networks.
              </p>
            </div>
            <Link
              to="/learn"
              data-cursor="link"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
            >
              Start learning
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {LEARN_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <LinkUpCard key={item.step} delay={idx * 0.08} ledPosition="top-right">
                  <TiltTeaserCard variant="learn" className="h-full">
                    <Link to={item.to} data-cursor="link" className="block h-full">
                      <Card className="h-full space-y-4 p-6 pb-10 transition-colors hover:bg-[#172033]/80">
                        <div className="flex items-center justify-between pr-4">
                          <span
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#172033] ${item.accent}`}
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span className="font-mono text-xs text-slate-500">{item.step}</span>
                        </div>
                        <h3 className="text-xl font-semibold text-slate-100">{item.title}</h3>
                        <p className="text-sm leading-[1.6] text-slate-400">{item.body}</p>
                      </Card>
                    </Link>
                  </TiltTeaserCard>
                </LinkUpCard>
              );
            })}
          </div>
        </section>

        {/* 4. FIND FAULTS LIKE A NOC ENGINEER — tilted fault teaser with LED flip */}
        <section className="py-14 md:py-20 grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-5">
            <WordSplitReveal
              text="Find faults like a NOC engineer"
              as="h2"
              className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
            />
            <p className="max-w-[52ch] text-base leading-[1.6] text-slate-400">
              Read real optical clues to isolate bent drops, APC/UPC mismatches, and red LOS alarms in seconds.
            </p>
            <div className="pt-1">
              <Link
                to="/learn?tab=faults"
                data-cursor="link"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA]"
              >
                Open Fault Lab
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <LinkUpCard ledPosition="top-left">
              <TiltTeaserCard variant="fault">
                <Card className="p-6 sm:p-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pr-20">
                    <span className="inline-flex items-center gap-2 font-mono text-xs text-[#F87171]">
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      ONU Rx: -36.4 dBm (LOS)
                    </span>
                    <span className="text-xs text-slate-500">Quick check</span>
                  </div>
                  <p className="text-base leading-[1.6] text-slate-200">
                    Pole splitter output #4 measures -18.8 dBm and neighbor ONUs stay online, but one home ONU shows red LOS.
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      data-cursor="button"
                      onClick={() => setPickedFaultChoice('a')}
                      className={`rounded-[12px] px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                        pickedFaultChoice === 'a'
                          ? 'border border-[#FBBF24]/40 bg-[#FBBF24]/12 text-[#FDE68A]'
                          : 'bg-[#172033]/65 text-slate-200 hover:bg-[#172033]'
                      }`}
                    >
                      OLT SFP laser failed at POP
                    </button>
                    <button
                      type="button"
                      data-cursor="button"
                      onClick={() => setPickedFaultChoice('b')}
                      className={`rounded-[12px] px-4 py-3 text-left text-sm transition-colors cursor-pointer ${
                        pickedFaultChoice === 'b'
                          ? 'border border-[#34D399]/40 bg-[#34D399]/12 text-[#A7F3D0]'
                          : 'bg-[#172033]/65 text-slate-200 hover:bg-[#172033]'
                      }`}
                    >
                      Bent or broken drop cable after splitter
                    </button>
                  </div>
                  {pickedFaultChoice && (
                    <p className="inline-flex items-center gap-2 text-xs text-slate-300">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          pickedFaultChoice === 'b' ? 'text-[#34D399]' : 'text-[#FBBF24]'
                        }`}
                        aria-hidden="true"
                      />
                      {pickedFaultChoice === 'b'
                        ? 'Correct — healthy neighbors prove the OLT laser is fine, isolating loss to the drop cable.'
                        : 'Neighbor ONUs remain online, so the issue is after the splitter on the subscriber drop.'}
                    </p>
                  )}
                </Card>
              </TiltTeaserCard>
            </LinkUpCard>
          </div>
        </section>

        {/* 5. SEE IT LIKE A NOC — viewport-triggered typing terminal */}
        <NocTerminalSection />

        {/* 6. BUILT FOR BANGLADESHI ISP WORKFLOWS — calm banner with link-up reveal */}
        <motion.section
          initial={fadeUp.initial}
          whileInView={fadeUp.whileInView}
          viewport={VIEWPORT_ONCE}
          transition={fadeUp.transition}
          className="py-14 md:py-20"
        >
          <LinkUpCard>
            <div className="flex flex-col gap-6 rounded-[20px] bg-gradient-to-r from-[#111827]/85 via-[#111827]/70 to-[#172033]/65 px-7 py-10 sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between shadow-[var(--shadow-calm)]">
              <div className="space-y-2.5 max-w-[65ch]">
                <WordSplitReveal
                  text="Built for Bangladeshi ISP workflows"
                  as="h2"
                  className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
                />
                <p className="text-base leading-[1.6] text-slate-300">
                  Modeled around MikroTik CCRs, V-SOL and BDCOM OLTs, Huawei/ZTE ONTs, and rooftop FDB splitters—with English and বাংলা interface support.
                </p>
              </div>
              <Link
                to="/resources"
                data-cursor="link"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA] whitespace-nowrap shrink-0"
              >
                Read docs &amp; notes
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </LinkUpCard>
        </motion.section>
      </main>
    </>
  );
}

export function LandingPage() {
  return (
    <HomeAnimProvider>
      <LandingPageContent />
    </HomeAnimProvider>
  );
}

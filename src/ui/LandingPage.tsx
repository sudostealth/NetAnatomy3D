import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  Activity,
  ArrowRight,
  Cable,
  CheckCircle2,
  Cpu,
  Layers,
} from 'lucide-react';
import {
  animate,
  createMotionPath,
  onScroll,
  ANIME_EASES,
  useAmbientMotionEnabled,
  useMotionReduced,
} from '../anim';
import { animateLinesReveal } from '../anim/text';
import { RingCursor } from '../anim/RingCursor';
import {
  getBrands,
  getCompatibilityRules,
  getDevices,
  getModules,
} from '../data/loader';
import { CATALOG_GROUPS, countDevicesByGroup } from '../data/categories';
import { useLocale } from '../lib/i18nFormat';
import { countPhysicalPorts } from '../lib/deviceCounts';
import { HeroTopology3D } from '../three/HeroTopology3D';
import { Card } from './primitives';
import {
  BrandScrollSection,
  FiberLinkStory,
  HomeAnimProvider,
  LinkUpCard,
  MagneticButton,
  NocTerminalSection,
  RackUnitNav,
  SignalStat,
  TiltTeaserCard,
  WordSplitReveal,
} from '../features/home/anim';

const LEARN_META = [
  { to: '/learn?tab=lessons&lesson=cables-connectors', icon: Cable, accent: 'text-[#22D3EE]' },
  { to: '/learn?tab=lessons&lesson=optics-sfp', icon: Cpu, accent: 'text-[#EAB308]' },
  { to: '/learn?tab=lessons&lesson=pon-architecture', icon: Layers, accent: 'text-[#34D399]' },
] as const;

function LandingPageContent() {
  const { t, n } = useLocale('home');
  const reduced = useMotionReduced();
  const ambientEnabled = useAmbientMotionEnabled();

  const eyebrowRef = useRef<HTMLParagraphElement>(null);
  const subRef = useRef<HTMLParagraphElement>(null);
  const heroFiberRef = useRef<SVGPathElement>(null);
  const heroPacketRef = useRef<SVGCircleElement>(null);
  const bdBannerRef = useRef<HTMLElement>(null);

  const brands = useMemo(() => getBrands().filter((b) => b.id !== 'netanatomy-lab'), []);
  const devices = useMemo(() => getDevices(), []);
  const modules = useMemo(() => getModules(), []);
  const rules = useMemo(() => getCompatibilityRules(), []);

  const totalPorts = useMemo(
    () => devices.reduce((acc, d) => acc + countPhysicalPorts(d), 0),
    [devices],
  );

  const [pickedFaultChoice, setPickedFaultChoice] = useState<'a' | 'b' | null>(null);

  const learnSteps = (t('learnSection.steps', { returnObjects: true }) as Array<{
    step: string;
    title: string;
    body: string;
  }>) || [];

  // Sub-text reveal (eyebrow stays crisp & legible — no matrix scramble glyphs)
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (subRef.current) {
      cleanups.push(
        animateLinesReveal(subRef.current, {
          delay: 140,
          staggerMs: 55,
          reduced,
        }),
      );
    }
    return () => {
      for (const fn of cleanups) fn();
    };
  }, [reduced]);

  // Single glowing packet traversing hero fiber path via Anime.js createMotionPath every ~5 s
  useEffect(() => {
    if (!ambientEnabled || !heroFiberRef.current || !heroPacketRef.current) return;
    const mp = createMotionPath(heroFiberRef.current);
    const anim = animate(heroPacketRef.current, {
      ...mp,
      duration: 2400,
      loop: true,
      loopDelay: 2600,
      ease: 'inOutQuad',
    });
    return () => {
      anim.revert();
    };
  }, [ambientEnabled]);

  // BD Banner reveal via onScroll
  useEffect(() => {
    const el = bdBannerRef.current;
    if (!el || reduced) return;
    let fired = false;
    let anim: ReturnType<typeof animate> | null = null;
    const obs = onScroll({
      target: el,
      enter: 'bottom-=12% top',
      repeat: false,
      onEnter: () => {
        if (fired) return;
        fired = true;
        anim = animate(el, {
          opacity: [0, 1],
          translateY: [14, 0],
          duration: 500,
          ease: ANIME_EASES.outExpo,
        });
      },
    });
    return () => {
      obs.revert();
      anim?.revert();
    };
  }, [reduced]);

  return (
    <>
      <RingCursor />
      <RackUnitNav />

      <main className="relative z-10 mx-auto max-w-[1440px] px-5 sm:px-6">
        {/* HERO with 21x11 Anime.js DotGridCanvas + createMotionPath fiber packet */}
        <section
          id="hero"
          className="relative overflow-hidden pt-10 pb-10 md:pt-14 md:pb-12"
        >
          {/* Single subtle SMF fiber SVG with traveling motion-path packet every ~5s */}
          {ambientEnabled && (
            <svg
              aria-hidden="true"
              viewBox="0 0 1200 180"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-x-0 bottom-8 -z-10 h-28 w-full opacity-40"
            >
              <path
                ref={heroFiberRef}
                d="M -20 130 C 260 150, 420 20, 740 70 C 960 104, 1080 32, 1220 56"
                fill="none"
                stroke="rgba(234,179,8,0.22)"
                strokeWidth="1.2"
              />
              <circle
                ref={heroPacketRef}
                cx="0"
                cy="0"
                r="3.5"
                fill="#22D3EE"
              />
            </svg>
          )}

          <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="space-y-6 lg:col-span-5">
              <p
                ref={eyebrowRef}
                className="ty-eyebrow inline-flex items-center gap-2 font-mono text-[13px] text-[#22D3EE]"
              >
                <span className="h-1.5 w-1.5 rounded-[1px] bg-[#EAB308]" aria-hidden="true" />
                {t('eyebrow')}
              </p>

              <WordSplitReveal
                text={t('h1')}
                as="h1"
                immediate
                className="text-[var(--text-h1)] leading-[var(--leading-h1)] font-bold tracking-[var(--tracking-h1)] text-[var(--text-primary)]"
              />

              <p
                ref={subRef}
                className="max-w-[52ch] text-[16px] sm:text-[17px] leading-[1.62] text-[var(--text-secondary)]"
              >
                {t('sub')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <MagneticButton to="/catalog" variant="primary">
                  {t('ctaPrimary')}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </MagneticButton>
                <MagneticButton to="/lab" variant="quiet">
                  {t('ctaSecondary')}
                </MagneticButton>
              </div>
            </div>

            <div className="lg:col-span-7">
              <HeroTopology3D />
            </div>
          </div>

          <div
            data-testid="hero-stats"
            className="mt-10 space-y-3 border-t border-white/[0.08] py-5 text-[15px] text-[var(--text-secondary)]"
          >
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              <SignalStat target={devices.length} label={t('stats.devices')} strength={0.92} delay={0} />
              <span className="hidden h-1 w-1 rounded-full bg-slate-600 sm:inline-block" aria-hidden="true" />
              <SignalStat target={totalPorts} label={t('stats.ports')} strength={0.96} delay={0.08} />
              <span className="hidden h-1 w-1 rounded-full bg-slate-600 sm:inline-block" aria-hidden="true" />
              <SignalStat target={modules.length} label={t('stats.modules')} strength={0.78} delay={0.16} />
              <span className="hidden h-1 w-1 rounded-full bg-slate-600 sm:inline-block" aria-hidden="true" />
              <SignalStat target={rules.length} label={t('stats.rules')} strength={0.85} delay={0.24} />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 border-t border-white/[0.06] pt-3.5">
              {(() => {
                const groupCounts = countDevicesByGroup(devices);
                return CATALOG_GROUPS.map((group) => (
                  <Link
                    key={group.id}
                    to={`/catalog?group=${group.id}`}
                    className="inline-flex items-center gap-2 rounded-[8px] border border-white/[0.08] bg-[#111419] px-3 py-1 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[#22D3EE]/40 hover:text-[#22D3EE]"
                  >
                    <span>{t(group.homeStatKey)}</span>
                    <span
                      data-readout
                      className="font-mono text-[13px] font-semibold text-[#5EEAD4] tabular-nums"
                    >
                      {n(groupCounts[group.id])}
                    </span>
                  </Link>
                ));
              })()}
            </div>
          </div>
        </section>

        {/* 1. EXPLORE BY BRAND (createDraggable rail) */}
        <BrandScrollSection brands={brands} devices={devices} />

        {/* 2. HOW A FIBER LINK WORKS (onScroll timeline) */}
        <FiberLinkStory />

        {/* 3. LEARN STEP BY STEP */}
        <section id="learn" className="py-14 md:py-20 space-y-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1.5">
              <h2 className="text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]">
                {t('learnSection.title')}
              </h2>
              <p className="max-w-[66ch] text-[16px] text-[var(--text-secondary)]">
                {t('learnSection.subtitle')}
              </p>
            </div>
            <Link
              to="/learn"
              data-cursor="link"
              className="ty-link inline-flex items-center gap-1.5 text-[15px] font-medium whitespace-nowrap shrink-0"
            >
              {t('learnSection.cta')}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {learnSteps.map((item, idx) => {
              const meta = LEARN_META[idx] ?? LEARN_META[0];
              const Icon = meta.icon;
              return (
                <LinkUpCard key={item.step} delay={idx * 0.08} ledPosition="top-right">
                  <TiltTeaserCard variant="learn" className="h-full">
                    <Link to={meta.to} data-cursor="link" className="block h-full">
                      <Card className="h-full space-y-4 p-6 pb-10 transition-colors hover:bg-[#1A1F27]">
                        <div className="flex items-center justify-between pr-4">
                          <span
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-[8px] border border-white/[0.08] bg-[#08090C] ${meta.accent}`}
                          >
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          <span
                            data-readout
                            className="font-mono text-[13px] text-[var(--text-muted)] tabular-nums"
                          >
                            {n(item.step)}
                          </span>
                        </div>
                        <h3 className="text-[var(--text-h3)] font-semibold text-[var(--text-primary)]">
                          {item.title}
                        </h3>
                        <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                          {item.body}
                        </p>
                      </Card>
                    </Link>
                  </TiltTeaserCard>
                </LinkUpCard>
              );
            })}
          </div>
        </section>

        {/* 4. FIND FAULTS LIKE A NOC ENGINEER */}
        <section className="py-14 md:py-20 grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-5">
            <h2 className="text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]">
              {t('faultTeaser.title')}
            </h2>
            <p className="max-w-[52ch] text-[16px] leading-[1.62] text-[var(--text-secondary)]">
              {t('faultTeaser.subtitle')}
            </p>
            <div className="pt-1">
              <Link
                to="/learn?tab=faults"
                data-cursor="link"
                className="ty-link inline-flex items-center gap-1.5 text-[15px] font-medium"
              >
                {t('faultTeaser.cta')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <LinkUpCard>
              <TiltTeaserCard
                variant="fault"
                faultState={
                  pickedFaultChoice === 'b'
                    ? 'ok'
                    : pickedFaultChoice === 'a'
                      ? 'warn'
                      : 'idle'
                }
              >
                <Card bordered className="p-6 sm:p-7 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pr-20">
                    <span
                      data-readout
                      className="inline-flex items-center gap-2 font-mono text-[13px] text-[#F87171] tabular-nums"
                    >
                      <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                      ONU Rx: {n('−36.4')}{'\u00A0'}dBm (LOS)
                    </span>
                    <span className="text-[13px] text-[var(--text-muted)]">
                      {t('faultTeaser.quickCheck')}
                    </span>
                  </div>
                  <p className="text-[16px] leading-[1.62] text-[var(--text-primary)]">
                    {t('faultTeaser.prompt')}
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      data-cursor="button"
                      onClick={() => setPickedFaultChoice('a')}
                      className={`rounded-[8px] px-4 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                        pickedFaultChoice === 'a'
                          ? 'border border-[#FBBF24]/40 bg-[#FBBF24]/14 text-[#FDE68A]'
                          : 'border border-white/[0.08] bg-[#1A1F27]/85 text-[var(--text-primary)] hover:bg-[#222833]'
                      }`}
                    >
                      {t('faultTeaser.choiceA')}
                    </button>
                    <button
                      type="button"
                      data-cursor="button"
                      onClick={() => setPickedFaultChoice('b')}
                      className={`rounded-[8px] px-4 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                        pickedFaultChoice === 'b'
                          ? 'border border-[#34D399]/40 bg-[#34D399]/14 text-[#A7F3D0]'
                          : 'border border-white/[0.08] bg-[#1A1F27]/85 text-[var(--text-primary)] hover:bg-[#222833]'
                      }`}
                    >
                      {t('faultTeaser.choiceB')}
                    </button>
                  </div>
                  {pickedFaultChoice && (
                    <p className="inline-flex items-center gap-2 text-[14px] text-[var(--text-secondary)]">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          pickedFaultChoice === 'b' ? 'text-[#34D399]' : 'text-[#FBBF24]'
                        }`}
                        aria-hidden="true"
                      />
                      {pickedFaultChoice === 'b'
                        ? t('faultTeaser.feedbackCorrect')
                        : t('faultTeaser.feedbackWrong')}
                    </p>
                  )}
                </Card>
              </TiltTeaserCard>
            </LinkUpCard>
          </div>
        </section>

        {/* 5. SEE IT LIKE A NOC */}
        <NocTerminalSection />

        {/* 6. BUILT FOR BANGLADESHI ISP WORKFLOWS */}
        <section ref={bdBannerRef} className="py-14 md:py-20">
          <LinkUpCard>
            <div className="flex flex-col gap-6 rounded-[12px] border border-white/[0.08] border-t-white/[0.15] bg-[#111419] px-7 py-9 sm:px-10 sm:py-10 md:flex-row md:items-center md:justify-between shadow-[var(--shadow-calm)]">
              <div className="space-y-2.5 max-w-[66ch]">
                <h2 className="text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]">
                  {t('bdBanner.title')}
                </h2>
                <p className="text-[16px] leading-[1.62] text-[var(--text-secondary)]">
                  {t('bdBanner.subtitle')}
                </p>
              </div>
              <Link
                to="/resources"
                data-cursor="link"
                className="ty-link inline-flex items-center gap-1.5 text-[15px] font-medium whitespace-nowrap shrink-0"
              >
                {t('bdBanner.cta')}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </LinkUpCard>
        </section>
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

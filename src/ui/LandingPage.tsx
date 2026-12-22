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
import { animateLinesReveal, animateScrambleOrFade } from '../anim/text';
import { DotGridCanvas } from '../anim/DotGridCanvas';
import { RingCursor } from '../anim/RingCursor';
import {
  getBrands,
  getCompatibilityRules,
  getDevices,
  getModules,
} from '../data/loader';
import { CATALOG_GROUPS, countDevicesByGroup } from '../data/categories';
import { useLocale } from '../lib/i18nFormat';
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
  triggerPing,
  useHomeAnim,
} from '../features/home/anim';

const LEARN_META = [
  { to: '/learn?tab=lessons&lesson=cables-connectors', icon: Cable, accent: 'text-[#22D3EE]' },
  { to: '/learn?tab=lessons&lesson=optics-sfp', icon: Cpu, accent: 'text-[#A78BFA]' },
  { to: '/learn?tab=lessons&lesson=pon-architecture', icon: Layers, accent: 'text-[#34D399]' },
] as const;

function LandingPageContent() {
  const { t, n } = useLocale('home');
  const { disableRichMotion } = useHomeAnim();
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
    () => devices.reduce((acc, d) => acc + d.ports.length, 0),
    [devices],
  );

  const [pickedFaultChoice, setPickedFaultChoice] = useState<'a' | 'b' | null>(null);

  const learnSteps = (t('learnSection.steps', { returnObjects: true }) as Array<{
    step: string;
    title: string;
    body: string;
  }>) || [];

  // Hero eyebrow scrambleText (or Bangla fade-up) + sub-text splitText lines
  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (eyebrowRef.current) {
      cleanups.push(
        animateScrambleOrFade(eyebrowRef.current, t('eyebrow'), {
          duration: 720,
          cursor: '░▒▓█',
          reduced,
        }),
      );
    }
    if (subRef.current) {
      cleanups.push(
        animateLinesReveal(subRef.current, {
          delay: 180,
          staggerMs: 65,
          reduced,
        }),
      );
    }
    return () => {
      for (const fn of cleanups) fn();
    };
  }, [reduced, t]);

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
      <RingCursor />
      <RackUnitNav />

      <main className="relative z-10 mx-auto max-w-[1440px] px-5 sm:px-6">
        {/* HERO with 21x11 Anime.js DotGridCanvas + createMotionPath fiber packet */}
        <section
          id="hero"
          onClick={handleHeroEmptyClick}
          className="relative overflow-hidden pt-10 pb-10 md:pt-16 md:pb-14"
        >
          {/* 21x11 Geometric Interactive Dot Grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-75"
            style={{
              WebkitMaskImage:
                'radial-gradient(ellipse 82% 76% at 62% 48%, black 22%, transparent 94%)',
              maskImage:
                'radial-gradient(ellipse 82% 76% at 62% 48%, black 22%, transparent 94%)',
            }}
          >
            <DotGridCanvas cols={21} rows={11} variant="hero" interactiveClick />
          </div>

          {/* Single subtle fiber SVG with traveling motion-path packet every ~5s */}
          {ambientEnabled && (
            <svg
              aria-hidden="true"
              viewBox="0 0 1200 180"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-x-0 bottom-6 -z-10 h-32 w-full opacity-55"
            >
              <path
                ref={heroFiberRef}
                d="M -20 130 C 260 150, 420 20, 740 70 C 960 104, 1080 32, 1220 56"
                fill="none"
                stroke="rgba(34,211,238,0.16)"
                strokeWidth="1.2"
              />
              <circle
                ref={heroPacketRef}
                cx="0"
                cy="0"
                r="4"
                fill="#67E8F9"
                style={{ filter: 'drop-shadow(0 0 8px rgba(34,211,238,0.95))' }}
              />
            </svg>
          )}

          <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="space-y-6 rounded-[20px] bg-[#0B0F17]/84 p-5 sm:p-6 backdrop-blur-[4px] lg:col-span-5">
              <p
                ref={eyebrowRef}
                className="ty-eyebrow min-h-[20px]"
              >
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
            className="mt-10 space-y-3 rounded-[14px] border-t border-white/[0.08] bg-[#0B0F17]/86 px-4 py-5 text-[15px] text-[var(--text-secondary)]"
          >
            <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              <SignalStat target={devices.length} label={t('stats.devices')} strength={0.92} delay={0} />
              <span className="hidden h-1 w-1 rounded-full bg-slate-500 sm:inline-block" aria-hidden="true" />
              <SignalStat target={totalPorts} label={t('stats.ports')} strength={0.96} delay={0.08} />
              <span className="hidden h-1 w-1 rounded-full bg-slate-500 sm:inline-block" aria-hidden="true" />
              <SignalStat target={modules.length} label={t('stats.modules')} strength={0.78} delay={0.16} />
              <span className="hidden h-1 w-1 rounded-full bg-slate-500 sm:inline-block" aria-hidden="true" />
              <SignalStat target={rules.length} label={t('stats.rules')} strength={0.85} delay={0.24} />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-t border-white/[0.06] pt-3">
              {(() => {
                const groupCounts = countDevicesByGroup(devices);
                return CATALOG_GROUPS.map((group) => (
                  <Link
                    key={group.id}
                    to={`/catalog?group=${group.id}`}
                    className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#111827]/85 px-3 py-1 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[#5EEAD4]/40 hover:text-[#5EEAD4]"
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
              <WordSplitReveal
                text={t('learnSection.title')}
                as="h2"
                className="text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]"
              />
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
                      <Card className="h-full space-y-4 p-6 pb-10 transition-colors hover:bg-[#172033]">
                        <div className="flex items-center justify-between pr-4">
                          <span
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#172033] ${meta.accent}`}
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
            <WordSplitReveal
              text={t('faultTeaser.title')}
              as="h2"
              className="text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]"
            />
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
            <LinkUpCard ledPosition="top-left">
              <TiltTeaserCard variant="fault">
                <Card className="p-6 sm:p-7 space-y-4">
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
                      className={`rounded-[12px] px-4 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                        pickedFaultChoice === 'a'
                          ? 'border border-[#FBBF24]/40 bg-[#FBBF24]/14 text-[#FDE68A]'
                          : 'bg-[#172033]/85 text-[var(--text-primary)] hover:bg-[#1E293B]'
                      }`}
                    >
                      {t('faultTeaser.choiceA')}
                    </button>
                    <button
                      type="button"
                      data-cursor="button"
                      onClick={() => setPickedFaultChoice('b')}
                      className={`rounded-[12px] px-4 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                        pickedFaultChoice === 'b'
                          ? 'border border-[#34D399]/40 bg-[#34D399]/14 text-[#A7F3D0]'
                          : 'bg-[#172033]/85 text-[var(--text-primary)] hover:bg-[#1E293B]'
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
            <div className="flex flex-col gap-6 rounded-[20px] bg-gradient-to-r from-[#111827]/92 via-[#111827]/88 to-[#172033]/86 px-7 py-10 sm:px-10 sm:py-12 md:flex-row md:items-center md:justify-between shadow-[var(--shadow-calm)]">
              <div className="space-y-2.5 max-w-[66ch]">
                <WordSplitReveal
                  text={t('bdBanner.title')}
                  as="h2"
                  className="text-[var(--text-h2)] leading-[var(--leading-h2)] font-semibold tracking-[var(--tracking-h2)] text-[var(--text-primary)]"
                />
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

import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowRight, Terminal } from 'lucide-react';
import { animate, onScroll, stagger, ANIME_EASES } from '../../../anim';
import { animateScrambleOrFade } from '../../../anim/text';
import { useTranslation } from 'react-i18next';
import { useHomeAnim } from './homeAnimContext';
import { LinkUpCard } from './LinkUpCard';
import { WordSplitReveal } from './WordSplitReveal';

interface NocTrace {
  id: string;
  label: string;
  prompt: string;
  command: string;
  tooltip: string;
  output: Array<{ text: string; status: 'ok' | 'warn' | 'fault' | 'info' }>;
}

const NOC_TRACES: NocTrace[] = [
  {
    id: 'olt-ddm',
    label: 'OLT CLI',
    prompt: 'OLT-POP-DHK#',
    command: 'show gpon onu-optical-transceiver-diagnosis interface gpon 0/1',
    tooltip: 'Reads real-time Tx/Rx optical power (dBm) and temperature from every ONU on PON 0/1.',
    output: [
      { text: 'ONU 0/1:1  V2801Q      Tx:+2.14 dBm  Rx:-17.42 dBm  Temp:41°C  [PASS]', status: 'ok' },
      { text: 'ONU 0/1:2  HG8310M     Tx:+1.98 dBm  Rx:-18.06 dBm  Temp:39°C  [PASS]', status: 'ok' },
      { text: 'ONU 0/1:3  ZXHN-F660   Tx:+2.05 dBm  Rx:-29.85 dBm  ALARM:LOW-RX [CHECK ODN]', status: 'warn' },
    ],
  },
  {
    id: 'mikrotik-sfp',
    label: 'RouterOS',
    prompt: '[admin@BNG-CORE] >',
    command: '/interface ethernet monitor sfp-sfpplus1',
    tooltip: 'Checks link state, negotiated 10G rate, wavelength, and SFP+ transceiver DDM levels.',
    output: [
      { text: 'name: sfp-sfpplus1   status: link-ok   auto-negotiation: done', status: 'ok' },
      { text: 'rate: 10Gbps   full-duplex: yes   sfp-module-present: yes', status: 'info' },
      { text: 'sfp-wavelength: 1310nm   sfp-tx-power: -1.4dBm   sfp-rx-power: -9.8dBm', status: 'ok' },
    ],
  },
  {
    id: 'mikrotik-ppp',
    label: 'PPPoE',
    prompt: '[admin@BNG-CORE] >',
    command: '/ppp active print',
    tooltip: 'Lists live subscriber PPPoE sessions with caller MAC address and assigned public IP.',
    output: [
      { text: '0 R name="dhk-sec4-1042"  service=pppoe  caller-id="E0:67:B3:9A:1C:04"  address=103.84.210.42', status: 'ok' },
      { text: '1 R name="utr-sec11-884"  service=pppoe  caller-id="74:9D:79:4B:22:D1"  address=103.84.211.19', status: 'ok' },
      { text: '2 R name="ban-rd11-319"   service=pppoe  caller-id="48:FD:8E:12:67:AA"  DOWN [AUTH FAIL]', status: 'fault' },
    ],
  },
];

/**
 * "See it like a NOC" interactive terminal driven by Anime.js:
 * - Command line resolves via scrambleText on enter / tab switch
 * - Output lines stagger in with LED strip color tweens
 */
export function NocTerminalSection() {
  const { t } = useTranslation('home');
  const { reducedMotion } = useHomeAnim();
  const sectionRef = useRef<HTMLElement>(null);
  const cmdRef = useRef<HTMLSpanElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const ledsRef = useRef<HTMLDivElement>(null);

  const [traceIdx, setTraceIdx] = useState(0);
  const [entered, setEntered] = useState(reducedMotion);
  const [showTip, setShowTip] = useState(false);

  const activeTrace = NOC_TRACES[traceIdx];

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || reducedMotion) {
      setEntered(true);
      return;
    }

    const obs = onScroll({
      target: section,
      enter: 'bottom-=18% top',
      repeat: false,
      onEnter: () => setEntered(true),
    });

    if (section.getBoundingClientRect().top < window.innerHeight * 0.9) {
      setEntered(true);
    }

    return () => {
      obs.revert();
    };
  }, [reducedMotion]);

  useEffect(() => {
    if (!entered) return;
    const cmdEl = cmdRef.current;
    const outEl = outputRef.current;
    const ledsEl = ledsRef.current;
    if (!cmdEl || !outEl || !ledsEl) return;

    const cleanupScramble = animateScrambleOrFade(cmdEl, activeTrace.command, {
      duration: 620,
      chars: '01abcdef/-:_>',
      cursor: '▒',
      reduced: reducedMotion,
    });

    const lines = outEl.querySelectorAll('[data-noc-line]');
    const leds = ledsEl.querySelectorAll('[data-noc-led]');

    const lineAnim = animate(lines, {
      opacity: [0, 1],
      translateX: reducedMotion ? [0, 0] : [-8, 0],
      duration: reducedMotion ? 160 : 320,
      delay: reducedMotion ? 0 : stagger(65, { start: 260 }),
      ease: ANIME_EASES.outExpo,
    });

    const ledAnim = animate(leds, {
      scale: reducedMotion ? [1, 1] : [0.5, 1.15, 1],
      opacity: [0.3, 1],
      duration: reducedMotion ? 160 : 340,
      delay: reducedMotion ? 0 : stagger(65, { start: 290 }),
      ease: ANIME_EASES.springSnap,
    });

    return () => {
      cleanupScramble();
      lineAnim.revert();
      ledAnim.revert();
    };
  }, [activeTrace, entered, reducedMotion]);

  return (
    <section
      id="noc-cli"
      ref={sectionRef}
      data-testid="noc-terminal-section"
      className="py-14 md:py-20 grid gap-10 lg:grid-cols-12 lg:items-center"
    >
      <LinkUpCard className="lg:col-span-7 lg:order-1 order-2" ledPosition="top-right">
        <div className="rounded-[16px] border border-white/[0.06] bg-[#111827]/72 p-5 sm:p-6 space-y-4 shadow-[var(--shadow-calm)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
              <Terminal className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
              <span>{t('terminal.previewLabel')}</span>
            </div>
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="NOC CLI platforms">
              {NOC_TRACES.map((trace, i) => {
                const active = traceIdx === i;
                return (
                  <button
                    key={trace.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    data-testid={`noc-tab-${trace.id}`}
                    onClick={() => setTraceIdx(i)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#22D3EE]/18 text-[#22D3EE] border border-[#22D3EE]/40'
                        : 'bg-[#172033]/70 text-slate-400 border border-white/[0.06] hover:text-slate-200'
                    }`}
                  >
                    {trace.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex gap-3 rounded-[12px] bg-[#0B0F17] p-4 border border-white/[0.05]">
            <div
              ref={ledsRef}
              aria-hidden="true"
              className="flex flex-col items-center justify-start gap-2.5 pt-7 shrink-0"
            >
              {activeTrace.output.map((line, i) => {
                const colorClass =
                  line.status === 'fault'
                    ? 'bg-[#F87171] shadow-[0_0_8px_rgba(248,113,113,0.85)]'
                    : line.status === 'warn'
                      ? 'bg-[#FBBF24] shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                      : 'bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.75)]';
                return (
                  <span
                    key={`${activeTrace.id}-led-${i}`}
                    data-noc-led
                    className={`h-2 w-2 rounded-full ${colorClass}`}
                  />
                );
              })}
            </div>

            <div className="min-w-0 flex-1 font-mono text-xs leading-[1.7] space-y-2 overflow-x-auto">
              <div
                className="relative inline-flex flex-wrap items-center gap-2 cursor-help"
                onMouseEnter={() => setShowTip(true)}
                onMouseLeave={() => setShowTip(false)}
                onFocus={() => setShowTip(true)}
                onBlur={() => setShowTip(false)}
                tabIndex={0}
              >
                <span className="text-[#34D399]">{activeTrace.prompt}</span>
                <span ref={cmdRef} className="text-[#22D3EE] break-all">
                  {activeTrace.command}
                </span>
                {showTip && (
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 w-64 rounded-[10px] border border-white/[0.12] bg-[#172033] px-3 py-2 font-sans text-[11px] leading-snug text-slate-200 shadow-[var(--shadow-calm)]"
                  >
                    {t(`terminal.tooltips.${activeTrace.id}`, {
                      defaultValue: activeTrace.tooltip,
                    })}
                  </span>
                )}
              </div>

              <div ref={outputRef} className="space-y-1 min-h-[66px]">
                {activeTrace.output.map((line, idx) => (
                  <div
                    key={`${activeTrace.id}-${idx}`}
                    data-noc-line
                    className={
                      line.status === 'fault'
                        ? 'text-[#F87171]'
                        : line.status === 'warn'
                          ? 'text-[#FBBF24]'
                          : line.status === 'ok'
                            ? 'text-[#34D399]'
                            : 'text-slate-300'
                    }
                  >
                    {line.text}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </LinkUpCard>

      <div className="space-y-4 lg:col-span-5 lg:pl-4 lg:order-2 order-1">
        <WordSplitReveal
          text={t('terminal.title')}
          as="h2"
          className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
        />
        <p className="max-w-[52ch] text-base leading-[1.6] text-slate-400">
          {t('terminal.subtitle')}
        </p>
        <div className="pt-1">
          <Link
            to="/device/mikrotik-ccr2004-1g-12s-2xs"
            data-cursor="link"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA]"
          >
            {t('terminal.cta')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

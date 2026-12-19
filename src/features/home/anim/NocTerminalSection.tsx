import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { ArrowRight, Terminal } from 'lucide-react';
import { CALM_EASE } from '../../../ui/motion';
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
 * "See it like a NOC" interactive terminal.
 * - Types the command only when entering viewport.
 * - Streams output lines with 60ms stagger.
 * - Vertical status LED strip reflects each line's state (green/amber/red).
 * - Cross-fading tabs (OLT CLI, RouterOS, PPPoE) + hover tooltip on command line.
 */
export function NocTerminalSection() {
  const { reducedMotion } = useHomeAnim();
  const sectionRef = useRef<HTMLElement>(null);
  const inView = useInView(sectionRef, { once: true, amount: 0.25 });

  const [traceIdx, setTraceIdx] = useState(0);
  const [typedCount, setTypedCount] = useState(0);
  const [visibleLines, setVisibleLines] = useState(0);
  const [showTip, setShowTip] = useState(false);

  const activeTrace = NOC_TRACES[traceIdx];

  useEffect(() => {
    if (!inView) return;

    if (reducedMotion) {
      setTypedCount(activeTrace.command.length);
      setVisibleLines(activeTrace.output.length);
      return;
    }

    setTypedCount(0);
    setVisibleLines(0);

    let lineTimer: number | null = null;
    const typeInterval = window.setInterval(() => {
      setTypedCount((prev) => {
        if (prev >= activeTrace.command.length) {
          window.clearInterval(typeInterval);
          // Start staggered output lines (60ms each)
          let shown = 0;
          lineTimer = window.setInterval(() => {
            shown += 1;
            setVisibleLines(shown);
            if (shown >= activeTrace.output.length && lineTimer) {
              window.clearInterval(lineTimer);
            }
          }, 60);
          return prev;
        }
        return prev + 2;
      });
    }, 16);

    return () => {
      window.clearInterval(typeInterval);
      if (lineTimer) window.clearInterval(lineTimer);
    };
  }, [activeTrace.command.length, activeTrace.output.length, inView, reducedMotion, traceIdx]);

  const displayedCmd = activeTrace.command.slice(0, typedCount);
  const typingDone = typedCount >= activeTrace.command.length;

  return (
    <section
      id="noc-cli"
      ref={sectionRef}
      data-testid="noc-terminal-section"
      className="py-14 md:py-20 grid gap-10 lg:grid-cols-12 lg:items-center"
    >
      <LinkUpCard className="lg:col-span-7 lg:order-1 order-2" ledPosition="top-right">
        <div className="rounded-[16px] border border-white/[0.06] bg-[#111827]/72 p-5 sm:p-6 space-y-4 shadow-[var(--shadow-calm)]">
          {/* Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-300">
              <Terminal className="h-4 w-4 text-[#22D3EE]" aria-hidden="true" />
              <span>CLI trace preview</span>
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

          {/* Terminal Window with Vertical Status LED Strip */}
          <div className="flex gap-3 rounded-[12px] bg-[#0B0F17] p-4 border border-white/[0.05]">
            {/* Vertical status LED strip */}
            <div
              aria-hidden="true"
              className="flex flex-col items-center justify-start gap-2 pt-7 shrink-0"
            >
              {activeTrace.output.map((line, i) => {
                const lit = i < visibleLines;
                const colorClass = !lit
                  ? 'bg-slate-700/60'
                  : line.status === 'fault'
                    ? 'bg-[#F87171] shadow-[0_0_8px_rgba(248,113,113,0.85)]'
                    : line.status === 'warn'
                      ? 'bg-[#FBBF24] shadow-[0_0_8px_rgba(251,191,36,0.85)]'
                      : 'bg-[#34D399] shadow-[0_0_8px_rgba(52,211,153,0.75)]';
                return (
                  <span
                    key={`${activeTrace.id}-led-${i}`}
                    className={`h-2 w-2 rounded-full transition-colors duration-200 ${colorClass}`}
                  />
                );
              })}
            </div>

            {/* Output content */}
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTrace.id}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: CALM_EASE }}
                className="min-w-0 flex-1 font-mono text-xs leading-[1.7] space-y-2 overflow-x-auto"
              >
                {/* Hoverable command line with tooltip */}
                <div
                  className="relative inline-flex flex-wrap items-center gap-2 cursor-help"
                  onMouseEnter={() => setShowTip(true)}
                  onMouseLeave={() => setShowTip(false)}
                  onFocus={() => setShowTip(true)}
                  onBlur={() => setShowTip(false)}
                  tabIndex={0}
                >
                  <span className="text-[#34D399]">{activeTrace.prompt}</span>
                  <span className="text-[#22D3EE] break-all">
                    {displayedCmd}
                    {!typingDone && (
                      <span className="ml-0.5 inline-block h-3.5 w-1.5 bg-[#22D3EE] align-middle" />
                    )}
                  </span>
                  {showTip && (
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute bottom-full left-0 z-20 mb-2 w-64 rounded-[10px] border border-white/[0.12] bg-[#172033] px-3 py-2 font-sans text-[11px] leading-snug text-slate-200 shadow-[var(--shadow-calm)]"
                    >
                      {activeTrace.tooltip}
                    </span>
                  )}
                </div>

                {/* Staggered output lines */}
                <div className="space-y-1 min-h-[66px]">
                  {activeTrace.output.slice(0, visibleLines).map((line, idx) => (
                    <motion.div
                      key={`${activeTrace.id}-${idx}`}
                      initial={reducedMotion ? false : { opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.2, ease: CALM_EASE }}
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
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </LinkUpCard>

      <div className="space-y-4 lg:col-span-5 lg:pl-4 lg:order-2 order-1">
        <WordSplitReveal
          text="See it like a NOC"
          as="h2"
          className="text-[28px] leading-[1.2] font-semibold tracking-tight text-slate-100"
        />
        <p className="max-w-[52ch] text-base leading-[1.6] text-slate-400">
          Match physical ports directly to real GPON OLT, MikroTik RouterOS, and PPPoE verification outputs. Hover any command for context.
        </p>
        <div className="pt-1">
          <Link
            to="/device/mikrotik-ccr2004-1g-12s-2xs"
            data-cursor="link"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#22D3EE] hover:text-[#38DFFA]"
          >
            Inspect CLI commands
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

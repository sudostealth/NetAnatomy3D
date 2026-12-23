import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { animate, ANIME_EASES, useMotionReduced } from '../../../anim';
import { TimelineBar } from './TimelineBar';

interface EncapStage {
  layer: number;
  side: 'sender' | 'wire' | 'receiver';
  code: string;
  headerLabel: string;
  color: string;
  noteEn: string;
  noteBn: string;
  headersActive: string[];
  hasTrailer: boolean;
}

const LAYER_COLORS: Record<number, string> = {
  7: '#FB7185',
  6: '#F472B6',
  5: '#F59E0B',
  4: '#A78BFA',
  3: '#34D399',
  2: '#22D3EE',
  1: '#38BDF8',
};

const PRESETS = {
  web: { text: 'GET /index.html HTTP/1.1', l4: 'TCP :443', l3: 'IPv4 TTL=64', l2: 'ETH + VLAN 202' },
  ping: { text: 'ICMP Echo Request (seq=1)', l4: 'ICMP type=8', l3: 'IPv4 → 8.8.8.8', l2: 'ETH MAC' },
  dns: { text: 'DNS Query A example.com', l4: 'UDP :53', l3: 'IPv4 → 10.0.0.53', l2: 'ETH MAC' },
} as const;

export function EncapsulationScene({ locale }: { locale: 'en' | 'bn' }) {
  const { t } = useTranslation('layers');
  const reducedMotion = useMotionReduced();
  const [preset, setPreset] = useState<keyof typeof PRESETS>('web');
  const [customMessage, setCustomMessage] = useState<string>(PRESETS.web.text);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const packetRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<HTMLDivElement>(null);

  const stages = useMemo<EncapStage[]>(() => {
    const p = PRESETS[preset];
    return [
      { layer: 7, side: 'sender', code: 'L7', headerLabel: 'HTTP / App', color: LAYER_COLORS[7], noteEn: 'Application creates user payload data.', noteBn: 'অ্যাপ্লিকেশন ইউজার পে-লোড তৈরি করে।', headersActive: ['L7'], hasTrailer: false },
      { layer: 6, side: 'sender', code: 'L6', headerLabel: 'TLS / UTF-8', color: LAYER_COLORS[6], noteEn: 'Encodes, compresses, and encrypts payload.', noteBn: 'ডেটা এনকোড, কম্প্রেস ও এনক্রিপ্ট করে।', headersActive: ['L6', 'L7'], hasTrailer: false },
      { layer: 5, side: 'sender', code: 'L5', headerLabel: 'Session ID', color: LAYER_COLORS[5], noteEn: 'Attaches dialog/session tracking context.', noteBn: 'ডায়ালগ বা সেশন কনটেক্সট যুক্ত করে।', headersActive: ['L5', 'L6', 'L7'], hasTrailer: false },
      { layer: 4, side: 'sender', code: 'L4', headerLabel: p.l4, color: LAYER_COLORS[4], noteEn: `Adds ${p.l4} header (ports, flags, sequence).`, noteBn: `${p.l4} হেডার (পোর্ট, ফ্ল্যাগ ও সিকোয়েন্স) যোগ করে।`, headersActive: ['L4', 'L5', 'L6', 'L7'], hasTrailer: false },
      { layer: 3, side: 'sender', code: 'L3', headerLabel: p.l3, color: LAYER_COLORS[3], noteEn: `Adds ${p.l3} header for routing.`, noteBn: `রাউটিংয়ের জন্য ${p.l3} হেডার যোগ করে।`, headersActive: ['L3', 'L4', 'L5', 'L6', 'L7'], hasTrailer: false },
      { layer: 2, side: 'sender', code: 'L2', headerLabel: p.l2, color: LAYER_COLORS[2], noteEn: `Adds ${p.l2} header + 4-byte FCS CRC trailer.`, noteBn: `${p.l2} হেডার ও ৪-বাইট FCS ট্রেইলার যোগ করে।`, headersActive: ['L2', 'L3', 'L4', 'L5', 'L6', 'L7'], hasTrailer: true },
      { layer: 1, side: 'wire', code: 'L1', headerLabel: '10110010 01001101', color: LAYER_COLORS[1], noteEn: 'Transmitted as light pulses (1490 nm) or copper voltage.', noteBn: 'আলোর পালস (১৪৯০ nm) বা ভোল্টেজ আকারে পাঠানো হচ্ছে।', headersActive: ['BITS'], hasTrailer: false },
      { layer: 2, side: 'receiver', code: 'L2', headerLabel: p.l2, color: LAYER_COLORS[2], noteEn: 'Checks FCS CRC-32; strips Ethernet/VLAN header.', noteBn: 'FCS চেকসাম মিলিয়ে ইথারনেট/VLAN হেডার খোলে।', headersActive: ['L2', 'L3', 'L4', 'L5', 'L6', 'L7'], hasTrailer: true },
      { layer: 3, side: 'receiver', code: 'L3', headerLabel: p.l3, color: LAYER_COLORS[3], noteEn: 'Matches destination IP; strips IPv4 header.', noteBn: 'গন্তব্য IP মিলিয়ে IPv4 হেডার খোলে।', headersActive: ['L3', 'L4', 'L5', 'L6', 'L7'], hasTrailer: false },
      { layer: 4, side: 'receiver', code: 'L4', headerLabel: p.l4, color: LAYER_COLORS[4], noteEn: 'Reorders stream and strips transport header.', noteBn: 'ক্রম সাজিয়ে ট্রান্সপোর্ট হেডার খোলে।', headersActive: ['L4', 'L5', 'L6', 'L7'], hasTrailer: false },
      { layer: 5, side: 'receiver', code: 'L5', headerLabel: 'Session ID', color: LAYER_COLORS[5], noteEn: 'Hands data into active app session dialog.', noteBn: 'সক্রিয় অ্যাপ সেশনে ডেটা পৌঁছে দেয়।', headersActive: ['L5', 'L6', 'L7'], hasTrailer: false },
      { layer: 6, side: 'receiver', code: 'L6', headerLabel: 'TLS / UTF-8', color: LAYER_COLORS[6], noteEn: 'Decrypts TLS, decompresses, decodes UTF-8.', noteBn: 'TLS ডিক্রিপ্ট, ডিকম্প্রেস ও UTF-8 ডিকোড করে।', headersActive: ['L6', 'L7'], hasTrailer: false },
      { layer: 7, side: 'receiver', code: 'L7', headerLabel: 'HTTP / App', color: LAYER_COLORS[7], noteEn: 'Application receives the original message intact.', noteBn: 'অ্যাপ্লিকেশন মূল মেসেজটি অক্ষত অবস্থায় গ্রহণ করে।', headersActive: ['L7'], hasTrailer: false },
    ];
  }, [preset]);

  const current = stages[step] ?? stages[0];

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const ms = Math.max(420, Math.round(1150 / speed));
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= stages.length - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, ms);
    return () => window.clearInterval(id);
  }, [playing, speed, reducedMotion, stages.length]);

  useEffect(() => {
    if (reducedMotion || !packetRef.current) return;
    const anim = animate(packetRef.current, {
      scale: [0.96, 1],
      opacity: [0.7, 1],
      translateY: current.side === 'sender' ? [-8, 0] : current.side === 'receiver' ? [8, 0] : [0, 0],
      duration: 320,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [step, current.side, reducedMotion]);

  useEffect(() => {
    if (reducedMotion || current.side !== 'wire' || !pulseRef.current) return;
    const anim = animate(pulseRef.current, {
      translateX: ['-10%', '110%'],
      duration: 900,
      loop: true,
      ease: 'linear',
    });
    return () => {
      anim.pause();
    };
  }, [current.side, reducedMotion]);

  const headerChipMeta = (key: string) => {
    const p = PRESETS[preset];
    switch (key) {
      case 'L2': return { label: `L2 · ${p.l2}`, color: LAYER_COLORS[2] };
      case 'L3': return { label: `L3 · ${p.l3}`, color: LAYER_COLORS[3] };
      case 'L4': return { label: `L4 · ${p.l4}`, color: LAYER_COLORS[4] };
      case 'L5': return { label: 'L5 · Session', color: LAYER_COLORS[5] };
      case 'L6': return { label: 'L6 · TLS/UTF-8', color: LAYER_COLORS[6] };
      case 'L7': return { label: 'L7 · App', color: LAYER_COLORS[7] };
      default: return { label: key, color: LAYER_COLORS[1] };
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-400">
            {t('encap.messageLabel')}
            <input
              type="text"
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              maxLength={48}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#0B0F17] px-3 py-2 text-sm text-slate-100 outline-none focus:border-[#22D3EE]"
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['web', 'ping', 'dns'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setPreset(k);
                setCustomMessage(PRESETS[k].text);
                setStep(0);
              }}
              className={`h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
                preset === k
                  ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]'
              }`}
            >
              {k === 'web' ? t('encap.presetWeb') : k === 'ping' ? t('encap.presetPing') : t('encap.presetDns')}
            </button>
          ))}
        </div>
      </div>

      {/* Main animated stage */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-white/10 bg-[#0B0F17]/75 p-4 md:grid-cols-[130px_1fr_130px]">
        {/* Sender column */}
        <div className="flex flex-col gap-1">
          <div className="mb-1 text-xs font-semibold text-slate-300">{t('encap.senderSide')}</div>
          {[7, 6, 5, 4, 3, 2, 1].map((ln) => {
            const active = current.side === 'sender' && current.layer === ln;
            const visited = current.side !== 'sender' || current.layer <= ln;
            return (
              <div
                key={`s-${ln}`}
                className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition-colors"
                style={{
                  borderColor: active ? LAYER_COLORS[ln] : 'rgba(255,255,255,0.08)',
                  backgroundColor: active ? `${LAYER_COLORS[ln]}24` : visited ? 'rgba(255,255,255,0.03)' : 'transparent',
                  color: active ? '#F8FAFC' : visited ? '#CBD5E1' : '#64748B',
                }}
              >
                <span className="font-mono font-semibold">L{ln}</span>
                <span>{active ? '●' : visited ? '↓' : ''}</span>
              </div>
            );
          })}
        </div>

        {/* Center active PDU packet view */}
        <div className="flex flex-col items-center justify-center gap-4 py-4">
          <div className="text-center">
            <div className="text-xs font-semibold" style={{ color: current.color }}>
              {current.side === 'sender'
                ? `${t('encap.wrapping')} · ${current.code}`
                : current.side === 'wire'
                  ? t('encap.wireSide')
                  : `${t('encap.peeling')} · ${current.code}`}
            </div>
            <p className="mt-1 text-sm text-slate-200">
              {locale === 'bn' ? current.noteBn : current.noteEn}
            </p>
          </div>

          <div ref={packetRef} className="w-full">
            {current.side === 'wire' ? (
              <div className="relative overflow-hidden rounded-xl border border-[#38BDF8]/40 bg-[#071521] px-4 py-6">
                <div
                  ref={pulseRef}
                  className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-[#38BDF8]/35 to-transparent"
                />
                <div className="relative z-10 flex flex-col items-center gap-2 font-mono text-xs text-[#7DD3FC]">
                  <div className="flex items-center gap-1 text-sm font-semibold tracking-widest">
                    {'10110010 01001101 11010110 00101101'}
                  </div>
                  <span className="text-xs font-sans text-slate-300">{t('encap.bitsNote')}</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#101828] p-4">
                {current.headersActive.map((hk) => {
                  const meta = headerChipMeta(hk);
                  return (
                    <span
                      key={hk}
                      className="rounded-md border px-2.5 py-2 font-mono text-xs font-semibold text-slate-100"
                      style={{
                        borderColor: `${meta.color}80`,
                        backgroundColor: `${meta.color}1E`,
                      }}
                    >
                      {meta.label}
                    </span>
                  );
                })}
                <span className="rounded-md border border-white/20 bg-white/[0.06] px-3 py-2 text-xs font-medium text-white">
                  {customMessage || PRESETS[preset].text}
                </span>
                {current.hasTrailer && (
                  <span className="rounded-md border border-[#22D3EE]/60 bg-[#22D3EE]/15 px-2.5 py-2 font-mono text-xs font-semibold text-[#67E8F9]">
                    {t('encap.fcsNote')}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Receiver column */}
        <div className="flex flex-col gap-1">
          <div className="mb-1 text-xs font-semibold text-slate-300">{t('encap.receiverSide')}</div>
          {[7, 6, 5, 4, 3, 2, 1].map((ln) => {
            const active = current.side === 'receiver' && current.layer === ln;
            const visited = current.side === 'receiver' && current.layer >= ln;
            return (
              <div
                key={`r-${ln}`}
                className="flex items-center justify-between rounded-md border px-2.5 py-1.5 text-xs transition-colors"
                style={{
                  borderColor: active ? LAYER_COLORS[ln] : 'rgba(255,255,255,0.08)',
                  backgroundColor: active ? `${LAYER_COLORS[ln]}24` : visited ? 'rgba(255,255,255,0.03)' : 'transparent',
                  color: active ? '#F8FAFC' : visited ? '#CBD5E1' : '#64748B',
                }}
              >
                <span className="font-mono font-semibold">L{ln}</span>
                <span>{active ? '●' : visited ? '↑' : ''}</span>
              </div>
            );
          })}
        </div>
      </div>

      <TimelineBar
        step={step}
        totalSteps={stages.length}
        playing={playing}
        speed={speed}
        reducedMotion={reducedMotion}
        onTogglePlay={() => {
          if (step >= stages.length - 1) setStep(0);
          setPlaying((p) => !p);
        }}
        onStep={() => {
          setPlaying(false);
          setStep((s) => (s + 1) % stages.length);
        }}
        onReset={() => {
          setPlaying(false);
          setStep(0);
        }}
        onScrub={(v) => {
          setPlaying(false);
          setStep(v);
        }}
        onSpeedChange={setSpeed}
      />
    </div>
  );
}

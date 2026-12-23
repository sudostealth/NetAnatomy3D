import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { animate, ANIME_EASES, useMotionReduced } from '../../../anim';
import type { LayerNumber } from '../../../data/layers/schema';

export function PerLayerScene({
  layer,
  locale,
}: {
  layer: LayerNumber;
  locale: 'en' | 'bn';
}) {
  const { t } = useTranslation('layers');
  const reducedMotion = useMotionReduced();
  const stageRef = useRef<HTMLDivElement>(null);

  // L1 state
  const [attenuationDb, setAttenuationDb] = useState(21.5);
  const [wavelength, setWavelength] = useState<'1490' | '1310' | '1550'>('1490');
  const oltTx = 3.0;
  const rxDbm = oltTx - attenuationDb;
  const l1Status = rxDbm <= -27 ? 'los' : rxDbm <= -24 ? 'margin' : 'healthy';

  // L2 state
  const [l2Mode, setL2Mode] = useState<'unicast' | 'flood'>('unicast');
  const [vlanTagged, setVlanTagged] = useState(true);

  // L3 state
  const [dstIp, setDstIp] = useState<'10.10.20.5' | '10.10.0.5' | '93.184.216.34'>('10.10.20.5');
  const [startTtl, setStartTtl] = useState(64);
  const matchedPrefix =
    dstIp === '10.10.20.5'
      ? { prefix: '10.10.20.0/24', nextHop: 'eth2 (Customer PoP)', reasonEn: 'Most specific /24 beats /16 and /0', reasonBn: 'সবচেয়ে নির্দিষ্ট /24 প্রিফিক্স /16 ও /0-এর আগে ম্যাচ হয়েছে' }
      : dstIp === '10.10.0.5'
        ? { prefix: '10.10.0.0/16', nextHop: 'eth1 (Core OSPF)', reasonEn: '/16 matches more bits than default /0', reasonBn: 'ডিফল্ট /0-এর চেয়ে /16 বেশি বিট ম্যাচ করেছে' }
        : { prefix: '0.0.0.0/0', nextHop: 'sfp1 (IIG Upstream BGP)', reasonEn: 'No specific route — falls back to default', reasonBn: 'নির্দিষ্ট রাউট নেই — ডিফল্ট রাউটে পাঠানো হচ্ছে' };

  // L4 state
  const [l4Mode, setL4Mode] = useState<'tcp' | 'udp'>('tcp');
  const [simulateLoss, setSimulateLoss] = useState(false);

  // L5-7 state
  const [flowMode, setFlowMode] = useState<'web' | 'pppoe'>('web');

  useEffect(() => {
    if (reducedMotion || !stageRef.current) return;
    const anim = animate(stageRef.current, {
      opacity: [0.7, 1],
      translateY: [6, 0],
      duration: 260,
      ease: ANIME_EASES.outExpo,
    });
    return () => {
      anim.pause();
    };
  }, [layer, l2Mode, dstIp, l4Mode, flowMode, reducedMotion]);

  return (
    <div ref={stageRef} className="rounded-xl border border-white/10 bg-[#0B0F17]/80 p-4">
      {layer === 1 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#38BDF8]">L1 · Optical / Electrical Signaling</div>
              <div className="mt-0.5 text-xs text-slate-400">
                Tx +{oltTx.toFixed(1)} dBm − {attenuationDb.toFixed(1)} dB = <span className="font-mono text-white">{rxDbm.toFixed(1)} dBm</span> ({t('sections.typicalBadge')})
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {(['1490', '1310', '1550'] as const).map((wl) => (
                <button
                  key={wl}
                  type="button"
                  onClick={() => setWavelength(wl)}
                  className={`h-7 cursor-pointer rounded-md border px-2.5 font-mono text-xs transition-colors ${
                    wavelength === wl
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#7DD3FC]'
                      : 'border-white/10 text-slate-400 hover:bg-white/5'
                  }`}
                >
                  {wl} nm
                </button>
              ))}
            </div>
          </div>

          {/* Fiber beam visual */}
          <div className="relative flex items-center justify-between rounded-lg border border-white/10 bg-[#07101C] px-5 py-6">
            <div className="z-10 text-center">
              <div className="font-mono text-xs font-semibold text-white">OLT Tx</div>
              <div className="font-mono text-xs text-[#38BDF8]">+{oltTx.toFixed(1)} dBm</div>
            </div>
            <div className="mx-4 flex-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(8, Math.min(100, ((rxDbm + 35) / 30) * 100))}%`,
                    backgroundColor:
                      l1Status === 'los' ? '#FB7185' : l1Status === 'margin' ? '#FBBF24' : '#38BDF8',
                  }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs">
                <span className="font-mono text-slate-400">{wavelength} nm · {t('layerScene.l1Wavelength')}</span>
                <span
                  className={
                    l1Status === 'los'
                      ? 'font-semibold text-[#FB7185]'
                      : l1Status === 'margin'
                        ? 'font-semibold text-[#FBBF24]'
                        : 'font-semibold text-[#34D399]'
                  }
                >
                  {l1Status === 'los'
                    ? `✕ ${t('layerScene.l1Los')}`
                    : l1Status === 'margin'
                      ? `▲ ${t('layerScene.l1Margin')}`
                      : `● ${t('layerScene.l1Healthy')}`}
                </span>
              </div>
            </div>
            <div className="z-10 text-center">
              <div className="font-mono text-xs font-semibold text-white">ONU Rx</div>
              <div
                className="font-mono text-xs font-semibold"
                style={{
                  color: l1Status === 'los' ? '#FB7185' : l1Status === 'margin' ? '#FBBF24' : '#34D399',
                }}
              >
                {rxDbm.toFixed(1)} dBm
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1.5 text-xs text-slate-300">
            <span className="flex justify-between">
              <span>{t('layerScene.l1Attenuation')}</span>
              <span className="font-mono tabular-nums text-white">{attenuationDb.toFixed(1)} dB</span>
            </span>
            <input
              type="range"
              min={8}
              max={34}
              step={0.5}
              value={attenuationDb}
              onChange={(e) => setAttenuationDb(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-[#38BDF8]"
            />
          </label>
        </div>
      )}

      {layer === 2 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#22D3EE]">L2 · MAC Learning & 802.1Q VLAN Tagging</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setL2Mode('unicast')}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  l2Mode === 'unicast' ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l2ModeUnicast')}
              </button>
              <button
                type="button"
                onClick={() => setL2Mode('flood')}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  l2Mode === 'flood' ? 'border-[#FBBF24] bg-[#FBBF24]/15 text-[#FBBF24]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l2ModeFlood')}
              </button>
              <button
                type="button"
                onClick={() => setVlanTagged((v) => !v)}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  vlanTagged ? 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l2VlanToggle')}: {vlanTagged ? '202' : 'Off'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_1fr]">
            <div className="rounded-lg border border-white/10 bg-[#0F1623] p-3 text-xs">
              <div className="font-semibold text-white">Ingress Port Gi0/1</div>
              <div className="mt-1 font-mono text-slate-400">Src MAC: AA:BB:CC:01</div>
              <div className="mt-1 font-mono text-[#22D3EE]">
                {vlanTagged ? '802.1Q TPID 0x8100 · VID 202' : 'Untagged Ethernet II'}
              </div>
            </div>
            <div className="flex flex-col items-center justify-center rounded-lg border border-[#22D3EE]/40 bg-[#22D3EE]/10 p-3 text-center text-xs">
              <span className="font-semibold text-[#67E8F9]">Switch CAM</span>
              <span className="mt-1 text-slate-300">
                {l2Mode === 'unicast' ? 'Hit → Gi0/4' : 'Miss → Flood'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {['Gi0/2', 'Gi0/3', 'Gi0/4', 'Gi0/5'].map((port) => {
                const hit = port === 'Gi0/4' || l2Mode === 'flood';
                return (
                  <div
                    key={port}
                    className={`rounded-md border px-2.5 py-2 font-mono ${
                      hit
                        ? l2Mode === 'flood'
                          ? 'border-[#FBBF24]/60 bg-[#FBBF24]/15 text-[#FDE68A]'
                          : 'border-[#34D399]/60 bg-[#34D399]/15 text-[#6EE7B7]'
                        : 'border-white/10 text-slate-500'
                    }`}
                  >
                    {port} {hit ? '→ TX' : '·'}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {layer === 3 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#34D399]">L3 · {t('layerScene.l3Match')} & TTL</div>
            <div className="flex items-center gap-1.5">
              {(['10.10.20.5', '10.10.0.5', '93.184.216.34'] as const).map((ip) => (
                <button
                  key={ip}
                  type="button"
                  onClick={() => setDstIp(ip)}
                  className={`h-7 cursor-pointer rounded-md border px-2 font-mono text-xs ${
                    dstIp === ip ? 'border-[#34D399] bg-[#34D399]/15 text-[#6EE7B7]' : 'border-white/10 text-slate-400'
                  }`}
                >
                  {ip}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              { p: '10.10.20.0/24', nh: 'eth2 (Customer PoP)' },
              { p: '10.10.0.0/16', nh: 'eth1 (Core OSPF)' },
              { p: '0.0.0.0/0', nh: 'sfp1 (IIG Upstream BGP)' },
            ].map((row) => {
              const active = matchedPrefix.prefix === row.p;
              return (
                <div
                  key={row.p}
                  className={`rounded-lg border p-3 text-xs ${
                    active ? 'border-[#34D399] bg-[#34D399]/15 text-white' : 'border-white/10 bg-[#0F1623] text-slate-400'
                  }`}
                >
                  <div className="font-mono font-semibold">{row.p}</div>
                  <div className="mt-1">{row.nh}</div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#0F1623] px-3 py-2.5 text-xs">
            <span className="text-slate-300">{locale === 'bn' ? matchedPrefix.reasonBn : matchedPrefix.reasonEn}</span>
            <label className="flex items-center gap-2 text-slate-300">
              <span>{t('layerScene.l3TtlStart')}</span>
              <input
                type="range"
                min={2}
                max={64}
                step={1}
                value={startTtl}
                onChange={(e) => setStartTtl(Number(e.target.value))}
                className="w-24 cursor-pointer accent-[#34D399]"
              />
              <span className="font-mono text-[#34D399]">
                {startTtl} → {startTtl - 1} → {Math.max(0, startTtl - 2)}
              </span>
            </label>
          </div>
        </div>
      )}

      {layer === 4 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#A78BFA]">L4 · TCP Reliability vs UDP Simplicity</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setL4Mode('tcp')}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  l4Mode === 'tcp' ? 'border-[#A78BFA] bg-[#A78BFA]/15 text-[#DDD6FE]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l4ModeTcp')}
              </button>
              <button
                type="button"
                onClick={() => setL4Mode('udp')}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  l4Mode === 'udp' ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#67E8F9]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l4ModeUdp')}
              </button>
              <button
                type="button"
                onClick={() => setSimulateLoss((v) => !v)}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  simulateLoss ? 'border-[#FB7185] bg-[#FB7185]/15 text-[#FDA4AF]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l4LossToggle')}: {simulateLoss ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-xs">
            {(l4Mode === 'tcp'
              ? [
                  { dir: 'Client → Server', label: 'SYN (seq=100)', color: '#A78BFA' },
                  { dir: 'Server → Client', label: 'SYN-ACK (seq=500, ack=101)', color: '#34D399' },
                  { dir: 'Client → Server', label: 'ACK (ack=501) · Connected', color: '#22D3EE' },
                  ...(simulateLoss
                    ? [
                        { dir: 'Client → Server', label: 'SEG seq=101 (dropped!)', color: '#FB7185' },
                        { dir: 'Client → Server', label: 'RETRANSMIT seq=101 → ACK 1461', color: '#FBBF24' },
                      ]
                    : [{ dir: 'Client → Server', label: 'DATA seq=101 → ACK 1461', color: '#34D399' }]),
                ]
              : [
                  { dir: 'Client → Server', label: 'UDP Datagram :53 (no handshake)', color: '#22D3EE' },
                  simulateLoss
                    ? { dir: 'Network', label: 'Datagram dropped — UDP does NOT retransmit', color: '#FB7185' }
                    : { dir: 'Server → Client', label: 'UDP Reply :53 (low overhead)', color: '#34D399' },
                ]
            ).map((row, i) => (
              <div
                key={`${row.label}-${i}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#0F1623] px-3 py-2"
              >
                <span className="font-mono text-slate-400">{row.dir}</span>
                <span className="font-mono font-semibold" style={{ color: row.color }}>
                  {row.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {layer >= 5 && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-[#FB7185]">L5–L7 · Application Exchange</div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFlowMode('web')}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  flowMode === 'web' ? 'border-[#FB7185] bg-[#FB7185]/15 text-[#FDA4AF]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l57Web')}
              </button>
              <button
                type="button"
                onClick={() => setFlowMode('pppoe')}
                className={`h-7 cursor-pointer rounded-md border px-2.5 text-xs ${
                  flowMode === 'pppoe' ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#FDE68A]' : 'border-white/10 text-slate-400'
                }`}
              >
                {t('layerScene.l57Pppoe')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(flowMode === 'web'
              ? [
                  { l: 'L7 · DNS', detail: 'example.com → 93.184.216.34 (UDP 53)', c: '#FB7185' },
                  { l: 'L4 · TCP', detail: 'SYN → SYN-ACK → ACK (:443)', c: '#A78BFA' },
                  { l: 'L6 · TLS 1.3', detail: 'Verify X.509 cert & negotiate AES key', c: '#F472B6' },
                  { l: 'L7 · HTTP/2', detail: 'GET / → 200 OK (compressed HTML)', c: '#34D399' },
                ]
              : [
                  { l: 'L2 · Discovery', detail: 'PADI → PADO → PADR → PADS (Session ID)', c: '#22D3EE' },
                  { l: 'L5 · Dialog', detail: 'LCP keepalive & session lifecycle', c: '#F59E0B' },
                  { l: 'L7 · RADIUS', detail: 'Access-Request → Access-Accept', c: '#FB7185' },
                  { l: 'L3 · IPCP', detail: 'Assigns IP 100.64.10.25 + DNS', c: '#34D399' },
                ]
            ).map((step) => (
              <div key={step.l} className="rounded-lg border border-white/10 bg-[#0F1623] p-3 text-xs">
                <div className="font-mono font-semibold" style={{ color: step.c }}>
                  {step.l}
                </div>
                <div className="mt-1 text-slate-300">{step.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

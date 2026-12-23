import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export function PonLayersScene({ locale }: { locale: 'en' | 'bn' }) {
  const { t } = useTranslation('layers');
  const [tech, setTech] = useState<'gpon' | 'epon'>('gpon');

  const rows =
    tech === 'gpon'
      ? [
          {
            layer: 'L7 / Mgmt',
            color: '#FB7185',
            name: 'OMCI (ITU-T G.988)',
            descEn: 'Configures ONU VLANs, Wi-Fi, PPPoE, and reads DDM alarms remotely over the PON fiber.',
            descBn: 'PON ফাইবারের মাধ্যমে দূর থেকে ONU VLAN, Wi-Fi, PPPoE ও DDM অ্যালার্ম কনফিগার করে।',
          },
          {
            layer: 'L2 · TC / GEM',
            color: '#22D3EE',
            name: 'T-CONT · GEM Port · DBA',
            descEn: 'Encapsulates Ethernet/VLAN frames in GEM headers; DBA shares 1.244 Gbps upstream across ONUs.',
            descBn: 'ইথারনেট/VLAN ফ্রেমকে GEM হেডারে মোড়ায়; DBA সব ONU-এর মধ্যে ১.২৪৪ Gbps আপস্ট্রিম ভাগ করে।',
          },
          {
            layer: 'L2 · State',
            color: '#34D399',
            name: 'PLOAM Ranging (O1 → O5)',
            descEn: 'Serial number auth, distance ranging (up to 20 km logical), and encryption key exchange.',
            descBn: 'সিরিয়াল নম্বর যাচাই, দূরত্ব রেঞ্জিং (২০ কিমি পর্যন্ত) ও এনক্রিপশন কি বিনিময়।',
          },
          {
            layer: 'L1 · PMD Optics',
            color: '#38BDF8',
            name: '1490 nm DS / 1310 nm US · Class B+/C+',
            descEn: '2.488G down / 1.244G up through passive PLC splitter (SC/APC 8° polish).',
            descBn: 'প্যাসিভ PLC স্প্লিটার দিয়ে ২.৪৮৮G ডাউন ও ১.২৪৪G আপ (SC/APC ৮° পলিশ)।',
          },
        ]
      : [
          {
            layer: 'L7 / Mgmt',
            color: '#FB7185',
            name: 'OAM (IEEE 802.3ah)',
            descEn: 'Manages ONU loopback, optical diagnostics, VLAN rules, and dying-gasp alarms.',
            descBn: 'ONU লুপব্যাক, অপটিক্যাল মান, VLAN রুল ও ডাইয়িং-গ্যাস্প অ্যালার্ম নিয়ন্ত্রণ করে।',
          },
          {
            layer: 'L2 · LLID Framing',
            color: '#22D3EE',
            name: 'Logical Link ID (LLID)',
            descEn: 'Tags every Ethernet frame preamble with a 16-bit LLID separating each customer ONU.',
            descBn: 'প্রতিটি গ্রাহক ONU আলাদা করতে ইথারনেট ফ্রেমে ১৬-বিট LLID যুক্ত করে।',
          },
          {
            layer: 'L2 · MPCP',
            color: '#34D399',
            name: 'MPCP Discovery (GATE / REPORT)',
            descEn: 'Registers ONUs by MAC/LOID and assigns time slots for collision-free bursts.',
            descBn: 'MAC/LOID দিয়ে ONU রেজিস্টার করে ও কলিশনমুক্ত টাইম-স্লট বরাদ্দ দেয়।',
          },
          {
            layer: 'L1 · PMD Optics',
            color: '#38BDF8',
            name: '1490 nm DS / 1310 nm US · PX20+/++',
            descEn: 'Symmetric 1.25 Gbps burst-mode optical signaling over single-mode fiber.',
            descBn: 'সিঙ্গেল-মোড ফাইবারে সিমেট্রিক ১.২৫ Gbps অপটিক্যাল সিগন্যালিং।',
          },
        ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-white">{t('pon.heading')}</h3>
          <p className="mt-1 text-xs text-slate-400">{t('pon.sub')}</p>
        </div>
        <div className="flex gap-1.5">
          {(['gpon', 'epon'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setTech(mode)}
              className={`h-8 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors ${
                tech === mode
                  ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                  : 'border-white/10 text-slate-300 hover:bg-white/5'
              }`}
            >
              {t(`pon.${mode}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {rows.map((r) => (
          <div
            key={r.name}
            className="flex flex-col gap-1 rounded-xl border border-white/10 bg-[#0B0F17]/80 p-3 sm:flex-row sm:items-center sm:gap-4"
          >
            <div className="w-28 shrink-0 font-mono text-xs font-semibold" style={{ color: r.color }}>
              {r.layer}
            </div>
            <div className="flex-1">
              <div className="text-sm font-semibold text-white">{r.name}</div>
              <p className="mt-0.5 text-xs text-slate-300">{locale === 'bn' ? r.descBn : r.descEn}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Optical power budget bar */}
      <div className="rounded-xl border border-white/10 bg-[#0F1623] p-4">
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="font-semibold text-white">{t('pon.budgetLabel')}</span>
          <span className="text-slate-400">{t('sections.typicalBadge')}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 text-xs font-mono">
          <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-center">
            <div className="text-slate-400">{t('pon.tx')}</div>
            <div className="mt-0.5 text-sm font-semibold text-[#38BDF8]">+3.0 dBm</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-center">
            <div className="text-slate-400">{t('pon.splitter')}</div>
            <div className="mt-0.5 text-sm font-semibold text-[#FBBF24]">−17.1 dB</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-center">
            <div className="text-slate-400">{t('pon.fiber')}</div>
            <div className="mt-0.5 text-sm font-semibold text-[#FBBF24]">−4.4 dB</div>
          </div>
          <div className="rounded-lg border border-[#34D399]/50 bg-[#34D399]/10 p-2.5 text-center">
            <div className="text-slate-300">{t('pon.rx')}</div>
            <div className="mt-0.5 text-sm font-semibold text-[#34D399]">−18.5 dBm</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#0B0F17] p-2.5 text-center">
            <div className="text-slate-400">{t('pon.sensitivity')}</div>
            <div className="mt-0.5 text-sm font-semibold text-slate-200">−27.0 dBm</div>
          </div>
        </div>
      </div>
    </div>
  );
}

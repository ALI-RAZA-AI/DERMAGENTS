import React, { useState } from 'react';
import { LuArrowUpRight } from 'react-icons/lu';
import { AnimatedValue, cx } from '../components/ui';
import { useApi } from '../lib/hooks';
import { scrollToId } from './store';
import { Plexus } from './three/Plexus';

/** Hotspots on the before/after face (percent of the photo) linked to the metric rows. */
const SPOTS = [
  { id: 'A', l: '33%', t: '21%' },
  { id: 'B', l: '30%', t: '47%' },
  { id: 'C', l: '68%', t: '45%' },
];
const LEGEND = [
  { img: '/img/acne-split-sm.jpg', label: 'Scan', to: 'scan' },
  { img: '/img/line-art-sm.jpg', label: 'Agents', to: 'agents' },
  { img: '/img/face-anatomy-sm.jpg', label: 'Patients', to: 'patients' },
  { img: '/img/injection-portrait-sm.jpg', label: 'Care', to: 'clinic' },
];

export function Hero() {
  const { data } = useApi<any>('/api/analytics');
  const tm = data?.model?.test_metrics;
  const cov = data?.model?.conformal?.test_empirical_coverage;
  const [sel, setSel] = useState('B');
  const rows = [
    { id: 'A', name: 'Accuracy', note: 'held-out', v: tm ? (tm.accuracy * 100).toFixed(1) : '—', unit: '%', bar: tm?.accuracy },
    { id: 'B', name: 'Coverage', note: '90% target', v: cov ? (cov * 100).toFixed(1) : '—', unit: '%', bar: cov },
    { id: 'C', name: 'ROC-AUC', note: 'macro', v: tm ? tm.roc_auc_ovr_macro_eligible.toFixed(2) : '—', unit: '', bar: tm?.roc_auc_ovr_macro_eligible },
  ];
  return (
    <section id="top" className="px-3 md:px-4 pt-3 md:pt-4">
      <div className="relative mx-auto max-w-[1400px] h-[760px] md:h-[min(780px,calc(100svh-32px))] min-h-[600px] rounded-[28px] md:rounded-[36px] overflow-hidden bg-[radial-gradient(ellipse_at_30%_40%,#a39d94,#867f76_70%)]">
        <Plexus className="absolute inset-0 pointer-events-none mix-blend-screen" count={70} color={0xffffff} linkDist={1.05} opacity={0.32} />

        {/* before / after photo with the scan line on the split */}
        <div className="absolute bottom-0 h-[56%] md:h-full aspect-[736/1104] left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-[19%] [mask-image:linear-gradient(to_right,transparent,black_14%,black_86%,transparent)]">
          <img src="/img/acne-split.jpg" alt="Face with acne on one side and clear skin on the other" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-y-0 left-[50.4%] w-px bg-white/70" />
          <div className="absolute left-[50.4%] -translate-x-1/2 w-[3px] h-24 rounded-full bg-gradient-to-b from-transparent via-[#D7F56B] to-transparent shadow-[0_0_18px_4px_rgba(215,245,107,0.55)] [animation:splitscan_4.5s_ease-in-out_infinite]" />
          <span className="absolute top-[15%] left-[50.4%] -translate-x-[calc(100%+10px)] rounded-full bg-black/35 backdrop-blur px-2.5 py-1 text-[10.5px] font-medium text-white">Before</span>
          <span className="absolute top-[15%] left-[50.4%] translate-x-[10px] rounded-full bg-white/80 backdrop-blur px-2.5 py-1 text-[10.5px] font-medium text-[#111113]">After</span>
          {SPOTS.map((sp) => (
            <button key={sp.id} type="button" onClick={() => setSel(sp.id)} aria-label={`Show ${rows.find((r) => r.id === sp.id)?.name}`}
              className={cx('absolute hidden md:grid place-items-center size-8 -translate-x-1/2 -translate-y-1/2 rounded-full text-[11px] font-semibold transition-all duration-300',
                sel === sp.id ? 'bg-[#111113] text-white scale-110 ring-[6px] ring-white/40' : 'bg-white/90 text-[#111113] hover:scale-110')}
              style={{ left: sp.l, top: sp.t }}>
              {sel === sp.id && <span className="absolute inset-0 rounded-full bg-white/50 animate-ping-soft" />}{sp.id}
            </button>
          ))}
        </div>

        {/* copy */}
        <div className="absolute left-5 md:left-12 xl:left-16 top-20 md:top-36 max-w-[420px] animate-fade-up">
          <h1 className="text-[34px] md:text-[44px] leading-[1.02] tracking-[-0.045em] font-semibold text-[#111113]">Skin, read by<br />five AI agents</h1>
          <p className="mt-5 text-[13px] leading-relaxed text-[#1E1F22] max-w-[290px]">Agents that see, reason, check each other and agree on one answer.</p>
          <button type="button" onClick={() => scrollToId('scan')} className="mt-7 inline-flex items-center gap-2.5 h-10 pl-4 pr-1.5 rounded-full bg-[#111113] text-white text-[12.5px] font-medium hover:bg-black">
            Run a scan<span className="grid place-items-center size-7 rounded-full bg-white text-[#111113]"><LuArrowUpRight className="size-3.5" /></span>
          </button>
        </div>

        {/* metric card */}
        <div className="absolute right-4 md:right-10 top-[58%] md:top-1/2 -translate-y-1/2 w-[248px] rounded-[22px] bg-white/75 backdrop-blur-xl p-1.5 shadow-[0_20px_60px_-30px_rgba(0,0,0,0.45)] hidden sm:block">
          {rows.map((r) => {
            const on = sel === r.id;
            return (
              <button key={r.id} type="button" onClick={() => setSel(r.id)} aria-pressed={on}
                className={cx('w-full text-left rounded-[17px] px-3 transition-all duration-500', on ? 'bg-white py-3 shadow-[0_2px_10px_-4px_rgba(0,0,0,0.15)]' : 'py-2.5 hover:bg-white/60')}>
                <div className="flex items-center gap-2.5 text-[11.5px] text-[#111113]">
                  <span className={cx('grid place-items-center size-6 rounded-full text-[10px] font-semibold', on ? 'bg-[#111113] text-white' : 'border border-black/15')}>{r.id}</span>
                  <span className="font-medium">{r.name}</span>
                  <span className="ml-auto text-[10px] text-[#74767C]">{r.note}</span>
                  {!on && <span className="tabular-nums font-medium w-10 text-right">{r.v}{r.unit}</span>}
                </div>
                <div className={cx('grid transition-all duration-500', on ? 'grid-rows-[1fr] opacity-100 mt-2' : 'grid-rows-[0fr] opacity-0')}>
                  <div className="overflow-hidden">
                    <div className="text-[34px] leading-none font-medium tracking-[-0.04em] tabular-nums text-[#111113]">{on ? <AnimatedValue value={r.v} /> : r.v}<span className="text-[14px] text-[#74767C] ml-0.5">{r.unit}</span></div>
                    <div className="mt-3 h-1.5 rounded-full bg-black/10 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-[#111113] via-[#3CCB6B] to-[#D7F56B] transition-[width] duration-700" style={{ width: `${Math.round((r.bar || 0) * 100)}%` }} /></div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* legend pill */}
        <div className="absolute left-4 md:left-12 xl:left-16 bottom-5 md:bottom-7 flex items-center gap-1 rounded-full bg-white/60 backdrop-blur-xl p-1 pr-2 max-w-[calc(100%-2rem)] overflow-x-auto scrollbar-thin">
          {LEGEND.map((l) => (
            <button key={l.label} type="button" onClick={() => scrollToId(l.to)} className="flex items-center gap-1.5 shrink-0 rounded-full pr-2.5 hover:bg-white/70 transition-colors">
              <img src={l.img} alt="" className="size-7 rounded-full object-cover" /><span className="text-[11px] font-medium text-[#111113]">{l.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

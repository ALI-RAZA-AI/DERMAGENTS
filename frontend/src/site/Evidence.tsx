import React from 'react';
import { LuCheck, LuMinus } from 'react-icons/lu';
import { cx } from '../components/ui';
import { ReasoningPanel } from './Reasoning';
import { Block } from './Shell';
import { useCase } from './store';

const SOURCES = [
  { k: 'classifier', title: 'Classifier', sub: 'AI Diagnostic' },
  { k: 'symptoms', title: 'Symptoms', sub: 'Knowledge graph' },
  { k: 'self_consistency', title: 'Self-check', sub: '7 views' },
  { k: 'examples', title: 'Examples', sub: 'k-shot' },
] as const;
const level = (v?: number) => (v == null ? '—' : v >= 0.6 ? 'Strong' : v >= 0.3 ? 'Partial' : 'Weak');

function LevelCard({ title, sub, v, delay }: { title: string; sub: string; v?: number; delay: number }) {
  const pct = v == null ? 0 : Math.max(4, Math.round(v * 100));
  return (
    <div className="relative tile overflow-hidden h-[280px] md:h-[340px] p-4 flex flex-col">
      <div className="relative z-10 flex items-start justify-between"><div><div className="text-[13px] font-medium">{title}</div><div className="text-[11px] text-ink-500">{sub}</div></div></div>
      {/* fill */}
      <div className="absolute inset-x-0 bottom-0 green-fill transition-[height] duration-[1200ms] ease-[cubic-bezier(.2,.7,.2,1)]" style={{ height: `${pct}%`, transitionDelay: `${delay}ms` }}>
        <svg className="absolute -top-3 left-0 w-full h-4" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden><path d="M0 6 Q 25 0 50 5 T 100 4 V10 H0Z" fill="#D7F56B" /></svg>
      </div>
      {/* scale */}
      <div className="absolute right-4 top-14 bottom-16 w-3 flex flex-col justify-between" aria-hidden>
        {Array.from({ length: 11 }, (_, i) => <span key={i} className={cx('h-px', i % 5 === 0 ? 'w-3 bg-ink-900/50' : 'w-2 ml-1 bg-ink-900/25')} />)}
        {v != null && <span className="absolute -left-1 size-4 rounded-full bg-[#111113] ring-4 ring-white/70 transition-[bottom] duration-[1200ms]" style={{ bottom: `calc(${pct}% - 8px)`, transitionDelay: `${delay}ms` }} />}
      </div>
      <div className="relative z-10 mt-auto flex items-end justify-between">
        <div className={cx('text-[40px] md:text-[46px] leading-none font-medium tracking-[-0.05em] tabular-nums', pct >= 22 ? 'text-[#111113]' : 'text-ink-900')}>{v == null ? <span className="text-[12.5px] font-normal tracking-normal text-ink-400">No signal yet</span> : v.toFixed(2)}</div>
        {v != null && <div className={cx('text-[11px] pb-1', pct >= 12 ? 'text-[#3A3B40]' : 'text-ink-500')}>{level(v)}</div>}
      </div>
    </div>
  );
}

export function Evidence() {
  const kase = useCase();
  const tot = kase?.reasoning?.tree_of_thought;
  const best = tot?.branches?.find((b: any) => b.selected) || tot?.branches?.[0];
  const ev = best?.evidence || {};
  return (
    <Block id="evidence" tag="Multi-signal reasoning" grey="Many signals." dark="One diagnosis." aside="Each source is scored on its own. The tree of thought weighs them and keeps the strongest path.">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {SOURCES.map((s, i) => <LevelCard key={s.k} title={s.title} sub={s.sub} v={ev[s.k]} delay={i * 120} />)}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-full bg-gradient-to-r from-[#EEFBD0] via-[#DDF6DA] to-[#BEEFC6] dark:from-brand-100 dark:via-brand-50 dark:to-brand-100 h-12 pl-5 pr-1.5 text-[12.5px] text-[#111113] dark:text-ink-900">
        <span className="truncate">{best ? <>Tree of thought keeps <b className="font-semibold">{best.diagnosis}</b> · score {best.score.toFixed(2)}{kase?.review?.provisional ? ' · provisional' : ''}</> : 'Run a scan to fill the evidence.'}</span>
        <span className={cx('grid place-items-center size-9 rounded-full shrink-0', best ? 'bg-[#111113] text-white' : 'bg-white/70 text-ink-400')}>{best ? <LuCheck className="size-4" /> : <LuMinus className="size-4" />}</span>
      </div>
      {kase?.reasoning && <div className="mt-6"><ReasoningPanel r={kase.reasoning} /></div>}
    </Block>
  );
}

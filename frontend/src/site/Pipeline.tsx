import React, { useState } from 'react';
import { LuMinus, LuPlus } from 'react-icons/lu';
import { cx } from '../components/ui';
import { Block } from './Shell';

const STEPS = [
  { n: '01', t: 'See', img: '/img/injection-portrait.jpg', pos: '50% 33%', line: 'The AI agent classifies the photo and re-checks it in 7 views.', stat: '7 views' },
  { n: '02', t: 'Reason', img: '/img/line-art.jpg', pos: '50% 36%', line: 'The dermatologist agent explores each diagnosis as a tree of thought.', stat: '4 signals' },
  { n: '03', t: 'Verify', img: '/img/skin-layers-3d.jpg', pos: '50% 52%', line: 'Knowledge graph, clinician and follow-up feed back before care is planned.', stat: '3 checks' },
];

/** Template accordion: one panel open, the others collapsed to their number. */
export function Pipeline() {
  const [open, setOpen] = useState(0);
  return (
    <Block id="pipeline" tag="Pipeline" grey="Every answer" dark="is checked three times." aside="See, reason, verify. Each step belongs to a different agent.">
      <div className="flex flex-col md:flex-row gap-3 md:h-[460px]">
        {STEPS.map((s, i) => {
          const on = open === i;
          return (
            <div key={s.n} onMouseEnter={() => setOpen(i)} className={cx('relative tile overflow-hidden transition-all duration-700 ease-[cubic-bezier(.2,.7,.2,1)] cursor-pointer', on ? 'md:flex-[5] h-[340px] md:h-auto' : 'md:flex-[1] h-[84px] md:h-auto')}
              onClick={() => setOpen(i)} role="button" tabIndex={0} aria-expanded={on} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpen(i)}>
              <img src={s.img} alt="" style={{ objectPosition: s.pos }} className={cx('absolute inset-0 size-full object-cover transition-all duration-700', on ? 'opacity-100 scale-100' : 'opacity-0 scale-105')} />
              <div className={cx('absolute inset-0 transition-opacity duration-700', on ? 'bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-100' : 'opacity-0')} />
              <div className="relative h-full p-4 md:p-5 flex flex-col">
                <div className="flex items-center justify-between">
                  <span className={cx('text-[12.5px] font-medium', on && 'text-white')}>{s.t}</span>
                  <span className={cx('grid place-items-center size-6 rounded-full', on ? 'bg-white text-[#111113]' : 'bg-surface text-ink-700')}>{on ? <LuMinus className="size-3" /> : <LuPlus className="size-3" />}</span>
                </div>
                <div className="mt-auto flex items-end justify-between gap-4">
                  <span className={cx('text-[44px] md:text-[56px] leading-none font-light tracking-[-0.05em] tabular-nums', on ? 'text-white' : 'text-ink-400')}>{s.n}</span>
                  {on && <div className="text-right text-white animate-fade-up max-w-[280px]"><div className="text-[20px] font-medium tracking-[-0.03em]">{s.stat}</div><div className="text-[11.5px] text-white/75 leading-snug">{s.line}</div></div>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Block>
  );
}

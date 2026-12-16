import React, { useEffect, useRef, useState } from 'react';
import { LuArrowUpRight } from 'react-icons/lu';
import { DevName, LINKS, LogoMark, APP_NAME, APP_TAGLINE } from './Shell';
import { scrollToId } from './store';
import { CellWire } from './three/CellWire';

const WORDS = 'Skin no single model can explain? Five agents agree first.'.split(' ');

/** Dark closing card: words light up with scroll, glowing 3D cell, footer inside. */
export function Closing() {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    const on = () => {
      const el = ref.current; if (!el) return;
      const r = el.getBoundingClientRect(), vh = window.innerHeight;
      setP(Math.max(0, Math.min(1, (vh - r.top) / (vh * 0.9))));
    };
    on(); window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on);
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);
  const lit = Math.round(p * WORDS.length * 1.15);
  return (
    <section className="px-3 md:px-4 mt-3 md:mt-4 pb-3 md:pb-4">
      <div ref={ref} className="relative mx-auto max-w-[1400px] rounded-[28px] md:rounded-[36px] bg-[#0B0C0E] text-white overflow-hidden min-h-[620px] md:min-h-[720px] flex flex-col">
        <div className="absolute inset-0 transition-opacity duration-700" style={{ opacity: 0.25 + p * 0.75, background: 'radial-gradient(50% 45% at 50% 58%, rgba(60,203,107,0.28), transparent 70%)' }} />
        <h2 className="relative z-10 mx-auto mt-14 md:mt-20 max-w-[760px] px-6 text-center text-[24px] md:text-[34px] leading-[1.15] tracking-[-0.035em] font-medium">
          {WORDS.map((w, i) => <span key={i} className="word" style={{ color: i < lit ? (i >= 6 ? '#D7F56B' : '#FFFFFF') : 'rgba(255,255,255,0.28)' }}>{w} </span>)}
        </h2>
        <CellWire className="relative z-0 flex-1 min-h-[300px] -my-6" progress={p} />
        <div className="relative z-10 flex justify-center gap-2 -mt-2 mb-10">
          <button type="button" onClick={() => scrollToId('scan')} className="inline-flex items-center gap-2.5 h-10 pl-4 pr-1.5 rounded-full bg-white text-[#0B0C0E] text-[12.5px] font-medium">Run a scan<span className="grid place-items-center size-7 rounded-full bg-[#0B0C0E] text-white"><LuArrowUpRight className="size-3.5" /></span></button>
          <button type="button" onClick={() => scrollToId('agents')} className="h-10 px-4 rounded-full border border-white/20 text-[12.5px] hover:bg-white/10">See the agents</button>
        </div>
        <footer className="relative z-10 border-t border-white/10 px-5 md:px-10 py-5 flex flex-col lg:flex-row gap-4 lg:items-center justify-between text-[11.5px] text-white/55">
          <div className="flex items-center gap-2.5"><LogoMark size={22} invert /><span className="text-white font-semibold text-[13px]">{APP_NAME}</span><span className="hidden md:inline">· {APP_TAGLINE}</span></div>
          <nav className="flex flex-wrap gap-x-4 gap-y-1">{LINKS.map((l) => <button key={l.id} type="button" onClick={() => scrollToId(l.id)} className="hover:text-white">{l.label}</button>)}</nav>
          <div>Developed and designed by <DevName className="text-[12.5px]" /> · University of Central Punjab</div>
        </footer>
        <div className="relative z-10 px-5 md:px-10 pb-5 text-[10.5px] text-white/35">Academic research tool. Not a medical diagnosis. Synthetic patients only. © {new Date().getFullYear()} {APP_NAME}</div>
      </div>
    </section>
  );
}

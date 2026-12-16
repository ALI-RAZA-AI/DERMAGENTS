import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { LuArrowUpRight, LuMenu, LuMoon, LuSun, LuX } from 'react-icons/lu';
import { cx } from '../components/ui';
import { api } from '../lib/api';
import { setTheme, useTheme } from '../lib/theme';
import { scrollToId } from './store';

export const APP_NAME = 'Derm Agents';
export const APP_TAGLINE = 'AI-Powered Dermatology Agent-Based Modeling System';
export const DEVELOPER = 'Ali Raza';

export const LINKS = [
  { id: 'scan', label: 'Scan' }, { id: 'evidence', label: 'Evidence' }, { id: 'agents', label: 'Agents' },
  { id: 'patients', label: 'Patients' }, { id: 'clinic', label: 'Clinic' }, { id: 'knowledge', label: 'Knowledge' }, { id: 'records', label: 'Records' },
];

export function DevName({ className }: { className?: string }) {
  return <span className={cx('font-semibold bg-gradient-to-r from-brand-600 to-[#9ACD32] bg-clip-text text-transparent', className)}>{DEVELOPER}</span>;
}

export function LogoMark({ size = 28, invert }: { size?: number; invert?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className={invert ? 'text-white' : 'text-ink-900'}>
      <path fill="currentColor" d="M16 3c2.8 0 4.6 2.2 4.6 4.7 0 1.2-.4 2.2-1.1 3 .8-.6 1.8-1 3-1 2.5 0 4.7 1.8 4.7 4.6s-2.2 4.6-4.7 4.6c-1.2 0-2.2-.4-3-1.1.7.8 1.1 1.8 1.1 3 0 2.5-1.8 4.7-4.6 4.7s-4.6-2.2-4.6-4.7c0-1.2.4-2.2 1.1-3-.8.7-1.8 1.1-3 1.1C6.8 18.9 4.6 17.1 4.6 14.3S6.8 9.7 9.3 9.7c1.2 0 2.2.4 3 1-.7-.8-1.1-1.8-1.1-3C11.2 5.2 13.2 3 16 3Z" />
      <circle cx="16" cy="14.3" r="2.6" fill="#5FD883" />
    </svg>
  );
}

function ThemeToggle({ onDark }: { onDark?: boolean }) {
  const dark = useTheme() === 'dark';
  return (
    <button type="button" onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cx('relative grid place-items-center size-9 rounded-full transition-colors overflow-hidden', onDark ? 'bg-white/70 backdrop-blur text-ink-900 hover:bg-white' : 'bg-surface border border-ink-200 text-ink-700 hover:text-ink-900')}>
      <LuSun className={cx('absolute size-[15px] transition-all duration-300', dark ? 'opacity-100' : 'opacity-0 -rotate-90 scale-50')} />
      <LuMoon className={cx('absolute size-[15px] transition-all duration-300', dark ? 'opacity-0 rotate-90 scale-50' : 'opacity-100')} />
    </button>
  );
}

/** Top bar: sits inside the hero cover, becomes a floating glass pill on scroll. */
export function Nav() {
  const [active, setActive] = useState('');
  const [open, setOpen] = useState(false);
  const [solid, setSolid] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id)), { rootMargin: '-45% 0px -50% 0px' });
    LINKS.forEach((l) => { const el = document.getElementById(l.id); if (el) io.observe(el); });
    const onScroll = () => setSolid(window.scrollY > 80);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    api.get('/api/health').then((h) => setOnline(!!h.model_loaded)).catch(() => setOnline(false));
    return () => { io.disconnect(); window.removeEventListener('scroll', onScroll); };
  }, []);
  const go = (id: string) => { setOpen(false); scrollToId(id); };
  return (
    <header className="fixed top-0 inset-x-0 z-50 px-3 md:px-4 pt-3 md:pt-4 pointer-events-none">
      <nav aria-label="Main" className={cx('pointer-events-auto mx-auto max-w-[1400px] h-14 flex items-center justify-between gap-3 rounded-full px-4 md:px-6 transition-all duration-300',
        solid ? 'bg-surface/85 backdrop-blur-xl shadow-[0_10px_40px_-20px_rgba(0,0,0,0.35)] !h-12 !px-3 md:!px-4 max-w-[1100px]' : '')}>
        <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="flex items-center gap-2 shrink-0">
          <LogoMark size={26} />
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-ink-900">{APP_NAME}</span>
          <span className={cx('size-1.5 rounded-full', online === null ? 'bg-ink-300' : online ? 'bg-brand-500' : 'bg-red-500')} title={online ? 'Backend live' : 'Backend offline'} />
        </a>
        <ul className="hidden lg:flex items-center gap-1">
          {LINKS.map((l) => (
            <li key={l.id}><button type="button" onClick={() => go(l.id)} aria-current={active === l.id ? 'true' : undefined}
              className={cx('h-8 px-3 rounded-full text-[12px] font-medium transition-all', active === l.id ? 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E]' : solid ? 'text-ink-600 hover:bg-ink-100 hover:text-ink-900' : 'bg-white/55 backdrop-blur text-ink-800 hover:bg-white dark:bg-black/30 dark:text-ink-900')}>{l.label}</button></li>
          ))}
        </ul>
        <div className="flex items-center gap-1.5">
          <ThemeToggle onDark={!solid} />
          <button type="button" onClick={() => go('scan')} className="arrow-btn !h-9 hidden sm:inline-flex">Run a scan<span className="arrow-dot !size-6"><LuArrowUpRight className="size-3.5" /></span></button>
          <button type="button" className="lg:hidden grid place-items-center size-9 rounded-full bg-white/70 backdrop-blur text-ink-900 dark:bg-black/40" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>{open ? <LuX className="size-4" /> : <LuMenu className="size-4" />}</button>
        </div>
      </nav>
      <div className={cx('lg:hidden pointer-events-auto mx-auto max-w-[1100px] mt-2 block !rounded-3xl p-2 shadow-xl transition-all duration-200 origin-top', open ? 'opacity-100 scale-100' : 'opacity-0 scale-95 pointer-events-none')} {...(!open ? { inert: true } : {}) as any}>
        {LINKS.map((l) => <button key={l.id} type="button" onClick={() => go(l.id)} className="w-full text-left h-10 px-4 rounded-2xl text-[13px] text-ink-800 hover:bg-ink-100">{l.label}</button>)}
      </div>
    </header>
  );
}

export function useInView<T extends HTMLElement>(threshold = 0.08) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add('is-in'); io.disconnect(); } }, { threshold });
    io.observe(el); return () => io.disconnect();
  }, [threshold]);
  return ref;
}

/** Template section: white rounded block, tag pill, two-tone heading (grey line + dark line), short aside. */
export function Block({ id, tag, grey, dark, aside, children, className }: {
  id: string; tag: string; grey: string; dark: string; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  const ref = useInView<HTMLDivElement>();
  return (
    <section id={id} className={cx('px-3 md:px-4 mt-3 md:mt-4 scroll-mt-20', className)}>
      <div ref={ref} className="blur-in sect-panel block mx-auto max-w-[1400px] px-5 md:px-10 xl:px-14 py-10 md:py-14">
        <div className="grid md:grid-cols-[1fr_minmax(0,320px)] gap-4 md:gap-10 items-end mb-8 md:mb-10">
          <div>
            <span className="tag">{tag}</span>
            <h2 className="mt-4 text-[26px] md:text-[30px] leading-[1.08] tracking-[-0.035em] font-semibold">
              <span className="block text-ink-400">{grey}</span><span className="block">{dark}</span>
            </h2>
          </div>
          {aside && <p className="text-[12.5px] text-ink-500 leading-relaxed">{aside}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

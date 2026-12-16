import React, { useEffect, useMemo, useRef, useState } from 'react';
import { LuMove3D } from 'react-icons/lu';
import { cx } from '../components/ui';
import { useApi, useMeta } from '../lib/hooks';
import { Block } from './Shell';
import { useCase } from './store';
import { AGENT_NODES, AgentNetwork } from './three/AgentNetwork';

const HEX = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const SHORT: Record<string, string> = Object.fromEntries(AGENT_NODES.map((a) => [a.id, a.label]));
const PERF: Record<string, string> = {
  request: 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E]', inform: 'bg-ink-100 text-ink-700', propose: 'bg-brand-100 text-brand-800',
  query: 'bg-amber-50 text-amber-800', confirm: 'bg-brand-500 text-[#0B0C0E]', reject: 'bg-red-50 text-red-700', agree: 'bg-brand-100 text-brand-800',
};
const PERF_STROKE: Record<string, string> = {
  request: 'var(--color-ink-900)', inform: 'var(--color-ink-400)', propose: '#3CCB6B', query: '#F59E0B', confirm: '#17803F', reject: '#EF4444', agree: '#3CCB6B',
};
const ROLE: Record<string, string> = {
  PatientAgent: 'Symptoms, severity, photo.', ClinicEnvironmentAgent: 'Queues, rooms, reassessment.', AIDiagnosticAgent: 'Classify · self-check · k-shot.',
  DermatologistAgent: 'Tree of thought · knowledge graph.', TreatmentAgent: 'Care pathway · follow-up.',
};

/* ---------------------------------------------------------------- sequence diagram */
function Sequence({ messages }: { messages: any[] }) {
  const lanes = AGENT_NODES.map((a) => a.id);
  const W = 1000, top = 56, row = 34, H = top + messages.length * row + 24;
  const x = (id: string) => 100 + lanes.indexOf(id) * 200;
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[760px] h-auto" role="img" aria-label="Sequence diagram of messages between agents">
        <defs>{Object.entries(PERF_STROKE).map(([k, c]) => <marker key={k} id={`m-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" style={{ fill: c }} /></marker>)}</defs>
        {AGENT_NODES.map((a) => (
          <g key={a.id}>
            <rect x={x(a.id) - 70} y={8} width={140} height={28} rx={14} style={{ fill: 'var(--color-ink-100)' }} />
            <circle cx={x(a.id) - 54} cy={22} r={5} style={{ fill: HEX(a.color), stroke: 'var(--color-ink-300)' }} />
            <text x={x(a.id) + 6} y={26} textAnchor="middle" fontSize="12" fontWeight={600} style={{ fill: 'var(--color-ink-900)' }}>{a.label}</text>
            <line x1={x(a.id)} y1={40} x2={x(a.id)} y2={H - 8} strokeDasharray="3 5" style={{ stroke: 'var(--color-ink-300)' }} />
          </g>
        ))}
        {messages.map((m, i) => {
          const y = top + i * row + 14, a = x(m.sender), b = x(m.receiver), dir = b > a ? 1 : -1;
          return (
            <g key={i} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 20) * 45}ms` }}>
              <text x={8} y={y + 4} fontSize="10" style={{ fill: 'var(--color-ink-400)' }}>{String(i + 1).padStart(2, '0')}</text>
              <line x1={a + dir * 4} y1={y} x2={b - dir * 6} y2={y} strokeWidth={1.6} style={{ stroke: PERF_STROKE[m.performative] }} markerEnd={`url(#m-${m.performative})`} />
              <text x={(a + b) / 2} y={y - 6} textAnchor="middle" fontSize="10.5" style={{ fill: 'var(--color-ink-600)' }}>
                <tspan fontWeight={600} style={{ fill: PERF_STROKE[m.performative] }}>{m.performative}</tspan> {m.content.length > 46 ? m.content.slice(0, 45) + '…' : m.content}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/* ---------------------------------------------------------------- workflow state graph */
const POS: Record<string, [number, number]> = {
  __start__: [50, 70], patient_intake: [175, 70], ai_diagnosis: [335, 70], confidence_evaluation: [500, 70],
  further_assessment: [500, 200], dermatologist_review: [680, 70], kg_verification: [860, 70],
  reassessment: [770, 215], treatment_simulation: [860, 340], follow_up: [640, 340], __end__: [430, 340],
};
function Workflow({ graph, route }: { graph: any; route: string[] }) {
  const visits: Record<string, number> = {};
  route.forEach((n) => { visits[n] = (visits[n] || 0) + 1; });
  const pairs = new Set(route.map((n, i) => `${i === 0 ? '__start__' : route[i - 1]}>${n}`));
  if (route.length) pairs.add(`${route[route.length - 1]}>__end__`);
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <svg viewBox="0 0 1000 400" className="w-full min-w-[680px] h-auto" role="img" aria-label="LangGraph workflow, executed route highlighted">
        <defs>
          <marker id="wa" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" style={{ fill: 'var(--color-ink-300)' }} /></marker>
          <marker id="wb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" style={{ fill: '#3CCB6B' }} /></marker>
        </defs>
        {(graph?.edges || []).map((e: any, i: number) => {
          const a = POS[e.source], b = POS[e.target]; if (!a || !b) return null;
          const on = pairs.has(`${e.source}>${e.target}`);
          const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
          return <line key={i} x1={a[0] + (dx / len) * 64} y1={a[1] + (dy / len) * 24} x2={b[0] - (dx / len) * 68} y2={b[1] - (dy / len) * 26}
            strokeWidth={on ? 2.4 : 1.2} strokeDasharray={e.conditional ? '6 5' : undefined} style={{ stroke: on ? '#3CCB6B' : 'var(--color-ink-300)' }} markerEnd={`url(#${on ? 'wb' : 'wa'})`} />;
        })}
        {Object.entries(POS).map(([n, [px, py]]) => {
          const term = n.startsWith('__'), v = visits[n] || 0, on = v > 0 || (term && route.length > 0);
          return (
            <g key={n} transform={`translate(${px},${py})`}>
              <rect x={term ? -40 : -76} y={-24} width={term ? 80 : 152} height={48} rx={24} style={{ fill: on ? 'var(--color-brand-100)' : 'var(--color-surface)', stroke: on ? '#3CCB6B' : 'var(--color-ink-200)' }} strokeWidth={on ? 1.5 : 1} />
              <text textAnchor="middle" y={5} fontSize="12.5" fontWeight={600} style={{ fill: on ? 'var(--color-ink-900)' : 'var(--color-ink-500)' }}>{n.replace(/__/g, '').replace(/_/g, ' ')}</text>
              {v > 1 && <g transform="translate(66,-20)"><circle r="10" style={{ fill: '#111113' }} /><text textAnchor="middle" y="4" fontSize="10" fill="#fff" fontWeight={600}>×{v}</text></g>}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 text-[11px] text-ink-500">Dashed = conditional edge (the NFA branching points) · ×n = state visited n times.</div>
    </div>
  );
}

/* ---------------------------------------------------------------- interaction matrix */
function Matrix({ messages }: { messages: any[] }) {
  const ids = AGENT_NODES.map((a) => a.id);
  const c: Record<string, number> = {};
  messages.forEach((m) => { const k = `${m.sender}|${m.receiver}`; c[k] = (c[k] || 0) + 1; });
  const max = Math.max(1, ...Object.values(c));
  return (
    <div className="overflow-x-auto scrollbar-thin">
      <table className="min-w-[560px] w-full text-[11.5px] border-separate border-spacing-1">
        <thead><tr><th className="text-left font-medium text-ink-500 px-2">from ↓ to →</th>{ids.map((r) => <th key={r} className="font-medium text-ink-600 px-1">{SHORT[r]}</th>)}</tr></thead>
        <tbody>
          {ids.map((s) => (
            <tr key={s}><th className="text-left font-medium text-ink-700 px-2 whitespace-nowrap">{SHORT[s]}</th>
              {ids.map((r) => { const n = c[`${s}|${r}`] || 0; return (
                <td key={r} className="h-11 rounded-xl text-center tabular-nums font-medium" style={{ background: n ? `rgba(60,203,107,${0.15 + 0.75 * (n / max)})` : 'var(--color-ink-100)', color: n / max > 0.55 ? '#0B0C0E' : undefined }}>{n || ''}</td>); })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 text-[11px] text-ink-500">Messages sent per agent pair in this case. Totals: {messages.length} messages.</div>
    </div>
  );
}

const VIEWS = [['seq', 'Sequence'], ['flow', 'Workflow'], ['matrix', 'Matrix'], ['roles', 'Roles']] as const;

export function Agents() {
  const kase = useCase();
  const meta = useMeta();
  const { data: graph } = useApi<any>('/api/workflow/graph');
  const [focus, setFocus] = useState<string | null>(null);
  const [view, setView] = useState<typeof VIEWS[number][0]>('seq');
  const [step, setStep] = useState(0);
  const labels = useRef<Record<string, HTMLDivElement | null>>({});
  const feed = useRef<HTMLOListElement>(null);
  const messages: any[] = kase?.messages || [];
  const route: string[] = kase?.route_log || [];
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    messages.forEach((m) => { c[m.sender] = (c[m.sender] || 0) + 1; });
    return c;
  }, [kase]);
  const perf = kase?.reasoning?.communication?.performatives || {};

  // the log is a window, not a scroll box: it slides so the current message sits in the middle
  const [shift, setShift] = useState(0);
  useEffect(() => {
    const box = feed.current; if (!box) return;
    const el = box.querySelector(`[data-i="${step}"]`) as HTMLElement | null;
    const view = box.parentElement?.clientHeight || 0;
    if (!el) return;
    const max = Math.max(0, box.scrollHeight - view);
    setShift(Math.min(max, Math.max(0, el.offsetTop - view / 2 + el.offsetHeight / 2)));
  }, [step, messages.length]);

  const onLabels = (pos: Record<string, { x: number; y: number; z: number }>) => {
    for (const [id, p] of Object.entries(pos)) {
      const el = labels.current[id]; if (!el) continue;
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -150%)`;
      el.style.opacity = p.z > 1 ? '0' : '1';
    }
  };

  return (
    <Block id="agents" tag="Multi-agent workflow" grey="Five agents." dark="One conversation." aside="Agents talk in typed messages (request, inform, propose, query, confirm, reject). Every message below comes from the last run.">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-3">
        <div className="dark relative h-[420px] md:h-[480px] rounded-[22px] bg-[#0B0C0E] overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_55%,rgba(95,216,131,0.16),transparent_62%)]" />
          <AgentNetwork className="absolute inset-0" route={route} messages={messages} focus={focus} counts={counts} onLabels={onLabels} onStep={setStep} />
          <div className="absolute inset-0 pointer-events-none">
            {AGENT_NODES.map((a) => (
              <div key={a.id} ref={(el) => { labels.current[a.id] = el; }} className="absolute left-0 top-0">
                <span className={cx('whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] border backdrop-blur', focus === a.id ? 'bg-white text-[#0B0C0E] border-white' : 'bg-black/50 text-white/90 border-white/15')}>{a.label}</span>
              </div>
            ))}
          </div>
          <div className="absolute left-4 top-4 flex flex-wrap gap-1.5 max-w-[80%]">
            {Object.entries(perf).map(([k, n]) => <span key={k} className="rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] text-white/80">{k} {n as number}</span>)}
          </div>
          <div className="absolute left-4 bottom-4 flex items-center gap-1.5 text-[10.5px] text-white/50"><LuMove3D className="size-3.5" />three.js · drag to rotate</div>
        </div>

        <div className="tile p-2 flex flex-col h-[420px] md:h-[480px]">
          <div className="flex items-center justify-between px-3 pt-2 pb-2"><div className="text-[12.5px] font-medium">Message log</div><div className="text-[11px] text-ink-500 tabular-nums">{messages.length ? `${Math.min(step + 1, messages.length)} / ${messages.length}` : 'no case yet'}</div></div>
          {messages.length ? (
            <div className="relative flex-1 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_24px,black_calc(100%-32px),transparent)]">
            <ol ref={feed} className="relative space-y-1.5 px-1 py-3 transition-transform duration-500 ease-[cubic-bezier(.2,.7,.2,1)]" style={{ transform: `translateY(${-shift}px)` }}>
              {messages.map((m, i) => (
                <li key={i} data-i={i} className={cx('rounded-2xl px-3 py-2 transition-all duration-300', i === step ? 'bg-surface shadow-[0_4px_16px_-8px_rgba(0,0,0,0.25)] ring-1 ring-brand-300' : 'bg-surface/60')}>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="font-medium">{SHORT[m.sender]}</span><span className="text-ink-400">→</span><span className="font-medium">{SHORT[m.receiver]}</span>
                    <span className={cx('ml-auto rounded-full px-2 py-px text-[10px] font-medium', PERF[m.performative])}>{m.performative}</span>
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-ink-600 leading-snug [overflow-wrap:anywhere]">{m.content}</div>
                </li>
              ))}
            </ol>
            </div>
          ) : <div className="flex-1 grid place-items-center text-center text-[12px] text-ink-500 px-6">Run a scan. The agents' messages will play here and in 3D.</div>}
        </div>
      </div>

      <div className="mt-3 tile p-2">
        <div role="tablist" aria-label="Agent connection views" className="flex gap-1 overflow-x-auto scrollbar-thin">
          {VIEWS.map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cx('h-8 px-3.5 rounded-full text-[12px] whitespace-nowrap', view === k ? 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E] font-medium' : 'text-ink-500 hover:text-ink-900 hover:bg-surface')}>{l}</button>)}
        </div>
        <div role="tabpanel" className="mt-2 rounded-[18px] bg-surface p-4 md:p-5" key={view}>
          {view === 'seq' && (messages.length ? <Sequence messages={messages} /> : <p className="text-[12px] text-ink-500">Run a scan to draw the sequence diagram.</p>)}
          {view === 'flow' && <Workflow graph={graph} route={route} />}
          {view === 'matrix' && <Matrix messages={messages} />}
          {view === 'roles' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {AGENT_NODES.map((a) => {
                const sp = meta?.agents?.[a.id];
                return (
                  <button key={a.id} type="button" onMouseEnter={() => setFocus(a.id)} onMouseLeave={() => setFocus(null)} onFocus={() => setFocus(a.id)} onBlur={() => setFocus(null)}
                    className="text-left rounded-2xl bg-ink-50 p-3 hover:bg-ink-100 transition-colors">
                    <div className="flex items-center gap-2"><span className="size-2.5 rounded-full ring-1 ring-ink-300" style={{ background: HEX(a.color) }} /><span className="text-[12.5px] font-semibold">{a.label}</span></div>
                    <div className="mt-1 text-[11.5px] text-ink-500">{ROLE[a.id]}</div>
                    {sp && <ul className="mt-2 space-y-1 text-[11px] text-ink-600 list-disc pl-4 marker:text-ink-300">{sp.decision_rules.slice(0, 3).map((r: string) => <li key={r}>{r}</li>)}</ul>}
                    {sp && <div className="mt-2 text-[10.5px] text-ink-400">talks to: {sp.communicates_with.map((x: string) => SHORT[x] || x).join(', ')}</div>}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </Block>
  );
}

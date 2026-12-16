import React, { useState } from 'react';
import { LuArrowRight, LuCheck, LuCircleDot, LuGitBranch, LuX } from 'react-icons/lu';
import { cx } from '../components/ui';
import { API_BASE } from '../lib/api';

const pct = (x?: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const NODE_LABEL: Record<string, string> = {
  __start__: 'start', __end__: 'end', patient_intake: 'intake', ai_diagnosis: 'AI diagnosis', confidence_evaluation: 'confidence',
  further_assessment: 'further assessment', dermatologist_review: 'review', kg_verification: 'KG check', reassessment: 'reassess',
  treatment_simulation: 'treatment', follow_up: 'follow-up',
};

const TABS = [
  ['cot', 'Chain of thought'], ['sc', 'Self-consistency'], ['tot', 'Tree of thought'], ['shots', 'Examples'],
  ['react', 'ReAct'], ['nfa', 'NFA'], ['feedback', 'Feedback'],
] as const;
type TabId = typeof TABS[number][0];

function Pass({ ok }: { ok: boolean }) {
  return <span className={cx('grid place-items-center size-5 rounded-full shrink-0', ok ? 'bg-green-100 text-green-800' : 'bg-red-50 text-red-600')}>{ok ? <LuCheck className="size-3" /> : <LuX className="size-3" />}</span>;
}

function ChainOfThought({ steps }: { steps: any[] }) {
  return (
    <ol className="relative">
      {steps.map((s, i) => (
        <li key={i} className="relative pl-9 pb-4 last:pb-0 animate-fade-up" style={{ animationDelay: `${i * 70}ms` }}>
          {i < steps.length - 1 && <span className="absolute left-[11px] top-6 bottom-0 w-px bg-ink-200" />}
          <span className="absolute left-0 top-0 grid place-items-center size-6 rounded-full bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E] text-[11px] font-semibold tabular-nums">{i + 1}</span>
          <div className="text-[13px] font-semibold">{s.step}</div>
          <div className="text-[12px] text-ink-500">{s.thought}</div>
          <div className="mt-1 text-[12.5px] text-ink-800">{s.result}</div>
        </li>
      ))}
    </ol>
  );
}

function SelfConsistency({ sc }: { sc: any }) {
  if (!sc) return <p className="text-[12.5px] text-ink-500">Runs when a photo is supplied.</p>;
  const ok = sc.agreement >= 0.6;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="text-[13px]">Majority answer <b>{sc.majority}</b></div>
        <span className={cx('pill', ok ? '!border-green-200 !text-green-800' : '!border-red-200 !text-red-700')}>{Math.round(sc.agreement * sc.n_views)}/{sc.n_views} agree · {ok ? 'stable' : 'unstable → further assessment'}</span>
      </div>
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {sc.views.map((v: any, i: number) => {
          const agrees = v.answer === sc.majority;
          return (
            <div key={v.view} className={cx('rounded-xl border p-2.5 animate-fade-up', agrees ? 'border-brand-300 bg-brand-50' : 'border-ink-200 bg-ink-50')} style={{ animationDelay: `${i * 50}ms` }}>
              <div className="text-[10.5px] text-ink-500">{v.view}</div>
              <div className="mt-1 text-[12px] font-semibold leading-tight truncate" title={v.answer}>{v.answer}</div>
              <div className="mt-1.5 h-1 rounded-full bg-ink-200 overflow-hidden"><div className={cx('h-full rounded-full', agrees ? 'bg-brand-500' : 'bg-ink-400')} style={{ width: pct(v.confidence) }} /></div>
              <div className="mt-1 text-[10.5px] text-ink-500 tabular-nums">{pct(v.confidence)}</div>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-1.5">{Object.entries<number>(sc.votes).map(([k, n]) => <span key={k} className="mono-tag">{k} · {n}</span>)}</div>
    </div>
  );
}

function TreeOfThought({ tot }: { tot: any }) {
  if (!tot) return <p className="text-[12.5px] text-ink-500">The clinician override replaced the reviewer's deliberation.</p>;
  return (
    <div>
      <div className="flex justify-center"><span className="pill"><LuGitBranch className="size-3.5" /> Case</span></div>
      <div className="mx-auto h-4 w-px bg-ink-300" />
      <div className="relative grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(tot.branches.length, 4)}, minmax(0, 1fr))` }}>
        <span className="absolute -top-0 left-[12%] right-[12%] h-px bg-ink-300" />
        {tot.branches.slice(0, 4).map((b: any, i: number) => (
          <div key={b.diagnosis} className="pt-4 relative animate-fade-up" style={{ animationDelay: `${i * 80}ms` }}>
            <span className="absolute top-0 left-1/2 h-4 w-px bg-ink-300" />
            <div className={cx('rounded-2xl border p-3 h-full', b.selected ? 'border-ink-900 dark:border-white shadow-[0_12px_30px_-18px_rgba(0,0,0,0.5)]' : b.pruned ? 'border-dashed border-ink-300 opacity-55' : 'border-ink-200')}>
              <div className="flex items-start justify-between gap-2">
                <div className={cx('text-[12.5px] font-semibold leading-tight', b.pruned && 'line-through')}>{b.diagnosis}</div>
                <span className="text-[11px] tabular-nums text-ink-500">{pct(b.score)}</span>
              </div>
              <div className="mt-2 h-1 rounded-full bg-ink-200 overflow-hidden"><div className={cx('h-full rounded-full', b.selected ? 'bg-green-700' : 'bg-brand-500')} style={{ width: pct(b.score) }} /></div>
              <ul className="mt-2 space-y-0.5 text-[11px] text-ink-500">{b.thoughts.map((t: string) => <li key={t}>{t}</li>)}</ul>
              <div className="mt-2 text-[10.5px] font-medium uppercase tracking-wider">{b.selected ? <span className="text-green-700">selected path</span> : b.pruned ? <span className="text-ink-400">pruned</span> : <span className="text-ink-500">kept</span>}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11.5px] text-ink-500">Score = weighted evidence (classifier 45%, symptoms 30%, self-check 15%, examples 10%). Branches under {pct(tot.prune_below)} are pruned.</p>
    </div>
  );
}

function Examples({ fs }: { fs: any }) {
  if (!fs) return <p className="text-[12.5px] text-ink-500">Runs when a photo is supplied.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 text-[13px]"><span className="pill capitalize">{fs.mode}</span>{fs.prediction ? <>examples point to <b>{fs.prediction}</b></> : <span className="text-ink-500">{fs.note}</span>}</div>
      {fs.examples.length > 0 && (
        <div className="mt-4 flex gap-2.5 overflow-x-auto scrollbar-thin pb-1">
          {fs.examples.map((e: any, i: number) => (
            <figure key={e.file} className="shrink-0 w-[104px] animate-fade-up" style={{ animationDelay: `${i * 60}ms` }}>
              <img src={`${API_BASE}/api/demo-images/${e.file}`} alt={`Example labelled ${e.label}`} className="size-[104px] rounded-xl object-cover border border-ink-200" loading="lazy" />
              <figcaption className="mt-1.5 text-[11px] leading-tight"><div className="font-medium truncate">{e.label}</div><div className="text-ink-500 tabular-nums">similarity {e.similarity.toFixed(2)}</div></figcaption>
            </figure>
          ))}
        </div>
      )}
      {Object.keys(fs.votes || {}).length > 0 && (
        <div className="mt-3 space-y-1.5 max-w-md">
          {Object.entries<number>(fs.votes).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[130px_1fr_40px] items-center gap-2 text-[11.5px]">
              <span className="truncate">{k}</span><span className="h-1.5 rounded-full bg-ink-200 overflow-hidden"><span className="block h-full bg-brand-500 rounded-full" style={{ width: pct(v) }} /></span><span className="tabular-nums text-ink-500 text-right">{pct(v)}</span>
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-[11.5px] text-ink-500">Example bank: {fs.bank_size} labelled held-out images, matched by image similarity.</p>
    </div>
  );
}

function ReAct({ rows }: { rows: any[] }) {
  return (
    <div className="max-h-[380px] overflow-y-auto scrollbar-thin pr-1 space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="grid sm:grid-cols-[120px_1fr] gap-x-4 gap-y-1 rounded-xl border border-ink-200 p-3 text-[12px] animate-fade-up" style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}>
          <div className="text-[11px] font-medium text-ink-500 truncate">{r.agent.replace('Agent', '')}</div>
          <div className="space-y-0.5 min-w-0">
            <div><span className="text-ink-400">Think</span> <span className="text-ink-800">{r.thought}</span></div>
            <div><span className="text-ink-400">Act</span> <span className="mono-tag">{r.action}</span></div>
            <div className="[overflow-wrap:anywhere]"><span className="text-ink-400">Observe</span> <span className="font-medium">{r.observation}</span></div>
          </div>
        </div>
      ))}
    </div>
  );
}

function NFA({ nfa }: { nfa: any }) {
  return (
    <div>
      <div className="text-[12.5px] text-ink-500 mb-3">{nfa.branch_points} branching states · grey = possible next state, dark = the one taken.</div>
      <ol className="space-y-2">
        {nfa.steps.map((s: any, i: number) => (
          <li key={i} className="flex flex-wrap items-center gap-1.5 text-[11.5px] animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
            <span className="mono-tag !bg-transparent border border-ink-200">{NODE_LABEL[s.from] || s.from}</span>
            <LuArrowRight className="size-3 text-ink-400" />
            <span className="text-ink-400">{'{'}</span>
            {s.possible.map((p: string) => <span key={p} className={cx('rounded-md px-1.5 py-0.5', p === s.taken ? 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E] font-medium' : 'bg-ink-100 text-ink-500')}>{NODE_LABEL[p] || p}</span>)}
            <span className="text-ink-400">{'}'}</span>
            {s.branching && <LuCircleDot className="size-3 text-brand-600" aria-label="branching state" />}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Feedback({ inner, outer }: { inner: any; outer: any[] }) {
  return (
    <div className="grid md:grid-cols-2 gap-6">
      <div>
        <div className="flex items-baseline justify-between"><div className="label-xs">Internal · self-evaluation</div><div className="text-[18px] font-semibold tabular-nums">{pct(inner?.score)}</div></div>
        <ul className="mt-3 space-y-2">{(inner?.checks || []).map((c: any) => (
          <li key={c.check} className="flex items-start gap-2.5 text-[12.5px]"><Pass ok={c.passed} /><div><div className="font-medium">{c.check}</div><div className="text-[11.5px] text-ink-500">{c.detail}</div></div></li>))}
        </ul>
      </div>
      <div>
        <div className="label-xs">External · environment response</div>
        <ul className="mt-3 space-y-2">{outer.map((e, i) => (
          <li key={i} className="rounded-xl border border-ink-200 px-3 py-2 text-[12px]"><div className="flex justify-between gap-2"><span className="font-medium">{e.source}</span><span className="text-ink-500">{String(e.signal ?? '').replace(/_/g, ' ')}</span></div><div className="text-[11.5px] text-ink-500 mt-0.5">{e.effect}</div></li>))}
        </ul>
      </div>
    </div>
  );
}

export function ReasoningPanel({ r }: { r: any }) {
  const [tab, setTab] = useState<TabId>('cot');
  if (!r) return null;
  return (
    <div className="tile p-0 overflow-hidden">
      <div role="tablist" aria-label="Agent reasoning" className="flex gap-1 overflow-x-auto scrollbar-thin p-2">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={cx('h-8 px-3.5 rounded-full text-[12px] whitespace-nowrap transition-colors', tab === id ? 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E] font-medium' : 'text-ink-500 hover:text-ink-900 hover:bg-surface')}>
            {label}
          </button>
        ))}
      </div>
      <div className="m-2 mt-0 rounded-[18px] bg-surface p-5 min-h-[260px]" key={tab} role="tabpanel" aria-label={TABS.find((t) => t[0] === tab)?.[1]}>
        {tab === 'cot' && <ChainOfThought steps={r.chain_of_thought} />}
        {tab === 'sc' && <SelfConsistency sc={r.self_consistency} />}
        {tab === 'tot' && <TreeOfThought tot={r.tree_of_thought} />}
        {tab === 'shots' && <Examples fs={r.few_shot} />}
        {tab === 'react' && <ReAct rows={r.react} />}
        {tab === 'nfa' && <NFA nfa={r.nfa} />}
        {tab === 'feedback' && <Feedback inner={r.internal_feedback} outer={r.external_feedback} />}
      </div>
    </div>
  );
}

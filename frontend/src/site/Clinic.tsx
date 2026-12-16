import React, { useEffect, useMemo, useState } from 'react';
import { LuLoaderCircle, LuPause, LuPlay, LuRotateCcw } from 'react-icons/lu';
import { MUTED, Plot, SERIES } from '../components/Plot';
import { AnimatedValue, cx, ErrorBox, Slider } from '../components/ui';
import { api, fmt } from '../lib/api';
import { useApi, useInterval } from '../lib/hooks';
import { Block } from './Shell';

const DEFAULTS = { arrival_rate_per_hour: 10, n_dermatologists: 3, ai_accuracy: 0.85, diagnostic_capacity: 2, treatment_capacity: 2,
  operating_minutes: 480, days: 5, workflow: 'ai_assisted', doctor_accuracy: 0.8, confidence_threshold: 0.7, seed: 42, speed: 40 };
const WORKFLOWS = [['traditional', 'No AI'], ['ai_assisted', 'AI-assisted'], ['knowledge_augmented', 'AI + knowledge']] as const;
const METRICS: [string, string, 'pct' | 'num'][] = [
  ['avg_waiting_time_min', 'Avg wait (min)', 'num'], ['patients_served', 'Patients served', 'num'],
  ['dermatologist_utilization', 'Doctor utilization', 'pct'], ['diagnostic_accuracy_final', 'Diagnostic accuracy', 'pct'],
  ['left_without_being_seen', 'Left unseen', 'num'], ['reassessment_rate', 'Reassessment rate', 'pct'],
];
const short = (r: any) => (r.variant === 'main' ? r.title.replace(/^\d\.\s*/, '') : `${r.title.replace(/^\d\.\s*/, '').split(' ')[0]} · ${r.variant.replace('traditional_under_same_conditions', 'no AI').replace('ai_accuracy=', 'AI ')}`);

const CMP: [string, string, 'pct' | 'num', boolean][] = [
  ['avg_waiting_time_min', 'Avg wait', 'num', false], ['patients_served', 'Served', 'num', true], ['diagnostic_accuracy_final', 'Accuracy', 'pct', true],
  ['dermatologist_utilization', 'Utilization', 'pct', false], ['left_without_being_seen', 'Left unseen', 'num', false], ['reassessment_rate', 'Reassessed', 'pct', false],
];

/** Template-style comparison: traditional clinic vs AI + knowledge, one metric at a time via a scrubber. */
function Compare({ rows }: { rows: any[] }) {
  const [i, setI] = useState(0);
  const base = rows.find((r) => r.scenario === 'S1_traditional' && r.variant === 'main') || rows.find((r) => r.workflow === 'traditional');
  const best = rows.find((r) => r.workflow === 'knowledge_augmented' && r.variant === 'main') || rows.find((r) => r.workflow === 'ai_assisted');
  const [k, label, kind, higher] = CMP[i];
  const f = (v: number) => (v == null ? '—' : kind === 'pct' ? `${(v * 100).toFixed(1)}%` : v.toFixed(1));
  const a = base?.[`${k}_mean`], b = best?.[`${k}_mean`];
  const better = a != null && b != null && (higher ? b > a : b < a);
  const Panel = ({ title, v, green, tagText }: { title: string; v: number; green?: boolean; tagText: string }) => (
    <div className={cx('relative rounded-[22px] p-5 h-[250px] md:h-[300px] overflow-hidden flex flex-col', green ? 'green-soft' : 'bg-ink-50')}>
      <div className="flex items-center justify-between"><span className={cx('text-[12.5px] font-medium', green && 'text-[#111113] dark:text-ink-900')}>{title}</span><span className={cx('tag', green && '!bg-[#D7F56B] !text-[#111113]')}>{tagText}</span></div>
      <div className="mt-auto">
        <div className={cx('text-[11px]', green ? 'text-[#3A3B40] dark:text-ink-600' : 'text-ink-500')}>{label}</div>
        <div className={cx('text-[48px] md:text-[56px] leading-none font-medium tracking-[-0.05em] tabular-nums', green && 'text-[#111113] dark:text-ink-900')}><AnimatedValue value={f(v)} /></div>
      </div>
    </div>
  );
  if (!base || !best) return null;
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <Panel title="Traditional clinic" v={a} green={a !== b && !better} tagText={a === b ? 'no AI · equal' : better ? 'no AI' : 'no AI · better'} />
        <Panel title={best.title.replace(/^\d\.\s*/, '')} v={b} green={a !== b && better} tagText={a === b ? 'equal' : better ? 'better' : 'worse'} />
      </div>
      <div className="mt-4 px-1">
        <input type="range" min={0} max={CMP.length - 1} step={1} value={i} onChange={(e) => setI(Number(e.target.value))} className="range w-full" aria-label="Metric" />
        <div className="mt-1.5 flex justify-between text-[10.5px] text-ink-500">{CMP.map(([, l], j) => <button key={l} type="button" onClick={() => setI(j)} className={cx(j === i && 'text-ink-900 font-medium')}>{l}</button>)}</div>
      </div>
    </div>
  );
}

function Floor({ s }: { s: any }) {
  const q = s?.queues || { ai: 0, dermatologist: 0, treatment: 0 };
  const rooms = Array.from({ length: s?.busy?.of || DEFAULTS.n_dermatologists }, (_, i) => i < (s?.busy?.dermatologists || 0));
  const dots = (n: number, c: string) => <div className="flex flex-wrap gap-1 min-h-[18px]">{Array.from({ length: Math.min(n, 30) }, (_, i) => <span key={i} className={cx('size-2 rounded-full', c)} />)}{n > 30 && <span className="text-[10.5px] text-ink-500">+{n - 30}</span>}</div>;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
      {[['AI queue', q.ai, 'bg-brand-500'], ['Doctor queue', q.dermatologist, 'bg-ink-900 dark:bg-white'], ['Treatment', q.treatment, 'bg-green-700']].map(([l, n, c]) => (
        <div key={l as string} className="rounded-2xl bg-surface p-3"><div className="flex justify-between text-[11px] text-ink-500"><span>{l}</span><span className="tabular-nums">{n as number}</span></div><div className="mt-2">{dots(n as number, c as string)}</div></div>
      ))}
      <div className="rounded-2xl bg-surface p-3"><div className="text-[11px] text-ink-500">Rooms</div><div className="mt-2 flex flex-wrap gap-1">{rooms.map((b, i) => <span key={i} className={cx('grid place-items-center size-6 rounded-md text-[10px] border transition-colors', b ? 'bg-brand-100 border-brand-400 text-ink-900' : 'border-ink-200 text-ink-400')}>D{i + 1}</span>)}</div></div>
    </div>
  );
}

export function Clinic() {
  const [p, setP] = useState<any>(DEFAULTS);
  const [status, setStatus] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const running = status?.state === 'running';
  const poll = async () => {
    try { const s = await api.get('/api/simulation/status'); setStatus(s); if (s.state !== 'idle') setMetrics(await api.get('/api/simulation/metrics')); } catch (e: any) { setErr(e.message); }
  };
  useInterval(poll, running ? 700 : null);
  useEffect(() => { poll(); }, []);
  const act = async (kind: 'start' | 'pause' | 'reset' | 'resume') => {
    setErr(null);
    try { const r = kind === 'start' ? await api.post('/api/simulation/start', p) : await api.post(`/api/simulation/${kind}`); setStatus(r); if (kind === 'reset') setMetrics(null); else setTimeout(poll, 200); } catch (e: any) { setErr(e.message); }
  };
  const set = (k: string) => (v: any) => setP({ ...p, [k]: v });
  const ts = metrics?.timeseries || [];
  const m = metrics?.metrics;
  const chart = useMemo(() => [
    { type: 'scatter', mode: 'lines', name: 'Doctor queue', x: ts.map((r: any) => r.minute / 60), y: ts.map((r: any) => r.queue_derm), line: { color: SERIES[0], width: 2, shape: 'spline' }, fill: 'tozeroy', fillcolor: 'rgba(60,203,107,0.12)' },
    { type: 'scatter', mode: 'lines', name: 'Busy doctors', x: ts.map((r: any) => r.minute / 60), y: ts.map((r: any) => r.busy_derms), line: { color: SERIES[1], width: 1.5, shape: 'hv' } },
  ], [ts]);

  // scenarios
  const latest = useApi<any>('/api/scenarios/latest');
  const [job, setJob] = useState<string | null>(null);
  const [metric, setMetric] = useState('avg_waiting_time_min');
  useInterval(async () => {
    if (!job) return;
    const j = await api.get(`/api/jobs/${job}`);
    if (j.state === 'done') { setJob(null); latest.setData(j.result); }
    if (j.state === 'error') { setJob(null); setErr(j.error); }
  }, job ? 800 : null);
  const runScen = async () => { setErr(null); try { setJob((await api.post('/api/scenarios/compare', { replications: 3 })).job_id); } catch (e: any) { setErr(e.message); } };
  const rows = (latest.data?.summary || []).filter((r: any) => r.scenario !== 'S5_ai_accuracy');
  const mdef = METRICS.find((x) => x[0] === metric)!;
  const scen = useMemo(() => [{
    type: 'bar', orientation: 'h', y: rows.map(short).reverse(), x: rows.map((r: any) => r[`${metric}_mean`]).reverse(),
    error_x: { type: 'data', array: rows.map((r: any) => r[`${metric}_sd`]).reverse(), color: '#94A3B8', thickness: 1 },
    marker: { color: rows.map((r: any) => (r.workflow === 'traditional' ? MUTED : r.workflow === 'knowledge_augmented' ? SERIES[1] : SERIES[0])).reverse() },
    hovertemplate: `%{y}<br>%{x:${mdef[2] === 'pct' ? '.1%' : '.2f'}}<extra></extra>`,
  }], [rows, metric]);

  const stats = m ? [
    ['Avg wait', `${fmt.num(m.avg_waiting_time_min)} min`], ['Served', `${m.patients_served} / ${m.arrived}`],
    ['Utilization', fmt.pct(m.dermatologist_utilization)], ['Accuracy', fmt.pct(m.diagnostic_accuracy_final)],
  ] : null;

  return (
    <Block id="clinic" tag="Clinic simulation" grey="One clinic." dark="Two workflows." aside="A Mesa agent-based model runs the whole clinic minute by minute. Same patients, with and without the agents.">
      <ErrorBox error={err} />
      {rows.length > 0 && <div className="mb-6"><Compare rows={latest.data?.summary || []} /></div>}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_minmax(0,1fr)] gap-3">
        <div className="tile overflow-hidden flex flex-col">
          <div className="relative h-40">
            <img src="/img/injection-portrait.jpg" alt="Gloved hands giving a skin treatment" className="absolute inset-0 size-full object-cover object-[0%_40%]" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
            <div className="absolute left-4 bottom-3 text-white"><div className="text-[10.5px] uppercase tracking-[0.14em] opacity-80">Simulation</div><div className="text-[14px] font-semibold">Clinic parameters</div></div>
          </div>
          <div className="p-4 space-y-4 flex-1">
            <div role="radiogroup" aria-label="Workflow" className="grid grid-cols-3 p-0.5 rounded-full bg-ink-100 border border-ink-200">
              {WORKFLOWS.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={p.workflow === k} onClick={() => set('workflow')(k)} className={cx('h-7 rounded-full text-[11.5px] transition-all', p.workflow === k ? 'bg-surface font-medium shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ink-500')}>{l}</button>)}
            </div>
            <Slider label="Patients / hour" value={p.arrival_rate_per_hour} min={2} max={30} step={0.5} onChange={set('arrival_rate_per_hour')} />
            <Slider label="Dermatologists" value={p.n_dermatologists} min={1} max={8} onChange={set('n_dermatologists')} />
            <Slider label="AI accuracy" value={p.ai_accuracy} min={0.5} max={0.99} step={0.01} onChange={set('ai_accuracy')} format={(v) => `${Math.round(v * 100)}%`} />
            <Slider label="Days" value={p.days} min={1} max={10} onChange={set('days')} />
            <div className="flex gap-2 pt-1">
              <button type="button" className="btn-primary flex-1" disabled={running} onClick={() => act(status?.state === 'paused' ? 'resume' : 'start')}><LuPlay className="size-3.5" />{status?.state === 'paused' ? 'Resume' : 'Start'}</button>
              <button type="button" className="btn-ghost !px-3" disabled={!running} onClick={() => act('pause')} aria-label="Pause"><LuPause className="size-3.5" /></button>
              <button type="button" className="btn-ghost !px-3" onClick={() => act('reset')} aria-label="Reset"><LuRotateCcw className="size-3.5" /></button>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="tile p-4">
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span className={cx('pill capitalize', running && '!border-green-200 !text-green-800')}>{running && <span className="size-1.5 rounded-full bg-green-600 animate-pulse" />}{status?.state || 'idle'}</span>
              {status?.minute !== undefined && <span className="text-[12px] text-ink-500 tabular-nums">day {status.day} · minute {status.minute}</span>}
              {status?.progress !== undefined && <div className="flex-1 min-w-32 h-1 rounded-full bg-ink-200 overflow-hidden"><div className="h-full bg-brand-500 transition-[width] duration-500" style={{ width: `${Math.min(100, status.progress * 100)}%` }} /></div>}
            </div>
            <Floor s={status} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {(stats || METRICS.slice(0, 4).map(([, l]) => [l, '—'])).map(([l, v]) => (
              <div key={l} className="tile px-4 py-3"><div className="text-[11px] text-ink-500">{l}</div><div className="mt-1 text-[18px] font-semibold tabular-nums tracking-[-0.02em]"><AnimatedValue value={v} /></div></div>
            ))}
          </div>
          <div className="tile p-4">
            <div className="flex justify-between items-baseline"><div className="text-[13px] font-medium">Queues over time</div><div className="text-[11px] text-ink-500">hours</div></div>
            {ts.length ? <Plot ariaLabel="Doctor queue and busy doctors over time" height={220} data={chart} layout={{ margin: { l: 36, r: 10, t: 8, b: 30 }, legend: { y: 1.15, x: 0, orientation: 'h' } }} />
              : <div className="h-[220px] grid place-items-center text-[12.5px] text-ink-500">Press Start to run the clinic.</div>}
          </div>
        </div>
      </div>

      {/* scenarios */}
      <div className="mt-3 tile p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <div className="mr-auto"><div className="text-[13.5px] font-semibold">Six scenarios compared</div><div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-500">{[['#CFD0CC', 'No AI'], ['#3CCB6B', 'AI-assisted'], ['var(--color-ink-900)', 'AI + knowledge']].map(([c, l]) => <span key={l} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}<span>mean ± SD</span></div></div>
          <select className="input !w-auto !h-8 text-[12.5px]" value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="Metric">{METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <button type="button" className="btn-ghost btn-sm" disabled={!!job} onClick={runScen}>{job ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuPlay className="size-3.5" />}{job ? 'Running…' : 'Re-run'}</button>
        </div>
        {rows.length ? <Plot ariaLabel={`${mdef[1]} by scenario`} height={300} data={scen} layout={{ margin: { l: 190, r: 20, t: 6, b: 32 }, xaxis: { tickformat: mdef[2] === 'pct' ? '.0%' : undefined } }} />
          : <div className="h-[200px] grid place-items-center text-[12.5px] text-ink-500">{latest.loading ? 'Loading…' : 'No experiment yet. Press Re-run.'}</div>}
      </div>
    </Block>
  );
}

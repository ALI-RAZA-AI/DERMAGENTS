import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { LuArrowUpRight, LuExternalLink, LuLoaderCircle, LuMaximize2, LuMinus, LuPlus, LuSearch } from 'react-icons/lu';
import { cx, ErrorBox, Skeleton } from '../components/ui';
import { api } from '../lib/api';
import { useApi } from '../lib/hooks';
import { Block } from './Shell';

const TYPE_COLOR: Record<string, string> = {
  Disease: 'var(--color-kg-disease)', Symptom: '#5FD883', Treatment: 'var(--color-ink-900)', ReassessmentTrigger: '#F59E0B',
  Severity: 'var(--color-kg-severity)', FollowUp: 'var(--color-ink-500)', Patient: 'var(--color-ink-300)',
};
const EXAMPLES = ['When should a changing mole be assessed urgently?', 'How is eczema treatment stepped up?', 'Acne vs rosacea?'];

function Graph({ onSelect }: { onSelect: (n: any) => void }) {
  const { data, loading } = useApi<any>('/api/knowledge-graph');
  const [types, setTypes] = useState<Set<string>>(new Set(['Disease', 'Symptom', 'Treatment']));
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<{ by: (k: number) => void; fit: () => void } | null>(null);
  const filtered = useMemo(() => {
    if (!data) return null;
    const nodes = data.nodes.filter((n: any) => types.has(n.type)).map((n: any) => ({ ...n }));
    const ids = new Set(nodes.map((n: any) => n.id));
    return { nodes, links: data.edges.filter((e: any) => ids.has(e.source) && ids.has(e.target)).map((e: any) => ({ ...e })) };
  }, [data, types]);

  useEffect(() => {
    if (!filtered || !svgRef.current) return;
    const svg = d3.select(svgRef.current); svg.selectAll('*').remove();
    const W = 1000, H = 760; const g = svg.append('g');
    // wheel zooms only with Ctrl/Cmd and touch pans only with two fingers, so the page always scrolls
    const zoom = d3.zoom<SVGSVGElement, unknown>().scaleExtent([0.3, 4])
      .filter((e: any) => (e.type === 'wheel' ? e.ctrlKey || e.metaKey : e.type.startsWith('touch') ? (e.touches?.length ?? 0) > 1 : !e.button))
      .on('zoom', (e) => { g.attr('transform', e.transform); rescale(e.transform.k); });
    svg.call(zoom as any);
    const sim = d3.forceSimulation(filtered.nodes as any)
      .force('link', d3.forceLink(filtered.links as any).id((d: any) => d.id).distance((l: any) => (l.relation === 'indicatesDisease' ? 70 : 55)).strength(0.5))
      .force('charge', d3.forceManyBody().strength((d: any) => (d.type === 'Disease' ? -900 : -160))).force('center', d3.forceCenter(W / 2, H / 2))
      .force('x', d3.forceX(W / 2).strength(0.07)).force('y', d3.forceY(H / 2).strength(0.1))
      .force('collide', d3.forceCollide().radius((d: any) => (d.type === 'Disease' ? 46 : 13)).strength(0.9));
    const link = g.append('g').selectAll('line').data(filtered.links).join('line')
      .style('stroke', (d: any) => (d.relation === 'differentialOf' ? '#F59E0B' : 'var(--color-ink-300)')).attr('stroke-width', (d: any) => (d.weight ? 0.5 + d.weight * 1.6 : 0.9))
      .attr('stroke-dasharray', (d: any) => (d.relation === 'differentialOf' ? '4 3' : null));
    const node = g.append('g').selectAll('g').data(filtered.nodes).join('g').style('cursor', 'pointer')
      .on('click', (_e: any, d: any) => api.get(`/api/knowledge-graph/node/${encodeURIComponent(d.id)}`).then(onSelect))
      .call(d3.drag<any, any>().filter((e: any) => !e.touches && !e.button).on('start', (e, d) => { if (!e.active) sim.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on('drag', (e, d) => { d.fx = e.x; d.fy = e.y; }).on('end', (e, d) => { if (!e.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }) as any);
    node.style('touch-action', 'pan-y');
    node.filter((d: any) => d.type === 'Disease').raise();   // disease nodes and labels on top   // finger swipes on a node still scroll the page
    node.append('circle').attr('r', (d: any) => (d.type === 'Disease' ? 15 : 7)).style('fill', (d: any) => TYPE_COLOR[d.type] || 'var(--color-ink-400)')
      .style('stroke', 'var(--color-surface)').attr('stroke-width', 2).attr('opacity', (d: any) => (d.type === 'Disease' && !d.classifier_supported ? 0.55 : 1));
    node.append('text').text((d: any) => (d.type === 'Disease' || d.type === 'Symptom' ? d.label : '')).attr('x', (d: any) => (d.type === 'Disease' ? 19 : 10)).attr('y', 4)
      .attr('font-size', (d: any) => (d.type === 'Disease' ? 13 : 10.5)).style('fill', (d: any) => (d.type === 'Disease' ? 'var(--color-ink-900)' : 'var(--color-ink-500)'))
      .attr('font-weight', (d: any) => (d.type === 'Disease' ? 600 : 400)).style('pointer-events', 'none')
      .style('paint-order', 'stroke').style('stroke', 'var(--color-surface)').style('stroke-linejoin', 'round');
    node.append('title').text((d: any) => `${d.type}: ${d.label}`);
    // labels keep a constant on-screen size; symptom labels appear on hover or when zoomed in
    const texts = node.selectAll<SVGTextElement, any>('text');
    let curK = 1;
    function rescale(k: number) {
      curK = k; const sc = (svgRef.current?.clientWidth || 1000) / W * k;
      texts.attr('font-size', (d: any) => (d.type === 'Disease' ? 12.5 : 11) / sc).attr('stroke-width', 3.5 / sc).attr('x', (d: any) => (d.type === 'Disease' ? 19 : 10) + 3 / sc)
        .attr('opacity', (d: any) => (d.type === 'Disease' || sc >= 1.05 ? 1 : 0));
    }
    node.on('mouseenter', function () { d3.select(this).select('text').attr('opacity', 1).raise(); d3.select(this).raise(); })
      .on('mouseleave', () => rescale(curK));
    rescale(1);
    sim.on('tick', () => {
      filtered.nodes.forEach((d: any) => { d.x = Math.max(30, Math.min(W - 150, d.x)); d.y = Math.max(20, Math.min(H - 20, d.y)); });
      link.attr('x1', (d: any) => d.source.x).attr('y1', (d: any) => d.source.y).attr('x2', (d: any) => d.target.x).attr('y2', (d: any) => d.target.y);
      node.attr('transform', (d: any) => `translate(${d.x},${d.y})`);
    });
    const fit = () => {
      const xs = filtered.nodes.map((d: any) => d.x), ys = filtered.nodes.map((d: any) => d.y); if (!xs.length) return;
      const x0 = Math.min(...xs) - 30, x1 = Math.max(...xs) + 140, y0 = Math.min(...ys) - 30, y1 = Math.max(...ys) + 30;
      const k = Math.min(2.2, W / (x1 - x0), H / (y1 - y0));
      svg.transition().duration(600).call(zoom.transform as any, d3.zoomIdentity.translate(W / 2 - k * (x0 + x1) / 2, H / 2 - k * (y0 + y1) / 2).scale(k));
    };
    sim.on('end', fit);
    zoomRef.current = { by: (k: number) => svg.transition().duration(250).call(zoom.scaleBy as any, k), fit };
    const tid = setTimeout(fit, 1600);
    return () => { sim.stop(); clearTimeout(tid); };
  }, [filtered]);

  const toggle = (t: string) => { const s = new Set(types); s.has(t) ? s.delete(t) : s.add(t); setTypes(s); };
  return (
    <div className="tile p-0 overflow-hidden relative">
      <div className="flex flex-wrap gap-1.5 p-3">
        {Object.entries(TYPE_COLOR).slice(0, 5).map(([t, c]) => (
          <button key={t} type="button" onClick={() => toggle(t)} aria-pressed={types.has(t)} className={cx('pill !h-6 !text-[11px] transition-opacity', !types.has(t) && 'opacity-45')}>
            <span className="size-2 rounded-full" style={{ background: c }} />{t.replace(/([a-z])([A-Z])/g, '$1 $2')}{data?.counts?.[t] !== undefined && <span className="text-ink-400 tabular-nums">{data.counts[t]}</span>}
          </button>
        ))}
      </div>
      {loading ? <Skeleton className="h-[420px] md:h-[520px] w-full !rounded-none" /> : <svg ref={svgRef} viewBox="0 0 1000 760" className="w-full h-[420px] md:h-[520px] [touch-action:pan-y] bg-surface rounded-[18px] grain" role="img" aria-label="Interactive knowledge graph" />}
      {!loading && (
        <div className="absolute right-3 top-14 flex flex-col rounded-xl border border-ink-200 bg-surface overflow-hidden divide-y divide-ink-200">
          {[[<LuPlus key="p" className="size-3.5" />, 'Zoom in', () => zoomRef.current?.by(1.3)], [<LuMinus key="m" className="size-3.5" />, 'Zoom out', () => zoomRef.current?.by(1 / 1.3)], [<LuMaximize2 key="f" className="size-3" />, 'Fit', () => zoomRef.current?.fit()]].map(([ic, l, f]: any) => (
            <button key={l} type="button" className="grid place-items-center size-7 text-ink-600 hover:bg-ink-100" onClick={f} aria-label={l}>{ic}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function Library() {
  const { data: src } = useApi<any>('/api/rag/sources');
  const [d, setD] = useState('');
  const diseases = useMemo(() => Array.from(new Set<string>((src?.chunks || []).map((c: any) => c.disease))), [src]);
  const [n, setN] = useState(6);
  const all = (src?.chunks || []).filter((c: any) => !d || c.disease === d);
  const chunks = all.slice(0, n);
  return (
    <div className="mt-3 tile p-2">
      <div className="flex flex-wrap items-center gap-1 px-2 pt-1 pb-2">
        <div className="text-[13px] font-medium mr-auto px-1">Library <span className="text-ink-500 font-normal text-[11.5px]">· {src?.n_chunks ?? '—'} passages · {src?.vector_store ?? ''}</span></div>
        {['', ...diseases].map((x) => <button key={x || 'all'} type="button" onClick={() => { setD(x); setN(6); }} className={cx('h-7 px-3 rounded-full text-[11px] whitespace-nowrap', d === x ? 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E]' : 'text-ink-500 hover:bg-surface hover:text-ink-900')}>{x || 'All'}</button>)}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2 p-1">
        {chunks.map((c: any) => (
          <article key={c.id} className="rounded-[18px] bg-surface p-3.5">
            <div className="flex flex-wrap gap-1 text-[10.5px]"><span className="tag !h-5 !bg-brand-100 !text-brand-800">{c.disease}</span><span className="tag !h-5">{c.section}</span></div>
            <p className="mt-2 text-[12px] text-ink-600 leading-relaxed line-clamp-4">{c.text}</p>
            <a href={c.source_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] link max-w-full"><span className="truncate">{c.source_title}</span><LuExternalLink className="size-3 shrink-0" /></a>
          </article>
        ))}
      </div>
      {all.length > n && <button type="button" onClick={() => setN((x) => x + 9)} className="my-2 mx-auto block text-[11.5px] font-medium text-ink-600 hover:text-ink-900">Show more · {all.length - n} left</button>}
    </div>
  );
}

export function Knowledge() {
  const [node, setNode] = useState<any>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  const ask = async (question = q) => {
    if (!question.trim()) return;
    setBusy(true); setErr(null);
    try { setRes(await api.post('/api/rag/query', { question, k: 4, disease: null })); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return (
    <Block id="knowledge" tag="RAG · knowledge graph" grey="Every answer" dark="has a source." aside="The dermatologist agent checks each diagnosis against a knowledge graph and a cited retrieval base.">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-3 items-start">
        <div className="space-y-3">
          <Graph onSelect={setNode} />
          {node ? (
            <div className="tile p-4 animate-fade-up">
              <div className="flex items-baseline justify-between gap-2"><div className="text-[14px] font-semibold">{node.label}</div><span className="text-[11px] text-ink-500">{node.type}</span></div>
              {(node.summary || node.description) && <p className="mt-1 text-[12.5px] text-ink-600">{node.summary || node.description}</p>}
              <div className="mt-2 flex flex-wrap gap-1">{(node.neighbours || []).slice(0, 12).map((n: any, i: number) => <span key={i} className="mono-tag">{n.label}</span>)}</div>
            </div>
          ) : <p className="text-[11.5px] text-ink-500 px-1">Hover a node for its name, click for details · zoom in for every label · Ctrl + scroll to zoom.</p>}
        </div>

        <div className="tile p-4 md:p-5">
          <div className="text-[13.5px] font-semibold">Ask the knowledge base</div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <div className="relative flex-1"><LuSearch className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-ink-400" /><input className="input !pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about a skin condition…" aria-label="Question" /></div>
            <button className="btn-primary !px-4" disabled={busy || !q.trim()}>{busy ? <LuLoaderCircle className="size-4 animate-spin" /> : 'Ask'}</button>
          </form>
          <div className="mt-2.5 flex flex-wrap gap-1.5">{EXAMPLES.map((e) => <button key={e} type="button" disabled={busy} onClick={() => { setQ(e); ask(e); }} className="pill !h-6 !text-[11px] hover:border-ink-400">{e}</button>)}</div>
          <div className="mt-3"><ErrorBox error={err} /></div>
          {res ? (
            <div className="mt-4 animate-fade-up">
              <p className="text-[13px] leading-relaxed whitespace-pre-line text-ink-800 max-h-56 overflow-y-auto scrollbar-thin pr-1">{res.answer}</p>
              <div className="mt-4 label-xs">Sources</div>
              <ol className="mt-2 space-y-1.5">
                {res.references.map((r: any) => (
                  <li key={r.id || r.n} className="text-[12px] flex gap-2"><span className="text-ink-400 tabular-nums">[{r.n}]</span>
                    <a href={r.source_url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 min-w-0"><span className="truncate">{r.source_title}</span><LuExternalLink className="size-3 shrink-0" /></a></li>
                ))}
              </ol>
              <div className="mt-3 text-[11px] text-ink-400">{res.generator}</div>
            </div>
          ) : !busy && (
            <div className="mt-5 rounded-2xl bg-surface p-5 text-center text-[12px] text-ink-500">Answers come with numbered citations.<LuArrowUpRight className="inline size-3 ml-1" /></div>
          )}
        </div>
      </div>
      <Library />
    </Block>
  );
}

import React, { useState } from 'react';
import { LuArrowUpRight, LuDownload, LuLoaderCircle, LuRefreshCw } from 'react-icons/lu';
import { AnimatedValue, cx, ErrorBox, Skeleton } from '../components/ui';
import { api, fileUrl, fmt } from '../lib/api';
import { useApi } from '../lib/hooks';
import { Block } from './Shell';
import { scrollToId, setCase, useCase } from './store';

const EXPORTS = [['pdf', 'full', 'Full report', 'PDF'], ['csv', 'scenarios', 'Scenario runs', 'CSV'], ['csv', 'cases', 'Case history', 'CSV'], ['json', 'full', 'Analytics', 'JSON']] as const;

export function Records() {
  const { data: an } = useApi<any>('/api/analytics');
  const kase = useCase();
  const cases = useApi<any[]>('/api/cases', [kase?.case_id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tm = an?.model?.test_metrics;
  const ev = an?.model;
  const metrics = [
    ['Test accuracy', fmt.pct(tm?.accuracy)], ['Macro F1', fmt.num(tm?.macro_f1, 2)],
    ['ROC-AUC', fmt.num(tm?.roc_auc_ovr_macro_eligible, 2)], ['Conformal coverage', fmt.pct(ev?.conformal?.test_empirical_coverage)],
  ];
  const open = async (id: string) => {
    try { setCase(await api.get(`/api/cases/${id}`)); scrollToId('scan'); } catch (e: any) { setErr(e.message); }
  };
  const exp = async (f: string, c: string) => {
    setBusy(f + c); setErr(null);
    try { await api.download('/api/reports/export', { format: f, content: c }, `dermagents.${f}`); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };
  const [q, setQ] = useState('');
  const [n, setN] = useState(8);
  const match = (cases.data || []).filter((r) => !q || `${r.ai_prediction} ${r.final_diagnosis} ${r.decision} ${r.outcome ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const rows = match.slice(0, n);
  return (
    <Block id="records" tag="Case history" grey="Every case," dark="on record." aside="Held-out model metrics, every stored case and downloadable reports. Click a case to reopen it.">
      <ErrorBox error={err} />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {metrics.map(([l, v]) => <div key={l} className="tile px-5 py-4"><div className="text-[11.5px] text-ink-500">{l}</div><div className="mt-1 text-[30px] font-medium tracking-[-0.04em] tabular-nums"><AnimatedValue value={v} /></div></div>)}
      </div>

      <div className="mt-3 grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3 items-start">
        <div className="tile p-2 overflow-hidden">
          <div className="flex items-center justify-between px-3 h-10">
            <div className="text-[13px] font-medium">Cases <span className="text-[11.5px] text-ink-500 font-normal">· {cases.data?.length ?? 0}</span></div>
            <input className="input !h-8 !w-40 ml-auto mr-2 text-[12px]" placeholder="Search…" value={q} onChange={(e) => { setQ(e.target.value); setN(8); }} aria-label="Search cases" />
            <button type="button" className="text-ink-500 hover:text-ink-900" onClick={cases.reload} aria-label="Refresh cases"><LuRefreshCw className={cx('size-3.5', cases.loading && 'animate-spin')} /></button>
          </div>
          {cases.loading && !cases.data ? <div className="p-4 space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
            : !rows.length ? <div className="p-8 text-center text-[12.5px] text-ink-500">No cases yet. Run a scan above.</div> : (
              <div className="overflow-x-auto scrollbar-thin rounded-[18px] bg-surface">
                <table className="w-full text-[12px]">
                  <thead><tr className="text-left text-[11px] text-ink-500">{['Time', 'AI', 'Final', 'Decision', 'Outcome', ''].map((h) => <th key={h} className="sticky top-0 bg-surface font-medium px-4 py-2.5 border-b border-ink-100 whitespace-nowrap">{h}</th>)}</tr></thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id} onClick={() => open(r.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && open(r.id)} className={cx('cursor-pointer transition-colors hover:bg-ink-50', kase?.case_id === r.id && 'bg-brand-50')}>
                        <td className="px-4 py-2.5 border-b border-ink-100 whitespace-nowrap text-ink-500 tabular-nums">{new Date(r.created * 1000).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                        <td className="px-4 py-2.5 border-b border-ink-100 whitespace-nowrap">{r.ai_prediction || '—'} <span className="text-ink-400 tabular-nums">{r.ai_confidence != null ? fmt.pct(r.ai_confidence, 0) : ''}</span></td>
                        <td className="px-4 py-2.5 border-b border-ink-100 whitespace-nowrap font-medium">{r.final_diagnosis || 'Referral'}</td>
                        <td className="px-4 py-2.5 border-b border-ink-100 whitespace-nowrap text-ink-600">{String(r.decision || '').replace(/_/g, ' ')}</td>
                        <td className="px-4 py-2.5 border-b border-ink-100 whitespace-nowrap text-ink-600">{r.improved === null ? '—' : r.improved ? 'improved' : 'not improved'}</td>
                        <td className="px-4 py-2.5 border-b border-ink-100 text-ink-400"><LuArrowUpRight className="size-3.5" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          {match.length > n && <button type="button" onClick={() => setN((x) => x + 12)} className="mt-2 mb-1 mx-auto block text-[11.5px] font-medium text-ink-600 hover:text-ink-900">Show more · {match.length - n} left</button>}
        </div>

        <div className="space-y-3">
          <div className="tile p-4">
            <div className="text-[13px] font-medium mb-3">Downloads</div>
            <div className="grid grid-cols-2 gap-2">
              {EXPORTS.map(([f, c, t, tag]) => (
                <button key={f + c} type="button" disabled={!!busy} onClick={() => exp(f, c)} className="group text-left rounded-2xl bg-surface p-3 hover:shadow-[0_6px_20px_-10px_rgba(0,0,0,0.25)] transition-shadow disabled:opacity-50">
                  <div className="flex items-center justify-between"><span className="mono-tag">{tag}</span>{busy === f + c ? <LuLoaderCircle className="size-3.5 animate-spin text-ink-500" /> : <LuDownload className="size-3.5 text-ink-400 group-hover:text-ink-900" />}</div>
                  <div className="mt-2 text-[12.5px] font-medium">{t}</div>
                </button>
              ))}
            </div>
          </div>
          <details className="tile p-0 group overflow-hidden">
            <summary className="cursor-pointer list-none flex items-center justify-between px-4 h-11 text-[13px] font-medium">Confusion matrix<span className="text-[11.5px] text-ink-500 group-open:hidden">show</span></summary>
            <img src={fileUrl('model', 'confusion_matrix.png')} alt="Confusion matrix of the classifier on the test split" className="w-full bg-white border-t border-ink-200" loading="lazy" />
          </details>
        </div>
      </div>
    </Block>
  );
}

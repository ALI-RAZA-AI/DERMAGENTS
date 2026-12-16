import React, { useState } from 'react';
import { LuArrowUpRight, LuCheck, LuLoaderCircle } from 'react-icons/lu';
import { SymptomPicker } from '../components/SymptomPicker';
import { cx, ErrorBox } from '../components/ui';
import { api } from '../lib/api';
import { useApi, useMeta } from '../lib/hooks';
import { Block } from './Shell';
import { scrollToId, setPatient, useCase, usePatient } from './store';

export function Patients() {
  const meta = useMeta();
  const kase = useCase();
  const current = usePatient();
  const roster = useApi<any[]>('/api/patients?limit=50', [kase?.case_id]);
  const [f, setF] = useState({ name: '', age: 32, gender: 'unspecified', severity: 'moderate', history: '' });
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [allSym, setAllSym] = useState(false);
  const [rows, setRows] = useState(6);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: k === 'age' ? Number(e.target.value) : e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const p = await api.post('/api/patients', { ...f, name: f.name || null, symptoms });
      setSaved(p.id); roster.reload();
      const rec = await api.get(`/api/patients/${p.id}`);
      setPatient(rec);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const scan = (p: any) => { setPatient(p); scrollToId('scan'); };
  const label = (id: string) => meta?.symptoms.find((s) => s.id === id)?.label || id;

  return (
    <Block id="patients" tag="Patient data" grey="Every patient." dark="One record." aside="Synthetic patients only. Register one, then scan them; every case links back to the record.">
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] gap-3">
        <div className="relative rounded-[22px] bg-white overflow-hidden min-h-[560px] lg:min-h-0">
          <img src="/img/face-anatomy.jpg" alt="Face anatomy: facial arteries and muscles" className="absolute inset-0 size-full object-contain object-top bg-white" />
          <div className="absolute left-3 right-3 bottom-3 rounded-[18px] bg-white/80 backdrop-blur-md p-4 text-[#111113] shadow-[0_10px_40px_-20px_rgba(0,0,0,0.35)]">
            <div className="text-[10.5px] uppercase tracking-[0.16em] text-[#74767C]">Patient Agent</div>
            <div className="mt-1 text-[17px] font-medium tracking-[-0.03em] leading-tight">Symptoms, severity and history travel with every photo.</div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
              {[['Patients', roster.data?.length ?? '—'], ['Scanned', roster.data?.filter((p) => p.n_cases > 0).length ?? '—'], ['Symptoms', meta?.symptoms.length ?? '—']].map(([l, v]) => (
                <div key={l as string} className="rounded-2xl bg-black/[0.05] px-3 py-2"><div className="text-[18px] font-medium tabular-nums">{v}</div><div className="text-[#74767C]">{l}</div></div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 min-w-0">
          <form onSubmit={save} className="tile p-4 md:p-5">
            <div className="flex items-center justify-between"><div className="text-[13px] font-medium">Register a patient</div>{saved && <span className="tag !bg-brand-100 !text-brand-800"><LuCheck className="size-3 mr-1" />saved · selected for scan</span>}</div>
            <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
              <label className="col-span-2"><span className="label-xs">Name (optional)</span><input className="input mt-1" value={f.name} onChange={set('name')} maxLength={80} placeholder="Synthetic patient" /></label>
              <label><span className="label-xs">Age</span><input className="input mt-1" type="number" min={0} max={120} value={f.age} onChange={set('age')} required /></label>
              <label><span className="label-xs">Severity</span><select className="input mt-1" value={f.severity} onChange={set('severity')}>{['mild', 'moderate', 'severe'].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
              <label className="col-span-2 md:col-span-1"><span className="label-xs">Gender</span><select className="input mt-1" value={f.gender} onChange={set('gender')}>{['unspecified', 'female', 'male', 'other'].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
              <label className="col-span-2 md:col-span-3"><span className="label-xs">History</span><input className="input mt-1" value={f.history} onChange={set('history')} maxLength={500} placeholder="e.g. worse in winter" /></label>
            </div>
            <div className="mt-3"><span className="label-xs">Symptoms · {symptoms.length}</span><div className={cx('relative mt-1.5 [&_.chip]:!text-[11px] [&_.chip]:!py-0.5', !allSym && 'max-h-[84px] overflow-hidden')}><SymptomPicker meta={meta} value={symptoms} onChange={setSymptoms} />{!allSym && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-ink-50 to-transparent" />}</div>
              <button type="button" onClick={() => setAllSym((v) => !v)} className="mt-1.5 text-[11.5px] font-medium text-ink-600 hover:text-ink-900">{allSym ? 'Show fewer' : `Show all ${meta?.symptoms?.length ?? ''} symptoms`}</button></div>
            <div className="mt-4 flex items-center gap-3">
              <button className="arrow-btn" disabled={busy}>{busy ? 'Saving…' : 'Register'}<span className="arrow-dot">{busy ? <LuLoaderCircle className="size-3.5 animate-spin" /> : <LuArrowUpRight className="size-3.5" />}</span></button>
              <ErrorBox error={err} />
            </div>
          </form>

          <div className="tile p-2">
            <div className="flex items-center justify-between px-3 pt-2 pb-2"><div className="text-[13px] font-medium">Roster</div><span className="text-[11px] text-ink-500">{roster.data?.length ?? 0} records</span></div>
            <div className="overflow-x-auto scrollbar-thin rounded-[18px] bg-surface">
              {!roster.data?.length ? <div className="p-6 text-center text-[12px] text-ink-500">No patients yet.</div> : (
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-surface"><tr className="text-left text-[10.5px] uppercase tracking-wider text-ink-400">{['Patient', 'Age', 'Severity', 'Symptoms', 'Cases', 'Last result', ''].map((h) => <th key={h} className="font-medium px-3 py-2 whitespace-nowrap">{h}</th>)}</tr></thead>
                  <tbody>
                    {roster.data.slice(0, rows).map((p) => (
                      <tr key={p.id} className={cx('border-t border-ink-100 transition-colors hover:bg-ink-50', current?.id === p.id && 'bg-brand-50')}>
                        <td className="px-3 py-2 font-medium whitespace-nowrap">{p.name || `P-${p.id.slice(0, 5)}`}</td>
                        <td className="px-3 py-2 tabular-nums">{p.age}</td>
                        <td className="px-3 py-2 capitalize">{p.severity}</td>
                        <td className="px-3 py-2 text-ink-500 max-w-[220px] truncate" title={p.symptoms.map(label).join(', ')}>{p.symptoms.map(label).join(', ') || '—'}</td>
                        <td className="px-3 py-2 tabular-nums">{p.n_cases}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{p.last_diagnosis || (p.n_cases ? 'Referral' : '—')}</td>
                        <td className="px-2 py-1.5 text-right"><button type="button" onClick={() => scan(p)} className="h-7 px-3 rounded-full bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E] text-[11px]">Scan</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {(roster.data?.length ?? 0) > rows && <button type="button" onClick={() => setRows((r) => r + 10)} className="mt-2 mx-auto block text-[11.5px] font-medium text-ink-600 hover:text-ink-900">Show more · {(roster.data?.length ?? 0) - rows} left</button>}
          </div>
        </div>
      </div>
    </Block>
  );
}

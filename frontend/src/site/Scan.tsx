import React, { useEffect, useRef, useState } from 'react';
import { LuArrowUpRight, LuImagePlus, LuScanSearch, LuShieldAlert, LuUserCog, LuX } from 'react-icons/lu';
import { PredictionCard, References, ReviewCard, TreatmentCard } from '../components/CaseView';
import { SymptomPicker } from '../components/SymptomPicker';
import { cx, ErrorBox } from '../components/ui';
import { api, API_BASE } from '../lib/api';
import { useApi, useMeta } from '../lib/hooks';
import { Block } from './Shell';
import { scrollToId, setCase, setPatient, useCase, usePatient } from './store';

const SHOTS = [[0, 'Zero'], [1, 'One'], [3, 'Few'], [8, 'Multi']] as const;
const DECISION: Record<string, string> = { accept: 'AI accepted', reject: 'AI rejected', further_assessment: 'Further assessment', human_override: 'Clinician override' };
const STEPS = ['Patient', 'Clinic', 'AI Diagnostic', 'Dermatologist', 'Treatment'];

function Working({ label }: { label: string }) {
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((x) => (x + 1) % STEPS.length), 520); return () => clearInterval(t); }, []);
  return (
    <div className="tile p-6 grid place-items-center min-h-[340px] text-center" role="status" aria-live="polite">
      <div className="relative size-16">
        <span className="absolute inset-0 rounded-full border border-ink-200" />
        <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-brand-500 animate-spin" />
        <LuScanSearch className="absolute inset-0 m-auto size-6 text-ink-700" />
      </div>
      <div className="mt-4 text-[13.5px] font-medium">{label}</div>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {STEPS.map((s, k) => <span key={s} className={cx('pill !h-6 !text-[11px] transition-colors duration-300', k === i && '!bg-ink-900 !text-white dark:!bg-white dark:!text-[#0B0C0E]')}>{s}</span>)}
      </div>
    </div>
  );
}

export function Scan() {
  const meta = useMeta();
  const { data: demos } = useApi<any[]>('/api/demo-images');
  const kase = useCase();
  const patient = usePatient();
  const [file, setFile] = useState<File | null>(null);
  const [demo, setDemo] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [age, setAge] = useState(30);
  const [severity, setSeverity] = useState('moderate');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [shots, setShots] = useState(3);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ov, setOv] = useState({ decision: 'reject', final_diagnosis: '' });
  const [allSym, setAllSym] = useState(false);
  const drop = useRef<HTMLLabelElement>(null);
  const out = useRef<HTMLDivElement>(null);

  useEffect(() => { if (!file) return; const u = URL.createObjectURL(file); setPreview(u); return () => URL.revokeObjectURL(u); }, [file]);
  useEffect(() => { if (patient) { setAge(patient.age); setSeverity(patient.severity); setSymptoms(patient.symptoms || []); } }, [patient]);
  const pickFile = (f?: File | null) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|bmp)$/.test(f.type)) { setErr('Please choose a JPEG, PNG, WEBP or BMP image.'); return; }
    if (f.size > 8 * 1024 * 1024) { setErr('Image must be 8 MB or smaller.'); return; }
    setErr(null); setFile(f); setDemo(null);
  };
  const pickDemo = (name: string) => { setDemo(name); setFile(null); setPreview(`${API_BASE}/api/demo-images/${name}`); setErr(null); };
  // preselect a test image so the first Run always has a photo
  useEffect(() => { if (demos?.length && !file && !demo) pickDemo(demos[0].file); }, [demos]); // eslint-disable-line
  const ready = !!(file || demo || symptoms.length);

  const run = async (override?: any) => {
    setBusy(override ? 'Re-running with your override' : 'Agents are reasoning'); setErr(null);
    if (window.innerWidth < 1024) out.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const fd = new FormData();
      if (file) fd.append('image', file); else if (demo) fd.append('demo_image', demo);
      if (patient && !override) fd.append('patient_id', patient.id);
      else fd.append('patient', JSON.stringify({ age: Number(age), severity, gender: patient?.gender || 'unspecified', symptoms, name: patient?.name || undefined }));
      fd.append('shots', String(shots));
      if (override) fd.append('override', JSON.stringify({ ...override, reviewer: 'clinician (UI)' }));
      setCase(await api.form('/api/agents/run', fd));
    } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };

  const final = kase?.final_diagnosis;
  return (
    <Block id="scan" tag="Skin scan" grey="Upload a photo." dark="Five agents answer." aside="The AI agent classifies, the dermatologist agent reviews, the treatment agent plans care.">
      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-4 items-start">
        {/* ---------------- input */}
        <div className="tile p-4 space-y-4 min-w-0">
          {patient && (
            <div className="flex items-center gap-2 rounded-2xl bg-surface px-3 py-2 text-[12px]">
              <span className="grid place-items-center size-7 rounded-full bg-brand-100 text-brand-800 text-[11px] font-semibold">{(patient.name || 'P')[0]}</span>
              <div className="min-w-0"><div className="font-medium truncate">{patient.name || 'Synthetic patient'}</div><div className="text-[11px] text-ink-500">{patient.age} y · {patient.severity} · {patient.symptoms.length} symptoms</div></div>
              <button type="button" className="ml-auto text-ink-400 hover:text-ink-900" onClick={() => setPatient(null)} aria-label="Clear patient"><LuX className="size-3.5" /></button>
            </div>
          )}
          <label ref={drop} htmlFor="scan-img"
            className={cx('group relative block rounded-2xl overflow-hidden cursor-pointer transition-colors aspect-[4/3]', preview ? 'bg-ink-100' : 'border border-dashed border-ink-300 hover:border-ink-500 bg-surface')}
            onDragOver={(e) => { e.preventDefault(); drop.current?.classList.add('ring-4', 'ring-brand-100'); }} onDragLeave={() => drop.current?.classList.remove('ring-4', 'ring-brand-100')}
            onDrop={(e) => { e.preventDefault(); drop.current?.classList.remove('ring-4', 'ring-brand-100'); pickFile(e.dataTransfer.files?.[0]); }}>
            {preview ? (
              <>
                <img src={preview} alt="Selected skin photo" className="absolute inset-0 size-full object-cover" />
                {busy && <div className="absolute inset-x-0 h-14 -top-14 bg-gradient-to-b from-transparent to-brand-300/70 [animation:scanline_1.4s_linear_infinite]" />}
                <span className="absolute bottom-2 left-2 pill !h-6 !text-[11px] !bg-surface/90">{file ? file.name.slice(0, 22) : 'Test image'} · replace</span>
              </>
            ) : (
              <div className="absolute inset-0 grid place-items-center text-center px-6">
                <div><LuImagePlus className="mx-auto size-6 text-ink-500" /><div className="mt-2 text-[13px] font-medium">Drop a skin photo</div><div className="text-[11.5px] text-ink-500 mt-0.5">or click · JPEG / PNG · up to 8 MB</div></div>
              </div>
            )}
            <input id="scan-img" type="file" accept="image/jpeg,image/png,image/webp,image/bmp" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>

          <div>
            <div className="label-xs mb-2">Or a test image</div>
            <div className="grid grid-cols-7 gap-1.5">
              {(demos || []).map((d) => (
                <button key={d.file} type="button" onClick={() => pickDemo(d.file)} title={`${d.label} (held-out test image)`} aria-pressed={demo === d.file}
                  className={cx('aspect-square rounded-lg overflow-hidden ring-2 ring-offset-1 ring-offset-surface transition', demo === d.file ? 'ring-ink-900 dark:ring-white' : 'ring-transparent hover:ring-ink-300')}>
                  <img src={`${API_BASE}/api/demo-images/${d.file}`} alt={d.label} className="size-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label><span className="label-xs">Age</span><input className="input mt-1" type="number" min={0} max={120} value={age} onChange={(e) => setAge(Number(e.target.value))} /></label>
            <label><span className="label-xs">Severity</span>
              <select className="input mt-1" value={severity} onChange={(e) => setSeverity(e.target.value)}>{['mild', 'moderate', 'severe'].map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></label>
          </div>

          <div>
            <div className="label-xs mb-2">Symptoms {symptoms.length > 0 && <span className="text-ink-900">· {symptoms.length}</span>}</div>
            <div className={cx('relative [&_.chip]:!text-[11.5px] [&_.chip]:!py-0.5', !allSym && 'max-h-[86px] overflow-hidden')}>
              <SymptomPicker meta={meta} value={symptoms} onChange={setSymptoms} />
              {!allSym && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-ink-50 to-transparent" />}
            </div>
            <button type="button" onClick={() => setAllSym((v) => !v)} className="mt-1.5 text-[11.5px] font-medium text-ink-600 hover:text-ink-900">{allSym ? 'Show fewer' : `Show all ${meta?.symptoms?.length ?? ''} symptoms`}</button>
          </div>

          <div>
            <div className="label-xs mb-2">Reasoning examples</div>
            <div role="radiogroup" aria-label="Number of examples" className="grid grid-cols-4 p-0.5 rounded-full bg-surface">
              {SHOTS.map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={shots === k} onClick={() => setShots(k)}
                  className={cx('h-7 rounded-full text-[11.5px] transition-all', shots === k ? 'bg-ink-900 text-white dark:bg-white dark:text-[#0B0C0E] font-medium' : 'text-ink-500 hover:text-ink-900')}>{l}-shot</button>
              ))}
            </div>
          </div>

          <button type="button" className="arrow-btn w-full justify-between disabled:opacity-60" disabled={!!busy || !ready} title={ready ? undefined : 'Pick a photo or at least one symptom'} onClick={() => run()}>
            {busy ? 'Agents working…' : 'Run the agents'}<span className="arrow-dot"><LuArrowUpRight className={cx('size-3.5', busy && 'animate-spin')} /></span>
          </button>
          <p className="flex gap-1.5 text-[11px] text-ink-400 leading-snug"><LuShieldAlert className="size-3.5 shrink-0 mt-px" />Research tool, not a diagnosis. Use test images, not real patient photos.</p>
          <ErrorBox error={err} />
        </div>

        {/* ---------------- output */}
        <div ref={out} className="min-w-0 space-y-5 scroll-mt-24">
          {busy ? <Working label={busy} /> : !kase ? (
            <div className="tile overflow-hidden">
              <div className="relative h-[260px] md:h-[340px]">
                <img src="/img/skin-layers-3d.jpg" alt="" className="absolute inset-0 size-full object-cover object-[50%_48%]" />
                <div className="absolute inset-0 bg-gradient-to-r from-ink-50 via-ink-50/70 to-transparent" />
                <div className="relative h-full flex flex-col justify-center p-6 md:p-8 max-w-xs">
                  <div className="label-xs">Waiting for a photo</div>
                  <div className="mt-2 text-[17px] font-semibold leading-snug">Results and reasoning appear here.</div>
                  <div className="mt-2 text-[12.5px] text-ink-500">Pick a test image and press Run.</div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="tile p-5 md:p-6 animate-fade-up">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="label-xs">Outcome</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2"><span className="text-[28px] font-medium tracking-[-0.04em]">{final || 'Refer for in-person review'}</span>{kase.review?.provisional && <span className="pill !h-6 !text-[11px] !border-amber-200 !text-amber-800">provisional · confirm in person</span>}</div>
                    <div className="mt-1 text-[12.5px] text-ink-500">{DECISION[kase.review?.decision] || kase.review?.decision} · {kase.route_log.length} steps · {Math.round(kase.elapsed_ms)} ms</div>
                  </div>
                  <div className="flex gap-6 text-right">
                    <div><div className="label-xs">AI</div><div className="text-[15px] font-semibold tabular-nums">{kase.ai?.confidence != null ? `${Math.round(kase.ai.confidence * 100)}%` : '—'}</div><div className="text-[11px] text-ink-500">{(kase.ai?.status || '').replace(/_/g, ' ')}</div></div>
                    <div><div className="label-xs">Self-check</div><div className="text-[15px] font-semibold tabular-nums">{kase.reasoning?.internal_feedback?.score != null ? `${Math.round(kase.reasoning.internal_feedback.score * 100)}%` : '—'}</div><div className="text-[11px] text-ink-500">checks passed</div></div>
                  </div>
                </div>
                {kase.ai?.class_probabilities && (
                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                    {Object.entries<number>(kase.ai.class_probabilities).slice(0, 4).map(([c, v], i) => (
                      <div key={c} className="text-[11.5px]">
                        <div className="flex justify-between"><span className={cx(i === 0 ? 'font-medium text-ink-900' : 'text-ink-600')}>{c}</span><span className="tabular-nums text-ink-500">{Math.round(v * 100)}%</span></div>
                        <div className="mt-1 h-1.5 rounded-full bg-ink-200 overflow-hidden"><div className={cx('h-full rounded-full transition-[width] duration-700', i === 0 ? 'bg-brand-500' : 'bg-ink-400')} style={{ width: `${Math.max(2, v * 100)}%` }} /></div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-1 text-[11px]">
                  {kase.route_log.map((n: string, i: number) => (
                    <React.Fragment key={i}>{i > 0 && <span className="w-3 h-px bg-ink-300" />}<span className="rounded-full border border-ink-200 px-2 py-0.5 text-ink-600">{n.replace(/_/g, ' ')}</span></React.Fragment>
                  ))}
                </div>
              </div>

              <button type="button" onClick={() => scrollToId('evidence')} className="w-full flex items-center justify-between rounded-full green-fill h-12 pl-5 pr-1.5 text-[12.5px] font-medium text-[#111113]">
                <span>{kase.reasoning?.communication?.n_messages ?? 0} messages between agents · see the reasoning</span>
                <span className="grid place-items-center size-9 rounded-full bg-[#111113] text-white"><LuArrowUpRight className="size-4" /></span>
              </button>

              <details className="tile p-0 group">
                <summary className="cursor-pointer list-none flex items-center justify-between px-5 h-12 text-[13px] font-medium">Clinical details<span className="text-ink-400 text-[12px] group-open:hidden">probabilities · review · care pathway · evidence</span></summary>
                <div className="px-5 pb-5 grid xl:grid-cols-2 gap-4 [&_.card]:!shadow-none">
                  {kase.ai?.status !== 'no_image' && <PredictionCard ai={kase.ai} />}
                  <ReviewCard c={kase} />
                  <TreatmentCard t={kase.treatment} f={kase.follow_up} />
                  {kase.review?.evidence?.references?.length > 0 && <References refs={kase.review.evidence.references} />}
                </div>
              </details>

              <div className="tile p-4 flex flex-wrap items-end gap-2">
                <div className="flex items-center gap-2 mr-auto text-[13px] font-medium"><LuUserCog className="size-4 text-ink-500" />Clinician override <span className="text-[11.5px] font-normal text-ink-500">external feedback</span></div>
                <select className="input !w-auto !h-8 text-[12.5px]" value={ov.decision} onChange={(e) => setOv({ ...ov, decision: e.target.value })} aria-label="Decision"><option value="accept">Accept AI</option><option value="reject">Reject AI</option></select>
                <select className="input !w-auto !h-8 text-[12.5px]" value={ov.final_diagnosis} onChange={(e) => setOv({ ...ov, final_diagnosis: e.target.value })} aria-label="Final diagnosis">
                  <option value="">Keep AI suggestion</option>{(meta?.diseases || []).map((d) => <option key={d}>{d}</option>)}
                </select>
                <button type="button" className="btn-ghost btn-sm" disabled={!!busy} onClick={() => run({ decision: ov.decision, final_diagnosis: ov.final_diagnosis || null })}>Apply</button>
              </div>
            </>
          )}
        </div>
      </div>
    </Block>
  );
}

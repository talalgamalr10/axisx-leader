'use client';
// غرفة التفكير: نسخة الموقع من prep.js، بنفس الخوارزميات ونفس الإخفاء (Esc، الخروج من الصفحة، دقيقة من غير حركة)
import { useEffect, useRef, useState } from 'react';
import {
  PrepState, Point, Case, PresentState, emptyState, blank, uid, today, avg, newPoint,
  strength, speed, schedule, objections, readiness, slope, caseCheck,
} from '@/lib/prep';

type Suggestion = { title: string; why: string };
const LV: [number, string][] = [[1, 'عادي'], [2, 'مهم'], [3, 'حرج']];
const HD: [number, string][] = [[1, 'سهلة'], [2, 'متوسطة'], [3, 'صعبة']];
const FIVE: [number, string][] = [1, 2, 3, 4, 5].map(n => [n, String(n)]);
const TABS: [string, string][] = [['plan', 'التحضير'], ['devil', 'محامي الشيطان'], ['cases', 'مواقف صعبة'], ['run', 'البروفة'], ['pocket', 'ورقة الجيب'], ['bank', 'بنك الأفكار'], ['me', 'نمطي'], ['show', 'العرض']];

export default function Meeting({ initial, suggestions }: { initial: PrepState | null; suggestions: Suggestion[] }) {
  const [S, setS] = useState<PrepState>(() => ({ ...emptyState(), ...(initial ?? {}) }));
  const [tab, setTab] = useState('plan');
  const [hid, setHid] = useState(true);
  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState<'' | 'saving' | 'saved' | 'error'>('');
  const wait = useRef<any>(null);
  const first = useRef(true);

  // الحفظ بعد نص ثانية من آخر تعديل
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    clearTimeout(wait.current); setSaving('saving');
    wait.current = setTimeout(async () => {
      try { const r = await fetch('/api/kv?key=prep', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(S) }); setSaving(r.ok ? 'saved' : 'error'); }
      catch { setSaving('error'); }
    }, 500);
  }, [S]);

  // الإخفاء: Esc، الخروج من الصفحة، دقيقة من غير حركة (إلا في البروفة)
  const tabRef = useRef(tab); tabRef.current = tab;
  useEffect(() => {
    let idle: any;
    const awake = () => { clearTimeout(idle); if (tabRef.current !== 'run') idle = setTimeout(() => setHid(true), 60000); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setHid(true); awake(); };
    const blur = () => setHid(true);
    document.addEventListener('keydown', key, true); document.addEventListener('mousemove', awake); window.addEventListener('blur', blur);
    awake();
    return () => { clearTimeout(idle); document.removeEventListener('keydown', key, true); document.removeEventListener('mousemove', awake); window.removeEventListener('blur', blur); };
  }, []);

  const up = (fn: (d: PrepState) => void) => setS(prev => { const d = structuredClone(prev); fn(d); return d; });
  const say = (t: string) => { setToast(t); setTimeout(() => setToast(''), 3000); };
  const P = S.plan;
  const r = readiness(P);

  return (
    <div className={`pr ${hid ? 'hid' : ''}`}>
      <div className="hero" style={{ marginBottom: 12 }}>
        <div className="brand" style={{ fontSize: 12, color: '#93c5fd' }}>THINKING ROOM</div>
        <div>غرفة التفكير</div>
        <b>{r.score}% جاهز</b>
        <div className="bar" style={{ margin: '8px 0' }}><i style={{ width: `${r.score}%` }} /></div>
        <div className="muted">أقوى خطوة دلوقتي: {r.next}</div>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        {TABS.map(([id, t]) => <button key={id} className={`sm ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{id === 'bank' ? `${t} (${S.bank.length})` : t}</button>)}
        <span style={{ flex: 1 }} />
        <button className="sm" onClick={() => setHid(true)}>إخفاء (Esc)</button>
        <button className="sm" onClick={() => setHid(false)}>إظهار</button>
        <span className="conf">{saving === 'saving' ? 'بيحفظ…' : saving === 'saved' ? 'اتحفظ' : saving === 'error' ? 'الحفظ فشل' : ''}</span>
      </div>
      {toast && <div className="card info" style={{ marginBottom: 10 }}>{toast}</div>}

      {tab === 'plan' && <PlanTab S={S} up={up} suggestions={suggestions} />}
      {tab === 'devil' && (
        <div className="stack">
          {!P.points.length && <div className="empty">ضيف نقط الأول.</div>}
          {P.points.map((p, i) => (
            <div key={p.id} className="card stack">
              <h3 className="ms">{p.title}</h3>
              {objections(p).map(q => <Field key={q} hint={'حد هيقول: ' + q} tag="textarea" value={p.replies?.[q] ?? ''} set={v => up(d => { d.plan.points[i].replies ??= {}; d.plan.points[i].replies[q] = v; })} />)}
            </div>
          ))}
        </div>
      )}
      {tab === 'cases' && <CasesTab S={S} up={up} />}
      {tab === 'run' && <RunTab S={S} up={up} say={say} />}
      {tab === 'pocket' && <Pocket S={S} />}
      {tab === 'bank' && <BankTab S={S} up={up} />}
      {tab === 'me' && <MeTab S={S} up={up} />}
      {tab === 'show' && <ShowTab S={S} />}
    </div>
  );
}

function Field({ hint, value, set, tag = 'input', type = 'text' }: { hint: string; value: string; set: (v: string) => void; tag?: 'input' | 'textarea'; type?: string }) {
  return (
    <div>
      <div className="muted">{hint}</div>
      {tag === 'input' ? <input className="ms" type={type} value={value} onChange={e => set(e.target.value)} /> : <textarea className="ms" value={value} onChange={e => set(e.target.value)} />}
    </div>
  );
}

function Choose({ label, options, value, set }: { label: string; options: [number, string][]; value: number; set: (v: number) => void }) {
  return <><span className="muted">{label}</span><select value={value} onChange={e => set(+e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></>;
}

type TabProps = { S: PrepState; up: (fn: (d: PrepState) => void) => void };

function PlanTab({ S, up, suggestions }: TabProps & { suggestions: Suggestion[] }) {
  const P = S.plan;
  const [dump, setDump] = useState('');
  const s = schedule(P);
  const used = new Set(P.points.map(p => p.title));
  return (
    <div className="stack">
      <div className="card stack">
        <h3>الاجتماع</h3>
        <Field hint="الهدف: عايزهم يخرجوا فاهمين أو عاملين إيه؟" value={P.goal} set={v => up(d => { d.plan.goal = v; })} />
        <Field hint="الختام: المطلوب من الكل" value={P.close} set={v => up(d => { d.plan.close = v; })} />
        <div className="row"><span className="muted">مدة الاجتماع بالدقايق</span><input type="number" min={5} value={P.total} style={{ width: 90 }} onChange={e => up(d => { d.plan.total = Math.max(5, Number(e.target.value) || 30); })} /></div>
      </div>

      <div className="card stack">
        <h3>فضّي دماغك</h3>
        <input className="ms" value={dump} placeholder="اكتب الفكرة ودوس Enter" onChange={e => setDump(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !(e.nativeEvent as any).isComposing && dump.trim()) { const t = dump.trim(); up(d => { d.plan.points.push(newPoint(t)); }); setDump(''); } }} />
        {suggestions.filter(x => !used.has(x.title)).length > 0 && (
          <div>
            <div className="muted">مقترح من الرادار:</div>
            <div className="row">{suggestions.filter(x => !used.has(x.title)).slice(0, 6).map(x => <button key={x.title} className="sm" title={x.why} onClick={() => up(d => { const p = newPoint(x.title); p.why = x.why; d.plan.points.push(p); })}>+ {x.title}</button>)}</div>
          </div>
        )}
      </div>

      {P.points.map((p, i) => {
        const st = strength(p);
        const set = (k: keyof Point) => (v: string) => up(d => { (d.plan.points[i] as any)[k] = v; });
        return (
          <div key={p.id} className="card stack">
            <Field hint="النقطة" value={p.title} set={set('title')} />
            <Field hint="ليه تهمهم؟" tag="textarea" value={p.why} set={set('why')} />
            <Field hint="مثال حقيقي" tag="textarea" value={p.example} set={set('example')} />
            <Field hint="المطلوب بعدها" value={p.action} set={set('action')} />
            <div className={st.score < 70 ? 'warn' : 'muted'}>قوة النقطة {st.score}%{st.gaps.length ? ` · ناقص: ${st.gaps.join(' / ')}` : ' · قوية'}</div>
            <div className="row">
              <Choose label="الأهمية" options={LV} value={p.prio} set={v => up(d => { d.plan.points[i].prio = v; })} />
              <Choose label="الصعوبة" options={HD} value={p.hard} set={v => up(d => { d.plan.points[i].hard = v; })} />
              <button className="sm" onClick={() => up(d => { d.bank.push(d.plan.points[i]); d.plan.points.splice(i, 1); d.plan.run = d.plan.run.filter(x => x.id !== p.id); })}>للبنك</button>
              <button className="sm ghost danger" onClick={() => { if (confirm('تمسح النقطة؟')) up(d => { d.plan.points.splice(i, 1); d.plan.run = d.plan.run.filter(x => x.id !== p.id); }); }}>حذف</button>
            </div>
          </div>
        );
      })}

      <div className="card stack">
        <h3>خطة الوقت والترتيب</h3>
        <div className="ms">
          <p>افتتاح وختام: {s.edge} د</p>
          {s.order.map((p, n) => <p key={p.id}>{n + 1}. {p.title} — {s.mins.get(p.id)} د</p>)}
          {s.cut.length > 0 && <p className="warn">مش هيلحقوا: {s.cut.map(p => p.title).join('، ')}</p>}
        </div>
        {P.points.length > 3 && <p className="warn">أكتر من 3 نقط: الحاضرين مش هيفتكروهم، انقل الأضعف للبنك.</p>}
        {s.total > 45 && <p className="warn">الاجتماع أطول من 45 دقيقة، قصّره أو حط استراحة.</p>}
        {speed(S) > 1.15 && <p className="warn">من تاريخك: بتطوّل {Math.round((speed(S) - 1) * 100)}% عن الخطة، سيب وقت احتياطي.</p>}
      </div>
    </div>
  );
}

function CasesTab({ S, up }: TabProps) {
  return (
    <div className="stack">
      <button className="primary" onClick={() => up(d => { d.cases.unshift({ id: uid(), who: '', fact: '', effect: '', ask: '', deal: '', date: today() }); })}>موقف جديد</button>
      {S.cases.length === 0 && <div className="empty">مفيش مواقف. لو عندك كلام صعب مع حد، حضّره هنا.</div>}
      {S.cases.map((k, i) => {
        const w = caseCheck(k);
        const set = (f: keyof Case) => (v: string) => up(d => { (d.cases[i] as any)[f] = v; });
        return (
          <div key={k.id} className="card stack">
            <h3>{k.date}</h3>
            <Field hint="مع مين" value={k.who} set={set('who')} />
            <Field hint="الموقف: إيه اللي حصل بالظبط وامتى؟" tag="textarea" value={k.fact} set={set('fact')} />
            <Field hint="أثره" tag="textarea" value={k.effect} set={set('effect')} />
            <Field hint="سؤال تسمع بيه منه" value={k.ask} set={set('ask')} />
            <Field hint="الاتفاق اللي عايز توصله وميعاده" value={k.deal} set={set('deal')} />
            <div className={`ms ${w.length ? 'warn' : 'good'}`}>{w.length ? w.join(' · ') : 'جاهز: ابدأ بالموقف، وبعدين الأثر، واسمع قبل ما تقترح.'}</div>
            <button className="sm ghost danger" onClick={() => { if (confirm('تمسح الموقف؟')) up(d => { d.cases.splice(i, 1); }); }}>حذف</button>
          </div>
        );
      })}
    </div>
  );
}

function RunTab({ S, up, say }: TabProps & { say: (t: string) => void }) {
  const P = S.plan, s = schedule(P);
  const [cur, setCur] = useState(0);
  const [clarity, setClarity] = useState(3);
  const [started, setStarted] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { if (!started) return; const t = setInterval(() => tick(x => x + 1), 500); return () => clearInterval(t); }, [started]);
  if (!s.order.length) return <div className="empty">ضيف نقط الأول.</div>;
  const i = Math.min(cur, s.order.length - 1), p = s.order[i], target = s.mins.get(p.id)! * 60;
  const sec = started ? Math.round((Date.now() - started) / 1000) : 0;
  const next = (n: number) => { setStarted(null); setCur((n + s.order.length) % s.order.length); };
  const go = () => {
    if (!started) { setStarted(Date.now()); return; }
    up(d => { d.plan.run = [...d.plan.run.filter(x => x.id !== p.id), { id: p.id, sec, target, clear: clarity }]; });
    say(sec > target * 1.15 ? 'طولت، اختصر المثال' : sec < target * 0.5 ? 'قصير جدا، زود مثال' : 'وقتك مظبوط');
    setClarity(3); next(i + 1);
  };
  return (
    <div className="stack">
      <div className="card stack" style={{ textAlign: 'center' }}>
        <h3>بروفة {i + 1} من {s.order.length}</h3>
        <div className="ms" style={{ fontSize: 30 }}>{p.title}</div>
        <p className="ms">{p.example}</p>
        <p className="ms">{p.action}</p>
        <div className="brand" style={{ fontSize: 34, color: sec > target ? 'var(--bad)' : 'var(--blue2)' }}>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')} / {s.mins.get(p.id)}:00</div>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Choose label="وضوحك" options={FIVE} value={clarity} set={setClarity} />
          <button className="primary" onClick={go}>{started ? 'خلصت' : 'ابدأ'}</button>
          <button className="sm" onClick={() => next(i - 1)}>السابق</button>
          <button className="sm" onClick={() => next(i + 1)}>التالي</button>
        </div>
      </div>
      {P.run.map(x => { const q = P.points.find(y => y.id === x.id); return q ? <p key={x.id} className="ms">{q.title}: {Math.round(x.sec / 6) / 10} د من {x.target / 60} · وضوح {x.clear}/5</p> : null; })}
    </div>
  );
}

function Pocket({ S }: { S: PrepState }) {
  const P = S.plan, s = schedule(P);
  return (
    <div className="card ms stack">
      <h3>الهدف: {P.goal || '—'}</h3>
      {s.order.map((p, n) => <div key={p.id}><div>{n + 1}. {p.title} ({s.mins.get(p.id)} د)</div><div className="muted">مثال: {p.example || '—'} | المطلوب: {p.action || '—'}</div></div>)}
      <h3>الختام: {P.close || '—'}</h3>
      <button className="sm" onClick={() => window.print()}>اطبعها</button>
    </div>
  );
}

function BankTab({ S, up }: TabProps) {
  const age = (p: Point) => Math.max(0, Math.round((+new Date(today()) - +new Date(p.born)) / 864e5));
  const rank = (p: Point) => p.prio * 10 + Math.min(age(p), 30);
  if (!S.bank.length) return <div className="empty">البنك فاضي. النقط اللي متقالتش هتيجي هنا.</div>;
  return (
    <div className="grid g2">
      {[...S.bank].sort((a, b) => rank(b) - rank(a)).map(p => (
        <div key={p.id} className="card stack">
          <div className="ms">{p.title}</div>
          <div className="muted">عمرها {age(p)} يوم · {LV[p.prio - 1]?.[1]}</div>
          <div className="row">
            <button className="sm primary" onClick={() => up(d => { const x = d.bank.find(y => y.id === p.id)!; x.said = false; d.bank = d.bank.filter(y => y.id !== p.id); d.plan.points.push(x); })}>هاتها للاجتماع</button>
            <button className="sm ghost danger" onClick={() => { if (confirm('تمسح الفكرة؟')) up(d => { d.bank = d.bank.filter(y => y.id !== p.id); }); }}>حذف</button>
          </div>
        </div>
      ))}
    </div>
  );
}

const NAMES = ['الوضوح', 'الالتزام بالوقت', 'تفاعلهم', 'الخروج بقرارات'];
function MeTab({ S, up }: TabProps) {
  const P = S.plan;
  const [now, setNow] = useState({ r: [3, 3, 3, 3], worked: '', change: '', minutes: '' });
  const R = S.reviews.slice(-6);
  const m6 = NAMES.map((n, i) => ({ n, a: avg(R.map(x => x.r[i])), t: slope(R.map(x => x.r[i])) }));
  const hi = S.reviews.filter(x => x.ready >= 70), lo = S.reviews.filter(x => x.ready < 70);
  const save = () => {
    if (!confirm('اللي متعلمش عليه هيروح البنك. تمام؟')) return;
    const ready = readiness(P).score;
    up(d => {
      d.reviews.push({ date: today(), ...now, ready, pace: Number(now.minutes) > 0 ? Number(now.minutes) / d.plan.total : null });
      d.bank.push(...d.plan.points.filter(p => !p.said));
      d.plan = blank();
    });
    setNow({ r: [3, 3, 3, 3], worked: '', change: '', minutes: '' });
  };
  return (
    <div className="stack">
      <div className="card stack">
        <h3>بعد الاجتماع</h3>
        {P.points.map((p, i) => (
          <label key={p.id} className="row"><input type="checkbox" style={{ width: 'auto' }} checked={p.said} onChange={e => up(d => { d.plan.points[i].said = e.target.checked; })} /><span className="ms">اتقالت: {p.title}</span></label>
        ))}
        <div className="row">{NAMES.map((n, i) => <Choose key={n} label={n} options={FIVE} value={now.r[i]} set={v => setNow(x => { const r = [...x.r]; r[i] = v; return { ...x, r }; })} />)}</div>
        <Field hint="الاجتماع أخد كام دقيقة؟" type="number" value={now.minutes} set={v => setNow(x => ({ ...x, minutes: v }))} />
        <Field hint="إيه نجح؟" tag="textarea" value={now.worked} set={v => setNow(x => ({ ...x, worked: v }))} />
        <Field hint="هتغير إيه؟" tag="textarea" value={now.change} set={v => setNow(x => ({ ...x, change: v }))} />
        <button className="primary" onClick={save}>احفظ وابدأ اجتماع جديد</button>
      </div>
      <div className="card stack">
        <h3>تحليل نمطك</h3>
        {!R.length ? <p className="muted">هيظهر بعد أول اجتماع.</p> : (
          <>
            {m6.map(x => (
              <div key={x.n}>
                <div>{x.n}: {x.a.toFixed(1)}/5 {R.length < 2 ? '' : x.t > 0.1 ? '▲ بتتحسن' : x.t < -0.1 ? '▼ بتقل' : 'ثابت'}</div>
                <div className="bar"><i style={{ width: `${x.a * 20}%` }} /></div>
              </div>
            ))}
            <p className="warn">ركز المرة الجاية على: {[...m6].sort((a, b) => a.a + a.t - (b.a + b.t))[0].n}</p>
            {hi.length >= 2 && lo.length >= 2 && <p>وإنت جاهز 70% أو أكتر متوسطك {avg(hi.map(x => avg(x.r))).toFixed(1)}، وأقل من كده {avg(lo.map(x => avg(x.r))).toFixed(1)}.</p>}
            {[...R].reverse().map((x, i) => <p key={i} className="ms">{x.date} · نجح: {x.worked || '—'} · هغير: {x.change || '—'}</p>)}
          </>
        )}
      </div>
    </div>
  );
}

// التحكم في البروجكتر: بيبعت العناوين والمطلوب بس
function ShowTab({ S }: { S: PrepState }) {
  const s = schedule(S.plan);
  const [st, setSt] = useState<PresentState | null>(null);
  const [text, setText] = useState('');
  useEffect(() => { fetch('/api/kv?key=present').then(r => r.json()).then(x => x && setSt(x)).catch(() => {}); }, []);
  const base = (): PresentState => ({ mode: 'logo', index: 0, startedAt: null, goal: S.plan.goal, close: S.plan.close, items: s.order.map(p => ({ title: p.title, action: p.action, mins: s.mins.get(p.id)! })) });
  const push = async (patch: Partial<PresentState>) => {
    const next: PresentState = { ...base(), mode: st?.mode ?? 'logo', index: st?.index ?? 0, startedAt: st?.startedAt ?? null, text: st?.text, ...patch };
    setSt(next);
    await fetch('/api/kv?key=present', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) });
  };
  const n = s.order.length;
  return (
    <div className="stack">
      <div className="card stack">
        <h3>شغّل العرض</h3>
        <p className="muted">افتح <b dir="ltr">/present</b> على الجهاز اللي متوصل بالبروجكتر، وتحكم من هنا (حتى من موبايلك). اللي بيظهر: الهدف، عناوين النقط، المطلوب، والوقت. مفيش أي حاجة من الخزنة أو الملاحظات الخاصة.</p>
        <a href="/present" target="_blank"><button>افتح شاشة العرض ←</button></a>
      </div>
      <div className="card stack">
        <div className="row">
          <button className={st?.mode === 'logo' ? 'on' : ''} onClick={() => push({ mode: 'logo' })}>اللوجو</button>
          <button className={st?.mode === 'agenda' ? 'on' : ''} onClick={() => push({ mode: 'agenda' })}>الأجندة</button>
          <button className={st?.mode === 'point' ? 'on' : ''} disabled={!n} onClick={() => push({ mode: 'point', index: 0, startedAt: Date.now() })}>ابدأ النقط</button>
          <button className={st?.mode === 'close' ? 'on' : ''} onClick={() => push({ mode: 'close' })}>الختام</button>
        </div>
        {st?.mode === 'point' && (
          <div className="row">
            <button onClick={() => push({ index: Math.max(0, st.index - 1), startedAt: Date.now() })}>← السابقة</button>
            <b>{st.index + 1} / {n}: {st.items[st.index]?.title}</b>
            <button className="primary" onClick={() => push(st.index + 1 < n ? { index: st.index + 1, startedAt: Date.now() } : { mode: 'close' })}>التالية →</button>
          </div>
        )}
        <div className="row">
          <input value={text} onChange={e => setText(e.target.value)} placeholder="اكتب جملة تظهر على الشاشة" style={{ flex: 1 }} />
          <button onClick={() => push({ mode: 'text', text })}>اعرضها</button>
        </div>
      </div>
    </div>
  );
}

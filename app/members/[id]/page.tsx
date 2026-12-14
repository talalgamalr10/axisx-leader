import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db, one, rows, getKV, configured } from '@/lib/db';
import { radar } from '@/lib/engines';
import { KINDS, QUICK, kindLabel } from '@/lib/kinds';
import { fmt, ago, todayISO } from '@/lib/dates';
import Setup from '@/components/Setup';
import PrepButton from '@/components/PrepButton';
import CoachArea from '@/components/Coach';
import {
  updateMember, setCustomField, toggleSection, markFollowed, addEntry, deleteEntry, addMemberSkill, updateMemberSkill,
  removeMemberSkill, makePlan, addPromise, closePromise,
} from '../../actions';

export const dynamic = 'force-dynamic';
const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const SECTIONS: [string, string][] = [['needs', 'محتاج منك'], ['timeline', 'الخط الزمني'], ['skills', 'المهارات والتطوير'], ['impact', 'الأثر'], ['promises', 'الوعود'], ['reviews', 'المراجعات'], ['custom', 'حقول إضافية'], ['private', 'ملاحظاتك الخاصة']];

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  if (!configured()) return <Setup />;
  const { id } = await params; const { k: filter } = await searchParams;
  const m = await one<any>(db().from('members').select('*,departments(name)').eq('id', id).maybeSingle());
  if (!m) notFound();
  const [entries, depts, members, skills, mskills, promises, tasks, fieldDefs, { states }] = await Promise.all([
    rows(db().from('entries').select('*').or(`member_id.eq.${id},related_member_id.eq.${id}`).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).limit(300)),
    rows(db().from('departments').select('id,name').order('sort')),
    rows(db().from('members').select('id,name,role').eq('status', 'active').order('name')),
    rows(db().from('skills').select('id,name').order('name')),
    rows(db().from('member_skills').select('*').eq('member_id', id)),
    rows(db().from('promises').select('*').eq('member_id', id).eq('done', false).order('due')),
    rows(db().from('tasks').select('id,title,due,status,projects(name)').eq('owner_id', id).neq('status', 'done').order('due')),
    getKV<string[]>('custom_fields', []),
    radar(),
  ]);
  const st = states.find(s => s.id === id);
  const name = (x: string) => members.find(y => y.id === x)?.name ?? '';
  const skillName = (x: string) => skills.find(y => y.id === x)?.name ?? '';
  const hidden = new Set<string>(m.hidden_sections ?? []);
  const own = entries.filter(e => e.member_id === id);
  const shown = filter ? own.filter(e => (KINDS[e.kind]?.group ?? '') === filter) : own;
  const groups = [...new Set(own.map(e => KINDS[e.kind]?.group).filter(Boolean))];
  const today = todayISO();
  const helpedOthers = entries.filter(e => e.member_id === id && e.related_member_id && e.kind === 'helped');
  const gotHelp = entries.filter(e => e.related_member_id === id && e.kind === 'helped');
  const count = (arr: any[], key: string) => Object.entries(arr.reduce((a: any, e) => { a[e[key]] = (a[e[key]] ?? 0) + 1; return a; }, {})).sort((a: any, b: any) => b[1] - a[1]);
  const reviews = own.filter(e => e.kind === 'review' || e.kind === 'one_on_one');
  const energy = own.filter(e => e.kind === 'energy').slice(0, 8).reverse();
  const customKeys = [...new Set([...fieldDefs, ...Object.keys(m.custom ?? {})])];
  const Sec = ({ k, children, title }: any) => hidden.has(k) ? null : (
    <section className="card" style={{ '--i': SECTIONS.findIndex(s => s[0] === k) } as any}>
      <div className="row between"><h2>{title}</h2><form action={toggleSection}><input type="hidden" name="id" value={id} /><input type="hidden" name="section" value={k} /><button className="ghost sm" title="إخفاء الجزء ده">إخفاء</button></form></div>
      {children}
    </section>
  );

  return (
    <main className="wrap">
      <div className="row between">
        <div>
          <div className="row"><span className={`dot ${st?.status ?? 'ok'}`} /><h1>{m.name}</h1>{m.status === 'archived' && <span className="pill">سابق</span>}</div>
          <p className="sub" style={{ marginBottom: 6 }}>{m.departments?.name ?? 'من غير قسم'} · {m.role}{m.leader_id ? ` · القائد: ${name(m.leader_id)}` : ''} · انضم {fmt(m.joined_on)}</p>
          {st && st.reasons.length > 0 && <p className={st.status === 'need' ? 'bad s' : 'good s'}>{st.reasons.join(' · ')}</p>}
        </div>
        <div className="row"><PrepButton id={id} /><form action={markFollowed}><input type="hidden" name="id" value={id} /><button>اتابعت</button></form></div>
      </div>

      <details className="card" style={{ margin: '10px 0 16px' }}>
        <summary>تعديل البيانات</summary>
        <form action={updateMember} className="grid g2" style={{ marginTop: 10 }}>
          <input type="hidden" name="id" value={id} />
          <div><label className="f">الاسم</label><input name="name" defaultValue={m.name} /></div>
          <div><label className="f">الدور</label><input name="role" defaultValue={m.role} /></div>
          <div><label className="f">القسم</label><select name="department_id" defaultValue={m.department_id ?? ''} style={{ width: '100%' }}><option value="">من غير قسم</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="f">القائد</label><select name="leader_id" defaultValue={m.leader_id ?? ''} style={{ width: '100%' }}><option value="">مفيش</option>{members.filter(x => x.id !== id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div><label className="f">شغال على إيه دلوقتي</label><input name="current_work" defaultValue={m.current_work} /></div>
          <div><label className="f">هدفه الشخصي</label><input name="goal" defaultValue={m.goal} /></div>
          <div><label className="f">تاريخ الانضمام</label><input type="date" name="joined_on" defaultValue={m.joined_on ?? ''} /></div>
          <div><label className="f">الحالة</label><select name="status" defaultValue={m.status} style={{ width: '100%' }}><option value="active">نشط</option><option value="archived">سابق (أرشيف)</option></select></div>
          <div style={{ gridColumn: '1/-1' }}><label className="f">أيام الشغل</label><div className="row">{DAYS.map((d, i) => <label key={i} className="pill"><input type="checkbox" name="work_days" value={i} defaultChecked={(m.work_days ?? []).includes(i)} style={{ width: 'auto' }} /> {d}</label>)}</div></div>
          <button className="primary" style={{ gridColumn: '1/-1' }}>احفظ</button>
        </form>
        {hidden.size > 0 && <div className="row" style={{ marginTop: 10 }}><span className="muted">أجزاء مخفية:</span>{[...hidden].map(h => <form key={h} action={toggleSection}><input type="hidden" name="id" value={id} /><input type="hidden" name="section" value={h} /><button className="sm">إظهار {SECTIONS.find(s => s[0] === h)?.[1]}</button></form>)}</div>}
      </details>

      <div className="grid g2">
        <Sec k="needs" title="محتاج منك">
          <div className="list">
            {tasks.length + promises.length === 0 && <p className="muted">مفيش حاجة مفتوحة.</p>}
            {tasks.map(t => <div key={t.id} className="row between"><span>{t.title} <span className="muted">{t.projects?.name ?? ''}</span></span><span className={t.due && t.due < today ? 'bad' : 'muted'}>{fmt(t.due)}</span></div>)}
            {promises.filter(p => p.due && p.due < today).map(p => <div key={p.id} className="bad">وعد عدّى ميعاده: {p.text}</div>)}
          </div>
          {m.current_work && <p className="muted">شغال على: {m.current_work}</p>}
        </Sec>

        <Sec k="timeline" title="الخط الزمني">
          <form action={addEntry} className="stack" style={{ marginBottom: 10 }}>
            <input type="hidden" name="member_id" value={id} />
            <div className="row">
              <select name="kind" defaultValue="note">{Object.entries(KINDS).filter(([k]) => !['review', 'moved'].includes(k)).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
              <select name="related_member_id" defaultValue=""><option value="">مع مين؟</option>{members.filter(x => x.id !== id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              <input type="date" name="occurred_on" defaultValue={today} style={{ width: 150 }} />
            </div>
            <CoachArea name="text" placeholder="اوصف الموقف: إيه اللي حصل وامتى (طاقة: اكتب من 1 لـ 5 في القيمة)" />
            <div className="row between"><input name="value" type="number" min={1} max={5} placeholder="الطاقة 1-5" style={{ width: 120 }} /><button className="primary">سجّل</button></div>
          </form>
          <div className="row" style={{ marginBottom: 8 }}>
            {QUICK.slice(0, 6).map(q => <form key={q.k} action={addEntry}><input type="hidden" name="member_id" value={id} /><input type="hidden" name="kind" value={q.k} /><button className="sm">{q.label}</button></form>)}
          </div>
          <div className="row" style={{ marginBottom: 8 }}>
            <Link href={`/members/${id}`} className={'pill ' + (!filter ? 'ok' : '')}>الكل</Link>
            {groups.map(g => <Link key={g} href={`/members/${id}?k=${encodeURIComponent(g)}`} className={'pill ' + (filter === g ? 'ok' : '')}>{g}</Link>)}
          </div>
          <div className="tl" style={{ maxHeight: 420, overflow: 'auto' }}>
            {shown.length === 0 && <p className="muted">مفيش حاجة.</p>}
            {shown.slice(0, 80).map(e => (
              <div key={e.id} className={e.value > 0 && e.kind !== 'energy' ? 'pos' : e.value < 0 ? 'neg' : ''}>
                <div className="row between"><b style={{ fontWeight: 500 }}>{kindLabel(e.kind)}{e.kind === 'energy' ? ` ${e.value}/5` : ''}{e.related_member_id ? ` · ${name(e.related_member_id)}` : ''}</b>
                  <span className="row"><span className="muted">{fmt(e.occurred_on)}</span><form action={deleteEntry}><input type="hidden" name="id" value={e.id} /><button className="ghost sm" title="امسح">×</button></form></span></div>
                {e.text && <div className="muted s">{e.text}</div>}
              </div>
            ))}
          </div>
        </Sec>

        <Sec k="skills" title="المهارات والتطوير">
          <div className="stack">
            {mskills.length === 0 && <p className="muted">ضيف المهارات اللي بتتابعها فيه.</p>}
            {mskills.sort((a, b) => Number(b.focus) - Number(a.focus)).map(x => (
              <div key={x.skill_id} className={x.focus ? 'card info' : ''} style={x.focus ? { padding: 12 } : {}}>
                <div className="row between"><b>{skillName(x.skill_id)} {x.focus && <span className="pill ok">بيتطور فيها</span>}</b><span className="muted">{Math.round(x.mastery * 100)}%</span></div>
                <div className="bar"><i style={{ width: `${x.mastery * 100}%` }} /></div>
                <form action={updateMemberSkill} className="row" style={{ marginTop: 6 }}>
                  <input type="hidden" name="member_id" value={id} /><input type="hidden" name="skill_id" value={x.skill_id} />
                  <input type="range" name="mastery" min={0} max={100} defaultValue={Math.round(x.mastery * 100)} style={{ flex: 1 }} />
                  <select name="focus" defaultValue={x.focus ? '1' : '0'}><option value="0">عادي</option><option value="1">نقطة تطوير</option></select>
                  <select name="mentor_id" defaultValue={x.mentor_id ?? ''}><option value="">المنتور</option>{members.filter(y => y.id !== id).map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select>
                  <button className="sm">احفظ</button>
                </form>
                {x.plan && <div className="muted s" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{x.plan}</div>}
                <div className="row" style={{ marginTop: 6 }}>
                  <form action={makePlan}><input type="hidden" name="member_id" value={id} /><input type="hidden" name="skill_id" value={x.skill_id} /><button className="sm">{x.plan ? 'خطة جديدة' : 'اعمل خطة تطوير'}</button></form>
                  <form action={removeMemberSkill}><input type="hidden" name="member_id" value={id} /><input type="hidden" name="skill_id" value={x.skill_id} /><button className="sm ghost danger">شيل</button></form>
                </div>
              </div>
            ))}
            <form action={addMemberSkill} className="row">
              <input type="hidden" name="member_id" value={id} />
              <input name="skill" list="skills" placeholder="مهارة (PCB، C++، شرح…)" style={{ flex: 1 }} />
              <datalist id="skills">{skills.map(s => <option key={s.id} value={s.name} />)}</datalist>
              <input name="mastery" type="number" min={0} max={100} placeholder="%" style={{ width: 80 }} />
              <button>ضيف</button>
            </form>
            <p className="muted">النسبة بتتحدث لوحدها كل ما يخلص مهمة مربوطة بالمهارة (Bayesian Knowledge Tracing).</p>
          </div>
        </Sec>

        <Sec k="impact" title="الأثر">
          <div className="grid g2">
            <div><h3>ساعد</h3>{helpedOthers.length === 0 ? <p className="muted">لسه.</p> : count(helpedOthers, 'related_member_id').map(([k, v]: any) => <div key={k}>{name(k)} <span className="muted">×{v}</span></div>)}</div>
            <div><h3>اتساعد من</h3>{gotHelp.length === 0 ? <p className="muted">لسه.</p> : count(gotHelp, 'member_id').map(([k, v]: any) => <div key={k}>{name(k)} <span className="muted">×{v}</span></div>)}</div>
          </div>
          {energy.length > 0 && <><h3 style={{ marginTop: 10 }}>الطاقة</h3><div className="row" style={{ alignItems: 'flex-end', height: 60 }}>{energy.map(e => <div key={e.id} title={`${fmt(e.occurred_on)}: ${e.value}/5`} style={{ width: 18, height: e.value * 11, background: 'linear-gradient(180deg,var(--blue2),var(--blue3))', borderRadius: 4 }} />)}</div></>}
          {st && <p className="muted">إيجابي في أسبوعين: {st.pos14} · سلبي: {st.neg14} · الاتجاه: {st.trend > 0 ? 'طالع' : st.trend < 0 ? 'نازل' : 'ثابت'}</p>}
        </Sec>

        <Sec k="promises" title="الوعود">
          <div className="list">
            {promises.map(p => (
              <div key={p.id} className="row between">
                <span>{p.by_me ? 'إنت: ' : 'هو: '}{p.text} <span className={p.due && p.due < today ? 'bad' : 'muted'}>{fmt(p.due)}</span></span>
                <span className="row">
                  <form action={closePromise}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kept" value="1" /><button className="sm">اتنفذ</button></form>
                  {!p.by_me && <form action={closePromise}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kept" value="0" /><button className="sm ghost">ما اتنفذش</button></form>}
                </span>
              </div>
            ))}
          </div>
          <form action={addPromise} className="row" style={{ marginTop: 8 }}>
            <input type="hidden" name="member_id" value={id} />
            <select name="by_me"><option value="0">هو وعد</option><option value="1">أنا وعدت</option></select>
            <input name="text" placeholder="الوعد" style={{ flex: 1 }} /><input type="date" name="due" style={{ width: 150 }} /><button>ضيف</button>
          </form>
        </Sec>

        <Sec k="reviews" title="المراجعات والقعدات">
          <div className="list">{reviews.length === 0 ? <p className="muted">لسه.</p> : reviews.map(r => <div key={r.id}><div className="row between"><b style={{ fontWeight: 500 }}>{kindLabel(r.kind)}</b><span className="muted">{fmt(r.occurred_on)}</span></div><div className="muted s">{r.text}</div></div>)}</div>
          <form action={addEntry} className="stack" style={{ marginTop: 8 }}>
            <input type="hidden" name="member_id" value={id} />
            <select name="kind"><option value="one_on_one">قعدة فردية</option><option value="review">مراجعة</option></select>
            <CoachArea name="text" placeholder="اتكلمنا في إيه؟ اتفقنا على إيه؟" />
            <button>سجّل</button>
          </form>
        </Sec>

        <Sec k="custom" title="حقول إضافية">
          <div className="list">
            {customKeys.map(key => (
              <form key={key} action={setCustomField} className="row">
                <input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={key} />
                <span style={{ width: 120 }} className="muted">{key}</span>
                <input name="value" defaultValue={m.custom?.[key] ?? ''} style={{ flex: 1 }} />
                <button className="sm">احفظ</button>
              </form>
            ))}
          </div>
          <form action={setCustomField} className="row" style={{ marginTop: 8 }}>
            <input type="hidden" name="id" value={id} />
            <input name="key" placeholder="اسم الحقل (التليفون، الجامعة…)" /><input name="value" placeholder="القيمة" /><button>ضيف حقل</button>
          </form>
          <p className="muted">أي حقل تضيفه بيظهر عند كل الأعضاء.</p>
        </Sec>

        <Sec k="private" title="ملاحظاتك الخاصة">
          <form action={updateMember} className="stack">
            <input type="hidden" name="id" value={id} />
            <CoachArea name="private_notes" defaultValue={m.private_notes} placeholder="مش بتظهر في العرض أبدًا" />
            <button>احفظ</button>
          </form>
        </Sec>
      </div>
    </main>
  );
}

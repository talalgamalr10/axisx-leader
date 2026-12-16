import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db, one, rows, getKV, configured } from '@/lib/db';
import { radar } from '@/lib/engines';
import { memberStory } from '@/lib/story';
import { KINDS, QUICK, kindLabel } from '@/lib/kinds';
import { fmt, todayISO } from '@/lib/dates';
import Setup from '@/components/Setup';
import PrepButton from '@/components/PrepButton';
import CoachArea from '@/components/Coach';
import { Avatar, Spark, Radar, Ego } from '@/components/Viz';
import { LaneRow } from '@/components/Lanes';
import { pipeline } from '@/lib/pipeline';
import FlowMap from '@/components/FlowMap';
import { memberMap } from '@/lib/maps';
import {
  updateMember, setCustomField, markFollowed, addEntry, deleteEntry, addMemberSkill, updateMemberSkill,
  removeMemberSkill, makePlan, addPromise, closePromise, memberNotesToVault,
 } from '../../actions';

export const dynamic = 'force-dynamic';
const DAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const STATUS: Record<string, string> = { need: 'محتاج انتباه', ready: 'جاهز لتحدي', ok: 'ماشي', new: 'مفيش بيانات' };
const TONE: Record<string, string> = { up: 'up', down: 'down', flat: 'flat', quiet: 'quiet' };

export default async function MemberPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ k?: string }> }) {
  if (!configured()) return <Setup />;
  const { id } = await params; const { k: filter } = await searchParams;
  const m = await one<any>(db().from('members').select('*,departments(name)').eq('id', id).maybeSingle());
  if (!m) notFound();
  const [entries, depts, members, skills, promises, tasks, fieldDefs, { states }, story] = await Promise.all([
    rows(db().from('entries').select('*').eq('member_id', id).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).limit(200)),
    rows(db().from('departments').select('id,name').order('sort')),
    rows(db().from('members').select('id,name').eq('status', 'active').order('name')),
    rows(db().from('skills').select('id,name').order('name')),
    rows(db().from('promises').select('*').eq('member_id', id).eq('done', false).order('due')),
    rows(db().from('tasks').select('id,title,due,status,projects(name)').eq('owner_id', id).neq('status', 'done').order('due')),
    getKV<string[]>('custom_fields', []),
    radar(),
    memberStory(id),
  ]);
  const [P, doneTasks] = await Promise.all([pipeline(), rows<any>(db().from('tasks').select('*').eq('owner_id', id).eq('status', 'done').order('done_at', { ascending: false }).limit(5))]);
  const lane = P.lanes.find(l => l.m.id === id);
  const st = states.find(s => s.id === id);
  const status = st?.status ?? 'new';
  const name = (x: string) => members.find(y => y.id === x)?.name ?? '';
  const today = todayISO();
  const groups = [...new Set(entries.map(e => KINDS[e.kind]?.group).filter(Boolean))];
  const shown = filter ? entries.filter(e => KINDS[e.kind]?.group === filter) : entries;
  const customKeys = [...new Set([...fieldDefs, ...Object.keys(m.custom ?? {})])];
  const open = tasks.length + promises.length;
  const chapters = story.chapters;

  return (
    <main className="wrap member">
      {/* الراس */}
      <section className="mhero">
        <Avatar name={m.name} status={status} size={76} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row"><h1 style={{ margin: 0 }}>{m.name}</h1><span className={`pill ${status}`}>{STATUS[status]}</span>{m.status === 'archived' && <span className="pill">سابق</span>}</div>
          <div className="muted">{m.departments?.name ?? 'من غير قسم'} · {m.role}{m.leader_id ? <> · <Link href={`/members/${m.leader_id}`}>{name(m.leader_id)}</Link></> : null}</div>
          <div className="headline">{story.headline}</div>
        </div>
        <form action={markFollowed}><input type="hidden" name="id" value={id} /><button className={st?.followDays === 0 ? 'on' : 'primary'}>{st?.followDays === 0 ? 'اتابع ✓' : 'اتابعت'}</button></form>
      </section>

      {/* التاسك دلوقتي والجاي */}
      {lane && <section className="card ovf"><h2>التاسك</h2><LaneRow L={lane} projects={P.projects} solo /></section>}

      {/* الخطوة الجاية */}
      <section className={`card next ${story.next.kind}`}>
        <div className="row between">
          <div><div className="label">الخطوة الجاية</div><b style={{ fontSize: 19 }}>{story.next.title}</b><div className="muted">{story.next.why}</div></div>
          <PrepButton id={id} />
        </div>
        {(m.current_work || m.goal) && <div className="row" style={{ marginTop: 10 }}>{m.current_work && <span className="pill">شغال على: {m.current_work}</span>}{m.goal && <span className="pill ok">هدفه: {m.goal}</span>}</div>}
      </section>

      {/* القصة */}
      <section className="card">
        <div className="row between"><h2>رحلته</h2><span className="muted s2">اسحب وكبّر · اضغط على أي حد يفتحه</span></div>
        <FlowMap {...memberMap(m, lane, story, doneTasks)} height={560} />
      </section>
      <section className="card">
        <div className="row between"><h2>قصته</h2><span className="muted">آخر 12 أسبوع</span></div>
        <Spark series={story.series} marks={story.shift >= 0 ? [story.series.length - 8 + story.shift] : []} />
        <div className="story">
          {chapters.map((c, i) => (
            <div key={i} className={`chap ${TONE[c.tone]}`}>
              <div className="muted" style={{ fontSize: 11 }}>{fmt(c.start)}</div>
              <b>{c.title}</b>
              {c.milestone && <div className="ms-tag">{c.milestone}</div>}
              {c.highlights.map((h, j) => <div key={j} className="hl">{h}</div>)}
            </div>
          ))}
        </div>
      </section>

      {/* الخريطة */}
      <div className="grid g2">
        <section className="card center">
          <h2>بصمته</h2>
          <Radar dims={story.dims} />
          <div className="legend"><span><i style={{ background: '#60a5fa' }} />هو</span><span><i style={{ background: '#94a3b8' }} />متوسط الفريق</span></div>
        </section>
        <section className="card center">
          <h2>علاقاته</h2>
          <Ego name={m.name} nodes={story.nodes} />
          <div className="legend"><span><i style={{ background: '#22c55e' }} />بيساعدهم</span><span><i style={{ background: '#60a5fa' }} />بيساعدوه</span><span><i style={{ background: '#f59e0b' }} />الليدر</span></div>
        </section>
      </div>

      <div className="grid g2" style={{ alignItems: 'start' }}>
        {/* السجل */}
        <section className="card">
          <h2>السجل</h2>
          <div className="row" style={{ marginBottom: 8 }}>
            {QUICK.map(q => <form key={q.k} action={addEntry}><input type="hidden" name="member_id" value={id} /><input type="hidden" name="kind" value={q.k} /><button className={`sm q ${q.value > 0 ? 'qp' : q.value < 0 ? 'qn' : ''}`}>{q.label}</button></form>)}
          </div>
          <details>
            <summary>تسجيل بالتفصيل</summary>
            <form action={addEntry} className="stack" style={{ marginTop: 8 }}>
              <input type="hidden" name="member_id" value={id} />
              <div className="row">
                <select name="kind" defaultValue="note">{Object.entries(KINDS).filter(([k, v]) => k !== 'moved' && !v.hidden).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
                <select name="related_member_id" defaultValue=""><option value="">مع مين؟</option>{members.filter(x => x.id !== id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                <input type="date" name="occurred_on" defaultValue={today} style={{ width: 150 }} />
              </div>
              <CoachArea name="text" placeholder="إيه اللي حصل؟" />
              <button className="primary">سجّل</button>
            </form>
          </details>
          <div className="row" style={{ margin: '10px 0 6px' }}>
            <Link href={`/members/${id}`} className={'pill ' + (!filter ? 'ok' : '')}>الكل</Link>
            {groups.map(g => <Link key={g} href={`/members/${id}?k=${encodeURIComponent(g)}`} className={'pill ' + (filter === g ? 'ok' : '')}>{g}</Link>)}
          </div>
          <div className="tl" style={{ maxHeight: 460, overflow: 'auto' }}>
            {shown.length === 0 && <div className="muted">فاضي</div>}
            {shown.slice(0, 80).map(e => (
              <div key={e.id} className={e.value > 0 && e.kind !== 'energy' ? 'pos' : e.value < 0 ? 'neg' : ''}>
                <div className="row between"><span>{kindLabel(e.kind)}{e.related_member_id ? ` · ${name(e.related_member_id)}` : ''}</span>
                  <span className="row"><span className="muted">{fmt(e.occurred_on)}</span><form action={deleteEntry}><input type="hidden" name="id" value={e.id} /><button className="ghost sm">×</button></form></span></div>
                {e.text && <div className="muted s">{e.text}</div>}
              </div>
            ))}
          </div>
        </section>

        <div className="stack">
          {/* المهارات */}
          <section className="card stack">
            <h2>مهاراته</h2>
            {story.skills.map((x: any) => (
              <details key={x.skill_id} className={x.focus ? 'sk focus' : 'sk'}>
                <summary>
                  <div className="row between"><span>{x.name} {x.focus && <span className="pill ok">بيتطور فيها</span>}</span><span className="muted">{Math.round(x.mastery * 100)}%</span></div>
                  <div className="bar"><i style={{ width: `${x.mastery * 100}%` }} /></div>
                </summary>
                {x.mentor && <div className="muted">ممكن يتعلم من: {x.mentor}</div>}
                {x.plan && <div className="s" style={{ whiteSpace: 'pre-wrap', margin: '6px 0' }}>{x.plan}</div>}
                <form action={updateMemberSkill} className="row" style={{ marginTop: 6 }}>
                  <input type="hidden" name="member_id" value={id} /><input type="hidden" name="skill_id" value={x.skill_id} />
                  <input type="range" name="mastery" min={0} max={100} defaultValue={Math.round(x.mastery * 100)} style={{ flex: 1 }} />
                  <select name="focus" defaultValue={x.focus ? '1' : '0'}><option value="0">عادي</option><option value="1">نقطة تطوير</option></select>
                  <select name="mentor_id" defaultValue={x.mentor_id ?? ''}><option value="">منتور</option>{members.filter(y => y.id !== id).map(y => <option key={y.id} value={y.id}>{y.name}</option>)}</select>
                  <button className="sm">احفظ</button>
                </form>
                <div className="row" style={{ marginTop: 6 }}>
                  <form action={makePlan}><input type="hidden" name="member_id" value={id} /><input type="hidden" name="skill_id" value={x.skill_id} /><button className="sm">{x.plan ? 'خطة جديدة' : 'خطة 4 أسابيع'}</button></form>
                  <form action={removeMemberSkill}><input type="hidden" name="member_id" value={id} /><input type="hidden" name="skill_id" value={x.skill_id} /><button className="sm ghost">شيل</button></form>
                </div>
              </details>
            ))}
            <form action={addMemberSkill} className="row">
              <input type="hidden" name="member_id" value={id} />
              <input name="skill" list="skills" placeholder="مهارة" style={{ flex: 1 }} />
              <datalist id="skills">{skills.map(s => <option key={s.id} value={s.name} />)}</datalist>
              <input name="mastery" type="number" min={0} max={100} placeholder="%" style={{ width: 70 }} />
              <button className="sm">ضيف</button>
            </form>
          </section>

          {/* المفتوح */}
          <section className="card">
            <h2>مفتوح معاه {open > 0 && <span className="pill">{open}</span>}</h2>
            <div className="list">
              {tasks.map(t => <div key={t.id} className="row between"><span>{t.title}</span><span className={t.due && t.due < today ? 'bad' : 'muted'}>{fmt(t.due)}</span></div>)}
              {promises.map(p => (
                <div key={p.id} className="row between">
                  <span>{p.by_me ? 'وعدك: ' : 'وعده: '}{p.text} <span className={p.due && p.due < today ? 'bad' : 'muted'}>{fmt(p.due)}</span></span>
                  <span className="row">
                    <form action={closePromise}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kept" value="1" /><button className="sm">✓</button></form>
                    {!p.by_me && <form action={closePromise}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="kept" value="0" /><button className="sm ghost">✕</button></form>}
                  </span>
                </div>
              ))}
            </div>
            <form action={addPromise} className="row" style={{ marginTop: 8 }}>
              <input type="hidden" name="member_id" value={id} />
              <select name="by_me"><option value="0">هو وعد</option><option value="1">أنا وعدت</option></select>
              <input name="text" placeholder="وعد" style={{ flex: 1 }} /><input type="date" name="due" style={{ width: 140 }} /><button className="sm">ضيف</button>
            </form>
          </section>

          {/* ملاحظاتك */}
          <section className="card">
            <h2>ملاحظاتك</h2>
            <form action={updateMember} className="stack">
              <input type="hidden" name="id" value={id} />
              <CoachArea name="private_notes" defaultValue={m.private_notes} placeholder="خاصة" />
              <div className="row between"><button className="sm">احفظ</button>
                {m.private_notes && <button className="sm ghost" formAction={memberNotesToVault} title="انقلها للخزنة">🔒 للخزنة</button>}</div>
            </form>
          </section>
        </div>
      </div>

      {/* تعديل */}
      <details className="card">
        <summary>تعديل بياناته</summary>
        <form action={updateMember} className="grid g2" style={{ marginTop: 10 }}>
          <input type="hidden" name="id" value={id} />
          <div><label className="f">الاسم</label><input name="name" defaultValue={m.name} /></div>
          <div><label className="f">الدور</label><input name="role" defaultValue={m.role} /></div>
          <div><label className="f">القسم</label><select name="department_id" defaultValue={m.department_id ?? ''} style={{ width: '100%' }}><option value="">—</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
          <div><label className="f">الليدر</label><select name="leader_id" defaultValue={m.leader_id ?? ''} style={{ width: '100%' }}><option value="">—</option>{members.filter(x => x.id !== id).map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
          <div><label className="f">شغال على</label><input name="current_work" defaultValue={m.current_work} /></div>
          <div><label className="f">هدفه</label><input name="goal" defaultValue={m.goal} /></div>
          <div><label className="f">انضم</label><input type="date" name="joined_on" defaultValue={m.joined_on ?? ''} /></div>
          <div><label className="f">الحالة</label><select name="status" defaultValue={m.status} style={{ width: '100%' }}><option value="active">نشط</option><option value="archived">سابق</option></select></div>
          <div style={{ gridColumn: '1/-1' }}><label className="f">أيام الشغل</label><div className="row">{DAYS.map((d, i) => <label key={i} className="pill"><input type="checkbox" name="work_days" value={i} defaultChecked={(m.work_days ?? []).includes(i)} style={{ width: 'auto' }} /> {d}</label>)}</div></div>
          <button className="primary" style={{ gridColumn: '1/-1' }}>احفظ</button>
        </form>
        <h3 style={{ marginTop: 14 }}>حقول إضافية</h3>
        <div className="list">
          {customKeys.map(key => (
            <form key={key} action={setCustomField} className="row">
              <input type="hidden" name="id" value={id} /><input type="hidden" name="key" value={key} />
              <span style={{ width: 110 }} className="muted">{key}</span>
              <input name="value" defaultValue={m.custom?.[key] ?? ''} style={{ flex: 1 }} />
              <button className="sm">احفظ</button>
            </form>
          ))}
        </div>
        <form action={setCustomField} className="row" style={{ marginTop: 8 }}>
          <input type="hidden" name="id" value={id} />
          <input name="key" placeholder="حقل جديد" style={{ flex: 1 }} /><input name="value" placeholder="القيمة" style={{ flex: 1 }} /><button className="sm">ضيف</button>
        </form>
      </details>
    </main>
  );
}

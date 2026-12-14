import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { radar } from '@/lib/engines';
import { todayISO, fmt } from '@/lib/dates';
import { QUICK } from '@/lib/kinds';
import Setup from '@/components/Setup';
import Feedback from '@/components/Feedback';
import { Avatar } from '@/components/Viz';
import { markFollowed, addEntry, doneReminder, inboxDone, inboxRetry } from './actions';

export const dynamic = 'force-dynamic';

export default async function Today() {
  if (!configured()) return <Setup />;
  let data;
  try { data = await radar(); } catch (e: any) { return <Setup error={e.message} />; }
  const { items, states } = data;
  const today = todayISO();
  const [tasks, reminders, inbox] = await Promise.all([
    rows(db().from('tasks').select('id,title,due,owner_id').neq('status', 'done').lte('due', today).order('due')),
    rows(db().from('reminders').select('id,text,due_on').eq('done', false).lte('due_on', today).order('due_on')),
    rows(db().from('inbox').select('id,text').in('status', ['new', 'unsure']).order('created_at', { ascending: false }).limit(5)),
  ]);
  // تابع: مرتبين بأولوية المتابعة (الحالة + أيام من آخر متابعة + الجديد)
  const follow = [...states].sort((a, b) => b.priority - a.priority);
  const done = follow.filter(s => s.followDays === 0).length;
  // قرارات: كل اللي مش عن عضو بعينه
  const decisions = items.filter(i => !['member_need', 'member_ready', 'reminder'].includes(i.kind)).slice(0, 6);
  const c = (st: string) => states.filter(s => s.status === st).length;
  const name = (id: string) => states.find(s => s.id === id)?.name ?? '';

  return (
    <main className="wrap">
      <div className="row between" style={{ alignItems: 'flex-end', marginBottom: 14 }}>
        <div>
          <h1 style={{ margin: 0 }}>النهارده</h1>
          <div className="muted">{new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date())}</div>
        </div>
        <div className="chips">
          <span className="chip need"><b>{c('need')}</b>انتباه</span>
          <span className="chip ready"><b>{c('ready')}</b>جاهز</span>
          <span className="chip ok"><b>{c('ok')}</b>ماشي</span>
          {c('new') > 0 && <span className="chip new"><b>{c('new')}</b>جديد</span>}
        </div>
      </div>

      {(reminders.length > 0 || tasks.length > 0) && (
        <section className="card need" style={{ marginBottom: 14 }}>
          <h2>متأخر</h2>
          <div className="list">
            {reminders.map(r => <div key={r.id} className="row between"><span>{r.text}</span><form action={doneReminder}><input type="hidden" name="id" value={r.id} /><button className="sm">✓</button></form></div>)}
            {tasks.map(t => <div key={t.id} className="row between"><Link href="/projects">{t.title}</Link><span className="bad">{t.owner_id ? name(t.owner_id) + ' · ' : ''}{fmt(t.due)}</span></div>)}
          </div>
        </section>
      )}

      <div className="grid g2" style={{ alignItems: 'start' }}>
        <section className="card ovf">
          <div className="row between"><h2>تابع</h2><span className="muted">{done}/{states.length}</span></div>
          <div className="bar" style={{ marginBottom: 10 }}><i style={{ width: `${(100 * done) / Math.max(states.length, 1)}%` }} /></div>
          <div className="flist">
            {follow.map(s => (
              <div key={s.id} className={`frow ${s.followDays === 0 ? 'done' : ''}`}>
                <Link href={`/members/${s.id}`} className="row" style={{ flex: 1, minWidth: 0, flexWrap: 'nowrap' }}>
                  <Avatar name={s.name} status={s.status} size={36} />
                  <div style={{ minWidth: 0 }}><b>{s.name}</b><div className="muted ell">{s.reasons[0] ?? (s.newSinceFollow ? `${s.newSinceFollow} جديد` : s.dept)}</div></div>
                </Link>
                <details className="qd">
                  <summary aria-label="سجّل">+</summary>
                  <div className="qpop">
                    {QUICK.map(q => <form key={q.k} action={addEntry}><input type="hidden" name="member_id" value={s.id} /><input type="hidden" name="kind" value={q.k} /><button className={`sm q ${q.value > 0 ? 'qp' : q.value < 0 ? 'qn' : ''}`}>{q.label}</button></form>)}
                  </div>
                </details>
                {s.followDays !== 0 && <form action={markFollowed}><input type="hidden" name="id" value={s.id} /><button className="sm">✓</button></form>}
              </div>
            ))}
          </div>
        </section>

        <div className="stack">
          <section className="card">
            <h2>قرارات</h2>
            {decisions.length === 0 && <div className="muted">مفيش</div>}
            <div className="list">
              {decisions.map((i, n) => (
                <div key={n}>
                  <div className="row between" style={{ flexWrap: 'nowrap' }}><Link href={i.href ?? '#'}><b>{i.title}</b></Link><Feedback kind={i.kind} /></div>
                  <div className="muted">{i.why}</div>
                </div>
              ))}
            </div>
          </section>
          {inbox.length > 0 && (
            <section className="card">
              <h2>مش متأكد منها</h2>
              <div className="list">
                {inbox.map(i => <div key={i.id} className="row between"><span className="s">{i.text}</span><span className="row"><form action={inboxRetry}><input type="hidden" name="id" value={i.id} /><button className="sm">↻</button></form><form action={inboxDone}><input type="hidden" name="id" value={i.id} /><button className="sm ghost">✓</button></form></span></div>)}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}

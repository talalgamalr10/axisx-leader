import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { radar } from '@/lib/engines';
import { todayISO, fmt } from '@/lib/dates';
import Setup from '@/components/Setup';
import Feedback from '@/components/Feedback';
import { doneReminder, addReminder, inboxDone, inboxRetry } from './actions';

export const dynamic = 'force-dynamic';

export default async function Today() {
  if (!configured()) return <Setup />;
  let data;
  try { data = await radar(); } catch (e: any) { return <Setup error={e.message} />; }
  const { items, states } = data;
  const today = todayISO();
  const [tasks, reminders, inbox] = await Promise.all([
    rows(db().from('tasks').select('id,title,due,members(name)').neq('status', 'done').lte('due', today).order('due')),
    rows(db().from('reminders').select('id,text,due_on').eq('done', false).order('due_on').limit(8)),
    rows(db().from('inbox').select('id,text,created_at').in('status', ['new', 'unsure']).order('created_at', { ascending: false }).limit(10)),
  ]);
  const need = items.filter(i => i.level === 'need');
  const ready = items.filter(i => i.level === 'ready');
  const info = items.filter(i => i.level === 'info');
  const counts = { need: states.filter(s => s.status === 'need').length, ready: states.filter(s => s.status === 'ready').length, ok: states.filter(s => s.status === 'ok').length };

  return (
    <main className="wrap">
      <h1>النهارده</h1>
      <p className="sub">{new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date())}</p>

      <div className="grid g3" style={{ marginBottom: 18 }}>
        <Link href="/follow" className="card link need" style={{ '--i': 0 } as any}><div className="muted">محتاجين انتباهك</div><b style={{ fontSize: 34 }}>{counts.need}</b></Link>
        <Link href="/follow" className="card link ready" style={{ '--i': 1 } as any}><div className="muted">جاهزين لتحدي</div><b style={{ fontSize: 34 }}>{counts.ready}</b></Link>
        <Link href="/members" className="card link info" style={{ '--i': 2 } as any}><div className="muted">ماشيين كويس</div><b style={{ fontSize: 34 }}>{counts.ok}</b></Link>
      </div>

      <h2>محتاج قرارك</h2>
      <div className="grid stack" style={{ marginBottom: 22 }}>
        {need.length === 0 && <div className="empty">مفيش حاجة مستعجلة. يوم هادي.</div>}
        {need.slice(0, 8).map((i, n) => (
          <div key={n} className="card need" style={{ '--i': n } as any}>
            <div className="row between"><Link href={i.href ?? '#'}><b>{i.title}</b></Link><Feedback kind={i.kind} /></div>
            <div className="muted s">{i.why}</div>
            <div className="conf">ثقة {Math.round(i.confidence * 100)}%</div>
          </div>
        ))}
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>فرص</h2>
          {ready.length + info.length === 0 && <p className="muted">هتظهر هنا لما البيانات تزيد.</p>}
          <div className="list">
            {[...ready, ...info].slice(0, 8).map((i, n) => (
              <div key={n}><div className="row between"><Link href={i.href ?? '#'}>{i.title}</Link><Feedback kind={i.kind} /></div><div className="muted s">{i.why}</div></div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>مواعيد ومهام متأخرة</h2>
          <div className="list">
            {tasks.length === 0 && <p className="muted">مفيش.</p>}
            {tasks.map(t => <div key={t.id} className="row between"><span>{t.title}</span><span className={t.due < today ? 'bad' : 'muted'}>{t.members?.name ?? 'من غير مسؤول'} · {fmt(t.due)}</span></div>)}
          </div>
        </div>
        <div className="card">
          <h2>تذكيرات</h2>
          <form action={addReminder} className="row" style={{ marginBottom: 8 }}><input name="text" placeholder="فكرني…" style={{ flex: 1 }} /><input name="due_on" type="date" style={{ width: 150 }} /><button>ضيف</button></form>
          <div className="list">
            {reminders.map(r => <div key={r.id} className="row between"><span>{r.text} <span className="muted">· {fmt(r.due_on)}</span></span><form action={doneReminder}><input type="hidden" name="id" value={r.id} /><button className="sm">خلص</button></form></div>)}
          </div>
        </div>
        <div className="card">
          <h2>الوارد</h2>
          <p className="muted">الحاجات اللي العقل ما اتأكدش منها.</p>
          <div className="list">
            {inbox.length === 0 && <p className="muted">فاضي.</p>}
            {inbox.map(i => <div key={i.id} className="row between"><span className="s">{i.text}</span><span className="row"><form action={inboxRetry}><input type="hidden" name="id" value={i.id} /><button className="sm">افهمها تاني</button></form><form action={inboxDone}><input type="hidden" name="id" value={i.id} /><button className="sm ghost">تمام</button></form></span></div>)}
          </div>
        </div>
      </div>
    </main>
  );
}

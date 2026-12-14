import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { todayISO, fmt, ago } from '@/lib/dates';
import Setup from '@/components/Setup';
import { addNote, deleteNote, addReminder, doneReminder } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Notes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!configured()) return <Setup />;
  const q = ((await searchParams).q ?? '').trim();
  let nq = db().from('notes').select('*').order('created_at', { ascending: false }).limit(200);
  if (q) nq = nq.ilike('text', `%${q}%`);
  const [notes, reminders, members, projects] = await Promise.all([
    rows(nq),
    rows(db().from('reminders').select('*').eq('done', false).order('due_on')),
    rows(db().from('members').select('id,name').eq('status', 'active').order('name')),
    rows(db().from('projects').select('id,name').neq('status', 'done')),
  ]);
  const today = todayISO();
  const mName = (id: string) => members.find(m => m.id === id)?.name;
  const pName = (id: string) => projects.find(p => p.id === id)?.name;
  return (
    <main className="wrap">
      <h1>الملاحظات</h1>
      <p className="sub">الملاحظات العامة والتذكيرات. الملاحظات عن عضو معين بتلاقيها في صفحته.</p>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <div className="stack">
          <form action={addNote} className="card stack">
            <textarea name="text" placeholder="اكتب ملاحظة" required />
            <div className="row">
              <select name="member_id"><option value="">عن عضو؟</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <select name="project_id"><option value="">عن مشروع؟</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
              <select name="private"><option value="1">خاصة</option><option value="0">ممكن تتعرض</option></select>
              <button className="primary">احفظ</button>
            </div>
          </form>
          <form className="row"><input name="q" defaultValue={q} placeholder="دوّر في الملاحظات" style={{ flex: 1 }} /><button className="sm">دوّر</button></form>
          <div className="card list">
            {notes.length === 0 && <div className="muted">مفيش ملاحظات{q ? ' بالكلام ده' : ''}.</div>}
            {notes.map(n => (
              <div key={n.id} className="row between">
                <div style={{ flex: 1 }}>
                  <div className={n.private ? 's' : ''} style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>
                  <div className="muted">{ago(n.created_at.slice(0, 10))}
                    {n.member_id && <> · <Link href={`/members/${n.member_id}`}>{mName(n.member_id)}</Link></>}
                    {n.project_id && <> · {pName(n.project_id)}</>}
                    {n.private && ' · خاصة'}</div>
                </div>
                <form action={deleteNote}><input type="hidden" name="id" value={n.id} /><button className="sm ghost danger">×</button></form>
              </div>
            ))}
          </div>
        </div>
        <div className="card stack">
          <h2>التذكيرات</h2>
          <form action={addReminder} className="row">
            <input name="text" placeholder="فكرني…" required style={{ flex: 1, minWidth: 150 }} />
            <input type="date" name="due_on" defaultValue={today} style={{ width: 'auto' }} />
            <button className="sm primary">ضيف</button>
          </form>
          <div className="list">
            {reminders.length === 0 && <div className="muted">مفيش تذكيرات.</div>}
            {reminders.map(r => (
              <div key={r.id} className="row between">
                <div><div>{r.text}</div><span className={r.due_on && r.due_on <= today ? 'warn' : 'muted'}>{r.due_on ? fmt(r.due_on) : ''}</span></div>
                <form action={doneReminder}><input type="hidden" name="id" value={r.id} /><button className="sm">خلصت</button></form>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

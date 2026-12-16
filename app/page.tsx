import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { pipeline } from '@/lib/pipeline';
import { radar } from '@/lib/engines';
import { todayISO, fmt } from '@/lib/dates';
import { getBreaks, activeBreak } from '@/lib/breaks';
import Setup from '@/components/Setup';
import Feedback from '@/components/Feedback';
import Lanes from '@/components/Lanes';
import { doneReminder, inboxDone, inboxRetry } from './actions';

export const dynamic = 'force-dynamic';

export default async function Today({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  if (!configured()) return <Setup />;
  let P, R;
  try { [P, R] = await Promise.all([pipeline(), radar()]); } catch (e: any) { return <Setup error={e.message} />; }
  const f = (await searchParams).f ?? '';
  const today = todayISO();
  const brk = activeBreak(await getBreaks(), today);
  const [reminders, inbox] = await Promise.all([
    rows(db().from('reminders').select('id,text,due_on').eq('done', false).lte('due_on', today).order('due_on')),
    rows(db().from('inbox').select('id,text').in('status', ['new', 'unsure']).order('created_at', { ascending: false }).limit(5)),
  ]);
  const decisions = R.items.filter(i => !['member_need', 'member_ready', 'reminder', 'member_new'].includes(i.kind)).slice(0, 5);
  const empty = P.lanes.filter(l => !l.current).length, late = P.lanes.filter(l => l.late).length, noNext = P.lanes.filter(l => l.current && !l.next).length;
  const lanes = P.lanes.filter(l => f === 'empty' ? !l.current : f === 'late' ? l.late : f === 'next' ? l.current && !l.next : f === 'need' ? l.m.status === 'need' : true);
  const followed = P.lanes.filter(l => l.m.followDays === 0).length;
  const chip = (k: string, n: number, label: string, cls = '') => <Link href={f === k ? '/' : `/?f=${k}`} className={`chip ${cls} ${f === k ? 'on' : ''}`}><b>{n}</b>{label}</Link>;

  return (
    <main className="wrap">
      <div className="row between" style={{ alignItems: 'flex-end', marginBottom: 12, gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>النهارده</h1>
          <div className="muted">{new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' }).format(new Date())} · تابعت {followed}/{P.total}</div>
        </div>
        <div className="rbar"><b style={{ fontSize: 22 }}>{P.readyN}/{P.total}</b><span className="muted s2">جاهز بالتاسك<br />والجاي</span></div>
      </div>
      {brk && <div className="card vacbar" style={{ marginBottom: 12 }}>🌴 إجازة {brk.label} · لحد {fmt(brk.to)} · مفيش تنبيهات ولا غياب. أي شغل بيتسجل بيتكتب "اشتغل في الإجازة"</div>}
      <div className="bar" style={{ marginBottom: 12 }}><i style={{ width: `${(100 * P.readyN) / Math.max(P.total, 1)}%` }} /></div>

      <div className="chips" style={{ marginBottom: 12 }}>
        {chip('empty', empty, 'من غير تاسك', empty ? 'need' : '')}
        {chip('next', noNext, 'محتاج الجاي', noNext ? 'ready' : '')}
        {chip('late', late, 'متأخر', late ? 'need' : '')}
        {chip('need', R.states.filter(s => s.status === 'need').length, 'محتاج انتباه')}
      </div>

      {reminders.length > 0 && (
        <section className="card need" style={{ marginBottom: 12 }}>
          <div className="list">{reminders.map(r => <div key={r.id} className="row between"><span>⏰ {r.text} <span className="muted s2">{fmt(r.due_on)}</span></span><form action={doneReminder}><input type="hidden" name="id" value={r.id} /><button className="sm">✓</button></form></div>)}</div>
        </section>
      )}

      <section className="card ovf" style={{ marginBottom: 14 }}>
        <h2>التاسكات</h2>
        {lanes.length === 0 ? <div className="muted">مفيش</div> : <Lanes lanes={lanes} projects={P.projects} />}
      </section>

      <div className="grid g2" style={{ alignItems: 'start' }}>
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
    </main>
  );
}

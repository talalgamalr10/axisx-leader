import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { todayISO, fmt, ago } from '@/lib/dates';
import Setup from '@/components/Setup';
import { addIdea, setIdea } from '../actions';

export const dynamic = 'force-dynamic';
const ST: Record<string, string> = { new: 'جديدة', growing: 'بتكبر', project: 'بقت مشروع', dropped: 'اترمت' };

export default async function Ideas({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  if (!configured()) return <Setup />;
  const show = (await searchParams).s ?? 'open';
  const ideas = await rows(db().from('ideas').select('*').order('created_at', { ascending: false }));
  const today = todayISO();
  const list = ideas.filter(i => (show === 'open' ? ['new', 'growing'].includes(i.status) : i.status === show));
  const due = ideas.filter(i => ['new', 'growing'].includes(i.status) && i.next_resurface && i.next_resurface <= today);
  return (
    <main className="wrap">
      <div className="row between"><h1>بنك الأفكار</h1>
        <div className="row">{['open', 'project', 'dropped'].map(k => <Link key={k} href={`?s=${k}`}><button className={`sm ${show === k ? 'on' : ''}`}>{k === 'open' ? 'مفتوحة' : ST[k]}</button></Link>)}</div>
      </div>
      <p className="sub">كل فكرة بترجعلك بعد 3 و7 و14 و30 و60 يوم لحد ما تقرر فيها.</p>

      <form action={addIdea} className="card row" style={{ marginBottom: 16 }}>
        <input name="text" placeholder="فكرة جديدة" required style={{ flex: 3, minWidth: 200 }} />
        <input name="tags" placeholder="وسوم: تدريب، تمويل" style={{ flex: 1, minWidth: 140 }} />
        <button className="primary">ضيف</button>
      </form>

      {show === 'open' && due.length > 0 && (
        <div className="card info stack" style={{ marginBottom: 16 }}>
          <h2>رجعتلك النهارده ({due.length})</h2>
          <p className="muted">لسه في وقتها؟ كبّرها، حوّلها مشروع، أو ارميها.</p>
        </div>
      )}

      <div className="grid g2">
        {list.map((i, n) => (
          <div key={i.id} className={`card ${due.includes(i) ? 'info' : ''}`} style={{ '--i': n } as any}>
            <div style={{ fontSize: 16 }}>{i.text}</div>
            <div className="row" style={{ marginTop: 8 }}>
              <span className="pill">{ST[i.status]}</span>
              {(i.tags ?? []).map((t: string) => <span key={t} className="pill">{t}</span>)}
              <span className="muted">{ago(i.created_at.slice(0, 10))}{['new', 'growing'].includes(i.status) && i.next_resurface ? ` · ترجعلك ${fmt(i.next_resurface)}` : ''}</span>
            </div>
            {i.project_id && <Link href="/projects" className="muted">← المشروع</Link>}
            <div className="row" style={{ marginTop: 10 }}>
              {['growing', 'project', 'dropped', 'new'].filter(s => s !== i.status).map(s => (
                <form key={s} action={setIdea}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="status" value={s} /><button className={`sm ${s === 'project' ? 'primary' : s === 'dropped' ? 'ghost danger' : ''}`}>{s === 'project' ? 'حوّلها مشروع' : s === 'dropped' ? 'ارميها' : s === 'growing' ? 'بتكبر' : 'رجّعها'}</button></form>
              ))}
            </div>
          </div>
        ))}
      </div>
      {list.length === 0 && <div className="empty">مفيش أفكار هنا. ابعت أي فكرة للبوت أو من زرار +.</div>}
    </main>
  );
}

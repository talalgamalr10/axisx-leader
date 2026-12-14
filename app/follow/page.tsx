import Link from 'next/link';
import { configured } from '@/lib/db';
import { radar } from '@/lib/engines';
import { ago } from '@/lib/dates';
import { QUICK } from '@/lib/kinds';
import Setup from '@/components/Setup';
import { markFollowed, addEntry } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Follow() {
  if (!configured()) return <Setup />;
  const { states } = await radar();
  const rank = (s: any) => (s.status === 'need' ? 0 : s.status === 'ready' ? 1 : 2);
  // اللي اتابعته النهارده بينزل تحت، لحد ما يجد جديد
  const followedToday = (s: any) => s.last_followed_at && Date.now() - new Date(s.last_followed_at).getTime() < 20 * 3600e3 && s.newSinceFollow === 0;
  const list = [...states].sort((a, b) => Number(followedToday(a)) - Number(followedToday(b)) || rank(a) - rank(b) || b.newSinceFollow - a.newSinceFollow || b.silence - a.silence);
  return (
    <main className="wrap">
      <h1>المتابعة</h1>
      <p className="sub">مرتبين حسب مين محتاجك الأول. دوس "اتابعت" وهو ينزل تحت لحد ما يجد جديد.</p>
      <div className="grid stack">
        {list.map((s, n) => (
          <div key={s.id} className={`card ${s.status === 'ok' ? '' : s.status}`} style={{ '--i': n, opacity: followedToday(s) ? 0.55 : 1 } as any}>
            <div className="row between">
              <Link href={`/members/${s.id}`} className="row"><span className={`dot ${s.status}`} /><b>{s.name}</b><span className="muted">{s.dept} · {s.role}</span></Link>
              <span className="row">
                <span className="pill">{s.newSinceFollow} جديد</span>
                <span className="muted">آخر متابعة: {ago(s.last_followed_at)}</span>
                <form action={markFollowed}><input type="hidden" name="id" value={s.id} /><button className="sm primary">اتابعت</button></form>
              </span>
            </div>
            {s.reasons.length > 0 && <div className="muted s" style={{ marginTop: 6 }}>{s.reasons.join(' · ')}</div>}
            <details style={{ marginTop: 8 }}>
              <summary>سجّل بلمسة</summary>
              <div className="row" style={{ marginTop: 8 }}>
                {QUICK.map(q => (
                  <form key={q.k} action={addEntry}><input type="hidden" name="member_id" value={s.id} /><input type="hidden" name="kind" value={q.k} /><button className="sm">{q.label}</button></form>
                ))}
              </div>
            </details>
          </div>
        ))}
      </div>
    </main>
  );
}

import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { radar, summaryLine } from '@/lib/engines';
import Setup from '@/components/Setup';
import { addMember, updateMember } from '../actions';
import { Avatar } from '@/components/Viz';
import TeamView from '@/components/TeamView';
import DeptsView from '@/components/DeptsView';
import Attendance from '@/components/Attendance';

export const dynamic = 'force-dynamic';

export default async function Members({ searchParams }: { searchParams: Promise<{ v?: string; day?: string; type?: string }> }) {
  if (!configured()) return <Setup />;
  const sp = await searchParams;
  const view = sp.v ?? 'list';
  const [{ states }, depts, archived] = await Promise.all([radar(), rows(db().from('departments').select('id,name').order('sort')), rows(db().from('members').select('id,name').eq('status', 'archived'))]);
  const groups = depts.map(d => ({ d, list: states.filter(s => s.dept === d.name) }));
  const none = states.filter(s => !s.dept);
  if (none.length) groups.push({ d: { id: '', name: 'من غير قسم' }, list: none });
  const leaders = states.filter(s => s.role.includes('قائد'));
  return (
    <main className="wrap">
      <div className="row between" style={{ marginBottom: 14 }}>
        <h1 style={{ margin: 0 }}>الفريق</h1>
        <div className="tabs">{([['list', 'الأعضاء'], ['att', 'الحضور'], ['depts', 'الأقسام'], ['map', 'الخريطة']] as const).map(([k, l]) => <Link key={k} href={k === 'list' ? '/members' : `/members?v=${k}`} className={view === k ? 'on' : ''}>{l}</Link>)}</div>
      </div>
      {view === 'map' && <TeamView />}
      {view === 'depts' && <DeptsView />}
      {view === 'att' && <Attendance day={sp.day || undefined} type={sp.type || 'attendance'} />}
      {view === 'list' && <>
      {groups.filter(g => g.list.length).map(({ d, list }) => (
        <section key={d.id || 'none'} style={{ marginBottom: 20 }}>
          <h2>{d.name} <span className="muted">{list.length}</span></h2>
          <div className="grid g3">
            {list.map((s, n) => (
              <Link key={s.id} href={`/members/${s.id}`} className="card link mcard" style={{ '--i': n } as any}>
                <Avatar name={s.name} status={s.status} size={46} />
                <div style={{ minWidth: 0 }}><b>{s.name}</b><div className="muted">{s.role}</div><div className="muted ell">{summaryLine(s)}</div></div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <details className="card" style={{ marginTop: 10 }}>
        <summary>عضو جديد</summary>
        <form action={addMember} className="stack" style={{ marginTop: 10 }}>
          <input name="name" placeholder="الاسم" required />
          <div className="row">
            <select name="department_id"><option value="">القسم</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <input name="role" placeholder="الدور" defaultValue="عضو" style={{ flex: 1 }} />
            <select name="leader_id"><option value="">القائد</option>{leaders.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          </div>
          <button className="primary">ضيف</button>
        </form>
      </details>
      </>}
      {view === 'list' && archived.length > 0 && (
        <section className="card" style={{ marginTop: 16 }}>
          <h2>السابقين <span className="muted">{archived.length}</span></h2>
          <div className="list">
            {archived.map(a => (
              <div key={a.id} className="row between">
                <Link href={`/members/${a.id}`}>{a.name} <span className="muted s2">· سجله كامل ←</span></Link>
                <form action={updateMember}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="active" /><button className="sm ghost">رجّعه</button></form>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

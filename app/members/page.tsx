import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { radar, summaryLine } from '@/lib/engines';
import Setup from '@/components/Setup';
import { addMember, bulkAttendance } from '../actions';
import { todayISO } from '@/lib/dates';
import { Avatar } from '@/components/Viz';
import TeamView from '@/components/TeamView';
import DeptsView from '@/components/DeptsView';
import Candidates from '@/components/Candidates';

export const dynamic = 'force-dynamic';

export default async function Members({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  if (!configured()) return <Setup />;
  const view = (await searchParams).v ?? 'list';
  const [{ states }, depts, archived] = await Promise.all([radar(), rows(db().from('departments').select('id,name').order('sort')), rows(db().from('members').select('id,name').eq('status', 'archived'))]);
  const groups = depts.map(d => ({ d, list: states.filter(s => s.dept === d.name) }));
  const none = states.filter(s => !s.dept);
  if (none.length) groups.push({ d: { id: '', name: 'من غير قسم' }, list: none });
  const leaders = states.filter(s => s.role.includes('قائد'));
  return (
    <main className="wrap">
      <div className="row between" style={{ marginBottom: 14 }}>
        <h1 style={{ margin: 0 }}>الفريق</h1>
        <div className="tabs">{([['list', 'الأعضاء'], ['depts', 'الأقسام'], ['map', 'الخريطة'], ['cand', 'المرشحين'], ['add', '+ حضور']] as const).map(([k, l]) => <Link key={k} href={k === 'list' ? '/members' : `/members?v=${k}`} className={view === k ? 'on' : ''}>{l}</Link>)}</div>
      </div>
      {view === 'map' && <TeamView />}
      {view === 'depts' && <DeptsView />}
      {view === 'cand' && <Candidates />}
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

      </>}
      {view === 'add' && <div className="grid g2">
        <form action={addMember} className="card stack">
          <h2>عضو جديد</h2>
          <input name="name" placeholder="الاسم" required />
          <div className="row">
            <select name="department_id"><option value="">القسم</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <input name="role" placeholder="الدور" defaultValue="عضو" style={{ flex: 1 }} />
            <select name="leader_id"><option value="">القائد</option>{leaders.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
          </div>
          <button className="primary">ضيف</button>
        </form>
        <form action={bulkAttendance} className="card stack">
          <div className="row between"><h2>تسجيل حضور</h2><select name="type"><option value="attendance">الشركة</option><option value="meeting">الاجتماع</option></select></div>
          <input type="date" name="occurred_on" defaultValue={todayISO()} />
          <div className="list">
            {states.map(s => (
              <div key={s.id} className="row between"><span>{s.name}</span>
                <select name={`m_${s.id}`} defaultValue=""><option value="">—</option><option value="present">حاضر</option><option value="late">متأخر</option><option value="absent">غايب</option><option value="excused">بعذر</option></select>
              </div>
            ))}
          </div>
          <button className="primary">سجّل</button>
        </form>
      </div>}
      {archived.length > 0 && <p className="muted" style={{ marginTop: 16 }}>أعضاء سابقين: {archived.map(a => <Link key={a.id} href={`/members/${a.id}`}>{a.name} </Link>)}</p>}
    </main>
  );
}

import Link from 'next/link';
import { configured, db, rows } from '@/lib/db';
import { todayISO, fmt } from '@/lib/dates';
import Setup from '@/components/Setup';
import FlowMap from '@/components/FlowMap';
import { projectMap } from '@/lib/maps';
import { addProject, updateProject, addTask, setTaskStatus, updateTask, deleteTask, suggestOwner } from '../actions';

export const dynamic = 'force-dynamic';
const ST: Record<string, string> = { todo: 'لسه', doing: 'شغال', done: 'خلص' };
const PS: Record<string, string> = { active: 'شغال', paused: 'متوقف', done: 'خلص' };

export default async function Projects({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  if (!configured()) return <Setup />;
  const show = (await searchParams).s ?? 'active';
  const [projects, tasks, members, skills, areas] = await Promise.all([
    rows(db().from('projects').select('*').order('created_at', { ascending: false })),
    rows(db().from('tasks').select('*').order('due', { nullsFirst: false })),
    rows(db().from('members').select('id,name').eq('status', 'active').order('name')),
    rows(db().from('skills').select('id,name').order('name')),
    rows(db().from('areas').select('id,name').order('sort')),
  ]);
  const today = todayISO();
  const name = (id: string) => members.find(m => m.id === id)?.name ?? '';
  const list = [...projects.filter(p => show === 'all' || p.status === show), ...(show === 'active' ? [{ id: '', name: 'مهام من غير مشروع', status: 'active', public: false, loose: true }] : [])];
  // اقتراح الأنسب للمهام اللي مالهاش صاحب
  const free = tasks.filter(t => !t.owner_id && t.status !== 'done').slice(0, 10);
  const sugg = new Map<string, any[]>();
  await Promise.all(free.map(async t => sugg.set(t.id, await suggestOwner(t.skill_id))));

  return (
    <main className="wrap">
      <div className="row between"><h1>المشاريع</h1>
        <div className="row">{['active', 'paused', 'done', 'all'].map(k => <Link key={k} href={`?s=${k}`}><button className={`sm ${show === k ? 'on' : ''}`}>{k === 'all' ? 'الكل' : PS[k]}</button></Link>)}</div>
      </div>

      <div className="stack">
        {list.map((p: any, n) => {
          const ts = tasks.filter(t => (p.loose ? !t.project_id : t.project_id === p.id));
          if (p.loose && !ts.length) return null;
          const done = ts.filter(t => t.status === 'done').length;
          return (
            <section key={p.id || 'loose'} className="card stack" style={{ '--i': n } as any}>
              <div className="row between">
                <div><b style={{ fontSize: 17 }}>{p.name}</b> {!p.loose && <span className="pill">{PS[p.status]}</span>} {!p.loose && !p.public && <span className="pill">مش بيظهر في العرض</span>}</div>
                <span className="muted">{done}/{ts.length} مهام{p.owner_id ? ` · مسؤول: ${name(p.owner_id)}` : ''}{p.due ? ` · ${fmt(p.due)}` : ''}</span>
              </div>
              {ts.length > 0 && <div className="bar"><i style={{ width: `${(100 * done) / ts.length}%` }} /></div>}
              {p.description && <div className="muted">{p.description}</div>}
              {!p.loose && ts.length > 0 && (
                <details className="pmap"><summary>الخريطة</summary><FlowMap {...projectMap(p, ts, name, today)} height={500} scope={p.id} /></details>
              )}
              <div className="list">
                {ts.map(t => (
                  <div key={t.id} className="row between" style={{ opacity: t.status === 'done' ? 0.5 : 1 }}>
                    <div>
                      <span>{t.title}</span>{' '}
                      {t.due && <span className={`pill ${t.status !== 'done' && t.due < today ? 'need' : ''}`}>{fmt(t.due)}</span>}{' '}
                      {t.owner_id ? <Link href={`/members/${t.owner_id}`} className="muted">{name(t.owner_id)}</Link> : <span className="warn">من غير مسؤول</span>}
                      {sugg.get(t.id)?.length ? (
                        <div className="row" style={{ marginTop: 6 }}>
                          <span className="muted">الأنسب:</span>
                          {sugg.get(t.id)!.map(s => (
                            <form key={s.id} action={updateTask}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="owner_id" value={s.id} /><button className="sm" title={s.why}>{s.name}</button></form>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <div className="row">
                      {['todo', 'doing', 'done'].map(st => (
                        <form key={st} action={setTaskStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value={st} /><button className={`sm ${t.status === st ? 'on' : ''}`}>{ST[st]}</button></form>
                      ))}
                      <form action={deleteTask}><input type="hidden" name="id" value={t.id} /><button className="sm ghost danger">×</button></form>
                    </div>
                  </div>
                ))}
              </div>
              <form action={addTask} className="row">
                {!p.loose && <input type="hidden" name="project_id" value={p.id} />}
                <input name="title" placeholder="مهمة جديدة" required style={{ flex: 2, minWidth: 180 }} />
                <select name="owner_id"><option value="">المسؤول</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                <select name="skill_id"><option value="">المهارة</option>{skills.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <select name="difficulty" defaultValue="2"><option value="1">سهلة</option><option value="2">متوسطة</option><option value="3">صعبة</option></select>
                <input type="date" name="due" style={{ width: 'auto' }} />
                <button className="sm primary">ضيف</button>
              </form>
              {!p.loose && (
                <details>
                  <summary>تعديل المشروع</summary>
                  <form action={updateProject} className="row" style={{ marginTop: 8 }}>
                    <input type="hidden" name="id" value={p.id} />
                    <input name="name" defaultValue={p.name} style={{ flex: 1, minWidth: 160 }} />
                    <select name="status" defaultValue={p.status}>{Object.entries(PS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                    <select name="owner_id" defaultValue={p.owner_id ?? ''}><option value="">المسؤول</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
                    <select name="area_id" defaultValue={p.area_id ?? ''}><option value="">المجال</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
                    <input type="date" name="due" defaultValue={p.due ?? ''} style={{ width: 'auto' }} />
                    <select name="public" defaultValue={p.public ? '1' : '0'}><option value="1">يظهر في العرض</option><option value="0">مخفي من العرض</option></select>
                    <textarea name="description" defaultValue={p.description} placeholder="وصف" />
                    <button className="sm primary">احفظ</button>
                  </form>
                </details>
              )}
            </section>
          );
        })}
        {list.length === 0 && <div className="empty">فاضي</div>}
      </div>

      <form action={addProject} className="card stack" style={{ marginTop: 18 }}>
        <h2>مشروع جديد</h2>
        <input name="name" placeholder="اسم المشروع" required />
        <div className="row">
          <select name="owner_id"><option value="">المسؤول</option>{members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <select name="area_id"><option value="">المجال</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <input type="date" name="due" style={{ width: 'auto' }} />
          <select name="public"><option value="1">يظهر في العرض</option><option value="0">مخفي من العرض</option></select>
        </div>
        <textarea name="description" placeholder="هدفه في سطر" />
        <button className="primary">ضيف</button>
      </form>
    </main>
  );
}

import Link from 'next/link';
import { fmt } from '@/lib/dates';
import type { Lane } from '@/lib/pipeline';
import { Avatar } from './Viz';
import DraftNext from './DraftNext';
import { taskDone, assignTask, addMemberTask, addEntry, markFollowed } from '@/app/actions';
import { QUICK } from '@/lib/kinds';

// صف لكل عضو: معاه إيه دلوقتي ← وبعده إيه
export function LaneRow({ L, projects, solo }: { L: Lane; projects: { id: string; name: string }[]; solo?: boolean }) {
  const pn = (id?: string | null) => projects.find(p => p.id === id)?.name;
  const { m, current, next, suggest } = L;
  return (
    <div className={`lane ${L.ready ? 'ok' : ''} ${L.late ? 'late' : ''}`}>
      {!solo && (
        <Link href={`/members/${m.id}`} className="lane-who">
          <Avatar name={m.name} status={m.status} size={38} />
          <div style={{ minWidth: 0 }}><b className="ell">{m.name}</b><div className="muted s2 ell">{m.reasons[0] ?? m.dept}</div></div>
        </Link>
      )}
      {!solo && (
        <div className="lane-act">
          <details className="qd">
            <summary aria-label="سجّل">+</summary>
            <div className="qpop">
              {QUICK.map(q => <form key={q.k} action={addEntry}><input type="hidden" name="member_id" value={m.id} /><input type="hidden" name="kind" value={q.k} /><button className={`sm q ${q.value > 0 ? 'qp' : q.value < 0 ? 'qn' : ''}`}>{q.label}</button></form>)}
            </div>
          </details>
          {m.followDays !== 0 ? <form action={markFollowed}><input type="hidden" name="id" value={m.id} /><button className="sm" title="تابعته">✓</button></form> : <span className="good s2" title="اتابع النهارده">✓</span>}
        </div>
      )}
      <div className="lane-now">
        <span className="lbl">دلوقتي</span>
        {current ? (
          <div className="tk">
            <div className="row between" style={{ gap: 6, flexWrap: 'nowrap' }}>
              <b>{current.title}</b>
              <form action={taskDone}><input type="hidden" name="id" value={current.id} /><input type="hidden" name="status" value="done" /><input type="hidden" name="owner_id" value={m.id} /><button className="sm primary" title="خلصت">✓</button></form>
            </div>
            <div className="muted s2">
              {pn(current.project_id) && <>{pn(current.project_id)} · </>}
              {current.due ? <span className={L.late ? 'bad' : ''}>{L.late ? 'متأخرة ' : ''}{fmt(current.due)}</span> : 'من غير ميعاد'}
              {L.daysOn > 0 && <> · بقاله {L.daysOn} يوم</>}
            </div>
          </div>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            <form action={addMemberTask} className="row" style={{ gap: 4 }}>
              <input type="hidden" name="owner_id" value={m.id} />
              <input name="title" placeholder="اكتب التاسك" required style={{ flex: 1, minWidth: 100 }} />
              <input type="date" name="due" style={{ width: 'auto' }} />
              <button className="sm primary">ضيف</button>
            </form>
            {suggest?.task && (
              <form action={assignTask} className="row between tk sug" style={{ gap: 6 }}>
                <span className="s2"><span className="pill">مقترح</span> {suggest.title}</span>
                <input type="hidden" name="id" value={suggest.task.id} /><input type="hidden" name="owner_id" value={m.id} /><input type="hidden" name="status" value="doing" />
                <button className="sm primary">ثبّت</button>
              </form>
            )}
          </div>
        )}
      </div>
      <div className="lane-arrow">←</div>
      <div className="lane-next">
        <span className="lbl">الجاي</span>
        {!current ? <DraftNext memberId={m.id} projects={projects} /> : next ? (
          <div className="tk ready"><b>{next.title}</b><div className="muted s2">{pn(next.project_id) ?? ''}{next.due ? ` · ${fmt(next.due)}` : ''}{L.queue.length > 1 && ` · +${L.queue.length - 1}`}</div></div>
        ) : (
          <div className="stack" style={{ gap: 6 }}>
            {suggest?.task && (
              <div className="tk sug">
                <div className="row between" style={{ gap: 6, flexWrap: 'nowrap' }}>
                  <span><span className="pill">مقترح</span> {suggest.title}</span>
                  <form action={assignTask}><input type="hidden" name="id" value={suggest.task.id} /><input type="hidden" name="owner_id" value={m.id} /><button className="sm primary">ثبّت</button></form>
                </div>
                <div className="muted s2">{suggest.why.slice(0, 3).join(' · ')}</div>
              </div>
            )}
            {suggest?.from === 'plan' && <div className="muted s2">{suggest.title}</div>}
            <DraftNext memberId={m.id} projects={projects} />
          </div>
        )}
      </div>
    </div>
  );
}

export default function Lanes({ lanes, projects }: { lanes: Lane[]; projects: { id: string; name: string }[] }) {
  return <div className="lanes">{lanes.map(L => <LaneRow key={L.m.id} L={L} projects={projects} />)}</div>;
}

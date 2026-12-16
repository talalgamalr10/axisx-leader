import Link from 'next/link';
import { db, rows } from '@/lib/db';
import { todayISO, addDays } from '@/lib/dates';
import { getBreaks, inBreak, activeBreak, startDate, clampSince } from '@/lib/breaks';
import { Avatar } from './Viz';
import { setAttendance, toggleRemote, bulkAttendance } from '@/app/actions';

const VAC = [['vacation', 'اشتغل في الإجازة', 'v']] as const;
const OPTS = [['present', 'حاضر', 'p'], ['remote', 'من البيت', 'r'], ['late', 'متأخر', 'l'], ['absent', 'غايب', 'a'], ['excused', 'بعذر', 'e']] as const;
const CLS: Record<string, string> = { ...Object.fromEntries(OPTS.map(([k, , c]) => [k, c])), vacation: 'v' };

export default async function Attendance({ day = todayISO(), type = 'attendance' }: { day?: string; type?: string }) {
  const [breaks, SD] = await Promise.all([getBreaks(), startDate()]);
  const brk = activeBreak(breaks, day);
  const from = clampSince(addDays(day, -13), SD);
  const [members, es] = await Promise.all([
    rows(db().from('members').select('id,name,custom,departments(name)').eq('status', 'active').order('name')),
    rows(db().from('entries').select('member_id,kind,occurred_on').like('kind', `${type}_%`).gte('occurred_on', from).lte('occurred_on', day)),
  ]);
  const days = Array.from({ length: 14 }, (_, i) => addDays(day, i - 13)).filter(d => !SD || d >= SD);
  const get = (id: string, d: string) => es.find(e => e.member_id === id && e.occurred_on === d)?.kind.slice(type.length + 1);
  const count = (v: string) => members.filter(m => get(m.id, day) === v).length;
  const unset = members.filter(m => !get(m.id, day));
  const rate = (id: string) => {
    const xs = days.filter(d => !inBreak(d, breaks)).map(d => get(id, d)).filter(Boolean) as string[];
    return xs.length ? Math.round((100 * xs.filter(x => x === 'present' || x === 'remote').length) / xs.length) : null;
  };
  const q = (p: Record<string, string>) => '/members?' + new URLSearchParams({ v: 'att', day, type, ...p }).toString();

  return (
    <div className="stack">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 6 }}>
          <Link href={q({ day: addDays(day, -1) })} className="chip">→</Link>
          <form action="/members" className="row" style={{ gap: 6 }}>
            <input type="hidden" name="v" value="att" /><input type="hidden" name="type" value={type} />
            <input type="date" name="day" defaultValue={day} style={{ width: 'auto' }} /><button className="sm">روح</button>
          </form>
          <Link href={q({ day: addDays(day, 1) })} className="chip">←</Link>
        </div>
        <div className="tabs">
          <Link href={q({ type: 'attendance' })} className={type === 'attendance' ? 'on' : ''}>الشغل</Link>
          <Link href={q({ type: 'meeting' })} className={type === 'meeting' ? 'on' : ''}>الاجتماع</Link>
        </div>
      </div>

      {brk && <div className="card vacbar">🌴 إجازة {brk.label} · لحد {brk.to} · محدش بيتسجل غايب. اللي اشتغل بيتسجل "اشتغل في الإجازة"</div>}
      <div className="attsum">
        {(brk ? [...VAC] : OPTS).map(([k, l, c]) => <div key={k} className={`as ${c}`}><b>{count(k)}</b><span>{l}</span></div>)}
        <div className="as"><b>{unset.length}</b><span>مش متسجل</span></div>
      </div>
      {unset.length > 0 && !brk && (
        <form action={bulkAttendance}>
          <input type="hidden" name="occurred_on" value={day} /><input type="hidden" name="type" value={type} />
          {!brk && unset.map(m => <input key={m.id} type="hidden" name={`m_${m.id}`} value={m.custom?.remote ? 'remote' : 'present'} />)}
          {!brk && <button className="sm">الباقي ({unset.length}) حاضرين · واللي من البيت من البيت</button>}
        </form>
      )}

      <div className="att">
        {members.map(m => {
          const cur = get(m.id, day), r = rate(m.id);
          return (
            <div key={m.id} className="arow">
              <Link href={`/members/${m.id}`} className="row" style={{ gap: 8, minWidth: 0 }}>
                <Avatar name={m.name} size={32} />
                <div style={{ minWidth: 0 }}><b className="ell">{m.name}</b><div className="muted s2">{m.departments?.name}{r != null && ` · ${r}%`}</div></div>
              </Link>
              <form action={toggleRemote} className="rm">
                <input type="hidden" name="id" value={m.id} /><input type="hidden" name="on" value={m.custom?.remote ? '0' : '1'} />
                <button className={`sm ${m.custom?.remote ? 'on' : 'ghost'}`} title="بيشتغل من البيت عادةً">🏠</button>
              </form>
              <div className="seg">
                {(brk ? VAC : OPTS).map(([k, l, c]) => (
                  <form key={k} action={setAttendance}>
                    <input type="hidden" name="member_id" value={m.id} /><input type="hidden" name="day" value={day} /><input type="hidden" name="type" value={type} />
                    <input type="hidden" name="v" value={cur === k ? '' : k === 'vacation' ? 'present' : k} />
                    <button className={`${c} ${cur === k ? 'on' : ''}`}>{l}</button>
                  </form>
                ))}
              </div>
              <div className="dots" title="آخر أسبوعين">{days.map(d => <i key={d} className={`${CLS[get(m.id, d) ?? ''] ?? ''} ${inBreak(d, breaks) ? 'brk' : ''}`} title={d} />)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

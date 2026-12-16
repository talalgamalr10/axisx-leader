// صحة كل قسم: محتاج أعضاء؟ فيه تقصير متكرر؟ الليدر محتاج دعم؟
import { db, rows } from './db';
import { radar, MemberState, settings } from './engines';
import { getBreaks, inBreak, startDate, clampSince } from './breaks';
import { todayISO, addDays, daysBetween } from './dates';
import { KINDS } from './kinds';

export type Verdict = { key: 'more' | 'chronic' | 'leader' | 'grow' | 'quiet' | 'ok'; label: string; why: string; level: 'need' | 'ready' | 'info' };
export type DeptHealth = { id: string; name: string; size: number; leader?: MemberState; members: MemberState[]; load: number; overdue: number; weeks: number[]; badWeeks: number; momentum: number; attendance: number | null; verdicts: Verdict[] };

const val = (e: any) => (e.kind === 'energy' ? 0 : e.value ?? KINDS[e.kind]?.value ?? 0);

export async function deptHealth(pre?: Awaited<ReturnType<typeof radar>>) {
  const today = todayISO();
  const S = await settings();
  const breaks = await getBreaks();
  const [r, depts, entries, tasks] = await Promise.all([
    pre ?? radar(),
    rows(db().from('departments').select('id,name').order('sort')),
    rows(db().from('entries').select('member_id,kind,value,occurred_on').gte('occurred_on', clampSince(addDays(today, -42), S.startDate))),
    rows(db().from('tasks').select('owner_id,status,due').neq('status', 'done')),
  ]);
  return depts.map((d): DeptHealth => {
    const ms = r.states.filter(s => s.dept === d.name);
    const ids = new Set(ms.map(m => m.id));
    const es = entries.filter(e => ids.has(e.member_id) && !(inBreak(e.occurred_on, breaks) && /^(attendance|meeting)_(absent|late)/.test(e.kind)));
    const ts = tasks.filter(t => ids.has(t.owner_id));
    // 6 أسابيع: صافي كل أسبوع
    const weeks = Array.from({ length: 6 }, (_, i) => es.filter(e => Math.floor(daysBetween(e.occurred_on, today) / 7) === 5 - i).reduce((s, e) => s + val(e), 0));
    const badWeeks = weeks.filter(w => w < 0).length;
    const momentum = weeks.slice(3).reduce((a, b) => a + b, 0) - weeks.slice(0, 3).reduce((a, b) => a + b, 0);
    const att = es.filter(e => ['attendance_present', 'meeting_present', 'attendance_remote', 'meeting_remote', 'attendance_vacation', 'meeting_vacation'].includes(e.kind)).length;
    const miss = es.filter(e => ['attendance_absent', 'meeting_absent', 'attendance_late', 'meeting_late'].includes(e.kind)).length;
    const load = ms.length ? ts.length / ms.length : 0;
    const overdue = ts.filter(t => t.due && t.due < today).length;
    const leader = ms.find(m => /قائد|ليدر|leader/i.test(m.role)) ?? ms.find(m => ms.some(x => x.leader_id === m.id));
    const needCount = ms.filter(m => m.status === 'need').length;
    const v: Verdict[] = [];
    if (!es.length) v.push({ key: 'quiet', label: 'مفيش بيانات', why: 'سجّل حضور أو إشارات للقسم ده', level: 'info' });
    if (ms.length <= S.minDept || load >= S.maxLoad || (overdue >= 2 && badWeeks <= 1)) v.push({ key: 'more', label: 'محتاج أعضاء', why: ms.length <= S.minDept ? `${ms.length} بس في القسم` : load >= S.maxLoad ? `${load.toFixed(1)} مهمة لكل واحد` : `${overdue} مهام متأخرة والسلوك كويس، يبقى الحمل كتير`, level: 'need' });
    if (badWeeks >= S.chronicWeeks) v.push({ key: 'chronic', label: 'تقصير متكرر', why: `${badWeeks} من آخر 6 أسابيع سالبين`, level: 'need' });
    if (leader && (leader.status === 'need' || needCount >= Math.max(2, ms.length / 2))) v.push({ key: 'leader', label: 'الليدر محتاج دعم', why: leader.status === 'need' ? `${leader.name}: ${leader.reasons[0]}` : `${needCount} من ${ms.length} محتاجين انتباه`, level: 'need' });
    if (momentum >= 3 && badWeeks === 0) v.push({ key: 'grow', label: 'طالع', why: 'الزخم بيزيد', level: 'ready' });
    if (!v.length) v.push({ key: 'ok', label: 'ماشي', why: '', level: 'info' });
    return { id: d.id, name: d.name, size: ms.length, leader, members: ms, load, overdue, weeks, badWeeks, momentum, attendance: att + miss ? att / (att + miss) : null, verdicts: v };
  });
}

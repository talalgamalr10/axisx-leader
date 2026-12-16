// خط التاسكات: لكل عضو التاسك اللي معاه دلوقتي + اللي بعده (متجهز أو مقترح من الخطة)
import { db, rows, getKV } from './db';
import { radar, MemberState } from './engines';
import { todayISO, daysBetween, addDays } from './dates';
import { getBreaks, activeBreak, breakDays } from './breaks';

export type Task = { id: string; title: string; owner_id: string | null; project_id: string | null; skill_id: string | null; difficulty: number; due: string | null; status: string; created_at: string; done_at?: string | null; done_on_time?: boolean | null };
export type Suggest = { task?: Task; title: string; why: string[]; score: number; from: 'pool' | 'plan' };
export type Lane = {
  m: MemberState;
  current?: Task; queue: Task[]; next?: Task; suggest?: Suggest;
  daysOn: number; late: boolean; lastDone?: Task; doneCount: number; onTimeRate: number | null;
  ready: boolean;   // عنده حالي وجاي
};

const words = (t: string) => t.toLowerCase().split(/[\s،,.:\-/]+/).filter(w => w.length > 2);
const overlap = (a: string, b: string) => { const A = new Set(words(a)); return words(b).filter(w => A.has(w)).length; };

export async function pipeline() {
  const today = todayISO();
  const breaks = await getBreaks();
  const onBreak = Boolean(activeBreak(breaks, today));
  const [r, tasks, projects, ms, skills, plan] = await Promise.all([
    radar(),
    rows<Task>(db().from('tasks').select('*').order('created_at')),
    rows(db().from('projects').select('id,name,status,owner_id').neq('status', 'done')),
    rows(db().from('member_skills').select('member_id,skill_id,mastery,focus')),
    rows(db().from('skills').select('id,name')),
    getKV<any[]>('plan', []),
  ]);
  const proj = (id?: string | null) => projects.find(p => p.id === id);
  const skill = (id?: string | null) => skills.find(s => s.id === id)?.name;
  const openPlan = plan.filter(p => p.status !== 'done');
  const pool = tasks.filter(t => !t.owner_id && t.status !== 'done');
  const taken = new Set<string>();

  const order = (a: Task, b: Task) =>
    (a.status === 'doing' ? 0 : 1) - (b.status === 'doing' ? 0 : 1) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.created_at.localeCompare(b.created_at);

  // ترتيب الأعضاء: اللي مالوش تاسك جاي الأول، بعدين اللي محتاج انتباه
  const lanes: Lane[] = r.states.map(m => {
    const mine = tasks.filter(t => t.owner_id === m.id);
    const open = mine.filter(t => t.status !== 'done').sort(order);
    const done = mine.filter(t => t.status === 'done').sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''));
    const current = open[0], queue = open.slice(1), next = queue[0];
    const rated = done.filter(t => t.done_on_time != null);
    const lane: Lane = {
      m, current, queue, next, lastDone: done[0], doneCount: done.length,
      onTimeRate: rated.length ? rated.filter(t => t.done_on_time).length / rated.length : null,
      daysOn: current ? daysBetween(current.created_at.slice(0, 10), today) : 0,
      late: Boolean(!onBreak && current?.due && daysBetween(current.due, today) - breakDays(addDays(current.due, 1), today, breaks) > 0),
      ready: Boolean(current && next),
    };
    return lane;
  });

  // الاقتراح: لكل عضو مالوش جاي، دوّر في التاسكات اللي من غير صاحب
  for (const L of lanes.sort((a, b) => Number(Boolean(a.next)) - Number(Boolean(b.next)) || b.m.priority - a.m.priority)) {
    if (L.next) continue;
    const mySkills = ms.filter(x => x.member_id === L.m.id);
    const ref = L.current ?? L.lastDone;
    let best: Suggest | undefined;
    for (const t of pool) {
      if (taken.has(t.id)) continue;
      const why: string[] = []; let sc = 0;
      // 1) مربوط بخطتك
      const p = proj(t.project_id);
      const pl = openPlan.find(x => overlap(x.text, `${t.title} ${p?.name ?? ''}`) > 0);
      if (pl) { sc += 30 + (/أسبوع/.test(pl.horizon) ? 10 : 0); why.push(`من خطتك: ${pl.text.slice(0, 40)}`); }
      // 2) استمرارية: نفس المشروع اللي شغال فيه
      if (ref?.project_id && ref.project_id === t.project_id) { sc += 15; why.push(`نفس مشروع ${p?.name ?? ''}`); }
      // 3) المهارة: نقطة تطوير عنده أو إتقانه مناسب للصعوبة
      const sk = mySkills.find(x => x.skill_id === t.skill_id);
      if (sk?.focus) { sc += 25; why.push(`بيطوّر ${skill(t.skill_id)}`); }
      const lvl = 1 + (sk?.mastery ?? 0.3) * 3 + (L.m.status === 'ready' ? 0.7 : L.m.status === 'need' ? -0.7 : 0);
      const fitD = 12 - Math.abs((t.difficulty ?? 2) - lvl) * 6; sc += fitD;
      if (fitD > 6) why.push(L.m.status === 'ready' ? 'صعوبة أعلى شوية، جاهز ليها' : L.m.status === 'need' ? 'أسهل، يرجّع ثقته' : 'صعوبة على قده');
      // 4) الميعاد
      if (t.due) { const d = daysBetween(today, t.due); sc += Math.max(0, 20 - d); if (d <= 7) why.push(`ميعادها ${d <= 0 ? 'عدّى' : `بعد ${d} يوم`}`); }
      // 5) القسم
      const owner = r.states.find(s => s.id === p?.owner_id);
      if (owner && owner.dept === L.m.dept) { sc += 10; why.push(`مشروع قسمه`); }
      if (!best || sc > best.score) best = { task: t, title: t.title, why, score: sc, from: 'pool' };
    }
    if (best && best.score >= 10) { taken.add(best.task!.id); L.suggest = best; }
    else {
      // مفيش تاسك جاهزة: اقترح من الخطة نفسها
      const pl = openPlan.find(x => overlap(x.text, `${L.m.dept} ${L.m.name} ${proj(ref?.project_id)?.name ?? ''}`) > 0) ?? openPlan[0];
      if (pl) L.suggest = { title: `خطوة في: ${pl.text}`, why: ['من خطتك، محتاج تحوّلها لتاسك'], score: 0, from: 'plan' };
    }
  }

  lanes.sort((a, b) => Number(a.ready) - Number(b.ready) || Number(b.late) - Number(a.late) || b.m.priority - a.m.priority);
  const readyN = lanes.filter(l => l.ready).length;
  return { lanes, readyN, total: lanes.length, projects, skills, plan: openPlan, pool: pool.filter(t => !taken.has(t.id)) };
}

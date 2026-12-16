// محركات الرادار: قواعد وحسابات بتشتغل جوه الموقع من غير ذكاء اصطناعي
import { db, rows, getKV } from './db';
import { kindValue, kindLabel, loadKinds } from './kinds';
import { todayISO, daysBetween, addDays } from './dates';
import { getBreaks, inBreak, activeBreak, breakDays, clampSince } from './breaks';

export type Item = {
  kind: string;            // نوع الاقتراح (للتعلم من رأيك)
  level: 'need' | 'ready' | 'info';
  title: string;
  why: string;
  href?: string;
  confidence: number;      // 0..1
  score: number;
};

export type MemberState = {
  id: string; name: string; dept: string; role: string; leader_id?: string;
  status: 'need' | 'ready' | 'ok' | 'new';
  followDays: number; priority: number;
  reasons: string[];
  lastEntry?: string; silence: number;
  pos14: number; neg14: number; trend: number; shiftWeek?: string;
  overdue: number; openPromises: number; newSinceFollow: number; last_followed_at?: string;
};

export const DEFAULT_SETTINGS = {
  silenceDays: 7,
  readyPositives: 3,
  needNegatives: 2,
  morningTop: 3,
  morningOn: true,
  startDate: '',
  model: '',
  temperature: 0.2,
  // الأقسام
  minDept: 2, maxLoad: 3, chronicWeeks: 3,
  // المتابعة
  followEvery: 2, wNeed: 50, wReady: 25, wNew: 15, wDay: 3, wFresh: 4,
  // المرشحين والخطة
  stages: 'مقابلة، اختبار، تجربة، قرار',
  horizons: 'الأسبوع، الشهر، الترم',
  vaultCats: 'خطط، أسرار، أشخاص، أفكار',
};
export type Settings = typeof DEFAULT_SETTINGS;

export async function settings(): Promise<Settings> {
  const [s] = await Promise.all([getKV('settings', {}), loadKinds()]);
  return { ...DEFAULT_SETTINGS, ...s };
}
export const list = (t: string) => String(t ?? '').split(/[،,\n]/).map(x => x.trim()).filter(Boolean);

// خوارزمية CUSUM: بتلقط اللحظة اللي المتوسط نزل فيها
export function cusumDown(series: number[], k = 0.5, h = 2) {
  if (series.length < 4) return -1;
  const base = series.slice(0, Math.ceil(series.length / 2));
  const mean = base.reduce((a, b) => a + b, 0) / base.length;
  let s = 0, start = -1;
  for (let i = 0; i < series.length; i++) {
    const prev = s;
    s = Math.max(0, s + (mean - series[i] - k));
    if (prev === 0 && s > 0) start = i;
    if (s > h) return start;
  }
  return -1;
}

// Bayesian Knowledge Tracing: تحديث نسبة الإتقان بعد كل مهمة
export function bkt(p: number, correct: boolean, guess = 0.2, slip = 0.1, learn = 0.15) {
  const post = correct ? (p * (1 - slip)) / (p * (1 - slip) + (1 - p) * guess) : (p * slip) / (p * slip + (1 - p) * (1 - guess));
  return Math.min(0.99, post + (1 - post) * learn);
}

// Thompson sampling: الاقتراحات اللي بتقول عليها "مفيد" بتطلع فوق
function betaSample(a: number, b: number) {
  const g = (k: number) => { let x = 0; for (let i = 0; i < k; i++) x -= Math.log(Math.random()); return x; };
  const x = g(Math.max(1, Math.round(a))), y = g(Math.max(1, Math.round(b)));
  return x / (x + y);
}

export async function radar() {
  const S = await settings();
  const today = todayISO();
  const [breaks] = await Promise.all([getBreaks()]);
  const onBreak = activeBreak(breaks, today);
  const since = clampSince(addDays(today, -60), S.startDate);
  const [members, entries, tasks, promises, skills, mskills, reminders, ideas, projects, fb] = await Promise.all([
    rows(db().from('members').select('id,name,role,leader_id,last_followed_at,departments(name)').eq('status', 'active').order('name')),
    rows(db().from('entries').select('member_id,kind,value,occurred_on,created_at,related_member_id').gte('occurred_on', since)),
    rows(db().from('tasks').select('id,title,owner_id,due,status,project_id,created_at')),
    rows(db().from('promises').select('id,member_id,text,due,done,by_me').eq('done', false)),
    rows(db().from('skills').select('id,name')),
    rows(db().from('member_skills').select('member_id,skill_id,mastery,focus')),
    rows(db().from('reminders').select('id,text,due_on').eq('done', false)),
    rows(db().from('ideas').select('id,text,next_resurface,status').in('status', ['new', 'growing'])),
    rows(db().from('projects').select('id,name,status,owner_id').eq('status', 'active')),
    rows(db().from('feedback').select('kind,useful')),
  ]);

  const byMember = new Map<string, any[]>();
  // غياب/تأخير جوه فترة إجازة مش بيتحسب
  for (const e of entries.filter(e => !(inBreak(e.occurred_on, breaks) && /^(attendance|meeting)_(absent|late)/.test(e.kind)))) { if (!e.member_id) continue; (byMember.get(e.member_id) ?? byMember.set(e.member_id, []).get(e.member_id)!).push(e); }
  const name = (id: string) => members.find(m => m.id === id)?.name ?? '';

  const states: MemberState[] = members.map(m => {
    const es = (byMember.get(m.id) ?? []).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
    const last = es[0]?.occurred_on;
    const silence = last ? Math.max(0, daysBetween(last, today) - breakDays(addDays(last, 1), today, breaks)) : 99;
    const in14 = es.filter(e => daysBetween(e.occurred_on, today) <= 14);
    const val = (e: any) => (e.kind === 'energy' ? 0 : e.value ?? kindValue(e.kind));
    const pos14 = in14.filter(e => val(e) > 0).length, neg14 = in14.filter(e => val(e) < 0).length;
    const sum = (a: any[]) => a.reduce((s, e) => s + val(e), 0);
    const recent = sum(es.filter(e => daysBetween(e.occurred_on, today) <= 21));
    const before = sum(es.filter(e => { const d = daysBetween(e.occurred_on, today); return d > 21 && d <= 42; }));
    const trend = recent - before;
    const weeks = Array.from({ length: 8 }, (_, w) => sum(es.filter(e => { const d = daysBetween(e.occurred_on, today); return d >= (7 - w) * 7 && d < (8 - w) * 7; })));
    const shift = cusumDown(weeks);
    const late = (d: string) => daysBetween(d, today) - breakDays(addDays(d, 1), today, breaks) > 0;
    const overdue = onBreak ? 0 : tasks.filter(t => t.owner_id === m.id && t.status !== 'done' && t.due && late(t.due)).length;
    const openPromises = onBreak ? 0 : promises.filter(p => p.member_id === m.id && p.due && late(p.due)).length;
    const newSinceFollow = es.filter(e => !m.last_followed_at || e.created_at > m.last_followed_at).length;
    const reasons: string[] = [];
    let status: MemberState['status'] = 'ok';
    const empty = es.length === 0;
    if (!empty && !onBreak && silence >= S.silenceDays) reasons.push(`مفيش أخبار من ${silence} يوم`);
    if (neg14 >= S.needNegatives) reasons.push(`${neg14} إشارات سلبية في أسبوعين`);
    if (overdue) reasons.push(`${overdue} مهمة متأخرة`);
    if (openPromises) reasons.push(`${openPromises} وعد عدّى ميعاده`);
    if (shift >= 0) reasons.push(`أداؤه اتغير للأسوأ من حوالي ${8 - shift} أسابيع`);
    if (trend <= -2 && !reasons.length) reasons.push('الزخم نازل عن الشهر اللي فات');
    if (reasons.length) status = 'need';
    else if (empty) { status = 'new'; reasons.push('لسه مفيش حاجة متسجلة'); }
    else if (pos14 >= S.readyPositives && neg14 === 0) { status = 'ready'; reasons.push(`${pos14} إشارات إيجابية في أسبوعين ومفيش سلبي`); }
    // أولوية المتابعة: الحالة + أيام من آخر متابعة + الجديد اللي اتسجل من بعدها
    const followDays = m.last_followed_at ? daysBetween(String(m.last_followed_at).slice(0, 10), today) : 99;
    const priority = (status === 'need' ? S.wNeed : status === 'ready' ? S.wReady : status === 'new' ? S.wNew : 0) + Math.min(followDays, 14) * S.wDay + newSinceFollow * S.wFresh - (followDays < Math.max(1, S.followEvery) ? 100 - followDays * 10 : 0);
    return { followDays, priority, id: m.id, name: m.name, dept: m.departments?.name ?? '', role: m.role, leader_id: m.leader_id, status, reasons, lastEntry: last, silence, pos14, neg14, trend, shiftWeek: shift >= 0 ? String(8 - shift) : undefined, overdue, openPromises, newSinceFollow, last_followed_at: m.last_followed_at };
  });

  const items: Item[] = [];
  for (const s of states) {
    if (s.status === 'need') items.push({ kind: 'member_need', level: 'need', title: `${s.name} محتاج انتباهك`, why: s.reasons.join(' · '), href: `/members/${s.id}`, confidence: Math.min(0.9, 0.4 + 0.15 * s.reasons.length), score: 50 + 10 * s.reasons.length });
    if (s.status === 'ready') items.push({ kind: 'member_ready', level: 'ready', title: `${s.name} جاهز لمسؤولية أكبر`, why: s.reasons.join(' · '), href: `/members/${s.id}`, confidence: Math.min(0.85, 0.3 + 0.1 * s.pos14), score: 40 + s.pos14 });
  }
  for (const t of tasks.filter(t => t.status !== 'done')) {
    if (!t.owner_id) items.push({ kind: 'task_no_owner', level: 'need', title: `مهمة من غير مسؤول: ${t.title}`, why: 'أي مهمة مالهاش صاحب واحد غالبًا مش هتتعمل', href: '/projects', confidence: 0.8, score: 45 });
  }
  // معامل الغياب (Bus factor)
  for (const sk of skills) {
    const strong = mskills.filter(x => x.skill_id === sk.id && x.mastery >= 0.6);
    if (strong.length === 1) items.push({ kind: 'bus_factor', level: 'info', title: `مهارة ${sk.name} واقفة على ${name(strong[0].member_id)} بس`, why: 'لو غاب، محدش يعرف يكمل. درّب حد تاني', href: `/members/${strong[0].member_id}`, confidence: 0.7, score: 30 });
  }
  for (const p of projects) {
    const open = tasks.filter(t => t.project_id === p.id && t.status !== 'done');
    const late = open.filter(t => t.due && t.due < today).length;
    if (late >= 2) items.push({ kind: 'project_stuck', level: 'need', title: `مشروع ${p.name} فيه ${late} مهام متأخرة`, why: 'شوف إيه اللي معطله', href: '/projects', confidence: 0.75, score: 48 });
  }
  for (const r of reminders.filter(r => r.due_on && r.due_on <= today)) items.push({ kind: 'reminder', level: 'need', title: r.text, why: 'تذكير النهارده', href: '/brain', confidence: 1, score: 70 });
  for (const i of ideas.filter(i => i.next_resurface && i.next_resurface <= today).slice(0, 2)) items.push({ kind: 'idea_resurface', level: 'info', title: `فكرة رجعتلك: ${i.text}`, why: 'لسه في وقتها؟ طوّرها أو ارميها', href: '/brain', confidence: 0.5, score: 20 });
  // الوعود اللي إنت قايلها
  const mine = promises.filter(p => p.by_me && p.due && p.due < today);
  if (mine.length) items.push({ kind: 'my_promises', level: 'need', title: `عندك ${mine.length} وعد عدّى ميعاده`, why: mine.map(p => `${name(p.member_id)}: ${p.text}`).join(' · '), href: '/', confidence: 0.9, score: 65 });

  // ترتيب بالتعلم من رأيك
  const stats = new Map<string, { a: number; b: number }>();
  for (const f of fb) { const s = stats.get(f.kind) ?? { a: 1, b: 1 }; f.useful ? s.a++ : s.b++; stats.set(f.kind, s); }
  for (const it of items) { const s = stats.get(it.kind) ?? { a: 1, b: 1 }; it.score = it.score * (0.5 + betaSample(s.a, s.b)); }
  items.sort((a, b) => b.score - a.score);

  return { states, items, settings: S };
}

export function summaryLine(s: MemberState) {
  if (s.status === 'need') return s.reasons[0];
  if (s.status === 'ready') return 'جاهز لتحدي';
  if (s.status === 'new') return 'لسه مفيش بيانات';
  return s.lastEntry ? `آخر حاجة ${s.silence === 0 ? 'النهارده' : `من ${s.silence} يوم`}` : 'مفيش بيانات';
}

export { kindLabel };

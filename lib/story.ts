// قصة العضو وخريطته: كل حاجة هنا محسوبة من اللي اتسجل، من غير ذكاء اصطناعي
import { db, rows } from './db';
import { KINDS, kindLabel } from './kinds';
import { getBreaks, inBreak, startDate, clampSince } from './breaks';
import { todayISO, addDays, daysBetween } from './dates';
import { cusumDown } from './engines';

export type Chapter = { start: string; net: number; count: number; title: string; tone: 'up' | 'down' | 'flat' | 'quiet'; highlights: string[]; milestone?: string };
export type Dim = { key: string; label: string; me: number; team: number };
export type Node = { id: string; name: string; dept: string; give: number; take: number; tie: 'leader' | 'team' | 'help' };
export type NextStep = { title: string; why: string; kind: 'reach' | 'challenge' | 'talk' | 'grow' | 'start' };

const W = 12; // أسابيع القصة
const val = (e: any) => (e.kind === 'energy' ? 0 : e.value ?? KINDS[e.kind]?.value ?? 0);

// 5 أبعاد للتصرفات، من 0 لـ 1
function dims(es: any[], tasks: any[]) {
  const c = (...k: string[]) => es.filter(e => k.includes(e.kind)).length;
  const kept = c('early', 'on_time', 'promise_kept') + tasks.filter(t => t.done_on_time).length;
  const broke = c('late_silent', 'promise_broken') + tasks.filter(t => t.done_on_time === false).length;
  const att = c('attendance_present', 'meeting_present', 'attendance_remote', 'meeting_remote', 'attendance_vacation', 'meeting_vacation'), miss = c('attendance_absent', 'meeting_absent', 'attendance_late', 'meeting_late');
  return {
    commit: kept + broke ? kept / (kept + broke) : 0.5,
    initiative: Math.min(1, c('initiative') / 3),
    lift: Math.min(1, c('helped', 'taught') / 4),
    quality: Math.min(1, Math.max(0, (c('quality_high') - c('quality_low') + 1) / 3)),
    presence: att + miss ? att / (att + miss) : 0.5,
    growth: Math.min(1, c('learned') / 3),
  };
}
const DIM_LABEL: Record<string, string> = { commit: 'التزام', initiative: 'مبادرة', lift: 'بيرفع غيره', quality: 'جودة', presence: 'حضور', growth: 'تعلّم' };

export async function memberStory(id: string) {
  const today = todayISO();
  const since = addDays(today, -W * 7);
  const [SD, breaks] = await Promise.all([startDate(), getBreaks()]);
  const [members, entries, tasks, ms, skills] = await Promise.all([
    rows(db().from('members').select('id,name,leader_id,departments(name)').eq('status', 'active')),
    rows(db().from('entries').select('id,member_id,related_member_id,kind,value,text,occurred_on').gte('occurred_on', clampSince(addDays(today, -365), SD))),
    rows(db().from('tasks').select('owner_id,status,done_on_time,done_at')),
    rows(db().from('member_skills').select('member_id,skill_id,mastery,focus,plan,mentor_id')),
    rows(db().from('skills').select('id,name')),
  ]);
  const name = (x: string) => members.find(m => m.id === x)?.name ?? '';
  const me = members.find(m => m.id === id);
  const mine = entries.filter(e => e.member_id === id).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));

  // 1) الزخم: صافي كل أسبوع
  const weekOf = (d: string) => Math.floor(daysBetween(d, today) / 7); // 0 = الأسبوع ده
  const series = Array.from({ length: W }, (_, i) => mine.filter(e => weekOf(e.occurred_on) === W - 1 - i).reduce((s, e) => s + val(e), 0));
  const shift = cusumDown(series.slice(-8));

  // 2) الفصول: أسبوع أسبوع، بعنوان من أقوى حدث فيه
  const firsts = new Map<string, string>(); // أول مرة يعمل حاجة = لحظة مهمة
  for (const e of mine) if (!firsts.has(e.kind) && ['initiative', 'taught', 'helped', 'quality_high', 'learned'].includes(e.kind)) firsts.set(e.kind, e.id);
  const chapters: Chapter[] = [];
  for (let w = W - 1; w >= 0; w--) {
    const es = mine.filter(e => weekOf(e.occurred_on) === w);
    const start = addDays(today, -(w * 7 + 6));
    if (!es.length) { const brk = [0, 1, 2, 3, 4, 5, 6].filter(i => inBreak(addDays(start, i), breaks)).length >= 4; chapters.push({ start, net: 0, count: 0, title: brk ? 'إجازة' : 'هادي', tone: 'quiet', highlights: [] }); continue; }
    const net = es.reduce((s, e) => s + val(e), 0);
    const has = (...k: string[]) => es.some(e => k.includes(e.kind));
    const title = has('initiative') ? 'بادر' : has('taught', 'helped') ? 'رفع غيره' : has('quality_high') ? 'شغل عالي' : has('learned') ? 'اتعلم' : has('late_silent', 'promise_broken') ? 'وقع' : has('attendance_absent', 'meeting_absent') ? 'غاب' : net > 0 ? 'ماشي' : 'عادي';
    const ranked = [...es].sort((a, b) => Math.abs(val(b)) - Math.abs(val(a)));
    const highlights = ranked.slice(0, 3).map(e => kindLabel(e.kind) + (e.related_member_id ? ` (${name(e.related_member_id)})` : '') + (e.text && e.kind !== 'attendance_present' ? `: ${e.text.slice(0, 40)}` : ''));
    const first = es.find(e => [...firsts.values()].includes(e.id));
    chapters.push({ start, net, count: es.length, title, tone: net >= 2 ? 'up' : net <= -1 ? 'down' : 'flat', highlights, milestone: first ? `أول مرة: ${kindLabel(first.kind)}` : undefined });
  }

  // الأسابيع الهادية ورا بعض بتتدمج في فصل واحد
  const merged: Chapter[] = [];
  for (const c of chapters) {
    const prev = merged[merged.length - 1];
    if (c.tone === 'quiet' && prev?.tone === 'quiet' && c.title === 'هادي' && /^هادي/.test(prev.title)) { const n = (Number(prev.title.match(/\d+/)?.[0]) || 1) + 1; prev.title = `هادي ${n} أسابيع`; }
    else merged.push({ ...c });
  }
  chapters.length = 0; chapters.push(...merged);

  // 3) البصمة: أبعاده مقارنة بمتوسط الفريق
  const recent = (mid: string) => entries.filter(e => e.member_id === mid && e.occurred_on >= since);
  const all = members.map(m => dims(recent(m.id), tasks.filter(t => t.owner_id === m.id)));
  const mine6 = dims(recent(id), tasks.filter(t => t.owner_id === id));
  const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const dimList: Dim[] = Object.keys(DIM_LABEL).map(k => ({ key: k, label: DIM_LABEL[k], me: (mine6 as any)[k], team: median(all.map(d => (d as any)[k])) }));
  const strongest = [...dimList].sort((a, b) => (b.me - b.team) - (a.me - a.team))[0];
  const weakest = [...dimList].sort((a, b) => (a.me - a.team) - (b.me - b.team))[0];

  // 4) العلاقات: مين حواليه ومين بيساعد مين
  const net = new Map<string, Node>();
  const add = (mid: string, tie: Node['tie']) => { if (!mid || mid === id) return null; const m = members.find(x => x.id === mid); if (!m) return null; if (!net.has(mid)) net.set(mid, { id: mid, name: m.name, dept: m.departments?.name ?? '', give: 0, take: 0, tie }); return net.get(mid)!; };
  if (me?.leader_id) add(me.leader_id, 'leader');
  for (const m of members) if (m.leader_id === id || (me?.leader_id && m.leader_id === me.leader_id)) add(m.id, 'team');
  for (const e of entries.filter(e => ['helped', 'taught'].includes(e.kind))) {
    if (e.member_id === id && e.related_member_id) { const n = add(e.related_member_id, 'help'); if (n) n.give++; }
    if (e.related_member_id === id) { const n = add(e.member_id, 'help'); if (n) n.take++; }
  }
  const nodes = [...net.values()].sort((a, b) => (b.give + b.take) - (a.give + a.take)).slice(0, 10);

  // 5) المهارات
  const skillRows = ms.filter(x => x.member_id === id).map(x => {
    const best = ms.filter(y => y.skill_id === x.skill_id && y.member_id !== id).sort((a, b) => b.mastery - a.mastery)[0];
    return { ...x, name: skills.find(s => s.id === x.skill_id)?.name ?? '', mentor: x.mentor_id ? name(x.mentor_id) : best && best.mastery > x.mastery + 0.15 ? name(best.member_id) : '' };
  }).sort((a, b) => Number(b.focus) - Number(a.focus) || b.mastery - a.mastery);

  // 6) الخطوة الجاية: قاعدة واحدة بتكسب
  const last = mine[mine.length - 1];
  const silence = last ? daysBetween(last.occurred_on, today) : 999;
  const neg = mine.filter(e => daysBetween(e.occurred_on, today) <= 14 && val(e) < 0).length;
  const pos = mine.filter(e => daysBetween(e.occurred_on, today) <= 14 && val(e) > 0).length;
  const focus = skillRows.find(s => s.focus);
  let next: NextStep;
  if (!mine.length) next = { kind: 'start', title: 'سجّل أول حاجة عنه', why: 'من غير بيانات مفيش قصة' };
  else if (neg >= 2 || shift >= 0) next = { kind: 'talk', title: 'قعدة فردية قصيرة', why: neg >= 2 ? `${neg} إشارات سلبية في أسبوعين` : 'أداؤه نزل في الأسابيع الأخيرة' };
  else if (silence >= 7) next = { kind: 'reach', title: 'كلّمه النهارده', why: `ساكت من ${silence} يوم` };
  else if (pos >= 3) next = { kind: 'challenge', title: focus ? `مهمة أصعب في ${focus.name}` : 'إديله مسؤولية أكبر', why: `${pos} إشارات إيجابية في أسبوعين` };
  else if (focus) next = { kind: 'grow', title: `خطوة في ${focus.name}`, why: focus.mentor ? `مع ${focus.mentor}` : `إتقانه ${Math.round(focus.mastery * 100)}%` };
  else next = { kind: 'grow', title: `قوّي ${weakest.label}`, why: 'أضعف نقطة عنده مقارنة بالفريق' };

  // 7) سطر واحد يلخص
  const trendNow = series.slice(-3).reduce((a, b) => a + b, 0), trendBefore = series.slice(-6, -3).reduce((a, b) => a + b, 0);
  const headline = !mine.length ? 'لسه القصة مبدأتش'
    : [trendNow > trendBefore ? 'طالع' : trendNow < trendBefore ? 'نازل' : 'ثابت',
       strongest.me > strongest.team ? `أقوى ما فيه: ${strongest.label}` : '',
       silence >= 5 ? `ساكت ${silence} يوم` : ''].filter(Boolean).join(' · ');

  return { series, shift, chapters, dims: dimList, nodes, skills: skillRows, next, headline, silence, total: mine.length };
}

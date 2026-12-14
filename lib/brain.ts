// مخي: الخطة + الأفكار + "أفكار قدامك" اللي بتطلع لوحدها من ربط البيانات ببعض
import { db, rows, getKV } from './db';
import { radar } from './engines';
import { deptHealth } from './depts';
import { todayISO, daysBetween } from './dates';

export type PlanItem = { id: string; text: string; horizon: string; status: 'open' | 'doing' | 'done'; created: string; touched: string };
export type Spark = { kind: string; text: string; why: string; href?: string; score: number };

// بيلاقي الأسماء (أعضاء وأقسام) اللي جوه أي نص
export function linksIn(text: string, members: { id: string; name: string }[], depts: { id: string; name: string }[]) {
  const t = ` ${text} `;
  const ms = members.filter(m => t.includes(m.name) || (m.name.split(' ')[0].length > 2 && t.includes(` ${m.name.split(' ')[0]} `) && members.filter(x => x.name.split(' ')[0] === m.name.split(' ')[0]).length === 1));
  const ds = depts.filter(d => t.toLowerCase().includes(d.name.toLowerCase()) || t.toLowerCase().includes(d.name.split(' ')[0].toLowerCase()));
  return { members: ms, depts: ds };
}

export async function brain() {
  const today = todayISO();
  const r = await radar();
  const [depts, plan, notes, ideas, reminders, ms, skills, candidates, fb, promises] = await Promise.all([
    deptHealth(r),
    getKV<PlanItem[]>('plan', []),
    rows(db().from('notes').select('*').order('created_at', { ascending: false }).limit(40)),
    rows(db().from('ideas').select('*').in('status', ['new', 'growing']).order('created_at', { ascending: false })),
    rows(db().from('reminders').select('*').eq('done', false).order('due_on')),
    rows(db().from('member_skills').select('member_id,skill_id,mastery,focus')),
    rows(db().from('skills').select('id,name')),
    rows(db().from('members').select('id,name,custom,department_id,departments(name)').eq('status', 'candidate')),
    rows(db().from('feedback').select('kind,useful')),
    rows(db().from('promises').select('text,due,member_id').eq('done', false).eq('by_me', true)),
  ]);
  const members = r.states.map(s => ({ id: s.id, name: s.name }));
  const name = (id: string) => r.states.find(s => s.id === id)?.name ?? '';
  const skill = (id: string) => skills.find(s => s.id === id)?.name ?? '';
  const sp: Spark[] = [];

  // 1) الأقسام
  for (const d of depts) for (const v of d.verdicts) {
    if (v.key === 'chronic') sp.push({ kind: 'dept_chronic', text: `${d.name}: تقصير متكرر. القاعدة واضحة عندهم؟`, why: v.why + ' · جرّب قعدة مع الليدر وحدد توقع واحد للأسبوع', href: '/members?v=depts', score: 80 });
    if (v.key === 'more') {
      const donor = depts.find(x => x.id !== d.id && x.size > 3 && !x.verdicts.some(y => y.key === 'more'));
      const ready = donor?.members.find(m => m.status === 'ready');
      sp.push({ kind: 'dept_more', text: ready ? `${d.name} محتاج ناس: ${ready.name} من ${donor!.name} جاهز، يستلف؟` : `${d.name} محتاج أعضاء. التجنيد الجاي يبدأ بيه`, why: v.why, href: ready ? `/members/${ready.id}` : '/members?v=cand', score: 70 });
    }
    if (v.key === 'leader' && d.leader) sp.push({ kind: 'dept_leader', text: `${d.leader.name} محتاج دعم في قيادة ${d.name}`, why: v.why, href: `/members/${d.leader.id}`, score: 65 });
  }
  // 2) مهارة واقفة على شخص واحد ← ورشة
  const strong = new Map<string, string[]>();
  for (const x of ms) if (x.mastery >= 0.6) strong.set(x.skill_id, [...(strong.get(x.skill_id) ?? []), x.member_id]);
  for (const [sid, who] of strong) if (who.length === 1) {
    const learner = ms.filter(x => x.skill_id === sid && x.member_id !== who[0]).sort((a, b) => Number(b.focus) - Number(a.focus) || b.mastery - a.mastery)[0];
    sp.push({ kind: 'workshop', text: `${name(who[0])} يعمل ورشة ${skill(sid)}${learner ? ` لـ ${name(learner.member_id)}` : ''}`, why: `${skill(sid)} واقفة عليه لوحده`, href: `/members/${who[0]}`, score: 55 });
  }
  // 3) نقطة تطوير + حد شاطر فيها = زوج
  for (const x of ms.filter(x => x.focus)) {
    const mentor = ms.filter(y => y.skill_id === x.skill_id && y.member_id !== x.member_id && y.mastery >= x.mastery + 0.25).sort((a, b) => b.mastery - a.mastery)[0];
    if (mentor && name(mentor.member_id) && name(x.member_id)) sp.push({ kind: 'pair', text: `${name(x.member_id)} + ${name(mentor.member_id)} في ${skill(x.skill_id)}`, why: `فرق إتقان ${Math.round((mentor.mastery - x.mastery) * 100)}%`, href: `/members/${x.member_id}`, score: 45 });
  }
  // 4) جاهز لتحدي ومفيش حد مديله حاجة
  for (const s of r.states.filter(s => s.status === 'ready')) sp.push({ kind: 'challenge', text: `${s.name} جاهز. إيه أصعب حاجة ممكن تديهاله؟`, why: s.reasons[0], href: `/members/${s.id}`, score: 50 });
  // 5) خطتك
  for (const p of plan.filter(p => p.status !== 'done')) {
    const idle = daysBetween(p.touched, today);
    const l = linksIn(p.text, members, depts);
    const hot = l.depts.flatMap(d => depts.find(x => x.id === d.id)?.verdicts.filter(v => v.level === 'need') ?? []);
    if (hot.length) sp.push({ kind: 'plan_link', text: `خطتك "${p.text.slice(0, 40)}" مرتبطة بمشكلة: ${hot[0].label}`, why: hot[0].why, href: '/brain', score: 75 });
    else if (idle >= 10) sp.push({ kind: 'plan_idle', text: `"${p.text.slice(0, 40)}" واقفة من ${idle} يوم`, why: 'تكمل ولا تشيلها؟', href: '/brain', score: 40 + Math.min(idle, 30) });
  }
  // 6) أفكارك عن ناس محتاجين انتباه
  for (const n of notes.slice(0, 20)) {
    const l = linksIn(n.text, members, depts);
    const m = l.members.map(x => r.states.find(s => s.id === x.id)).find(s => s?.status === 'need');
    if (m) sp.push({ kind: 'note_link', text: `كتبت عن ${m.name}، وهو دلوقتي محتاج انتباه`, why: `"${n.text.slice(0, 50)}"`, href: `/members/${m.id}`, score: 60 });
  }
  // 7) مرشح يسد نقص
  const gaps = skills.filter(s => !(strong.get(s.id)?.length));
  for (const c of candidates) {
    const cs = String(c.custom?.skills ?? '');
    const fills = gaps.filter(g => cs.includes(g.name)).map(g => g.name);
    const needDept = depts.find(d => d.name === c.departments?.name && d.verdicts.some(v => v.key === 'more'));
    if (fills.length || needDept) sp.push({ kind: 'cand_fit', text: `المرشح ${c.name} ${fills.length ? `يسد نقص ${fills.join('، ')}` : `في قسم محتاج ناس`}`, why: needDept ? `${needDept.name} محتاج أعضاء` : 'محدش في الفريق متقنها', href: `/members/${c.id}`, score: 68 });
  }
  // 8) إنت
  const late = promises.filter(p => p.due && p.due < today);
  if (late.length) sp.push({ kind: 'my_promise', text: `عندك ${late.length} وعد عدّى ميعاده`, why: late.map(p => `${name(p.member_id)}: ${p.text}`).join(' · '), href: '/', score: 85 });
  const followed = r.states.filter(s => s.followDays <= 2).length;
  if (r.states.length && followed / r.states.length < 0.5) sp.push({ kind: 'my_follow', text: `تابعت ${followed} بس من ${r.states.length} في آخر يومين`, why: 'ابدأ بأعلى واحد في النهارده', href: '/', score: 58 });

  // ترتيب بتقييمك (نفس فكرة الرادار)
  const st = new Map<string, { a: number; b: number }>();
  for (const f of fb) { const s = st.get(f.kind) ?? { a: 1, b: 1 }; f.useful ? s.a++ : s.b++; st.set(f.kind, s); }
  for (const s of sp) { const x = st.get(s.kind) ?? { a: 1, b: 1 }; s.score *= 0.5 + x.a / (x.a + x.b); }
  sp.sort((a, b) => b.score - a.score);

  const linkedNotes = notes.map(n => ({ ...n, links: linksIn(n.text, members, depts) }));
  return { plan, sparks: sp.slice(0, 8), depts, notes: linkedNotes, ideas, reminders, members, today };
}

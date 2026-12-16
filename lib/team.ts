// تحليل الفريق: النقص في المهارات، شبكة المساعدة، ومين يصلح يبقى ليدر
import { db, rows } from './db';
import { startDate, clampSince } from './breaks';
import { todayISO, addDays, daysBetween } from './dates';

const STRONG = 0.6;

export async function teamAnalysis() {
  const since = clampSince(addDays(todayISO(), -90), await startDate());
  const [members, skills, ms, entries, tasks] = await Promise.all([
    rows(db().from('members').select('id,name,role,leader_id,department_id,departments(name)').eq('status', 'active').order('name')),
    rows(db().from('skills').select('id,name').order('name')),
    rows(db().from('member_skills').select('member_id,skill_id,mastery,focus')),
    rows(db().from('entries').select('member_id,related_member_id,kind,value,occurred_on').gte('occurred_on', since)),
    rows(db().from('tasks').select('owner_id,status,done_on_time,difficulty')),
  ]);
  const name = (id: string) => members.find(m => m.id === id)?.name ?? '';

  // 1) مصفوفة المهارات والنقص
  const matrix = skills.map(s => {
    const row = members.map(m => ms.find(x => x.member_id === m.id && x.skill_id === s.id)?.mastery ?? null);
    const strong = members.filter((_, i) => (row[i] ?? 0) >= STRONG);
    const best = Math.max(0, ...row.map(v => v ?? 0));
    return { skill: s, row, strong: strong.map(m => m.name), best, gap: best < STRONG, single: strong.length === 1 };
  });
  const gaps = matrix.filter(x => x.gap).map(x => x.skill.name);
  const singles = matrix.filter(x => x.single).map(x => `${x.skill.name} (${x.strong[0]})`);

  // 2) شبكة المساعدة: مين بيساعد مين
  const links = new Map<string, number>();
  const gave = new Map<string, number>(), got = new Map<string, number>();
  for (const e of entries) {
    if (!['helped', 'taught'].includes(e.kind) || !e.member_id) continue;
    gave.set(e.member_id, (gave.get(e.member_id) ?? 0) + 1);
    if (e.related_member_id) {
      got.set(e.related_member_id, (got.get(e.related_member_id) ?? 0) + 1);
      const k = `${e.member_id}>${e.related_member_id}`; links.set(k, (links.get(k) ?? 0) + 1);
    }
  }
  const pairs = [...links.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => { const [a, b] = k.split('>'); return { from: name(a), to: name(b), n }; });
  const isolated = members.filter(m => !gave.get(m.id) && !got.get(m.id)).map(m => m.name);

  // 3) جاهزية القيادة: 5 أبعاد من التصرفات (مش من الانطباع)
  const leaders = members.map(m => {
    const es = entries.filter(e => e.member_id === m.id);
    const c = (...k: string[]) => es.filter(e => k.includes(e.kind)).length;
    const ts = tasks.filter(t => t.owner_id === m.id && t.status === 'done');
    const onTime = ts.length ? ts.filter(t => t.done_on_time).length / ts.length : null;
    const commit = c('early', 'on_time', 'promise_kept'), broke = c('late_silent', 'promise_broken');
    const reliability = commit + broke ? commit / (commit + broke) : onTime;
    const attend = c('attendance_present', 'meeting_present', 'attendance_remote', 'meeting_remote', 'attendance_vacation', 'meeting_vacation'), miss = c('attendance_absent', 'meeting_absent', 'attendance_late', 'meeting_late');
    const dims = {
      'بيرفع غيره': Math.min(1, c('helped', 'taught') / 4),
      'مبادرة': Math.min(1, c('initiative') / 3),
      'التزام': reliability ?? 0,
      'حضور': attend + miss ? attend / (attend + miss) : 0,
      'جودة': Math.min(1, Math.max(0, (c('quality_high') - c('quality_low') + 1) / 3)),
    };
    const evidence = es.length + ts.length;
    const score = Object.values(dims).reduce((a, b) => a + b, 0) / 5;
    const team = members.filter(x => x.leader_id === m.id);
    return { id: m.id, name: m.name, role: m.role, dept: m.departments?.name ?? '', dims, score, evidence, confidence: Math.min(0.9, evidence / 25), leads: team.map(x => x.name) };
  }).sort((a, b) => b.score - a.score);

  return { members, matrix, gaps, singles, pairs, isolated, leaders, gave, got, name };
}

// خوارزميات غرفة التفكير (منقولة من prep.js في أوبسيدين زي ما هي)
export type Point = { id: string; title: string; why: string; example: string; action: string; prio: number; hard: number; said: boolean; replies: Record<string, string>; born: string };
export type Run = { id: string; sec: number; target: number; clear: number };
export type Plan = { goal: string; close: string; total: number; points: Point[]; run: Run[] };
export type Case = { id: string; who: string; fact: string; effect: string; ask: string; deal: string; date: string };
export type Review = { date: string; r: number[]; worked: string; change: string; minutes?: string; ready: number; pace: number | null };
export type PrepState = { plan: Plan; bank: Point[]; cases: Case[]; reviews: Review[] };

export const blank = (): Plan => ({ goal: '', close: '', total: 30, points: [], run: [] });
export const emptyState = (): PrepState => ({ plan: blank(), bank: [], cases: [], reviews: [] });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(new Date());
export const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const newPoint = (title: string): Point => ({ id: uid(), title, why: '', example: '', action: '', prio: 2, hard: 2, said: false, replies: {}, born: today() });

export const words = (t: string, list: string[]) => list.filter(w => ` ${t} `.includes(` ${w} `));
export const VAGUE = ['حاجة', 'حاجه', 'كده', 'يعني', 'ممكن', 'شوية', 'نوعا'];

export function strength(p: Point) {
  const filled = (x: string, n: number) => Math.min((x ?? '').trim().length / n, 1);
  const vague = words([p.title, p.why, p.example, p.action].join(' '), VAGUE);
  const score = Math.round(30 * filled(p.why, 20) + 30 * filled(p.example, 20) + 30 * filled(p.action, 12) + (p.title.trim() && p.title.length <= 80 ? 10 : 0) - Math.min(vague.length * 5, 15));
  const gaps: string[] = [];
  if (filled(p.why, 20) < 1) gaps.push('ليه تهمهم؟');
  if (filled(p.example, 20) < 1) gaps.push('مثال أوضح');
  if (filled(p.action, 12) < 1) gaps.push('المطلوب بعدها');
  if (vague.length) gaps.push('كلام عايم: ' + vague.join('، '));
  return { score: Math.max(score, 0), gaps };
}

export const speed = (S: PrepState) => { const r = S.reviews.filter(x => x.pace).slice(-5).map(x => x.pace as number); return r.length ? avg(r) : 1; };

export function schedule(P: Plan) {
  const total = Math.max(Number(P.total) || 0, 5), edge = Math.max(2, Math.round(total * 0.15)), free = total - edge;
  const value = (p: Point) => p.prio * (0.5 + strength(p).score / 100);
  const fit = Math.max(0, Math.floor(free / 3));
  const chosen = [...P.points].sort((a, b) => value(b) - value(a)).slice(0, fit), cut = P.points.filter(p => !chosen.includes(p));
  const weight = (p: Point) => 1 + 0.5 * (p.hard - 1) + 0.25 * (p.prio - 1), sum = chosen.reduce((a, p) => a + weight(p), 0), spare = free - 3 * chosen.length;
  const raw = chosen.map(p => ({ p, x: 3 + (spare * weight(p)) / sum })), mins = new Map(raw.map(r => [r.p.id, Math.floor(r.x)]));
  let left = free - [...mins.values()].reduce((a, b) => a + b, 0);
  for (const r of [...raw].sort((a, b) => (b.x % 1) - (a.x % 1))) if (left > 0) { mins.set(r.p.id, mins.get(r.p.id)! + 1); left--; }
  // الأهم يفتح، الأقوى يقفل، والأصعب بعد البداية
  const rest = [...chosen].sort((a, b) => b.prio - a.prio || strength(b).score - strength(a).score);
  const first = rest.shift(), last = [...rest].sort((a, b) => strength(b).score - strength(a).score)[0];
  const middle = rest.filter(p => p !== last).sort((a, b) => b.hard - a.hard);
  return { order: [first, ...middle, last].filter(Boolean) as Point[], mins, cut, edge, total };
}

export const RULES: [string[], string][] = [
  [['ميعاد', 'تسليم', 'تأخير', 'وقت', 'deadline'], 'الوقت مش كفاية، هنلحق إزاي؟'],
  [['فلوس', 'ميزانية', 'تكلفة', 'شراء'], 'هنجيب التكلفة منين؟ وفيه أرخص؟'],
  [['توزيع', 'مسؤول', 'مهمة', 'تاسك'], 'ليه أنا؟ والحمل متوزع بعدل؟'],
  [['نظام', 'تغيير', 'قاعدة', 'جديد'], 'القديم كان شغال، هنغيره ليه؟'],
  [['حضور', 'غياب', 'مواعيد'], 'عندي دراسة وظروف، هتتحسب إزاي؟'],
  [['تقييم', 'نقل', 'درجة'], 'التقييم ده عادل؟ ومين بيراجعه؟'],
];

export function objections(p: Point) {
  const text = [p.title, p.why, p.action].join(' ');
  const list = RULES.filter(r => r[0].some(w => text.includes(w))).map(r => r[1]);
  if (!p.why.trim()) list.push('وأنا هستفيد إيه؟');
  if (!p.example.trim()) list.push('مثال؟ ده حصل فين؟');
  if (!p.action.trim()) list.push('طب المطلوب مني إيه بالظبط؟');
  if (p.hard > 1) list.push('لو الكلام ده مانفعش، إيه البديل؟');
  list.push('إيه أول خطوة؟ ومين هيتابعها؟');
  return [...new Set(list)];
}

export function readiness(P: Plan) {
  const pts = P.points, plan = schedule(P);
  const all = pts.flatMap(p => objections(p).map(q => ((p.replies?.[q] ?? '').trim() ? 1 : 0)));
  const items: [string, number, number][] = [
    ['اكتب هدف واضح للاجتماع', P.goal.trim().length >= 15 ? 10 : 0, 10],
    ['اكتب جملة الختام والمطلوب', P.close.trim().length >= 10 ? 5 : 0, 5],
    ['قوّي النقط (سبب ومثال ومطلوب)', pts.length ? avg(pts.map(p => strength(p).score)) * 0.35 : 0, 35],
    ['رد على الاعتراضات', all.length ? Math.min(avg(all) / 0.6, 1) * 20 : 0, 20],
    [plan.cut.length ? 'الوقت مش مكفي: قلل النقط أو زوّد المدة' : 'خلي النقط من 1 لـ3', !pts.length || plan.cut.length ? 0 : pts.length <= 3 ? 10 : 5, 10],
    ['اعمل بروفة', P.run.length ? Math.min(P.run.length / Math.max(plan.order.length, 1), 1) * (10 + 2 * avg(P.run.map(r => r.clear))) : 0, 20],
  ];
  const score = Math.round(items.reduce((a, i) => a + i[1], 0));
  const next = [...items].sort((a, b) => b[2] - b[1] - (a[2] - a[1]))[0];
  return { score, next: next[2] - next[1] >= 1 ? `${next[0]} (+${Math.round(next[2] - next[1])})` : 'جاهز تمامًا' };
}

export const slope = (a: number[]) => {
  if (a.length < 2) return 0;
  const mx = (a.length - 1) / 2, my = avg(a);
  return a.reduce((s, y, x) => s + (x - mx) * (y - my), 0) / a.reduce((s, _, x) => s + (x - mx) ** 2, 0);
};

export const GEN = ['دايما', 'دايمًا', 'دائما', 'أبدا', 'ابدا', 'عمرك', 'كل مرة'];
export const JUDGE = ['مهمل', 'كسلان', 'مستهتر', 'فاشل', 'غبي', 'مش مهتم', 'مش فارق معاك'];
export function caseCheck(k: Case) {
  const t = `${k.fact} ${k.effect}`, w: string[] = [];
  const all = words(t, GEN), judge = words(t, JUDGE);
  if (all.length) w.push(`شيل التعميم (${all.join('، ')}) وقول مرة محددة`);
  if (judge.length) w.push(`ده حكم على الشخص (${judge.join('، ')})، اوصف التصرف`);
  if (k.fact && !/\d|[٠-٩]|امبارح|النهارده|الأحد|الاثنين|الاتنين|التلات|الأربع|الخميس|الجمعة|السبت|اجتماع/.test(k.fact)) w.push('حدد امتى');
  if (!k.effect.trim()) w.push('اكتب الأثر');
  if (!/[؟?]|إيه|ايه|ليه|ازاي|إزاي/.test(k.ask)) w.push('خلي سؤالك مفتوح');
  if (!k.deal.trim()) w.push('حدد الاتفاق');
  return w;
}

// اللي بيتبعت للبروجكتر: عناوين ومطلوب بس، من غير أي حاجة خاصة
export type PresentState = { mode: 'logo' | 'agenda' | 'point' | 'close' | 'text'; index: number; startedAt: number | null; goal: string; close: string; items: { title: string; action: string; mins: number }[]; text?: string };

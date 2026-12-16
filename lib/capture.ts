// الوارد: أي كلام بتبعته بيتفهم ويتوزع على مكانه
import { db, rows, one, audit, setKV, getKV } from './db';
import { chat, parseJSON, aiReady, Msg } from './groq';
import { KINDS, kindLabel, coach, loadKinds } from './kinds';
import { todayISO } from './dates';
import { getBreaks, activeBreak } from './breaks';
import { radar, summaryLine } from './engines';
import { guideForPrompt, addLesson } from './guide';

type Parsed = {
  type: 'signal' | 'note' | 'idea' | 'plan' | 'task' | 'reminder' | 'promise' | 'attendance' | 'update_member' | 'vault' | 'question';
  member?: string | null; related_member?: string | null; project?: string | null;
  kind?: string | null; text: string; due?: string | null; by_me?: boolean;
  field?: string | null; value?: string | null;
};

async function context() {
  const [members, projects, depts] = await Promise.all([
    rows(db().from('members').select('id,name,role,departments(name)').eq('status', 'active')),
    rows(db().from('projects').select('id,name').neq('status', 'done')),
    rows(db().from('departments').select('id,name')),
  ]);
  return { members, projects, depts };
}

const LIST = (ctx: any, today: string) => `النهارده ${today}.
الأعضاء: ${ctx.members.map((m: any) => `${m.name} (${m.departments?.name ?? ''}، ${m.role})`).join('، ')}.
المشاريع: ${ctx.projects.map((p: any) => p.name).join('، ') || 'مفيش'}.
الأقسام: ${ctx.depts.map((d: any) => d.name).join('، ')}.`;

const SHAPE = `{"understood":"جملة واحدة بالعامية: فهمت إيه","items":[{"type":"signal|note|idea|plan|task|reminder|promise|attendance|update_member|vault|question","member":"اسم بالظبط أو null","related_member":null,"project":null,"kind":null,"text":"","due":"YYYY-MM-DD أو null","by_me":false,"field":null,"value":null}],"doubts":["حاجة مش متأكد منها"],"reply":"رد قصير جدًا"}`;

// قبل: يقرا الإرشاد ويفهم
const READ = (guide: string, ctx: any, today: string) => `إنت مساعد قيادة لطلال. اقرا الإرشاد ده كويس الأول، ومتعملش حاجة برّاه.
${guide}

${LIST(ctx, today)}
رجّع JSON بس بالشكل ده:
${SHAPE}`;

// بعد: يرجع للإرشاد ويراجع اللي فهمه
const CHECK = (guide: string, ctx: any, today: string) => `إنت مراجع. ارجع للإرشاد ده وراجع فهم زميلك لرسالة طلال سطر سطر.
${guide}

${LIST(ctx, today)}
اتأكد: كل عنصر في المكان الصح؟ الأسماء من القايمة بالظبط؟ النوع (kind) صح؟ التواريخ صح؟ فيه حاجة اتنست أو اتكررت؟ فيه سر لازم يروح الخزنة؟
صلّح أي غلط، وضيف أي شك في doubts. رجّع JSON بس بنفس الشكل:
${SHAPE}`;

export type Understanding = { ctx: any; items: Parsed[]; understood: string; doubts: string[]; reply: string; checked: boolean };

export async function understand(text: string, correction?: { before: Parsed[]; fix: string }, convo?: string): Promise<Understanding> {
  const ctx = await context();
  if (!aiReady()) return { ctx, items: [], understood: '', doubts: [], reply: '', checked: false };
  const guide = await guideForPrompt();
  const today = todayISO();
  const ask = correction
    ? `رسالة طلال: ${text}\nكنت فهمتها كده: ${JSON.stringify(correction.before)}\nطلال صحّحك: ${correction.fix}\nطبّق تصحيحه.`
    : convo ? `آخر المحادثة (عشان تفهم الكلام الناقص زي "هو" أو "بالكامل"):\n${convo}\n\nرسالة طلال الجديدة: ${text}` : text;
  const first = parseJSON(await chat(READ(guide, ctx, today), ask, true)) ?? {};
  let out = first, checked = false;
  try {
    const second = parseJSON(await chat(CHECK(guide, ctx, today), `رسالة طلال: ${ask}\n\nفهم زميلك:\n${JSON.stringify(first)}`, true));
    if (second?.items) { out = second; checked = true; }
  } catch { /* لو المراجعة فشلت (حد الاستخدام مثلًا) بنكمل بالفهم الأول ونقول كده */ }
  return { ctx, items: (out.items ?? []) as Parsed[], understood: out.understood ?? '', doubts: (out.doubts ?? []).filter(Boolean), reply: out.reply ?? '', checked };
}

const find = (list: any[], name?: string | null) => {
  if (!name) return null;
  const n = name.trim();
  return list.find(x => x.name === n) ?? list.find(x => x.name.includes(n) || n.includes(x.name)) ?? null;
};

export type Applied = { lines: string[]; pending: { id: string; label: string }[]; questions: string[]; tips: string[] };

export async function apply(items: Parsed[], ctx: any, source: string): Promise<Applied> {
  const out: Applied = { lines: [], pending: [], questions: [], tips: [] };
  const today = todayISO();
  for (const it of items) {
    const m = find(ctx.members, it.member), rel = find(ctx.members, it.related_member), p = find(ctx.projects, it.project);
    const text = (it.text ?? '').trim();
    out.tips.push(...coach(text));
    switch (it.type) {
      case 'signal':
      case 'attendance': {
        if (!m) { out.lines.push(`مش عارف مين المقصود في: "${text}"`); break; }
        let kind = it.kind && KINDS[it.kind] ? it.kind : 'note';
        const day = it.due || today;
        const brk = activeBreak(await getBreaks(), day);
        // وقت الإجازة: حضور/من البيت = اشتغل في الإجازة، والغياب والتأخير مش بيتسجلوا
        if (brk && /^(attendance|meeting)_(absent|late|excused)$/.test(kind)) { out.lines.push(`${m.name}: ${kindLabel(kind)} ما اتسجلش، الفريق في إجازة ${brk.label}`); break; }
        if (brk && /^(attendance|meeting)_(present|remote)$/.test(kind)) kind = kind.replace(/_(present|remote)$/, '_vacation');
        const tag = brk ? `${text ? text + ' ' : ''}· اشتغل في إجازة ${brk.label}` : text;
        await db().from('entries').insert({ member_id: m.id, related_member_id: rel?.id ?? null, project_id: p?.id ?? null, kind, value: KINDS[kind].value, text: tag, occurred_on: day });
        out.lines.push(`${m.name}: ${kindLabel(kind)}${rel ? ` (${rel.name})` : ''}${brk ? ' (في الإجازة)' : ''}`);
        break;
      }
      case 'note':
        if (m) await db().from('entries').insert({ member_id: m.id, kind: 'note', text, project_id: p?.id ?? null });
        else await db().from('notes').insert({ text, project_id: p?.id ?? null });
        out.lines.push(`ملاحظة${m ? ` على ${m.name}` : ''}${p ? ` (${p.name})` : ''}`);
        break;
      case 'idea':
        await db().from('ideas').insert({ text });
        out.lines.push('فكرة في البنك');
        break;
      case 'task':
        await db().from('tasks').insert({ title: text, owner_id: m?.id ?? null, project_id: p?.id ?? null, due: it.due || null });
        out.lines.push(`مهمة${m ? ` لـ${m.name}` : ' (من غير مسؤول)'}${it.due ? ` قبل ${it.due}` : ''}`);
        break;
      case 'reminder':
        await db().from('reminders').insert({ text, due_on: it.due || today });
        out.lines.push(`تذكير ${it.due || 'النهارده'}`);
        break;
      case 'promise':
        await db().from('promises').insert({ text, member_id: m?.id ?? null, by_me: Boolean(it.by_me), due: it.due || null });
        out.lines.push(`وعد ${it.by_me ? 'منك' : `من ${m?.name ?? '؟'}`}`);
        break;
      case 'vault': {
        const { data: v } = await db().from('vault').insert({ title: text.slice(0, 60), body: text }).select('id').single();
        const imp = Math.min(3, Math.max(1, Number(it.value) || 2)), cat = it.field || 'عام';
        if (v) { const meta = await getKV<any>('vault_meta', {}); meta[v.id] = { imp, cat }; await setKV('vault_meta', meta); }
        out.lines.push(`اتحفظت في الخزنة (${cat})`);
        break;
      }
      case 'plan': {
        const plan = await getKV<any[]>('plan', []);
        plan.unshift({ id: Date.now().toString(36) + plan.length, text, horizon: it.field || 'الأسبوع', status: 'open', created: today, touched: today });
        await setKV('plan', plan);
        out.lines.push(`في خطتك (${it.field || 'الأسبوع'})`);
        break;
      }
      case 'update_member': {
        if (!m) { out.lines.push('مش عارف أنهي عضو تقصده'); break; }
        out.lines.push(await updateMemberField(m.id, it.field ?? '', it.value ?? ''));
        break;
      }
      case 'question':
        out.questions.push(text);
        break;
    }
  }
  await audit('capture', { source, items });
  return out;
}

export async function runPending(id: string) {
  const p = await getKV<any>(`pending:${id}`, null);
  if (!p) return 'التعديل ده انتهى أو اتنفذ';
  const msg = await updateMemberField(p.member_id, p.field, p.value);
  await db().from('kv').delete().eq('key', `pending:${id}`);
  return msg;
}

export async function updateMemberField(memberId: string, field: string, value: string) {
  const m = await one<any>(db().from('members').select('*').eq('id', memberId).single());
  if (!m) return 'العضو مش موجود';
  const set = async (patch: any) => { const { error } = await db().from('members').update(patch).eq('id', memberId); if (error) throw new Error(error.message); };
  if (field === 'department') {
    const d = await one<any>(db().from('departments').select('id,name').ilike('name', `%${value}%`).limit(1));
    if (!d) return `مفيش قسم اسمه ${value}`;
    await set({ department_id: d.id });
    await db().from('entries').insert({ member_id: memberId, kind: 'moved', text: `اتنقل لـ ${d.name}` });
  } else if (field === 'leader') {
    const l = await one<any>(db().from('members').select('id').ilike('name', `%${value}%`).limit(1));
    if (!l) return `مفيش عضو اسمه ${value}`;
    await set({ leader_id: l.id });
  } else if (field === 'add_skill' || field === 'focus_skill') {
    let s = await one<any>(db().from('skills').select('id').eq('name', value).maybeSingle());
    if (!s) s = await one<any>(db().from('skills').insert({ name: value }).select('id').single());
    await db().from('member_skills').upsert({ member_id: memberId, skill_id: s.id, focus: field === 'focus_skill' });
  } else if (['role', 'current_work', 'goal', 'status', 'name'].includes(field)) {
    await set({ [field]: value });
  } else {
    await set({ custom: { ...(m.custom ?? {}), [field]: value } });
  }
  await audit('update_member', { memberId, field, value, before: m });
  return `اتعدل: ${m.name} (${field})`;
}

export async function answer(question: string, history: Msg[] = []) {
  const { states, items } = await radar();
  const recent = await rows(db().from('entries').select('member_id,kind,text,occurred_on').order('occurred_on', { ascending: false }).limit(120));
  const name = (id: string) => states.find(s => s.id === id)?.name ?? '';
  const ctx = [
    'حالة الأعضاء: ' + states.map(s => `${s.name} (${s.dept}، ${s.role}): ${summaryLine(s)}`).join(' | '),
    'الرادار: ' + items.slice(0, 12).map(i => `${i.title}: ${i.why}`).join(' | '),
    'آخر المسجل: ' + recent.map(e => `${e.occurred_on} ${name(e.member_id)} ${kindLabel(e.kind)} ${e.text ?? ''}`).join(' | '),
  ].join('\n');
  const guide = await guideForPrompt();
  const model = (await getKV<any>('settings', {})).model || process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  return chat(guide + `\n\nلو سألك إنت مين أو شغال بإيه: إنت مساعد طلال جوه موقع AXIS-X، شغال على موديل ${model} من Groq (مش ChatGPT).` + '\n\nإنت مساعد قيادة لطلال. اتكلم معاه عادي بالعامية المصرية وباختصار. جاوب عن الفريق من البيانات دي بس، ولو مش كفاية قول كده. لو بيسأل عن اللي إنت فهمته أو هتسجله، اشرحله من المحادثة اللي فاتت. متحكمش على الأشخاص، اوصف التصرفات. مفيش حاجة بتتسجل غير لما يضغط سجّل، ولو طلب تسجيل قوله يكتبها كرسالة.\n' + ctx, question, false, history);
}

// وصف كل عنصر قبل الحفظ: هيتسجل فين وإزاي
const FIELD_LABEL: Record<string, string> = { department: 'القسم', role: 'الدور', leader: 'الليدر', current_work: 'شغله الحالي', goal: 'هدفه', add_skill: 'مهارة جديدة', focus_skill: 'مهارة يركز عليها', status: 'الحالة', name: 'الاسم' };
export function describe(it: Parsed, ctx: any): { line: string; ok: boolean } {
  const m = find(ctx.members, it.member), rel = find(ctx.members, it.related_member), p = find(ctx.projects, it.project);
  const t = (it.text ?? '').trim(), short = t.length > 70 ? t.slice(0, 70) + '…' : t;
  const proj = p ? ` · مشروع ${p.name}` : '', when = it.due ? ` · ${it.due}` : '';
  switch (it.type) {
    case 'signal': case 'attendance':
      if (!m) return { line: `⚠️ إشارة من غير عضو واضح: "${short}"`, ok: false };
      return { line: `تايملاين ${m.name} ← ${kindLabel(it.kind && KINDS[it.kind] ? it.kind : 'note')}${rel ? ` (مع ${rel.name})` : ''}${proj}${when}`, ok: true };
    case 'note': return { line: m ? `ملاحظة في تايملاين ${m.name}: "${short}"${proj}` : `صفحة الملاحظات: "${short}"${proj}`, ok: true };
    case 'idea': return { line: `بنك الأفكار: "${short}" (هفكرك بيها بعد 3 أيام)`, ok: true };
    case 'task': return { line: `مهمة: "${short}" ← ${m ? m.name : 'من غير مسؤول'}${proj}${when}`, ok: true };
    case 'reminder': return { line: `تذكير ${it.due || 'النهارده'}: "${short}"`, ok: true };
    case 'promise': return { line: `وعد ${it.by_me ? 'منك' : `من ${m?.name ?? '؟'}`}: "${short}"${when}`, ok: Boolean(it.by_me || m) };
    case 'vault': return { line: `🔒 الخزنة${it.field ? ` · ${it.field}` : ''}${Number(it.value) === 3 ? ' · مهم جدًا' : ''}: "${short.slice(0, 30)}…"`, ok: true };
    case 'plan': return { line: `خطتي (${it.field || 'الأسبوع'}): "${short}"`, ok: true };
    case 'update_member':
      if (!m) return { line: '⚠️ تعديل لعضو مش واضح', ok: false };
      return { line: `تعديل ${m.name}: ${FIELD_LABEL[it.field ?? ''] ?? it.field} ← ${it.value}`, ok: true };
    case 'question': return { line: `سؤال (هجاوبه، مش هسجله): "${short}"`, ok: true };
    default: return { line: `⚠️ مش فاهم: "${short}"`, ok: false };
  }
}

export type Draft = { id: string; text: string; source: string; items: Parsed[]; understood: string; doubts: string[] };
export type Preview = { id: string | null; understood: string; plan: string[]; doubts: string[]; checked: boolean; answers: string[]; tips: string[]; inbox?: boolean };

async function makePreview(text: string, source: string, u: Understanding, id?: string, history?: Msg[]): Promise<Preview> {
  const tips = coach(text);
  if (!u.items.length && history) return { id: null, understood: '', plan: [], doubts: [], checked: u.checked, answers: [await answer(text, history)], tips };
  if (!u.items.length) {
    await db().from('inbox').insert({ text, source, status: aiReady() ? 'unsure' : 'new' });
    return { id: null, understood: aiReady() ? 'مفهمتش الرسالة دي' : 'Groq مش متوصل', plan: ['اتحطت في الوارد، رتبها بنفسك'], doubts: [], checked: false, answers: [], tips, inbox: true };
  }
  const questions = u.items.filter(i => i.type === 'question');
  const records = u.items.filter(i => i.type !== 'question');
  const answers: string[] = [];
  for (const q of questions) answers.push(await answer(q.text, history ?? []));
  const described = records.map(i => describe(i, u.ctx));
  const doubts = [...u.doubts, ...(u.checked ? [] : ['المراجعة التانية متعملتش (غالبًا حد الاستخدام)، راجع بنفسك'])];
  if (!records.length) return { id: null, understood: u.understood, plan: [], doubts: [], checked: u.checked, answers, tips };
  const draftId = id ?? Math.random().toString(36).slice(2, 10);
  await setKV(`draft:${draftId}`, { id: draftId, text, source, items: records, understood: u.understood, doubts } as Draft);
  return { id: draftId, understood: u.understood, plan: described.map(d => d.line), doubts, checked: u.checked, answers, tips };
}

// 1) يفهم ويعرض، ومش بيسجل
export async function capture(text: string, source: string) {
  return makePreview(text, source, await understand(text), undefined);
}

// 2) طلال وافق: سجّل
export async function confirmDraft(id: string) {
  await loadKinds();
  const d = await getKV<Draft | null>(`draft:${id}`, null);
  if (!d) return { lines: ['المسودة دي اتسجلت أو اتلغت قبل كده'] };
  const ctx = await context();
  const r = await apply(d.items, ctx, d.source);
  await db().from('inbox').insert({ text: d.text, source: d.source, status: 'done', result: d.items });
  await db().from('kv').delete().eq('key', `draft:${id}`);
  return { lines: r.lines };
}

// 3) طلال صحّح: يفهم تاني، ويحفظ التصحيح في الإرشاد عشان ميغلطش تاني
export async function reviseDraft(id: string, fix: string, lesson = true) {
  const d = await getKV<Draft | null>(`draft:${id}`, null);
  if (!d) return null;
  if (lesson) await addLesson(d.text, fix);
  const u = await understand(d.text, { before: d.items, fix });
  return makePreview(d.text, d.source, u, id);
}

export async function cancelDraft(id: string) {
  await db().from('kv').delete().eq('key', `draft:${id}`);
  return 'اتلغت، مفيش حاجة اتسجلت';
}

export function previewText(p: Preview) {
  const parts: string[] = [];
  if (p.understood) parts.push(`فهمت: ${p.understood}`);
  if (p.plan.length) parts.push((p.id ? 'هسجلها كده:\n' : '') + p.plan.map(l => `• ${l}`).join('\n'));
  if (p.doubts.length) parts.push('مش متأكد من:\n' + p.doubts.map(l => `? ${l}`).join('\n'));
  if (p.tips.length) parts.push('ملحوظة: ' + p.tips.join(' · '));
  return parts.join('\n\n');
}

// الشات جوه الموقع: نفس الفهم والموافقة، ومعاه ذاكرة المحادثة
export type ChatMsg = { role: 'user' | 'assistant'; text: string; at: string; preview?: Preview };
// ردود قصيرة واضحة على المسودة المفتوحة (أي حاجة أطول بتروح لـ Groq يفهمها)
const CANCEL = /^\s*(لا+|لأ|لاء|استني+|استنى|الغيها|الغي|إلغي|الغى|متسجلش|ماتسجلش|متحطش|ماتحطش|بلاش|وقف)[\s.!؟?]*$/;
const YES = /^\s*(اه|آه|ايوه|أيوه|ايوة|تمام|ماشي|اوك|ok|سجل|سجّل|سجلها|سجّلها|✓|صح|بالظبط|اكيد|أكيد)[\s.!]*$/i;
// المحادثة: Groq شريك تفكير بيرد طبيعي، وبيقول لو في حاجة تستاهل تتسجل
type Act = 'chat' | 'record' | 'confirm' | 'cancel' | 'fix';
async function talk(text: string, history: Msg[], pending?: Preview): Promise<{ reply: string; act: Act }> {
  const S = await getKV<any>('settings', {});
  const model = S.model || process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
  const [ms, ts, plan] = await Promise.all([
    rows<any>(db().from('members').select('id,name,role,departments(name)').eq('status', 'active')),
    rows<any>(db().from('tasks').select('title,owner_id,status,due').neq('status', 'done')),
    getKV<any[]>('plan', []),
  ]);
  const team = ms.map(m => `${m.name} (${m.departments?.name ?? ''}): ${ts.filter(t => t.owner_id === m.id).map(t => t.title + (t.status === 'doing' ? ' [شغال]' : '')).join('، ') || 'من غير تاسك'}`).join(' | ');
  const sys = `إنت شريك طلال وصاحبه في القيادة. طلال قائد فريق روبوتكس AXIS-X. إنت شغال على موديل ${model} من Groq.
اتكلم معاه طبيعي جدًا بالعامية المصرية، زي صاحب فاهم. رد على اللي قاله هو بالظبط، اسأله لو محتاج، فكّر معاه، اقترح. مختصر ومن غير رغي.
الفريق دلوقتي: ${team}
خطته: ${plan.filter(p => p.status !== 'done').map(p => p.text).join(' | ') || '-'}
${pending ? `\nفي مسودة مستنية موافقته (لسه متسجلتش):\n${previewText(pending)}\n` : ''}
قواعد مهمة جدًا:
- إنت مبتنفذش أي حاجة بنفسك. ممنوع تقول "تم" أو "اتسجل" أو "اتحذف" أو "حذفت". التسجيل بيحصل بس لما طلال يوافق.
- لو شتمك أو قالك "يا غبي": ده كلام ليك إنت مش عن حد من الفريق. اعتذر في سطر وكمّل على طلبه الأصلي. متسجلش ده كملاحظة على حد أبدًا.
- لو رد على سؤال سألته في المسودة أو صحّحها (زي "من الفريق بالكامل" أو "مش كده، يوسف بس") يبقى act=fix.
رجّع JSON بس: {"reply":"ردك","act":"chat|record|confirm|cancel|fix"}
- chat: دردشة أو سؤال أو شتيمة ليك.
- record: حاجة جديدة المفروض تتحفظ (تصرف من عضو، حضور، مهمة، فكرة، خطة، تذكير، وعد، تعديل بيانات، خروج عضو، سر).
${pending ? '- confirm: بيوافق على المسودة. cancel: بيلغيها. fix: بيجاوب أو بيصحح المسودة.' : ''}`;
  try {
    const out = await chat(sys, text, true, history);
    const j = parseJSON(out);
    const acts: Act[] = ['chat', 'record', 'confirm', 'cancel', 'fix'];
    let act: Act = acts.includes(j?.act) ? j.act : j?.record ? 'record' : 'chat';
    if (!pending && act !== 'record') act = act === 'fix' ? 'record' : 'chat';
    if (j?.reply != null) return { reply: String(j.reply), act };
    return { reply: out.replace(/^[{\s"]*reply"?\s*:\s*"?/, '').slice(0, 1500) || '…', act: 'chat' };
  } catch (e: any) { return { reply: e.message, act: 'chat' }; }
}

export async function chatSend(text: string) {
  const log = await getKV<ChatMsg[]>('chat', []);
  const now = () => new Date().toISOString();
  // المسودة المفتوحة: بس لو هي آخر حاجة اتعرضت (آخر 4 رسايل)
  const openMsg = log.slice(-4).reverse().find(m => m.preview?.id);
  const open = openMsg?.preview;
  const save = async (reply: ChatMsg) => { const next = [...log, { role: 'user' as const, text, at: now() }, reply].slice(-100); await setKV('chat', next); return next; };
  const close = (lines: string[]) => { if (openMsg?.preview) openMsg.preview = { ...openMsg.preview, id: null, plan: lines, doubts: [] }; };

  if (open?.id && CANCEL.test(text)) { await cancelDraft(open.id); close(['اتلغت، مفيش حاجة اتسجلت']); return save({ role: 'assistant', text: 'تمام، مسجلتش حاجة.', at: now() }); }
  if (open?.id && YES.test(text)) { const r = await confirmDraft(open.id); close(r.lines.map(l => '✓ ' + l)); return save({ role: 'assistant', text: 'اتسجل ✓\n' + r.lines.join('\n'), at: now() }); }

  const history: Msg[] = log.slice(-16).map(m => ({ role: m.role, content: [m.text, m.preview ? previewText(m.preview) : ''].filter(Boolean).join('\n') }));
  const convo = log.slice(-6).map(m => `${m.role === 'user' ? 'طلال' : 'إنت'}: ${[m.text, m.preview ? previewText(m.preview) : ''].filter(Boolean).join(' / ')}`).join('\n');
  // 1) Groq يكلمك الأول، وهو اللي يقرر: دردشة ولا تسجيل ولا رد على المسودة
  const t = await talk(text, history, open?.id ? open : undefined);
  // في مسودة مفتوحة ومفيش اسم عضو تاني جديد في الرسالة = غالبًا رد على المسودة، مش حاجة جديدة
  if (open?.id && t.act === 'record') {
    const names = (await rows<any>(db().from('members').select('name').eq('status', 'active'))).map(m => m.name as string);
    const planText = open.plan.join(' ') + ' ' + open.understood;
    const other = names.some(n => text.includes(n.split(' ')[0]) && !planText.includes(n.split(' ')[0]));
    if (!other) t.act = 'fix';
  }
  if (t.act === 'cancel' && open?.id) { await cancelDraft(open.id); close(['اتلغت، مفيش حاجة اتسجلت']); return save({ role: 'assistant', text: t.reply || 'تمام، مسجلتش حاجة.', at: now() }); }
  if (t.act === 'confirm' && open?.id) { const r = await confirmDraft(open.id); close(r.lines.map(l => '✓ ' + l)); return save({ role: 'assistant', text: 'اتسجل ✓\n' + r.lines.join('\n'), at: now() }); }
  if (t.act === 'fix' && open?.id) {
    const p = await reviseDraft(open.id, text, false);
    if (p) { close(['اتعدلت ↓']); return save({ role: 'assistant', text: '', at: now(), preview: { ...p, answers: [] } }); }
    t.act = 'record';
  }
  // 2) حاجة جديدة تتسجل: يفهمها بسياق المحادثة ويعرضها، ومش بيقول "تم" أبدًا
  if (t.act === 'record') {
    const pr = await makePreview(text, 'chat', await understand(text, undefined, convo));
    if (pr.plan.length && open?.id) { await cancelDraft(open.id); close(['اتلغت (جت رسالة جديدة)']); }
    if (pr.plan.length) return save({ role: 'assistant', text: '', at: now(), preview: { ...pr, answers: [] } });
  }
  return save({ role: 'assistant', text: t.reply, at: now() });
}
export async function chatSetResult(draftId: string, lines: string[]) {
  const log = await getKV<ChatMsg[]>('chat', []);
  for (const m of log) if (m.preview?.id === draftId) m.preview = { ...m.preview, id: null, plan: lines.map(l => '✓ ' + l), doubts: [] };
  await setKV('chat', log);
  return log;
}

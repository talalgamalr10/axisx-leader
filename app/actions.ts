'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, one, rows, audit, setKV, getKV } from '@/lib/db';
import { makeToken, safeEqual, checkToken } from '@/lib/session';
import { capture, answer, confirmDraft, reviseDraft, cancelDraft, updateMemberField, chatSend, chatSetResult } from '@/lib/capture';
import { DEFAULT_GUIDE, LESSONS_KEY } from '@/lib/guide';
import { KINDS, coach, loadKinds } from '@/lib/kinds';
import { bkt } from '@/lib/engines';
import { chat, aiReady, parseJSON } from '@/lib/groq';
import { todayISO } from '@/lib/dates';
import { getBreaks, inBreak, activeBreak } from '@/lib/breaks';

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const n = (v: string) => (v === '' ? null : v);
const all = () => revalidatePath('/', 'layout');
async function q(p: PromiseLike<{ error: any }>) { const { error } = await p; if (error) throw new Error(error.message); }

// الدخول
export async function login(_: any, f: FormData) {
  const pass = s(f, 'password');
  if (!process.env.APP_PASSWORD) return { error: 'لازم تحط APP_PASSWORD في الإعدادات الأول' };
  if (!safeEqual(pass, process.env.APP_PASSWORD)) { await new Promise(r => setTimeout(r, 800)); return { error: 'كلمة السر غلط' }; }
  (await cookies()).set('ax_session', await makeToken('app'), { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 90 * 86400, path: '/' });
  redirect('/');
}
export async function logout() { (await cookies()).delete('ax_session'); (await cookies()).delete('ax_vault'); redirect('/login'); }

export async function vaultUnlock(_: any, f: FormData) {
  const code = (await getKV<string>('vault_code', '')) || process.env.VAULT_CODE || '';
  if (!code || !safeEqual(s(f, 'code'), code)) { await new Promise(r => setTimeout(r, 800)); return { error: 'الرمز غلط' }; }
  (await cookies()).set('ax_vault', await makeToken('vault'), { httpOnly: true, secure: true, sameSite: 'strict', maxAge: 12 * 3600, path: '/vault' });
  redirect('/vault');
}
export async function vaultLock() { (await cookies()).delete('ax_vault'); redirect('/vault'); }
async function vaultOk() { return checkToken('vault', (await cookies()).get('ax_vault')?.value); }

// التسجيل السريع
export async function captureAction(text: string) {
  try { return await capture(text, 'site'); } catch (e: any) { return { error: e.message }; }
}
export async function confirmDraftAction(id: string) {
  try { const r = await confirmDraft(id); all(); return r; } catch (e: any) { return { error: e.message, lines: [] }; }
}
export async function reviseDraftAction(id: string, fix: string) {
  try { return (await reviseDraft(id, fix)) ?? { error: 'المسودة انتهت' }; } catch (e: any) { return { error: e.message }; }
}
export async function cancelDraftAction(id: string) { return cancelDraft(id); }

// الشات
export async function chatAction(text: string) { try { return { log: await chatSend(text) }; } catch (e: any) { return { error: e.message }; } }
export async function chatConfirm(id: string) { const r = await confirmDraft(id); all(); return { log: await chatSetResult(id, r.lines) }; }
export async function chatCancel(id: string) { await cancelDraft(id); return { log: await chatSetResult(id, ['اتلغت، مفيش حاجة اتسجلت']) }; }
export async function chatRevise(id: string, fix: string) {
  const p = await reviseDraft(id, fix); if (!p) return { error: 'المسودة انتهت' };
  const log = await getKV<any[]>('chat', []);
  log.push({ role: 'user', text: 'تصحيح: ' + fix, at: new Date().toISOString() }, { role: 'assistant', text: '', at: new Date().toISOString(), preview: p });
  for (const m of log.slice(0, -1)) if (m.preview?.id === id) m.preview = { ...m.preview, id: null, plan: ['(اتصححت تحت)'], doubts: [] };
  await setKV('chat', log); return { log };
}
export async function chatLog() { return getKV<any[]>('chat', []); }
export async function chatClear() { await setKV('chat', []); revalidatePath('/chat'); }

// الإرشاد
export async function saveGuide(f: FormData) { await setKV('guide', s(f, 'text')); await audit('guide', {}); revalidatePath('/guide'); }
export async function resetGuide() { await setKV('guide', ''); revalidatePath('/guide'); }
export async function addGuideLesson(f: FormData) {
  const list = await getKV<any[]>(LESSONS_KEY, []);
  list.push({ at: new Date().toISOString(), said: s(f, 'said'), fix: s(f, 'fix') });
  await setKV(LESSONS_KEY, list.slice(-60)); revalidatePath('/guide');
}
export async function deleteGuideLesson(f: FormData) {
  const at = s(f, 'at'); const list = await getKV<any[]>(LESSONS_KEY, []);
  await setKV(LESSONS_KEY, list.filter(l => l.at !== at)); revalidatePath('/guide');
}

// الأعضاء
export async function addMember(f: FormData) {
  const name = s(f, 'name'); if (!name) return;
  const { data } = await db().from('members').insert({ name, department_id: n(s(f, 'department_id')), role: s(f, 'role') || 'عضو', leader_id: n(s(f, 'leader_id')) }).select('id').single();
  await audit('add_member', { name }); all();
  if (data) redirect(`/members/${data.id}`);
}
export async function updateMember(f: FormData) {
  const id = s(f, 'id'); const patch: any = {};
  for (const k of ['name', 'role', 'current_work', 'goal', 'private_notes', 'status']) if (f.has(k)) patch[k] = s(f, k);
  for (const k of ['department_id', 'leader_id']) if (f.has(k)) patch[k] = n(s(f, k));
  if (f.has('joined_on')) patch.joined_on = n(s(f, 'joined_on'));
  if (f.has('work_days')) patch.work_days = f.getAll('work_days').map(Number);
  const before = await one(db().from('members').select('*').eq('id', id).single());
  await q(db().from('members').update(patch).eq('id', id));
  if (patch.department_id !== undefined && before?.department_id !== patch.department_id) {
    const d = await one<any>(db().from('departments').select('name').eq('id', patch.department_id).maybeSingle());
    await q(db().from('entries').insert({ member_id: id, kind: 'moved', text: `اتنقل لـ ${d?.name ?? 'من غير قسم'}` }));
  }
  await audit('update_member', { id, patch, before }); all();
}
export async function setCustomField(f: FormData) {
  const id = s(f, 'id'), key = s(f, 'key'), value = s(f, 'value');
  if (!key) return;
  const m = await one<any>(db().from('members').select('custom').eq('id', id).single());
  const custom = { ...(m?.custom ?? {}) };
  if (f.get('remove')) delete custom[key]; else custom[key] = value;
  await q(db().from('members').update({ custom }).eq('id', id));
  // الحقول اللي بتضيفها بتبقى متاحة لكل الأعضاء
  const fields = await getKV<string[]>('custom_fields', []);
  if (!f.get('remove') && !fields.includes(key)) await setKV('custom_fields', [...fields, key]);
  all();
}
export async function toggleSection(f: FormData) {
  const id = s(f, 'id'), sec = s(f, 'section');
  const m = await one<any>(db().from('members').select('hidden_sections').eq('id', id).single());
  const h = new Set<string>(m?.hidden_sections ?? []);
  h.has(sec) ? h.delete(sec) : h.add(sec);
  await q(db().from('members').update({ hidden_sections: [...h] }).eq('id', id)); all();
}
export async function markFollowed(f: FormData) {
  await q(db().from('members').update({ last_followed_at: new Date().toISOString() }).eq('id', s(f, 'id'))); all();
}
export async function addEntry(f: FormData) {
  await loadKinds();
  const _brk = activeBreak(await getBreaks(), s(f, 'occurred_on') || todayISO());
  const kind = s(f, 'kind') || 'note';
  const text = [s(f, 'text'), _brk ? `· اشتغل في إجازة ${_brk.label}` : ''].filter(Boolean).join(' ');
  await q(db().from('entries').insert({
    member_id: s(f, 'member_id'), kind, text, value: kind === 'energy' ? Number(s(f, 'value') || 3) : (KINDS[kind]?.value ?? Number(s(f, 'value') || 0)),
    related_member_id: n(s(f, 'related_member_id')), occurred_on: s(f, 'occurred_on') || todayISO(),
  }));
  all();

}
export async function deleteEntry(f: FormData) { await q(db().from('entries').delete().eq('id', s(f, 'id'))); all(); }
export async function bulkAttendance(f: FormData) {
  const day = s(f, 'occurred_on') || todayISO(), type = s(f, 'type') || 'attendance';
  const inserts: any[] = [];
  const brk = inBreak(day, await getBreaks());
  for (const [k, v] of f.entries()) if (k.startsWith('m_') && v) {
    // في الإجازة: اللي حضر يتكتب "اشتغل في الإجازة"، ومحدش يتسجل غايب
    if (brk && ['absent', 'late', 'excused'].includes(String(v))) continue;
    const vv = brk && ['present', 'remote'].includes(String(v)) ? 'vacation' : v;
    inserts.push({ member_id: k.slice(2), kind: `${type}_${vv}`, value: KINDS[`${type}_${vv}`]?.value ?? 0, occurred_on: day });
  }
  // يوم واحد = تسجيل واحد لكل عضو: امسح القديم لنفس اليوم والنوع
  if (inserts.length) {
    await q(db().from('entries').delete().eq('occurred_on', day).like('kind', `${type}_%`).in('member_id', inserts.map(i => i.member_id)));
    await q(db().from('entries').insert(inserts));
  }
  all();
}
export async function setAttendance(f: FormData) {
  const day = s(f, 'day') || todayISO(), type = s(f, 'type') || 'attendance', id = s(f, 'member_id'), v = s(f, 'v');
  await q(db().from('entries').delete().eq('occurred_on', day).eq('member_id', id).like('kind', `${type}_%`));
  const brk = inBreak(day, await getBreaks());
  const vv = brk && ['present', 'remote'].includes(v) ? 'vacation' : v;
  if (v && !(brk && ['absent', 'late', 'excused'].includes(v))) await q(db().from('entries').insert({ member_id: id, kind: `${type}_${vv}`, value: KINDS[`${type}_${vv}`]?.value ?? 0, occurred_on: day }));
  all();
}
export async function toggleRemote(f: FormData) { await patchCustom(s(f, 'id'), { remote: s(f, 'on') === '1' }); all(); }

// المهارات (تتبع الإتقان)
export async function addMemberSkill(f: FormData) {
  const name = s(f, 'skill'); if (!name) return;
  let sk = await one<any>(db().from('skills').select('id').eq('name', name).maybeSingle());
  if (!sk) sk = await one<any>(db().from('skills').insert({ name }).select('id').single());
  await q(db().from('member_skills').upsert({ member_id: s(f, 'member_id'), skill_id: sk.id, mastery: Number(s(f, 'mastery') || 20) / 100 }));
  all();
}
export async function updateMemberSkill(f: FormData) {
  const patch: any = { updated_at: new Date().toISOString() };
  if (f.has('mastery')) patch.mastery = Number(s(f, 'mastery')) / 100;
  if (f.has('plan')) patch.plan = s(f, 'plan');
  if (f.has('mentor_id')) patch.mentor_id = n(s(f, 'mentor_id'));
  if (f.has('focus')) patch.focus = s(f, 'focus') === '1';
  await q(db().from('member_skills').update(patch).eq('member_id', s(f, 'member_id')).eq('skill_id', s(f, 'skill_id')));
  all();
}
export async function removeMemberSkill(f: FormData) { await q(db().from('member_skills').delete().eq('member_id', s(f, 'member_id')).eq('skill_id', s(f, 'skill_id'))); all(); }
export async function makePlan(f: FormData) {
  const memberId = s(f, 'member_id'), skillId = s(f, 'skill_id');
  const [m, sk, ms, mentors] = await Promise.all([
    one<any>(db().from('members').select('name,role,current_work,departments(name)').eq('id', memberId).single()),
    one<any>(db().from('skills').select('name').eq('id', skillId).single()),
    one<any>(db().from('member_skills').select('mastery').eq('member_id', memberId).eq('skill_id', skillId).single()),
    rows(db().from('member_skills').select('mastery,members!member_skills_member_id_fkey(id,name)').eq('skill_id', skillId).neq('member_id', memberId).order('mastery', { ascending: false }).limit(1)),
  ]);
  const mentor = mentors[0];
  let plan = `خطة 4 أسابيع لتطوير ${sk.name}:\n1. مهمة صغيرة سهلة فيها ${sk.name}\n2. مهمة متوسطة مع مراجعة\n3. مهمة كاملة لوحده\n4. يشرحها لزميل\nعلامة النجاح: يخلص مهمة صعبة في ${sk.name} في ميعادها من غير مساعدة.`;
  if (aiReady()) {
    plan = await chat('إنت مدرب قادة. اكتب خطة تطوير 4 أسابيع بالعامية المصرية، مختصرة جدًا: سطر لكل أسبوع فيه مهمة عملية متدرجة، وسطر أخير "علامة النجاح". من غير مقدمات.',
      `العضو: ${m.name} (${m.departments?.name}، ${m.role}). شغله الحالي: ${m.current_work || 'مش معروف'}. المهارة: ${sk.name}. نسبة إتقانه الحالية ${Math.round((ms?.mastery ?? 0.2) * 100)}%. ${mentor ? `أقوى واحد فيها: ${mentor.members?.name}` : ''}`);
  }
  await q(db().from('member_skills').update({ plan, focus: true, mentor_id: mentor?.members?.id ?? null }).eq('member_id', memberId).eq('skill_id', skillId));
  all();
}

// "حضّرلي" قبل ما تكلم عضو
export async function prepMember(memberId: string) {
  const [m, es, ps, ts] = await Promise.all([
    one<any>(db().from('members').select('*,departments(name)').eq('id', memberId).single()),
    rows(db().from('entries').select('kind,text,occurred_on').eq('member_id', memberId).order('occurred_on', { ascending: false }).limit(40)),
    rows(db().from('promises').select('text,due,by_me').eq('member_id', memberId).eq('done', false)),
    rows(db().from('tasks').select('title,due,status').eq('owner_id', memberId).neq('status', 'done')),
  ]);
  const data = `العضو ${m.name} (${m.departments?.name}، ${m.role}). شغله: ${m.current_work}. هدفه: ${m.goal}.
آخر المسجل: ${es.map(e => `${e.occurred_on} ${KINDS[e.kind]?.label ?? e.kind} ${e.text ?? ''}`).join(' | ')}
وعود مفتوحة: ${ps.map(p => `${p.by_me ? 'أنا' : 'هو'}: ${p.text}`).join(' | ') || 'مفيش'}
مهام مفتوحة: ${ts.map(t => `${t.title} (${t.due ?? 'من غير ميعاد'})`).join(' | ') || 'مفيش'}`;
  if (!aiReady()) return data;
  return chat('إنت مساعد قيادة. جهّز لطلال ورقة قبل ما يكلم العضو، بالعامية، مختصرة جدًا: 3 نقط "إيه الجديد"، وسؤالين مفتوحين يسأله فيهم، ووعد لازم يتابعه. اوصف التصرفات ومتحكمش على الشخص.', data);
}

// الوعود
export async function addPromise(f: FormData) {
  await q(db().from('promises').insert({ member_id: n(s(f, 'member_id')), text: s(f, 'text'), by_me: s(f, 'by_me') === '1', due: n(s(f, 'due')) })); all();
}
export async function closePromise(f: FormData) {
  const id = s(f, 'id'), kept = s(f, 'kept') === '1';
  const p = await one<any>(db().from('promises').update({ done: true }).eq('id', id).select('*').single());
  if (p?.member_id && !p.by_me) await q(db().from('entries').insert({ member_id: p.member_id, kind: kept ? 'promise_kept' : 'promise_broken', value: kept ? 1 : -1, text: p.text }));
  all();
}

// المشاريع والمهام
export async function addProject(f: FormData) {
  await q(db().from('projects').insert({ name: s(f, 'name'), area_id: n(s(f, 'area_id')), owner_id: n(s(f, 'owner_id')), due: n(s(f, 'due')), description: s(f, 'description'), public: s(f, 'public') !== '0' })); all();
}
export async function updateProject(f: FormData) {
  const patch: any = {};
  for (const k of ['name', 'status', 'description']) if (f.has(k)) patch[k] = s(f, k);
  for (const k of ['owner_id', 'area_id', 'due']) if (f.has(k)) patch[k] = n(s(f, k));
  if (f.has('public')) patch.public = s(f, 'public') === '1';
  await q(db().from('projects').update(patch).eq('id', s(f, 'id'))); all();
}
export async function addTask(f: FormData) {
  const title = s(f, 'title'); if (!title) return;
  await q(db().from('tasks').insert({ title, project_id: n(s(f, 'project_id')), owner_id: n(s(f, 'owner_id')), skill_id: n(s(f, 'skill_id')), due: n(s(f, 'due')), difficulty: Number(s(f, 'difficulty') || 2) })); all();
}
export async function setTaskStatus(f: FormData) {
  const id = s(f, 'id'), status = s(f, 'status');
  const t = await one<any>(db().from('tasks').select('*').eq('id', id).single());
  const patch: any = { status };
  if (status === 'done' && t.status !== 'done') {
    const today = todayISO();
    const onTime = !t.due || today <= t.due;
    patch.done_at = new Date().toISOString(); patch.done_on_time = onTime;
    if (t.owner_id) {
      const early = t.due && today < t.due;
      await q(db().from('entries').insert({ member_id: t.owner_id, project_id: t.project_id, kind: early ? 'early' : onTime ? 'on_time' : 'late_notice', value: onTime ? 1 : 0, text: t.title }));
      // تحديث الإتقان (BKT)
      if (t.skill_id) {
        const ms = await one<any>(db().from('member_skills').select('mastery').eq('member_id', t.owner_id).eq('skill_id', t.skill_id).maybeSingle());
        const p = bkt(ms?.mastery ?? 0.2, onTime);
        await q(db().from('member_skills').upsert({ member_id: t.owner_id, skill_id: t.skill_id, mastery: p, updated_at: new Date().toISOString() }));
      }
    }
  }
  await q(db().from('tasks').update(patch).eq('id', id)); all();
}
export async function updateTask(f: FormData) {
  const patch: any = {};
  for (const k of ['owner_id', 'due', 'skill_id', 'project_id']) if (f.has(k)) patch[k] = n(s(f, k));
  if (f.has('title')) patch.title = s(f, 'title');
  await q(db().from('tasks').update(patch).eq('id', s(f, 'id'))); all();
}
// خط التاسكات
export async function taskDone(f: FormData) {
  await setTaskStatus(f);
  const owner = s(f, 'owner_id');
  if (owner) {
    const open = await rows<any>(db().from('tasks').select('id,status,due,created_at').eq('owner_id', owner).neq('status', 'done'));
    if (open.length && !open.some(t => t.status === 'doing')) {
      open.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.created_at.localeCompare(b.created_at));
      await q(db().from('tasks').update({ status: 'doing' }).eq('id', open[0].id));
    }
  }
  all();
}
export async function assignTask(f: FormData) {
  const patch: any = { owner_id: n(s(f, 'owner_id')) };
  if (s(f, 'status')) patch.status = s(f, 'status');
  await q(db().from('tasks').update(patch).eq('id', s(f, 'id'))); all();
}
export async function addMemberTask(f: FormData) {
  const title = s(f, 'title'); const owner = s(f, 'owner_id'); if (!title || !owner) return;
  const hasDoing = await rows(db().from('tasks').select('id').eq('owner_id', owner).neq('status', 'done'));
  await q(db().from('tasks').insert({ title, owner_id: owner, project_id: n(s(f, 'project_id')), skill_id: n(s(f, 'skill_id')), due: n(s(f, 'due')), difficulty: Number(s(f, 'difficulty') || 2), status: hasDoing.length ? 'todo' : 'doing' }));
  all();
}
// جهّزلي الجاي: Groq بيقترح تاسك من الخطة ومهارات العضو وشغله اللي فات
export async function draftNext(_: any, f: FormData): Promise<{ title?: string; why?: string; project_id?: string; error?: string }> {
  if (!aiReady()) return { error: 'Groq مش متوصل' };
  const id = s(f, 'member_id');
  const [m, done, open, sk, projects, plan] = await Promise.all([
    one<any>(db().from('members').select('name,role,goal,current_work,departments(name)').eq('id', id).single()),
    rows<any>(db().from('tasks').select('title,done_on_time').eq('owner_id', id).eq('status', 'done').order('done_at', { ascending: false }).limit(5)),
    rows<any>(db().from('tasks').select('title').eq('owner_id', id).neq('status', 'done')),
    rows<any>(db().from('member_skills').select('mastery,focus,skills(name)').eq('member_id', id)),
    rows<any>(db().from('projects').select('id,name,description').neq('status', 'done')),
    getKV<any[]>('plan', []),
  ]);
  const ctx = [
    `العضو: ${m.name} (${m.departments?.name ?? ''}، ${m.role}). هدفه: ${m.goal || '-'}. شغله: ${m.current_work || '-'}`,
    'معاه دلوقتي: ' + (open.map((t: any) => t.title).join(' | ') || 'ولا حاجة'),
    'خلّص: ' + (done.map((t: any) => `${t.title}${t.done_on_time === false ? ' (اتأخر)' : ''}`).join(' | ') || '-'),
    'مهاراته: ' + sk.map((x: any) => `${x.skills?.name} ${Math.round(x.mastery * 100)}%${x.focus ? ' (بيطورها)' : ''}`).join('، '),
    'خطة طلال: ' + plan.filter((p: any) => p.status !== 'done').map((p: any) => `[${p.horizon}] ${p.text}`).join(' | '),
    'المشاريع: ' + projects.map((p: any) => `${p.id}=${p.name}`).join(' | '),
    s(f, 'hint') ? `طلال عايز: ${s(f, 'hint')}` : '',
  ].join('\n');
  try {
    const out = await chat('إنت بتساعد قائد فريق روبوتكس يجهّز التاسك الجاية لعضو. التاسك لازم تكون: خطوة واحدة واضحة تخلص في أسبوع، مبنية على خطته وعلى اللي العضو خلّصه، وصعوبتها أعلى شوية من مستواه. رجّع JSON: {"title":"التاسك في سطر بالعامية","why":"ليه هي دي (من البيانات)","project_id":"id من المشاريع أو null"}', ctx, true);
    const j = parseJSON(out);
    return j?.title ? { title: String(j.title), why: String(j.why ?? ''), project_id: projects.some((p: any) => p.id === j.project_id) ? j.project_id : undefined } : { error: 'مطلعش حاجة' };
  } catch (e: any) { return { error: e.message }; }
}
export async function deleteTask(f: FormData) { await q(db().from('tasks').delete().eq('id', s(f, 'id'))); all(); }

// اقتراح أنسب عضو لمهمة (محرك التوزيع)
export async function suggestOwner(skillId: string | null) {
  const [members, ms, tasks] = await Promise.all([
    rows(db().from('members').select('id,name').eq('status', 'active')),
    skillId ? rows(db().from('member_skills').select('member_id,mastery,focus').eq('skill_id', skillId)) : Promise.resolve([] as any[]),
    rows(db().from('tasks').select('owner_id').neq('status', 'done')),
  ]);
  const load = (id: string) => tasks.filter(t => t.owner_id === id).length;
  return members.map(m => {
    const x = ms.find(y => y.member_id === m.id);
    const mastery = x?.mastery ?? 0.1;
    // أنسب واحد: يقدر عليها، مش محمّل، وأحسن لو دي النقطة اللي بيتطور فيها
    const score = 0.5 * Math.min(1, mastery / 0.7) + 0.3 * (1 / (1 + load(m.id))) + (x?.focus ? 0.2 : 0);
    return { id: m.id, name: m.name, score, why: `إتقان ${Math.round(mastery * 100)}% · عليه ${load(m.id)} مهام${x?.focus ? ' · بيتطور فيها' : ''}` };
  }).sort((a, b) => b.score - a.score).slice(0, 3);
}

// الأفكار
export async function addIdea(f: FormData) { const t = s(f, 'text'); if (t) await q(db().from('ideas').insert({ text: t, tags: s(f, 'tags').split(/[،,]/).map(x => x.trim()).filter(Boolean) })); all(); }
export async function setIdea(f: FormData) {
  const id = s(f, 'id'), status = s(f, 'status');
  if (status === 'project') {
    const i = await one<any>(db().from('ideas').select('text').eq('id', id).single());
    const p = await one<any>(db().from('projects').insert({ name: i.text.slice(0, 80), description: i.text }).select('id').single());
    await q(db().from('ideas').update({ status, project_id: p.id }).eq('id', id));
  } else await q(db().from('ideas').update({ status }).eq('id', id));
  all();
}

// المرشحين: members.status='candidate' و custom.stage / custom.skills / custom.source
async function patchCustom(id: string, patch: Record<string, any>) {
  const m = await one<any>(db().from('members').select('custom').eq('id', id).single());
  await q(db().from('members').update({ custom: { ...(m?.custom ?? {}), ...patch } }).eq('id', id));
}
export async function addCandidate(f: FormData) {
  const name = s(f, 'name'); if (!name) return;
  await q(db().from('members').insert({ name, status: 'candidate', role: 'مرشح', department_id: n(s(f, 'department_id')), custom: { stage: s(f, 'stage'), skills: s(f, 'skills'), source: s(f, 'source') } }));
  all();
}
export async function addTest(f: FormData) {
  const id = s(f, 'member_id'); const score = Number(s(f, 'score') || 0);
  await q(db().from('entries').insert({ member_id: id, kind: s(f, 'kind') || 'test', value: score, text: s(f, 'text'), occurred_on: todayISO() }));
  all();
}
export async function setStage(f: FormData) { await patchCustom(s(f, 'id'), { stage: s(f, 'stage') }); all(); }
export async function decideCandidate(f: FormData) {
  const ok = s(f, 'd') === 'yes';
  await q(db().from('members').update({ status: ok ? 'active' : 'archived', role: ok ? 'عضو' : 'مرشح مرفوض' }).eq('id', s(f, 'id')));
  await audit(ok ? 'accept_candidate' : 'reject_candidate', { id: s(f, 'id') }); all();
}
export async function memberNotesToVault(f: FormData) {
  const id = s(f, 'id');
  const m = await one<any>(db().from('members').select('name,private_notes,departments(name)').eq('id', id).single());
  if (!m?.private_notes) return;
  await vaultInsert(m.name, m.private_notes, Number(s(f, 'imp')), s(f, 'cat') || m.departments?.name || 'أشخاص');
  await q(db().from('members').update({ private_notes: '' }).eq('id', id)); all();
}

// الاجتماع: جلسة واحدة شغالة في kv 'meeting_live'
type Live = { day: string; started: number | null; ended?: number | null; decisions: { id: string; text: string; who?: string }[]; notes: string };
const getLive = async () => getKV<Live>('meeting_live', { day: todayISO(), started: null, decisions: [], notes: '' });
export async function meetingStart() { await setKV('meeting_live', { day: todayISO(), started: Date.now(), ended: null, decisions: [], notes: '' }); revalidatePath('/meeting'); redirect('/meeting?s=live'); }
export async function meetingEnd() { const L = await getLive(); L.ended = Date.now(); await setKV('meeting_live', L); revalidatePath('/meeting'); redirect('/meeting?s=after'); }
export async function addDecision(f: FormData) { const t = s(f, 'text'); if (!t) return; const L = await getLive(); L.decisions.push({ id: Date.now().toString(36), text: t, who: s(f, 'who') || undefined }); await setKV('meeting_live', L); revalidatePath('/meeting'); }
export async function delDecision(f: FormData) { const L = await getLive(); L.decisions = L.decisions.filter(d => d.id !== s(f, 'id')); await setKV('meeting_live', L); revalidatePath('/meeting'); }
export async function meetingNotes(f: FormData) { const L = await getLive(); L.notes = s(f, 'notes'); await setKV('meeting_live', L); revalidatePath('/meeting'); }
export async function sendSummary(f: FormData) {
  const { send } = await import('@/lib/telegram');
  await send(s(f, 'text')); revalidatePath('/meeting');
}

// مخي
type Plan = { id: string; text: string; horizon: string; status: 'open' | 'doing' | 'done'; created: string; touched: string };
const getPlan = () => getKV<Plan[]>('plan', []);
async function pushPlan(text: string, horizon: string) {
  const t = todayISO(); const p = await getPlan();
  p.unshift({ id: Date.now().toString(36), text, horizon, status: 'open', created: t, touched: t }); await setKV('plan', p);
}
// خانة واحدة: "خطة:/هدف:" ← الخطة · "فكرة:" ← الأفكار · "فكرني:" ← تذكير · غير كده ← ملاحظة
export async function addThought(f: FormData) {
  const t = s(f, 'text'); if (!t) return;
  const m = t.match(/^\s*(خطة|خطه|هدف|فكرة|فكره|فكرني|فكّرني|تذكير)\s*[:：]\s*([\s\S]+)/);
  const body = m ? m[2].trim() : t;
  if (m && /خط|هدف/.test(m[1])) await pushPlan(body, s(f, 'horizon') || 'الأسبوع');
  else if (m && /فكر[ةه]$/.test(m[1])) await q(db().from('ideas').insert({ text: body }));
  else if (m) await q(db().from('reminders').insert({ text: body, due_on: todayISO() }));
  else await q(db().from('notes').insert({ text: body }));
  all();
}
export async function addPlan(f: FormData) { const t = s(f, 'text'); if (t) await pushPlan(t, s(f, 'horizon') || 'الأسبوع'); all(); }
export async function setPlan(f: FormData) {
  const p = await getPlan(); const x = p.find(i => i.id === s(f, 'id')); if (!x) return;
  if (s(f, 'status')) x.status = s(f, 'status') as Plan['status'];
  if (s(f, 'horizon')) x.horizon = s(f, 'horizon');
  if (s(f, 'text')) x.text = s(f, 'text');
  x.touched = todayISO(); await setKV('plan', p); all();
}
export async function delPlan(f: FormData) { await setKV('plan', (await getPlan()).filter(i => i.id !== s(f, 'id'))); all(); }
export async function noteTo(f: FormData) {
  const id = s(f, 'id'), to = s(f, 'to');
  const note = await one<any>(db().from('notes').select('text').eq('id', id).single()); if (!note) return;
  if (to === 'plan') await pushPlan(note.text, s(f, 'horizon') || 'الأسبوع');
  if (to === 'idea') await q(db().from('ideas').insert({ text: note.text }));
  await q(db().from('notes').delete().eq('id', id)); all();
}
export async function saveSpark(f: FormData) { await q(db().from('notes').insert({ text: s(f, 'text') })); all(); }
// فكّرلي: Groq بيشوف خطتك وأفكارك وحال الأقسام ويطلّع 3 أفكار
export async function brainThink(_: any, f: FormData): Promise<{ ideas?: string[]; error?: string }> {
  if (!aiReady()) return { error: 'Groq مش متوصل' };
  const { brain } = await import('@/lib/brain');
  const b = await brain();
  const ctx = [
    'خطتي: ' + b.plan.filter(p => p.status !== 'done').map(p => `[${p.horizon}] ${p.text}`).join(' | '),
    'الأقسام: ' + b.depts.map(d => `${d.name} (${d.size}): ${d.verdicts.map(v => v.label + (v.why ? ' - ' + v.why : '')).join('، ')}`).join(' | '),
    'آخر أفكاري: ' + b.notes.slice(0, 12).map(n => n.text.slice(0, 120)).join(' | '),
    'أفكار معلقة: ' + b.ideas.slice(0, 8).map(i => i.text.slice(0, 80)).join(' | '),
    'إشارات النظام: ' + b.sparks.map(x => x.text).join(' | '),
  ].join('\n');
  const focus = s(f, 'focus');
  try {
    const out = await chat('إنت شريك تفكير لقائد فريق روبوتكس طلابي (AXIS-X). بتتكلم مصري، مختصر جدًا. طلّع 3 أفكار عملية جديدة مش مكررة من البيانات، كل فكرة سطر واحد فيه: الفكرة + ليه (من البيانات) + أول خطوة. ممكن تستلف أفكار من مجالات تانية (رياضة، شركات، تعليم). رجّع JSON: {"ideas":["..","..",".."]}',
      ctx + (focus ? `\nركّز على: ${focus}` : ''), true);
    const j = parseJSON(out); const ideas = (j?.ideas ?? []).map(String).filter(Boolean).slice(0, 3);
    return ideas.length ? { ideas } : { error: 'مطلعش حاجة، جرّب تاني' };
  } catch (e: any) { return { error: e.message }; }
}

// الملاحظات والتذكيرات والوارد
export async function addNote(f: FormData) { const t = s(f, 'text'); if (t) await q(db().from('notes').insert({ text: t, member_id: n(s(f, 'member_id')), project_id: n(s(f, 'project_id')), private: s(f, 'private') !== '0' })); all(); }
export async function deleteNote(f: FormData) { await q(db().from('notes').delete().eq('id', s(f, 'id'))); all(); }
export async function addReminder(f: FormData) { const t = s(f, 'text'); if (t) await q(db().from('reminders').insert({ text: t, due_on: s(f, 'due_on') || todayISO() })); all(); }
export async function doneReminder(f: FormData) { await q(db().from('reminders').update({ done: true }).eq('id', s(f, 'id'))); all(); }
export async function inboxDone(f: FormData) { await q(db().from('inbox').update({ status: 'done' }).eq('id', s(f, 'id'))); all(); }
export async function inboxRetry(f: FormData) {
  const i = await one<any>(db().from('inbox').select('text').eq('id', s(f, 'id')).single());
  await q(db().from('inbox').delete().eq('id', s(f, 'id')));
  await capture(i.text, 'site'); all();
}

// الخزنة
// الخزنة: الأهمية والقسم في kv 'vault_meta' {id: {imp: 1..3, cat}}
type VMeta = Record<string, { imp: number; cat: string }>;
async function setMeta(id: string, imp: number, cat: string) {
  const m = await getKV<VMeta>('vault_meta', {}); m[id] = { imp: Math.min(3, Math.max(1, imp || 2)), cat: cat || 'عام' }; await setKV('vault_meta', m);
}
async function vaultInsert(title: string, body: string, imp: number, cat: string) {
  const { data, error } = await db().from('vault').insert({ title: title || body.split('\n')[0].slice(0, 60) || 'ملاحظة', body }).select('id').single();
  if (error) throw new Error(error.message);
  await setMeta(data.id, imp, cat);
}
export async function addVault(f: FormData) { if (!(await vaultOk())) return; await vaultInsert(s(f, 'title'), s(f, 'body'), Number(s(f, 'imp')), s(f, 'cat')); revalidatePath('/vault'); }
export async function editVault(f: FormData) {
  if (!(await vaultOk())) return;
  await q(db().from('vault').update({ title: s(f, 'title'), body: s(f, 'body') }).eq('id', s(f, 'id')));
  await setMeta(s(f, 'id'), Number(s(f, 'imp')), s(f, 'cat')); revalidatePath('/vault');
}
// أي ملاحظة تتنقل للخزنة (من غير ما تفتحها) وتتمسح من مكانها
export async function noteToVault(f: FormData) {
  const id = s(f, 'id'); const note = await one(db().from('notes').select('text').eq('id', id).single());
  if (!note) return;
  await vaultInsert(s(f, 'title'), note.text, Number(s(f, 'imp')), s(f, 'cat'));
  await q(db().from('notes').delete().eq('id', id)); all();
}
export async function setVaultCode(f: FormData) {
  const c = s(f, 'code'); if (c.length < 4) return;
  if (!(await vaultOk())) { const cur = (await getKV<string>('vault_code', '')) || process.env.VAULT_CODE || ''; if (!safeEqual(s(f, 'old'), cur)) return; }
  await setKV('vault_code', c); all();
}
export async function deleteVault(f: FormData) { if (!(await vaultOk())) return; const id = s(f, 'id'); await q(db().from('vault').delete().eq('id', id)); const m = await getKV<VMeta>('vault_meta', {}); delete m[id]; await setKV('vault_meta', m); revalidatePath('/vault'); }

// رأيك في الاقتراحات (بيتعلم منه)
export async function feedback(f: FormData) { await q(db().from('feedback').insert({ kind: s(f, 'kind'), useful: s(f, 'useful') === '1' })); all(); }

// الإعدادات
export async function saveSettings(f: FormData) {
  const cur = await getKV<any>('settings', {});
  const NUM = ['silenceDays', 'readyPositives', 'needNegatives', 'morningTop', 'temperature', 'minDept', 'maxLoad', 'chronicWeeks', 'followEvery', 'wNeed', 'wReady', 'wNew', 'wDay', 'wFresh'];
  const TXT = ['model', 'stages', 'horizons', 'vaultCats', 'startDate'];
  for (const k of NUM) if (f.has(k) && s(f, k) !== '') cur[k] = Number(s(f, k));
  for (const k of TXT) if (f.has(k)) cur[k] = s(f, k);
  if (f.has('_morning')) cur.morningOn = f.get('morningOn') === 'on';
  await setKV('settings', cur); all();
}
export async function addBreak(f: FormData) {
  const from = s(f, 'from'), to = s(f, 'to') || from; if (!from) return;
  const bs = await getBreaks(); bs.push({ id: Date.now().toString(36), from, to: to < from ? from : to, label: s(f, 'label') || 'إجازة' });
  bs.sort((a, b) => a.from.localeCompare(b.from)); await setKV('breaks', bs); all();
}
export async function delBreak(f: FormData) { await setKV('breaks', (await getBreaks()).filter(b => b.id !== s(f, 'id'))); all(); }
export async function resetSettings() { await setKV('settings', {}); all(); }
// الإشارات: تعديل الاسم والقيمة والزرار السريع والإخفاء، أو نوع جديد
export async function saveKind(f: FormData) {
  const over = await getKV<Record<string, any>>('kinds', {});
  let k = s(f, 'k');
  if (!k) { if (!s(f, 'label')) return; k = 'c_' + Date.now().toString(36); over[k] = { custom: true, group: s(f, 'group') || 'مخصص' }; }
  over[k] = { ...(over[k] ?? {}), label: s(f, 'label') || undefined, value: Number(s(f, 'value') || 0), quick: f.get('quick') === 'on', hidden: f.get('hidden') === 'on' };
  if (s(f, 'group')) over[k].group = s(f, 'group');
  await setKV('kinds', over); all();
}
export async function resetKind(f: FormData) { const over = await getKV<Record<string, any>>('kinds', {}); delete over[s(f, 'k')]; await setKV('kinds', over); all(); }
export async function addCustomFieldDef(f: FormData) { const k = s(f, 'key'); if (!k) return; const cur = await getKV<string[]>('custom_fields', []); if (!cur.includes(k)) await setKV('custom_fields', [...cur, k]); all(); }
export async function addDepartment(f: FormData) { const name = s(f, 'name'); if (name) await q(db().from('departments').insert({ name })); all(); }
export async function renameDepartment(f: FormData) { await q(db().from('departments').update({ name: s(f, 'name') }).eq('id', s(f, 'id'))); all(); }
export async function deleteDepartment(f: FormData) { await q(db().from('departments').delete().eq('id', s(f, 'id'))); all(); }
export async function addArea(f: FormData) { const name = s(f, 'name'); if (name) await q(db().from('areas').insert({ name, metric: s(f, 'metric') })); all(); }
export async function deleteArea(f: FormData) { await q(db().from('areas').delete().eq('id', s(f, 'id'))); all(); }
export async function removeCustomFieldDef(f: FormData) { const k = s(f, 'key'); await setKV('custom_fields', (await getKV<string[]>('custom_fields', [])).filter(x => x !== k)); all(); }
export async function memberFieldFromBot(memberId: string, field: string, value: string) { const m = await updateMemberField(memberId, field, value); all(); return m; }

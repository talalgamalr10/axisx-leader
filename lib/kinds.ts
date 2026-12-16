// أنواع الإشارات اللي بتتسجل عن العضو
export type Kind = { label: string; value: number; group: string; quick?: boolean; hidden?: boolean; custom?: boolean };

export const BASE_KINDS: Record<string, Kind> = {
  early: { label: 'سلّم بدري', value: 1, group: 'التزام', quick: true },
  on_time: { label: 'سلّم في ميعاده', value: 1, group: 'التزام', quick: true },
  late_notice: { label: 'اتأخر وبلّغ', value: 0, group: 'التزام', quick: true },
  late_silent: { label: 'اتأخر من غير ما يبلّغ', value: -1, group: 'التزام', quick: true },
  initiative: { label: 'مبادرة', value: 1, group: 'مبادرة', quick: true },
  helped: { label: 'ساعد زميل', value: 1, group: 'أثر', quick: true },
  taught: { label: 'شرح لغيره', value: 1, group: 'أثر', quick: true },
  learned: { label: 'اتعلم حاجة جديدة', value: 1, group: 'نمو', quick: true },
  quality_high: { label: 'شغل جودته عالية', value: 1, group: 'إنجاز', quick: true },
  quality_low: { label: 'شغل محتاج مراجعة', value: -1, group: 'إنجاز', quick: true },
  promise_kept: { label: 'نفّذ وعده', value: 1, group: 'التزام' },
  promise_broken: { label: 'ما نفّذش وعده', value: -1, group: 'التزام' },
  attendance_present: { label: 'حاضر', value: 0, group: 'حضور' },
  attendance_vacation: { label: 'اشتغل في الإجازة', value: 1, group: 'حضور' },
  attendance_remote: { label: 'من البيت', value: 0, group: 'حضور' },
  attendance_late: { label: 'متأخر', value: -1, group: 'حضور' },
  attendance_absent: { label: 'غايب', value: -1, group: 'حضور' },
  attendance_excused: { label: 'غايب بعذر', value: 0, group: 'حضور' },
  meeting_present: { label: 'حضر الاجتماع', value: 0, group: 'اجتماعات' },
  meeting_vacation: { label: 'حضر في الإجازة', value: 1, group: 'اجتماعات' },
  meeting_remote: { label: 'حضر الاجتماع أونلاين', value: 0, group: 'اجتماعات' },
  meeting_late: { label: 'اتأخر على الاجتماع', value: -1, group: 'اجتماعات' },
  meeting_absent: { label: 'غاب عن الاجتماع', value: -1, group: 'اجتماعات' },
  meeting_excused: { label: 'غاب عن الاجتماع بعذر', value: 0, group: 'اجتماعات' },
  energy: { label: 'طاقته', value: 0, group: 'طاقة' },
  one_on_one: { label: 'قعدة فردية', value: 0, group: 'قعدات' },
  note: { label: 'ملاحظة', value: 0, group: 'ملاحظات' },
  review: { label: 'مراجعة', value: 0, group: 'مراجعات' },
  test: { label: 'اختبار', value: 0, group: 'اختبارات' },
  interview: { label: 'مقابلة', value: 0, group: 'اختبارات' },
  moved: { label: 'اتنقل', value: 0, group: 'تغييرات' },
};

// الإشارات قابلة للتعديل من الإعدادات (kv 'kinds'): اسم، قيمة، زرار سريع، إخفاء، أو نوع جديد
export const KINDS: Record<string, Kind> = { ...BASE_KINDS };
export const QUICK: ({ k: string } & Kind)[] = [];
export function applyKinds(over: Record<string, Partial<Kind>>) {
  for (const k of Object.keys(KINDS)) delete KINDS[k];
  Object.assign(KINDS, structuredClone(BASE_KINDS));
  for (const [k, v] of Object.entries(over ?? {})) KINDS[k] = { ...(KINDS[k] ?? { label: k, value: 0, group: 'مخصص', custom: true }), ...v } as Kind;
  QUICK.length = 0;
  for (const [k, v] of Object.entries(KINDS)) if (v.quick && !v.hidden) QUICK.push({ k, ...v });
}
applyKinds({});
export async function loadKinds() {
  const { getKV } = await import('./db');
  applyKinds(await getKV<Record<string, Partial<Kind>>>('kinds', {}));
}
export const kindLabel = (k: string) => KINDS[k]?.label ?? k;
export const kindValue = (k: string) => KINDS[k]?.value ?? 0;
export const ATTENDANCE = ['attendance_present', 'attendance_remote', 'attendance_late', 'attendance_absent', 'attendance_excused'];
export const MEETING = ['meeting_present', 'meeting_remote', 'meeting_late', 'meeting_absent', 'meeting_excused'];

// كلمات مدرب الكلام (من غرفة التفكير)
export const GENERAL_WORDS = ['دايما', 'دايمًا', 'دائما', 'أبدا', 'ابدا', 'عمرك', 'كل مرة'];
export const JUDGE_WORDS = ['مهمل', 'كسلان', 'مستهتر', 'فاشل', 'غبي', 'مش مهتم', 'مش فارق معاك'];
export function coach(text: string) {
  const t = ` ${text ?? ''} `;
  const all = GENERAL_WORDS.filter(w => t.includes(` ${w} `));
  const judge = JUDGE_WORDS.filter(w => t.includes(` ${w} `) || t.includes(w));
  const tips: string[] = [];
  if (all.length) tips.push(`شيل التعميم (${all.join('، ')}) وقول مرة محددة`);
  if (judge.length) tips.push(`ده حكم على الشخص (${judge.join('، ')})، اوصف التصرف`);
  return tips;
}

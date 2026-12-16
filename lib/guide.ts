// صفحة الإرشاد: الكتالوج اللي Groq بيقراه قبل وبعد كل تسجيل
import { getKV, setKV } from './db';
import { KINDS, loadKinds } from './kinds';

export const DEFAULT_GUIDE = `# إزاي الموقع شغال (اقرا ده قبل أي تسجيل)
طلال قائد فريق روبوتكس AXIS-X. الموقع ليه هو بس. أي رسالة منه بتتحول لعناصر، وكل عنصر ليه مكان واحد بس.

## الأماكن
- إشارة (signal): تصرف حصل من عضو معين. بتتسجل في تايملاين العضو وبتأثر على حالته. لازم member و kind.
- حضور (attendance): حضور/من البيت (remote)/تأخير/غياب في الشغل (attendance_*) أو في الاجتماع (meeting_*). "اشتغل من البيت" أو "أونلاين" = *_remote مش غياب. لو حد اشتغل وقت إجازة الفريق ذكر "في الإجازة" في text. عنصر لكل عضو.
- ملاحظة (note): كلام عام أو انطباع. لو عن عضو بتروح لتايملاين العضو، غير كده لصفحة الملاحظات.
- فكرة (idea): اقتراح لسه متنفذش. بتروح بنك الأفكار وبترجعله بعد 3 و7 و14 و30 و60 يوم.
- خطة (plan): هدف أو خطة لطلال نفسه ("خطة:"، "هدف:"، "عايز أعمل كذا الشهر ده"). field = المدة: الأسبوع أو الشهر أو الترم.
- مهمة (task): شغل لازم يتعمل. member = المسؤول عنها. due لو فيه ميعاد.
- تذكير (reminder): "فكرني". due = اليوم اللي يفكره فيه.
- وعد (promise): حد وعد بحاجة. by_me=true لو طلال هو اللي وعد.
- تعديل عضو (update_member): تغيير بيانات عضو (قسم، دور، ليدر، شغله الحالي، هدفه، مهارة، حالة، اسم، أو حقل مخصص).
- خزنة (vault): سر أو خطة مستقبلية أو حاجة قال عليها "خاص" أو "للخزنة". مبتظهرش في العرض أبدًا. value = الأهمية (3 مهم جدًا، 2 مهم، 1 عادي)، field = القسم (خطط، أسرار، أشخاص، أفكار، أو اسم قسم في الفريق).
- سؤال (question): بيسأل عن حاجة. متسجلش، بتتجاوب.

## قواعد الفهم
1. رسالة واحدة ممكن يطلع منها أكتر من عنصر. "حسام سلم بدري وشرح لمها" = إشارتين: early لحسام + taught لحسام (related_member = مها).
2. الاسم لازم يكون من قايمة الأعضاء بالظبط. لو الاسم ناقص (محمد) وفيه أكتر من واحد، حط member=null واكتب في doubts مين المحتملين.
3. متخترعش. لو مش متأكد من النوع، اختار note واكتب السبب في doubts.
4. "امبارح" و"الخميس اللي فات" = occurred_on بتاريخ اليوم ده. "الخميس الجاي" في المهام والتذكير = due.
5. فرّق بين وصف تصرف (إشارة) وحكم على شخص ("مهمل"). الحكم بيتسجل note ومعاه تنبيه.
6. "اتأخر" من غير ما يبلّغ = late_silent. "اتأخر بس قالي" = late_notice.
7. لو الكلام عن مشروع موجود، حط اسمه في project.
8. السرية: أي حاجة فيها "سر" أو "محدش يعرف" أو خطط عن أشخاص بعينهم في المستقبل = vault.
9. تعديل البيانات دايمًا update_member، مش note.
10. الشتيمة لطلال ليك ("يا غبي"، "البوت الغبي") كلام عن المساعد مش عن حد في الفريق: items فاضية، ومتسجلهاش ملاحظة على حد أبدًا.
10.1. لو الرسالة كلام عادي، سؤال، استفسار عن اللي حصل، أو "استني/لا/متسجلش": رجّع items فاضية. ده مش تسجيل.
11. لو قال إن عضو "اتشال/طلع من الفريق/الجروب": ده update_member بحالة archived، واكتب في doubts تأكيد إنه قصده يطلع من الفريق ولا بس من جروب الواتس.
12. متسجلش حاجة من رسالة فيها شك كبير. الأحسن تسأل في doubts.

## اللي بترجعه لطلال قبل الحفظ
- understood: جملة واحدة: فهمت إيه من كلامه.
- لكل عنصر: هيتسجل فين وإزاي.
- doubts: أي حاجة مش متأكد منها، عشان يصححها.
`;

export const GUIDE_KEY = 'guide';
export const LESSONS_KEY = 'guide_lessons';

export type Lesson = { at: string; said: string; fix: string };

export async function getGuide() {
  const [g, lessons] = await Promise.all([getKV<string>(GUIDE_KEY, ''), getKV<Lesson[]>(LESSONS_KEY, [])]);
  return { text: g || DEFAULT_GUIDE, custom: Boolean(g), lessons: lessons ?? [] };
}

// الإرشاد كامل للبرومبت: النص + أنواع الإشارات + آخر التصحيحات
export async function guideForPrompt() {
  await loadKinds();
  const g = await getGuide();
  const kinds = Object.entries(KINDS).map(([k, v]) => `${k}=${v.label}`).join('، ');
  const lessons = g.lessons.slice(-15).map(l => `- قال: "${l.said}" ← الصح: ${l.fix}`).join('\n');
  return `${g.text}\n\n## أنواع الإشارات (kind)\n${kinds}${lessons ? `\n\n## تصحيحات طلال السابقة (اتعلم منها)\n${lessons}` : ''}`;
}

export async function addLesson(said: string, fix: string) {
  const list = await getKV<Lesson[]>(LESSONS_KEY, []);
  list.push({ at: new Date().toISOString(), said: said.slice(0, 200), fix: fix.slice(0, 200) });
  await setKV(LESSONS_KEY, list.slice(-60));
}

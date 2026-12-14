import { configured } from '@/lib/db';
import { getGuide, DEFAULT_GUIDE } from '@/lib/guide';
import { KINDS } from '@/lib/kinds';
import { saveGuide, resetGuide, addGuideLesson, deleteGuideLesson } from '@/app/actions';
import Setup from '@/components/Setup';
import { fmt } from '@/lib/dates';

export const dynamic = 'force-dynamic';

export default async function GuidePage() {
  if (!configured()) return <Setup />;
  const g = await getGuide();
  return (
    <main className="wrap stack">
      <div>
        <h1>الإرشاد</h1>
        <p className="sub">ده اللي المساعد بيقراه قبل ما يفهم أي رسالة، وبيرجعله تاني يراجع نفسه. بعدها بيقولك فهم إيه وهيسجل إزاي، ومش بيسجل غير لما توافق.</p>
      </div>

      <div className="grid g2">
        <div className="card stack" style={{ ['--i' as any]: 0 }}>
          <h3>إزاي بيشتغل مع كل رسالة</h3>
          <ol>
            <li>يقرا الإرشاد + أسماء الأعضاء والمشاريع.</li>
            <li>يفهم الرسالة ويقسمها لعناصر.</li>
            <li>يرجع للإرشاد ويراجع: المكان، الاسم، النوع، التاريخ.</li>
            <li>يقولك: فهمت كذا · هسجلها كده · مش متأكد من كذا.</li>
            <li>إنت: سجّل، صحّح، أو إلغاء.</li>
            <li>التصحيح بيتحفظ هنا تحت، وبيتقري مع كل رسالة بعد كده.</li>
          </ol>
        </div>
        <div className="card stack" style={{ ['--i' as any]: 1 }}>
          <h3>أنواع الإشارات اللي بيعرفها</h3>
          <div className="row">{Object.entries(KINDS).map(([k, v]) => <span key={k} className="pill" title={k}>{v.label}</span>)}</div>
          <p className="muted">دي من الكود، ومتضافة للإرشاد أوتوماتيك.</p>
        </div>
      </div>

      <form action={saveGuide} className="card stack" style={{ ['--i' as any]: 2 }}>
        <div className="row between">
          <h3>نص الإرشاد {g.custom ? <span className="pill">معدّل</span> : <span className="pill">الأصلي</span>}</h3>
          <button className="primary">احفظ</button>
        </div>
        <textarea name="text" defaultValue={g.text} rows={28} style={{ fontFamily: 'inherit', lineHeight: 1.8 }} />
        <span className="muted">عدّل أي قاعدة بكلامك. كل ما يكون أوضح، يفهم أحسن.</span>
      </form>
      {g.custom && <form action={resetGuide}><button className="ghost sm">رجّع النص الأصلي</button></form>}

      <div className="card stack" style={{ ['--i' as any]: 3 }}>
        <h3>تصحيحاتك ({g.lessons.length})</h3>
        <p className="muted">آخر 15 تصحيح بيتقروا مع كل رسالة.</p>
        {g.lessons.length === 0 && <div className="empty">لسه مفيش. لما تصحّح فهمه هتظهر هنا.</div>}
        {g.lessons.slice().reverse().map(l => (
          <div key={l.at} className="row between">
            <div><div>قلت: "{l.said}"</div><div className="good">الصح: {l.fix}</div><span className="muted">{fmt(l.at.slice(0, 10))}</span></div>
            <form action={deleteGuideLesson}><input type="hidden" name="at" value={l.at} /><button className="ghost sm danger">امسح</button></form>
          </div>
        ))}
        <form action={addGuideLesson} className="row">
          <input name="said" placeholder="لما أقول…" required />
          <input name="fix" placeholder="يبقى قصدي…" required />
          <button className="sm">ضيف قاعدة</button>
        </form>
      </div>
      <details><summary className="muted">النص الأصلي للمقارنة</summary><pre style={{ whiteSpace: 'pre-wrap' }}>{DEFAULT_GUIDE}</pre></details>
    </main>
  );
}

import Link from 'next/link';
import { configured, db, rows, getKV } from '@/lib/db';
import { settings } from '@/lib/engines';
import { aiReady } from '@/lib/groq';
import Setup from '@/components/Setup';
import { saveSettings, addDepartment, renameDepartment, deleteDepartment, addArea, deleteArea, removeCustomFieldDef, logout } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Settings() {
  if (!configured()) return <Setup />;
  const [S, depts, areas, fields, fb] = await Promise.all([
    settings(),
    rows(db().from('departments').select('id,name').order('sort')),
    rows(db().from('areas').select('*').order('sort')),
    getKV<string[]>('custom_fields', []),
    rows(db().from('feedback').select('kind,useful')),
  ]);
  const stat = new Map<string, { y: number; n: number }>();
  for (const f of fb) { const s = stat.get(f.kind) ?? { y: 0, n: 0 }; f.useful ? s.y++ : s.n++; stat.set(f.kind, s); }
  const env = (k: string) => (process.env[k] ? <span className="good">✓</span> : <span className="bad">ناقص</span>);
  return (
    <main className="wrap">
      <h1>الإعدادات</h1>
      <p className="sub">كل حاجة هنا بتتغير من غير كود.</p>
      <div className="grid g2" style={{ alignItems: 'start' }}>
        <form action={saveSettings} className="card stack">
          <h2>الرادار</h2>
          <label className="f">أيام السكوت قبل ما ينبهك على عضو</label><input type="number" name="silenceDays" defaultValue={S.silenceDays} min={1} />
          <label className="f">إشارات إيجابية في أسبوعين = جاهز لتحدي</label><input type="number" name="readyPositives" defaultValue={S.readyPositives} min={1} />
          <label className="f">إشارات سلبية في أسبوعين = محتاج انتباه</label><input type="number" name="needNegatives" defaultValue={S.needNegatives} min={1} />
          <label className="f">عدد الحاجات في ملخص الصبح</label><input type="number" name="morningTop" defaultValue={S.morningTop} min={1} max={10} />
          <button className="primary">احفظ</button>
        </form>

        <div className="card stack">
          <h2>المساعد</h2>
          <div className="list">
            <div className="row between"><span>Groq</span>{aiReady() ? <span className="good">متوصل</span> : <span className="bad">ناقص GROQ_API_KEY</span>}</div>
            <div className="row between"><span>الموديل</span><span className="muted" dir="ltr">{process.env.GROQ_MODEL || 'openai/gpt-oss-120b'}</span></div>
            <div className="row between"><span>تليجرام</span>{env('TELEGRAM_BOT_TOKEN')}</div>
            <div className="row between"><span>رقمك في تليجرام</span>{env('TELEGRAM_OWNER_ID')}</div>
            <div className="row between"><span>رمز الخزنة</span>{env('VAULT_CODE')}</div>
            <div className="row between"><span>ملخص الصبح (7 الصبح)</span>{env('CRON_SECRET')}</div>
          </div>
          <p className="muted">الموديل بيتغير من GROQ_MODEL في Vercel.</p>
          <Link href="/guide"><button>صفحة الإرشاد ←</button></Link>
        </div>

        <div className="card stack">
          <h2>الأقسام</h2>
          {depts.map(d => (
            <div key={d.id} className="row">
              <form action={renameDepartment} className="row" style={{ flex: 1 }}><input type="hidden" name="id" value={d.id} /><input name="name" defaultValue={d.name} style={{ flex: 1 }} /><button className="sm">احفظ</button></form>
              <form action={deleteDepartment}><input type="hidden" name="id" value={d.id} /><button className="sm ghost danger">امسح</button></form>
            </div>
          ))}
          <form action={addDepartment} className="row"><input name="name" placeholder="قسم جديد" required style={{ flex: 1 }} /><button className="sm primary">ضيف</button></form>
        </div>

        <div className="card stack">
          <h2>مجالات قيادتك</h2>
          <p className="muted">كل حاجة بتقودها مش الأعضاء بس: تمويل، تدريب، مسابقات…</p>
          {areas.map(a => (
            <div key={a.id} className="row between"><span>{a.name} {a.metric && <span className="muted">· {a.metric}</span>}</span>
              <form action={deleteArea}><input type="hidden" name="id" value={a.id} /><button className="sm ghost danger">×</button></form></div>
          ))}
          <form action={addArea} className="row"><input name="name" placeholder="مجال" required style={{ flex: 1 }} /><input name="metric" placeholder="بتقيسه بإيه؟" style={{ flex: 1 }} /><button className="sm primary">ضيف</button></form>
        </div>

        <div className="card stack">
          <h2>الحقول المخصصة للأعضاء</h2>
          {fields.length === 0 && <p className="muted">ضيف أي حقل من صفحة العضو وهيظهر هنا.</p>}
          {fields.map(k => (
            <div key={k} className="row between"><span>{k}</span><form action={removeCustomFieldDef}><input type="hidden" name="key" value={k} /><button className="sm ghost danger">شيله من القايمة</button></form></div>
          ))}
        </div>

        <div className="card stack">
          <h2>رأيك في الاقتراحات</h2>
          <p className="muted">على أساسه بيرتب اللي بيطلعلك (Thompson sampling).</p>
          {stat.size === 0 && <p className="muted">لسه مفيش تقييمات.</p>}
          <div className="list">{[...stat.entries()].map(([k, v]) => <div key={k} className="row between"><span dir="ltr">{k}</span><span className="muted">مفيد {v.y} · مش مفيد {v.n}</span></div>)}</div>
        </div>
      </div>
      <form action={logout} style={{ marginTop: 20 }}><button className="ghost">خروج</button></form>
    </main>
  );
}

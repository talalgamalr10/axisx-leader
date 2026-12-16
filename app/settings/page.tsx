import Link from 'next/link';
import { configured, db, rows, getKV } from '@/lib/db';
import { settings } from '@/lib/engines';
import { KINDS, BASE_KINDS } from '@/lib/kinds';
import { aiReady } from '@/lib/groq';
import Setup from '@/components/Setup';
import { getBreaks } from '@/lib/breaks';
import { fmt } from '@/lib/dates';
import {
  saveSettings, resetSettings, saveKind, resetKind, addDepartment, renameDepartment, deleteDepartment, addArea, deleteArea,
  addCustomFieldDef, removeCustomFieldDef, setVaultCode, logout, addBreak, delBreak,
} from '../actions';

export const dynamic = 'force-dynamic';

const MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile', 'moonshotai/kimi-k2-instruct', 'qwen/qwen3-32b', 'meta-llama/llama-4-maverick-17b-128e-instruct'];

function Num({ name, label, v, min = 0, max, step }: { name: string; label: string; v: number; min?: number; max?: number; step?: number }) {
  return <label className="sf"><span>{label}</span><input type="number" name={name} defaultValue={v} min={min} max={max} step={step} /></label>;
}

export default async function Settings() {
  if (!configured()) return <Setup />;
  const breaks = await getBreaks();
  const [S, depts, areas, fields, fb, kOver] = await Promise.all([
    settings(),
    rows(db().from('departments').select('id,name').order('sort')),
    rows(db().from('areas').select('*').order('sort')),
    getKV<string[]>('custom_fields', []),
    rows(db().from('feedback').select('kind,useful')),
    getKV<Record<string, any>>('kinds', {}),
  ]);
  const stat = new Map<string, { y: number; n: number }>();
  for (const f of fb) { const s = stat.get(f.kind) ?? { y: 0, n: 0 }; f.useful ? s.y++ : s.n++; stat.set(f.kind, s); }
  const env = (k: string) => (process.env[k] ? <span className="good">✓</span> : <span className="bad">ناقص</span>);
  const groups = [...new Set(Object.values(KINDS).map(k => k.group))];
  return (
    <main className="wrap">
      <h1>الإعدادات</h1>
      <div className="stack">

        <details className="card set" open>
          <summary><h2>البداية والإجازات</h2></summary>
          <div className="stack">
            <form action={saveSettings} className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <label className="sf" style={{ flex: 1 }}><span>الحساب يبدأ من</span><input type="date" name="startDate" defaultValue={S.startDate} /></label>
              <button className="primary">احفظ</button>
            </form>
            {breaks.map(b => (
              <div key={b.id} className="row between"><span>🌴 {b.label} <span className="muted s2">{fmt(b.from)} ← {fmt(b.to)}</span></span><form action={delBreak}><input type="hidden" name="id" value={b.id} /><button className="sm ghost danger">×</button></form></div>
            ))}
            <form action={addBreak} className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <input name="label" placeholder="إجازة إيه؟ (امتحانات)" style={{ flex: 1, minWidth: 130 }} />
              <input type="date" name="from" required style={{ width: 'auto' }} />
              <input type="date" name="to" required style={{ width: 'auto' }} />
              <button className="sm primary">ضيف إجازة</button>
            </form>
          </div>
        </details>

        <details className="card set">
          <summary><h2>المتابعة</h2></summary>
          <form action={saveSettings} className="sgrid">
            <Num name="followEvery" label="تابع كل عضو كل (يوم)" v={S.followEvery} min={1} />
            <Num name="silenceDays" label="سكوت = تنبيه بعد (يوم)" v={S.silenceDays} min={1} />
            <Num name="readyPositives" label="إيجابي في أسبوعين = جاهز" v={S.readyPositives} min={1} />
            <Num name="needNegatives" label="سلبي في أسبوعين = انتباه" v={S.needNegatives} min={1} />
            <Num name="wNeed" label="وزن: محتاج انتباه" v={S.wNeed} />
            <Num name="wReady" label="وزن: جاهز" v={S.wReady} />
            <Num name="wNew" label="وزن: جديد" v={S.wNew} />
            <Num name="wDay" label="وزن: كل يوم من غير متابعة" v={S.wDay} />
            <Num name="wFresh" label="وزن: كل حاجة جديدة عنه" v={S.wFresh} />
            <button className="primary">احفظ</button>
          </form>
        </details>

        <details className="card set">
          <summary><h2>الأقسام</h2></summary>
          <div className="stack">
            {depts.map(d => (
              <div key={d.id} className="row">
                <form action={renameDepartment} className="row" style={{ flex: 1 }}><input type="hidden" name="id" value={d.id} /><input name="name" defaultValue={d.name} style={{ flex: 1 }} /><button className="sm">احفظ</button></form>
                <form action={deleteDepartment}><input type="hidden" name="id" value={d.id} /><button className="sm ghost danger">×</button></form>
              </div>
            ))}
            <form action={addDepartment} className="row"><input name="name" placeholder="قسم جديد" required style={{ flex: 1 }} /><button className="sm primary">ضيف</button></form>
            <form action={saveSettings} className="sgrid">
              <Num name="minDept" label="محتاج أعضاء لو العدد ≤" v={S.minDept} />
              <Num name="maxLoad" label="أو المهام لكل واحد ≥" v={S.maxLoad} step={0.5} />
              <Num name="chronicWeeks" label="تقصير متكرر = أسابيع سالبة ≥" v={S.chronicWeeks} min={1} max={6} />
              <button className="primary">احفظ</button>
            </form>
          </div>
        </details>

        <details className="card set">
          <summary><h2>الإشارات</h2></summary>
          <div className="kgrid">
            <div className="khead"><span>الاسم</span><span>القيمة</span><span>سريع</span><span>مخفي</span><span /></div>
            {Object.entries(KINDS).filter(([k]) => k !== 'moved').map(([k, v]) => (
              <form key={k} action={saveKind} className="krow">
                <input type="hidden" name="k" value={k} />
                <input name="label" defaultValue={v.label} />
                <select name="value" defaultValue={String(v.value)}>{[2, 1, 0, -1, -2].map(x => <option key={x} value={x}>{x > 0 ? `+${x}` : x}</option>)}</select>
                <input type="checkbox" name="quick" defaultChecked={!!v.quick} />
                <input type="checkbox" name="hidden" defaultChecked={!!v.hidden} />
                <span className="row" style={{ gap: 4 }}>
                  <button className="sm">✓</button>
                  {kOver[k] && <button className="sm ghost" formAction={resetKind} title={BASE_KINDS[k] ? 'رجّع الأصلي' : 'امسح'}>{BASE_KINDS[k] ? '↺' : '×'}</button>}
                </span>
              </form>
            ))}
            <form action={saveKind} className="krow">
              <input name="label" placeholder="إشارة جديدة" required />
              <select name="value" defaultValue="0">{[2, 1, 0, -1, -2].map(x => <option key={x} value={x}>{x > 0 ? `+${x}` : x}</option>)}</select>
              <input type="checkbox" name="quick" defaultChecked />
              <input name="group" placeholder="المجموعة" list="kgroups" />
              <button className="sm primary">ضيف</button>
            </form>
            <datalist id="kgroups">{groups.map(g => <option key={g} value={g} />)}</datalist>
          </div>
        </details>

        <details className="card set">
          <summary><h2>المساعد</h2></summary>
          <form action={saveSettings} className="sgrid">
            <input type="hidden" name="_morning" value="1" />
            <label className="sf wide"><span>الموديل</span><input name="model" dir="ltr" list="models" defaultValue={S.model || process.env.GROQ_MODEL || MODELS[0]} /></label>
            <datalist id="models">{MODELS.map(m => <option key={m} value={m} />)}</datalist>
            <Num name="temperature" label="الإبداع (0 دقيق ← 1 حر)" v={S.temperature} max={1} step={0.1} />
            <label className="sf"><span>ملخص الصبح</span><input type="checkbox" name="morningOn" defaultChecked={S.morningOn !== false} /></label>
            <Num name="morningTop" label="عدد حاجات الملخص" v={S.morningTop} min={1} max={10} />
            <button className="primary">احفظ</button>
          </form>
          <div className="row" style={{ marginTop: 12, flexWrap: 'wrap', gap: 14 }}>
            <span>Groq {aiReady() ? <span className="good">✓</span> : <span className="bad">ناقص</span>}</span>
            <span>تليجرام {env('TELEGRAM_BOT_TOKEN')}</span>
            <span>رقمك {env('TELEGRAM_OWNER_ID')}</span>
            <Link href="/guide"><button className="sm">الإرشاد ←</button></Link>
          </div>
        </details>

        <details className="card set">
          <summary><h2>القوايم</h2></summary>
          <form action={saveSettings} className="stack">
            <label className="sf wide"><span>مراحل المرشحين</span><input name="stages" defaultValue={S.stages} /></label>
            <label className="sf wide"><span>مدد الخطة</span><input name="horizons" defaultValue={S.horizons} /></label>
            <label className="sf wide"><span>أقسام الخزنة</span><input name="vaultCats" defaultValue={S.vaultCats} /></label>
            <button className="primary">احفظ</button>
          </form>
        </details>

        <details className="card set">
          <summary><h2>حقول الأعضاء</h2></summary>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            {fields.map(k => (
              <form key={k} action={removeCustomFieldDef} className="chip"><input type="hidden" name="key" value={k} />{k} <button className="sm ghost danger">×</button></form>
            ))}
          </div>
          <form action={addCustomFieldDef} className="row" style={{ marginTop: 10 }}><input name="key" placeholder="حقل جديد" required style={{ flex: 1 }} /><button className="sm primary">ضيف</button></form>
        </details>

        <details className="card set">
          <summary><h2>مجالات قيادتك</h2></summary>
          {areas.map(a => (
            <div key={a.id} className="row between"><span>{a.name} {a.metric && <span className="muted">· {a.metric}</span>}</span>
              <form action={deleteArea}><input type="hidden" name="id" value={a.id} /><button className="sm ghost danger">×</button></form></div>
          ))}
          <form action={addArea} className="row" style={{ marginTop: 10 }}><input name="name" placeholder="مجال" required style={{ flex: 1 }} /><input name="metric" placeholder="بتقيسه بإيه؟" style={{ flex: 1 }} /><button className="sm primary">ضيف</button></form>
        </details>

        <details className="card set">
          <summary><h2>الخزنة</h2></summary>
          <form action={setVaultCode} className="row" style={{ flexWrap: 'wrap' }}>
            <input name="old" type="password" placeholder="الرمز الحالي" style={{ flex: 1 }} />
            <input name="code" type="password" placeholder="رمز جديد" minLength={4} required style={{ flex: 1 }} />
            <button className="sm primary">غيّر</button>
          </form>
          <Link href="/vault"><button className="sm" style={{ marginTop: 10 }}>افتح الخزنة ←</button></Link>
        </details>

        {stat.size > 0 && (
          <details className="card set">
            <summary><h2>تقييمك للاقتراحات</h2></summary>
            <div className="list">{[...stat.entries()].map(([k, v]) => <div key={k} className="row between"><span dir="ltr">{k}</span><span className="muted">👍 {v.y} · 👎 {v.n}</span></div>)}</div>
          </details>
        )}
      </div>
      <div className="row" style={{ marginTop: 20, gap: 10 }}>
        <form action={resetSettings}><button className="ghost">رجّع الأرقام للأصل</button></form>
        <form action={logout}><button className="ghost">خروج</button></form>
      </div>
    </main>
  );
}

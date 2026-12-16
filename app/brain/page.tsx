import Link from 'next/link';
import { configured } from '@/lib/db';
import { brain } from '@/lib/brain';
import { settings, list } from '@/lib/engines';
import { ago, fmt } from '@/lib/dates';
import Setup from '@/components/Setup';
import Feedback from '@/components/Feedback';
import ToVault from '@/components/ToVault';
import Think from '@/components/Think';
import Candidates from '@/components/Candidates';
import { addThought, addPlan, setPlan, delPlan, noteTo, deleteNote, saveSpark, setIdea, doneReminder } from '../actions';

export const dynamic = 'force-dynamic';
const NEXT = { open: 'doing', doing: 'done', done: 'open' } as const;
const MARK = { open: '○', doing: '◐', done: '✓' };

export default async function Brain() {
  if (!configured()) return <Setup />;
  const [b, S] = await Promise.all([brain(), settings()]);
  const hz = list(S.horizons);
  const cats = [...new Set([...list(S.vaultCats), ...b.depts.map(d => d.name), 'عام'])];
  const planBy = (h: string) => b.plan.filter(p => p.horizon === h || (!hz.includes(p.horizon) && h === hz[0]));
  const dueRem = b.reminders.filter((r: any) => !r.due_on || r.due_on <= b.today);

  return (
    <main className="wrap">
      <h1>مخي</h1>

      <form action={addThought} className="card think-in">
        <textarea name="text" rows={2} placeholder="اللي في دماغك… (خطة: / فكرة: / فكرني:)" required />
        <div className="row" style={{ gap: 8 }}>
          <select name="horizon" aria-label="المدة">{hz.map(h => <option key={h}>{h}</option>)}</select>
          <button className="primary" style={{ marginInlineStart: 'auto' }}>سجّل</button>
        </div>
      </form>

      <div className="grid g2" style={{ alignItems: 'start', marginTop: 14 }}>
        <section className="card stack">
          <h2>خطتي</h2>
          <div className="plan-cols">
            {hz.map(h => (
              <div key={h} className="pcol">
                <div className="muted s2">{h}</div>
                {planBy(h).map(p => (
                  <div key={p.id} className={`prow ${p.status}`}>
                    <form action={setPlan}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="status" value={NEXT[p.status]} /><button className="sm ghost pm">{MARK[p.status]}</button></form>
                    <span style={{ flex: 1 }}>{p.text}</span>
                    <form action={delPlan}><input type="hidden" name="id" value={p.id} /><button className="sm ghost danger">×</button></form>
                  </div>
                ))}
                <form action={addPlan} className="row"><input type="hidden" name="horizon" value={h} /><input name="text" placeholder="+" style={{ flex: 1 }} /></form>
              </div>
            ))}
          </div>
        </section>

        <section className="card stack">
          <h2>أفكار قدامك</h2>
          {b.sparks.length === 0 && <div className="muted">سجّل أكتر وهتطلع.</div>}
          {b.sparks.map((x, i) => (
            <div key={i} className="spk">
              <div className="row between" style={{ gap: 8 }}>
                {x.href ? <Link href={x.href} style={{ flex: 1 }}>{x.text}</Link> : <span style={{ flex: 1 }}>{x.text}</span>}
                <Feedback kind={x.kind} />
              </div>
              <div className="row between"><span className="muted s2">{x.why}</span><form action={saveSpark}><input type="hidden" name="text" value={x.text} /><button className="sm ghost">احفظ</button></form></div>
            </div>
          ))}
          <Think />
        </section>

        <section className="card stack">
          <div className="row between"><h2>الأقسام</h2><Link href="/members?v=depts" className="muted s2">تفاصيل ←</Link></div>
          {b.depts.map(d => (
            <div key={d.id} className="drow">
              <div className="row between">
                <b>{d.name} <span className="muted s2">{d.size}</span></b>
                <span className="row" style={{ gap: 4 }}>{d.verdicts.filter(v => v.key !== 'ok').map(v => <span key={v.key} className={`pill ${v.level === 'need' ? 'need' : v.level === 'ready' ? 'ready' : ''}`} title={v.why}>{v.label}</span>)}</span>
              </div>
              <div className="wbars">{d.weeks.map((w, i) => <i key={i} className={w < 0 ? 'n' : w > 0 ? 'p' : ''} style={{ height: 4 + Math.min(18, Math.abs(w) * 4) }} />)}</div>
            </div>
          ))}
        </section>

        <section className="card stack">
          <h2>أفكاري</h2>
          {b.notes.length === 0 && <div className="muted">فاضي</div>}
          {b.notes.slice(0, 15).map((n: any) => (
            <div key={n.id} className="nrow">
              <div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>
              <div className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  <span className="muted s2">{ago(n.created_at.slice(0, 10))}</span>
                  {n.links.members.map((m: any) => <Link key={m.id} href={`/members/${m.id}`} className="pill">{m.name}</Link>)}
                  {n.links.depts.map((d: any) => <span key={d.id} className="pill">{d.name}</span>)}
                </span>
                <span className="row" style={{ gap: 2 }}>
                  <form action={noteTo}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="to" value="plan" /><button className="sm ghost" title="للخطة">→ خطة</button></form>
                  <form action={noteTo}><input type="hidden" name="id" value={n.id} /><input type="hidden" name="to" value="idea" /><button className="sm ghost" title="فكرة">→ فكرة</button></form>
                  <ToVault id={n.id} cats={cats} />
                  <form action={deleteNote}><input type="hidden" name="id" value={n.id} /><button className="sm ghost danger">×</button></form>
                </span>
              </div>
            </div>
          ))}
        </section>

        {(b.ideas.length > 0 || dueRem.length > 0) && (
          <section className="card stack">
            {dueRem.length > 0 && <><h2>فكّرني</h2>
              {dueRem.map((r: any) => <div key={r.id} className="row between"><span>{r.text} <span className="muted s2">{r.due_on ? fmt(r.due_on) : ''}</span></span><form action={doneReminder}><input type="hidden" name="id" value={r.id} /><button className="sm">✓</button></form></div>)}</>}
            {b.ideas.length > 0 && <><h2>أفكار مستنية</h2>
              {b.ideas.slice(0, 10).map((i: any) => (
                <div key={i.id} className="row between" style={{ gap: 6 }}>
                  <span style={{ flex: 1 }}>{i.text}</span>
                  <form action={setIdea}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="status" value="project" /><button className="sm ghost">→ مشروع</button></form>
                  <form action={setIdea}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="status" value="dropped" /><button className="sm ghost danger">×</button></form>
                </div>
              ))}</>}
          </section>
        )}
      </div>
      <details className="card set" id="recruit" style={{ marginTop: 14 }}>
        <summary><h2>التجنيد</h2></summary>
        <Candidates />
      </details>
      <div style={{ marginTop: 16 }}><Link href="/vault"><button className="ghost">🔒 الخزنة</button></Link></div>
    </main>
  );
}

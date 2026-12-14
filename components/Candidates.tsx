import Link from 'next/link';
import { db, rows } from '@/lib/db';
import { settings, list } from '@/lib/engines';
import { deptHealth } from '@/lib/depts';
import { addCandidate, addTest, setStage, decideCandidate } from '@/app/actions';

export default async function Candidates() {
  const [S, cands, depts, tests, skills, ms] = await Promise.all([
    settings(),
    rows(db().from('members').select('id,name,custom,department_id,departments(name),created_at').eq('status', 'candidate').order('created_at')),
    deptHealth(),
    rows(db().from('entries').select('member_id,kind,value,text,occurred_on').in('kind', ['test', 'interview']).order('occurred_on')),
    rows(db().from('skills').select('id,name')),
    rows(db().from('member_skills').select('skill_id,mastery')),
  ]);
  const stages = list(S.stages);
  const gaps = skills.filter(s => !ms.some(x => x.skill_id === s.id && x.mastery >= 0.6)).map(s => s.name);
  const need = depts.filter(d => d.verdicts.some(v => v.key === 'more')).map(d => d.name);
  // درجة التوافق: متوسط الاختبارات 50% + يسد نقص مهارة 30% + قسمه محتاج ناس 20%
  const scored = cands.map(c => {
    const ts = tests.filter(t => t.member_id === c.id);
    const avg = ts.length ? ts.reduce((a, t) => a + Number(t.value || 0), 0) / ts.length : null;
    const sk = String(c.custom?.skills ?? '');
    const fills = gaps.filter(g => sk.includes(g));
    const dneed = need.includes(c.departments?.name);
    const fit = Math.round((avg == null ? 5 : avg) * 5 + Math.min(fills.length, 2) * 15 + (dneed ? 20 : 0));
    return { c, ts, avg, fills, dneed, fit, stage: c.custom?.stage || stages[0] };
  }).sort((a, b) => b.fit - a.fit);

  return (
    <div className="stack">
      {(gaps.length > 0 || need.length > 0) && <div className="card row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <b className="s2">محتاجين:</b>
        {need.map(d => <span key={d} className="pill need">{d}</span>)}
        {gaps.slice(0, 10).map(g => <span key={g} className="pill">{g}</span>)}
      </div>}

      <div className="kanban">
        {stages.map(st => (
          <div key={st} className="kcol">
            <div className="muted s2">{st} · {scored.filter(x => x.stage === st).length}</div>
            {scored.filter(x => x.stage === st).map(({ c, ts, avg, fills, dneed, fit }) => (
              <div key={c.id} className="card cand">
                <div className="row between"><Link href={`/members/${c.id}`}><b>{c.name}</b></Link><span className={`fit ${fit >= 60 ? 'good' : fit < 35 ? 'bad' : ''}`}>{fit}</span></div>
                <div className="muted s2">{c.departments?.name ?? 'من غير قسم'}{avg != null && ` · متوسط ${avg.toFixed(1)}/10`}</div>
                <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  {dneed && <span className="pill ready">قسمه محتاج</span>}
                  {fills.map(f => <span key={f} className="pill ready">يسد {f}</span>)}
                </div>
                {ts.length > 0 && <div className="list s2">{ts.map((t, i) => <div key={i} className="row between"><span>{t.kind === 'interview' ? 'مقابلة' : 'اختبار'} {t.text}</span><b>{t.value}</b></div>)}</div>}
                <details>
                  <summary className="s2 muted">+ اختبار</summary>
                  <form action={addTest} className="row" style={{ gap: 4, marginTop: 6 }}>
                    <input type="hidden" name="member_id" value={c.id} />
                    <select name="kind"><option value="test">اختبار</option><option value="interview">مقابلة</option></select>
                    <input name="text" placeholder="في إيه" style={{ flex: 1, minWidth: 70 }} />
                    <input name="score" type="number" min={0} max={10} placeholder="/10" style={{ width: 56 }} required />
                    <button className="sm primary">✓</button>
                  </form>
                </details>
                <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                  <form action={setStage} className="row" style={{ gap: 4 }}><input type="hidden" name="id" value={c.id} />
                    <select name="stage" defaultValue={c.custom?.stage || stages[0]}>{stages.map(x => <option key={x}>{x}</option>)}</select><button className="sm">نقل</button></form>
                  <form action={decideCandidate}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="d" value="yes" /><button className="sm primary">قبول</button></form>
                  <form action={decideCandidate}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="d" value="no" /><button className="sm ghost danger">رفض</button></form>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <form action={addCandidate} className="card stack">
        <h2>مرشح جديد</h2>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <input name="name" placeholder="الاسم" required style={{ flex: 1, minWidth: 140 }} />
          <select name="department_id"><option value="">القسم</option>{depts.map(d => <option key={d.id} value={d.id}>{d.name}{need.includes(d.name) ? ' ●' : ''}</option>)}</select>
          <select name="stage">{stages.map(x => <option key={x}>{x}</option>)}</select>
        </div>
        <input name="skills" placeholder="مهاراته (بفواصل)" list="gapsl" />
        <datalist id="gapsl">{gaps.map(g => <option key={g} value={g} />)}</datalist>
        <input name="source" placeholder="جه منين؟" />
        <button className="primary">ضيف</button>
      </form>
    </div>
  );
}

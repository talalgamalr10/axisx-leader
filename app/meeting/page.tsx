import Link from 'next/link';
import { configured, db, rows, getKV } from '@/lib/db';
import { radar } from '@/lib/engines';
import { pipeline } from '@/lib/pipeline';
import { deptHealth } from '@/lib/depts';
import { todayISO } from '@/lib/dates';
import Setup from '@/components/Setup';
import Meeting from '@/components/Meeting';
import Lanes from '@/components/Lanes';
import Attendance from '@/components/Attendance';
import Clock from '@/components/Clock';
import { meetingStart, meetingEnd, addDecision, delDecision, meetingNotes, sendSummary } from '../actions';

export const dynamic = 'force-dynamic';
const STEPS = [['before', '١ قبل'], ['live', '٢ أثناء'], ['after', '٣ بعد']] as const;

export default async function MeetingPage({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  if (!configured()) return <Setup />;
  const live = await getKV<any>('meeting_live', { started: null, decisions: [], notes: '' });
  const step = (await searchParams).s ?? (live.started && !live.ended && live.day === todayISO() ? 'live' : 'before');
  const today = todayISO();

  const head = (
    <div className="row between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
      <h1 style={{ margin: 0 }}>الاجتماع</h1>
      <div className="tabs steps">{STEPS.map(([k, l]) => <Link key={k} href={`/meeting?s=${k}`} className={step === k ? 'on' : ''}>{l}</Link>)}</div>
    </div>
  );

  if (step === 'live') {
    const P = await pipeline();
    const on = live.started && !live.ended && live.day === today;
    return (
      <main className="wrap">
        {head}
        <section className="card livebar">
          {on ? <><Clock since={live.started} /><Link href="/present" target="_blank"><button className="sm">🖥 اعرض</button></Link><form action={meetingEnd}><button className="primary">خلّص الاجتماع</button></form></>
              : <form action={meetingStart}><button className="primary">▶ ابدأ الاجتماع</button></form>}
        </section>
        <section className="card ovf"><h2>التاسكات</h2><Lanes lanes={P.lanes} projects={P.projects} /></section>
        <div className="grid g2" style={{ alignItems: 'start' }}>
          <section className="card stack">
            <h2>قرارات</h2>
            {live.decisions.map((d: any) => <div key={d.id} className="row between"><span>• {d.text}</span><form action={delDecision}><input type="hidden" name="id" value={d.id} /><button className="sm ghost danger">×</button></form></div>)}
            <form action={addDecision} className="row"><input name="text" placeholder="قرار…" required style={{ flex: 1 }} /><button className="sm primary">+</button></form>
          </section>
          <section className="card stack">
            <h2>ملاحظات</h2>
            <form action={meetingNotes} className="stack"><textarea name="notes" defaultValue={live.notes} rows={5} className="s" /><button className="sm">احفظ</button></form>
          </section>
        </div>
        <section className="card"><h2>الحضور</h2><Attendance day={today} type="meeting" /></section>
      </main>
    );
  }

  if (step === 'after') {
    const day = live.day ?? today;
    const [P, att, doneT, newT] = await Promise.all([
      pipeline(),
      rows(db().from('entries').select('member_id,kind').eq('occurred_on', day).like('kind', 'meeting_%')),
      rows(db().from('tasks').select('title,owner_id').eq('status', 'done').gte('done_at', day)),
      rows(db().from('tasks').select('title,owner_id').gte('created_at', day)),
    ]);
    const nm = (id: string) => P.lanes.find(l => l.m.id === id)?.m.name ?? '';
    const by = (k: string) => att.filter(a => a.kind === `meeting_${k}`).map(a => nm(a.member_id));
    const mins = live.started && live.ended ? Math.round((live.ended - live.started) / 60000) : null;
    const lines = [
      `ملخص اجتماع ${day}${mins ? ` (${mins} دقيقة)` : ''}`,
      by('present').length + by('remote').length ? `حضر: ${[...by('present'), ...by('remote').map(x => x + ' (أونلاين)')].join('، ')}` : '',
      by('absent').length ? `غاب: ${by('absent').join('، ')}` : '',
      live.decisions.length ? `\nالقرارات:\n${live.decisions.map((d: any) => `• ${d.text}`).join('\n')}` : '',
      doneT.length ? `\nخلص:\n${doneT.map(t => `• ${t.title} (${nm(t.owner_id)})`).join('\n')}` : '',
      newT.length ? `\nتاسكات جديدة:\n${newT.map(t => `• ${t.title}${t.owner_id ? ` ← ${nm(t.owner_id)}` : ''}`).join('\n')}` : '',
      `\nجاهز بالتاسك والجاي: ${P.readyN}/${P.total}`,
      live.notes ? `\nملاحظات:\n${live.notes}` : '',
    ].filter(Boolean).join('\n');
    const missing = P.lanes.filter(l => !l.ready);
    return (
      <main className="wrap">
        {head}
        <div className="grid g2" style={{ alignItems: 'start' }}>
          <section className="card stack">
            <h2>الملخص</h2>
            <pre className="summary">{lines}</pre>
            <form action={sendSummary}><input type="hidden" name="text" value={lines} /><button className="primary">ابعته على تليجرام</button></form>
          </section>
          <section className="card stack">
            <h2>لسه محتاج يتجهز <span className="muted s2">{missing.length}</span></h2>
            {missing.length === 0 && <div className="good">كل واحد معاه تاسك والجاي ✓</div>}
            {missing.map(l => <Link key={l.m.id} href={`/members/${l.m.id}`} className="row between"><span>{l.m.name}</span><span className="muted s2">{!l.current ? 'من غير تاسك' : 'محتاج الجاي'}</span></Link>)}
          </section>
        </div>
      </main>
    );
  }

  // قبل: الجدول بيتبني لوحده + غرفة التفكير
  const [prep, { items }, ideas, P, depts] = await Promise.all([
    getKV('prep', null), radar(),
    rows(db().from('ideas').select('text').eq('status', 'growing').limit(5)),
    pipeline(), deptHealth(),
  ]);
  const suggestions = [
    ...P.lanes.filter(l => l.late).map(l => ({ title: `${l.m.name}: ${l.current!.title} متأخرة`, why: 'التاسكات' })),
    ...depts.flatMap(d => d.verdicts.filter(v => v.level === 'need').map(v => ({ title: `${d.name}: ${v.label}`, why: v.why }))),
    ...items.filter(i => ['project_stuck', 'bus_factor', 'task_no_owner'].includes(i.kind)).map(i => ({ title: i.title, why: i.why })),
    ...ideas.map(i => ({ title: i.text.slice(0, 80), why: 'فكرة بتكبر' })),
  ].slice(0, 10);
  const empty = P.lanes.filter(l => !l.current).length, noNext = P.lanes.filter(l => l.current && !l.next).length, late = P.lanes.filter(l => l.late).length;
  return (
    <main className="wrap">
      {head}
      <section className="card agenda">
        <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="chips">
            <span className="chip ok"><b>{P.readyN}/{P.total}</b>جاهز بالتاسك والجاي</span>
            {empty > 0 && <span className="chip need"><b>{empty}</b>من غير تاسك</span>}
            {noNext > 0 && <span className="chip ready"><b>{noNext}</b>محتاج الجاي</span>}
            {late > 0 && <span className="chip need"><b>{late}</b>متأخر</span>}
          </div>
          <div className="row" style={{ gap: 6 }}>
            <Link href="/?f=next"><button className="sm">جهّز التاسكات ←</button></Link>
            <form action={meetingStart}><button className="primary">▶ ابدأ</button></form>
          </div>
        </div>
      </section>
      <Meeting initial={prep as any} suggestions={suggestions} />
    </main>
  );
}

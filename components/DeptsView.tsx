import Link from 'next/link';
import { deptHealth } from '@/lib/depts';
import { Avatar } from './Viz';

export default async function DeptsView() {
  const depts = await deptHealth();
  return (
    <div className="grid g2">
      {depts.map((d, n) => (
        <section key={d.id} className="card stack" style={{ '--i': n } as any}>
          <div className="row between"><h2 style={{ margin: 0 }}>{d.name}</h2><span className="muted">{d.size} عضو</span></div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {d.verdicts.map(v => <span key={v.key} className={`pill ${v.level === 'need' ? 'need' : v.level === 'ready' ? 'ready' : ''}`}>{v.label}</span>)}
          </div>
          {d.verdicts.filter(v => v.why).map(v => <div key={v.key} className="muted s2">{v.label}: {v.why}</div>)}
          <div className="dstats">
            <div><b>{d.load.toFixed(1)}</b><span>مهمة/عضو</span></div>
            <div><b className={d.overdue ? 'bad' : ''}>{d.overdue}</b><span>متأخر</span></div>
            <div><b>{d.attendance == null ? '—' : Math.round(d.attendance * 100) + '%'}</b><span>حضور</span></div>
            <div><b className={d.momentum > 0 ? 'good' : d.momentum < 0 ? 'bad' : ''}>{d.momentum > 0 ? '+' : ''}{d.momentum}</b><span>زخم</span></div>
          </div>
          <div className="wbars big">{d.weeks.map((w, i) => <i key={i} className={w < 0 ? 'n' : w > 0 ? 'p' : ''} style={{ height: 4 + Math.min(30, Math.abs(w) * 5) }} title={`${w}`} />)}</div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {d.members.sort((a, b) => b.priority - a.priority).map(m => (
              <Link key={m.id} href={`/members/${m.id}`} title={m.name} className="row" style={{ gap: 4 }}><Avatar name={m.name} status={m.status} size={30} />{d.leader?.id === m.id && <span className="s2">★</span>}</Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

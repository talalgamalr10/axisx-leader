import Link from 'next/link';
import { teamAnalysis } from '@/lib/team';
import { radar } from '@/lib/engines';

const pct = (v: number) => `${Math.round(v * 100)}%`;

export default async function TeamView() {
  const [t, { states }] = await Promise.all([teamAnalysis(), radar()]);
  const heat = (v: number | null) => v == null ? 'transparent' : `rgba(59,130,246,${0.12 + v * 0.8})`;
  const leadersNow = t.leaders.filter(l => l.leads.length || l.role.includes('قائد'));
  const candidates = t.leaders.filter(l => !leadersNow.includes(l)).slice(0, 5);
  const teamState = (ids: string[]) => { const s = states.filter(x => ids.includes(x.name)); return s.length ? `${s.filter(x => x.status === 'need').length} محتاجين انتباه من ${s.length}` : 'مفيش فريق مربوط'; };

  return (
    <div>

      <div className="grid g3" style={{ marginBottom: 18 }}>
        <div className="card need"><div className="muted">مهارات ناقصة</div><b style={{ fontSize: 30 }}>{t.gaps.length}</b><div className="muted">{t.gaps.join('، ') || 'مفيش'}</div></div>
        <div className="card info"><div className="muted">واقفة على شخص واحد</div><b style={{ fontSize: 30 }}>{t.singles.length}</b><div className="muted">{t.singles.join('، ') || 'مفيش'}</div></div>
        <div className="card"><div className="muted">معزولين</div><b style={{ fontSize: 30 }}>{t.isolated.length}</b><div className="muted">{t.isolated.join('، ') || 'مفيش'}</div></div>
      </div>

      <div className="card stack" style={{ marginBottom: 18 }}>
        <h2>التجنيد الجاي</h2>
        {t.gaps.length + t.singles.length === 0 ? <p className="muted">مفيش نقص ظاهر</p> : (
          <ul>
            {t.gaps.map(g => <li key={g}><b>{g}</b>: محدش في الفريق متقنها</li>)}
            {t.matrix.filter(x => x.single).map(x => <li key={x.skill.id}><b>{x.skill.name}</b>: لو {x.strong[0]} غاب محدش يكمل. جنّد أو درّب حد</li>)}
          </ul>
        )}
      </div>

      <div className="card" style={{ marginBottom: 18, overflowX: 'auto' }}>
        <h2>خريطة المهارات</h2>
        {t.matrix.length === 0 ? <p className="muted">لسه مفيش مهارات</p> : (
          <table style={{ borderCollapse: 'collapse', fontSize: 13, minWidth: '100%' }}>
            <thead><tr><th></th>{t.members.map(m => <th key={m.id} style={{ padding: 6, writingMode: 'vertical-rl', fontWeight: 400, color: 'var(--mute)' }}><Link href={`/members/${m.id}`}>{m.name}</Link></th>)}</tr></thead>
            <tbody>{t.matrix.map(x => (
              <tr key={x.skill.id}>
                <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }} className={x.gap ? 'bad' : x.single ? 'warn' : ''}>{x.skill.name}</td>
                {x.row.map((v, i) => <td key={i} title={v == null ? '' : pct(v)} style={{ background: heat(v), border: '1px solid var(--line)', textAlign: 'center', minWidth: 30 }}>{v == null ? '' : Math.round(v * 10)}</td>)}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <div className="grid g2" style={{ marginBottom: 18 }}>
        <div className="card">
          <h2>مين بيساعد مين</h2>
          {t.pairs.length === 0 && <p className="muted">لسه</p>}
          <div className="list">{t.pairs.map((p, i) => <div key={i} className="row between"><span>{p.from} ← {p.to}</span><span className="pill">{p.n}</span></div>)}</div>
        </div>
        <div className="card">
          <h2>الليدرز</h2>
          {leadersNow.length === 0 && <p className="muted">لسه</p>}
          <div className="list">{leadersNow.map(l => (
            <div key={l.id}>
              <div className="row between"><Link href={`/members/${l.id}`}><b>{l.name}</b></Link><span className="muted">{l.dept}</span></div>
              <div className="muted">فريقه: {l.leads.join('، ') || '—'} · {teamState(l.leads)}</div>
              <Dims d={l.dims} />
              <div className="conf">ثقة {pct(l.confidence)}</div>
            </div>
          ))}</div>
        </div>
      </div>

      <div className="card">
        <h2>مرشحين للقيادة</h2>
        <div className="grid g2">{candidates.map((l, n) => (
          <div key={l.id} className="card" style={{ '--i': n } as any}>
            <div className="row between"><Link href={`/members/${l.id}`}><b>{l.name}</b></Link><span className="pill ready">{pct(l.score)}</span></div>
            <div className="muted">{l.dept} · {l.role}</div>
            <Dims d={l.dims} />
            <div className="conf">ثقة {pct(l.confidence)}{l.confidence < 0.4 ? ' · بيانات قليلة، متاخدش قرار بيها لوحدها' : ''}</div>
          </div>
        ))}</div>
      </div>
    </div>
  );
}

function Dims({ d }: { d: Record<string, number> }) {
  return (
    <div style={{ margin: '8px 0' }}>
      {Object.entries(d).map(([k, v]) => (
        <div key={k} className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <span className="muted" style={{ width: 80, fontSize: 12 }}>{k}</span>
          <div className="bar" style={{ flex: 1 }}><i style={{ width: pct(v) }} /></div>
        </div>
      ))}
    </div>
  );
}

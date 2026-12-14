'use client';
// شاشة البروجكتر: بتقرا حالة العرض كل ثانية ونص. مفيهاش أي بيانات خاصة
import { useEffect, useState } from 'react';
import type { PresentState } from '@/lib/prep';

export default function Present() {
  const [st, setSt] = useState<PresentState | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const load = () => fetch('/api/kv?key=present', { cache: 'no-store' }).then(r => r.json()).then(setSt).catch(() => {});
    load();
    const a = setInterval(load, 1500), b = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearInterval(a); clearInterval(b); };
  }, []);
  const full = () => document.documentElement.requestFullscreen?.().catch(() => {});
  const mode = st?.mode ?? 'logo';
  const item = st?.items?.[st.index];
  const left = item && st?.startedAt ? item.mins * 60 - Math.round((now - st.startedAt) / 1000) : null;
  const clock = (s: number) => `${s < 0 ? '-' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;

  return (
    <div className="present" onDoubleClick={full} title="دبل كليك = شاشة كاملة">
      <div className="slash" />
      <div className="brand">AXIS <span style={{ color: 'var(--blue2)' }}>X</span></div>

      {mode === 'logo' && <img src="/logo.png" alt="AXIS X" style={{ width: '45vw', maxWidth: 700, animation: 'rise .8s both' }} />}

      {mode === 'agenda' && (
        <>
          {st?.goal && <div className="big" key={st.goal}>{st.goal}</div>}
          <div className="mid" style={{ textAlign: 'right' }}>
            {st?.items.map((x, i) => <div key={i} style={{ margin: '1vw 0' }}><span style={{ color: 'var(--blue2)' }}>{i + 1}.</span> {x.title} <span style={{ color: '#64748b', fontSize: '1.4vw' }}>{x.mins} د</span></div>)}
          </div>
        </>
      )}

      {mode === 'point' && item && (
        <>
          <div className="mid" style={{ color: 'var(--blue2)', marginTop: 0 }}>{st!.index + 1} / {st!.items.length}</div>
          <div className="big" key={item.title}>{item.title}</div>
          {item.action && <div className="mid">المطلوب: {item.action}</div>}
          {left != null && <div className="clock" style={{ color: left < 0 ? 'var(--bad)' : left < 60 ? 'var(--warn)' : undefined }}>{clock(left)}</div>}
        </>
      )}

      {mode === 'close' && (
        <>
          <div className="mid" style={{ color: 'var(--blue2)' }}>الختام</div>
          <div className="big" key="close">{st?.close || 'شكرًا'}</div>
        </>
      )}

      {mode === 'text' && <div className="big" key={st?.text}>{st?.text}</div>}

      {st?.items?.length ? <div className="foot">{st.items.map((_, i) => <i key={i} className={mode === 'point' && i === st.index ? 'on' : ''} />)}</div> : null}
    </div>
  );
}

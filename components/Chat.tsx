'use client';
// كلّم المساعد: شات بذاكرة. الأسئلة بيجاوبها، وأي تسجيل بيعرضه عليك الأول
import { useEffect, useRef, useState, useTransition } from 'react';
import { chatAction, chatConfirm, chatCancel, chatRevise, chatClear } from '@/app/actions';

export default function Chat({ initial, compact, onClose }: { initial: any[]; compact?: boolean; onClose?: () => void }) {
  const [log, setLog] = useState<any[]>(initial);
  const [text, setText] = useState('');
  const [fixing, setFixing] = useState<string | null>(null);
  const [fix, setFix] = useState('');
  const [err, setErr] = useState('');
  const [busy, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [log, busy]);

  const run = (fn: () => Promise<any>) => start(async () => { const r = await fn(); if (r?.error) setErr(r.error); else { setErr(''); if (r?.log) setLog(r.log); } });
  const send = () => { const t = text.trim(); if (!t) return; setText(''); setLog(l => [...l, { role: 'user', text: t }]); run(() => chatAction(t)); };

  return (
    <div className={`chat ${compact ? 'compact' : ''}`}>
      <div className="row between">{compact ? <b>كلّمه</b> : <h1>كلّم المساعد</h1>}<span className="row" style={{ gap: 4 }}>{onClose && <button className="sm ghost" onClick={onClose}>قفل</button>}<button className="sm ghost" onClick={() => { if (confirm('تمسح المحادثة؟ (اللي اتسجل مش هيتمسح)')) { chatClear(); setLog([]); } }}>جديدة</button></span></div>

      <div className="msgs">
        {log.length === 0 && (
          <div className="empty stack">
            <div>جرّب:</div>
            {['مين محتاج انتباهي النهارده؟', 'إيه أكتر مهارة ناقصة في الفريق؟', 'حسام سلّم التوصيلة بدري وشرحها لمها', 'حضّرلي كلام أقوله لمها عن التأخير'].map(x => <button key={x} className="sm" onClick={() => setText(x)}>{x}</button>)}
          </div>
        )}
        {log.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            {m.text && <div style={{ whiteSpace: 'pre-wrap' }}>{m.text}</div>}
            {m.preview && (
              <div className="stack">
                {m.preview.understood && <div><b>فهمت:</b> {m.preview.understood}</div>}
                {m.preview.plan?.length > 0 && <div>{m.preview.id && <div className="muted">هسجلها كده:</div>}{m.preview.plan.map((l: string, j: number) => <div key={j}>• {l}</div>)}</div>}
                {m.preview.doubts?.length > 0 && <div className="warn">{m.preview.doubts.map((d: string, j: number) => <div key={j}>? {d}</div>)}</div>}
                {m.preview.tips?.length > 0 && <div className="warn">ملحوظة: {m.preview.tips.join(' · ')}</div>}
                {m.preview.answers?.map((a: string, j: number) => <div key={j} style={{ whiteSpace: 'pre-wrap' }}>{a}</div>)}
                {m.preview.id && fixing !== m.preview.id && (
                  <div className="row">
                    <button className="sm primary" disabled={busy} onClick={() => run(() => chatConfirm(m.preview.id))}>✓ سجّل</button>
                    <button className="sm" disabled={busy} onClick={() => { setFixing(m.preview.id); setFix(''); }}>✎ صحّح</button>
                    <button className="sm ghost danger" disabled={busy} onClick={() => run(() => chatCancel(m.preview.id))}>✕ إلغاء</button>
                  </div>
                )}
                {fixing === m.preview.id && (
                  <div className="row">
                    <input autoFocus value={fix} onChange={e => setFix(e.target.value)} placeholder="قولي الصح إيه" style={{ flex: 1 }} onKeyDown={e => { if (e.key === 'Enter' && fix.trim()) { setFixing(null); run(() => chatRevise(m.preview.id, fix)); } }} />
                    <button className="sm primary" onClick={() => { if (fix.trim()) { setFixing(null); run(() => chatRevise(m.preview.id, fix)); } }}>افهمها تاني</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="msg assistant muted">بقرا الإرشاد وبفكر…</div>}
        {err && <div className="bad">{err}</div>}
        <div ref={end} />
      </div>

      <div className="composer row">
        <textarea autoFocus={compact} value={text} onChange={e => setText(e.target.value)} placeholder="اكتب… (Enter للإرسال، Shift+Enter لسطر جديد)" rows={2} style={{ flex: 1, minHeight: 48 }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent as any).isComposing) { e.preventDefault(); send(); } }} />
        <button className="primary" disabled={busy || !text.trim()} onClick={send}>ابعت</button>
      </div>
    </div>
  );
}

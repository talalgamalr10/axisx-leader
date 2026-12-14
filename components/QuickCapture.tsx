'use client';
import { useState, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { captureAction, confirmDraftAction, reviseDraftAction, cancelDraftAction } from '@/app/actions';

// بيفهم الأول، يعرض فهمه وهيسجل إزاي، ومش بيحفظ غير لما توافق
export default function QuickCapture() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [fix, setFix] = useState('');
  const [fixing, setFixing] = useState(false);
  const [res, setRes] = useState<any>(null);
  const [done, setDone] = useState<any>(null);
  const [busy, start] = useTransition();
  const path = usePathname();

  const go = () => start(async () => { if (!text.trim()) return; setDone(null); setRes(await captureAction(text)); setText(''); });
  const ok = () => start(async () => { setDone(await confirmDraftAction(res.id)); setRes(null); });
  const cancel = () => start(async () => { setDone({ lines: [await cancelDraftAction(res.id)] }); setRes(null); });
  const revise = () => start(async () => { if (!fix.trim()) return; setRes(await reviseDraftAction(res.id, fix)); setFix(''); setFixing(false); });

  if (path === '/chat') return null;
  return (
    <>
      <button className="fab" onClick={() => { setOpen(o => !o); setRes(null); setDone(null); }} aria-label="سجّل حاجة">+</button>
      {open && (
        <div className="sheet">
          <div className="in stack">
            <div className="row between"><h3>سجّل أي حاجة</h3><button className="ghost sm" onClick={() => setOpen(false)}>قفل</button></div>
            {!res?.id && (
              <>
                <textarea autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="حسام سلّم التوصيلة بدري وشرحها لمها · فكرة: مسابقة داخلية · فكرني الخميس أكلم الراعي"
                  onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(); }} />
                <div className="row between">
                  <span className="muted">Ctrl + Enter · مش هيتسجل غير لما توافق</span>
                  <button className="primary" disabled={busy} onClick={go}>{busy ? 'بقرا الإرشاد وبفهم…' : 'افهمها'}</button>
                </div>
              </>
            )}

            {res && (
              <div className="card stack">
                {res.error && <div className="bad">{res.error}</div>}
                {res.understood && <div><b>فهمت:</b> {res.understood}</div>}
                {res.plan?.length > 0 && (
                  <div>
                    {res.id && <div className="muted">هسجلها كده:</div>}
                    {res.plan.map((l: string, i: number) => <div key={i}>• {l}</div>)}
                  </div>
                )}
                {res.doubts?.length > 0 && <div className="warn">{res.doubts.map((d: string, i: number) => <div key={i}>? {d}</div>)}</div>}
                {res.tips?.length > 0 && <div className="warn">ملحوظة: {res.tips.join(' · ')}</div>}
                {res.answers?.map((a: string, i: number) => <p key={i}>{a}</p>)}
                {res.checked && <span className="pill">اتراجعت على الإرشاد ✓</span>}
                {res.id && !fixing && (
                  <div className="row">
                    <button className="primary" disabled={busy} onClick={ok}>✓ سجّل</button>
                    <button className="ghost" disabled={busy} onClick={() => setFixing(true)}>✎ صحّح</button>
                    <button className="ghost danger" disabled={busy} onClick={cancel}>✕ إلغاء</button>
                  </div>
                )}
                {fixing && (
                  <div className="stack">
                    <textarea autoFocus value={fix} onChange={e => setFix(e.target.value)} placeholder="مثلًا: محمد اللي أقصده محمد أشرف، ودي مهمة مش ملاحظة" />
                    <div className="row">
                      <button className="primary" disabled={busy} onClick={revise}>{busy ? 'بفهمها تاني…' : 'افهمها تاني'}</button>
                      <button className="ghost" onClick={() => setFixing(false)}>رجوع</button>
                      <span className="muted">التصحيح بيتحفظ في الإرشاد</span>
                    </div>
                  </div>
                )}
                {!res.id && <button className="ghost sm" onClick={() => setRes(null)}>رسالة جديدة</button>}
              </div>
            )}

            {done && <div className="card">{done.error && <div className="bad">{done.error}</div>}{done.lines?.map((l: string, i: number) => <div key={i}>✓ {l}</div>)}</div>}
          </div>
        </div>
      )}
    </>
  );
}

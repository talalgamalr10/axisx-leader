'use client';
// زرار + في كل صفحة: نفس الشات بذاكرته. بيفهم ويعرض، ومش بيسجل غير لما توافق
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { chatLog } from '@/app/actions';
import Chat from './Chat';

export default function QuickCapture() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<any[] | null>(null);
  const path = usePathname();
  useEffect(() => { if (open) chatLog().then(setLog); else setLog(null); }, [open]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);
  if (path === '/chat' || path.startsWith('/present')) return null;
  return (
    <>
      {!open && <button className="fab" onClick={() => setOpen(true)} aria-label="كلّمه">+</button>}
      {open && (
        <div className="sheet chatsheet" onClick={() => setOpen(false)}>
          <div className="in" onClick={e => e.stopPropagation()}>
            {log ? <Chat initial={log} compact onClose={() => setOpen(false)} /> : <div className="muted">…</div>}
          </div>
        </div>
      )}
    </>
  );
}

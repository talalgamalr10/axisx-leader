'use client';
import { useActionState } from 'react';
import { brainThink, saveSpark } from '@/app/actions';

export default function Think() {
  const [st, act, busy] = useActionState(brainThink, null as any);
  return (
    <div className="stack">
      <form action={act} className="row">
        <input name="focus" placeholder="في إيه؟ (اختياري)" style={{ flex: 1 }} />
        <button className="primary" disabled={busy}>{busy ? '...' : 'فكّرلي'}</button>
      </form>
      {st?.error && <div className="bad">{st.error}</div>}
      {st?.ideas?.map((i: string, n: number) => (
        <div key={n} className="row between spk">
          <span style={{ flex: 1 }}>{i}</span>
          <form action={saveSpark}><input type="hidden" name="text" value={i} /><button className="sm">احفظ</button></form>
        </div>
      ))}
    </div>
  );
}

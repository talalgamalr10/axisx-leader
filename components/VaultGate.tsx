'use client';
import { useActionState } from 'react';
import { vaultUnlock } from '@/app/actions';

export default function VaultGate() {
  const [st, act, busy] = useActionState(vaultUnlock, null as any);
  return (
    <main className="wrap" style={{ maxWidth: 420 }}>
      <form action={act} className="hero stack" style={{ marginTop: 40 }}>
        <div style={{ fontSize: 40 }}>🔒</div>
        <h1>الخزنة مقفولة</h1>
        <input name="code" type="password" placeholder="رمز الخزنة" autoFocus required />
        <button className="primary" disabled={busy}>افتح</button>
        {st?.error && <div className="bad">{st.error}</div>}
      </form>
    </main>
  );
}

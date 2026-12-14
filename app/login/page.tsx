'use client';
import { useActionState } from 'react';
import { login } from '../actions';

export default function Login() {
  const [state, act, pending] = useActionState(login, null as any);
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <form action={act} className="card" style={{ width: 'min(380px,100%)', textAlign: 'center', padding: 28 }}>
        <img src="/logo.png" alt="AXIS X" style={{ width: 180, margin: '-20px auto 0', display: 'block' }} />
        <p className="muted">مساعد القيادة</p>
        <input name="password" type="password" placeholder="كلمة السر" autoFocus style={{ textAlign: 'center', marginTop: 10 }} />
        {state?.error && <p className="bad">{state.error}</p>}
        <button className="primary" style={{ width: '100%', marginTop: 12 }} disabled={pending}>{pending ? '…' : 'دخول'}</button>
      </form>
    </main>
  );
}

import { cookies } from 'next/headers';
import { configured, db, rows } from '@/lib/db';
import { checkToken } from '@/lib/session';
import { ago } from '@/lib/dates';
import Setup from '@/components/Setup';
import VaultGate from '@/components/VaultGate';
import { addVault, deleteVault, vaultLock } from '../actions';

export const dynamic = 'force-dynamic';

export default async function Vault() {
  if (!configured()) return <Setup />;
  const ok = await checkToken('vault', (await cookies()).get('ax_vault')?.value);
  if (!ok) return <VaultGate />;
  const items = await rows(db().from('vault').select('*').order('created_at', { ascending: false }));
  return (
    <main className="wrap">
      <div className="row between"><h1>الخزنة</h1><form action={vaultLock}><button className="sm">اقفل</button></form></div>
      <p className="sub">أسرار وخطط مستقبلية. مبتظهرش في العرض ولا في ملخص الصبح، وبتتقفل لوحدها بعد 12 ساعة.</p>
      <form action={addVault} className="card stack" style={{ marginBottom: 16 }}>
        <input name="title" placeholder="العنوان" required />
        <textarea name="body" placeholder="التفاصيل" rows={5} />
        <button className="primary">احفظ</button>
      </form>
      <div className="stack">
        {items.length === 0 && <div className="empty">فاضية.</div>}
        {items.map((v, n) => (
          <details key={v.id} className="card" style={{ '--i': n } as any}>
            <summary className="row between"><b className="s">{v.title}</b><span className="muted">{ago(v.created_at.slice(0, 10))}</span></summary>
            <div className="s" style={{ whiteSpace: 'pre-wrap', marginTop: 10 }}>{v.body}</div>
            <form action={deleteVault} style={{ marginTop: 10 }}><input type="hidden" name="id" value={v.id} /><button className="sm ghost danger">امسح</button></form>
          </details>
        ))}
      </div>
    </main>
  );
}

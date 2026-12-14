import Link from 'next/link';
import { cookies } from 'next/headers';
import { configured, db, rows, getKV } from '@/lib/db';
import { checkToken } from '@/lib/session';
import { settings, list } from '@/lib/engines';
import { ago } from '@/lib/dates';
import Setup from '@/components/Setup';
import VaultGate from '@/components/VaultGate';
import { addVault, editVault, deleteVault, vaultLock } from '../actions';

export const dynamic = 'force-dynamic';
const IMP = { 3: 'مهم جدًا', 2: 'مهم', 1: 'عادي' } as Record<number, string>;

export default async function Vault({ searchParams }: { searchParams: Promise<{ c?: string; i?: string; q?: string }> }) {
  if (!configured()) return <Setup />;
  const ok = await checkToken('vault', (await cookies()).get('ax_vault')?.value);
  if (!ok) return <VaultGate />;
  const sp = await searchParams;
  const [items, meta, S, depts] = await Promise.all([
    rows(db().from('vault').select('*').order('created_at', { ascending: false })),
    getKV<Record<string, { imp: number; cat: string }>>('vault_meta', {}),
    settings(),
    rows(db().from('departments').select('name').order('sort')),
  ]);
  const cats = [...new Set([...list(S.vaultCats), ...depts.map(d => d.name), ...Object.values(meta).map(m => m.cat)].filter(Boolean))];
  const all = items.map(v => ({ ...v, imp: meta[v.id]?.imp ?? 2, cat: meta[v.id]?.cat ?? 'عام' }));
  const count = (c: string) => all.filter(v => v.cat === c).length;
  const q = (sp.q ?? '').trim();
  const shown = all
    .filter(v => !sp.c || v.cat === sp.c)
    .filter(v => !sp.i || v.imp === Number(sp.i))
    .filter(v => !q || `${v.title} ${v.body}`.includes(q))
    .sort((a, b) => b.imp - a.imp || b.created_at.localeCompare(a.created_at));
  const href = (p: Record<string, string | undefined>) => '/vault?' + new URLSearchParams(Object.entries({ c: sp.c, i: sp.i, q: sp.q, ...p }).filter(([, v]) => v) as [string, string][]).toString();
  const CatSel = ({ v }: { v?: string }) => <select name="cat" defaultValue={v ?? sp.c ?? cats[0]}>{[...cats, 'عام'].filter((x, i, a) => a.indexOf(x) === i).map(c => <option key={c}>{c}</option>)}</select>;
  const ImpSel = ({ v = 2 }: { v?: number }) => <select name="imp" defaultValue={String(v)}>{[3, 2, 1].map(i => <option key={i} value={i}>{IMP[i]}</option>)}</select>;

  return (
    <main className="wrap">
      <div className="row between"><h1>🔒 الخزنة</h1><form action={vaultLock}><button className="sm">اقفل</button></form></div>

      <form action={addVault} className="card stack" style={{ marginBottom: 14 }}>
        <input name="title" placeholder="العنوان" />
        <textarea name="body" placeholder="اكتب" rows={3} required />
        <div className="row" style={{ gap: 8 }}><CatSel /><ImpSel /><button className="primary" style={{ marginInlineStart: 'auto' }}>احفظ</button></div>
      </form>

      <div className="chips" style={{ marginBottom: 8 }}>
        <Link href={href({ c: undefined })} className={`chip ${!sp.c ? 'on' : ''}`}>الكل {all.length}</Link>
        {cats.filter(count).map(c => <Link key={c} href={href({ c })} className={`chip ${sp.c === c ? 'on' : ''}`}>{c} {count(c)}</Link>)}
      </div>
      <div className="row" style={{ gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {[3, 2, 1].map(i => <Link key={i} href={href({ i: sp.i === String(i) ? undefined : String(i) })} className={`chip ${sp.i === String(i) ? 'on' : ''}`}>{'●'.repeat(i)} {IMP[i]}</Link>)}
        <form action="/vault" style={{ flex: 1, minWidth: 160 }}>{sp.c && <input type="hidden" name="c" value={sp.c} />}<input name="q" defaultValue={q} placeholder="دوّر" /></form>
      </div>

      <div className="stack">
        {shown.length === 0 && <div className="empty">فاضية.</div>}
        {shown.map((v, n) => (
          <details key={v.id} className={`card vcard i${v.imp}`} style={{ '--i': n } as any}>
            <summary className="row between">
              <b className="s">{v.title}</b>
              <span className="row muted" style={{ gap: 8, fontSize: 12 }}><span className="pill">{v.cat}</span><span className="vimp">{'●'.repeat(v.imp)}</span>{ago(v.created_at.slice(0, 10))}</span>
            </summary>
            <form action={editVault} className="stack" style={{ marginTop: 10 }}>
              <input type="hidden" name="id" value={v.id} />
              <input name="title" defaultValue={v.title} />
              <textarea name="body" defaultValue={v.body} rows={Math.min(12, Math.max(3, (v.body ?? '').split('\n').length + 1))} />
              <div className="row" style={{ gap: 8 }}><CatSel v={v.cat} /><ImpSel v={v.imp} /><button className="sm primary" style={{ marginInlineStart: 'auto' }}>احفظ</button><button className="sm ghost danger" formAction={deleteVault}>امسح</button></div>
            </form>
          </details>
        ))}
      </div>
    </main>
  );
}

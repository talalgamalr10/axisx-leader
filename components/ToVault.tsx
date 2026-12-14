import { noteToVault } from '@/app/actions';
// زرار 🔒: ينقل أي ملاحظة للخزنة بقسم وأهمية
export default function ToVault({ id, cats }: { id: string; cats: string[] }) {
  return (
    <details className="tovault">
      <summary className="sm ghost" title="للخزنة">🔒</summary>
      <form action={noteToVault} className="row" style={{ gap: 6 }}>
        <input type="hidden" name="id" value={id} />
        <select name="cat">{cats.map(c => <option key={c}>{c}</option>)}</select>
        <select name="imp" defaultValue="2"><option value="3">مهم جدًا</option><option value="2">مهم</option><option value="1">عادي</option></select>
        <button className="sm primary">انقل</button>
      </form>
    </details>
  );
}

'use client';
import { useActionState } from 'react';
import { draftNext, addMemberTask } from '@/app/actions';

// جهّزلي: Groq يقترح، وإنت تعدّل وتثبّت
export default function DraftNext({ memberId, projects }: { memberId: string; projects: { id: string; name: string }[] }) {
  const [st, act, busy] = useActionState(draftNext, null as any);
  return (
    <div className="stack" style={{ gap: 6 }}>
      <form action={act} className="row" style={{ gap: 4 }}>
        <input type="hidden" name="member_id" value={memberId} />
        <input name="hint" placeholder="عايز إيه؟ (اختياري)" style={{ flex: 1, minWidth: 90 }} />
        <button className="sm" disabled={busy}>{busy ? '…' : '✦ جهّزلي'}</button>
      </form>
      {st?.error && <div className="bad s2">{st.error}</div>}
      {st?.title && (
        <form action={addMemberTask} className="stack draft" style={{ gap: 4 }} key={st.title}>
          <input type="hidden" name="owner_id" value={memberId} />
          <input name="title" defaultValue={st.title} />
          {st.why && <div className="muted s2">{st.why}</div>}
          <div className="row" style={{ gap: 4 }}>
            <select name="project_id" defaultValue={st.project_id ?? ''}><option value="">مشروع</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <input type="date" name="due" style={{ width: 'auto' }} />
            <button className="sm primary">ثبّت</button>
          </div>
        </form>
      )}
    </div>
  );
}

'use client';
import { useState } from 'react';
import { coach } from '@/lib/kinds';

// مدرب الكلام وإنت بتكتب ملاحظة
export default function CoachArea(props: { name: string; placeholder?: string; defaultValue?: string }) {
  const [v, setV] = useState(props.defaultValue ?? '');
  const tips = coach(v);
  return (
    <div>
      <textarea name={props.name} value={v} onChange={e => setV(e.target.value)} placeholder={props.placeholder} className="s" />
      {tips.length > 0 && <div className="warn" style={{ fontSize: 13 }}>{tips.join(' · ')}</div>}
    </div>
  );
}

'use client';
import { useState, useTransition } from 'react';
import { prepMember } from '@/app/actions';

export default function PrepButton({ id }: { id: string }) {
  const [text, setText] = useState('');
  const [pending, start] = useTransition();
  return (
    <div>
      <button className="primary" disabled={pending} onClick={() => start(async () => setText(await prepMember(id)))}>{pending ? 'بجهّز…' : 'حضّرلي'}</button>
      {text && <div className="card s" style={{ marginTop: 10, whiteSpace: 'pre-wrap' }}>{text}</div>}
    </div>
  );
}

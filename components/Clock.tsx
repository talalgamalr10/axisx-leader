'use client';
import { useEffect, useState } from 'react';
export default function Clock({ since, target = 30 }: { since: number; target?: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const sec = Math.max(0, Math.floor((now - since) / 1000)), m = Math.floor(sec / 60);
  return <span className={`clock ${m >= target ? 'over' : ''}`}>{String(m).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</span>;
}

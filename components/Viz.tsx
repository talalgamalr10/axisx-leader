// رسومات خفيفة بـ SVG (بتترسم على السيرفر)
import Link from 'next/link';
import type { Dim, Node } from '@/lib/story';

const STATUS_COLOR: Record<string, string> = { need: '#ef4444', ready: '#22c55e', ok: '#3b82f6', new: '#64748b' };

export function Avatar({ name, status = 'ok', size = 44 }: { name: string; status?: string; size?: number }) {
  const ini = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('');
  return (
    <span className="av" style={{ width: size, height: size, fontSize: size * 0.38, boxShadow: `0 0 0 2px #000, 0 0 0 ${size > 60 ? 4 : 3}px ${STATUS_COLOR[status] ?? STATUS_COLOR.ok}` }}>{ini}</span>
  );
}

// الزخم: صافي كل أسبوع
export function Spark({ series, h = 70, marks = [] as number[] }: { series: number[]; h?: number; marks?: number[] }) {
  const w = 600, n = series.length, max = Math.max(2, ...series.map(Math.abs));
  const x = (i: number) => (i / (n - 1)) * w, y = (v: number) => h / 2 - (v / max) * (h / 2 - 6);
  const pts = series.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="spark" aria-hidden>
      <defs><linearGradient id="sg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#3b82f6" stopOpacity=".45" /><stop offset="1" stopColor="#3b82f6" stopOpacity="0" /></linearGradient></defs>
      <line x1="0" x2={w} y1={h / 2} y2={h / 2} stroke="#ffffff1a" strokeDasharray="4 6" />
      <polygon points={`0,${h / 2} ${pts} ${w},${h / 2}`} fill="url(#sg)" />
      <polyline points={pts} fill="none" stroke="#60a5fa" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {series.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={marks.includes(i) ? 5 : 2.5} fill={v > 0 ? '#22c55e' : v < 0 ? '#ef4444' : '#475569'} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

// البصمة: أبعاده (أزرق) قدام متوسط الفريق (رمادي)
export function Radar({ dims, size = 260 }: { dims: Dim[]; size?: number }) {
  const c = size / 2, r = c - 42, n = dims.length;
  const pt = (i: number, v: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [c + Math.cos(a) * r * v, c + Math.sin(a) * r * v]; };
  const poly = (k: 'me' | 'team') => dims.map((d, i) => pt(i, Math.max(0.04, d[k])).join(',')).join(' ');
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="radar" role="img" aria-label="بصمة التصرفات">
      {[0.25, 0.5, 0.75, 1].map(f => <polygon key={f} points={dims.map((_, i) => pt(i, f).join(',')).join(' ')} fill="none" stroke="#ffffff14" />)}
      {dims.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="#ffffff10" />; })}
      <polygon points={poly('team')} fill="#94a3b822" stroke="#94a3b8" strokeDasharray="3 4" />
      <polygon points={poly('me')} fill="#3b82f640" stroke="#60a5fa" strokeWidth="2" />
      {dims.map((d, i) => { const [x, y] = pt(i, 1.22); const up = d.me - d.team; return <text key={d.key} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize="12" fill={up > 0.15 ? '#86efac' : up < -0.15 ? '#fca5a5' : '#cbd5e1'}>{d.label}</text>; })}
    </svg>
  );
}

// علاقاته: هو في النص، واللي حواليه على دايرة، وسُمك الخط = كام مرة ساعد/اتساعد
export function Ego({ name, nodes, size = 300 }: { name: string; nodes: Node[]; size?: number }) {
  const c = size / 2, r = c - 46;
  if (!nodes.length) return <div className="empty">لسه مفيش علاقات متسجلة</div>;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="ego" role="img" aria-label="علاقاته">
      {nodes.map((n, i) => {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / nodes.length, x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
        const wgt = n.give + n.take, col = n.tie === 'leader' ? '#f59e0b' : n.give >= n.take && n.give > 0 ? '#22c55e' : n.take > 0 ? '#60a5fa' : '#334155';
        return (
          <g key={n.id}>
            <line x1={c} y1={c} x2={x} y2={y} stroke={col} strokeWidth={1 + Math.min(wgt, 6)} strokeOpacity=".7" strokeDasharray={wgt ? undefined : '3 5'} />
            <Link href={`/members/${n.id}`}>
              <circle cx={x} cy={y} r="19" fill="#0e1420" stroke={col} strokeWidth="2" />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="11" fill="#e2e8f0">{n.name.split(' ')[0].slice(0, 6)}</text>
              {wgt > 0 && <text x={x} y={y + 30} textAnchor="middle" fontSize="10" fill="#94a3b8">{n.give ? `ساعده ${n.give}` : ''}{n.give && n.take ? ' · ' : ''}{n.take ? `خد منه ${n.take}` : ''}</text>}
            </Link>
          </g>
        );
      })}
      <circle cx={c} cy={c} r="28" fill="url(#eg)" stroke="#60a5fa" strokeWidth="2" />
      <defs><radialGradient id="eg"><stop offset="0" stopColor="#1d4ed8" /><stop offset="1" stopColor="#0b1a3a" /></radialGradient></defs>
      <text x={c} y={c} textAnchor="middle" dominantBaseline="central" fontSize="12" fontWeight="700" fill="#fff">{name.split(' ')[0]}</text>
    </svg>
  );
}

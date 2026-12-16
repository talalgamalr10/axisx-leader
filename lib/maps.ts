// بيرتب نقط الخرايط: رحلة العضو، ومشروع بتاسكاته وناسه
import type { MapNode, MapEdge } from '@/components/FlowMap';
import type { Lane, Task } from './pipeline';
import { fmt } from './dates';

const short = (t: string, n = 38) => (t.length > n ? t.slice(0, n) + '…' : t);

export function memberMap(m: any, lane: Lane | undefined, story: any, doneTasks: Task[]): { nodes: MapNode[]; edges: MapEdge[] } {
  const nodes: MapNode[] = [], edges: MapEdge[] = [];
  // 1) الرحلة: القديم يمين ← الجديد شمال (زي القراية)
  type St = { id: string; kind: MapNode['kind']; label: string; sub?: string; date: string };
  const past: St[] = [
    ...doneTasks.slice(0, 5).map(t => ({ id: 't' + t.id, kind: 'done' as const, label: short(t.title), sub: `${t.done_on_time === false ? 'اتأخرت · ' : '✓ '}${fmt((t.done_at ?? '').slice(0, 10))}`, date: (t.done_at ?? '').slice(0, 10) })),
    ...story.chapters.filter((c: any) => c.milestone).slice(-3).map((c: any, i: number) => ({ id: 'ms' + i, kind: 'milestone' as const, label: c.milestone, sub: fmt(c.start), date: c.start })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(-6);
  const road: St[] = [...past];
  if (lane?.current) road.push({ id: 'now', kind: 'now', label: short(lane.current.title), sub: lane.late ? 'متأخرة' : lane.current.due ? `لحد ${fmt(lane.current.due)}` : 'دلوقتي', date: '' });
  if (lane?.next) road.push({ id: 'next', kind: 'next', label: short(lane.next.title), sub: 'الجاي', date: '' });
  else if (lane?.suggest) road.push({ id: 'next', kind: 'next', label: short(lane.suggest.title), sub: 'مقترح', date: '' });
  if (!lane?.current) road.push({ id: 'now', kind: 'now', label: 'محتاج تاسك', sub: 'دلوقتي', date: '' });
  road.push({ id: 'goal', kind: 'goal', label: m.goal ? short(m.goal) : 'حدد هدفه', sub: 'هدفه', date: '' });
  const W = 210;
  road.forEach((s, i) => {
    nodes.push({ id: s.id, x: (road.length - 1 - i) * W, y: 0, kind: s.kind, label: s.label, sub: s.sub });
    if (i) edges.push({ from: road[i - 1].id, to: s.id, kind: s.kind === 'next' || s.kind === 'goal' ? 'dash' : 'path' });
  });
  const midX = road.length ? ((road.length - 1) * W) / 2 : 0;
  const anchor = road.find(s => s.kind === 'now')?.id ?? road[road.length - 1]?.id;
  // 2) العضو في النص
  nodes.push({ id: 'me', x: midX, y: 190, kind: 'center', label: m.name, sub: story.headline || m.departments?.name, tone: lane?.m.status });
  if (anchor) edges.push({ from: anchor, to: 'me', kind: 'soft' });
  // 3) الناس حواليه
  const people = story.nodes.filter((n: any) => n.tie !== 'team' || n.give + n.take > 0).slice(0, 6);
  people.forEach((p: any, i: number) => {
    const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
    nodes.push({ id: 'p' + p.id, x: midX + side * (260 + row * 40), y: 150 + row * 85, kind: 'person', label: p.name, sub: p.tie === 'leader' ? 'الليدر' : p.give + p.take ? `ساعد ${p.give} · اتساعد ${p.take}` : p.dept, href: `/members/${p.id}` });
    edges.push({ from: 'me', to: 'p' + p.id, kind: p.give + p.take > 1 ? 'strong' : 'soft' });
  });
  // 4) المهارات تحت
  const sk = story.skills.slice(0, 6);
  sk.forEach((s: any, i: number) => {
    nodes.push({ id: 's' + i, x: midX + (i - (sk.length - 1) / 2) * 160, y: 400, kind: 'skill', label: s.name, sub: s.mentor ? `مع ${s.mentor}` : s.focus ? 'بيطورها' : undefined, pct: s.mastery, tone: s.focus ? 'focus' : undefined });
    edges.push({ from: 'me', to: 's' + i, kind: s.focus ? 'path' : 'soft' });
  });
  return { nodes, edges };
}

export function projectMap(p: any, ts: any[], name: (id: string) => string, today: string): { nodes: MapNode[]; edges: MapEdge[] } {
  const nodes: MapNode[] = [], edges: MapEdge[] = [];
  const cols: [string, string][] = [['done', 'خلص'], ['doing', 'شغال'], ['todo', 'لسه']];
  const done = ts.filter(t => t.status === 'done').length;
  nodes.push({ id: 'p', x: 260, y: 0, kind: 'project', label: p.name, sub: `${done}/${ts.length} · ${p.due ? fmt(p.due) : 'من غير ميعاد'}`, pct: ts.length ? done / ts.length : 0 });
  cols.forEach(([st, label], c) => {
    const xs = ts.filter(t => t.status === st).slice(0, 8);
    xs.forEach((t, i) => {
      const late = st !== 'done' && t.due && t.due < today;
      nodes.push({ id: t.id, x: 520 - c * 260, y: 150 + i * 90, kind: 'task', label: short(t.title, 34), sub: [label, t.due ? fmt(t.due) : ''].filter(Boolean).join(' · '), tone: late ? 'late' : st });
      if (i === 0) edges.push({ from: 'p', to: t.id, kind: st === 'doing' ? 'path' : 'soft' });
      else edges.push({ from: xs[i - 1].id, to: t.id, kind: 'soft' });
    });
  });
  // الناس: تحت، وكل واحد متوصل بتاسكاته
  const owners = [...new Set(ts.filter(t => t.owner_id).map(t => t.owner_id))].slice(0, 8);
  const maxRows = Math.max(1, ...cols.map(([st]) => Math.min(8, ts.filter(t => t.status === st).length)));
  owners.forEach((o, i) => {
    nodes.push({ id: 'o' + o, x: 260 + (i - (owners.length - 1) / 2) * 150, y: 170 + maxRows * 90, kind: 'person', label: name(o), href: `/members/${o}` });
    for (const t of ts.filter(t => t.owner_id === o && nodes.some(n => n.id === t.id))) edges.push({ from: t.id, to: 'o' + o, kind: t.status === 'doing' ? 'dash' : 'soft' });
  });
  return { nodes, edges };
}

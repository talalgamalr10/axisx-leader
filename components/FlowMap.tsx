'use client';
// خريطة تفاعلية (React Flow): تتحرك وتتكبر، والضغط على أي نقطة يفتحها
import { ReactFlow, Background, Controls, Handle, Position, type Node, type Edge, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useRouter } from 'next/navigation';

export type MapNode = { id: string; x: number; y: number; kind: 'center' | 'done' | 'now' | 'next' | 'goal' | 'skill' | 'person' | 'task' | 'milestone' | 'project'; label: string; sub?: string; href?: string; tone?: string; pct?: number };
export type MapEdge = { from: string; to: string; kind?: 'path' | 'dash' | 'soft' | 'strong'; label?: string };

function Card({ data }: NodeProps) {
  const d = data as unknown as MapNode;
  return (
    <div className={`fm fm-${d.kind} ${d.tone ? 't-' + d.tone : ''} ${d.href ? 'link' : ''}`}>
      <Handle type="target" position={Position.Top} className="fh" />
      {d.kind === 'center' && <div className="fm-av">{d.label.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('')}</div>}
      <div className="fm-l">{d.label}</div>
      {d.sub && <div className="fm-s">{d.sub}</div>}
      {d.pct != null && <div className="fm-bar"><i style={{ width: `${Math.round(d.pct * 100)}%` }} /></div>}
      <Handle type="source" position={Position.Bottom} className="fh" />
    </div>
  );
}
const types = { card: Card };

export default function FlowMap({ nodes, edges, height = 520 }: { nodes: MapNode[]; edges: MapEdge[]; height?: number }) {
  const router = useRouter();
  const N: Node[] = nodes.map(n => ({ id: n.id, position: { x: n.x, y: n.y }, data: n as any, type: 'card', draggable: true }));
  const E: Edge[] = edges.map((e, i) => ({
    id: `e${i}`, source: e.from, target: e.to, label: e.label, type: 'smoothstep',
    animated: e.kind === 'dash',
    style: { stroke: e.kind === 'path' ? '#3b82f6' : e.kind === 'strong' ? '#22c55e' : e.kind === 'dash' ? '#93c5fd' : '#334155', strokeWidth: e.kind === 'path' || e.kind === 'strong' ? 2.5 : 1.4, strokeDasharray: e.kind === 'dash' ? '6 4' : undefined },
    labelStyle: { fill: '#94a3b8', fontSize: 11 }, labelBgStyle: { fill: '#05080f' },
  }));
  return (
    <div className="flowmap" style={{ height }} dir="ltr">
      <ReactFlow nodes={N} edges={E} nodeTypes={types} fitView fitViewOptions={{ padding: 0.15 }} minZoom={0.3} maxZoom={1.8}
        proOptions={{ hideAttribution: true }} nodesConnectable={false} colorMode="dark"
        onNodeClick={(_, n) => { const h = (n.data as any).href; if (h) router.push(h); }}>
        <Background gap={22} size={1} color="#1e293b" />
        <Controls showInteractive={false} position="bottom-left" />
      </ReactFlow>
    </div>
  );
}

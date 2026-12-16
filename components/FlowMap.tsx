'use client';
// خريطة تفاعلية قابلة للتعديل بالكامل (React Flow):
// ضيف نقط بأنواع، وصّل بالسحب من الحواف، حرّك، لوّن، اكتب ملاحظة، اربط لينك، احذف، رجّع (Ctrl+Z)، وكل ده بيتحفظ لوحده
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, Handle, Position, NodeResizer, useNodesState, useEdgesState, useReactFlow,
  addEdge, MarkerType, ConnectionMode, type Node, type Edge, type NodeProps, type Connection, BackgroundVariant,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useRouter } from 'next/navigation';

export type MapNode = { id: string; x: number; y: number; kind: string; label: string; sub?: string; href?: string; tone?: string; pct?: number };
export type MapEdge = { from: string; to: string; kind?: 'path' | 'dash' | 'soft' | 'strong'; label?: string };

type NData = MapNode & { note?: string; color?: string; shape?: 'card' | 'pill' | 'circle' | 'diamond' | 'sticky'; icon?: string; done?: boolean; custom?: boolean; w?: number; h?: number };
type SEdge = { id: string; from: string; to: string; label?: string; style?: string; color?: string; sh?: string | null; th?: string | null };
type Saved = { nodes: (NData & { x: number; y: number })[]; edges: SEdge[]; pos: Record<string, { x: number; y: number }>; over: Record<string, Partial<NData>>; hidden: string[] };
const fresh = (): Saved => ({ nodes: [], edges: [], pos: {}, over: {}, hidden: [] });

const KINDS: { k: string; l: string; icon: string; shape: NData['shape']; color: string }[] = [
  { k: 'task', l: 'مهمة', icon: '▣', shape: 'card', color: '#3b82f6' },
  { k: 'goal', l: 'هدف', icon: '◎', shape: 'card', color: '#eab308' },
  { k: 'step', l: 'مرحلة', icon: '➜', shape: 'pill', color: '#22c55e' },
  { k: 'idea', l: 'فكرة', icon: '✦', shape: 'sticky', color: '#a78bfa' },
  { k: 'note', l: 'ملاحظة', icon: '✎', shape: 'sticky', color: '#f59e0b' },
  { k: 'skill', l: 'مهارة', icon: '◆', shape: 'diamond', color: '#06b6d4' },
  { k: 'person', l: 'شخص', icon: '●', shape: 'circle', color: '#ec4899' },
  { k: 'risk', l: 'خطر', icon: '!', shape: 'card', color: '#ef4444' },
  { k: 'free', l: 'حر', icon: '○', shape: 'card', color: '#64748b' },
];
const COLORS = ['#3b82f6', '#22c55e', '#eab308', '#f59e0b', '#ef4444', '#ec4899', '#a78bfa', '#06b6d4', '#64748b', '#e2e8f0'];
const SHAPES: [NData['shape'], string][] = [['card', '▭'], ['pill', '⬭'], ['circle', '◯'], ['diamond', '◇'], ['sticky', '🗒']];
const EDGE_STYLES: [string, string][] = [['solid', 'خط'], ['dash', 'متقطع'], ['flow', 'متحرك'], ['bold', 'عريض']];

function Card({ data, selected }: NodeProps) {
  const d = data as unknown as NData;
  const st: any = d.color ? { '--c': d.color } : {};
  return (
    <div className={`fm fm-${d.kind} sh-${d.shape ?? 'card'} ${d.tone ? 't-' + d.tone : ''} ${d.href ? 'link' : ''} ${d.done ? 'isdone' : ''} ${d.color ? 'colored' : ''} ${selected ? 'sel' : ''}`} style={st}>
      {d.custom && <NodeResizer isVisible={selected} minWidth={90} minHeight={40} lineClassName="rz" handleClassName="rzh" />}
      {(['Top', 'Right', 'Bottom', 'Left'] as const).map(p => (
        <Handle key={p} id={p} type="source" position={Position[p]} className="fh" />
      ))}
      {d.kind === 'center' && <div className="fm-av">{d.label.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('')}</div>}
      <div className="fm-l">{d.icon && <span className="fm-i">{d.icon}</span>}{d.done && '✓ '}{d.label}</div>
      {d.sub && <div className="fm-s">{d.sub}</div>}
      {d.note && <div className="fm-n">{d.note}</div>}
      {d.pct != null && <div className="fm-bar"><i style={{ width: `${Math.round(d.pct * 100)}%` }} /></div>}
    </div>
  );
}
const types = { card: Card };

const edgeOf = (e: SEdge, auto = false): Edge => {
  const c = e.color ?? (e.style === 'bold' ? '#22c55e' : e.style === 'dash' || e.style === 'flow' ? '#93c5fd' : auto ? '#334155' : '#64748b');
  return {
    id: e.id, source: e.from, target: e.to, sourceHandle: e.sh ?? 'Bottom', targetHandle: e.th ?? 'Top', label: e.label, type: 'smoothstep', animated: e.style === 'flow',
    data: { auto, style: e.style ?? 'solid', color: e.color },
    markerEnd: auto ? undefined : { type: MarkerType.ArrowClosed, color: c, width: 16, height: 16 },
    style: { stroke: c, strokeWidth: e.style === 'bold' ? 3 : 1.6, strokeDasharray: e.style === 'dash' || e.style === 'flow' ? '6 4' : undefined },
    labelStyle: { fill: '#cbd5e1', fontSize: 11, fontFamily: 'var(--font-ar)' }, labelBgStyle: { fill: '#05080f' }, labelBgPadding: [6, 3], labelBgBorderRadius: 6,
  };
};
const autoStyle = (k?: string) => (k === 'path' ? 'solid' : k === 'dash' ? 'flow' : k === 'strong' ? 'bold' : 'auto');

function Editor({ nodes: base, edges: baseE, height, scope, onTask }: { nodes: MapNode[]; edges: MapEdge[]; height: number; scope?: string; onTask?: (title: string) => Promise<void> }) {
  const router = useRouter();
  const rf = useReactFlow();
  const editable = Boolean(scope);
  const [saved, setSaved] = useState<Saved | null>(editable ? null : fresh());
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [sel, setSel] = useState<{ type: 'node' | 'edge'; id: string } | null>(null);
  const [edit, setEdit] = useState(false);
  const [full, setFull] = useState(false);
  const [status, setStatus] = useState('');
  const hist = useRef<string[]>([]);
  const delRef = useRef<(() => void) | null>(null);
  const cur = useRef<Saved | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  // تحميل التعديلات المحفوظة
  useEffect(() => {
    if (!scope) return;
    fetch(`/api/kv?key=map:${scope}`).then(r => r.json()).then(j => setSaved({ ...fresh(), ...(j ?? {}) })).catch(() => setSaved(fresh()));
  }, [scope]);

  // دمج: النقط الأوتوماتيك + أماكنها وتعديلاتها + نقطك
  useEffect(() => {
    if (!saved) return;
    cur.current = saved;
    const autoN: Node[] = base.filter(n => !saved.hidden.includes(n.id)).map(n => {
      const o = saved.over[n.id] ?? {};
      return { id: n.id, position: saved.pos[n.id] ?? { x: n.x, y: n.y }, data: { ...n, ...o } as any, type: 'card' };
    });
    const mine: Node[] = saved.nodes.map(n => ({ id: n.id, position: { x: n.x, y: n.y }, data: { ...n, custom: true } as any, type: 'card', style: n.w ? { width: n.w, height: n.h } : undefined }));
    setNodes([...autoN, ...mine]);
    const ids = new Set([...autoN, ...mine].map(n => n.id));
    setEdges([
      ...baseE.filter(e => ids.has(e.from) && ids.has(e.to)).map((e, i) => edgeOf({ id: `a${i}`, from: e.from, to: e.to, label: e.label, style: autoStyle(e.kind) }, true)),
      ...saved.edges.filter(e => ids.has(e.from) && ids.has(e.to)).map(e => edgeOf(e)),
    ]);
  }, [saved, base, baseE, setNodes, setEdges]);

  // الحفظ: من الحالة الحالية للرسمة
  const snapshot = useCallback((): Saved => {
    const base = cur.current ?? saved;
    const s: Saved = { ...fresh(), over: structuredClone(base?.over ?? {}), hidden: [...(base?.hidden ?? [])] };
    for (const n of rf.getNodes()) {
      const latest = base?.nodes.find(x => x.id === n.id);
      const d = { ...(n.data as any), ...(latest ? { ...latest, custom: true } : {}) };
      if (d.custom) s.nodes.push({ ...d, custom: undefined, x: Math.round(n.position.x), y: Math.round(n.position.y), w: n.measured?.width && n.style?.width ? Math.round(n.measured.width) : d.w, h: n.measured?.height && n.style?.height ? Math.round(n.measured.height) : d.h });
      else s.pos[n.id] = { x: Math.round(n.position.x), y: Math.round(n.position.y) };
    }
    for (const e of rf.getEdges()) if (!(e.data as any)?.auto) s.edges.push({ id: e.id, from: e.source, to: e.target, sh: e.sourceHandle, th: e.targetHandle, label: e.label as string | undefined, style: (e.data as any)?.style, color: (e.data as any)?.color });
    return s;
  }, [rf, saved]);
  const timer = useRef<any>(null);
  const persist = useCallback((push = true) => {
    if (!scope) return;
    clearTimeout(timer.current); setStatus('…');
    timer.current = setTimeout(async () => {
      const s = snapshot();
      if (push) { hist.current.push(JSON.stringify(s)); if (hist.current.length > 40) hist.current.shift(); }
      try { const r = await fetch(`/api/kv?key=map:${scope}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) }); setStatus(r.ok ? 'اتحفظ' : 'مش متحفظ'); }
      catch { setStatus('مش متحفظ'); }
      setTimeout(() => setStatus(''), 1500);
    }, 400);
  }, [scope, snapshot]);
  const commit = (fn: (s: Saved) => void) => { const s = snapshot(); hist.current.push(JSON.stringify(s)); fn(s); cur.current = s; setSaved({ ...s }); setTimeout(() => persist(false), 50); };

  const undo = useCallback(() => {
    hist.current.pop();
    const prev = hist.current[hist.current.length - 1];
    if (prev) { setSaved(JSON.parse(prev)); setTimeout(() => persist(false), 50); }
  }, [persist]);

  useEffect(() => {
    if (!editable) return;
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
      const t = e.target as HTMLElement;
      if ((e.key === 'Delete' || e.key === 'Backspace') && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && wrap.current?.contains(document.activeElement ?? null)) delRef.current?.();
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [editable, undo]);

  const addNode = (k: string) => {
    const K = KINDS.find(x => x.k === k)!;
    const r = wrap.current!.getBoundingClientRect();
    const n = rf.getNodes().filter(x => (x.data as any).custom).length;
    const p = rf.screenToFlowPosition({ x: r.left + r.width * 0.25 + (n % 4) * 60, y: r.top + 70 + (n % 4) * 70 + Math.floor(n / 4) * 20 });
    const id = 'c' + Date.now().toString(36);
    commit(s => s.nodes.push({ id, x: Math.round(p.x), y: Math.round(p.y), kind: k, label: K.l + ' جديدة', icon: K.icon, shape: K.shape, color: K.color }));
    setSel({ type: 'node', id }); setEdit(true);
  };

  const onConnect = useCallback((c: Connection) => {
    setEdges(es => addEdge(edgeOf({ id: 'e' + Date.now().toString(36), from: c.source!, to: c.target!, style: 'solid', sh: c.sourceHandle, th: c.targetHandle }), es));
    setTimeout(() => persist(), 30);
  }, [setEdges, persist]);

  const selNode = sel?.type === 'node' ? nodes.find(n => n.id === sel.id) : undefined;
  const selEdge = sel?.type === 'edge' ? edges.find(e => e.id === sel.id) : undefined;
  const nd = selNode?.data as NData | undefined;

  const patchNode = (p: Partial<NData>) => {
    if (!selNode) return;
    commit(s => {
      if ((selNode.data as any).custom) { const n = s.nodes.find(x => x.id === selNode.id); if (n) Object.assign(n, p); }
      else s.over[selNode.id] = { ...(s.over[selNode.id] ?? {}), ...p };
    });
  };
  const removeSel = () => {
    if (selNode) commit(s => {
      if ((selNode.data as any).custom) { s.nodes = s.nodes.filter(x => x.id !== selNode.id); s.edges = s.edges.filter(e => e.from !== selNode.id && e.to !== selNode.id); }
      else s.hidden.push(selNode.id);
    });
    if (selEdge && !(selEdge.data as any)?.auto) commit(s => { s.edges = s.edges.filter(e => e.id !== selEdge.id); });
    setSel(null);
  };
  const patchEdge = (p: { label?: string; style?: string; color?: string }) => {
    if (!selEdge || (selEdge.data as any)?.auto) return;
    commit(s => { const e = s.edges.find(x => x.id === selEdge.id); if (e) Object.assign(e, p); });
  };
  delRef.current = removeSel;
  const autoLayout = () => commit(s => { s.pos = {}; });
  const reset = () => { if (confirm('ترجّع الخريطة لأصلها وتمسح كل تعديلاتك؟')) commit(s => { Object.assign(s, fresh()); }); };

  const exportPng = async () => {
    const svgs = wrap.current?.querySelector('.react-flow__viewport');
    if (!svgs) return;
    const { toPng } = await import('html-to-image');
    const url = await toPng(wrap.current!.querySelector('.react-flow') as HTMLElement, { backgroundColor: '#03060c', pixelRatio: 2, filter: n => !(n as HTMLElement).classList?.contains('react-flow__controls') && !(n as HTMLElement).classList?.contains('react-flow__minimap') });
    const a = document.createElement('a'); a.href = url; a.download = 'map.png'; a.click();
  };

  const edgeData = selEdge?.data as any;
  return (
    <div className={`flowwrap ${full ? 'full' : ''}`}>
      {editable && (
        <div className="fm-tools">
          <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
            {KINDS.map(k => <button key={k.k} className="sm ghost addk" onClick={() => addNode(k.k)} title={`ضيف ${k.l}`}><span style={{ color: k.color }}>{k.icon}</span> {k.l}</button>)}
          </div>
          <div className="row" style={{ gap: 4 }}>
            {status && <span className="muted s2">{status}</span>}
            <button className="sm ghost" onClick={undo} title="رجوع (Ctrl+Z)">↶</button>
            <button className="sm ghost" onClick={autoLayout} title="رجّع الأماكن الأصلية">⟲ رتّب</button>
            <button className="sm ghost" onClick={exportPng} title="نزّلها صورة">⤓ صورة</button>
            <button className="sm ghost" onClick={() => { setFull(f => !f); setTimeout(() => rf.fitView({ padding: 0.15 }), 80); }} title="ملء الشاشة">{full ? '⤡' : '⤢'}</button>
            <button className="sm ghost danger" onClick={reset} title="امسح تعديلاتي">⌫</button>
          </div>
        </div>
      )}
      <div className="flowmap" style={{ height: full ? undefined : height }} dir="ltr" ref={wrap}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={types}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={editable ? onConnect : undefined}
          onNodeDragStop={() => persist()}
          deleteKeyCode={null}
          fitView fitViewOptions={{ padding: 0.15 }} minZoom={0.2} maxZoom={2.2}
          snapToGrid snapGrid={[10, 10]}
          proOptions={{ hideAttribution: true }} nodesConnectable={editable} connectionMode={ConnectionMode.Loose} colorMode="dark"
          connectionLineStyle={{ stroke: '#3b82f6', strokeWidth: 2 }}
          onNodeClick={(_, n) => { setSel({ type: 'node', id: n.id }); setEdit(false); }}
          onNodeDoubleClick={(_, n) => { const h = (n.data as any).href; if (!editable && h) router.push(h); else { setSel({ type: 'node', id: n.id }); setEdit(true); } }}
          onEdgeClick={(_, e) => { setSel({ type: 'edge', id: e.id }); setEdit(true); }}
          onPaneClick={() => { setSel(null); setEdit(false); }}>
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#1e293b" />
          <Controls showInteractive={false} position="bottom-left" />
          {editable && <MiniMap position="bottom-right" pannable zoomable nodeColor={n => (n.data as any).color ?? '#1e3a8a'} maskColor="#03060ccc" style={{ background: '#05080f', border: '1px solid #1e293b', borderRadius: 10 }} />}
        </ReactFlow>

        {/* لوحة التعديل */}
        {editable && sel && (nd || selEdge) && (
          <div className="fm-panel" dir="rtl" onKeyDown={e => e.stopPropagation()}>
            {nd && !edit && (
              <div className="row" style={{ gap: 4 }}>
                <button className="sm" onClick={() => setEdit(true)}>✎ عدّل</button>
                {nd.href && <button className="sm" onClick={() => router.push(nd.href!)}>افتح ←</button>}
                <button className="sm ghost danger" onClick={removeSel}>{(nd as any).custom ? 'امسح' : 'خبّي'}</button>
              </div>
            )}
            {nd && edit && (
              <div className="stack" style={{ gap: 8 }} key={sel.id}>
                <input defaultValue={nd.label} placeholder="العنوان" autoFocus onBlur={e => e.target.value !== nd.label && patchNode({ label: e.target.value })} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                <input defaultValue={nd.sub ?? ''} placeholder="سطر صغير تحته" onBlur={e => e.target.value !== (nd.sub ?? '') && patchNode({ sub: e.target.value })} />
                <textarea defaultValue={nd.note ?? ''} placeholder="ملاحظة" rows={2} onBlur={e => e.target.value !== (nd.note ?? '') && patchNode({ note: e.target.value })} />
                <div className="sw">{COLORS.map(c => <button key={c} className={nd.color === c ? 'on' : ''} style={{ background: c }} onClick={() => patchNode({ color: c })} aria-label={c} />)}</div>
                <div className="row" style={{ gap: 4 }}>{SHAPES.map(([sh, ic]) => <button key={sh} className={`sm ${nd.shape === sh ? 'on' : 'ghost'}`} onClick={() => patchNode({ shape: sh })}>{ic}</button>)}
                  <input defaultValue={nd.icon ?? ''} placeholder="رمز" maxLength={2} style={{ width: 48, textAlign: 'center' }} onBlur={e => patchNode({ icon: e.target.value })} />
                </div>
                <input defaultValue={nd.href ?? ''} placeholder="لينك (اختياري)" dir="ltr" onBlur={e => e.target.value !== (nd.href ?? '') && patchNode({ href: e.target.value || undefined })} />
                <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={!!nd.done} onChange={e => patchNode({ done: e.target.checked })} style={{ width: 18, height: 18 }} /> خلصت</label>
                <div className="row between" style={{ gap: 4 }}>
                  {onTask && (nd as any).custom && <button className="sm" onClick={async () => { await onTask(nd.label); patchNode({ sub: 'اتعملت تاسك ✓' }); }}>اعملها تاسك</button>}
                  <button className="sm ghost danger" onClick={removeSel}>{(nd as any).custom ? 'امسح' : 'خبّي'}</button>
                  <button className="sm primary" onClick={() => { setEdit(false); setSel(null); }}>تم</button>
                </div>
              </div>
            )}
            {selEdge && (edgeData?.auto ? <div className="muted s2">ده خط أوتوماتيك من البيانات</div> : (
              <div className="stack" style={{ gap: 8 }} key={sel.id}>
                <input defaultValue={(selEdge.label as string) ?? ''} placeholder="اكتب على الخط" autoFocus onBlur={e => patchEdge({ label: e.target.value || undefined })} onKeyDown={e => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                <div className="row" style={{ gap: 4 }}>{EDGE_STYLES.map(([k, l]) => <button key={k} className={`sm ${edgeData?.style === k ? 'on' : 'ghost'}`} onClick={() => patchEdge({ style: k })}>{l}</button>)}</div>
                <div className="sw">{COLORS.map(c => <button key={c} className={edgeData?.color === c ? 'on' : ''} style={{ background: c }} onClick={() => patchEdge({ color: c })} aria-label={c} />)}</div>
                <div className="row between"><button className="sm ghost danger" onClick={removeSel}>امسح الخط</button><button className="sm primary" onClick={() => setSel(null)}>تم</button></div>
              </div>
            ))}
          </div>
        )}
      </div>
      {editable && <div className="muted s2" style={{ marginTop: 6 }}>اسحب من حرف أي نقطة لنقطة تانية عشان توصّلهم · دبل كليك للتعديل · Ctrl+Z رجوع</div>}
    </div>
  );
}

export default function FlowMap(props: { nodes: MapNode[]; edges: MapEdge[]; height?: number; scope?: string; taskFor?: string }) {
  const onTask = useMemo(() => props.taskFor ? async (title: string) => {
    const { addMemberTask } = await import('@/app/actions');
    const f = new FormData(); f.set('owner_id', props.taskFor!); f.set('title', title);
    await addMemberTask(f);
  } : undefined, [props.taskFor]);
  return <ReactFlowProvider><Editor nodes={props.nodes} edges={props.edges} height={props.height ?? 520} scope={props.scope} onTask={onTask} /></ReactFlowProvider>;
}

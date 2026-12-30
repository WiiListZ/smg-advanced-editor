// A conversation as a graph: cards for what is said, asked and done, joined by lines that can be
// dragged from the dot of one card to another card, or to an empty place to add a new step there.
import * as React from "react";
import { GitBranch, MessageCircleQuestion, MessageSquareText, Minus, Plus, Trash2, Unlink, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { MenuAt } from "@/app/menu-at";
import type { Action } from "@/app/context-actions";
import { addStep, change, component, editFlow, flowOf, layout, readMessages } from "../../../js/core/messages.js";
import { removeNode } from "../../../js/formats/flow.js";
import { stepWords } from "./engine-words";
import { readable } from "../../../js/formats/tags.js";
import { waysOf } from "./talk";

const W = 210, H = 78, DX = 276, DY = 98, M = 22;
/** The ways out of a node: [property, label, height of its dot]. */
export const portsOf = (n: any, answers: any[]): [string, string, number][] => (n.type === "branch" ? (() => { const [a, b] = waysOf(n, answers); return [["yes", a, 34], ["no", b, 58]] as [string, string, number][]; })() : [["next", "", H / 2]]);

type GraphMenu = { kind: "port"; x: number; y: number; from: number; way: string } | { kind: "node"; x: number; y: number; node: number };

export function FlowGraph({ doc, inner, talk, root, selected, onSelect, onDelete, answers }: { doc: any; inner: string; talk: string; root: number; selected: number; onSelect: (n: number) => void; onDelete?: (n: number, deleteMessage?: boolean) => void; answers: any[] }) {
  const flow = flowOf(doc, inner) as any, [zoom, setZoom] = React.useState(1), [wire, setWire] = React.useState<{ from: number; way: string; x: number; y: number; over: number } | null>(null), [menu, setMenu] = React.useState<GraphMenu | null>(null), [panning, setPanning] = React.useState(false), box = React.useRef<HTMLDivElement>(null), wireRef = React.useRef(wire), suppressMenu = React.useRef(false), stopPanRef = React.useRef<(() => void) | null>(null); wireRef.current = wire;
  React.useEffect(() => () => stopPanRef.current?.(), []);
  const nodes = component(flow, [root]), at = React.useMemo(() => layout(flow, nodes, [root]), [flow, root, nodes.length]), texts = React.useMemo(() => new Map(readMessages(doc).filter((m: any) => m.inner === inner).map((m: any) => [m.index, m])), [doc, inner, doc.revision]);
  const spot = (i: number) => { const p = at.get(i)!; return { x: M + p.col * DX, y: M + p.row * DY }; }, width = (nodes.length ? Math.max(...nodes.map((i) => spot(i).x)) : M) + W + 90, height = (nodes.length ? Math.max(...nodes.map((i) => spot(i).y)) : M) + H + 40;
  const link = (from: number, way: string, to: number, label = "Change the conversation") => editFlow(ed.game, doc, inner, label, (f: any) => { const n = f.nodes[from]; n[way] = to; if (n.nextGroup !== undefined && way === "next") n.nextGroup = to < 0 ? 0xff00 : 0; });
  const add = (type: string, from: number, way: string, values?: any) => { const n = change(ed.game, doc, inner, type === "message" ? "Say something more" : type === "branch" ? "Add a question" : "Add an action", (w: any) => addStep(w, talk, from, way, type, values)); onSelect(n as any); };
  const remove = (i: number, deleteMsg = true) => { if (onDelete) onDelete(i, deleteMsg); else deleteNode(doc, inner, i); };
  React.useEffect(() => { const el = box.current?.querySelector(`[data-node="${selected}"]`); el?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [selected]);
  const start = (e: React.PointerEvent, from: number, way: string) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation(); const area = box.current!.querySelector("[data-plane]")!, x0 = e.clientX, y0 = e.clientY; let moved = false;
    const place = (ev: PointerEvent) => { const r = area.getBoundingClientRect(), card = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement)?.closest?.("[data-node]"); moved ||= Math.hypot(ev.clientX - x0, ev.clientY - y0) > 4; setWire({ from, way, x: (ev.clientX - r.left) / zoom, y: (ev.clientY - r.top) / zoom, over: card ? Number((card as HTMLElement).dataset.node) : -1 }); };
    const up = (ev: PointerEvent) => { window.removeEventListener("pointermove", place); window.removeEventListener("pointerup", up); const w = wireRef.current; setWire(null); if (moved && w && w.over >= 0) { if (flow.nodes[w.over].type !== "entry" && flow.nodes[from][way] !== w.over) link(from, way, w.over); } else setMenu({ kind: "port", x: ev.clientX, y: ev.clientY, from, way }); };
    window.addEventListener("pointermove", place); window.addEventListener("pointerup", up);
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => { if (x2 > x1 - 10) { const k = Math.max(28, (x2 - x1) / 2); return `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}`; } const low = Math.max(y1, y2) + H * 0.8; return `M${x1},${y1} C${x1 + 60},${y1} ${x1 + 60},${low} ${x1 - 10},${low} L${x2 + 10},${low} C${x2 - 50},${low} ${x2 - 50},${y2} ${x2},${y2}`; };
  const items: Action[] = !menu ? [] : menu.kind === "port" ? [
    { label: "A message", icon: MessageSquareText, onSelect: () => add("message", menu.from, menu.way, { text: "…" }) }, { label: "A question", icon: MessageCircleQuestion, onSelect: () => add("branch", menu.from, menu.way, { condition: 0, arg: ed.game.id === "smg2" ? 3 : 0 }) },
    { label: "Two ways, by condition", icon: GitBranch, onSelect: () => add("branch", menu.from, menu.way, { condition: 9 }) }, { label: "An action", icon: Zap, onSelect: () => add("event", menu.from, menu.way, { event: 5 }) },
    ...(flow.nodes[menu.from]?.[menu.way] >= 0 ? [{ separator: true } as Action, { label: "End here", onSelect: () => link(menu.from, menu.way, -1, "End the conversation") }] : []),
  ] : (() => {
    const n = flow.nodes[menu.node];
    if (!n) return [];
    if (n.type === "entry") return [{ label: "Start card cannot be deleted", icon: Trash2, disabled: true }];
    if (n.type === "message" && texts.has(n.message)) {
      const uses = flow.nodes.filter((x: any) => x.type === "message" && x.message === n.message).length;
      return uses > 1
        ? [
          { label: "Remove from conversation", icon: Unlink, onSelect: () => remove(menu.node, false) },
          { label: "Delete message everywhere", icon: Trash2, destructive: true, onSelect: () => remove(menu.node, true) },
        ]
        : [
          { label: "Delete", icon: Trash2, shortcut: "Del", destructive: true, onSelect: () => remove(menu.node, true) },
          { label: "Remove from conversation only", icon: Unlink, onSelect: () => remove(menu.node, false) },
        ];
    }
    return [{ label: "Delete", icon: Trash2, shortcut: "Del", destructive: true, onSelect: () => remove(menu.node, false) }];
  })();
  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key !== "Delete" && e.key !== "Backspace") || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = flow.nodes[selected];
    if (!n || n.type === "entry") return;
    e.preventDefault();
    const uses = n.type === "message" ? flow.nodes.filter((x: any) => x.type === "message" && x.message === n.message).length : 0;
    remove(selected, n.type === "message" && uses === 1);
  };
  const startPan = (e: React.PointerEvent) => {
    if ((e.button !== 2 && e.button !== 1) || wireRef.current) return;
    const el = box.current; if (!el) return;
    if (e.button === 1) e.preventDefault();
    stopPanRef.current?.();
    const x0 = e.clientX, y0 = e.clientY, left0 = el.scrollLeft, top0 = el.scrollTop, mask = e.button === 1 ? 4 : 2;
    let moved = false;
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
      if (stopPanRef.current === stop) stopPanRef.current = null;
      setPanning(false);
      if (moved) {
        suppressMenu.current = true;
        window.setTimeout(() => { suppressMenu.current = false; }, 0);
      }
    };
    const move = (ev: PointerEvent) => {
      if (!(ev.buttons & mask)) { stop(); return; }
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 4) { moved = true; setPanning(true); setMenu(null); }
      if (moved) { el.scrollLeft = left0 - (ev.clientX - x0); el.scrollTop = top0 - (ev.clientY - y0); }
    };
    stopPanRef.current = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
  };
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (suppressMenu.current) { suppressMenu.current = false; return; }
    const card = (e.target as HTMLElement)?.closest?.("[data-node]") as HTMLElement | null;
    if (card) setMenu({ kind: "node", x: e.clientX, y: e.clientY, node: Number(card.dataset.node) });
    else setMenu(null);
  };
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={box} tabIndex={-1} onKeyDown={onKeyDown} onPointerDown={startPan} onContextMenu={onContextMenu} className={cn("min-h-0 flex-1 overflow-auto bg-black/20 outline-none", panning && "cursor-grabbing select-none [&_*]:cursor-grabbing")} data-graph onWheel={(e) => { if (e.ctrlKey) setZoom((z) => Math.min(1.5, Math.max(0.4, z * (e.deltaY < 0 ? 1.1 : 0.9)))); }}>
        <div style={{ width: width * zoom, height: height * zoom }}><div data-plane className="relative origin-top-left" style={{ width, height, transform: `scale(${zoom})` }}>
          <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden>
            <defs><marker id="flow-end" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#7f8ea8" /></marker></defs>
            {nodes.flatMap((i) => portsOf(flow.nodes[i], answers).map(([way, , y]) => { const to = flow.nodes[i][way], a = spot(i); if (to < 0 || !at.has(to) || (wire?.from === i && wire.way === way)) return null; const b = spot(to), on = i === selected || to === selected; return <path key={`${i}${way}`} d={line(a.x + W + 5, a.y + y, b.x, b.y + H / 2)} fill="none" stroke={on ? "#7dd3fc" : "#5b677d"} strokeWidth={on ? 2 : 1.5} markerEnd="url(#flow-end)" />; }))}
            {wire && (() => { const a = spot(wire.from), y = portsOf(flow.nodes[wire.from], answers).find(([w]) => w === wire.way)![2]; return <path d={line(a.x + W + 5, a.y + y, wire.x, wire.y)} fill="none" stroke="#7dd3fc" strokeWidth={2} strokeDasharray="5 4" />; })()}
          </svg>
          {nodes.map((i) => { const n = flow.nodes[i], p = spot(i), m = n.type === "message" ? (texts.get(n.message) as any) : null, Icon = n.type === "message" ? MessageSquareText : n.type === "branch" ? (n.condition === 0 ? MessageCircleQuestion : GitBranch) : n.type === "event" ? Zap : null, focused = i === selected || (menu?.kind === "node" && menu.node === i);
            return <div key={i} data-node={i} style={{ left: p.x, top: p.y, width: W, height: H }} onClick={() => { box.current?.focus({ preventScroll: true }); onSelect(i); }} className={cn("absolute cursor-pointer rounded-md border bg-card text-xs hover:border-foreground/40", focused && "border-sky-400 ring-1 ring-sky-400", wire && wire.over === i && n.type !== "entry" && "border-sky-300 bg-accent", n.type === "entry" && "border-dashed")}>
              <div className="flex h-full flex-col gap-0.5 overflow-hidden px-2.5 py-2">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">{Icon && <Icon className={cn("size-3.5 shrink-0", n.type === "message" ? "text-[#9be27a]" : n.type === "branch" ? "text-sky-400" : "text-amber-400")} />}<span className="truncate">{n.type === "entry" ? "Start" : m ? m.name : n.type === "branch" ? (n.condition === 0 ? "Question" : "Two ways") : n.type === "event" ? "Action" : "Missing text"}</span></div>
                {n.type === "branch" ? (n.condition === 0 ? null : <span className="max-w-[130px] text-[11.5px] leading-snug">{stepWords(n)}</span>) : <span className="line-clamp-2 leading-snug">{n.type === "entry" ? flow.entries.find((e: any) => e.node === i)?.name || talk : m ? readable(m.message.text, m.kind) || "(empty)" : n.type === "event" ? stepWords(n) : `#${n.message}`}</span>}
              </div>
              {portsOf(n, answers).map(([way, label, y]) => <React.Fragment key={way}>{label && <span className="pointer-events-none absolute right-3 max-w-[90px] truncate text-[10.5px] text-muted-foreground" style={{ top: y - 8 }}>{label}</span>}<button type="button" data-port={`${i}:${way}`} aria-label={label ? `After "${label}"` : "What comes next"} title="Drag to another card, or click to add a step" onPointerDown={(e) => start(e, i, way)} onClick={(e) => e.stopPropagation()} className="absolute -right-[9px] flex size-[18px] cursor-crosshair items-center justify-center" style={{ top: y - 9 }}><span className={cn("size-2.5 rounded-full border-2 border-sky-400 hover:bg-sky-400", n[way] >= 0 ? "bg-sky-400" : "bg-background")} /></button></React.Fragment>)}
            </div>; })}
        </div></div>
      </div>
      <div className="absolute bottom-3 right-4 flex rounded-md border bg-popover"><Button size="icon" variant="ghost" className="size-7" aria-label="Smaller" onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}><Minus /></Button><Button size="icon" variant="ghost" className="size-7" aria-label="Bigger" onClick={() => setZoom((z) => Math.min(1.5, z + 0.15))}><Plus /></Button></div>
      <MenuAt at={menu} items={items} onClose={() => setMenu(null)} />
    </div>
  );
}
export function deleteNode(doc: any, inner: string, node: number) { editFlow(ed.game, doc, inner, "Delete a step", (f: any) => removeNode(f, node)); }

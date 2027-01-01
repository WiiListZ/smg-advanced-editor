// The screen as the game draws it, where the parts are taken, moved, stretched and turned.
import * as React from "react";
import { Maximize2 } from "lucide-react";
import { SelectBox } from "@/components/ui/select-box";
import { Hint, useJob } from "@/app/common";
import { ed } from "@/app/editor";
import { Button } from "@/components/ui/button";
import { corner } from "../../../js/editor/game-layout.js";
import { eachPane, PANE_VALUES } from "../../../js/editor/layout-edit.js";
import { gameFonts, gesture, stem, type Screen, type Value } from "./state";
import { gameWords, textDrawer } from "./words";

const V = Object.fromEntries((PANE_VALUES as Value[]).map((v) => [v.id, v])) as Record<string, Value>;
type Box = { pane: any; v: any; m: DOMMatrix; parent: DOMMatrix; shown: boolean };
const HANDLES: [number, number][] = [[-1, 1], [0, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [0, -1], [1, -1]], CURSOR = ["nwse-resize", "ns-resize", "nesw-resize", "ew-resize"];
const BACK: [string, string][] = [["dark", "Dark"], ["grey", "Grey"], ["light", "Light"], ["squares", "Squares"]]; const memory = { back: "grey" };
const rectOf = (b: Box) => { const [w, h] = b.v.size, [x, y] = corner(b.pane.origin, w, h); return { l: x, r: x + w, t: y, b: y - h }; };

export function Picture({ s }: { s: Screen }) {
  const box = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null), look = React.useRef({ zoom: 1, x: 0, y: 0, free: false }), held = React.useRef<any>(null), over = React.useRef<string | null>(null), boxes = React.useRef(new Map<string, Box>()), now = React.useRef(s); now.current = s;
  const [back, setBack] = React.useState(memory.back); memory.back = back; const fonts = useJob(() => gameFonts(), [s.doc, ed.language]).value, words = useJob(() => gameWords(), [s.doc, ed.language, ed.version]).value;
  const fit = () => { const e = box.current; if (!e) return; const { width: w, height: h } = now.current.L; look.current = { zoom: Math.max(0.1, Math.min((e.clientWidth - 48) / w, (e.clientHeight - 48) / h)), x: e.clientWidth / 2, y: e.clientHeight / 2, free: false }; };
  const draw = React.useRef(() => {}); draw.current = () => {
    const c = canvas.current, e = box.current, { gl, L, hidden, selected } = now.current; if (!c || !e || !e.clientWidth) return; const r = window.devicePixelRatio || 1, W = Math.round(e.clientWidth * r), H = Math.round(e.clientHeight * r); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } if (!look.current.free) fit();
    const g = c.getContext("2d")!, { zoom, x, y } = look.current, start = new DOMMatrix([zoom * r, 0, 0, -zoom * r, x * r, y * r]), pose = now.current.pose(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingQuality = "high";
    gl.draw(g, start, { pose, hidden, text: textDrawer(g, fonts, L, stem(now.current.doc.path), words) });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.lineWidth = r; const tw = L.width * zoom * r, th = L.height * zoom * r; g.strokeStyle = "rgba(255,255,255,.45)"; g.strokeRect(x * r - tw / 2, y * r - th / 2, tw, th);
    const map = new Map<string, Box>(), parents = new Map<any, DOMMatrix>(), seen = new Set<string>(); gl.walk(pose, hidden, (p: any) => seen.add(p.name), start); gl.walk(pose, null, (p: any, v: any, m: DOMMatrix) => { parents.set(p, m); map.set(p.name, { pane: p, v, m, parent: parents.get(p.parent) || start, shown: seen.has(p.name) }); }, start, true); boxes.current = map;
    const outline = (b: Box, color: string, width: number) => { const q = rectOf(b), pts = [[q.l, q.t], [q.r, q.t], [q.r, q.b], [q.l, q.b]].map(([px, py]) => b.m.transformPoint({ x: px, y: py })); g.strokeStyle = color; g.lineWidth = width * r; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.stroke(); return pts; };
    const o = over.current && over.current !== selected ? map.get(over.current) : null; if (o) outline(o, "rgba(255,255,255,.7)", 1);
    const b = selected !== null ? map.get(selected) : null; if (b && b.pane.parent) {
      outline(b, "#000", 3); outline(b, "#4aa8ff", 1.5); const dot = (p: { x: number; y: number }, round = false) => { g.beginPath(); if (round) g.arc(p.x, p.y, 5 * r, 0, Math.PI * 2); else g.rect(p.x - 4 * r, p.y - 4 * r, 8 * r, 8 * r); g.fillStyle = "#fff"; g.fill(); g.lineWidth = 1.25 * r; g.strokeStyle = "#1a6fc4"; g.stroke(); };
      for (const [hx, hy] of HANDLES) dot(handleAt(b, hx, hy)); const t = turnAt(b), top = handleAt(b, 0, 1); g.beginPath(); g.moveTo(top.x, top.y); g.lineTo(t.x, t.y); g.strokeStyle = "#4aa8ff"; g.stroke(); dot(t, true);
      g.beginPath(); g.moveTo(b.m.e - 6 * r, b.m.f); g.lineTo(b.m.e + 6 * r, b.m.f); g.moveTo(b.m.e, b.m.f - 6 * r); g.lineTo(b.m.e, b.m.f + 6 * r); g.strokeStyle = "#ffd23f"; g.lineWidth = 1.5 * r; g.stroke();
    }
  };
  const dpr = () => window.devicePixelRatio || 1;
  const handleAt = (b: Box, hx: number, hy: number) => { const q = rectOf(b); return b.m.transformPoint({ x: hx < 0 ? q.l : hx > 0 ? q.r : (q.l + q.r) / 2, y: hy > 0 ? q.t : hy < 0 ? q.b : (q.t + q.b) / 2 }); };
  const turnAt = (b: Box) => { const top = handleAt(b, 0, 1), mid = handleAt(b, 0, 0), d = Math.hypot(top.x - mid.x, top.y - mid.y) || 1, k = 24 * dpr(); return d < 2 ? { x: top.x, y: top.y - k } : { x: top.x + (top.x - mid.x) / d * k, y: top.y + (top.y - mid.y) / d * k }; };
  React.useLayoutEffect(() => { draw.current(); });
  React.useEffect(() => { const f = () => draw.current(), c = s.clock; c.addEventListener("frame", f); return () => c.removeEventListener("frame", f); }, [s.clock]);
  React.useEffect(() => {
    const e = box.current!, c = canvas.current!, o = new ResizeObserver(() => draw.current()); o.observe(e);
    const wheel = (ev: WheelEvent) => { ev.preventDefault(); const q = c.getBoundingClientRect(), k = look.current, px = ev.clientX - q.left, py = ev.clientY - q.top, z = Math.max(0.1, Math.min(20, k.zoom * Math.exp(-ev.deltaY * 0.0015))); k.x = px - (px - k.x) * z / k.zoom; k.y = py - (py - k.y) * z / k.zoom; k.zoom = z; k.free = true; draw.current(); }; c.addEventListener("wheel", wheel, { passive: false }); return () => { o.disconnect(); c.removeEventListener("wheel", wheel); };
  }, []);
  const at = (e: React.PointerEvent) => { const q = canvas.current!.getBoundingClientRect(), r = dpr(); return { x: (e.clientX - q.left) * r, y: (e.clientY - q.top) * r }; };
  /** The parts under a point, the one in front first. */
  const under = (p: { x: number; y: number }) => { const out: string[] = []; for (const [name, b] of boxes.current) { if (!b.shown || b.pane.kind === "pan" || b.pane.kind === "bnd") continue; if (Math.abs(b.m.a * b.m.d - b.m.b * b.m.c) < 1e-9) continue; const q = DOMMatrix.fromMatrix(b.m).inverse().transformPoint(p), f = rectOf(b); if (q.x >= f.l && q.x <= f.r && q.y <= f.t && q.y >= f.b) out.unshift(name); } return out; };
  const grip = (p: { x: number; y: number }) => { const b = s.selected !== null ? boxes.current.get(s.selected) : null; if (!b?.pane.parent) return null; const near = (q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y) < 8 * dpr(); if (near(turnAt(b))) return { mode: "turn" as const, b }; const h = HANDLES.find(([x, y]) => near(handleAt(b, x, y))); return h ? { mode: "size" as const, b, h } : null; };
  const hover = (p: { x: number; y: number }) => { const g = grip(p), c = canvas.current!; if (g) { over.current = null; const i = g.mode === "size" ? (g.h[0] * g.h[1] < 0 ? 0 : !g.h[0] ? 1 : !g.h[1] ? 3 : 2) : -1; c.style.cursor = i < 0 ? "grab" : CURSOR[i]; } else { const was = over.current; over.current = under(p)[0] ?? null; c.style.cursor = over.current ? "move" : ""; if (was === over.current) return; } draw.current(); };
  const down = (e: React.PointerEvent) => {
    const p = at(e); canvas.current!.setPointerCapture(e.pointerId); canvas.current!.focus(); if (e.button) { held.current = { mode: "pan", p: { x: e.clientX, y: e.clientY } }; return; } const g = grip(p); s.clock.play(false); if (g) { held.current = { ...g, p, key: gesture(), v: { trans: [...g.b.v.trans], size: [...g.b.v.size], rot: [...g.b.v.rot], scale: [...g.b.v.scale] } }; return; }
    const list = under(p), on = s.selected !== null && list.includes(s.selected), b = on ? boxes.current.get(s.selected!)! : list[0] ? boxes.current.get(list[0])! : null; if (!b) { s.select(null); return; } if (!on) s.select(b.pane.name);
    held.current = { mode: "move", b, p, key: gesture(), /** A click without moving goes to what is behind. */ next: on && list.length > 1 ? list[(list.indexOf(s.selected!) + 1) % list.length] : null, v: { trans: [...b.v.trans] } };
  };
  const move = (e: React.PointerEvent) => {
    const h = held.current, p = at(e); if (!h) { hover(p); return; } if (h.mode === "pan") { const k = look.current; k.x += e.clientX - h.p.x; k.y += e.clientY - h.p.y; k.free = true; h.p = { x: e.clientX, y: e.clientY }; draw.current(); return; }
    if (!h.going && Math.hypot(p.x - h.p.x, p.y - h.p.y) < 3 * dpr()) return; h.going = true; const name = h.b.pane.name, inv = DOMMatrix.fromMatrix(h.mode === "size" ? h.b.m : h.b.parent).inverse(), a = inv.transformPoint(h.p), q = inv.transformPoint(p); let dx = q.x - a.x, dy = q.y - a.y; const to = (list: [string, number][], label: string) => now.current.setValues(`${label} ${name}`, list.map(([id, value]) => ({ v: V[id], name, value })), h.key), round = (n: number) => (e.altKey ? Math.round(n * 100) / 100 : Math.round(n));
    if (h.mode === "move") { if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } const list: [string, number][] = [["x", round(h.v.trans[0] + dx)], ["y", round(h.v.trans[1] + dy)]]; to(list.filter(([, v], i) => v !== h.v.trans[i] || h.moved), "Move"); h.moved = true; return; }
    if (h.mode === "turn") { const angle = (z: { x: number; y: number }) => Math.atan2(z.y - h.b.m.f, z.x - h.b.m.e) * 180 / Math.PI; let v = h.v.rot[2] - (angle(p) - angle(h.p)); v = e.shiftKey ? Math.round(v / 15) * 15 : Math.round(v * 10) / 10; to([["angle", v]], "Turn"); return; }
    const [hx, hy] = h.h, [w, hh] = h.v.size, hc = h.b.pane.origin % 3, vc = Math.floor(h.b.pane.origin / 3); let nw = Math.max(1, round(w + dx * hx)), nh = Math.max(1, round(hh + dy * hy)); if (e.shiftKey && hx && hy && w && hh) { const k = Math.max(nw / w, nh / hh); nw = round(w * k); nh = round(hh * k); }
    // The side across from the one that is pulled stays where it is.
    const left = -w * hc / 2 + (hx < 0 ? w - nw : 0), top = hh * vc / 2 + (hy > 0 ? nh - hh : 0), sx = (left + nw * hc / 2) * h.v.scale[0], sy = (top - nh * vc / 2) * h.v.scale[1], t = h.v.rot[2] * Math.PI / 180;
    to([...(hx ? [["w", nw] as [string, number]] : []), ...(hy ? [["h", nh] as [string, number]] : []), ["x", h.v.trans[0] + Math.cos(t) * sx - Math.sin(t) * sy], ["y", h.v.trans[1] + Math.sin(t) * sx + Math.cos(t) * sy]].filter(([id, v]) => id === "w" || id === "h" || h.moved || Math.abs((v as number) - h.v.trans[id === "x" ? 0 : 1]) > 1e-6) as [string, number][], "Size of"); h.moved = true;
  };
  const up = () => { const h = held.current; held.current = null; if (h?.mode === "move" && !h.going && h.next) s.select(h.next); };
  let parts = 0; eachPane(s.L.root, () => { parts++; });
  return <div className="flex h-full min-h-0 flex-col">
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden" style={back === "squares" ? { backgroundImage: "repeating-conic-gradient(#3a3d44 0% 25%, #2a2c32 0% 50%)", backgroundSize: "16px 16px" } : { background: back === "dark" ? "#0d0e11" : back === "light" ? "#c9ccd2" : "#565c66" }}>
      <canvas ref={canvas} data-screen tabIndex={0} className="absolute inset-0 size-full touch-none outline-none" onContextMenu={(e) => e.preventDefault()} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { held.current = null; }} onPointerLeave={() => { if (over.current) { over.current = null; draw.current(); } }} />
      {!s.lyt && <p className="pointer-events-none absolute inset-0 m-0 flex items-center justify-center p-8 text-center text-xs text-white/80">The layout these movements are for is not here. Their keys can still be changed below.</p>}
    </div>
    <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground"><span>Right button: move the picture</span><span>Wheel: zoom</span><span>Shift: straight, or same shape</span><span>Arrows: one point</span><span className="flex-1" />
      <SelectBox value={back} onChange={(e) => setBack(e.target.value)} className="h-6 w-28 text-[11px]" aria-label="Behind the screen">{BACK.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox><Hint title="Whole screen in view"><Button size="icon" variant="ghost" className="size-6" aria-label="Whole screen in view" onClick={() => { look.current.free = false; draw.current(); }}><Maximize2 /></Button></Hint></div>
  </div>;
}

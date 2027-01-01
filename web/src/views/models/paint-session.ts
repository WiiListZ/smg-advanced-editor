// Painting the textures of the model that is open: the picture being painted, the brush, and the
// strokes on the model in 3D.
import * as React from "react";
import * as THREE from "three";
import { ed } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { needMod } from "@/app/media";
import { nameInCopy } from "../../../js/core/new-model.js";
import { parseRARC } from "../../../js/formats/rarc.js";
import { parseTEX1 } from "../../../js/formats/j3d.js";
import { ModelPainter, PaintLayer } from "../../../js/editor/texture-paint.js";
import type { OpenModel } from "./state";

export type Tool = "look" | "paint" | "erase" | "fill" | "pick" | "tint" | "lighten" | "darken" | "smooth" | "hole" | "stamp";
/** The brush stays as it was when another model is opened. size: radius in points of the screen. */
export const brush = { tool: "paint" as Tool, color: [230, 57, 70] as number[], recent: [] as number[][], size: 26, hardness: 0.6, opacity: 1, tolerance: 25, stamp: null as any, outlines: true, /** Same strokes on the pictures an animation swaps with this one. */ together: true };
const changed = new EventTarget();
export function setBrush(x: Partial<typeof brush>) { Object.assign(brush, x); changed.dispatchEvent(new Event("brush")); }
export function useBrush() { const [, redraw] = React.useReducer((n) => n + 1, 0); React.useEffect(() => { changed.addEventListener("brush", redraw); return () => changed.removeEventListener("brush", redraw); }, []); return brush; }
const remember = (c: number[]) => { if (!brush.recent.some((r) => r.join() === c.join())) brush.recent = [c, ...brush.recent].slice(0, 8); };
export const LABEL: Record<Tool, string> = { look: "Look", paint: "Paint", erase: "Bring back", fill: "Fill", pick: "Pick", tint: "Tint", lighten: "Lighten", darken: "Darken", smooth: "Blur", hole: "Make see-through", stamp: "Picture" };

// Exact colours of the last pictures painted. A texture of the game keeps fewer colours than what was
// painted, and painting over the kept ones again and again would make them worse each time.
const exact: { data: Uint8Array; index: number; pixels: Uint8ClampedArray }[] = [];
const recall = (data: Uint8Array, index: number) => exact.find((x) => x.data === data && x.index === index)?.pixels || null;

export class PaintSession extends EventTarget {
  layers = new Map<number, any>(); painter: any; used = new Set<number>(); active = false; /** Where the pointer is on a texture. */ hover: { index: number; x: number; y: number } | null = null; originals: any[] | null = null; dead = false;
  constructor(public m: OpenModel) { super(); this.painter = new ModelPainter(m.asset, (i: number) => (this.active ? this.open(i) : this.layer(i))); void this.#originals(); }
  async #originals() {
    if (this.m.readOriginals) { const list = await this.m.readOriginals().catch(() => null); if (list && !this.dead) this.#take(list); return; }
    // A copy made to be unique has the pictures of the model it comes from.
    const name = this.m.name, read = (n: string) => ed.game.readOriginal(`ObjectData/${n}.arc`).catch(() => null), from = name.replace(/Own(Sky)?\d*$/, "$1"); let raw = await read(name), path = this.m.path; if (!raw && from !== name) { raw = await read(from); path = nameInCopy(path, name, from); } if (!raw || this.dead) return;
    try { const f = parseRARC(raw).files.find((x: any) => x.path.toLowerCase() === path.toLowerCase()); if (!f) return; this.#take(parseTEX1(f.data)); } catch { /* a model of the mod's own has no original */ }
  }
  #take(list: any[]) { this.originals = list; for (const [i, l] of this.layers) { const o = list[i]; if (o && !l.base) { const n = new PaintLayer(l.t, { original: o, pixels: l.pixels }); l.original = n.original; } } this.dispatchEvent(new Event("originals")); }
  layer(i: number) { let l = this.layers.get(i); if (!l) { const t = this.m.asset.model.textures[i]; if (!t) return null; l = new PaintLayer(t, { original: this.originals?.[i], pixels: recall(t.data, i) } as any); this.layers.set(i, l); } return l; }
  begin() { if (!needMod()) return false; this.active = true; this.used.clear(); return true; }
  /** The layer, ready for this stroke. */
  open(i: number) {
    const l = this.layer(i); if (!l || l.base) return l; l.begin(); this.used.add(i); const others = brush.together ? this.painter.turnsWith(i) as number[] : [];
    l.linked = others.map((k) => { const o = this.layer(k); if (!o.base) o.begin(); o.linked = null; this.used.add(k); return o; }); return l;
  }
  show(list: Iterable<number> = this.used) { for (const i of list) this.m.asset.textures[i].needsUpdate = true; this.dispatchEvent(new Event("paint")); }
  /** Starts the stroke again from nothing: for things that follow the pointer until it is let go. */
  again() { for (const i of this.used) this.layers.get(i)?.reset(); }
  cancel() { if (!this.active) return; this.active = false; for (const i of this.used) { const l = this.layers.get(i); l.reset(); l.end(); } this.show(); }
  end(label = LABEL[brush.tool]) {
    if (!this.active) return; this.active = false; const list = [...this.used].map((i) => [i, this.layers.get(i)] as [number, any]).filter(([, l]) => l.touched);
    if (list.length && ["paint", "fill", "tint"].includes(brush.tool)) { remember(brush.color); setBrush({}); }
    if (list.length && !this.m.repaint(`${label}: ${this.m.asset.model.textures[list[0][0]].name}`, list)) { for (const [, l] of list) l.reset(); } else for (const [index, l] of list) { exact.unshift({ data: l.t.data, index, pixels: new Uint8ClampedArray(l.pixels) }); }
    // Pictures of the same file that this stroke did not touch keep their exact colours too.
    if (list.length) { const data = list[0][1].t.data; for (const [i, l] of this.layers) if (!recall(data, i)) exact.unshift({ data, index: i, pixels: l.pixels }); exact.length = Math.min(exact.length, 40); for (const [i, l] of this.layers) l.t = this.m.asset.model.textures[i]; }
    for (const i of this.used) this.layers.get(i)?.end(); this.show();
  }
  /** One pass of the brush on the flat picture, radius in texels. */
  flat(i: number, x: number, y: number, radius: number) { const l = this.open(i); if (!l) return; if (brush.tool === "fill") l.fill(x, y, brush, brush.tolerance); else l.dab(x, y, radius, brush); this.show(); }
  pick(i: number, x: number, y: number) { const l = this.layer(i); if (l) setBrush({ color: l.color(x, y) }); }
  point(h: PaintSession["hover"]) { this.hover = h; this.dispatchEvent(new Event("hover")); }
}

export const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest?.("input:not([type=color]),textarea,select,[role=menu],[role=listbox]");
export const onTop = (kind: string) => dialogs.stack.filter((d) => !d.closing).at(-1)?.kind === kind;
/** Undo, redo, save and the size of the brush, while the window of this kind is in front. */
export function usePaintKeys(kind: string) {
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!onTop(kind) || typing(e)) return; const k = e.key.toLowerCase(), size = (by: number) => () => setBrush({ size: Math.max(2, Math.min(200, Math.round(brush.size * by + Math.sign(by - 1)))) });
      const go = e.ctrlKey || e.metaKey ? (k === "s" ? () => void ed.save() : k === "z" && !e.shiftKey ? () => ed.undo() : k === "y" || k === "z" ? () => ed.redo() : null) : k === "]" || k === "+" ? size(1.15) : k === "[" || k === "-" ? size(1 / 1.15) : null; if (go) { e.preventDefault(); e.stopPropagation(); go(); }
    }; window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, [kind]);
}

/** Turns the 3D view into a canvas while `on`. Returns the session, which also feeds the flat picture. */
export function usePaint(m: OpenModel | null, on: boolean, texture: number, onTexture: (i: number) => void): PaintSession | null {
  const asset = m?.asset, [session, setSession] = React.useState<PaintSession | null>(null), now = React.useRef({ m, texture, onTexture }); now.current = { m, texture, onTexture }; const { tool } = useBrush();
  if (session && m) session.m = m;
  // Painting needs the model standing still, in the pose it was made in.
  const ready = React.useRef(""), key = m ? `${m.name}|${m.path}` : ""; if (asset) ready.current = key; const still = on && !!key && ready.current === key ? key : "";
  React.useEffect(() => {
    if (!still || !m?.asset) return; const { view } = m, before = { ...m.playing }, playing = view.playing, kinds = ["bck"].filter((k) => before[k]); for (const k of kinds) m.play(k, null); view.setPlaying(false); view.seek(0); view.touched = true;
    return () => { view.setPaintButtons(false); view.setRing(null); view.canvas.style.cursor = ""; const n = now.current.m; if (n && n.name === m.name && n.path === m.path) for (const k of kinds) n.play(k, before[k]); view.setPlaying(playing); };
  }, [still, m?.view]);
  React.useEffect(() => { if (still) m!.view.setPaintButtons(tool !== "look"); }, [still, m?.view, tool]);
  React.useEffect(() => { if (!on || !asset) { setSession(null); return; } const s = new PaintSession(now.current.m!); (globalThis as any).painting = s; setSession(s); return () => { s.cancel(); s.dead = true; }; }, [on, asset]);
  React.useEffect(() => { session?.painter.want(texture); }, [session, texture]);
  React.useEffect(() => {
    if (!session || !m) return; const view = m.view, c = view.canvas as HTMLCanvasElement; let last: [number, number] | null = null, over: [number, number] | null = null, looking: [number, number] | null = null;
    const hitAt = (x: number, y: number) => { const h = view.pick(x, y); return h?.asset === session.m.asset ? h : null; }, facing = (h: any) => { const n = h.hit.face.normal.clone(); return n.dot(h.hit.point.clone().sub(view.camera.position)) > 0 ? n.negate() : n; };
    const ring = (x: number, y: number) => {
      over = [x, y]; if (brush.tool === "look") { view.setRing(null); c.style.cursor = ""; const h = hitAt(x, y); session.point(h ? session.painter.at(h.hit) : null); return h; } const h = hitAt(x, y), alt = brush.tool === "pick" || brush.tool === "fill"; if (!h) { view.setRing(null); c.style.cursor = ""; session.point(null); return null; }
      view.setRing(h.hit.point, facing(h), view.pointSize(h.hit.point) * (alt ? 4 : brush.size)); c.style.cursor = "crosshair"; session.point(session.painter.at(h.hit)); return h;
    };
    const dab = (x: number, y: number) => {
      const h = hitAt(x, y); if (!h) return; const r = view.pointSize(h.hit.point) * brush.size, n = facing(h); let axes = null;
      if (brush.tool === "stamp") { session.again(); const up = view.camera.up.clone().applyQuaternion(view.camera.quaternion); up.addScaledVector(n, -up.dot(n)).normalize(); axes = { up, right: new THREE.Vector3().crossVectors(up, n) }; }
      for (const i of session.painter.dab(h.hit.point, h.hit.face.normal, r, brush, axes)) session.used.add(i); if (!axes) { const i = session.painter.touch(h.hit, brush); if (i >= 0) session.used.add(i); }
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return; if (brush.tool === "look") { looking = [e.clientX, e.clientY]; return; } const h = hitAt(e.clientX, e.clientY); if (!h) return; const at = session.painter.at(h.hit); e.preventDefault(); e.stopImmediatePropagation(); c.focus(); if (!at) return;
      if (at.index !== now.current.texture) now.current.onTexture(at.index); if (e.altKey || brush.tool === "pick") { session.pick(at.index, at.x, at.y); if (brush.tool === "pick") setBrush({ tool: "paint" }); return; }
      if (brush.tool === "stamp" && !brush.stamp) return; if (!session.begin()) return; c.setPointerCapture(e.pointerId); last = [e.clientX, e.clientY];
      if (brush.tool === "fill") { session.flat(at.index, at.x, at.y, 1); last = null; session.end(); return; } dab(...last); session.show();
    };
    const move = (e: PointerEvent) => {
      if (e.buttons & 6) { view.setRing(null); return; } ring(e.clientX, e.clientY); if (!last || !session.active) return; e.stopImmediatePropagation();
      if (brush.tool === "stamp") { last = [e.clientX, e.clientY]; dab(...last); session.show(); return; }
      const dx = e.clientX - last[0], dy = e.clientY - last[1], step = Math.max(1.5, brush.size * 0.25), n = Math.floor(Math.hypot(dx, dy) / step); if (!n) return; const [x0, y0] = last;
      for (let i = 1; i <= n; i++) { const k = i * step / Math.hypot(dx, dy); last = [x0 + dx * k, y0 + dy * k]; dab(...last); } session.show();
    };
    const up = (e: PointerEvent) => {
      if (looking) { const [x, y] = looking; looking = null; if (Math.hypot(e.clientX - x, e.clientY - y) > 4) return; const h = hitAt(e.clientX, e.clientY), at = h && session.painter.at(h.hit); if (at) { now.current.onTexture(at.index); view.blink((d: any) => d.mat === h.draw?.mat); } return; }
      if (!last) return; last = null; e.stopImmediatePropagation(); if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId); session.end(); }, stop = () => { last = null; session.cancel(); }, leave = () => { over = null; view.setRing(null); session.point(null); }, twice = (e: Event) => e.stopImmediatePropagation(), menu = (e: Event) => e.preventDefault(), again = () => { if (over) ring(...over); };
    const key = (e: KeyboardEvent) => {
      if (!typing(e) && onTop("textures") && e.key === "Escape" && session.active) { e.preventDefault(); e.stopPropagation(); stop(); }
    };
    const list: [string, any][] = [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointercancel", stop], ["pointerleave", leave], ["dblclick", twice], ["contextmenu", menu]]; for (const [n, f] of list) c.addEventListener(n, f, { capture: true }); window.addEventListener("keydown", key, true); changed.addEventListener("brush", again);
    return () => { for (const [n, f] of list) c.removeEventListener(n, f, { capture: true }); window.removeEventListener("keydown", key, true); changed.removeEventListener("brush", again); };
  }, [session, m?.view]);
  return session;
}

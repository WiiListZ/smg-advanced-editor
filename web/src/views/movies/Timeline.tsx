// The time line of a movie: the clips one after the other with small pictures, words, subtitles of the game, sounds.
import * as React from "react";
import { Captions, Film, Music, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { MenuAt } from "@/app/menu-at";
import type { Action } from "@/app/context-actions";
import { Hint } from "@/app/common";
import { drawFit, pictureAt, rowOf, shapeOf, type Cut, type Source } from "@/app/movie";
import { useMovies, type Picked } from "@/app/movie-edit";
import { clock, usePlayer } from "@/app/player";
import { placeFor } from "../../../js/core/movie-cut.js";
import { Copy, Scissors, Trash2 } from "lucide-react";

const HEAD = 92, ROWS = { clip: 62, text: 26, subtitle: 26, sound: 38 }, MIN = 0.004, MAX = 12;
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

// Small pictures, made one at a time and kept.
const shots = new Map<string, HTMLCanvasElement>(), wanted: { key: string; s: Source; at: number; fps: number; shape: number; done: () => void }[] = []; let working = false; const seekers = new WeakMap<Source, HTMLVideoElement>();
async function work() {
  if (working) return; working = true;
  for (let job = wanted.shift(); job; job = wanted.shift()) { const { key, s, at, fps, shape, done } = job; if (!shots.has(key)) try { const c = document.createElement("canvas"), w = c.width = Math.round(58 * shape); c.height = 58; const g = c.getContext("2d")!;
    if (s.movie) { const b = await pictureAt(s.movie, Math.floor(at / fps * s.movie.header.fps)); drawFit(g, b, s.width, s.height, w, 58, "bars", shape); b.close(); } else if (s.image) drawFit(g, s.image, s.width, s.height, w, 58, "bars", shape);
    else if (s.video) { let v = seekers.get(s); if (!v) { v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.src = s.video.currentSrc || s.video.src; seekers.set(s, v); await new Promise<void>((r) => { v!.onloadeddata = () => r(); v!.onerror = () => r(); }); } await new Promise<void>((r) => { const t = setTimeout(r, 1500); v!.onseeked = () => { clearTimeout(t); r(); }; v!.currentTime = Math.min(v!.duration - 0.01, (at + 0.5) / fps); }); drawFit(g, v, s.width, s.height, w, 58, "bars", shape); }
    else { g.fillStyle = "#000"; g.fillRect(0, 0, w, 58); } if (shots.size > 500) shots.delete(shots.keys().next().value!); shots.set(key, c); } catch { /* the source is closed */ } done(); }
  working = false;
}
/** A picture of a clip every so often, for as wide as it is. */
function Strip({ source, from, frames, width, fps, shape }: { source: Source; from: number; frames: number; width: number; fps: number; shape: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null), [, more] = React.useReducer((x) => x + 1, 0), w = Math.max(1, Math.min(4000, Math.round(width))), one = Math.round(58 * shape), n = Number.isFinite(source.frames) ? Math.max(1, Math.min(40, Math.ceil(w / one))) : 1, keys = Array.from({ length: n }, (_, i) => { const at = Number.isFinite(source.frames) ? Math.floor(from + (i / n) * frames) : 0; return { at, key: `${source.id}|${source.name}|${one}|${at}` }; }), sign = keys.map((k) => k.key).join();
  React.useEffect(() => { let live = true; const t = setTimeout(() => { for (const k of keys) if (!shots.has(k.key)) wanted.push({ key: k.key, s: source, at: k.at, fps, shape, done: () => { if (live) more(); } }); void work(); }, 120); return () => { live = false; clearTimeout(t); }; }, [sign]);
  React.useEffect(() => { const c = ref.current; if (!c) return; const g = c.getContext("2d")!; g.clearRect(0, 0, w, 58); for (let x = 0; x < w; x += one) { const s = shots.get(keys[Math.min(n - 1, Math.floor((x / w) * n))].key); if (s) g.drawImage(s, x, 0); } });
  return <canvas ref={ref} width={w} height={58} className="pointer-events-none absolute inset-0 h-full" style={{ width }} />;
}
/** How loud a sound is along the way. */
function Wave({ pcm, from, frames, width, fps }: { pcm: Int16Array[]; from: number; frames: number; width: number; fps: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null), w = Math.max(1, Math.min(4000, Math.round(width)));
  React.useEffect(() => { const c = ref.current; if (!c) return; const g = c.getContext("2d")!, x = pcm[0], a = from * 32000 / fps, step = frames * 32000 / fps / w; g.clearRect(0, 0, w, 32); g.fillStyle = "rgba(255,255,255,0.38)"; for (let i = 0; i < w; i++) { let top = 0; const s = Math.floor(a + i * step), e = Math.min(x.length, Math.floor(a + (i + 1) * step)); for (let k = s; k < e; k += Math.max(1, (e - s) >> 4)) top = Math.max(top, Math.abs(x[k])); const h = Math.max(1, (top / 32768) * 30); g.fillRect(i, 16 - h / 2, 1, h); } }, [pcm, from, frames, w, fps]);
  return <canvas ref={ref} width={w} height={32} className="pointer-events-none absolute inset-0 h-full" style={{ width }} />;
}

type Kind = NonNullable<Picked>["kind"];
type Drag = { mode: "head" | "move" | "start" | "end" | "clip"; kind?: Kind; id?: string; x: number; from: number; frames: number; moved: boolean; was: Cut };
export function Timeline() {
  const m = useMovies(); usePlayer(); const cut = m.cut, fps = m.fps, total = m.length, area = React.useRef<HTMLDivElement>(null), [width, setWidth] = React.useState(700), [scale, setScale] = React.useState<number | null>(null), drag = React.useRef<Drag | null>(null), [drop, setDrop] = React.useState<{ id: string; x: number; index: number } | null>(null), [menu, setMenu] = React.useState<{ x: number; y: number; items: Action[] } | null>(null);
  React.useLayoutEffect(() => { const el = area.current; if (!el) return; const o = new ResizeObserver(() => setWidth(el.clientWidth)); o.observe(el); setWidth(el.clientWidth); return () => o.disconnect(); }, []);
  React.useEffect(() => setScale(null), [m.path, m.isNew]);
  const fit = (width - HEAD - 60) / Math.max(total, fps * 10), px = Math.max(MIN, Math.min(MAX, scale ?? fit)), at = (f: number) => HEAD + f * px, frameAt = (x: number) => { const r = area.current!.getBoundingClientRect(); return Math.max(0, Math.min(total, Math.round((x - r.left + area.current!.scrollLeft - HEAD) / px))); };
  const wheel = (e: React.WheelEvent) => { const el = area.current!; if (!e.ctrlKey && !e.altKey) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY; return; } const f = frameAt(e.clientX), next = Math.max(fit * 0.9, Math.min(MAX, px * (e.deltaY < 0 ? 1.25 : 0.8))), off = e.clientX - el.getBoundingClientRect().left; setScale(next); requestAnimationFrame(() => { el.scrollLeft = HEAD + f * next - off; }); };
  React.useEffect(() => { const el = area.current; if (!el) return; const stop = (e: WheelEvent) => { if (e.ctrlKey) e.preventDefault(); }; el.addEventListener("wheel", stop, { passive: false }); return () => el.removeEventListener("wheel", stop); }, []);
  React.useEffect(() => { const el = area.current; if (!el || !m.playing) return; const x = at(m.at); if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft + HEAD) el.scrollLeft = x - HEAD - 40; });
  const row = rowOf(cut), edges = [0, total, m.head, ...row.map((r) => r.start)], near = (f: number, skip = -1) => { const e = edges.filter((x) => x !== skip).find((x) => Math.abs(x - f) * px < 7); return e ?? f; };

  const down = (e: React.PointerEvent, d: Partial<Drag> & { mode: Drag["mode"] }) => {
    if (e.button) return; e.stopPropagation(); setMenu(null); area.current!.setPointerCapture(e.pointerId); const it = d.kind ? m.item({ kind: d.kind, id: d.id! }) : null, clip = d.kind === "clip"; drag.current = { x: e.clientX, from: clip ? m.startOf(d.id!) : it?.at ?? 0, frames: it?.frames ?? 0, moved: false, was: m.cut, ...d }; m.endMerge();
    if (d.kind) m.select(d.kind, d.id!); if (d.mode === "head") { m.pause(); m.seek(frameAt(e.clientX)); }
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return; if (d.mode === "head") { m.seek(frameAt(e.clientX)); return; } if (!d.moved && Math.abs(e.clientX - d.x) < 4) return; d.moved = true; const by = (e.clientX - d.x) / px;
    if (d.mode === "clip") { const x = frameAt(e.clientX); setDrop({ id: d.id!, x: e.clientX, index: placeFor(cut, d.id!, x) }); return; }
    if (d.kind === "clip") { const to = d.mode === "start" ? near(d.from + by, d.from) - d.from : near(d.from + d.frames + by, d.from + d.frames) - d.from - d.frames, side = d.mode as "start" | "end"; m.trimFrom(d.was, d.id!, side, Math.round(to)); const now = m.item(); if (now) m.seek(m.startOf(now.id) + (side === "end" ? now.frames - 1 : 0)); return; }
    if (d.mode === "move") { const s = near(d.from + by), end = near(d.from + d.frames + by); m.change(d.id!, { at: Math.max(0, Math.round(s !== d.from + by ? s : end !== d.from + d.frames + by ? end - d.frames : d.from + by)) }, "at"); return; }
    if (d.mode === "end") { const s = m.item({ kind: d.kind!, id: d.id! }), most = d.kind === "sound" ? (m.sources.get(s.source)?.frames ?? Infinity) - s.from : Infinity; m.change(d.id!, { frames: Math.max(3, Math.min(most, Math.round(near(d.from + d.frames + by) - d.from))) }, "end"); return; }
    const s = m.item({ kind: d.kind!, id: d.id! }), to = Math.max(0, Math.min(d.from + d.frames - 3, Math.round(near(d.from + by)))), sound = d.kind === "sound"; const from = sound ? s.from + (to - s.at) : 0; if (sound && from < 0) return; m.change(d.id!, { at: to, frames: d.from + d.frames - to, ...(sound ? { from } : {}) }, "start");
  };
  const up = (e: React.PointerEvent) => { const d = drag.current; drag.current = null; try { area.current!.releasePointerCapture(e.pointerId); } catch { /* not held */ } if (d?.mode === "clip" && d.moved && drop) m.move(d.id!, drop.index); else if (d?.mode === "clip" && d && !d.moved) m.seek(frameAt(e.clientX)); setDrop(null); m.endMerge(); };
  const right = (e: React.MouseEvent, kind: Kind, id: string) => { e.preventDefault(); e.stopPropagation(); m.select(kind, id); if (kind === "clip") m.seek(frameAt(e.clientX)); setMenu({ x: e.clientX, y: e.clientY, items: [...(kind === "clip" ? [{ label: "Cut here", icon: Scissors, shortcut: "S", onSelect: () => m.split() }] : []), ...(kind !== "subtitle" ? [{ label: "Another one like this", icon: Copy, shortcut: "Ctrl+D", onSelect: () => m.duplicate() }] : []), { label: "Remove", icon: Trash2, shortcut: "Delete", onSelect: () => m.removeSelected() }] as Action[] }); };

  const step = STEPS.find((s) => s * fps * px > 70) || 600, marks = Array.from({ length: Math.min(400, Math.ceil(Math.max(total, (width - HEAD) / px) / fps / step) + 1) }, (_, i) => i * step), picked = (kind: Kind, id: string) => m.selected?.kind === kind && m.selected.id === id;
  const bar = (kind: Kind, x: { id: string; at: number; frames: number }, label: React.ReactNode, color: string, inside?: React.ReactNode) => <div key={x.id} data-bar={kind} onPointerDown={(e) => down(e, { mode: "move", kind, id: x.id })} onContextMenu={(e) => right(e, kind, x.id)} className={cn("absolute inset-y-[2px] cursor-grab overflow-hidden rounded border text-[11px]", color, picked(kind, x.id) ? "border-white" : "border-transparent")} style={{ left: at(x.at), width: Math.max(8, x.frames * px) }}>{inside}<span className="pointer-events-none relative block truncate px-2 leading-[20px]">{label}</span>{(["start", "end"] as const).map((s) => <span key={s} onPointerDown={(e) => down(e, { mode: s, kind, id: x.id })} className={cn("absolute inset-y-0 w-1.5 cursor-ew-resize hover:bg-white/50", s === "start" ? "left-0" : "right-0")} />)}</div>;
  const line = (kind: keyof typeof ROWS, Icon: any, label: string, hint: string, children: React.ReactNode, empty: string) => <div className="relative border-b border-border/60" style={{ height: ROWS[kind] }}><Hint title={label} text={hint}><div className="sticky left-0 z-10 flex h-full items-center gap-1.5 border-r bg-background px-2 text-[11px] text-muted-foreground" style={{ width: HEAD - 6 }}><Icon className="size-3.5 shrink-0" />{label}</div></Hint>{children}{empty && <span className="pointer-events-none absolute top-0 flex h-full items-center text-[11px] text-muted-foreground/60" style={{ left: HEAD + 8 }}>{empty}</span>}</div>;
  const moving = drop && row.filter((r) => r.clip.id !== drop.id), place = drop && moving ? (drop.index < moving.length ? moving[drop.index] : null) : null, dropX = drop ? (place ? place.start - (row.find((r) => r.clip.id === drop.id)!.start < place.start ? 0 : 0) : total) : 0;
  return (
    <div className="relative shrink-0 border-t bg-background">
      <div ref={area} data-movie-line className="overflow-x-auto overflow-y-hidden outline-none" onWheel={wheel} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div className="relative select-none" style={{ width: Math.max(width, HEAD + total * px + 60) }}>
          <div className="relative h-6 cursor-ew-resize border-b text-[10px] text-muted-foreground" onPointerDown={(e) => down(e, { mode: "head" })}><span className="sticky left-0 z-10 block h-full border-r bg-background" style={{ width: HEAD - 6 }} />{marks.map((t) => <span key={t} className="pointer-events-none absolute bottom-0 h-2 border-l border-border pl-1 leading-[8px]" style={{ left: at(t * fps) }}><span className="absolute -top-2.5 left-1 tabular-nums">{step < 1 ? `${t.toFixed(1)}s` : clock(t)}</span></span>)}</div>
          {line("clip", Film, "Picture", "What is seen, one after the other. Drag a clip to another place, or its ends to make it shorter.", row.map(({ clip: c, start }) => { const s = m.sources.get(c.source)!; return <div key={c.id} data-clip={c.id} onPointerDown={(e) => down(e, { mode: "clip", kind: "clip", id: c.id })} onContextMenu={(e) => right(e, "clip", c.id)} className={cn("absolute inset-y-[2px] cursor-grab overflow-hidden rounded border bg-[#1d2733]", picked("clip", c.id) ? "z-[1] border-white" : "border-black/70", drop?.id === c.id && "opacity-40")} style={{ left: at(start), width: Math.max(3, c.frames * px) }}>{s && <Strip source={s} from={c.from} frames={c.frames} width={Math.max(3, c.frames * px)} fps={fps} shape={shapeOf(cut.height)} />}
            {c.frames * px > 50 && <span className="pointer-events-none absolute bottom-0.5 left-1 max-w-[calc(100%-8px)] truncate rounded bg-black/65 px-1 text-[10px] text-white">{s?.name} · {(c.frames / fps).toFixed(1)}s</span>}{(["start", "end"] as const).map((e) => <span key={e} data-trim={e} onPointerDown={(ev) => down(ev, { mode: e, kind: "clip", id: c.id })} className={cn("absolute inset-y-0 cursor-ew-resize hover:bg-white/60", c.frames * px > 30 ? "w-2" : "w-1", e === "start" ? "left-0" : "right-0")} />)}</div>; }), total ? "" : "Add a video, a picture or a movie of the game")}
          {line("text", Type, "Words", "Words that are part of the picture: the same for every language.", cut.texts.map((t) => bar("text", t, t.text || "(empty)", "bg-violet-900/80")), cut.texts.length ? "" : total ? "" : " ")}
          {m.canSubtitle && line("subtitle", Captions, "Subtitles", "What the game itself writes under the movie, in the language of the player.", cut.subtitles.map((t) => bar("subtitle", t, m.words.get(t.message)?.text || t.message, "bg-emerald-900/80")), "")}
          {line("sound", Music, "Sounds", "Music, voices and sounds besides those of the clips.", cut.sounds.map((s) => { const from = m.sources.get(s.source); return bar("sound", s, from?.name || "Sound", "bg-sky-950", from?.pcm ? <Wave pcm={from.pcm} from={s.from} frames={s.frames} width={s.frames * px} fps={fps} /> : null); }), "")}
          {drop && <span className="pointer-events-none absolute z-20 w-0.5 bg-amber-300" style={{ left: at(dropX) - 1, top: 24, height: ROWS.clip }} />}
          {total > 0 && <span data-movie-head className="pointer-events-none absolute inset-y-0 z-20 w-px bg-red-400" style={{ left: at(m.playing ? m.at : Math.min(m.head, total)) }}><span className="absolute -left-[5px] top-0 size-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-red-400" /></span>}
        </div>
      </div>
      <MenuAt at={menu} items={menu?.items || []} onClose={() => setMenu(null)} />
    </div>
  );
}

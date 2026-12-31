// The line of time of an animation with its sounds, one bar for each. A bar is dragged to another moment and keeps
// its length, which is changed at its two ends. A sound lasts as long as its recording; when it is given another length
// the game holds it: it cuts a longer recording and plays a shorter one again and again (measured in Galaxy 2). Such a
// sound is blue. After the end of the animation there is some room, to see what goes past it.
import * as React from "react";
import { ClipboardPaste, Copy, CopyPlus, Keyboard, Pause, Play, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Hint } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { fileName } from "../../../js/data/animation-names.js";
import { animFrame } from "../../../js/formats/j3danim.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { hear } from "./sounds";

export interface Item { key: string; when: "animation" | "action" | "asked"; trigger: string; effect: string | null; goesOn: boolean; start: number; end: number | null; joint: string; volume: number; pitch: number; row?: any; bas?: { path: string; index: number; sound: any } }
export interface Anim { name: string; path: string | null; frames: number }
/** What can be done with the sound that is chosen, and with the one that was copied. */
export interface Edits { add: () => void; duplicate: () => void; copy: () => void; cut: () => void; paste: (at?: number) => void; remove: () => void; canAdd: boolean; canPaste: boolean }
export const soundTitle = (i: Item) => (i.effect ? effectTitle(i.effect) : "A sound the game does not have");
/** Is this effect made to go on, like an engine? */
export const lasts = (effect: string | null) => /_LV_/.test(effect || "");
/** How long its recording is, in frames; 0 when it has a loop, and never ends. */
export const recordingOf = (i: Item, s: any) => (i.effect && s ? s.length(i.effect) / (i.pitch || 1) : 0) * 60;
/** How long a sound is heard, in frames. length: that of its animation. */
export const lastsFor = (i: Item, length: number, s: any) => (i.goesOn ? (i.end ?? Math.max(length, i.start + 1)) - i.start : Math.max(1, recordingOf(i, s)));
/** A short tune always plays to its end. */
export const canHold = (i: Item) => i.row?.SoundType !== 8;

type Part = "all" | "start" | "end";
/** Where a sound is: from, to (null: until the animation ends) and whether it is held. */
type Place = [number, number | null, boolean];
export function SoundLine({ view, anim, anims, loud, asset, s, items, chosen, frame: at, free, edits, onAnim, onChoose, onMove, onMenu }: {
  view: any; anim: Anim | null; anims: Anim[]; loud: Anim[]; asset: any; s: any; items: Item[]; chosen: string | null; frame: React.MutableRefObject<number>;
  /** Whether a key is for this window. */ free: (e: KeyboardEvent) => boolean; edits: Edits; onAnim: (name: string) => void; onChoose: (i: Item) => void; onMove: (i: Item, start: number, end: number | null, goesOn: boolean, key: string) => void; onMenu: (e: React.MouseEvent, i: Item | null, at: number) => void;
}) {
  const [frame, setFrame] = React.useState(0), [playing, setPlaying] = React.useState(false), line = React.useRef<HTMLDivElement>(null), drag = React.useRef<{ i: Item; x: number; start: number; end: number; part: Part; to: Place | null; id: number } | null>(null), [ghost, setGhost] = React.useState<{ key: string; start: number; end: number; goesOn: boolean } | null>(null), length = Math.max(1, anim?.frames || 1), now = React.useRef(items); now.current = items;
  // While it plays, every sound starts when the animation gets to it, as in the game.
  React.useEffect(() => {
    if (!view) return; let last = -1, drawn = 0; const on = new Map<string, () => void>(), quiet = () => { on.forEach((f) => f()); on.clear(); }, lead = asset.anims.bck, ends = !!lead && lead.loop < 2;
    const tick = () => {
      const f = lead ? animFrame(lead, view.time) : 0, back = f < last; at.current = f; const passed = (x: number) => (back ? x > last || x <= f : x > last && x <= f);
      for (const i of now.current) { if (!i.effect || !s) continue; if (!i.goesOn) { if (passed(i.start)) hear(s, i.effect, { volume: i.volume, pitch: i.pitch, goesOn: false }); continue; } const inside = f >= i.start && f < (i.end ?? Infinity); if (inside && !on.has(i.key)) on.set(i.key, hear(s, i.effect, { volume: i.volume, pitch: i.pitch, held: true })); else if (!inside && on.has(i.key)) { on.get(i.key)!(); on.delete(i.key); } }
      last = f; const t = performance.now(); if (t - drawn > 40) { drawn = t; setFrame(f); } if (ends && view.time >= lead.duration) view.setPlaying(false); // it stops where the animation does
    }, state = () => { setPlaying(view.playing); if (!view.playing) { quiet(); last = -1; if (lead) { at.current = animFrame(lead, view.time); setFrame(at.current); } } else last = (lead ? animFrame(lead, view.time) : 0) - 0.001; };
    view.addEventListener("tick", tick); view.addEventListener("playing", state); state(); return () => { quiet(); view.removeEventListener("tick", tick); view.removeEventListener("playing", state); };
  }, [view, asset, s, anim?.path]);
  const within = (f: number) => Math.max(0, Math.min(length, f)), seek = (f: number) => { view.setPlaying(false); view.seek(within(f)); at.current = within(f); setFrame(within(f)); }, toggle = () => { if (!playing && asset.anims.bck && asset.anims.bck.loop < 2 && view.time >= length - 1) view.time = 0; view.setPlaying(!playing); };
  // How much the line shows: the whole animation and a little room, or more, a quarter at a time, when a sound goes past the end.
  const reach = Math.max(length, ...items.map((i) => (i.goesOn ? i.start + lastsFor(i, length, s) : i.start + Math.min(length / 4, lastsFor(i, length, s))))) / length, span = length * (reach <= 1 ? 1.06 : Math.ceil(reach * 4 + 0.1) / 4), frameAt = (x: number) => { const r = line.current!.getBoundingClientRect(); return (x - r.left) / r.width * span; }, lanes = [...items].sort((a, b) => a.start - b.start), picked = items.find((i) => i.key === chosen) || null, silent = !anim?.path;
  /** Moves a sound, or one of its two ends. near: how many frames from the length of its recording count as that length. */
  const moved = (i: Item, part: Part, from: number, to: number, by: number, near = 0.5): Place => {
    if (part === "start") { const a = Math.max(0, Math.min(Math.min(to, Math.max(length, from)) - 1, Math.round(from + by))); return a === from ? [i.start, i.end, i.goesOn] : [a, i.goesOn ? i.end : to >= length ? null : Math.round(to), true]; }
    if (part === "end") {
      const want = to + by, own = recordingOf(i, s), whole = from + own; if (own && !lasts(i.effect) && (Math.abs(want - whole) <= near || (whole >= span && want >= span - near))) return [from, i.goesOn ? null : i.end, false]; // as long as its recording: it is not held
      const b = Math.max(from + 1, Math.min(length, Math.round(want))); return [from, b >= length ? null : b, true];
    }
    const a = Math.max(0, Math.min(Math.max(length - 1, from), Math.round(from + by))); const b = to + a - from; return [a, !i.goesOn || a === from ? i.end : b === length ? null : b, i.goesOn];
  }, differs = (i: Item, [a, b, on]: Place) => a !== i.start || b !== i.end || on !== i.goesOn, holds = (i: Item) => canHold(i) && !!i.effect && i.start < length;
  const nudge = (i: Item, part: Part, by: number) => { const to = i.start + lastsFor(i, length, s); if (part === "end" && by > 0 && !i.goesOn && to >= length) return; const p = moved(i, part, i.start, to, by); if (differs(i, p)) onMove(i, ...p, `keys:${part}:${i.trigger}:${i.effect}`); if (part !== "end") seek(p[0]); };
  const key = React.useRef((_: KeyboardEvent): boolean => false); key.current = (e) => {
    const step = e.shiftKey ? 10 : 1, ctrl = e.ctrlKey || e.metaKey, side = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (e.altKey) return false;
    if (side && ctrl) { if (picked) nudge(picked, "all", side * step); return !!picked; } if (ctrl) return false; if (side) { seek(Math.round(at.current) + side * step); return true; }
    if (e.key === "Home" || e.key === "End") { seek(e.key === "Home" ? 0 : length); return true; } if (e.code === "Comma" || e.code === "Period") { const can = !!picked && holds(picked); if (can) nudge(picked!, "end", (e.code === "Comma" ? -1 : 1) * step); return can; }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { const n = lanes.indexOf(picked!), to = lanes[n < 0 ? 0 : n + (e.key === "ArrowUp" ? -1 : 1)]; if (to) { onChoose(to); seek(to.start); } return true; }
    if (e.code === "Space" && !(e.target as HTMLElement).closest?.("button")) { toggle(); return true; } return false;
  };
  React.useEffect(() => { if (silent) return; const f = (e: KeyboardEvent) => { if (free(e) && key.current(e)) { e.preventDefault(); e.stopPropagation(); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); });
  // The one that is chosen is brought into sight, up and down only.
  React.useEffect(() => { const el = chosen && line.current?.querySelector<HTMLElement>(`[data-lane="${CSS.escape(chosen)}"]`), box = line.current?.parentElement; if (!el || !box || drag.current) return; const top = el.offsetTop; if (top - 21 < box.scrollTop) box.scrollTop = top - 21; else if (top + 24 > box.scrollTop + box.clientHeight) box.scrollTop = top + 24 - box.clientHeight; }, [chosen, items]);
  if (silent) return <div className="flex h-10 shrink-0 items-center gap-2 border-t px-3 text-xs text-muted-foreground">{anim ? "This animation is kept in another archive." : "It has no animations: its sounds are heard when its program asks for them."}</div>;
  const step = length / 60 > 12 ? 5 : length / 60 > 5 ? 1 : length / 60 > 1.5 ? 0.5 : 0.1, marks = Array.from({ length: Math.floor(length / 60 / step) + 1 }, (_, k) => k * step), share = (f: number) => `${f / span * 100}%`;
  const tool = (Icon: any, label: string, text: string, shortcut: string, run: () => void, off: boolean, name: string) => <Hint title={label} text={text} shortcut={shortcut}><Button size="icon" variant="ghost" className="size-7" aria-label={label} disabled={off} data-line-tool={name} onClick={run}><Icon /></Button></Hint>;
  return (
    <div className="shrink-0 border-t" data-sound-line={anim!.name}>
      <div className="flex h-10 items-center gap-1 px-2">
        <Hint title={playing ? "Pause" : "Play"} text="The animation, with its sounds." shortcut="Space"><Button size="icon" variant="secondary" className="size-7" aria-label={playing ? "Pause" : "Play"} data-play-sounds onClick={toggle}>{playing ? <Pause /> : <Play />}</Button></Hint>
        <SelectBox value={anim!.name} onChange={(e) => { view.setPlaying(false); onAnim(e.target.value); }} className="mx-1 h-7 w-56" aria-label="Animation">{loud.length > 0 && loud.filter((a) => a.path).map((a) => <option key={a.name} value={a.name}>{fileName(a.name)}</option>)}{anims.filter((a) => a.path && !loud.includes(a)).map((a) => <option key={a.name} value={a.name}>{`${fileName(a.name)} (silent)`}</option>)}</SelectBox>
        {tool(Plus, "Add a sound", "Where the white line is.", "A", edits.add, !edits.canAdd, "add")}
        {tool(CopyPlus, "Duplicate", "Another one like the sound that is chosen, a little later.", "Ctrl+D", edits.duplicate, !picked || !edits.canAdd, "duplicate")}
        {tool(Copy, "Copy", "Then paste it in this animation, in another one or in another object.", "Ctrl+C", edits.copy, !picked, "copy")}
        {tool(ClipboardPaste, "Paste", "Where the white line is.", "Ctrl+V", () => edits.paste(), !edits.canPaste, "paste")}
        {tool(Trash2, "Delete", "The sound that is chosen.", "Delete", edits.remove, !picked, "delete")}
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">{(frame / 60).toFixed(2)} / {(length / 60).toFixed(2)} s</span>
      </div>
      <div className="max-h-44 overflow-y-auto border-t"><div ref={line} className="relative mx-4 cursor-pointer select-none overflow-clip touch-none" style={{ height: 20 + Math.max(1, lanes.length) * 22 + 4 }} onContextMenu={(e) => { const f = Math.min(length - 1, Math.max(0, Math.round(frameAt(e.clientX)))); seek(f); onMenu(e, null, f); }} onPointerDown={(e) => { if (drag.current || e.button) return; e.currentTarget.setPointerCapture(e.pointerId); seek(frameAt(e.clientX)); }} onPointerMove={(e) => { if (!drag.current && e.buttons & 1 && e.currentTarget.hasPointerCapture(e.pointerId)) seek(frameAt(e.clientX)); }}>
        <span className="pointer-events-none absolute inset-y-0 right-0 border-l border-border bg-muted/40 pl-1 text-[10px] leading-5 text-muted-foreground" style={{ left: share(length) }} data-after-end>End</span>
        {marks.map((t) => <span key={t} className="pointer-events-none absolute inset-y-0 border-l border-border/60 pl-1 text-[10px] leading-5 text-muted-foreground" style={{ left: share(t * 60) }}>{t < length / 60 * 0.96 ? `${Math.round(t * 10) / 10}` : ""}</span>)}
        {lanes.map((i, n) => {
          const g = ghost?.key === i.key ? ghost : null, start = g?.start ?? i.start, on = g ? g.goesOn : i.goesOn, long = Math.min(g ? g.end - g.start : lastsFor(i, length, s), Math.max(1, span - start)), own = recordingOf(i, s), again = on && own > 0 && i.effect && !s.effect(i.effect).waves.some((w: any) => w.loop) ? Math.ceil(long / own - 0.01) - 1 : 0;
          const down = (part: Part) => (e: React.PointerEvent) => { if (e.button) return; e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); const all = i.start + lastsFor(i, length, s); drag.current = { i, x: frameAt(e.clientX), start: i.start, end: part === "end" ? Math.min(span, all) : all, part, to: null, id: Date.now() }; onChoose(i); };
          const move = (e: React.PointerEvent) => { const d = drag.current; if (!d || d.i.key !== i.key) return; const by = Math.round(frameAt(e.clientX) - d.x); if (!d.to && !by) return; const near = 5 / line.current!.clientWidth * span, p = moved(i, d.part, d.start, d.end, by, near), [a, b, held] = p, to = d.part === "all" ? d.end + a - d.start : d.part === "end" ? (held ? b ?? length : a + own) : d.end; d.to = p; setGhost({ key: i.key, start: a, end: to, goesOn: held }); seek(d.part === "end" ? to : a); };
          const up = () => { const d = drag.current; drag.current = null; setGhost(null); if (d?.to && differs(i, d.to)) onMove(i, ...d.to, `${d.id}`); };
          // The ends can be taken a little outside the bar too: that of a short sound is only a few pixels wide.
          const end = (part: "start" | "end") => <span data-lane-end={part} title="Drag it to change how long the sound is heard" onPointerDown={down(part)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} className={cn("group absolute inset-y-0 w-[calc(4px+min(30%,6px))] cursor-ew-resize", part === "start" ? "-left-1" : "-right-1")}><span className={cn("pointer-events-none absolute inset-y-0 w-[3px]", part === "start" ? "left-1 rounded-l-sm" : "right-1 rounded-r-sm", on ? "bg-sky-200/50 group-hover:bg-sky-100" : "bg-amber-200/50 group-hover:bg-amber-100")} /></span>;
          return <div key={i.key} title={`${soundTitle(i)}. Drag it to change when it is heard${holds(i) ? ", and its ends to change for how long" : i.start >= length ? ". It is heard where the animation ends: drag its start back to give it a length" : ". It always plays to its end"}.`} data-lane={i.key} data-held={on ? "" : undefined} onPointerDown={down("all")} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => { e.stopPropagation(); onChoose(i); onMenu(e, i, Math.round(at.current)); }} className={cn("absolute flex h-[19px] min-w-[9px] cursor-grab items-center rounded-sm border px-1.5 text-[10px] leading-none active:cursor-grabbing", on ? "border-sky-300/50 bg-sky-400/25" : "border-amber-300/50 bg-amber-300/20", i.key === chosen && "border-foreground")} style={{ left: share(start), width: share(long), top: 21 + n * 22 }}>
            {again > 0 && again < 80 && Array.from({ length: again }, (_, k) => <span key={k} data-again className="pointer-events-none absolute inset-y-0 border-l border-sky-200/50" style={{ left: `${(k + 1) * own / long * 100}%` }} />)}
            <span className="pointer-events-none truncate">{soundTitle(i)}</span>{canHold(i) && i.effect && end("start")}{holds(i) && end("end")}</div>;
        })}
        {!lanes.length && <span className="pointer-events-none absolute left-0 top-6 text-[11px] text-muted-foreground">No sounds yet. Stop where one should be heard and press A.</span>}
        <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: share(Math.min(length, frame)) }} />
      </div></div>
      <div className="flex h-7 items-center gap-2 border-t px-3 text-[11px] text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">Drag a sound to move it, its ends to make it shorter or longer.</span>
        <span className="hidden shrink-0 2xl:inline" data-line-keys>Space plays, A adds, Ctrl+D duplicates, Ctrl+C, Ctrl+V, Delete</span>
        <button type="button" onClick={() => void dialogs.open("help", { tab: "shortcuts" })} className="flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] hover:bg-accent hover:text-foreground" title="All keyboard shortcuts (Ctrl+/)"><Keyboard className="size-3" />Shortcuts</button>
      </div>
    </div>
  );
}

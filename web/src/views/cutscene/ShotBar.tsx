// Under the picture: how the camera of this shot behaves, how wide it sees, and the keyframes of one that moves.
import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Diamond, Globe2, Play, SkipBack, SkipForward, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { Choice } from "@/app/fields";
import { STYLES } from "@/app/intro";
import { scene, seconds, useScene } from "@/app/cutscene";
import { canFrame, setShot } from "@/app/cutscene-direct";
import { addKey, comeIn, deleteKey, fitFlight, keyHere, makeMove, moveKeyTo, picked, ready, setKeyStyle, setWay, shotNow, stepKey, stepShot, type Shot, type Way } from "@/app/shot-camera";
import { GLIDE, MOVES, glideIn } from "../../../js/core/cutscene-shots.js";
import { keyList, styleOf } from "../../../js/core/shots.js";
import { saying } from "./words";

const quiet = "text-muted-foreground hover:text-foreground";
/** The keyframes of a moving camera, over the time of its shot. */
function Track({ c }: { c: Shot }) {
  const s = scene, f = c.flight!, keys = keyList(f.keys) as any[], long = c.end - c.start, total = Math.max(long, f.keys.frames), here = Math.max(0, Math.min(total, s.head - c.start)), box = React.useRef<HTMLDivElement>(null), press = React.useRef<{ n: number; x: number; moved: boolean; to: number } | null>(null), [drag, setDrag] = React.useState<{ n: number; to: number } | null>(null), at = keyHere(f), pct = (t: number) => `${(t / Math.max(1, total - 1)) * 100}%`;
  const timeAt = (x: number) => { const r = box.current!.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (x - r.left) / r.width)) * (total - 1)); }, go = (t: number) => { s.stop(); s.seek(c.start + Math.min(t, long - 1)); };
  const down = (e: React.PointerEvent, n = -1) => { if (e.button) return; e.stopPropagation(); box.current!.setPointerCapture(e.pointerId); press.current = { n, x: e.clientX, moved: false, to: 0 }; if (c.row && s.sel?.row !== c.row) s.select("camera", c.row); picked.key = n >= 0 ? keys[n].key : null; go(n >= 0 ? Math.round(keys[n].t) : timeAt(e.clientX)); };
  const move = (e: React.PointerEvent) => { const p = press.current; if (!p) return; if (p.n < 0) { go(timeAt(e.clientX)); return; } if (!p.moved && Math.abs(e.clientX - p.x) < 4) return; p.moved = true; p.to = timeAt(e.clientX); setDrag({ n: p.n, to: p.to }); };
  const up = () => { const p = press.current; press.current = null; setDrag(null); if (p?.moved) moveKeyTo(p.n, p.to); };
  return <div className="relative mx-1 h-7 min-w-32 flex-1 cursor-pointer touch-none px-2" data-keys onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; setDrag(null); }}>
    <div ref={box} className="relative h-full">
      {Array.from({ length: Math.floor((total - 1) / 60) + 1 }, (_, i) => <span key={i} className="pointer-events-none absolute bottom-0 h-1.5 border-l border-border" style={{ left: pct(i * 60) }} />)}
      <span className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" /><span className="pointer-events-none absolute top-1/2 h-0.5 -translate-y-1/2 bg-muted-foreground/60" style={{ left: 0, width: pct(Math.min(total, f.keys.frames) - 1) }} />
      {keys.map((k) => <button key={k.n} type="button" data-shot-key={k.n} aria-label={`Keyframe ${k.n + 1}`} title={`Keyframe ${k.n + 1}, at ${seconds(Math.round(k.t))} of the shot. Drag it to another time.`} onPointerDown={(e) => down(e, k.n)} className={cn("absolute top-1/2 z-10 -ml-[7px] size-3.5 -translate-y-1/2 rotate-45 cursor-grab border-2 active:cursor-grabbing", at?.n === k.n ? "border-foreground bg-primary" : "border-foreground/80 bg-background hover:bg-accent")} style={{ left: pct(drag?.n === k.n ? drag.to : k.t) }} />)}
      <span className="pointer-events-none absolute inset-y-0 z-20 w-px bg-primary" style={{ left: pct(drag ? drag.to : Math.min(here, total - 1)) }} />
    </div>
  </div>;
}
const HOW: Record<Way, (who: string) => string> = { still: () => "", turns: (w) => `It stays there and turns after ${w}. `, along: (w) => `It goes along with ${w}. `, moves: () => "", other: () => "" };
export function ShotBar() {
  const s = useScene(), c = shotNow(), can = canFrame(), open = s.inOpenGalaxy, moving = can === "flight", f = c?.flight, at = keyHere(f), zoom = React.useRef(0); React.useEffect(() => ready(f), [f?.path]);
  React.useEffect(() => { const away = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.("[data-keys]")) picked.key = null; }; window.addEventListener("pointerdown", away, true); return () => window.removeEventListener("pointerdown", away, true); }, []);
  const view = s.framing || s.seen(s.head).view, fov = view?.fov || 45, into = c?.row ? glideIn(c.row, c.cam) : 0, late = c && f ? f.keys.frames - (c.end - c.start) : 0;
  const pull = (deg: number, done: boolean) => { if (canFrame() === "closed") return; s.stop(); if (!s.framing && canFrame() === "yes") s.arrive(); const v = s.framing || s.shotAt(s.head).view || view; if (!v) return; const next = { ...v, fov: deg }; s.frameWith(next); if (done) { clearTimeout(zoom.current); setShot(next); s.frameWith(null); } };
  const ways: [Way, string, string][] = c ? [["still", "Stands still", "The camera stays as it is."], ["turns", `Turns after ${c.who}`, `The camera stays in its place and always looks at ${c.who}.`], ["along", `Follows ${c.who}`, `The camera goes along with ${c.who}, from the same side and as far away.`], ["moves", "Moves", "The camera moves by itself, from one keyframe to the next."]] : [];
  const hint = !view || s.playing || can === "closed" ? "" : c?.way === "moves" ? (at ? `Keyframe ${at.n + 1}: drag the picture to change what the camera shows here.` : "Drag the picture: the camera gets a keyframe here.") : `${c ? HOW[c.way](c.who) : ""}Drag the picture to turn the camera, right-drag to slide it, wheel to go closer. Drag a character to move it.`;
  return (
    <div className="flex shrink-0 select-none flex-col border-t bg-sidebar text-xs" data-shot-bar={c?.way || "none"}>
      <div className="flex h-10 items-center gap-1 overflow-x-auto overflow-y-hidden px-2">
        <Button size="icon-sm" variant="ghost" aria-label="Previous shot" title="Previous shot" onClick={() => stepShot(-1)}><SkipBack /></Button><Button size="icon-sm" variant="ghost" aria-label="Next shot" title="Next shot" onClick={() => stepShot(1)}><SkipForward /></Button>
        <span className="ml-1 mr-2 shrink-0 whitespace-nowrap" title={c?.row ? saying("camera", c.row) : undefined} data-shot-name>{!c ? <span className="text-muted-foreground">The game's own camera</span> : c.film ? "Camera of the game" : `Shot ${c.n + 1} of ${c.of}`}{c?.way === "moves" && f && <span className="ml-2 font-mono text-[10.5px] text-muted-foreground" title={`The file of its keyframes, in ${f.path}`} data-shot-file>{f.file.split("/").pop()}</span>}</span>
        {c && open && !c.film && <div role="radiogroup" aria-label="How the camera behaves" className="flex min-w-60 shrink items-center gap-0.5 rounded-md border p-px">
          {ways.map(([id, label, text]) => <button key={id} type="button" role="radio" aria-checked={c.way === id} data-way={id} title={text} onClick={() => { if (c.way !== id) void setWay(id as any); }} className={cn("h-7 max-w-44 cursor-pointer truncate rounded px-2 text-xs", id === "still" || id === "moves" ? "shrink-0" : "min-w-0 shrink", c.way === id ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}>{label}</button>)}
          {c.way === "other" && <span className="flex h-7 min-w-0 items-center truncate rounded bg-accent px-2 font-medium" title="One of the game's special cameras. It can be changed in the 3D view.">{c.name}</span>}</div>}
        <span className="min-w-1 flex-1" />
        {c?.row && open && c.start > 0 && <div className="w-[7.25rem] shrink-0" title="How the camera gets here from the shot before"><Choice name="how the shot begins" value={into > 0 ? "glide" : "cut"} options={[["cut", "Cuts here"], ["glide", "Glides here"]]} onValue={(v) => comeIn(c, v === "glide" ? Math.min(GLIDE, Math.max(1, c.end - c.start)) : 0)} /></div>}
        {c && can !== "closed" && <label className="ml-2 flex shrink-0 items-center gap-2 text-muted-foreground" title="How wide the camera sees">Zoom<input type="range" min={10} max={90} aria-label="Zoom of the camera" data-shot-zoom className="h-4 w-24 cursor-pointer accent-primary" value={100 - Math.max(10, Math.min(90, Math.round(fov)))} onChange={(e) => pull(100 - Number(e.target.value), false)} onPointerUp={(e) => pull(100 - Number(e.currentTarget.value), true)} onKeyUp={(e) => { if (/Arrow|Page|Home|End/.test(e.key)) pull(100 - Number(e.currentTarget.value), true); }} onKeyDown={(e) => e.stopPropagation()} /><span className="w-7 tabular-nums text-foreground">{Math.round(fov)}°</span></label>}
      </div>
      {c?.way === "moves" && f && <div className="flex h-10 items-center gap-1 border-t px-2" data-moves>
        <Button size="icon-sm" variant="ghost" aria-label="Previous keyframe" title="Previous keyframe" onClick={() => stepKey(-1)}><ChevronLeft /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Play this shot" title="Play this shot" data-play-shot onClick={() => { s.stop(); s.seek(c.start); s.playTo(c.end); }}><Play /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="Next keyframe" title="Next keyframe" onClick={() => stepKey(1)}><ChevronRight /></Button>
        <Track c={c} />
        {moving && <>{at ? <><div className="w-28 shrink-0" title="How the camera passes this keyframe"><Choice name="how the camera passes" value={styleOf(f.keys, at.shot, at.key)} options={[...STYLES.map(([k, label]) => [k, label] as [string, string]), ...(styleOf(f.keys, at.shot, at.key) === "own" ? [["own", "As it is"] as [string, string]] : [])]} onValue={(v) => setKeyStyle(at.n, v)} /></div>
            <Button size="icon-sm" variant="ghost" className="text-muted-foreground hover:text-destructive" aria-label="Delete this keyframe" title="Delete this keyframe" data-delete-key onClick={() => deleteKey(at.n)}><Trash2 /></Button></>
          : <Button size="sm" variant="secondary" className="h-7 text-xs" data-add-key title="A keyframe at the playhead. Dragging the picture makes one too." onClick={addKey}><Diamond />Keyframe<Kbd className="ml-0.5">K</Kbd></Button>}
          <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className={cn("h-7 text-xs", quiet)} data-ready-moves title="Lets the camera move in a ready way. Its keyframes are made anew.">Ready moves<ChevronDown /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{Object.entries(MOVES as any).map(([id, [label]]: any) => <DropdownMenuItem key={id} data-ready={id} onSelect={() => void makeMove(id)}>{label}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
          <Button size="icon-sm" variant="ghost" className={quiet} aria-label="Edit in the 3D view" title="Edit the keyframes in the 3D view" data-flight-3d onClick={() => void (c.film ? s.editBuiltInFlight(c.film, s.head) : s.editRowFlight(c.row, s.head))}><Globe2 /></Button></>}
      </div>}
      <div className="flex h-6 items-center justify-center gap-2 truncate px-3 text-[11px] text-muted-foreground" data-picture-hint>{(late > 1 || (late < -1 && s.item?.own)) && !s.playing && moving && c?.row ? <><span>{late > 0 ? `The shot ends ${seconds(late)} before the camera arrives.` : `The camera arrives ${seconds(-late)} before the shot ends.`}</span><button type="button" className="cursor-pointer underline underline-offset-2 hover:text-foreground" data-fit onClick={() => fitFlight(c.end - c.start)}>Fit it to the shot</button></> : hint}</div>
    </div>
  );
}

// Keyframe timeline of a star's intro, under the 3D view while the Intro panel is open. Click or drag to
// move the playhead (the 3D view follows the intro's camera), fly somewhere and press K: the keyframe at
// the playhead takes the view, or a new one is added there.
import * as React from "react";
import { ArrowLeft, Clapperboard, Diamond, Pause, Play, Scissors, SkipBack, SkipForward, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Clock } from "@/components/ui/clock";
import { Kbd } from "@/components/ui/kbd";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { BAR, CLOSING, SHOT_COLORS, SHUTS, WHITE, intro, seconds, useIntro } from "@/app/intro";

type Press = { kind: "key" | "cut" | "end" | "head"; item?: any; moved: boolean; to?: number; x: number };
export function IntroTimeline() {
  useIntro(); const c = intro.custom, f = intro.flight, keys = intro.keys, bar = React.useRef<HTMLDivElement>(null), press = React.useRef<Press | null>(null), [drag, setDrag] = React.useState<Press | null>(null);
  // Height, dragged from the top edge and saved when the drag ends.
  const [height, setHeight] = React.useState<number | null>(null), size = React.useRef<{ y: number; h: number; now?: number } | null>(null), shown = Math.round(height ?? ed.settings.introTimelineHeight ?? 118), clamp = (h: number) => Math.max(96, Math.min(Math.round(window.innerHeight * 0.6), h));
  const total = f?.frames || 0, head = intro.head, playing = intro.playing, at = playing ? null : intro.at, frozen = React.useRef(0);
  const span = drag?.kind === "end" ? frozen.current : (frozen.current = Math.max(600, total + Math.max(120, Math.round(total * 0.25)), head + 60)), pct = (x: number) => `${(x / span) * 100}%`, label = span <= 1500 ? 60 : span <= 4800 ? 300 : 600, tick = span <= 4800 ? 60 : 300;
  const frameAt = (x: number, snap = true) => { const r = bar.current!.getBoundingClientRect(), t = Math.round(Math.max(0, Math.min(1, (x - r.left) / r.width)) * span), near = snap && keys.find((k) => (Math.abs(k.t - t) / span) * r.width < 7); return near ? near.t : t; };
  const down = (e: React.PointerEvent, kind: Press["kind"] = "head", item: any = null) => { if (e.button !== 0) return; e.stopPropagation(); bar.current!.setPointerCapture(e.pointerId); press.current = { kind, item, moved: false, x: e.clientX }; intro.stop(); if (kind === "key") intro.seek(item.t); else if (kind === "head") intro.seek(frameAt(e.clientX)); };
  const move = (e: React.PointerEvent) => { const p = press.current; if (!p) return; if (p.kind === "head") { intro.seek(frameAt(e.clientX)); return; } if (!p.moved && Math.abs(e.clientX - p.x) < 3) return; p.moved = true; p.to = frameAt(e.clientX, false); setDrag({ ...p }); };
  const up = (e: React.PointerEvent) => { const p = press.current; press.current = null; setDrag(null); if (!p?.moved || p.to === undefined) return; if (p.kind === "key") intro.moveKey(p.item, p.to); if (p.kind === "cut") intro.moveCut(p.item, p.to); if (p.kind === "end") intro.setLength(p.to, e.shiftKey); };
  const on = f ? f.shots.map((s: any, i: number) => ({ from: drag?.kind === "cut" && drag.item === i ? drag.to! : s.from, to: drag?.kind === "cut" && drag.item === i + 1 ? drag.to! : (f.shots[i + 1]?.from ?? (drag?.kind === "end" ? drag.to! : total)) })) : [];
  const where = playing ? "Playing" : !f ? (c ? "No keyframes yet" : "This star has no intro") : at ? `Keyframe ${at.n + 1} of ${keys.length}` : head >= total ? `After the end: K makes the ${c ? "flight" : "intro"} longer and flies here` : "Between keyframes: K adds one here";
  return (
    <div className="relative flex shrink-0 select-none flex-col border-t bg-sidebar text-xs" style={{ height: shown }} data-intro-timeline>
      <div role="separator" aria-orientation="horizontal" aria-label="Resize the timeline" title="Drag to make the timeline taller or shorter" className="absolute inset-x-0 -top-1 z-30 h-2 cursor-row-resize hover:bg-primary/40"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); size.current = { y: e.clientY, h: shown }; }} onPointerMove={(e) => { const r = size.current; if (r) setHeight(r.now = clamp(r.h - (e.clientY - r.y))); }}
        onPointerUp={() => { const r = size.current; if (r?.now !== undefined) void ed.saveSettings({ introTimelineHeight: r.now }); size.current = null; setHeight(null); }} onDoubleClick={() => void ed.saveSettings({ introTimelineHeight: 118 })} />
      <div className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
        {c && <Button size="sm" variant="secondary" className="mr-1 h-7 px-2 text-xs" title={`Done: back to ${c.back || "Cutscenes"} (Esc)`} onClick={() => intro.finishCustom(true)}><ArrowLeft />{`Back to ${c.back || "Cutscenes"}`}</Button>}
        <Small label="Previous keyframe (,)" disabled={!keys.some((k) => k.t < head - 1)} onClick={() => intro.step(-1)}><SkipBack /></Small>
        <Button size="icon-sm" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause (Space)" : "Play from the playhead (Space)"} disabled={!f} onClick={() => intro.toggle()}>{playing ? <Pause /> : <Play />}</Button>
        <Small label="Next keyframe (.)" disabled={!keys.some((k) => k.t > head + 1)} onClick={() => intro.step(1)}><SkipForward /></Small>
        <Clock className="ml-2" now={drag?.to ?? head} total={total} />
        <span className="ml-3 min-w-0 truncate text-muted-foreground">{where}</span>
        {!c && <Button size="icon-sm" variant={intro.asGame ? "secondary" : "ghost"} aria-pressed={intro.asGame} className="ml-auto" aria-label="Play as in the game" title={`Play as in the game: out of white at the start, black bars that close at the end (${intro.asGame ? "on" : "off"})`} onClick={() => void ed.saveSettings({ introAsGame: !intro.asGame })} data-as-game><Clapperboard /></Button>}
        <label className={cn("flex shrink-0 cursor-pointer items-center gap-2 pl-3 text-muted-foreground", c && "ml-auto")} title="When on, moving the playhead puts the 3D view on the camera at that time"><Switch checked={intro.follow} onCheckedChange={(v) => { void ed.saveSettings({ introFollow: v }); if (v) intro.show(true); }} />View follows playhead</label>
        {at && <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => intro.removeKey(at)} title="Delete the keyframe at the playhead (Del)"><Trash2 />Delete</Button>}
        <Button size="sm" variant="ghost" className="text-muted-foreground" disabled={!f || playing || head < 2 || head >= total} onClick={() => intro.cut()} title="From here on another shot starts: the camera jumps instead of flying"><Scissors />Cut here</Button>
        <Button size="sm" disabled={playing} onClick={() => intro.setFromView()} title="Saves the 3D view (place, direction and roll) as the keyframe at the playhead" data-set-key><Diamond />{at ? "Update keyframe" : "Add keyframe"}<Kbd className="ml-0.5 border-primary-foreground/30 bg-transparent text-primary-foreground/80">K</Kbd></Button>
      </div>
      <div className="min-h-0 flex-1 px-4 pb-2 pt-1" onPointerDown={(e) => down(e)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div ref={bar} className="relative h-full cursor-pointer" aria-label={c ? "Camera flight timeline" : "Intro timeline"}>
          {Array.from({ length: Math.floor(span / tick) + 1 }, (_, n) => n * tick).map((t) => <div key={t} className={cn("pointer-events-none absolute top-0 border-l", t % label ? "h-1.5 border-border/70" : "h-full border-border/50")} style={{ left: pct(t) }}>{t % label === 0 && span - t > label / 3 && <span className="absolute left-1 top-0 text-[10px] tabular-nums text-muted-foreground">{t / 60}s</span>}</div>)}
          <div className="pointer-events-none absolute bottom-3 top-5 flex items-center rounded-sm border border-dashed border-border px-2 text-[11px] text-muted-foreground" style={{ left: f ? `calc(${pct(drag?.kind === "end" ? drag.to! : total)} + 12px)` : 0, right: 0 }}><span className="truncate">{f ? "Click here, fly somewhere, press K" : `Frame the 3D view where the ${c ? "flight" : "intro"} starts and press K`}</span></div>
          {on.map((s: any, i: number) => <div key={i} className="pointer-events-none absolute bottom-3 top-[22px] flex items-start overflow-hidden rounded-[2px] pl-2 pt-0.5 text-[10px] text-black/75" style={{ left: pct(s.from), width: pct(s.to - s.from), background: SHOT_COLORS[i % SHOT_COLORS.length], opacity: 0.7 }}><span className="truncate">Shot {i + 1} · {seconds(s.to - s.from, 1)}</span></div>)}
          {f && !c && <div className="pointer-events-none absolute bottom-3 top-[22px] rounded-l-[2px]" style={{ left: 0, width: pct(Math.min(total, WHITE[ed.game?.id as "smg2"] || 90)), background: "linear-gradient(to right, rgb(255 255 255 / 0.8), transparent)" }} />}
          {!c && total > CLOSING && <div className="absolute bottom-3 top-[22px] z-[5] flex items-center justify-center overflow-hidden text-[10px] text-white" title="From here the game closes the picture with black bars: the camera goes on behind them, but it is not seen." data-intro-covered style={{ left: pct((drag?.kind === "end" ? drag.to! : total) - CLOSING), width: pct(CLOSING), background: `linear-gradient(to right, transparent, rgb(0 0 0 / 0.8) ${(SHUTS / CLOSING) * 100}%)` }}><span className="truncate pl-3">Black</span></div>}
          {on.slice(1).map((s: any, i: number) => <div key={i} role="slider" aria-label={`Cut before shot ${i + 2}`} aria-valuenow={s.from} title="Drag to move the cut" onPointerDown={(e) => down(e, "cut", i + 1)} className="absolute bottom-1 top-[18px] z-10 w-2.5 -translate-x-1/2 cursor-ew-resize" style={{ left: pct(s.from) }}><div className="mx-auto h-full w-[3px] rounded bg-foreground" /></div>)}
          {f && <div role="slider" aria-label={c ? "End of the flight" : "End of the intro"} aria-valuenow={total} title="Drag to make the last shot longer or shorter. With Shift the whole flight gets slower or faster." onPointerDown={(e) => down(e, "end")} className="absolute bottom-3 top-[22px] z-10 w-3 cursor-ew-resize" style={{ left: pct(drag?.kind === "end" ? drag.to! : total) }}><div className="h-full w-1 rounded-r bg-foreground/80" /></div>}
          {keys.map((k) => {
            const t = drag?.kind === "key" && drag.item.key === k.key ? drag.to! : k.t, shot = f.shots[k.shot], first = k.t <= shot.from, last = !first && k.t >= (f.shots[k.shot + 1]?.from ?? total) - 2;
            return <button key={k.n} type="button" aria-label={`Keyframe ${k.n + 1}`} data-key={k.n} title={`Keyframe ${k.n + 1} · ${seconds(k.t)} · drag to change its time`} onPointerDown={(e) => down(e, "key", k)} className={cn("absolute top-[calc(50%+5px)] z-20 size-3.5 -translate-y-1/2 rotate-45 cursor-grab border-2 active:cursor-grabbing", at?.key === k.key ? "border-foreground bg-primary" : "border-foreground/80 bg-background hover:bg-accent")} style={{ left: pct(t), marginLeft: first && k.shot ? 5 : last ? -19 : -7 }} />;
          })}
          <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-primary" style={{ left: pct(drag?.to ?? head) }}><div className="absolute -left-[5px] top-0 h-2.5 w-[11px] rounded-b-sm bg-primary" /></div>
        </div>
      </div>
    </div>
  );
}
function Small({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) { return <Button size="icon-sm" variant="ghost" aria-label={label} title={label} disabled={disabled} onClick={onClick}>{children}</Button>; }

/** Over the 3D view: the edges of the game's picture, and what the intro's camera sees when the view is elsewhere. */
/** The edges of what the game shows, over the 3D view. bar: height of the black bars above and below, as a part of the picture; solid: as black as in the game; white: how much of it is white. */
export function PictureFrame({ bar = 0, white = 0, solid = false }: { bar?: number; white?: number; solid?: boolean }) {
  const dark = solid ? "black" : "rgb(0 0 0 / 0.45)", at = "absolute inset-x-0";
  return <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ containerType: "size" }}><div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border border-white/25" style={{ width: "min(100cqw, 177.78cqh)", aspectRatio: "16 / 9", boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.45)" }}>
    {bar > 0 && <><div className={`${at} top-0`} style={{ height: `${bar * 100}%`, background: dark }} /><div className={`${at} bottom-0`} style={{ height: `${bar * 100}%`, background: dark }} /></>}{white > 0 && <div className="absolute inset-0 bg-white" style={{ opacity: white }} />}
  </div></div>;
}
export function IntroFrame() {
  useIntro(); const c = intro.custom, [there, setThere] = React.useState(true), box = React.useRef<HTMLCanvasElement>(null), pose = intro.poseHere(), state = `${JSON.stringify(pose)}|${c?.path || ""}`;
  React.useEffect(() => { const v = ed.viewport; if (!v) return; const check = () => { const t = intro.there; intro.near = t; setThere(t); }; check(); return v.on("frame", check); }, [state, ed.viewport]);
  React.useEffect(() => { if (there || intro.playing || !box.current || !pose) return; let live = true; const id = requestAnimationFrame(() => { if (live && box.current) ed.viewport.lookInto(box.current, intro.viewOfPose(pose)); }); return () => { live = false; cancelAnimationFrame(id); }; }, [state, there, ed.loadingModels, ed.drawable]);
  if (!pose) return null;
  if (intro.playing && intro.asGame) return <PictureFrame {...intro.cover()} solid />;
  if (there || intro.playing) return <PictureFrame bar={BAR} />;
  return (
    <div className="absolute bottom-2 right-2 w-72 overflow-hidden rounded-md border bg-background/85" data-intro-inset>
      <canvas ref={box} width={576} height={324} className="block w-full" />
      <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-muted-foreground"><span className="min-w-0 flex-1 truncate">{c ? `${c.title} at ${seconds(intro.head)}` : `The intro at ${seconds(intro.head)}`}</span><button type="button" className="cursor-pointer rounded px-1.5 py-0.5 text-foreground hover:bg-accent" onClick={() => intro.show(true)}>Go there</button></div>
    </div>
  );
}

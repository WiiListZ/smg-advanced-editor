// The time line of a cutscene: its steps, the shots with a small picture each, a line for everybody who
// takes part, sound and fades.
import * as React from "react";
import { Copy, Film, Hand, Keyboard, Pause, Play, Plus, Scissors, Trash2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { MenuAt } from "@/app/menu-at";
import type { Action } from "@/app/context-actions";
import { hasName, nameTitle, seconds, stepTitle, useScene, type Kind } from "@/app/cutscene";
import { NOBODY, people, personOf, setShot, todo, type Person } from "@/app/cutscene-direct";
import { dialogs } from "@/app/dialogs-store";
import { spaced } from "../../../js/core/names.js";
import { Bar } from "./Bar";
import { PersonPicture, lineActions } from "./Choose";
import { TRACK, doing, saying } from "./words";
import { keyHere, moveKeyTo, picked } from "@/app/shot-camera";
import { keyList } from "../../../js/core/shots.js";

/** The keyframes of a camera that moves, on its bar: a click goes there, dragging changes their time. from: where the bar begins. */
function Keys({ from, px, onSelect }: { from: number; px: number; onSelect: () => void }) {
  const s = useScene(), f = s.flightAt(from), press = React.useRef<{ n: number; x: number; t: number; to: number | null } | null>(null), [drag, setDrag] = React.useState<{ n: number; to: number } | null>(null); if (!f) return null; const here = keyHere(f), low = f.start - from;
  const move = (e: React.PointerEvent) => { const p = press.current; if (!p || (p.to === null && Math.abs(e.clientX - p.x) < 4)) return; p.to = Math.max(0, Math.round(p.t + (e.clientX - p.x) / px)); setDrag({ n: p.n, to: p.to }); }, up = () => { const p = press.current; press.current = null; setDrag(null); if (p && p.to !== null) moveKeyTo(p.n, p.to); };
  return <>{(keyList(f.keys) as any[]).map((k) => <button key={k.n} type="button" tabIndex={-1} data-line-key={k.n} aria-label={`Keyframe ${k.n + 1}`} title={`Keyframe ${k.n + 1}, ${seconds(f.start + Math.round(k.t))}. Drag it to another time; drag the picture to change what it shows.`} onPointerDown={(e) => { if (e.button) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); press.current = { n: k.n, x: e.clientX, t: k.t, to: null }; s.stop(); onSelect(); s.seek(f.start + Math.round(k.t)); picked.key = k.key; }} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; setDrag(null); }}
    className={cn("absolute bottom-[3px] z-10 -ml-[5px] size-2.5 rotate-45 cursor-grab border active:cursor-grabbing", here?.n === k.n ? "border-foreground bg-primary" : "border-foreground/80 bg-background hover:bg-accent")} style={{ left: (low + (drag?.n === k.n ? drag.to : k.t)) * px }} />)}</>;
}

const LABEL = 148, MIN_PX = 0.15, MAX_PX = 8;
/** One line: what kind of things it holds, and whose they are. */
type Line = { key: string; kind: Kind; label: string; person?: Person };
/** The small picture of a shot. */
function Small({ from }: { from: HTMLCanvasElement | null }) { const ref = React.useRef<HTMLCanvasElement>(null); React.useEffect(() => { const c = ref.current; if (c && from) c.getContext("2d")!.drawImage(from, 0, 0); }); return <canvas ref={ref} width={128} height={72} className={cn("h-full shrink-0 bg-black/50", !from && "opacity-40")} style={{ aspectRatio: "16 / 9" }} />; }
const fitScale = (end: number, width: number) => Math.max(MIN_PX, Math.min(2.5, (Math.max(240, width) - LABEL - 120) / Math.max(end, 120)));
type Drag = { mode: "head" | "length" | "part" | "sub" | "subLength" | "event" | "eventLength"; kind?: Kind; row?: any; x: number; from: number; moved: boolean; frame: number; snapped?: boolean; min?: number; max?: number };
export function Timeline({ adding, setAdding }: { adding: boolean; setAdding: (v: boolean) => void }) {
  const s = useScene(), cut = s.cut, l = cut.layout(), area = React.useRef<HTMLDivElement>(null), [width, setWidth] = React.useState(600), [scale, setScale] = React.useState<number | null>(null), [drag, setDrag] = React.useState<Drag | null>(null), [showSubs, setShowSubs] = React.useState(false), [menu, setMenu] = React.useState<{ x: number; y: number; items: Action[] } | null>(null), held = React.useRef<Drag | null>(null), again = React.useRef(false);
  React.useLayoutEffect(() => {
    const el = area.current; if (!el) return;
    const measure = () => { setWidth(el.clientWidth); setScale((cur) => cur ?? fitScale(l.end, el.clientWidth)); };
    const o = new ResizeObserver(measure); o.observe(el); measure(); return () => o.disconnect();
  }, []);
  const px = scale ?? fitScale(l.end, width), at = (f: number) => LABEL + f * px, frameAt = (x: number) => { const r = area.current!.getBoundingClientRect(); return Math.max(0, Math.round((x - r.left + area.current!.scrollLeft - LABEL) / px)); };
  const zoomTo = (next: number) => setScale(Math.max(MIN_PX, Math.min(MAX_PX, next)));
  const fitAll = () => setScale(fitScale(l.end, area.current?.clientWidth || width));
  const tasks = todo(), bad = new Set(tasks.filter((t) => t.must).map((t) => t.row));
  // Everybody has a line. Of a crowd that only stands there, just the ones who do something.
  const all = people(), idle = all.filter((p) => !p.mario && !p.rows.length), lines: Line[] = [{ key: "camera", kind: "camera", label: TRACK.camera.label }, ...all.filter((p) => p.mario || p.rows.length || idle.length <= 6).map((p) => ({ key: p.id, kind: p.kind, label: p.title, person: p })), { key: "sound", kind: "sound", label: TRACK.sound.label }, { key: "wipe", kind: "wipe", label: TRACK.wipe.label }];
  React.useEffect(() => s.drawSmall(), [s.item, s.show?.ready, ed.game.history.version, s.view?.scenario, s.previewPending]);
  const chosen = s.who || (s.selected && (s.selected.kind === "action" || s.selected.kind === "player") ? personOf(s.selected.kind, s.selected.row)?.id : null);

  // Sorted zone/animated camera timeline for rolling-cut resizing between adjacent cameras.
  const sortedCams = cut.events("camera", l).filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start);
  const nextCameraAfter = (row: any) => { const cur = sortedCams.find((e: any) => e.row === row); return cur ? sortedCams.find((e: any) => e.start > cur.start) || null : null; };

  const snapPoints = React.useMemo(() => [...new Set([Math.round(s.head), ...l.parts.flatMap((p: any) => [p.start, p.start + p.length])])], [s.head, l.parts]);
  const maxEventFrame = Math.max(0, l.total - 1);

  const down = (e: React.PointerEvent, d: Omit<Drag, "x" | "moved" | "frame">) => { if (e.button) return; e.stopPropagation(); setMenu(null); area.current!.setPointerCapture(e.pointerId); again.current = s.playing; s.stop(); held.current = { ...d, x: e.clientX, moved: false, frame: d.from }; if (d.kind) s.select(d.kind, d.row); if (d.mode === "head") s.seek(frameAt(e.clientX)); };
  const move = (e: React.PointerEvent) => {
    const d = held.current; if (!d) return;
    if (d.mode === "head") { s.seek(frameAt(e.clientX)); return; }
    if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
    d.moved = true;
    let f = Math.round(d.from + (e.clientX - d.x) / px), snapped = false;
    if (!e.altKey && d.mode !== "part") {
      const near = snapPoints.find((x) => Math.abs(x - f) * px < 7);
      if (near !== undefined) { f = near; snapped = true; }
      else f = Math.round(f / 5) * 5;
    }
    if (d.mode === "event") f = Math.max(0, Math.min(maxEventFrame, f));
    else f = Math.max(d.min ?? 0, d.max !== undefined ? Math.min(d.max, f) : f);
    d.frame = f; d.snapped = snapped;
    setDrag({ ...d });
  };
  const up = (e: React.PointerEvent) => {
    const d = held.current, on = again.current; held.current = null; again.current = false; setDrag(null);
    if (!d?.moved) {
      if (d && d.mode !== "head" && d.kind && d.row) {
        const owner = d.kind === "time" ? l.parts.find((x: any) => x.row === d.row) : d.kind === "subpart" ? l.subs.find((x: any) => x.row === d.row) : l.at(d.row.PartName);
        if (owner && (s.head < owner.start || s.head >= owner.start + Math.max(1, owner.length))) s.seek(owner.start);
      }
      if (on) s.play(); return; // it was playing: it goes on from the place that was clicked
    }
    const f = d.frame;
    if (d.mode === "length") { const p = l.parts.find((x: any) => x.row === d.row); s.resizeItem("time", d.row, Math.max(1, f - p.start)); }
    if (d.mode === "subLength") { const p = l.subs.find((x: any) => x.row === d.row); s.resizeItem("subpart", d.row, Math.max(1, f - p.start)); }
    if (d.mode === "eventLength" && d.kind) { const ev = cut.events(d.kind, l).find((x: any) => x.row === d.row); if (ev) s.resizeItem(d.kind, d.row, Math.max(1, f - ev.start)); }
    if (d.mode === "sub") { const p = l.parts.filter((x: any) => x.start <= f).at(-1); if (p) s.set("subpart", d.row, { MainPartName: p.name, MainPartStep: Math.min(f - p.start, p.length) }, undefined, "Move a delay"); }
    if (d.mode === "part") { const from = l.parts.findIndex((x: any) => x.row === d.row), x = frameAt(e.clientX); let to = l.parts.findIndex((p: any) => x < p.start + p.length / 2); if (to < 0) to = l.parts.length; if (to > from) to--; if (to !== from) s.moveStep(from, to); }
    if (d.mode === "event") { s.moveEvent(d.kind!, d.row, f); s.seek(f); }
  };
  React.useEffect(() => {
    const el = area.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey) return; e.preventDefault(); setScale((cur) => Math.max(MIN_PX, Math.min(MAX_PX, (cur ?? fitScale(s.cut.layout().end, el.clientWidth)) * (e.deltaY < 0 ? 1.2 : 1 / 1.2)))); };
    const zoomKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement; if (target.closest("input, textarea, [role=dialog], [role=listbox], [role=menu]") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") { e.preventDefault(); setScale((cur) => Math.min(MAX_PX, (cur ?? fitScale(s.cut.layout().end, el.clientWidth)) * 1.3)); }
      else if (e.key === "-") { e.preventDefault(); setScale((cur) => Math.max(MIN_PX, (cur ?? fitScale(s.cut.layout().end, el.clientWidth)) / 1.3)); }
      else if (e.key === "0") { e.preventDefault(); setScale(fitScale(s.cut.layout().end, el.clientWidth)); }
    };
    el.addEventListener("wheel", wheel, { passive: false }); window.addEventListener("keydown", zoomKey);
    return () => { el.removeEventListener("wheel", wheel); window.removeEventListener("keydown", zoomKey); };
  }, []);
  React.useEffect(() => { const el = area.current; if (!el || !s.playing) return; const x = at(s.head); if (x > el.scrollLeft + el.clientWidth - 40 || x < el.scrollLeft + LABEL) el.scrollLeft = x - LABEL - 40; }, [s.head]);

  // Live ripple preview while dragging a Part's length, and live rolling-cut preview when moving a Camera cut.
  const draggingPart = drag?.moved && drag.mode === "length" ? l.parts.find((p: any) => p.row === drag.row) : null;
  const partShift = draggingPart ? Math.max(1, drag.frame - draggingPart.start) - draggingPart.length : 0;
  const livePartStart = (p: any) => draggingPart && p.index > draggingPart.index ? p.start + partShift : p.start;
  const livePartLen = (p: any) => draggingPart && p.row === draggingPart.row ? Math.max(1, drag.frame - p.start) : p.length;
  const liveTotal = Math.max(1, l.total + partShift);
  const draggingCamNext = drag?.moved && drag.mode === "eventLength" && drag.kind === "camera" && !drag.row.AnimCameraName ? nextCameraAfter(drag.row) : null;

  const effectiveEnd = Math.max(l.end + Math.max(0, partShift), drag?.moved && (drag.mode === "length" || drag.mode === "eventLength" || drag.mode === "subLength") ? drag.frame : 0);
  const partsRight = l.parts.reduce((m: number, p: any) => Math.max(m, at(livePartStart(p)) + Math.max(6, livePartLen(p) * px)), at(liveTotal));
  const wide = Math.max(width, partsRight + 120, at(effectiveEnd) + 180);
  const step = [6, 15, 30, 60, 120, 300, 600, 1200, 3600].find((n) => n * px >= 54) || 3600, head = s.head, sel = s.selected, inPart = s.partAt();
  const linkedMain = sel ? (sel.kind === "time" ? l.parts.find((p: any) => p.row === sel.row) : sel.kind === "subpart" ? cut.mainPartOf(sel.row.SubPartName, l) : cut.mainPartOf(sel.row.PartName, l)) : null;

  const dragTip = (() => {
    if (!drag?.moved) return null;
    if (drag.mode === "length") { const p = l.parts.find((x: any) => x.row === drag.row); const len = Math.max(1, drag.frame - (p?.start || 0)); return `${seconds(len)} · ${len} frames`; }
    if (drag.mode === "subLength") { const p = l.subs.find((x: any) => x.row === drag.row); const len = Math.max(1, drag.frame - (p?.start || 0)); return `${seconds(len)} · ${len} frames`; }
    if (drag.mode === "eventLength" && drag.kind) {
      const ev = cut.events(drag.kind, l).find((x: any) => x.row === drag.row); const len = Math.max(1, drag.frame - (ev?.start || 0));
      return draggingCamNext ? `Cut at ${seconds(drag.frame)} · ${seconds(len)}` : `${seconds(len)} · ${len} frames`;
    }
    if (drag.mode === "sub") { const p = l.parts.filter((x: any) => x.start <= drag.frame).at(-1); return p ? `${seconds(Math.min(drag.frame - p.start, p.length))} into ${stepTitle(p)}` : null; }
    if (drag.mode === "event") {
      const p = l.parts.find((x: any) => drag.frame >= x.start && drag.frame < x.start + Math.max(1, x.length)) || l.parts.at(-1);
      const off = p ? drag.frame - p.start : 0;
      return `${seconds(drag.frame)}${p ? ` · ${off === 0 ? stepTitle(p) : `${stepTitle(p)} +${seconds(off)}`}` : ""}`;
    }
    return null;
  })();

  const openMenu = (e: React.MouseEvent, items: Action[]) => { e.preventDefault(); e.stopPropagation(); setMenu({ x: e.clientX, y: e.clientY, items }); };
  const addAnything = (frame: number): Action => ({ label: `Add at ${seconds(frame)}…`, icon: Plus, shortcut: "A", onSelect: () => { s.seek(frame); setAdding(true); } });
  /** A cut at a frame: the picture stays the same until the new shot is given another view. */
  const cutHere = (frame: number) => { if (!s.inOpenGalaxy) { s.seek(frame); s.addAt("camera", frame); return; } const v = s.seen(frame).view; s.seek(frame); if (v) setShot(v, { fresh: true, frame }); };

  const clip = "absolute flex items-center overflow-hidden rounded-[3px] border px-1.5 text-left text-[10.5px] leading-none cursor-grab active:cursor-grabbing";
  const subCount = l.subs.length + l.lost.length;
  const line = ({ key, kind, label, person }: Line, height: number, children: React.ReactNode) => {
    const T = TRACK[kind], offer = (e: React.MouseEvent, f: number) => { if (kind === "camera") cutHere(f); else if (kind === "subpart") { const p = s.partAt(f); if (p) s.addSub(p.name, Math.max(0, Math.min(f - p.start, p.length))); } else openMenu(e, lineActions(kind, person || null, f)); };
    const addHint = kind === "camera" ? `Cut to a new shot at ${seconds(Math.round(head))} (1)` : kind === "subpart" ? "Add a delay at the playhead" : `Something else at ${seconds(Math.round(head))}`, on = !!person && person.id === chosen;
    return (
      <div
        key={key}
        className={cn("relative border-b border-border/60", on && "bg-white/[0.035]")}
        style={{ height }}
        data-track={kind}
        data-person={person?.id}
        onDoubleClick={(e) => {
          if (e.clientX - area.current!.getBoundingClientRect().left <= LABEL) return;
          offer(e, frameAt(e.clientX));
        }}
        onContextMenu={(e) => {
          if (e.clientX - area.current!.getBoundingClientRect().left <= LABEL) return;
          const f = frameAt(e.clientX);
          if (kind === "subpart") { const p = s.partAt(f); if (p) openMenu(e, [{ label: `Add a delay at ${seconds(f)}`, icon: Plus, onSelect: () => s.addSub(p.name, Math.max(0, Math.min(f - p.start, p.length))) }]); }
          else openMenu(e, [...(kind === "camera" ? [{ label: `Cut to a new shot at ${seconds(f)}`, icon: Video, onSelect: () => cutHere(f) }] : lineActions(kind, person || null, f)), { separator: true }, addAnything(f)]);
        }}
      >
        <div className={cn("sticky left-0 z-20 flex h-full w-[148px] items-center gap-1.5 border-r bg-sidebar pl-2 pr-1 text-[11px]", on && "bg-accent")} onPointerDown={(e) => e.stopPropagation()}>
          {person ? <button type="button" className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left" title={person.id === NOBODY ? "Choose who does it" : `${person.title}: what it does, and how it looks`} onClick={() => (person.id === NOBODY ? s.select("action", person.rows[0]) : s.selectWho(person.id))}><PersonPicture p={person} className="size-[19px]" /><span className={cn("min-w-0 flex-1 truncate", person.id === NOBODY && "text-amber-300")}>{label}</span>{person.many > 1 && <span className="shrink-0 text-[10px] text-muted-foreground">{person.many}</span>}</button>
            : <><T.icon className="size-3.5 shrink-0" style={{ color: T.color }} /><span className="min-w-0 flex-1 truncate" title={T.text}>{label}</span></>}
          <button type="button" aria-label={`Add: ${label}`} title={addHint} className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground" onClick={(e) => offer(e, Math.round(head))}><Plus className="size-3.5" /></button>
        </div>
        {children}
      </div>
    );
  };

  return (
    <div className="relative flex h-full select-none flex-col bg-sidebar text-xs" data-cutscene-timeline>
      <Bar adding={adding} setAdding={setAdding}>
        <Button size="sm" variant="ghost" className="h-7 text-muted-foreground" disabled={!inPart || head <= inPart.start || head >= inPart.start + inPart.length} title="The step under the playhead becomes two (S)" onClick={() => s.split()}><Scissors />Split step</Button>
        <Slider className="ml-2 w-20 shrink-0" value={[Math.log(px)]} min={Math.log(MIN_PX)} max={Math.log(MAX_PX)} step={0.04} onValueChange={([v]) => zoomTo(Math.exp(v))} aria-label="Zoom of the time line" title="Zoom (Ctrl + wheel, +/-)" />
        <Button size="sm" variant="ghost" className="h-7 px-1.5 text-[11px] text-muted-foreground hover:text-foreground" title="Fit whole cutscene in view (0)" onClick={fitAll}>Fit</Button>
      </Bar>

      {dragTip && (
        <div className="pointer-events-none absolute left-1/2 top-11 z-40 -translate-x-1/2 rounded border bg-popover px-2 py-0.5 text-[11px] tabular-nums text-foreground shadow">
          {dragTip}
        </div>
      )}

      <div ref={area} className="relative min-h-0 flex-1 overflow-auto" onPointerMove={move} onPointerUp={up} onPointerCancel={() => { held.current = null; setDrag(null); }}>
        <div className="relative" style={{ width: wide, minHeight: "100%" }} onPointerDown={(e) => { if (frameAt(e.clientX) >= 0 && e.clientX - area.current!.getBoundingClientRect().left > LABEL) { s.select(null); down(e, { mode: "head", from: 0 }); } }}>
          <div className="pointer-events-none absolute inset-0 z-0">
            {l.parts.map((p: any) => {
              const active = linkedMain?.row === p.row;
              const looping = s.loopPart && inPart?.row === p.row;
              const pStart = livePartStart(p), pLen = livePartLen(p);
              return (
                <div
                  key={p.index}
                  className={cn("absolute inset-y-0 border-r border-border/35", p.index % 2 === 1 && "bg-white/[0.015]", active && "bg-white/[0.03]", looping && "border-x border-primary/40 bg-primary/[0.05]")}
                  style={{ left: at(pStart), width: Math.max(1, pLen * px) }}
                />
              );
            })}
          </div>

          <div className="sticky top-0 z-30 bg-sidebar">
            <div
              className="relative h-7 border-b border-border/70 bg-muted/15"
              data-track="time"
              onDoubleClick={(e) => {
                if (e.clientX - area.current!.getBoundingClientRect().left <= LABEL) return;
                const p = s.partAt(frameAt(e.clientX));
                s.addPart(p ? p.index + 1 : undefined);
              }}
              onContextMenu={(e) => {
                if (e.clientX - area.current!.getBoundingClientRect().left <= LABEL) return;
                const p = s.partAt(frameAt(e.clientX));
                if (p) openMenu(e, [{ label: `Add a step after ${stepTitle(p)}`, icon: Plus, onSelect: () => s.addPart(p.index + 1) }]);
              }}
            >
              <div className="sticky left-0 z-20 flex h-full w-[148px] items-center gap-1.5 border-r bg-sidebar pl-2 pr-1 text-[10.5px] font-medium text-muted-foreground" title={TRACK.time.text}>
                <span className="min-w-0 flex-1 truncate">Steps</span>
                <button type="button" aria-label="Add: Step" title="Add a step after the playhead (P)" className="cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground" onPointerDown={(e) => e.stopPropagation()} onClick={() => s.addPart()}><Plus className="size-3.5" /></button>
              </div>
              {l.parts.map((p: any) => {
                const pStart = livePartStart(p), long = livePartLen(p), moving = drag?.moved && drag.mode === "part" && drag.row === p.row, on = sel?.row === p.row, ownsSel = !on && linkedMain?.row === p.row, barW = Math.max(6, long * px);
                return (
                  <div
                    key={p.index}
                    role="button"
                    tabIndex={-1}
                    data-part={p.index}
                    title={[`${p.index + 1}. ${stepTitle(p)} · ${seconds(p.length)}`, p.row.SuspendFlag > 0 && "Stops after it", p.row.WaitUserInputFlag > 0 && "Waits for a button", "Drag to reorder · drag right edge to resize"].filter(Boolean).join(" · ")}
                    onPointerDown={(e) => down(e, { mode: "part", kind: "time", row: p.row, from: p.start })}
                    onContextMenu={(e) => {
                      s.select("time", p.row);
                      openMenu(e, [
                        { label: "Play from here", icon: Play, onSelect: () => { s.seek(p.start); s.play(); } },
                        { separator: true },
                        addAnything(p.start),
                        { separator: true },
                        { label: "Step before", icon: Plus, onSelect: () => s.addPart(p.index) },
                        { label: "Step after", icon: Plus, onSelect: () => s.addPart(p.index + 1) },
                        { label: "Duplicate", icon: Copy, shortcut: "Ctrl+D", onSelect: () => s.duplicateSelected() },
                        { separator: true },
                        { label: "Delete", icon: Trash2, shortcut: "Del", onSelect: () => s.remove("time", p.row) },
                      ]);
                    }}
                    className={cn(
                      "group/clip absolute inset-y-0 flex cursor-grab items-center gap-1.5 overflow-hidden border-r border-border/80 text-left text-[10.5px] leading-none text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground active:cursor-grabbing",
                      barW >= 36 ? "px-2" : barW >= 20 ? "justify-center px-1" : "px-0",
                      on && "bg-accent text-foreground shadow-[inset_0_-2px_0_0_var(--primary)]",
                      ownsSel && "bg-accent/40 text-foreground/90",
                      moving && "z-10 opacity-80",
                      bad.has(p.row) && "shadow-[inset_0_-2px_0_0_#fbbf24]",
                    )}
                    style={{ left: at(pStart) + (moving ? (drag!.frame - drag!.from) * px : 0), width: barW }}
                  >
                    {barW >= 20 && <span className="shrink-0 text-[9.5px] tabular-nums opacity-60">{p.index + 1}.</span>}
                    {barW >= 36 && <span className="min-w-0 flex-1 truncate font-medium">{hasName(p.name) && nameTitle(p.name)}</span>}
                    {p.row.WaitUserInputFlag > 0 && barW > 56 && <Hand className="size-3 shrink-0 text-sky-300" aria-label="Waits for a button" />}
                    {p.row.SuspendFlag > 0 && barW > 56 && <Pause className="size-3 shrink-0 text-amber-300" aria-label="Stops after it" />}
                    {barW > 90 && <span className="shrink-0 pr-1 text-[10px] tabular-nums opacity-70">{seconds(long)}</span>}
                    {p.row.SuspendFlag > 0 && <span className="absolute inset-y-0 right-0 w-0.5 bg-amber-300" title="The cutscene can stop here" />}
                    <span role="slider" aria-label={`Length of ${stepTitle(p)}`} aria-valuenow={p.length} title="Drag to change the length (, / .)" className="absolute inset-y-0 right-0 w-2 cursor-ew-resize group-hover/clip:bg-white/15 hover:bg-white/35" onPointerDown={(e) => down(e, { mode: "length", kind: "time", row: p.row, from: p.start + p.length, min: p.start + 1 })} />
                  </div>
                );
              })}
              <button
                type="button"
                title="Add a step at the end"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => s.addPart(l.parts.length)}
                style={{ left: partsRight + 6 }}
                className="absolute top-1 flex h-5 cursor-pointer items-center gap-0.5 rounded px-1.5 text-[10.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <Plus className="size-3" />Step
              </button>
            </div>

            <div
              className="relative h-5 cursor-pointer border-b bg-sidebar"
              data-ruler
              onPointerDown={(e) => { if (e.clientX - area.current!.getBoundingClientRect().left > LABEL) down(e, { mode: "head", from: 0 }); }}
            >
              <div className="sticky left-0 top-0 z-10 h-full w-[148px] border-r bg-sidebar" />
              {Array.from({ length: Math.ceil((wide - LABEL) / px / step) }, (_, i) => i * step).map((f) => (
                <span key={f} className="pointer-events-none absolute top-0 h-full border-l border-border/70 pl-1 pt-0.5 text-[10px] tabular-nums text-muted-foreground" style={{ left: at(f) }}>{f % 60 === 0 ? `${f / 60}s` : `${Number((f / 60).toFixed(2))}s`}</span>
              ))}
            </div>
          </div>

          {(showSubs || l.lost.length > 0) && line({ key: "subpart", kind: "subpart", label: TRACK.subpart.label }, Math.max(1, l.lanes) * 24 + 6, [...l.subs, ...l.lost.map((x: any) => ({ ...x, lane: 0 }))].map((p: any, i: number) => {
            const d = drag?.moved && drag.row === p.row ? drag : null, start = d?.mode === "sub" ? d.frame : p.start, long = d?.mode === "subLength" ? Math.max(1, d.frame - p.start) : p.length, on = sel?.row === p.row;
            return (
              <div key={i} role="button" tabIndex={-1} data-sub={i} title={`${nameTitle(p.name)} · starts ${seconds(p.row.MainPartStep)} into ${l.parts.some((x: any) => x.name === p.row.MainPartName) ? stepTitle(l.at(p.row.MainPartName)) : nameTitle(p.row.MainPartName)} · ${seconds(p.length)}`} onPointerDown={(e) => down(e, { mode: "sub", kind: "subpart", row: p.row, from: p.start })} className={cn(clip, "h-5 border-black/40 bg-[#443a63] text-foreground", on && "border-foreground bg-[#5d5086]", bad.has(p.row) && "border-amber-400")} style={{ left: at(start), width: Math.max(6, long * px - 1), top: 4 + p.lane * 24 }}>
                <span className="truncate">{nameTitle(p.name)}</span>
                <span role="slider" aria-label={`Length of ${nameTitle(p.name)}`} aria-valuenow={p.length} className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize hover:bg-white/25" onPointerDown={(e) => down(e, { mode: "subLength", kind: "subpart", row: p.row, from: p.start + p.length, min: p.start + 1 })} />
              </div>
            );
          }))}

          {lines.map((L) => { const { kind, person } = L, tall = kind === "camera" ? 42 : 19;
            // Things that do not cover each other share a line; what would cover another goes below.
            const T = TRACK[kind], ends: number[] = [], list = cut.events(kind, l).filter((e: any) => !person || person.rows.includes(e.row)).sort((a: any, b: any) => a.start - b.start).map((e: any) => {
              const ownerMain = cut.mainPartOf(e.row.PartName, l);
              const isZoneCam = kind === "camera" && !e.row.AnimCameraName;
              const nextCam = isZoneCam ? nextCameraAfter(e.row) : null;
              const afterNextCam = nextCam ? nextCameraAfter(nextCam.row) : null;
              const baseLen = kind === "wipe" ? (e.row.WipeType < 2 ? (e.row.WipeFrame > 0 ? e.row.WipeFrame : 60) : 20) : Math.max(1, e.length);
              // Live start and length during part ripple or adjacent camera rolling-cut drag.
              let liveStart = e.start, liveLen = baseLen;
              if (draggingPart && ownerMain) {
                if (ownerMain.index > draggingPart.index) liveStart = e.start + partShift;
                else if (ownerMain.row === draggingPart.row && !e.part?.sub && kind !== "wipe" && !(kind === "camera" && e.row.AnimCameraName) && (!isZoneCam || !nextCam)) {
                  liveLen = Math.max(1, baseLen + partShift);
                } else if (isZoneCam && !nextCam) {
                  liveLen = Math.max(1, liveTotal - liveStart);
                } else if (isZoneCam && nextCam) {
                  const nextOwner = cut.mainPartOf(nextCam.row.PartName, l);
                  if (nextOwner && nextOwner.index > draggingPart.index) liveLen = Math.max(1, baseLen + partShift);
                }
              }
              if (drag?.moved && drag.mode === "eventLength" && drag.row === e.row) liveLen = Math.max(1, drag.frame - liveStart);
              else if (draggingCamNext && draggingCamNext.row === e.row) {
                const origEnd = e.start + baseLen;
                liveStart = drag!.frame;
                liveLen = Math.max(1, origEnd - liveStart);
              }
              const x = at(liveStart), w = kind === "wipe" && e.row.WipeType >= 2 ? Math.max(54, liveLen * px) : Math.max(24, liveLen * px - 1);
              let lane = ends.findIndex((n) => n <= x + 1); if (lane < 0) lane = ends.length; ends[lane] = x + w;
              const canResize = kind === "wipe" ? e.row.WipeType < 2 : isZoneCam ? !!nextCam : true;
              const maxFrame = isZoneCam && nextCam ? Math.max(liveStart + 1, (afterNextCam ? afterNextCam.start : l.total) - 1) : undefined;
              return { ...e, x, w, lane, len: liveLen, baseLen, liveStart, ownerMain, canResize, maxFrame, isZoneCam, nextCam };
            });
            const gameFilms = kind === "camera" ? s.builtInFilms().map((f) => {
              const x = at(f.start), len = Math.max(1, f.end - f.start), w = Math.max(24, len * px - 1);
              let lane = ends.findIndex((n) => n <= x + 1); if (lane < 0) lane = ends.length; ends[lane] = x + w;
              return { ...f, x, w, lane, len };
            }) : [];
            return line(L, Math.max(1, ends.length) * (tall + 4) + 6, <>
              {gameFilms.map((f, i) => (
                <div
                  key={`film-${i}`}
                  data-game-camera
                  title={`Camera of the game: ${f.name}.canm, in ${f.source}.arc\nDrag its keyframes here, or the picture to change what they show. A double click opens it in the 3D view.`}
                  onPointerDown={(ev) => { if (ev.button) return; ev.stopPropagation(); s.select(null); down(ev, { mode: "head", from: 0 }); }}
                  onDoubleClick={(ev) => { ev.stopPropagation(); void s.editBuiltInFlight(f, s.head); }}
                  onContextMenu={(ev) => {
                    openMenu(ev, [
                      { label: "Edit camera flight in 3D…", icon: Film, onSelect: () => void s.editBuiltInFlight(f, s.head) },
                      { label: "Cut to a new shot here", icon: Video, onSelect: () => cutHere(Math.round(s.head)) },
                    ]);
                  }}
                  className="absolute flex h-[42px] cursor-pointer items-start gap-1.5 overflow-hidden rounded-[3px] border border-dashed border-[#ff6b6b]/45 bg-[#ff6b6b]/[0.07] px-1.5 pt-2 text-left text-[10.5px] leading-none text-muted-foreground hover:border-[#ff6b6b]/70 hover:text-foreground"
                  style={{ left: f.x, width: Math.max(8, f.w), top: 4 + f.lane * (tall + 4) }}
                >
                  <Film className="size-3 shrink-0 text-[#ff6b6b]/75" />
                  <span className="min-w-0 flex-1 truncate pb-1">Camera of the game: {spaced(f.name)}</span><Keys from={f.start} px={px} onSelect={() => s.select(null)} />
                  {f.w > 130 && <span className="shrink-0 text-[9.5px] tabular-nums opacity-70">{seconds(f.len)}</span>}
                </div>
              ))}
              {list.map((e: any, i: number) => {
              const on = sel?.row === e.row, moving = drag?.moved && drag.mode === "event" && drag.row === e.row;
              const left = moving ? at(drag!.frame) : e.x;
              const off = e.ownerMain ? Math.max(0, e.start - e.ownerMain.start) : 0;
              const whereNote = !e.part ? "Its step is missing" : e.ownerMain ? `${stepTitle(e.ownerMain)}${off > 0 ? ` +${seconds(off)}` : ""} · ${seconds(e.len)}` : `At ${seconds(e.start)} · ${seconds(e.len)}`;
              const showDur = e.w > 110 && !(kind === "wipe" && e.row.WipeType >= 2);
              return (
                <div
                  key={i}
                  role="button"
                  tabIndex={-1}
                  data-event={kind}
                  title={`${saying(kind, e.row)}\n${whereNote}`}
                  onPointerDown={(ev) => down(ev, { mode: "event", kind, row: e.row, from: e.start })}
                  onContextMenu={(ev) => {
                    s.select(kind, e.row);
                    openMenu(ev, [
                      { label: `Go to ${seconds(e.start)}`, icon: Play, onSelect: () => s.seek(e.start) },
                      ...(kind === "camera" && e.row.AnimCameraName ? [{ label: "Edit camera flight in 3D…", icon: Film, onSelect: () => void s.editRowFlight(e.row, Math.max(e.start, s.head)) }] : []),
                      { label: "Duplicate", icon: Copy, shortcut: "Ctrl+D", onSelect: () => s.duplicateSelected() },
                      { separator: true },
                      { label: "Delete", icon: Trash2, shortcut: "Del", onSelect: () => s.remove(kind, e.row) },
                    ]);
                  }}
                  className={cn(clip, "group/clip gap-1.5 bg-background/80 text-foreground", kind === "camera" ? "h-[42px] py-0 pl-0" : "h-[19px]", moving && "z-20 opacity-85", bad.has(e.row) && "border-amber-400")}
                  style={{ left, width: Math.max(8, e.w), top: 4 + e.lane * (tall + 4), borderColor: on ? "var(--foreground)" : bad.has(e.row) ? undefined : `${T.color}66`, background: `color-mix(in srgb, ${T.color} ${on ? 38 : 20}%, var(--background))` }}
                >
                  {kind === "camera" && e.w > 40 && <Small from={s.smallOf(e.row)} />}
                  <span className={cn("min-w-0 flex-1 truncate", kind === "camera" && e.row.AnimCameraName && "-translate-y-2 py-1")}>{doing(kind, e.row)}</span>{kind === "camera" && e.row.AnimCameraName && <Keys from={e.start} px={px} onSelect={() => s.select(kind, e.row)} />}
                  {showDur && <span className="shrink-0 pr-1 text-[9.5px] tabular-nums text-foreground/65">{seconds(e.len)}</span>}
                  {e.canResize && e.w >= 16 && (
                    <span
                      role="slider"
                      aria-label={`Length of ${T.one}`}
                      aria-valuenow={e.baseLen}
                      title={e.isZoneCam ? "Drag to move the next camera cut (, / .)" : "Drag to change the length (, / .)"}
                      className="absolute inset-y-0 right-0 w-2 cursor-ew-resize group-hover/clip:bg-white/15 hover:bg-white/35"
                      onPointerDown={(ev) => down(ev, { mode: "eventLength", kind, row: e.row, from: e.start + e.baseLen, min: e.start + 1, max: e.maxFrame })}
                    />
                  )}
                </div>
              );
            })}
            {person && !list.length && !person.mario && <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 text-[10.5px] text-muted-foreground/60" style={{ left: LABEL + 8 }}>Only stands there. Double-click to make it do something.</span>}
            </>);
          })}

          {drag?.moved && (drag.mode === "event" || drag.mode === "eventLength" || drag.mode === "length") && (
            <div className={cn("pointer-events-none absolute inset-y-0 z-20 w-px", drag.snapped ? "bg-sky-400" : "bg-foreground/45")} style={{ left: at(drag.frame) }} />
          )}
          <div className="pointer-events-none absolute inset-y-0 z-20 w-px bg-primary" style={{ left: at(head) }}><div className="sticky top-[28px] z-30 -ml-[5px] h-2.5 w-[11px] rounded-b-sm bg-primary" /></div>
        </div>
      </div>
      <div className="flex h-7 shrink-0 items-center gap-1.5 border-t px-3 text-[11px] text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">Drag something to move it, or its right edge to make it longer. Double-click a line to add there. Space plays.</span>
        <button type="button" onClick={() => void dialogs.open("help", { tab: "shortcuts" })} className="flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] hover:bg-accent hover:text-foreground" title="All keyboard shortcuts (Ctrl+/)">
          <Keyboard className="size-3" />Shortcuts
        </button>
        {subCount > 0 && <button type="button" onClick={() => setShowSubs((x) => !x)} className={cn("shrink-0 cursor-pointer rounded px-1.5 py-0.5 text-[10.5px]", showSubs ? "bg-accent text-foreground" : "hover:bg-accent hover:text-foreground")} title="Show or hide what begins a while after its step">
          Delays ({subCount})
        </button>}
      </div>
      <MenuAt at={menu} items={menu?.items || []} onClose={() => setMenu(null)} />
    </div>
  );
}

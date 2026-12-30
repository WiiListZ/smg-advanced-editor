// What the player sees at the playhead. It can be worked on directly: characters are clicked, dragged and
// turned, and the shot is framed by dragging the picture, like a camera on a set.
import * as React from "react";
import * as THREE from "three";
import { Camera, ChevronDown, Film, Globe2, Loader2, Plus, RotateCw, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { useJob } from "@/app/common";
import { newEditKey } from "@/app/fields";
import { scene, useScene } from "@/app/cutscene";
import { act, bodyOf, canFrame, groundAt, hold, nearer, personAt, personBy, personOf, putPerson, setShot, turned, type Body, type Person } from "@/app/cutscene-direct";
import { spaced } from "../../../js/core/names.js";
import { inPicture, orbit, slide } from "../../../js/core/cutscene-shots.js";
import { readSetting } from "../../../js/core/messages.js";
import { TALKS, actionKind } from "../../../js/data/cutscene-words.js";
import { Balloon, lookOf } from "../text/balloon";
import { ShotPicker, doesOf } from "./Choose";
import { saying } from "./words";

export async function openGalaxy(name: string) { const was = scene.item; await ed.openStage(name); if (ed.stage?.name === name || ed.stage) { ed.setWorkspace("cutscenes"); if (scene.item !== was && was) await scene.open(was); scene.bump(); } }

type Held = { mode: "person" | "orbit" | "slide" | "none"; x: number; y: number; moved: boolean; view: any; person?: Person; body?: Body; at?: { x: number; y: number }; to?: THREE.Matrix4 | null };
/** The words of who talks now, in the balloon of the game. */
function Says({ row, wide, view, frame }: { row: any; wide: number; view: any; frame: number }) {
  const p = personOf("action", row), e: any = p?.entry, { value: m } = useJob(async () => (e?.row.MessageId >= 0 ? ed.messageOf(e) : null), [e, e?.row.MessageId, ed.language, ed.game.history.version]), first = m?.found[0];
  if (!first?.message.text) return <div className="pointer-events-none absolute bottom-3 left-1/2 max-w-[80%] -translate-x-1/2 truncate rounded bg-background/85 px-3 py-1.5 text-xs">{p?.title || "Somebody"} talks{p && e && !(e.row.MessageId >= 0) ? ", but has no words yet" : ""}</div>;
  // As in the game: a balloon over the head of who talks, or the big one of a scene at the bottom.
  const kind = lookOf(first.kind, readSetting(first.message, first.kind, "balloon"), readSetting(first.message, first.kind, "talk")), b = kind === "short" && view && p ? bodyOf(p, frame) : null, head = b && inPicture(view, b.feet.clone().addScaledVector(b.up, b.height * 1.02)), over = head && head.x > 0 && head.x < 1 && head.y > 0.05 && head.y < 1.1;
  return <div className="pointer-events-none absolute origin-bottom" style={{ left: `${over ? Math.max(22, Math.min(78, head.x * 100)) : 50}%`, bottom: `${over ? Math.max(4, Math.min(72, (1 - head.y) * 100 + 1)) : 4}%`, transform: `translateX(-50%) scale(${Math.max(0.45, Math.min(1.1, wide / 760))})` }} data-says><Balloon plain first text={first.message.text} kind={first.kind} balloon={readSetting(first.message, first.kind, "balloon")} talk={readSetting(first.message, first.kind, "talk")} /></div>;
}
/** The name over somebody's head; for the one that is selected also a handle to turn it and what it can do. */
function Tag({ p, view, frame, on, busy }: { p: Person; view: any; frame: number; on: boolean; busy: boolean }) {
  const s = scene, b = bodyOf(p, frame), at = b && inPicture(view, b.feet.clone().addScaledVector(b.up, b.height * 1.08)), drag = React.useRef<{ x: number; body: Body; to: THREE.Matrix4 | null } | null>(null); if (!b || !at || at.x < -0.05 || at.x > 1.05 || at.y > 1.05) return null;
  const turn = { onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.stopPropagation(); (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, body: b, to: null }; }, onPointerMove: (e: React.PointerEvent) => { const d = drag.current; if (!d) return; d.to = turned(d.body, (e.clientX - d.x) * 0.018); hold(p, d.to); }, onPointerUp: () => { const d = drag.current; drag.current = null; if (d?.to) putPerson(p, d.to); } };
  return (
    <div className="pointer-events-none absolute z-10 flex -translate-x-1/2 -translate-y-full items-center gap-px" style={{ left: `${Math.max(6, Math.min(94, at.x * 100))}%`, top: `${Math.max(9, at.y * 100)}%` }} data-tag={p.id}>
      <span className={cn("rounded bg-background/85 px-1.5 py-0.5 text-[11px]", on && "rounded-r-none font-medium")}>{p.title}</span>
      {on && !busy && s.inOpenGalaxy && <>
        <button type="button" aria-label={`Turn ${p.title}`} title="Drag left or right to turn" data-turn className="pointer-events-auto flex h-[21px] cursor-ew-resize touch-none items-center bg-background/85 px-1.5 hover:bg-accent" {...turn}><RotateCw className="pointer-events-none size-3" /></button>
        <DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label={`What ${p.title} does now`} title="What it does now" className="pointer-events-auto flex h-[21px] cursor-pointer items-center rounded-r bg-background/85 px-1 hover:bg-accent"><Plus className="size-3" /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="start"><DropdownMenuLabel className="text-xs font-normal text-muted-foreground">From this moment {p.title}</DropdownMenuLabel>{doesOf(p).map(([d, label, Icon]) => <DropdownMenuItem key={d} onSelect={() => act(p, d)}><Icon />{label.replace(/^./, (x) => x.toLowerCase())}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
      </>}
    </div>
  );
}

const chip = "flex cursor-pointer items-center gap-1 rounded bg-background/80 px-1.5 py-1 text-[11px] hover:bg-accent";
export function Picture() {
  const s = useScene(), box = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null), [size, setSize] = React.useState([640, 360]), place = s.item.places[0], held = React.useRef<Held | null>(null), [hover, setHover] = React.useState<string | null>(null), [busy, setBusy] = React.useState(false), wheel = React.useRef<{ timer: number; view: any } | null>(null), looking = React.useRef(0), [picking, setPicking] = React.useState(false);
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const fit = () => { const w = Math.min(el.clientWidth - 16, (el.clientHeight - 16) * 16 / 9); setSize([Math.max(64, Math.round(w)), Math.max(36, Math.round(w * 9 / 16))]); }; fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect(); }, []);
  const { event, view: shotView, film, why, near } = s.seen(s.head), view = s.framing || shotView, key = view ? [...view.eye.toArray(), ...view.target.toArray(), ...view.up.toArray().map((n: number) => n * 100), view.fov].map((n: number) => Math.round(n * 10)).join() : "";
  React.useEffect(() => { void s.ensurePreview(); }, [s.item, ed.stage, ed.game]);
  React.useEffect(() => s.findStar(), [s.item, s.entry, s.view]);
  React.useEffect(() => { void s.gather().catch((e) => console.warn("Cutscene", e)); }, [s.item, s.cut, s.entry, ed.game.history.version, ed.loadingModels > 0, s.view?.scenario, s.previewPending]); React.useEffect(() => () => s.curtain(), []);
  // Drawn again whenever the playhead moves: the actors move even while the camera stands still.
  React.useEffect(() => { if (view && canvas.current && s.view) s.renderPreview(canvas.current, view, s.head); }, [key, s.head, s.show, s.show?.ready, size[0], ed.loadingModels, ed.drawable, s.previewStamp]);
  const wipe = s.wipeAt(s.head), l = s.cut.layout(), now = [...l.parts, ...l.subs].filter((p: any) => s.head >= p.start && s.head < p.start + Math.max(1, p.length)).map((p: any) => p.name), talks = s.cut.events("action", l).filter((e: any) => now.includes(e.row.PartName) && TALKS.has(actionKind(ed.game.id, e.row.ActionType)));
  const can = canFrame(), flight = !film && event?.row.AnimCameraName ? event.row : null, sel = s.selected, who = s.who || (sel && (sel.kind === "action" || sel.kind === "player") ? personOf(sel.kind, sel.row)?.id : null) || null, chosen = personBy(who), over = hover && hover !== who ? personBy(hover) : null;
  // While one works, a black picture would only be in the way.
  const dark = s.playing ? wipe.amount : Math.min(wipe.amount, 0.45);

  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const down = (e: React.PointerEvent) => {
    if (!view || held.current || (e.button !== 0 && e.button !== 1 && e.button !== 2)) return; if (e.button === 1) e.preventDefault(); const p = at(e), slideIt = e.button !== 0 || e.shiftKey, hit = !slideIt && s.show?.ready ? personAt(view, p.x, p.y) : null, h: Held = { mode: slideIt ? "slide" : "orbit", ...{ x: e.clientX, y: e.clientY }, moved: false, view };
    if (hit) { h.person = hit.person; const body = bodyOf(hit.person), feet = body && inPicture(view, body.feet); h.mode = !hit.big && body && feet && s.inOpenGalaxy ? "person" : can === "yes" ? "orbit" : "none"; if (body && feet) { h.body = body; h.at = feet; } } else if (can !== "yes") h.mode = "none";
    held.current = h; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const h = held.current; if (!h) { if (!view || s.playing || !s.show?.ready || looking.current) return; const p = at(e); looking.current = requestAnimationFrame(() => { looking.current = 0; const hit = held.current ? null : personAt(view, p.x, p.y); setHover(hit?.person.id || null); }); return; }
    if (!h.moved && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 4) return; if (!h.moved) { h.moved = true; s.stop(); if (h.mode === "orbit" || h.mode === "slide") { s.arrive(); h.view = s.shotAt(s.head).view || h.view; } if (h.mode !== "none") setBusy(true); if (h.mode === "person") s.selectWho(h.person!.id); }
    const dx = (e.clientX - h.x) / size[0], dy = (e.clientY - h.y) / size[1];
    if (h.mode === "person") { const m = groundAt(h.view, h.at!.x + dx, h.at!.y + dy, h.body!); if (m) { h.to = m; h.body = { ...h.body!, up: new THREE.Vector3(0, 1, 0).transformDirection(m), front: new THREE.Vector3(0, 0, 1).transformDirection(m) }; hold(h.person!, m); } }
    else if (h.mode !== "none") s.frameWith(h.mode === "orbit" ? orbit(h.view, dx, dy) : slide(h.view, dx, dy * 9 / 16));
  };
  const up = () => {
    const h = held.current; held.current = null; setBusy(false); if (!h) return;
    if (!h.moved) { if (h.mode === "slide") return; if (h.person) s.selectWho(h.person.id); else if (s.who || s.selected) s.select(null); else s.toggle(); return; }
    if (h.mode === "person") { if (h.to) putPerson(h.person!, h.to); } else if (h.mode !== "none" && s.framing) { const v = s.framing; setShot(v); s.frameWith(null); }
  };
  const cancel = () => { const h = held.current; held.current = null; setBusy(false); s.frameWith(null); if (h?.person) hold(h.person, null); };
  React.useEffect(() => {
    const el = canvas.current; if (!el) return;
    const roll = (e: WheelEvent) => { const v = s.framing || s.seen(s.head).view; if (!v || e.ctrlKey || held.current || canFrame() !== "yes") return; e.preventDefault(); s.stop(); if (!s.framing) s.arrive(); const next = nearer(s.framing || s.shotAt(s.head).view || v, e.deltaY); s.frameWith(next); if (wheel.current) clearTimeout(wheel.current.timer); wheel.current = { view: next, timer: window.setTimeout(() => { wheel.current = null; if (s.framing !== next) return; setShot(next, { key: newEditKey() }); s.frameWith(null); }, 420) }; };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape" && held.current?.moved) { e.preventDefault(); e.stopPropagation(); cancel(); } };
    el.addEventListener("wheel", roll, { passive: false }); window.addEventListener("keydown", escape, true); return () => { el.removeEventListener("wheel", roll); window.removeEventListener("keydown", escape, true); if (wheel.current) clearTimeout(wheel.current.timer); cancelAnimationFrame(looking.current); };
  }, []);

  const other = !s.inOpenGalaxy && place?.[2] ? place[2] : null, hint = !view || s.playing ? "" : other ? "" : can === "flight" ? "This shot flies along keyframes: edit them in 3D. Characters can be dragged." : "Drag a character to move it. Drag the picture to turn the camera, right-drag to slide it, wheel to go closer.";
  return (
    <div className="flex h-full min-h-0 flex-col bg-black/40">
      <div ref={box} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div className="relative overflow-hidden rounded-sm bg-black" style={{ width: size[0], height: size[1] }} data-picture={view ? "view" : "none"}>
          <canvas ref={canvas} width={Math.min(1280, size[0] * 2)} height={Math.min(720, size[1] * 2)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={() => setHover(null)} onContextMenu={(e) => e.preventDefault()} className={cn("size-full touch-none", !view ? "invisible" : hover ? "cursor-pointer" : can === "yes" ? "cursor-grab active:cursor-grabbing" : "cursor-default")} />
          {!view && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center text-xs text-muted-foreground">{s.previewLoading ? <Loader2 className="size-6 animate-spin opacity-60" /> : <Camera className="size-6 opacity-60" />}<span className="max-w-sm">{why}</span>{!s.previewLoading && other && <Button size="sm" variant="secondary" onClick={() => void openGalaxy(other)}><Globe2 />Open {ed.galaxyTitle(other)}</Button>}</div>}
          {dark > 0 && <div className="pointer-events-none absolute inset-0" style={wipe.circle ? { background: `radial-gradient(circle at center, transparent ${(1 - wipe.amount) * 72}%, ${wipe.colour} ${(1 - wipe.amount) * 72 + 0.5}%)`, opacity: s.playing ? 1 : 0.45 } : { background: wipe.colour, opacity: dark }} />}
          {view && dark < wipe.amount && wipe.amount > 0.5 && <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-background/80 px-1.5 py-0.5 text-[11px] text-muted-foreground">{wipe.colour === "#fff" ? "White" : "Dark"} here in the game: a fade covers it</div>}
          {talks.length > 0 && <Says row={talks[0].row} wide={size[0]} view={view} frame={s.head} />}
          {view && !s.playing && over && <Tag p={over} view={view} frame={s.head} on={false} busy={busy} />}
          {view && !s.playing && chosen && <Tag p={chosen} view={view} frame={s.head} on busy={busy} />}
          {view && !s.framing && (event || film || near) && (
            <div className="pointer-events-none absolute left-2 top-2 max-w-[calc(100%-16rem)] truncate rounded bg-background/80 px-1.5 py-1 text-[11px] text-muted-foreground" data-near={near || undefined} title={near ? why : film ? `A camera built into ${film.source} (${film.name}.canm). Add a shot to use another one.` : undefined}>
              {near ? "No shot here yet: the game uses its own camera" : film ? `Camera of the game: ${spaced(film.name)}` : saying("camera", event.row)}
            </div>
          )}
          <div className="absolute right-2 top-2 flex items-center gap-1.5">
            {view && !s.inOpenGalaxy && s.previewPending && <div className="pointer-events-none flex items-center gap-1 rounded bg-background/80 px-1.5 py-1 text-[11px] text-muted-foreground"><Loader2 className="size-3 animate-spin" />Loading models…</div>}
            {view && other && <button type="button" className={chip} data-open-here onClick={() => void openGalaxy(other)}><Globe2 className="size-3" />Open the galaxy to change it</button>}
            {(film || flight) && <button type="button" onClick={() => void (film ? s.editBuiltInFlight(film, s.head) : s.editRowFlight(flight, s.head))} className={chip}><Film className="size-3" />Edit the flight in 3D</button>}
            {view && s.inOpenGalaxy && !s.playing && <Popover open={picking} onOpenChange={(o) => { setPicking(o); if (!o) s.frameWith(null); }}><PopoverTrigger asChild><button type="button" className={chip} data-new-shot><Video className="size-3" />{near ? "Make a shot" : "New shot"}<ChevronDown className="size-3 opacity-60" /></button></PopoverTrigger><PopoverContent align="start" side="right" sideOffset={14} className="w-80 p-3"><ShotPicker fresh onDone={() => setPicking(false)} /></PopoverContent></Popover>}
          </div>
        </div>
      </div>
      <div className="flex h-6 shrink-0 items-center justify-center truncate px-3 text-[11px] text-muted-foreground" data-picture-hint>{hint}</div>
    </div>
  );
}

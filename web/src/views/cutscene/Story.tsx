// A cutscene as a story: one card for each step, with its picture, who does what, and the words themselves.
// The same scene as on the time line, told instead of measured.
import * as React from "react";
import { Camera, ChevronDown, Copy, Ellipsis, Film, Hand, Minus, Pause, Play, Plus, Trash2, Video, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { useJob } from "@/app/common";
import { newEditKey } from "@/app/fields";
import { hasName, nameTitle, scene, seconds, useScene, type Kind } from "@/app/cutscene";
import { NOBODY, personOf, shotsOf, todo, type Person } from "@/app/cutscene-direct";
import { spaced } from "../../../js/core/names.js";
import { fromWords, readable, toWords } from "../../../js/formats/tags.js";
import { TALKS, actionKind } from "../../../js/data/cutscene-words.js";
import { writeTalk } from "../text/talk";
import { writeText } from "../text/words";
import { AddList, NextStep, PersonPicture, ShotPicker, popover, quiet } from "./Choose";
import { TRACK, doing } from "./words";

const CARD = 224, big = (t: string) => t.replace(/^./, (x) => x.toUpperCase()), tool = "flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent";
const isTalk = (e: any) => e.kind === "action" && TALKS.has(actionKind(ed.game.id, e.row.ActionType) || "");

/** The picture of a step, as it is a moment after it begins. */
function Still({ from }: { from: HTMLCanvasElement | null }) { const ref = React.useRef<HTMLCanvasElement>(null); React.useEffect(() => { const c = ref.current; if (c && from) { const g = c.getContext("2d")!; g.clearRect(0, 0, c.width, c.height); g.drawImage(from, 0, 0); } }); return <canvas ref={ref} width={384} height={216} className={cn("block aspect-video w-full bg-black/50", !from && "opacity-40")} />; }

/** What somebody says, written where it is read. */
function Words({ e, p }: { e: any; p: Person }) {
  const s = scene, x: any = p.entry, id = x?.row.MessageId ?? -1, first = s.cut.events("action").filter((o: any) => o.part && isTalk(o) && p.rows.includes(o.row)).sort((a: any, b: any) => a.start - b.start)[0], mine = first?.row === e.row, open = s.inOpenGalaxy, asked = s.writing === e.row;
  const { value: m } = useJob(async () => (id >= 0 && x ? ed.messageOf(x) : null), [x, id, ed.language, ed.game.history.version]), f = m?.found[0], said = f ? toWords(f.message.text, f.kind) : "", [text, setText] = React.useState<string | null>(null), key = React.useRef(""), area = React.useRef<HTMLTextAreaElement>(null), ready = id < 0 || !!f;
  React.useEffect(() => { if (!asked || !mine || !open || !ready) return; const t = setTimeout(() => { area.current?.focus(); area.current?.select(); s.writing = null; }, 120); return () => clearTimeout(t); }, [asked, mine, open, ready]);
  if (!x) return null;
  if (!mine) return <p className="m-0 px-1.5 pb-1 pl-8 text-[11px] text-muted-foreground">Says the same as in step {(s.cut.mainPartOf(first?.row.PartName)?.index ?? 0) + 1}.</p>;
  if (id >= 0 && !f) return null; const shown = text ?? said;
  if (!open) return <p className="m-0 line-clamp-4 whitespace-pre-line px-1.5 pb-1.5 pl-8 text-[11.5px] leading-snug text-muted-foreground">{f ? readable(f.message.text, f.kind) : ""}</p>;
  const put = (v: string) => { setText(v); if (f) writeText({ doc: m!.doc, inner: f.inner, index: f.index }, fromWords(v, f.kind), key.current); }, finish = () => { const v = (text || "").trim(); if (!f && v) void writeTalk(x, v).then(() => setText(null)); else setText(null); };
  return (
    <div className="px-1.5 pb-1.5">
      <div className="relative">
        <pre aria-hidden className="invisible m-0 min-h-[34px] whitespace-pre-wrap break-words border px-1.5 py-1 font-sans text-[11.5px] leading-snug">{shown || "What does it say?"}{" "}</pre>
        <textarea ref={area} data-story-words value={shown} placeholder="What does it say?" aria-label={`What ${p.title} says`} spellCheck={false} onFocus={() => { key.current = newEditKey(); setText(said); s.stop(); }} onBlur={finish} onChange={(ev) => put(ev.target.value)} onKeyDown={(ev) => { ev.stopPropagation(); if (ev.key === "Escape" || (ev.key === "Enter" && (ev.ctrlKey || !f) && !ev.shiftKey)) { ev.preventDefault(); area.current?.blur(); } }} className="absolute inset-0 size-full resize-none overflow-hidden rounded border bg-background/40 px-1.5 py-1 text-[11.5px] leading-snug outline-none placeholder:text-muted-foreground/70 focus:border-ring" />
      </div>
      {(m?.found.length || 0) > 1 && <button type="button" onClick={() => s.select("action", e.row)} className="mt-0.5 cursor-pointer text-[11px] text-muted-foreground hover:text-foreground">and {m!.found.length - 1} more…</button>}
    </div>
  );
}

/** One thing that happens in a step. */
function Line({ e, from }: { e: any; from: number }) {
  const s = scene, T = TRACK[e.kind as Kind], p = personOf(e.kind, e.row), on = s.selected?.row === e.row, late = e.start - from, nobody = p?.id === NOBODY;
  return (
    <div className={cn("group/line rounded", on ? "bg-accent" : "hover:bg-accent/50")} data-story-line={e.kind}>
      <div className="flex items-center">
        <button type="button" title={late > 0 ? `${seconds(late)} after the step begins` : undefined} onClick={() => { s.select(e.kind, e.row); s.seek(e.start); }} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 px-1.5 py-1 text-left text-[11.5px] leading-snug">
          {p && !nobody ? <PersonPicture p={p} className="size-5" /> : <T.icon className="mx-[3px] size-3.5 shrink-0" style={{ color: T.color }} />}
          <span className={cn("min-w-0 flex-1", nobody && "text-amber-300")}>{p ? <><span className="font-medium">{nobody ? "Who" : p.title}</span> <span className="text-muted-foreground">{doing(e.kind, e.row)}{nobody && "?"}</span></> : big(doing(e.kind, e.row))}</span>
          {late > 0 && <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">+{seconds(late)}</span>}
        </button>
        <button type="button" aria-label="Take it out" title="Take it out" onClick={() => s.remove(e.kind, e.row)} className={cn(tool, "mr-0.5 opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover/line:opacity-100")}><X className="size-3" /></button>
      </div>
      {p && isTalk(e) && <Words e={e} p={p} />}
    </div>
  );
}

function Card({ p, last, grab, lifted }: { p: any; last: boolean; grab: (e: React.PointerEvent, i: number) => void; lifted: boolean }) {
  const s = scene, l = s.cut.layout(), sel = s.selected, end = p.start + Math.max(1, p.length), here = s.head >= p.start && (s.head < end || last), all = s.cut.eventsInPart(p, l), shot = all.find((e: any) => e.kind === "camera" && e.start === p.start) || null, lines = all.filter((e: any) => e !== shot), on = sel?.row === p.row, open = s.inOpenGalaxy, [picking, setPicking] = React.useState(false), [adding, setAdding] = React.useState(false), wipe = s.wipeAt(Math.max(p.start, Math.min(end - 1, p.start + 24)));
  const go = () => { s.select("time", p.row); s.seek(p.start); }, before = shotsOf().some((e: any) => e.start < p.start), film = s.builtInFilms().find((f) => f.start <= p.start && f.end > p.start), told = shot ? (shot.row.AnimCameraName ? `Flies: ${spaced(shot.row.AnimCameraName.replace(/\.canm$/i, ""))}` : `Shows ${nameTitle(shot.row.CameraTargetName) || "Mario"}`) : film ? "Camera of the game" : before ? "Same camera" : "The game's camera", longer = (d: number) => s.resizeItem("time", p.row, Math.max(6, p.length + d)), bad = todo().some((t) => t.must && t.row === p.row);
  return (
    <div data-step={p.index} className={cn("flex h-full shrink-0 flex-col overflow-hidden rounded-md border bg-card", on ? "border-foreground/60" : here ? "border-foreground/30" : bad && "border-amber-400/70", lifted && "opacity-50")} style={{ width: CARD }}>
      <div className="flex h-7 shrink-0 cursor-grab touch-none items-center gap-1 pl-2 pr-1 text-xs active:cursor-grabbing" title="Drag to another place in the story" onPointerDown={(e) => grab(e, p.index)}>
        <span className={cn("tabular-nums", here ? "font-semibold" : "text-muted-foreground")}>{p.index + 1}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground" title={hasName(p.name) ? nameTitle(p.name) : undefined}>{hasName(p.name) && nameTitle(p.name)}</span>
        <button type="button" className={tool} aria-label="Shorter" title="Half a second shorter" disabled={p.length <= 6} onPointerDown={(e) => e.stopPropagation()} onClick={() => longer(-30)}><Minus className="size-3" /></button>
        <button type="button" className="min-w-9 cursor-pointer rounded px-1 text-center text-[11px] tabular-nums hover:bg-accent" title="How long it lasts. Click to write it on the right." onPointerDown={(e) => e.stopPropagation()} onClick={go}>{seconds(p.length)}</button>
        <button type="button" className={tool} aria-label="Longer" title="Half a second longer" onPointerDown={(e) => e.stopPropagation()} onClick={() => longer(30)}><Plus className="size-3" /></button>
        <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className={tool} aria-label={`Step ${p.index + 1}: more`} data-step-menu onPointerDown={(e) => e.stopPropagation()}><Ellipsis className="size-3.5" /></button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => { s.seek(p.start); s.play(); }}><Play />Play from here</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem disabled={!p.index} onSelect={() => s.moveStep(p.index, p.index - 1)}>Move earlier</DropdownMenuItem><DropdownMenuItem disabled={last} onSelect={() => s.moveStep(p.index, p.index + 1)}>Move later</DropdownMenuItem><DropdownMenuItem onSelect={() => { s.select("time", p.row); s.duplicateSelected(); }}><Copy />Duplicate</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" onSelect={() => s.remove("time", p.row)}><Trash2 />Delete the step</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      </div>
      <div className="group/still relative shrink-0">
        <button type="button" className="block w-full cursor-pointer" aria-label={`Step ${p.index + 1}`} title="Go to this step" onClick={go}><Still from={s.smallOf(p.row)} />{wipe.amount > 0.5 && <span className="absolute inset-0" style={{ background: wipe.colour, opacity: 0.6 }} />}</button>
        {open ? <Popover open={picking} onOpenChange={(o) => { setPicking(o); if (o) s.seek(p.start); else s.frameWith(null); }}><PopoverTrigger asChild><button type="button" data-step-camera className="absolute bottom-1 left-1 flex max-w-[calc(100%-8px)] cursor-pointer items-center gap-1 rounded bg-background/80 px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground" title="What the camera shows">{shot?.row.AnimCameraName || film ? <Film className="size-3 shrink-0" /> : <Camera className="size-3 shrink-0" />}<span className="truncate">{told}</span><ChevronDown className="size-3 shrink-0 opacity-60" /></button></PopoverTrigger><PopoverContent align="start" side="right" collisionPadding={12} className="w-80 p-3" {...quiet}>{shot && <button type="button" className="mb-2 cursor-pointer text-xs text-muted-foreground hover:text-foreground" onClick={() => { setPicking(false); s.select("camera", shot.row); s.seek(p.start); }}>Everything about this shot…</button>}<ShotPicker fresh={!shot} row={shot?.row} onDone={() => setPicking(false)} />{shot && before && <button type="button" className="mt-2.5 flex cursor-pointer items-center gap-1 text-xs text-muted-foreground hover:text-foreground" onClick={() => { setPicking(false); s.remove("camera", shot.row); }}><Video className="size-3" />Keep the camera of the step before</button>}</PopoverContent></Popover>
          : <span className="absolute bottom-1 left-1 max-w-[calc(100%-8px)] truncate rounded bg-background/80 px-1.5 py-0.5 text-[11px] text-muted-foreground">{told}</span>}
        <span className="absolute inset-x-0 bottom-0 h-0.5">{here && <span className="block h-full bg-primary" style={{ width: `${Math.max(0, Math.min(1, (s.head - p.start) / Math.max(1, p.length))) * 100}%` }} />}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1" data-step-lines>
        {lines.map((e: any, i: number) => <Line key={`${e.kind}${s.cut.rows(e.kind).indexOf(e.row)}|${i}`} e={e} from={p.start} />)}
        {all.some((e: any) => isTalk(e) && actionKind(ed.game.id, e.row.ActionType) === "talk") && <p className="m-0 px-1.5 py-0.5 text-[11px] text-muted-foreground">Goes on when the player has read it.</p>}
        {p.row.WaitUserInputFlag > 0 && <p className="m-0 flex items-center gap-1.5 px-2 py-0.5 text-[11px] text-muted-foreground"><Hand className="size-3" />Waits for a button</p>}
        {p.row.SuspendFlag > 0 && <p className="m-0 flex items-center gap-1.5 px-2 py-0.5 text-[11px] text-muted-foreground"><Pause className="size-3" />The scene stops here</p>}
        <Popover open={adding} onOpenChange={(o) => { setAdding(o); if (o) s.seek(p.start); }}><PopoverTrigger asChild><button type="button" data-step-add className="flex w-full cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-left text-[11.5px] text-muted-foreground hover:bg-accent hover:text-foreground"><Plus className="size-3.5" />At the same time…</button></PopoverTrigger><PopoverContent align="start" side="right" collisionPadding={12} className={popover} {...quiet}><AddList at={p.start} inStep={p} close={() => setAdding(false)} /></PopoverContent></Popover>
      </div>
    </div>
  );
}
/** The place between two steps, where another one can go. */
function Between({ at }: { at: number }) {
  const [open, setOpen] = React.useState(false);
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><button type="button" data-step-between={at} aria-label={`A new step before step ${at + 1}`} title="A new step here" className={cn("group/gap flex h-full w-4 shrink-0 cursor-pointer items-center justify-center text-muted-foreground/40 hover:text-foreground", open && "text-foreground")}><Plus className="size-3.5" /></button></PopoverTrigger><PopoverContent align="center" side="top" collisionPadding={12} className={popover} {...quiet}><NextStep at={at} close={() => setOpen(false)} /></PopoverContent></Popover>;
}

export function Story() {
  const s = useScene(), l = s.cut.layout(), box = React.useRef<HTMLDivElement>(null), held = React.useRef<{ from: number; x: number; to: number | null } | null>(null), [drag, setDrag] = React.useState<{ from: number; to: number } | null>(null), now = s.partAt()?.index ?? 0;
  React.useEffect(() => s.drawSmall(true), [s.item, s.show?.ready, ed.game.history.version, s.view?.scenario, s.previewPending]);
  // The step that is played, or was just chosen, stays in sight, and after the last one what can come next.
  React.useEffect(() => { const el = box.current, c = el?.querySelector(`[data-step="${now}"]`) as HTMLElement | null; if (!el || !c) return; const end = now === l.parts.length - 1 && !s.playing ? el.querySelector("[data-next-step]") as HTMLElement : c, a = c.offsetLeft - 28, b = end.offsetLeft + end.offsetWidth + (end === c ? 28 : 12); if (a < el.scrollLeft) el.scrollTo({ left: a, behavior: "smooth" }); else if (b > el.scrollLeft + el.clientWidth) el.scrollTo({ left: b - el.clientWidth, behavior: "smooth" }); }, [now, l.parts.length]);
  React.useEffect(() => {
    const el = box.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.deltaX || !e.deltaY) return; const inner = (e.target as HTMLElement).closest("[data-step-lines]"); if (inner && inner.scrollHeight > inner.clientHeight + 1) return; e.preventDefault(); el.scrollLeft += e.deltaY; };
    el.addEventListener("wheel", wheel, { passive: false }); return () => el.removeEventListener("wheel", wheel);
  }, []);
  const grab = (e: React.PointerEvent, from: number) => { if (e.button) return; held.current = { from, x: e.clientX, to: null }; box.current!.setPointerCapture(e.pointerId); s.stop(); };
  const move = (e: React.PointerEvent) => { const h = held.current; if (!h || (h.to === null && Math.abs(e.clientX - h.x) < 5)) return; const cards = [...box.current!.querySelectorAll("[data-step]")] as HTMLElement[]; let to = cards.findIndex((c) => { const r = c.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; }); if (to < 0) to = cards.length; h.to = to; setDrag({ from: h.from, to }); };
  const up = () => { const h = held.current; held.current = null; setDrag(null); if (!h) return; if (h.to === null) { const p = l.parts[h.from]; if (p) { s.select("time", p.row); s.seek(p.start); } return; } const to = h.to > h.from ? h.to - 1 : h.to; if (to !== h.from) { s.moveStep(h.from, to); const p = s.cut.layout().parts[to]; if (p) { s.select("time", p.row); s.seek(p.start); } } };
  const mark = (i: number) => drag && drag.to === i && drag.to !== drag.from && drag.to !== drag.from + 1 && <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary" />;
  return (
    <div ref={box} data-story className="relative min-h-0 flex-1 select-none overflow-x-auto overflow-y-hidden bg-sidebar text-xs" onPointerMove={move} onPointerUp={up} onPointerCancel={() => { held.current = null; setDrag(null); }}>
      <div className="flex h-full w-max min-w-full items-stretch py-2 pl-1 pr-3">
        {l.parts.map((p: any) => <React.Fragment key={s.cut.rows("time").indexOf(p.row)}><div className="relative shrink-0"><Between at={p.index} />{mark(p.index)}</div><Card p={p} last={p.index === l.parts.length - 1} grab={grab} lifted={drag?.from === p.index} /></React.Fragment>)}
        <div className="relative w-4 shrink-0">{mark(l.parts.length)}</div>
        <div className="flex h-full shrink-0 flex-col rounded-md border border-dashed p-1.5" style={{ width: CARD }} data-next-step><div className="px-2 pb-1.5 pt-1 text-xs font-medium">{l.parts.length ? "What happens next?" : "What happens first?"}</div><div className="min-h-0 flex-1 overflow-y-auto"><NextStep key={l.parts.length} at={l.parts.length} /></div></div>
      </div>
    </div>
  );
}

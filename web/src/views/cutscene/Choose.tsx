// What can be added to a cutscene, in the words of somebody who tells it: who, what, and how it is shown.
import * as React from "react";
import { Clock, DoorClosed, DoorOpen, Eye, EyeOff, Footprints, LogIn, LogOut, MessageSquareText, Music, PersonStanding, Plus, UserPlus, Users, Video, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { Action } from "@/app/context-actions";
import { scene, seconds, useScene, type Kind } from "@/app/cutscene";
import { MARIO, NOBODY, act, candidates, cannot, framing, people, personBy, placeSomebody, shoot, shotLike, tell, type Does, type Person } from "@/app/cutscene-direct";
import { SIDES, SIZES } from "../../../js/core/cutscene-shots.js";
import { ObjectPicture } from "../level/Catalogue";
import { TRACK } from "./words";

export function PersonPicture({ p, className }: { p: Person; className?: string }) { return p.object ? <ObjectPicture o={{ kind: "object", name: p.object }} className={cn("size-6 shrink-0", className)} /> : <span className={cn("flex size-6 shrink-0 items-center justify-center rounded bg-[#1d1f23]", className)}><Users className="size-3.5 text-muted-foreground" /></span>; }

export const DOES: [Does, string, LucideIcon, string][] = [
  ["talk", "Talks", MessageSquareText, "Its balloon opens. The scene waits until the player has read it."], ["anim", "Plays an animation", PersonStanding, "Any animation of its model."], ["move", "Changes place", Footprints, "Stands in another place from this moment. Drag it there in the picture."],
  ["appear", "Appears", LogIn, "It is not there before this moment."], ["leave", "Disappears", LogOut, "It is gone from this moment."], ["hide", "Hides", EyeOff, "It cannot be seen, but it stays."], ["show", "Is seen again", Eye, "It was hidden before."],
];
export const doesOf = (p: Person) => DOES.filter(([d]) => (p.mario ? !["talk", "appear", "leave"].includes(d) : !["hide", "show"].includes(d)));

const FADE = { WipeName: "フェードワイプ", WipeFrame: 45 };
const SOUNDS: [string, LucideIcon, any][] = [["Music", Music, {}], ["Sound effect", Volume2, {}], ["The music fades out", VolumeX, { BgmWipeoutFrame: 60 }], ["The music from before comes back", Music, { ReturnBgm: 1 }]];
const FADES: [string, LucideIcon, any][] = [["The picture opens from black", DoorOpen, { ...FADE, WipeType: 0 }], ["The picture closes to black", DoorClosed, { ...FADE, WipeType: 1 }]];
/** What a double click or the plus of a line offers, at a frame. */
export function lineActions(kind: Kind, p: Person | null, frame: number): Action[] {
  const put = (k: Kind, v: any) => () => { scene.seek(frame); scene.addAt(k, frame, v); };
  if (p) return doesOf(p).map(([d, label, icon]) => ({ label: `${p.id === NOBODY ? "Somebody" : p.title} ${label.replace(/^./, (x) => x.toLowerCase())}`, icon, onSelect: () => { scene.seek(frame); act(p, d, frame); } }));
  if (kind === "sound") return SOUNDS.map(([label, icon, v]) => ({ label, icon, onSelect: put("sound", v) }));
  if (kind === "wipe") return FADES.map(([label, icon, v]) => ({ label, icon, onSelect: put("wipe", v) })); return [];
}

/** Chooses a shot: whom it shows, how near, from which side. The picture shows it while the pointer is on it. */
export function ShotPicker({ onDone, fresh, only, row }: { onDone?: () => void; fresh: boolean; only?: Person; row?: any }) {
  const s = useScene(), all = people().filter((p) => p.id !== NOBODY && (p.mario || p.entry)), mine = row && all.find((p) => (row.CameraTargetName ? p.jp === row.CameraTargetName : p.mario)), [now] = React.useState(() => (row ? shotLike(row) : {}) as ReturnType<typeof shotLike>), [who, setWho] = React.useState(now.who || (only || mine || all.find((p) => !p.mario) || all[0])?.id), [two, setTwo] = React.useState(!!now.two), [size, setSize] = React.useState(now.size || (row ? "" : "half")), [side, setSide] = React.useState(now.side || (row ? "" : "front")), mario = personBy(MARIO), p = only || personBy(who);
  const both = two && mario && p && !p.mario ? mario : null, look = (z = size, d = side, person = p, pair = both) => person && s.frameWith(framing(person, z || "half", d || "front", pair)), calm = () => s.frameWith(null); const shows = fresh && !only; React.useEffect(() => { if (shows) look(); return calm; }, []); // Beside somebody the picture stays as it is until a button is pointed at.
  const set = (z: string, d: string, person = p, pair = both) => { if (!person) return; z ||= "half"; d ||= "front"; setSize(z); setSide(d); if (fresh) { look(z, d, person, pair); return; } calm(); shoot(person, z, d, { fresh: false, both: pair }); };
  const pill = (on: boolean) => cn("cursor-pointer rounded-md border px-2 py-1 text-xs hover:bg-accent", on ? "border-foreground/50 bg-accent" : "border-border text-muted-foreground hover:text-foreground");
  if (!s.inOpenGalaxy) return <p className="m-0 text-xs text-muted-foreground">Open the galaxy of this cutscene to place its cameras.</p>;
  return (
    <div className="flex flex-col gap-2.5" data-shot-picker onPointerLeave={() => (shows ? look() : calm())}>
      {!only && <div className="flex flex-wrap gap-1">{all.map((x) => <button key={x.id} type="button" className={cn(pill(x.id === who && !two), "flex items-center gap-1.5 pl-1")} onPointerEnter={() => look(size, side, x, null)} onClick={() => { setWho(x.id); setTwo(false); set(size, side, x, null); }}><PersonPicture p={x} className="size-5" />{x.title}</button>)}
        {p && !p.mario && mario && <button type="button" className={pill(two)} onPointerEnter={() => look(size, side, p, mario)} onClick={() => { setTwo(true); set(size, side, p, mario); }}>{p.title} and Mario</button>}</div>}
      {!two && <>
        <div className="flex flex-wrap gap-1">{Object.entries(SIZES).map(([k, [label]]) => <button key={k} type="button" data-size={k} className={pill(size === k)} onPointerEnter={() => look(k, side)} onClick={() => set(k, side)}>{label}</button>)}</div>
        <div className="flex flex-wrap gap-1">{Object.entries(SIDES).map(([k, [label]]) => <button key={k} type="button" data-side={k} className={pill(side === k)} onPointerEnter={() => look(size, k)} onClick={() => set(size, k)}>{label}</button>)}</div>
      </>}
      {fresh && <Button size="sm" className="h-7 self-start text-xs" data-make-shot disabled={!p} onClick={() => { calm(); if (p) shoot(p, size || "half", side || "front", { fresh: true, both }); onDone?.(); }}><Video />Cut to this shot at {seconds(Math.round(s.head))}</Button>}
    </div>
  );
}

export const item = "flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent";
/** Whom: those of the scene, those of the zone, or somebody new. */
export function WhoList({ onPick, mario = true, talk = false }: { onPick: (p: Person) => void; mario?: boolean; talk?: boolean }) {
  const s = useScene(), no = (object: string | null) => (cannot(object, talk)?.never ? <span className="shrink-0 text-[11px] text-muted-foreground">{talk ? "cannot talk here" : "only stands there"}</span> : null), all = people().filter((p) => p.id !== NOBODY && (mario || !p.mario)), more = candidates();
  return <div className="flex max-h-80 flex-col overflow-y-auto" data-who-list>
    {all.map((p) => <button key={p.id} type="button" className={item} onClick={() => onPick(p)}><PersonPicture p={p} /><span className="min-w-0 flex-1 truncate">{p.title}</span>{no(p.object)}</button>)}
    {more.length > 0 && <div className="px-2 pb-1 pt-2 text-[11px] text-muted-foreground">Also here in the galaxy</div>}
    {more.map((c) => { const p: Person = { id: `${c.jp}|-1`, jp: c.jp, castId: -1, title: c.title, object: c.item.row.name, many: c.count, mario: false, kind: "action", rows: [], entry: s.shown(c.item) }; return <button key={c.jp} type="button" className={item} data-candidate={c.item.row.name} onClick={() => onPick(p)}><PersonPicture p={p} /><span className="min-w-0 flex-1 truncate">{c.title}</span>{no(p.object) || (c.count > 1 && <span className="text-[11px] text-muted-foreground">{c.count} of them</span>)}</button>; })}
    {s.inOpenGalaxy && <button type="button" className={item} data-place-somebody onClick={() => void placeSomebody()}><UserPlus className="mx-1 size-4 text-muted-foreground" />Somebody new…</button>}
    {!s.inOpenGalaxy && <p className="m-0 px-2 py-1.5 text-xs text-muted-foreground">Open the galaxy of this cutscene to bring others in.</p>}
  </div>;
}

/** Everything that can be added at a frame. inStep: it begins with this step. */
export function AddList({ at, inStep, close }: { at: number; inStep?: any; close: () => void }) {
  const s = useScene(), [step, setStep] = React.useState<"what" | "shot" | Does | "bring">("what"); React.useEffect(() => () => s.frameWith(null), []);
  const choose = (d: Does) => { const all = people().filter((p) => p.id !== NOBODY && doesOf(p).some(([x]) => x === d)); if (all.length === 1 && !candidates().length) { act(all[0], d, at); close(); } else setStep(d); };
  const line = (label: string, Icon: LucideIcon, run: () => void, color?: string, more = false, id?: string) => <button key={label} type="button" className={item} data-add-what={id} onClick={run}><Icon className="size-4 shrink-0" style={{ color }} /><span className="min-w-0 flex-1 truncate">{label}</span>{more && <span className="text-muted-foreground">…</span>}</button>;
  const head = (t: string) => <div className="px-2 pb-0.5 pt-2 text-[11px] text-muted-foreground first:pt-0.5">{t}</div>, does = DOES.find(([d]) => d === step);
  return <>
        {step === "what" ? <>
          {head(inStep ? `When step ${inStep.index + 1} begins` : `At ${seconds(at)}`)}{line("Another shot", Video, () => setStep("shot"), TRACK.camera.color, true, "shot")}
          {head("Somebody")}{DOES.slice(0, 5).map(([d, label, icon]) => line(label, icon, () => choose(d), TRACK.action.color, true, d))}{line("Bring somebody in", UserPlus, () => setStep("bring"), TRACK.action.color, true, "bring")}
          {head("Music and sounds")}{SOUNDS.slice(0, 3).map(([label, icon, v]) => line(label, icon, () => { s.addAt("sound", at, v); close(); }, TRACK.sound.color))}
          {head("The picture")}{FADES.map(([label, icon, v]) => line(label, icon, () => { s.addAt("wipe", at, v); close(); }, TRACK.wipe.color))}
          {!inStep && <>{head("Time")}{line("Two more seconds at the end", Clock, () => { s.addPart(s.cut.layout().parts.length); close(); }, TRACK.time.color)}</>}
        </> : <>
          <button type="button" className="mb-1 cursor-pointer rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => { s.frameWith(null); setStep("what"); }}>‹ Back</button>
          {step === "shot" ? <div className="px-2 pb-1.5"><ShotPicker fresh onDone={close} /></div> : step === "bring" ? <WhoList mario={false} onPick={(p) => { if (p.entry && !p.rows.length) s.addActor(p.entry); s.selectWho(p.id); close(); }} /> : <>{does && <div className="px-2 pb-1 text-xs">Who {does[1].replace(/^./, (x) => x.toLowerCase())}?</div>}<WhoList talk={step === "talk"} mario={step !== "talk" && step !== "appear" && step !== "leave"} onPick={(p) => { act(p, step, at); close(); }} /></>}
        </>}
  </>;
}
export const popover = "max-h-[min(560px,var(--radix-popover-content-available-height))] w-80 overflow-y-auto p-1.5";
/** Typing in a list that floats is not for the time line behind it. */
export const quiet = { onOpenAutoFocus: (e: Event) => e.preventDefault(), onKeyDown: (e: React.KeyboardEvent) => { if (e.key !== "Escape") e.stopPropagation(); } };
/** The button that adds anything at the playhead. */
export function AddMenu({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const s = useScene(); React.useEffect(() => { if (open) s.stop(); }, [open]);
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button size="sm" variant="secondary" className="ml-1 h-7 text-xs" data-add-menu title="Add something at the playhead (A)"><Plus />Add</Button></PopoverTrigger><PopoverContent align="start" side="top" collisionPadding={12} className={popover} {...quiet}><AddList at={Math.round(s.head)} close={() => setOpen(false)} /></PopoverContent></Popover>;
}

/** What comes next in the story, as a new step before step `at`. */
export function NextStep({ at, close }: { at: number; close?: () => void }) {
  const s = useScene(), [what, setWhat] = React.useState<"talk" | "show" | "act" | null>(null), [who, setWho] = React.useState<Person | null>(null), done = () => { setWhat(null); setWho(null); close?.(); }, add = (t: Parameters<typeof tell>[0]) => { done(); void tell(t, at); };
  const fades = s.cut.events("wipe").filter((e: any) => e.part).sort((a: any, b: any) => a.start - b.start), before = s.cut.layout().parts[at]?.start ?? Infinity, closed = (fades.filter((e: any) => e.start < before).at(-1)?.row.WipeType ?? 0) % 2 === 1;
  const line = (id: string, label: string, Icon: LucideIcon, color: string, run: () => void) => <button key={id} type="button" className={item} data-next={id} onClick={run}><Icon className="size-4 shrink-0" style={{ color }} /><span className="min-w-0 flex-1 truncate">{label}</span></button>;
  if (!what) return <div className="flex flex-col">
    {line("talk", "Somebody talks…", MessageSquareText, TRACK.action.color, () => setWhat("talk"))}
    {s.inOpenGalaxy && line("show", "The camera shows…", Video, TRACK.camera.color, () => setWhat("show"))}
    {line("act", "Somebody does something…", PersonStanding, TRACK.player.color, () => setWhat("act"))}
    {line("wait", "Nothing: a second goes by", Clock, TRACK.time.color, () => add({ does: "wait" }))}
    {closed ? line("light", "The picture opens from black", DoorOpen, TRACK.wipe.color, () => add({ does: "light" })) : line("dark", "The picture closes to black", DoorClosed, TRACK.wipe.color, () => add({ does: "dark" }))}
  </div>;
  return <div className="flex min-h-0 flex-col">
    <button type="button" className="mb-1 cursor-pointer self-start rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => (who ? setWho(null) : setWhat(null))}>‹ {who ? "Somebody else" : what === "talk" ? "Who talks?" : what === "show" ? "The camera shows…" : "Who does something?"}</button>
    {what === "act" && who ? doesOf(who).map(([d, label, Icon, text]) => <button key={d} type="button" className={item} data-next-does={d} title={text} onClick={() => add({ does: "act", who, how: d })}><Icon className="size-4 shrink-0" style={{ color: TRACK.action.color }} /><span className="min-w-0 flex-1 truncate">{who.title} {label.replace(/^./, (x) => x.toLowerCase())}</span></button>)
      : <>{what === "show" && <button type="button" className={item} data-next-view onClick={() => add({ does: "show" })}><Video className="mx-1 size-4 shrink-0" style={{ color: TRACK.camera.color }} /><span className="min-w-0 flex-1">What it shows now, to turn it by hand</span></button>}<WhoList talk={what === "talk"} mario={what !== "talk"} onPick={(p) => (what === "act" ? setWho(p) : add({ does: what, who: p }))} /></>}
  </div>;
}


// The panel beside a cutscene: who somebody is and what they do, one thing on the time line, or the whole
// scene. First comes what one wants to say, in words; what only the tables care about is folded away.
import * as React from "react";
import { Camera, ChevronLeft, ChevronRight, Code2, Copy, Film, Footprints, Globe2, MapPinPlus, Play, Plus, Repeat, Search, Trash2, UserMinus, UserPlus, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SelectBox } from "@/components/ui/select-box";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { Row, useJob } from "@/app/common";
import { hasName, isMario, nameTitle, objectOf, scene, seconds, stepTitle, useScene, type Kind } from "@/app/cutscene";
import { MARIO, NOBODY, act, animationsFor, bringIn, candidates, cannot, giveTo, people, personBy, personOf, shotsOf, startNear, starting, todo, tryOn, type Person } from "@/app/cutscene-direct";
import { sceneHelp, useSceneHelp } from "@/app/scene-help";
import { Choice, Flag, ScrubNumber, TextValue } from "@/app/fields";
import { listen, useMedia } from "@/app/media";
import { PickText, type PickOption } from "@/app/pick-text";
import { VirtualRows } from "@/app/virtual-rows";
import { spaced, zoneTitle } from "../../../js/core/names.js";
import { freeSwitch } from "../../../js/core/checks.js";
import { trackTitle } from "../../../js/core/music.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { GLIDE, glideIn, glideOut, setGlideIn, setGlideOut } from "../../../js/core/cutscene-shots.js";
import { TALKS, WIPES, WIPE_TYPES, actionKind, actionNumber, actionsOf } from "../../../js/data/cutscene-words.js";
import { playCamera } from "@/app/play-camera";
import { makeMove, setWay } from "@/app/shot-camera";
import { Talk, canTalk, writeTalk } from "../text/talk";
import { FlightKey } from "./FlightKey";
import { DOES, PersonPicture, ShotPicker, WhoList, doesOf } from "./Choose";
import { TodoList } from "./Todo";
import { TRACK, doing, placeTitle, saying, titleOfItem } from "./words";

const small = "h-7 px-2 text-xs", link = "cursor-pointer text-[11px] font-normal text-muted-foreground hover:text-foreground";
const EVENT_KINDS: Kind[] = ["camera", "player", "action", "sound", "wipe"];
/** Animations (or camera animations) in the model of an object. */
const files = new Map<string, Promise<string[]>>();
function useFiles(object: string | null, ext: string, stamp = 0) {
  return useJob(async () => { if (!object) return []; const key = `${ed.game.id}|${object}|${ext}|${stamp}`; if (!files.has(key)) files.set(key, (async () => { const model = modelNameOf(object) || object, docs = await Promise.all([...new Set([object, model, `${object}Anim`, `${model}Anim`])].map((n) => ed.game.peek(`ObjectData/${n}.arc`).catch(() => null))); return [...new Set(docs.flatMap((d: any) => d?.files || []).filter((f: any) => f.path.toLowerCase().endsWith(ext)).map((f: any) => f.path.split("/").pop().slice(0, -ext.length)))].sort() as string[]; })()); return files.get(key)!; }, [object, ext, stamp]).value || [];
}
/** The tables name a camera animation with its extension. */
const flight = (name: string) => spaced(String(name || "").replace(/\.canm$/i, ""));

export function Details() {
  const s = useScene(), sel = s.selected, who = personBy(s.who);
  return <div className="h-full overflow-y-auto" key={sel ? `${sel.kind}${s.cut.rows(sel.kind).indexOf(sel.row)}` : who?.id || "all"} data-cutscene-details={sel?.kind || (who ? "person" : "all")}><div className="flex flex-col gap-4 p-4">{sel ? sel.kind === "time" ? <Part row={sel.row} /> : sel.kind === "subpart" ? <Sub row={sel.row} /> : <Event kind={sel.kind} row={sel.row} /> : who ? <Somebody p={who} /> : <Whole />}</div></div>;
}
function Head({ kind, title, note, actions, picture }: { kind: Kind; title: string; note?: string; actions?: React.ReactNode; picture?: React.ReactNode }) {
  const T = TRACK[kind];
  return (
    <div className="flex items-start gap-2">
      {picture || <T.icon className="mt-0.5 size-4 shrink-0" style={{ color: T.color }} />}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold leading-snug">{title}</div>
        {note && <div className="text-xs text-muted-foreground">{note}</div>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-0.5">{actions}</div>}
    </div>
  );
}
const Title = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => <div className="flex items-center gap-2 text-xs font-semibold"><span className="min-w-0 flex-1">{children}</span>{action}</div>;
/** A value with its name; inline: on one line. */
function Field({ label, help, children, action, inline }: { label: React.ReactNode; help?: string; children: React.ReactNode; action?: React.ReactNode; inline?: boolean }) {
  const head = <div className="flex min-w-0 items-center gap-2 text-xs font-medium"><span className="min-w-0 flex-1">{label}</span>{action && <span className="flex shrink-0 items-center gap-2">{action}</span>}</div>;
  return <div className="flex flex-col gap-1.5">{inline ? <div className="flex items-center justify-between gap-3">{head}{children}</div> : <>{head}{children}</>}{help && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{help}</p>}</div>;
}
/** What few need: the exact words of the tables. */
function More({ children, label = "More" }: { children: React.ReactNode; label?: string }) { return <details className="border-t pt-3 text-xs" data-more><summary className="cursor-pointer text-muted-foreground hover:text-foreground">{label}</summary><div className="flex flex-col gap-4 pt-3">{children}</div></details>; }
const FooterActions = ({ what, duplicate = false }: { what: string; duplicate?: boolean }) => (
  <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
    {duplicate && <Button size="sm" variant="secondary" className={small} onClick={() => scene.duplicateSelected()}><Copy />Duplicate</Button>}
    <Button size="sm" variant="ghost" className={cn(small, "text-destructive hover:text-destructive")} onClick={() => scene.removeSelected()}><Trash2 />Delete {what}</Button>
  </div>
);
/** A time, in seconds; the tables count frames, sixty a second. */
function Seconds({ name, value, onValue, min = 0, max, presets }: { name: string; value: number; onValue: (frames: number, k?: string) => void; min?: number; max?: number; presets?: number[] }) {
  const tell = (v: number) => Math.round(v / 60 * 100) / 100;
  return (
    <div className="flex min-w-0 flex-col gap-1.5" title={`${value} frames`}>
      <ScrubNumber name={name} step={0.1} min={tell(min)} max={max === undefined ? undefined : tell(max)} value={tell(value)} onValue={(v, k) => { const f = Math.max(min, Math.min(max ?? Infinity, Math.round(v * 60))); if (f !== value) onValue(f, k); }} label="s" />
      {presets && <div className="flex flex-wrap gap-1">{presets.map((f) => <button key={f} type="button" onClick={() => onValue(f)} className={cn("cursor-pointer rounded px-1.5 py-0.5 text-[11px] tabular-nums", value === f ? "bg-accent text-foreground" : "bg-muted/40 text-muted-foreground hover:bg-accent hover:text-foreground")}>{seconds(f)}</button>)}</div>}
    </div>
  );
}
function Name({ value }: { value: string }) { const title = nameTitle(value); return <Field label="Name" help="Only seen here. What happens in it follows the new name."><TextValue name="PartName" value={value} onValue={(v) => scene.rename(value, v)} />{title !== value && <p className="m-0 text-[11px] text-muted-foreground">In English: {title}</p>}</Field>; }

/** One thing that happens, as a line that selects it. */
function Happens({ e, from = 0, who = true }: { e: any; from?: number; who?: boolean }) {
  const s = scene, T = TRACK[e.kind as Kind];
  return (
    <div className="group flex items-center gap-1 rounded hover:bg-accent">
      <button type="button" onClick={() => { s.select(e.kind, e.row); s.seek(e.start); }} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-1.5 py-1 text-left text-xs">
        <T.icon className="size-3.5 shrink-0" style={{ color: T.color }} /><span className="min-w-0 flex-1 truncate">{who ? saying(e.kind, e.row) : doing(e.kind, e.row).replace(/^./, (x) => x.toUpperCase())}</span><span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{from ? `+${seconds(Math.max(0, e.start - from))}` : seconds(e.start)}</span>
      </button>
      <button type="button" aria-label="Delete" title="Delete" onClick={() => s.remove(e.kind, e.row)} className="mr-1 cursor-pointer rounded p-1 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"><Trash2 className="size-3" /></button>
    </div>
  );
}

// ---- Somebody of the scene
/** The animations of somebody, tried in the picture while the pointer is on them. */
function Animations({ p, value, onPick, none }: { p: Person | null; value: string; onPick: (v: string) => void; none: string }) {
  const s = useScene(), [q, setQ] = React.useState(""), files = useFiles(p ? (p.mario ? "MarioAnime" : p.object) : null, ".bck"), known = p ? animationsFor(p) : new Map(), text = q.trim().toLowerCase(), names = known.size ? [...known.values()].filter((a: any) => a.files?.bck).map((a: any) => a.name as string) : files, shown = names.filter((n) => !text || `${spaced(n)} ${n}`.toLowerCase().includes(text)).sort((a, b) => a.localeCompare(b, "en", { numeric: true })), now = value.replace(/\.bck$/i, "").toLowerCase(); void s; React.useEffect(() => () => tryOn(null), []);
  if (!names.length) return <PickText name="AnimName" value={value} title={spaced(value)} none={none} options={[]} onValue={onPick} />;
  return (
    <div className="flex flex-col rounded-md border" data-animations onPointerLeave={() => tryOn(null)}>
      <div className="relative border-b"><Search className="absolute left-2 top-1.5 size-3.5 text-muted-foreground" /><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={`Find among ${names.length}`} aria-label="Find an animation" className="h-7 w-full bg-transparent pl-7 pr-2 text-xs outline-none" /></div>
      <div className="flex h-44 flex-col"><VirtualRows items={["", ...shown]} rowHeight={24} resetKey={q} show={now ? shown.findIndex((n) => n.toLowerCase() === now) + 1 : 0} row={(n: string) => { const a: any = known.get(n.toLowerCase()), on = n.toLowerCase() === now; return <button key={n || "none"} type="button" data-animation={n} onPointerEnter={() => tryOn(p, n)} onFocus={() => tryOn(p, n)} onClick={() => { if (!on) onPick(n); }} className={cn("flex h-6 w-full cursor-pointer items-center gap-2 px-2 text-left text-xs hover:bg-accent", on && "bg-accent font-medium")}>{n ? <><span className="min-w-0 flex-1 truncate" title={n}>{spaced(n)}</span>{a?.loop && <Repeat className="size-3 shrink-0 text-muted-foreground" aria-label="Goes on again and again" />}{a?.frames > 0 && <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{seconds(a.frames)}</span>}</> : <span className="text-muted-foreground">{none}</span>}</button>; }} /></div>
    </div>
  );
}
/** The first words of somebody who has none. */
function FirstWords({ e }: { e: any }) { const [text, setText] = React.useState(""), [busy, setBusy] = React.useState(false), put = async () => { if (!text.trim() || busy) return; setBusy(true); await writeTalk(e, text.trim()); setBusy(false); }; return <div className="flex flex-col gap-1.5"><p className="m-0 text-xs text-muted-foreground">{ed.titleOf(e)} has no words yet.</p><div className="flex gap-1.5"><Input value={text} onChange={(x) => setText(x.target.value)} onKeyDown={(x) => { x.stopPropagation(); if (x.key === "Enter") void put(); }} placeholder="What does it say?" aria-label="What does it say?" className="h-7 text-xs" /><Button size="sm" className={small} disabled={!text.trim() || busy} onClick={() => void put()}>Write it</Button></div></div>; }
const Words = ({ e }: { e: any }) => (e.row.MessageId >= 0 ? <Talk e={e} /> : <FirstWords e={e} />);
export const findIn3D = (e: any) => { ed.setWorkspace("level"); ed.select([e], { focus: true }); };

/** Said where it matters: the game lets only a few characters into its scenes. */
function MayAct({ object, title, talk = false }: { object: string | null; title: string; talk?: boolean }) {
  useSceneHelp(); const [busy, setBusy] = React.useState(false), no = cannot(object, talk); if (!no) return null;
  return <div className="flex flex-col gap-1.5 text-xs leading-relaxed" data-may-act={no.fix ? "fix" : "never"}><p className="m-0"><span className="text-amber-300">{no.talk ? `${title} may not talk in a scene.` : `${title} does nothing it is told in a scene.`}</span> <span className="text-muted-foreground">{no.fix ? "The game only lets a few characters. A small change to its program lets everybody who has something to say." : no.talk ? "The game only lets a few characters: give the words to another one." : "The game only lets a few characters: choose another one. It can still be in the picture."}</span></p>{no.fix && <Button size="sm" variant="secondary" className={cn(small, "self-start")} disabled={busy} onClick={() => { setBusy(true); void sceneHelp.turnOn().finally(() => setBusy(false)); }}>Let every character act and talk</Button>}</div>;
}
function Somebody({ p }: { p: Person }) {
  const s = scene, l = s.cut.layout(), all = p.rows.flatMap((row) => s.cut.events(p.kind, l).filter((e: any) => e.row === row)).sort((a: any, b: any) => a.start - b.start), linked = !p.mario && s.inOpenGalaxy ? s.cast.filter((i) => i.row.name === p.object && (p.castId < 0 || i.row.CastId === p.castId)) : [], entry: any = p.entry;
  return <>
    <Head kind={p.kind} title={p.title} note={p.mario ? "He is in every scene" : p.many > 1 ? `${p.many} of them take part` : p.many || p.entry ? "Takes part in this scene" : "Not found in this galaxy"} picture={<PersonPicture p={p} className="size-10" />} actions={entry && s.inOpenGalaxy && <Button size="icon-sm" variant="ghost" className="size-6" title="Find it in the 3D view" aria-label="Find it in the 3D view" onClick={() => findIn3D(entry)}><Globe2 className="size-3.5" /></Button>} />
    {!p.mario && <MayAct object={p.object} title={p.title} />}
    <div className="flex flex-col gap-1.5"><Title>At {seconds(Math.round(s.head))} {p.title}…</Title><div className="grid grid-cols-2 gap-1.5">{doesOf(p).map(([d, label, Icon, text]) => <Button key={d} size="sm" variant="secondary" data-does={d} className={cn(small, "justify-start")} title={text} onClick={() => act(p, d)}><Icon /><span className="truncate">{label.replace(/^./, (x) => x.toLowerCase())}</span></Button>)}</div></div>
    <div className="flex flex-col gap-0.5 border-t pt-3"><Title>What {p.mario ? "he" : "it"} does</Title>{all.map((e: any, i: number) => <Happens key={i} e={e} who={false} />)}{!all.length && <p className="m-0 mt-1 text-xs leading-relaxed text-muted-foreground">{p.mario ? "Nothing of his own: he stands where he was when the scene started. Drag him in the picture to place him." : "Nothing yet: it stands where the galaxy has it. Drag it in the picture to place it, or choose something above."}</p>}</div>
    {s.inOpenGalaxy && <div className="flex flex-col gap-2 border-t pt-3"><Title>Show {p.title} at {seconds(Math.round(s.head))}</Title><ShotPicker fresh only={p} /></div>}
    {entry && !p.mario && s.inOpenGalaxy && canTalk(entry) && <div className="flex flex-col gap-2 border-t pt-3"><Title>What it says</Title><Words e={entry} /></div>}
    {linked.length === 1 && !p.rows.length && <div className="border-t pt-3"><Button size="sm" variant="ghost" className={small} onClick={() => { s.removeActor(linked[0]); s.selectWho(null); }}><UserMinus />Take it out of the scene</Button></div>}
  </>;
}

// ---- One thing on the time line
function PartEvents({ part }: { part: any }) {
  const s = scene, l = s.cut.layout(), all = s.cut.eventsInPart(part, l), end = part.start + Math.max(1, part.length), films = s.builtInFilms().filter((f) => f.end > part.start && f.start < end);
  return (
    <div className="flex flex-col gap-0.5 border-t pt-3">
      <Title>What happens in this step</Title>
      {films.map((f, i) => <div key={`film${i}`} className="flex items-center gap-2 px-1.5 py-1 text-xs text-muted-foreground"><Camera className="size-3.5 shrink-0 text-[#ff6b6b]/80" /><span className="min-w-0 flex-1 truncate" title={`${f.name}.canm, in ${f.source}`}>Camera of the game: {spaced(f.name)}</span><button type="button" className={link} onClick={() => void s.editBuiltInFlight(f, Math.max(part.start, s.head))}>Edit in 3D</button></div>)}
      {all.map((e: any, i: number) => <Happens key={i} e={e} from={part.start} />)}
      {!all.length && !films.length && <p className="m-0 mt-1 text-xs text-muted-foreground">Nothing: it only lets time pass.</p>}
    </div>
  );
}
function Part({ row }: { row: any }) {
  const s = scene, l = s.cut.layout(), p = l.parts.find((x: any) => x.row === row); if (!p) return null; const set = (v: any, k?: string) => s.set("time", row, v, k), prev = l.parts[p.index - 1], next = l.parts[p.index + 1], go = (x: any) => { s.select("time", x.row); s.seek(x.start); };
  return <>
    <Head kind="time" title={stepTitle(p)} note={`${hasName(p.name) ? `Step ${p.index + 1}, starts` : "Starts"} at ${seconds(p.start)}`} actions={<>
      <Button size="icon-sm" variant="ghost" className="size-6" disabled={!prev} title="Previous step" aria-label="Previous step" onClick={() => go(prev)}><ChevronLeft className="size-3.5" /></Button>
      <Button size="icon-sm" variant="ghost" className="size-6" disabled={!next} title="Next step" aria-label="Next step" onClick={() => go(next)}><ChevronRight className="size-3.5" /></Button>
      <Button size="icon-sm" variant="ghost" className="size-6" title="Play from here" aria-label="Play from here" onClick={() => { s.seek(p.start); s.play(); }}><Play className="size-3.5" /></Button>
    </>} />
    <Field label="Lasts" help="In seconds. A talk that waits for the player makes it longer."><Seconds name="TotalStep" min={1} value={row.TotalStep} presets={[30, 60, 120, 180, 300]} onValue={(v, k) => set({ TotalStep: v }, k)} /></Field>
    <PartEvents part={p} />
    <More>
      <Name value={row.PartName} />
      <Field label="Stops after it" help="The cutscene ends here. The rest waits until the game starts it from its next step." inline><Flag name="SuspendFlag" value={row.SuspendFlag > 0} onValue={(v) => set({ SuspendFlag: v ? 1 : 0 })} /></Field>
      {"WaitUserInputFlag" in row && <Field label="Waits for a button" help="Goes on only when the player presses a button." inline><Flag name="WaitUserInputFlag" value={row.WaitUserInputFlag > 0} onValue={(v) => set({ WaitUserInputFlag: v ? 1 : 0 })} /></Field>}
      <div className="flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" className={small} onClick={() => s.addPart(p.index)}><Plus />Step before</Button><Button size="sm" variant="secondary" className={small} onClick={() => s.addPart(p.index + 1)}><Plus />Step after</Button></div>
    </More>
    <FooterActions what="this step" duplicate />
  </>;
}
function Sub({ row }: { row: any }) {
  const s = scene, l = s.cut.layout(), sub = l.subs.find((x: any) => x.row === row), set = (v: any, k?: string) => s.set("subpart", row, v, k);
  const all = EVENT_KINDS.flatMap((k) => s.cut.events(k, l).filter((e: any) => e.row.PartName === row.SubPartName));
  return <>
    <Head kind="subpart" title={nameTitle(row.SubPartName)} note={sub ? `Starts at ${seconds(sub.start)}` : "Runs beside the steps"} />
    <Name value={row.SubPartName} />
    <Field label="Starts from"><SelectBox className="h-7 w-full" aria-label="Starts from" value={row.MainPartName} onChange={(e) => set({ MainPartName: e.target.value })}>{l.parts.map((p: any) => <option key={p.index} value={p.name}>{stepTitle(p)}</option>)}{!l.parts.some((p: any) => p.name === row.MainPartName) && <option value={row.MainPartName}>{nameTitle(row.MainPartName) || "(none)"}</option>}</SelectBox></Field>
    <Field label="After" help="How far into that step it starts."><Seconds name="MainPartStep" value={row.MainPartStep} onValue={(v, k) => set({ MainPartStep: v }, k)} /></Field>
    <Field label="Length"><Seconds name="SubPartTotalStep" min={1} value={row.SubPartTotalStep} onValue={(v, k) => set({ SubPartTotalStep: v }, k)} /></Field>
    <div className="flex flex-col gap-1 border-t pt-3">
      <div className="mb-1 text-xs font-semibold">When it starts</div>
      {all.map((e: any, i: number) => { const T = TRACK[e.kind as Kind]; return <button key={i} type="button" onClick={() => s.select(e.kind, e.row)} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-accent"><T.icon className="size-3.5 shrink-0" style={{ color: T.color }} /><span className="min-w-0 flex-1 truncate">{saying(e.kind, e.row)}</span></button>; })}
      {!all.length && <p className="m-0 text-xs text-muted-foreground">Nothing uses this delay.</p>}
    </div>
    <FooterActions what="this delay and all it does" />
  </>;
}
/** When it happens: two times, without having to know about steps. */
function When({ kind, row }: { kind: Kind; row: any }) {
  const s = scene, l = s.cut.layout(), ev = s.cut.events(kind, l).find((e: any) => e.row === row); if (!ev?.part) return l.parts[0] ? <div className="flex items-center gap-2 text-xs text-amber-300"><span className="min-w-0 flex-1">Its step ({row.PartName || "none"}) is missing: it never happens.</span><Button size="sm" variant="secondary" className={small} onClick={() => { s.moveEvent(kind, row, 0); s.seek(0); }}>Put it at the start</Button></div> : null;
  const still = kind === "camera" && !row.AnimCameraName, shots = shotsOf(), after = still ? shots.find((e: any) => e.start > ev.start) : null, later = after && shots.find((e: any) => e.start > after.start), lasts = kind === "wipe" ? row.WipeType < 2 : !still || !!after, talk = kind === "action" && actionKind(ed.game.id, row.ActionType) === "talk";
  return (
    <div className="flex flex-col gap-1.5 border-t pt-3" data-when>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts at"><Seconds name="start" max={Math.max(0, l.total - 1)} value={ev.start} onValue={(f, k) => { s.moveEvent(kind, row, f, k); s.seek(f); }} /></Field>
        {lasts ? <Field label={still ? "Until the next, after" : "Lasts"}><Seconds name="ClipLength" min={1} max={still ? Math.max(1, (later ? later.start : l.total) - 1 - ev.start) : undefined} value={kind === "wipe" ? (row.WipeFrame > 0 ? row.WipeFrame : 60) : ev.length} onValue={(v, k) => s.resizeItem(kind, row, v, k)} /></Field> : <Field label="Lasts"><div className="flex h-7 items-center text-xs text-muted-foreground">{still ? "until the end" : "at once"}</div></Field>}
      </div>
      {talk && <p className="m-0 text-[11px] text-muted-foreground">The scene waits here until the player has read everything.</p>}
    </div>
  );
}
/** The step it belongs to. */
function InPart({ kind, row }: { kind: Kind; row: any }) {
  const s = scene, l = s.cut.layout(), owner = l.at(row.PartName), main = s.cut.mainPartOf(row.PartName, l), rest = main && owner ? Math.max(1, main.length - (owner.start - main.start)) : 0, own = kind !== "camera" && kind !== "wipe" && owner?.sub && owner.length !== rest;
  return <Field label="Step" help="It moves along with this step." action={<>{own && <button type="button" className={link} onClick={() => s.resetEventLength(kind, row)}>Last as long as it</button>}{main && <button type="button" className={link} onClick={() => s.select("time", main.row)}>Open</button>}</>}>
    <SelectBox className="h-7 w-full" aria-label="Step" value={main?.name ?? ""} onChange={(e) => { if (!e.target.value) return; s.moveEventToPart(kind, row, e.target.value); const next = s.cut.layout().at(row.PartName); if (next) s.seek(next.start); }}>{!main && <option value="">{row.PartName || "(missing step)"}</option>}{l.parts.map((p: any) => <option key={p.index} value={p.name}>{hasName(p.name) ? `${p.index + 1}. ${nameTitle(p.name)}` : stepTitle(p)} ({seconds(p.length)})</option>)}</SelectBox>
  </Field>;
}
function Event({ kind, row }: { kind: Kind; row: any }) {
  const s = scene, T = TRACK[kind], owner = s.cut.layout().at(row.PartName), p = personOf(kind, row), F = { camera: CameraFields, player: PlayerFields, action: ActionFields, sound: SoundFields, wipe: WipeFields }[kind as "camera"];
  return <>
    <Head kind={kind} title={p ? p.title : saying(kind, row)} note={p ? doing(kind, row) : T.one} picture={p && <button type="button" className="cursor-pointer" title={p.id === NOBODY ? undefined : `Everything ${p.title} does`} onClick={() => p.id !== NOBODY && s.selectWho(p.id)}><PersonPicture p={p} className="size-9" /></button>} actions={owner && <Button size="icon-sm" variant="ghost" className="size-6" title={`Play from ${seconds(owner.start)}`} aria-label="Play from here" onClick={() => { s.seek(owner.start); s.play(); }}><Play className="size-3.5" /></Button>} />
    <F row={row} />
    <FooterActions what="this" duplicate />
  </>;
}
/** How the camera gets to a shot and, after the last one, back to the game's own. */
function Way({ row, own }: { row: any; own: any }) {
  const s = scene, cam = own?.row, shots = shotsOf(), i = shots.findIndex((e: any) => e.row === row); if (i < 0 || (!cam && !row.AnimCameraName)) return null;
  const start = shots[i].start, long = shots[i].length, last = i === shots.length - 1, first = i === 0, into = glideIn(row, cam), out = glideOut(row, cam), stays = row.IsContinuous > 0;
  const put = (to: any, key?: string) => s.edit("Way of the camera", () => { Object.assign(row, to.row); if (cam) Object.assign(cam, to.cam); }, key, cam ? [own.zone.cameras] : []), begin = (n: number, key?: string) => { put(setGlideIn(row, n, cam), key); s.seek(start); };
  return <div className="flex flex-col gap-3 border-t pt-3" data-way>
    <div className="grid grid-cols-2 gap-3">
      <Field label="Comes in"><Choice name="comes in" value={into > 0 ? "glide" : "cut"} options={[["cut", "At once: a cut"], ["glide", "Glides there"]]} onValue={(v) => begin(v === "glide" ? Math.min(GLIDE, Math.max(1, long)) : 0)} /></Field>
      {into > 0 && <Field label="Takes"><Seconds name="glide" min={1} value={into} onValue={begin} /></Field>}
    </div>
    {first && into > 0 && <p className="m-0 text-[11px] text-muted-foreground">From where the game's camera is when the scene starts.</p>}
    {into > long && <p className="m-0 text-[11px] text-amber-300">The shot is over before the camera arrives.</p>}
    {(last || stays) && <div className="grid grid-cols-2 gap-3">
      <Field label="After the scene"><Choice name="after the scene" value={stays ? "stays" : out > 0 ? "glide" : "cut"} options={[["glide", "Glides back"], ["cut", "Cuts back"], ...("IsContinuous" in row ? [["stays", "Goes on from here"] as [string, string]] : [])]} onValue={(v) => { const to: any = v === "stays" ? { row: {} } : setGlideOut(row, v === "cut" ? 0 : out || GLIDE); put({ ...to, row: { ...to.row, ...("IsContinuous" in row ? { IsContinuous: v === "stays" ? 1 : 0 } : {}) } }); }} /></Field>
      {!stays && out > 0 && <Field label="Takes"><Seconds name="glide back" min={1} value={out} onValue={(n, k) => put(setGlideOut(row, n), k)} /></Field>}
    </div>}
    {(last || stays) && <p className="m-0 text-[11px] text-muted-foreground">{stays ? "The game's own camera starts from this view and follows Mario." : "To the game's own camera, which follows Mario."}</p>}
  </div>;
}
function CameraFields({ row }: { row: any }) {
  const s = scene, set = (v: any, k?: string) => s.set("camera", row, v, k), anims = useFiles(isMario(row.CameraTargetName) ? null : objectOf(row.CameraTargetName), ".canm", s.animStamp), own = s.inOpenGalaxy ? s.cameraOf(row.PartName) : null, cam = own?.row, zone = s.inOpenGalaxy ? own?.zone || s.entry?.zone : null, many = s.cast.filter((i) => i.row.name === objectOf(row.CameraTargetName)).length > 1;
  const edit = () => { ed.levelTab = "cameras"; ed.cameraTab = "play"; ed.setWorkspace("level"); playCamera.choose(zone, cam); };
  return <>
    {row.AnimCameraName ? <div className="flex flex-col gap-2"><p className="m-0 text-xs text-muted-foreground">The camera moves from one keyframe to the next. They are under the picture, and the one at the playhead is here.</p><FlightKey /><div className="flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" className={small} data-edit-flight onClick={() => void s.editRowFlight(row, s.head)}><Film />Edit it in the 3D view…</Button><Button size="sm" variant="ghost" className={small} disabled={!s.inOpenGalaxy} onClick={() => { const e = shotsOf().find((x: any) => x.row === row); if (e && (s.head < e.start || s.head >= e.start + e.length)) s.seek(e.start); void setWay("still"); }}>Make it stand still</Button></div></div>
      : <div className="flex flex-col gap-2"><Title>What it shows</Title><ShotPicker fresh={false} row={row} />{s.inOpenGalaxy && <p className="m-0 text-xs leading-relaxed text-muted-foreground">Or drag the picture: left turns, right slides, the wheel goes closer.</p>}
        <div className="flex flex-wrap gap-1.5">{cam && <Button size="sm" variant="secondary" className={small} data-edit-camera onClick={edit}><Camera />Move this camera in 3D…</Button>}{s.inOpenGalaxy && "AnimCameraName" in row && <Button size="sm" variant="secondary" className={small} data-make-move title="The camera moves during the shot, from one keyframe to the next" onClick={() => { const e = shotsOf().find((x: any) => x.row === row); if (e && (s.head < e.start || s.head >= e.start + e.length)) s.seek(e.start); void makeMove(); }}><Film />Make it move</Button>}</div></div>}
    <Way row={row} own={own} />
    <When kind="camera" row={row} />
    <More>
      <Field label="Follows" help="What the camera belongs to: a camera that follows something follows this, and a flight is kept with it."><PickText name="CameraTargetName" value={row.CameraTargetName} title={nameTitle(row.CameraTargetName)} none="Mario" options={() => s.allActors()} onValue={(v) => set({ CameraTargetName: v })} /></Field>
      {(many || row.CameraTargetCastID >= 0) && <Field label="Which one" help="Its role number, when several of the same kind take part. -1: all of them."><ScrubNumber name="CameraTargetCastID" int min={-1} value={row.CameraTargetCastID} onValue={(v, k) => set({ CameraTargetCastID: v }, k)} /></Field>}
      {"AnimCameraName" in row && <Field label="Flight" help="A file of keyframes (.canm) kept with the model it follows."><PickText name="AnimCameraName" value={row.AnimCameraName} title={flight(row.AnimCameraName)} none="None: the camera stands still" options={anims.map((v) => ({ value: `${v}.canm`, title: spaced(v) }))} onValue={(v) => set({ AnimCameraName: v })} /></Field>}
      <InPart kind="camera" row={row} />
    </More>
  </>;
}
/** Where somebody is put, said by dragging them. */
function Place({ kind, row, p }: { kind: Kind; row: any; p: Person | null }) {
  const s = scene, name = row.PosName, entry = s.inOpenGalaxy && name ? s.place(name) : null, who = p?.title || "it", set = (v: string) => s.set(kind, row, { PosName: v });
  return <Field label="Stands" action={entry && <button type="button" className={link} onClick={() => findIn3D(entry)}>Find it in 3D</button>}>
    <PickText name="PosName" value={name} title={name && placeTitle(name)} none="Where it was" options={() => s.places()} onValue={set} />
    {s.inOpenGalaxy && <p className="m-0 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"><Footprints className="mt-0.5 size-3 shrink-0" />{name ? `Drag ${who} in the picture to change the place. It is there at once, without walking.` : `To put ${who} somewhere, drag it in the picture.`}</p>}
  </Field>;
}
function PlayerFields({ row }: { row: any }) {
  const s = scene, set = (v: any) => s.set("player", row, v), p = personBy(MARIO);
  return <>
    <Field label="Animation"><Animations p={p} value={row.BckName || ""} none="Goes on with what he does" onPick={(v) => set({ BckName: v })} /></Field>
    <Place kind="player" row={row} p={p} />
    {"Visible" in row && <Field label="Can be seen"><Choice name="Visible" number value={row.Visible} options={[[-1, "As before"], [0, "No, he is hidden"], [1, "Yes"]]} onValue={(v) => set({ Visible: v })} /></Field>}
    <When kind="player" row={row} />
    <More><InPart kind="player" row={row} /></More>
  </>;
}
/** What the picture shows for it: much of what actors do is only in the game's code. */
function InPicture({ row }: { row: any }) {
  const x = scene.shownFor(row); if (!x) return null;
  return <p data-in-picture className="m-0 text-xs leading-relaxed text-muted-foreground">{x.missing ? <>Its model has no animation named <span className="font-mono">{x.missing}</span>: nothing plays.</> : x.own ? "What it does here is only in the game's code: the picture cannot show it." : x.guess ? <>The game's code decides how it looks. The picture shows its animation <span className="font-mono">{x.anim}</span>, the likeliest one.</> : null}</p>;
}
function ActionFields({ row }: { row: any }) {
  const s = scene, set = (v: any, k?: string) => s.set("action", row, v, k), p = personOf("action", row), entry: any = p?.entry, game = ed.game.id, all = actionsOf(game) as [number, string, string][], kind = actionKind(game, row.ActionType) || "", talk = TALKS.has(kind), known = all.find((a) => a[0] === row.ActionType), only = /^only/.test(kind), main = ["talk", "only", "appear", "leave"], common = main.includes(kind), [picking, setPicking] = React.useState(false);
  if (!row.CastName) return <><div className="flex flex-col gap-1.5"><Title>Who {talk ? "talks" : "is it"}?</Title><div className="-mx-2"><WhoList talk={talk} mario={false} onPick={(x) => giveTo(row, x.jp, x.castId)} /></div></div><When kind="action" row={row} /></>;
  return <>
    <div className="flex flex-col gap-1.5"><Title action={<Popover open={picking} onOpenChange={setPicking}><PopoverTrigger asChild><button type="button" className={link} data-change-who>Somebody else…</button></PopoverTrigger><PopoverContent align="end" className="w-72 p-1.5"><WhoList talk={talk} mario={false} onPick={(x) => { giveTo(row, x.jp, x.castId); setPicking(false); }} /></PopoverContent></Popover>}>What it does</Title>
      <div className="grid grid-cols-2 gap-1.5">{main.map((k) => { const D = DOES.find(([d]) => d === (k === "only" ? "anim" : k))!, on = kind === k, Icon = D[2]; return <Button key={k} size="sm" variant={on ? "secondary" : "ghost"} aria-pressed={on} data-kind={k} title={D[3]} className={cn(small, "justify-start border", on ? "border-foreground/40" : "border-border text-muted-foreground")} onClick={() => !on && set({ ActionType: actionNumber(game, k) })}><Icon /><span className="truncate">{k === "only" ? "Animation or place" : D[1]}</span></Button>; })}</div>
      <SelectBox className="h-7 w-full" aria-label="Something else" data-other-kind value={common ? "" : row.ActionType} onChange={(e) => e.target.value !== "" && set({ ActionType: Number(e.target.value) })}>{common && <option value="">Something else…</option>}{!common && !known && <option value={row.ActionType}>{row.ActionType} (not in the list)</option>}{all.filter((a) => !main.includes(actionKind(game, a[0]) || "")).map((a) => <option key={a[0]} value={a[0]}>{a[1]}</option>)}</SelectBox>{known?.[2] && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{known[2]}</p>}
    </div>
    {s.item.own && <MayAct object={p?.object || null} title={p?.title || nameTitle(row.CastName)} talk={talk} />}
    {talk && s.inOpenGalaxy && entry && <div className="flex flex-col gap-2 border-t pt-3"><Title>What it says</Title><Words e={entry} /></div>}
    {"AnimName" in row && <Field label="Animation"><Animations p={p} value={row.AnimName || ""} none={only ? "Goes on with what it does" : "The usual one"} onPick={(v) => set({ AnimName: v })} /></Field>}
    <InPicture row={row} />
    {"PosName" in row && <Place kind="action" row={row} p={p} />}
    <When kind="action" row={row} />
    <More>
      <Field label="Name in the tables" help="An object that takes part, by the name the game gave it."><PickText name="CastName" value={row.CastName} title={nameTitle(row.CastName)} none="Choose…" options={() => s.allActors()} onValue={(v) => giveTo(row, v, row.CastID)} /></Field>
      <Field label="Which one" help="Its role number, when several of the same kind take part. -1: all of them. The object has the same number in Cutscene role."><ScrubNumber name="CastID" int min={-1} value={row.CastID} onValue={(v, k) => set({ CastID: v }, k)} /></Field>
      <InPart kind="action" row={row} />
    </More>
  </>;
}
function SoundFields({ row }: { row: any }) {
  const s = scene, set = (v: any, k?: string) => s.set("sound", row, v, k), m = useMedia(), music: PickOption[] = React.useMemo(() => (m?.music?.list() || []).map((t: any) => ({ value: t.id, title: trackTitle(t.id) })), [m]), effects = useJob(async () => (await s.sounds()).effects.map((e: any) => ({ value: e.name, title: effectTitle(e.name), group: e.category })), [ed.game]).value || [];
  const hear = (name: string, isMusic = false) => name && <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Listen" title="Listen" onClick={() => void (isMusic ? listen(name) : s.playEffect(name).then((ok) => { if (!ok) ed.fail("The sound cannot be played", new Error("No recording was found for this name.")); }))}>{isMusic ? <Play /> : <Volume2 />}</Button>;
  return <>
    <Field label="Music" help="Starts playing."><div className="flex gap-1"><PickText name="Bgm" value={row.Bgm} title={row.Bgm && trackTitle(row.Bgm)} none="Leave the music as it is" options={music} onValue={(v) => set({ Bgm: v })} />{hear(row.Bgm, true)}</div></Field>
    <Field label="Sound"><div className="flex gap-1"><PickText name="SystemSe" value={row.SystemSe} title={row.SystemSe && effectTitle(row.SystemSe)} options={effects} onValue={(v) => set({ SystemSe: v })} />{hear(row.SystemSe)}</div></Field>
    {"ActionSe" in row && <Field label="Second sound"><div className="flex gap-1"><PickText name="ActionSe" value={row.ActionSe} title={row.ActionSe && effectTitle(row.ActionSe)} options={effects} onValue={(v) => set({ ActionSe: v })} />{hear(row.ActionSe)}</div></Field>}
    <Field label="Fades the music out" help="Before the music above starts, or to leave silence." inline><Flag name="fade" value={row.BgmWipeoutFrame >= 0} onValue={(v) => set({ BgmWipeoutFrame: v ? 60 : -1 })} /></Field>{row.BgmWipeoutFrame >= 0 && <Seconds name="BgmWipeoutFrame" value={row.BgmWipeoutFrame} presets={[30, 60, 120]} onValue={(v, k) => set({ BgmWipeoutFrame: v }, k)} />}
    <Field label="The old music comes back" help="At the end of the step, the music from before the cutscene returns." inline><Flag name="ReturnBgm" value={row.ReturnBgm > 0} onValue={(v) => set({ ReturnBgm: v ? 1 : 0 })} /></Field>
    {"AllSoundStopFrame" in row && <><Field label="Silences everything" help="All sounds fade out." inline><Flag name="silence" value={row.AllSoundStopFrame >= 0} onValue={(v) => set({ AllSoundStopFrame: v ? 60 : -1 })} /></Field>{row.AllSoundStopFrame >= 0 && <Seconds name="AllSoundStopFrame" value={row.AllSoundStopFrame} presets={[30, 60, 120]} onValue={(v, k) => set({ AllSoundStopFrame: v }, k)} />}</>}
    <When kind="sound" row={row} />
    <More><InPart kind="sound" row={row} /></More>
  </>;
}
function WipeFields({ row }: { row: any }) {
  const set = (v: any, k?: string) => scene.set("wipe", row, v, k);
  return <>
    <Field label="The picture"><Choice name="WipeType" number value={row.WipeType} options={WIPE_TYPES as [any, string][]} onValue={(v) => set({ WipeType: v })} /></Field>
    <Field label="With"><Choice name="WipeName" value={row.WipeName} options={[...(row.WipeName ? [] : [["", "Black fade"] as [any, string]]), ...(WIPES as [string, string][])]} onValue={(v) => set({ WipeName: v })} /></Field>
    {row.WipeType % 2 === 1 && <p className="m-0 text-xs leading-relaxed text-muted-foreground">It stays closed until another fade opens it.</p>}
    <When kind="wipe" row={row} />
    <More><InPart kind="wipe" row={row} /></More>
  </>;
}

// ---- The whole scene
/** What makes it play, as a choice instead of a number. */
function HowItStarts() {
  const [near, setNear] = React.useState(false), s = scene, entry = s.entry, now = starting(), v2 = ed.game?.id === "smg2", pick = "flex w-full cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 text-left text-xs hover:bg-accent";
  const choose = (on: boolean, label: string, note: React.ReactNode, run: () => void, id: string) => <button type="button" data-start={id} aria-pressed={on} className={cn(pick, on ? "border-foreground/40 bg-accent/60" : "text-muted-foreground")} onClick={() => { if (!on) run(); }}><span className={cn("mt-0.5 size-3 shrink-0 rounded-full border", on && "border-4 border-foreground")} /><span className="min-w-0 flex-1"><span className="block text-foreground">{label}</span>{on && note && <span className="block text-[11px] leading-relaxed text-muted-foreground">{note}</span>}</span></button>;
  const copy = () => { const code = now.sw >= 0 ? `switches.turnOn(${now.sw})` : `cutscene.play("${s.item.sheet}")`; void navigator.clipboard.writeText(code).then(() => toast.success("Copied", { description: code, duration: 1800 })); };
  return (
    <div className="flex flex-col gap-1.5 border-t pt-3">
      <Title>When it plays</Title>
      <Popover open={near} onOpenChange={setNear}><PopoverTrigger asChild><button type="button" data-start="near" aria-pressed={now.how === "near"} className={cn(pick, now.how === "near" ? "border-foreground/40 bg-accent/60" : "text-muted-foreground")}><span className={cn("mt-0.5 size-3 shrink-0 rounded-full border", now.how === "near" && "border-4 border-foreground")} /><span className="min-w-0 flex-1 text-foreground">{now.near ? `When Mario comes near ${now.near.title}` : "When Mario comes near somebody"}</span></button></PopoverTrigger><PopoverContent align="start" className="w-72 p-1.5"><WhoList mario={false} onPick={(p) => { setNear(false); startNear(p); }} /></PopoverContent></Popover>
      {now.how === "near" && <div className="pl-5"><Button size="sm" variant="secondary" className={small} onClick={() => findIn3D(now.areas[0].item)}><Globe2 />Show the area</Button></div>}
      {choose(now.how === "area", "When Mario walks somewhere", "The area is drawn in the 3D view.", () => s.placeTriggerArea(), "area")}
      {now.how === "area" && <div className="flex flex-wrap gap-1.5 pl-5">{now.areas.map((u: any, i: number) => <Button key={i} size="sm" variant="secondary" className={small} onClick={() => findIn3D(u.item)}><Globe2 />{now.areas.length > 1 ? `Show area ${i + 1}` : "Show the area"}</Button>)}<Button size="sm" variant="ghost" className={small} onClick={() => s.placeTriggerArea()}><MapPinPlus />Another area</Button></div>}
      {choose(now.how === "switch", "When a switch turns on", "A button, an enemy that is beaten, a chest: anything that turns a switch on.", () => s.setEntry({ SW_APPEAR: freeSwitch(ed.stage, entry.zone) }, "Cutscene switch"), "switch")}
      {now.how === "switch" && <div className="flex flex-col gap-1.5 pl-5"><div className="flex items-center gap-2"><span className="text-xs text-muted-foreground">Switch</span><ScrubNumber name="SW_APPEAR" int min={-1} value={now.sw} onValue={(v, k) => s.setEntry({ SW_APPEAR: v }, "Cutscene switch", k)} /></div>{now.by.map((u: any, i: number) => <button key={i} type="button" onClick={() => findIn3D(u.item)} className={cn(link, "truncate text-left")}>Turned on by {ed.titleOf(u.item)}</button>)}{!now.by.length && <p className="m-0 text-[11px] leading-relaxed text-amber-300">Nothing turns it on yet: set the same number on a button, an enemy or an area.</p>}</div>}
      {choose(now.how === "other", s.item.own ? `From a talk${v2 ? " or a script" : ""}` : "The game starts it", s.item.own ? `In a conversation, add the action that starts a cutscene.${v2 ? " In a script, use the line below." : ""}` : "Its own code does, for example when Mario talks to somebody.", () => s.setEntry({ SW_APPEAR: -1 }, "Clear the cutscene switch"), "other")}
      {v2 && now.how !== "area" && now.how !== "near" && <Button size="sm" variant="ghost" className={cn(small, "ml-3 self-start text-muted-foreground")} onClick={copy}><Code2 />Copy the line for a script</Button>}
      {"DemoSkip" in entry.row && <Field label="Can be skipped" inline><Flag name="DemoSkip" value={entry.row.DemoSkip > 0} onValue={(v) => s.setEntry({ DemoSkip: v ? 1 : -1 }, "Cutscene skippable")} /></Field>}
    </div>
  );
}
function Whole() {
  const help = useSceneHelp(), s = scene, entry = s.entry, l = s.cut.layout(), tasks = todo(), all = people().filter((p) => p.id !== NOBODY), [picking, setPicking] = React.useState(false), more = candidates();
  return <>
    <div><div className="text-sm font-semibold">{s.item.own && s.demo ? s.demo : titleOfItem(s.item)}</div><div className="text-xs text-muted-foreground">{seconds(l.total)} long, {l.parts.length} {l.parts.length === 1 ? "step" : "steps"}. Click somebody in the picture, or something in the story.</div></div>
    {tasks.length > 0 && <div className="flex flex-col gap-1.5 border-t pt-3"><Title>Still to do</Title><TodoList tasks={tasks} /></div>}
    <FlightKey />
    <div className="flex flex-col gap-0.5 border-t pt-3"><Title>Who is in it</Title>
      {all.map((p) => <button key={p.id} type="button" data-person-row={p.id} onClick={() => s.selectWho(p.id)} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-accent"><PersonPicture p={p} /><span className="min-w-0 flex-1 truncate">{p.title}{p.many > 1 && <span className="ml-1.5 text-muted-foreground">×{p.many}</span>}</span><span className="shrink-0 text-[11px] text-muted-foreground">{p.rows.length ? `${p.rows.length} ${p.rows.length === 1 ? "thing" : "things"} to do` : p.mario ? "" : "only stands there"}</span></button>)}
      {s.inOpenGalaxy && <Popover open={picking} onOpenChange={setPicking}><PopoverTrigger asChild><Button size="sm" variant="secondary" className={cn(small, "mt-1 self-start")} data-bring><UserPlus />Bring somebody in…</Button></PopoverTrigger><PopoverContent align="start" className="w-72 p-1.5">{more.length ? <WhoList mario={false} onPick={(p) => { setPicking(false); const c = more.find((x) => x.jp === p.jp); if (c && !p.rows.length) bringIn(c.item); else s.selectWho(p.id); }} /> : <WhoList mario={false} onPick={(p) => { setPicking(false); s.selectWho(p.id); }} />}</PopoverContent></Popover>}
    </div>
    {s.inOpenGalaxy && entry && <HowItStarts />}
    <More label="Steps and tables">
      {help.state !== "none" && <Field label="Every character acts and talks" help="In all the scenes of the game, not only the few it was made for. It changes the program a little; the original is kept." inline><Switch aria-label="Every character acts and talks" data-every-character checked={help.state === "on"} disabled={help.state === "on" && !help.canTurnOff} onCheckedChange={(on) => void (on ? help.turnOn() : help.turnOff())} /></Field>}
      <div className="flex flex-col gap-0.5">{l.parts.map((p: any) => <button key={p.index} type="button" onClick={() => { s.select("time", p.row); s.seek(p.start); }} className="flex w-full cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-left text-xs hover:bg-accent"><span className="w-4 shrink-0 text-right tabular-nums text-muted-foreground">{p.index + 1}.</span><span className="min-w-0 flex-1 truncate">{stepTitle(p)}</span><span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{seconds(p.length)}</span></button>)}</div>
      <div>{s.item.places.map(([zone, name, galaxy]: string[], i: number) => <Row key={i} label={galaxy ? ed.galaxyTitle(galaxy) : "No galaxy"}><span className="block truncate text-xs" title={name}>{zoneTitle(zone)}</span></Row>)}{!s.item.places.length && <p className="m-0 text-xs text-muted-foreground">{entry ? zoneTitle(entry.zone.name) : "No galaxy of the original game uses it."}</p>}</div>
      <div className="flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" className={small} onClick={() => s.addPart(l.parts.length)}><Plus />Step at the end</Button><Button size="sm" variant="ghost" className={cn(small, "text-muted-foreground")} onClick={() => ed.openTable(s.item.path, s.cut.path("time"))}>Open its tables</Button></div>
    </More>
  </>;
}

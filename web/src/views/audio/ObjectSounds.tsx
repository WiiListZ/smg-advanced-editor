// The sounds of an object: with which animation, action or call of its program each one is heard. The
// animations play in 3D with their sounds, which stand on a line of time and can be dragged on it.
import * as React from "react";
import { Copy, Headphones, ListMusic, Pause, Play, Plus, RotateCcw, Search, Square, Table2, Trash2, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Empty, Hint, PanelHead, Row, SectionTitle, useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor, type Entry } from "@/app/editor";
import { needMod } from "@/app/media";
import { useModelView } from "@/app/model-stage";
import { NumberField } from "@/app/number-field";
import { VirtualRows } from "@/app/virtual-rows";
import { objectInfo } from "../../../js/core/names.js";
import { MOST_NAMES, ObjectSounds as Core, PLACES, placeOf, WHEN } from "../../../js/core/object-sounds.js";
import { fileName } from "../../../js/data/animation-names.js";
import { isSky, modelNameOf } from "../../../js/data/object-models.js";
import { groupOf, groupsNow } from "../../../js/data/object-groups.js";
import { PROGRAM_SOUNDS } from "../../../js/data/sound-objects.js";
import { GOES_ON, NOT_BACKWARD, NOT_FORWARD, STOPS_AT_END, STOPS_STILL, STOPS_WITH } from "../../../js/formats/bas.js";
import { animFrame, parseAnim } from "../../../js/formats/j3danim.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { ObjectPicture } from "../level/Catalogue";
import type { Known } from "../level/browser";
import { makeUnique } from "../models/Unique";
import { usePaintKeys } from "../models/paint-session";
import { Recording } from "./Recording";
import { hear, useHear, useSounds } from "./sounds";

export interface Item { key: string; when: "animation" | "action" | "asked"; trigger: string; effect: string | null; goesOn: boolean; start: number; end: number | null; joint: string; volume: number; pitch: number; row?: any; bas?: { path: string; index: number; sound: any } }
const low = (s: string) => s.toLowerCase(), lasts = (effect: string) => /_LV_/.test(effect), secs = (frames: number) => Math.round(frames / 60 * 1000) / 1000, titleOf = (name: string) => (PROGRAM_SOUNDS as any)[name]?.[0] || objectInfo(name, ed.game.id).title, soundTitle = (i: Item) => (i.effect ? effectTitle(i.effect) : "A sound the game does not have");

let core: { sounds: any; arc: any; job: Promise<any> } | null = null;
export function useObjectSounds() {
  const s = useSounds(), open = () => ed.game?.docs.get("audiores/info/actionsound.arc") || null, old = !!core?.arc && core.arc !== open();
  const job = useJob(async () => { if (!s.value) return null; if (core?.sounds !== s.value || (core!.arc && core!.arc !== open())) { const mine = { sounds: s.value, arc: null as any, job: new Core(ed.game, s.value).load().then((o: any) => { mine.arc = o.arc; return o; }) }; core = mine; } return core!.job; }, [s.value, old]); return { value: job.value as any, error: s.error || job.error };
}

// ---- The list of objects
const memory = { q: "", group: "" };
export function ObjectList({ os, now, onPick }: { os: any; now: string | null; onPick: (name: string) => void }) {
  const [q, setQ] = React.useState(memory.q), [group, setGroup] = React.useState(memory.group), version = ed.game.history.version; memory.q = q; memory.group = group;
  const all = React.useMemo(() => (os.list() as any[]).map((o) => ({ ...o, title: titleOf(o.name), group: o.program ? "program" : groupOf("object", o.name, { known: "", sky: isSky(o.name), planet: ed.library?.isPlanet(o.name) }) })).sort((a, b) => a.title.localeCompare(b.title)), [os, version]);
  const list = now && !all.some((o) => low(o.name) === low(now)) ? [{ name: now, title: titleOf(now), count: 0, group: "" }, ...all] : all, words = q.toLowerCase().split(/\s+/).filter(Boolean), found = list.filter((o) => (!group || o.group === group || o.name === now) && words.every((w) => `${o.title} ${o.name}`.toLowerCase().includes(w)));
  const other = async () => { const o = await dialogs.open<Known>("pickObject", { title: "Sounds of which object?", text: "Any object with a model can be given sounds.", action: "Open its sounds", kinds: ["object", "mappart"], current: now || undefined }); if (o) { setQ(""); setGroup(""); onPick(modelNameOf(o.name) || o.name); } };
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 p-2 pb-1"><div className="flex gap-1.5"><div className="relative flex-1"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an object" className="h-8 pl-8 text-xs" aria-label="Find an object" /></div><Hint title="Another object" text="Opens the sounds of an object that has none yet."><Button size="icon" variant="outline" className="size-8 shrink-0" aria-label="Another object" data-other-object onClick={() => void other()}><Plus /></Button></Hint></div>
        <SelectBox value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Category"><option value="">Every category</option>{groupsNow().filter(([id]) => id && all.some((o) => o.group === id)).map(([id, l]) => <option key={id} value={id}>{l}</option>)}{all.some((o) => o.group === "program") && <option value="program">Shared by the program</option>}</SelectBox></div>
      <VirtualRows items={found} rowHeight={46} resetKey={`${q}|${group}`} show={found.findIndex((o) => o.name === now)} row={(o: any) => <button key={o.name} type="button" data-sound-object={o.name} onClick={() => onPick(o.name)} className={cn("flex h-[46px] w-full cursor-pointer items-center gap-2 rounded px-1.5 text-left hover:bg-accent", now === o.name && "bg-accent")}><ObjectPicture o={{ kind: "object", name: o.name }} className="h-9 w-12 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{o.title}</span><span className="block truncate font-mono text-[10.5px] text-muted-foreground">{o.name}</span></span></button>} />
      <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{found.length} objects</div>
    </div>
  );
}

// ---- One object
interface Anim { name: string; path: string | null; frames: number }
export function ObjectSounds({ name, entries = [], close }: { name: string; entries?: Entry[]; /** Opened as a window. */ close?: () => void }) {
  useEditor(); const got = useObjectSounds(), os = got.value, archive = useJob(async () => (os ? { doc: await os.archive(name) } : null), [os, name]).value, doc = archive?.doc || null, version = ed.game.history.version, s = useSounds().value as any, listen = useHear(s);
  const items: Item[] = React.useMemo(() => (os && archive ? os.of(name, doc) : []), [os, archive, name, version]), { box, view } = useModelView(), [asset, setAsset] = React.useState<any>(null), [picked, setPicked] = React.useState<string | null>(null), [chosen, setChosen] = React.useState<string | null>(null), frame = React.useRef(0);
  React.useEffect(() => { setPicked(null); setChosen(null); }, [name]);
  React.useEffect(() => {
    if (!view) return; let off = false; setAsset(null); view.setAssets([]); void (async () => { const list = name in PROGRAM_SOUNDS ? [] : await ed.library.copies(name).catch(() => []); if (off) { list.forEach((a: any) => a.dispose()); return; } view.setAssets(list); view.setPlaying(false); setAsset(list.find((a: any) => a.files.some((f: any) => /\.b(ck|ca)$/i.test(f.path))) || list[0] || null); })();
    return () => { off = true; };
  }, [view, name]);
  const files: any[] = asset?.files || doc?.files || [], anims: Anim[] = React.useMemo(() => { const out = new Map<string, Anim>(); for (const f of files) if (/\.b(ck|ca)$/i.test(f.path)) { const n = f.path.split("/").pop().replace(/\.\w+$/, ""); let frames = 0; try { frames = parseAnim(f.data).duration; } catch { /* listed without its length */ } out.set(low(n), { name: n, path: f.path, frames }); } for (const i of items) if (i.when === "animation" && !out.has(low(i.trigger))) out.set(low(i.trigger), { name: i.trigger, path: null, frames: 0 }); return [...out.values()].sort((a, b) => a.name.localeCompare(b.name)); }, [files, items]);
  const loud = anims.filter((a) => items.some((i) => i.when === "animation" && low(i.trigger) === low(a.name))), anim = anims.find((a) => picked && low(a.name) === low(picked)) || loud.find((a) => a.path) || anims.find((a) => a.path) || null, here = anim ? items.filter((i) => i.when === "animation" && low(i.trigger) === low(anim.name)) : [], item = items.find((i) => i.key === chosen) || null;
  // The animation chosen is the one that plays. A layout effect: the line of time, which is drawn inside this, reads the animation in an effect of its own.
  const begin = React.useRef(0); React.useLayoutEffect(() => { if (!asset || !anim) return; asset.play("bck", asset.files.find((x: any) => x.path === anim.path) || null); view.seek(begin.current); begin.current = 0; }, [asset, anim?.path]);
  /** Shows a moment of an animation, and plays on from there. */
  const go = (a: Anim | undefined, at: number, play: boolean) => { if (!view || !a?.path) return; if (a.path === anim?.path) view.seek(at); else begin.current = at; setPicked(a.name); view.setPlaying(play); };
  const [playing, setPlaying] = React.useState(false); React.useEffect(() => { if (!view) return; const on = () => setPlaying(view.playing); view.addEventListener("playing", on); on(); return () => view.removeEventListener("playing", on); }, [view]);
  const choose = (i: Item, play = true) => { setChosen(i.key); if (i.when === "animation") setPicked(i.trigger); if (play && i.effect) { view?.setPlaying(false); listen.listen(i.effect, { volume: i.volume, pitch: i.pitch, goesOn: i.goesOn }); } };
  const fail = (e: any) => { ed.fail("The sounds could not be changed", e); };
  const add = async (when: Item["when"]) => {
    if (!needMod() || !os) return; let trigger = anim?.name || ""; if (when !== "animation") { const v = await dialogs.form({ title: when === "action" ? "When it starts an action" : "When its program asks", description: when === "action" ? "The name of the action, as its program calls it. Most actions are called like their animation." : "The program of the object asks for a sound with this name. Scripts can ask with startActionSound.", confirmLabel: "Choose the sound…", fields: [{ key: "name", label: "Name", type: "text", value: "" }] } as any); trigger = String(v?.name || "").trim(); if (!trigger) return; }
    const effect = await dialogs.open<string>("pickSound", { title: `New sound for ${titleOf(name)}` }); if (!effect) return; const goesOn = lasts(effect), start = when === "animation" ? Math.min(Math.round(frame.current), Math.max(0, Math.round(anim?.frames || 0) - 1)) : 0;
    try { const at = { when, trigger, effect, goesOn, start, end: null }; setChosen(os.table && os.fits(name) ? os.addRow(name, at) : when === "animation" && doc ? os.addBas(name, doc, { ...at, end: anim?.frames || start }) : null); if (when === "animation") setPicked(trigger); } catch (e) { fail(e); }
  };
  const canAdd = !!os && ((os.table && os.fits(name)) || !!doc), program = (PROGRAM_SOUNDS as any)[name], groups: { id: string; title: string; note?: string; anim?: Anim; list: Item[] }[] = [
    ...loud.map((a) => ({ id: `a:${a.name}`, title: fileName(a.name), anim: a, list: items.filter((i) => i.when === "animation" && low(i.trigger) === low(a.name)).sort((x, y) => x.start - y.start) })),
    ...(["action", "asked"] as const).map((w) => ({ id: w, title: w === "action" ? "When it starts an action" : "When its program asks", list: items.filter((i) => i.when === w) })).filter((g) => g.list.length)];
  useActivityNote(close ? null : `Editing the sounds of ${titleOf(name)}`);
  const original = async () => { if (await dialogs.confirm({ title: `Put the game's own sounds of ${titleOf(name)} back?`, description: "Which sounds it makes and when goes back to how it was. You can undo this. Recordings you replaced stay as they are.", confirmLabel: "Put them back" })) try { await os.original(name, doc); setChosen(null); } catch (e) { fail(e); } };
  if (got.error) return <Empty icon={X} title="The sounds could not be read" text={got.error} />;
  return (
    <div className="flex h-full min-h-0 flex-col" data-object-sounds={os && archive ? name : ""}>
      <PanelHead icon={ListMusic} title={close ? `Sounds of ${titleOf(name)}` : titleOf(name)} type={<span className="font-mono text-[11px]">{name}</span>}>
        {os?.table && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { close?.(); ed.openTable("AudioRes/Info/ActionSound.arc", "ActionSound.bcsv"); }}><Table2 />Table</Button>}
        {close && entries.length > 0 && <Hint title="Make unique" text="Gives this one a model and sounds of its own, so that changes do not touch the others."><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void makeUnique(entries[0].row.name, entries).then(() => { const to = modelNameOf(entries[0].row.name) || entries[0].row.name; if (to !== name) { close(); void dialogs.open("objectSounds", { name: to, entries }); } })}><Copy />Make unique…</Button></Hint>}
        <Button size="sm" variant="ghost" className="h-7 text-xs" data-original-sounds disabled={!os} onClick={() => void original()}><RotateCcw />Original</Button>
        {close && <Button size="icon" variant="ghost" className="size-7" aria-label="Close" data-close-sounds onClick={close}><X /></Button>}
      </PanelHead>
      <div className="flex min-h-0 flex-1">
        <div className="flex w-[300px] shrink-0 flex-col border-r">
          <div className="flex shrink-0 items-center gap-1 border-b p-2">
            <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs" disabled={!canAdd} data-add-sound><Plus />Add a sound</Button></DropdownMenuTrigger><DropdownMenuContent align="start">
              <DropdownMenuItem disabled={!anim} data-add-sound-animation onSelect={() => void add("animation")}>{anim ? `To the animation "${fileName(anim.name)}"` : "It has no animations"}</DropdownMenuItem>{os?.table && <><DropdownMenuItem onSelect={() => void add("action")}>When it starts an action…</DropdownMenuItem><DropdownMenuItem onSelect={() => void add("asked")}>When its program asks…</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>
            <span className="ml-auto pr-1 text-[11px] text-muted-foreground">{items.length} {items.length === 1 ? "sound" : "sounds"}</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {!os || !archive ? <p className="m-0 p-2 text-xs text-muted-foreground">Reading the sounds…</p> : !items.length ? <p className="m-0 p-2 text-xs leading-relaxed text-muted-foreground">{os.table ? "No sounds are listed for this object." : "No animation of this object has sounds."}{anim ? " Choose an animation under the picture, stop it where you want a sound and add one." : ""}</p> : null}
            {groups.map((g) => <div key={g.id} className="mb-2">
              <button type="button" disabled={!g.anim} data-sound-group={g.id} title={g.anim?.path ? (g.anim === anim && playing ? "Pause" : "Play this animation with its sounds") : undefined} onClick={() => { if (!g.anim) return; listen.quiet(); if (g.anim === anim && playing) { view.setPlaying(false); return; } setPicked(g.anim.name); setChosen(null); go(g.anim, 0, true); }} className={cn("flex h-7 w-full items-center gap-1.5 rounded px-1.5 text-left text-xs font-semibold", g.anim && "cursor-pointer hover:bg-accent")}><span className="min-w-0 flex-1 truncate">{g.title}</span>{g.anim && !g.anim.path && <span className="shrink-0 text-[10px] font-normal text-muted-foreground">not in this archive</span>}{g.anim?.path && (g.anim === anim && playing ? <Pause className="size-3 shrink-0 text-foreground" /> : <Play className={cn("size-3 shrink-0", g.anim === anim ? "text-foreground" : "text-muted-foreground/60")} />)}</button>
              {g.list.map((i) => <div key={i.key} data-sound-item={i.key} className={cn("flex h-9 items-center gap-1 rounded pr-1.5 hover:bg-accent", i.key === chosen && "bg-accent")}>
                <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={listen.now === i.effect ? "Stop" : "Listen"} disabled={!i.effect} onClick={() => choose(i)}>{listen.now === i.effect && i.key === chosen ? <Square className="!size-3 fill-current" /> : <Headphones className="!size-3.5" />}</Button>
                <button type="button" onClick={() => { choose(i, false); if (i.when === "animation") go(anims.find((a) => low(a.name) === low(i.trigger)), i.start, false); }} className="min-w-0 flex-1 cursor-pointer text-left"><span className="block truncate text-xs">{soundTitle(i)}</span><span className="block truncate text-[10px] text-muted-foreground">{i.when === "animation" ? `${secs(i.start).toFixed(2)} s${i.goesOn ? ` to ${i.end === null ? "the end" : `${secs(i.end).toFixed(2)} s`}` : ""}${i.joint ? `, ${i.joint}` : ""}` : fileName(i.trigger)}</span></button>
              </div>)}
            </div>)}
            {os && archive && !os.table && <p className="m-0 px-2 pt-1 text-[11px] leading-relaxed text-muted-foreground">Its other sounds are chosen by its program. In Sounds you can replace their recordings.</p>}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className={cn("relative min-h-[140px] flex-[1_1_45%] bg-[#1d1f23]", !asset && "hidden")}><div ref={box} className="absolute inset-0 cursor-grab active:cursor-grabbing" /></div>
          {asset && <SoundLine view={view} anim={anim} anims={anims} loud={loud} asset={asset} s={s} items={here} chosen={chosen} frame={frame} onAnim={(n) => { setPicked(n); setChosen(null); listen.quiet(); }} onChoose={(i) => choose(i, false)} onMove={(i, start, end, key) => { try { const next = place(os, doc, i, start, end, key); if (next) setChosen(next); } catch (e) { fail(e); } }} />}
          <div className={cn("min-h-0 overflow-y-auto", asset ? "max-h-[52%] flex-[0_1_auto] border-t" : "flex-1")}>
            {item ? <Details key={`${name}|${item.key.split(":").slice(0, 2).join()}`} os={os} s={s} doc={doc} name={name} item={item} anims={anims} joints={asset?.model?.joints?.map((j: any) => j.name) || []} setChosen={setChosen} fail={fail} /> : <div className="p-4 text-xs leading-relaxed text-muted-foreground">{program ? program[1] : items.length ? "Choose a sound to change it. Play an animation to hear its sounds where they are." : null}{os?.table && !os.fits(name) && <p className="mb-0 mt-2">The game keeps the sounds and effects of at most {MOST_NAMES} names, and all of them are taken: sounds can only be added to its animations.</p>}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
/** Moves a sound of an animation. end null: until the animation ends. Returns its key, which can change. */
function place(os: any, doc: any, i: Item, start: number, end: number | null, key: string): string | null {
  if (!needMod()) return null; const a = Math.max(0, start), merge = `sound:${key}`;
  if (i.row) { os.changeRow(i.row, { StartFrame: Math.round(a), EndFrame: i.goesOn && end !== null ? Math.max(Math.round(a) + 1, Math.round(end)) : -1 }, "Move a sound", merge); return i.key; }
  return os.changeBas(doc, i.bas, i.goesOn ? { start: a, end: end === null ? a : Math.max(a + 1, end) } : { start: a, end: a }, "Move a sound", merge);
}

// ---- The line of time
function SoundLine({ view, anim, anims, loud, asset, s, items, chosen, frame: at, onAnim, onChoose, onMove }: { view: any; anim: Anim | null; anims: Anim[]; loud: Anim[]; asset: any; s: any; items: Item[]; chosen: string | null; frame: React.MutableRefObject<number>; onAnim: (name: string) => void; onChoose: (i: Item) => void; onMove: (i: Item, start: number, end: number | null, key: string) => void }) {
  const [frame, setFrame] = React.useState(0), [playing, setPlaying] = React.useState(false), line = React.useRef<HTMLDivElement>(null), drag = React.useRef<{ i: Item; x: number; start: number; end: number; edge: boolean; moved: boolean; id: number } | null>(null), [ghost, setGhost] = React.useState<{ key: string; start: number; end: number } | null>(null), length = Math.max(1, anim?.frames || 1), now = React.useRef(items); now.current = items;
  // While it plays, every sound starts when the animation gets to it, as in the game.
  React.useEffect(() => {
    if (!view) return; let last = -1, drawn = 0; const on = new Map<string, () => void>(), quiet = () => { on.forEach((f) => f()); on.clear(); }, lead = asset.anims.bck, ends = !!lead && lead.loop < 2;
    const tick = () => {
      const f = lead ? animFrame(lead, view.time) : 0, back = f < last; at.current = f; const passed = (x: number) => (back ? x > last || x <= f : x > last && x <= f);
      for (const i of now.current) { if (!i.effect || !s) continue; if (!i.goesOn) { if (passed(i.start)) hear(s, i.effect, { volume: i.volume, pitch: i.pitch , goesOn: false }); continue; } const inside = f >= i.start && f < (i.end ?? Infinity); if (inside && !on.has(i.key)) on.set(i.key, hear(s, i.effect, { volume: i.volume, pitch: i.pitch })); else if (!inside && on.has(i.key)) { on.get(i.key)!(); on.delete(i.key); } }
      last = f; const t = performance.now(); if (t - drawn > 40) { drawn = t; setFrame(f); } if (ends && view.time >= lead.duration) view.setPlaying(false); // it stops where the animation does
    }, state = () => { setPlaying(view.playing); if (!view.playing) { quiet(); last = -1; if (lead) { at.current = animFrame(lead, view.time); setFrame(at.current); } } else last = (lead ? animFrame(lead, view.time) : 0) - 0.001; };
    view.addEventListener("tick", tick); view.addEventListener("playing", state); state(); return () => { quiet(); view.removeEventListener("tick", tick); view.removeEventListener("playing", state); };
  }, [view, asset, s, anim?.path]);
  const seek = (f: number) => { view.setPlaying(false); view.seek(f); at.current = f; setFrame(f); }, frameAt = (x: number) => { const r = line.current!.getBoundingClientRect(); return (x - r.left) / r.width * length; }, toggle = () => { if (!playing && asset.anims.bck && asset.anims.bck.loop < 2 && view.time >= length - 1) view.time = 0; view.setPlaying(!playing); };
  React.useEffect(() => { const key = (e: KeyboardEvent) => { if (e.code !== "Space" || (e.target as HTMLElement).closest("input,textarea,button,select,[role=slider]") || dialogs.stack.some((d) => !d.closing && d.kind !== "objectSounds")) return; e.preventDefault(); toggle(); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); });
  if (!anim?.path) return <div className="flex h-10 shrink-0 items-center gap-2 border-t px-3 text-xs text-muted-foreground">{anim ? "This animation is kept in another archive." : "It has no animations: its sounds are heard when its program asks for them."}</div>;
  const step = length / 60 > 12 ? 5 : length / 60 > 5 ? 1 : length / 60 > 1.5 ? 0.5 : 0.1, marks = Array.from({ length: Math.floor(length / 60 / step) + 1 }, (_, k) => k * step), lanes = [...items].sort((a, b) => a.start - b.start);
  return (
    <div className="shrink-0 border-t" data-sound-line={anim.name}>
      <div className="flex h-10 items-center gap-2 px-2">
        <Button size="icon" variant="secondary" className="size-7" aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause (Space)" : "Play with its sounds (Space)"} data-play-sounds onClick={toggle}>{playing ? <Pause /> : <Play />}</Button>
        <SelectBox value={anim.name} onChange={(e) => { view.setPlaying(false); onAnim(e.target.value); }} className="h-7 w-56" aria-label="Animation">{loud.length > 0 && loud.filter((a) => a.path).map((a) => <option key={a.name} value={a.name}>{fileName(a.name)}</option>)}{anims.filter((a) => a.path && !loud.includes(a)).map((a) => <option key={a.name} value={a.name}>{`${fileName(a.name)} (silent)`}</option>)}</SelectBox>
        <span className="ml-auto text-xs tabular-nums text-muted-foreground">{(frame / 60).toFixed(2)} / {(length / 60).toFixed(2)} s</span>
      </div>
      <div className="max-h-44 overflow-y-auto border-t"><div ref={line} className="relative mx-4 cursor-pointer select-none touch-none" style={{ height: 20 + Math.max(1, lanes.length) * 22 + 4 }} onPointerDown={(e) => { if (drag.current) return; e.currentTarget.setPointerCapture(e.pointerId); seek(Math.max(0, Math.min(length, frameAt(e.clientX)))); }} onPointerMove={(e) => { if (!drag.current && e.buttons & 1 && e.currentTarget.hasPointerCapture(e.pointerId)) seek(Math.max(0, Math.min(length, frameAt(e.clientX)))); }}>
        {marks.map((t) => <span key={t} className="pointer-events-none absolute inset-y-0 border-l border-border/60 pl-1 text-[10px] leading-5 text-muted-foreground" style={{ left: `${t * 60 / length * 100}%` }}>{t < length / 60 * 0.97 ? `${Math.round(t * 10) / 10}` : ""}</span>)}
        {lanes.map((i, n) => {
          const g = ghost?.key === i.key ? ghost : null, start = g?.start ?? i.start, long = i.goesOn ? (g?.end ?? i.end ?? length) - start : Math.max(1, (i.effect && s ? s.length(i.effect) / (i.pitch || 1) : 0) * 60), left = start / length * 100, width = Math.min(100 - left, long / length * 100);
          const down = (edge: boolean) => (e: React.PointerEvent) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { i, x: frameAt(e.clientX), start: i.start, end: i.end ?? length, edge, moved: false, id: Date.now() }; onChoose(i); };
          const move = (e: React.PointerEvent) => { const d = drag.current; if (!d || d.i.key !== i.key) return; const by = Math.round(frameAt(e.clientX) - d.x); if (!d.moved && !by) return; d.moved = true; const a = d.edge ? d.start : Math.max(0, Math.min(length - 1, Math.round(d.start + by))), b = d.edge ? Math.max(d.start + 1, Math.min(length, Math.round(d.end + by))) : Math.min(length, d.end + a - d.start); setGhost({ key: i.key, start: a, end: b }); seek(d.edge ? b : a); };
          const up = () => { const d = drag.current, x = ghost; drag.current = null; setGhost(null); if (!d?.moved || !x || x.key !== i.key) return; onMove(i, x.start, i.goesOn ? (i.end === null && !d.edge && x.end >= length ? null : d.edge && x.end >= length ? null : x.end) : null, `${d.id}`); };
          return <div key={i.key} title={`${soundTitle(i)}. Drag it to change when it is heard.`} data-lane={i.key} onPointerDown={down(false)} onPointerMove={move} onPointerUp={up} className={cn("absolute flex h-[19px] min-w-[7px] cursor-ew-resize items-center overflow-hidden rounded-sm border px-1 text-[10px] leading-none", i.goesOn ? "border-sky-300/50 bg-sky-400/25" : "border-amber-300/50 bg-amber-300/20", i.key === chosen && "border-foreground")} style={{ left: `${left}%`, width: `${width}%`, top: 21 + n * 22 }}><span className="pointer-events-none truncate">{soundTitle(i)}</span>{i.goesOn && <span onPointerDown={down(true)} onPointerMove={move} onPointerUp={up} className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize bg-sky-200/50" />}</div>;
        })}
        {!lanes.length && <span className="pointer-events-none absolute left-0 top-6 text-[11px] text-muted-foreground">No sounds yet. Stop where one should be heard, then use Add a sound.</span>}
        <span className="pointer-events-none absolute inset-y-0 w-px bg-foreground" style={{ left: `${Math.min(1, frame / length) * 100}%` }} />
      </div></div>
    </div>
  );
}

// ---- One sound
const CHANGES = [[-1, "Always the same"], [0, "Follows the speed of the animation"], [1, "Follows the first number of its program"], [2, "Follows the second number of its program"]] as const;
function Details({ os, s, doc, name, item: i, anims, joints, setChosen, fail }: { os: any; s: any; doc: any; name: string; item: Item; anims: Anim[]; joints: string[]; setChosen: (k: string | null) => void; fail: (e: any) => void }) {
  const [open, setOpen] = React.useState(-1), r = i.row, b = i.bas?.sound, effect = i.effect ? s.effect(i.effect) : null, length = anims.find((a) => low(a.name) === low(i.trigger))?.frames || 0, listen = useHear(s);
  const run = (fn: () => string | null | void) => { if (!needMod()) return; try { const k = fn(); if (typeof k === "string") setChosen(k); } catch (e) { fail(e); } };
  const row = (values: any, label: string, merge?: string) => run(() => os.changeRow(r, values, label, merge)), bas = (values: any, label: string, merge?: string) => run(() => os.changeBas(doc, i.bas, values, label, merge));
  const change = async () => { const e = await dialogs.open<string>("pickSound", { now: i.effect, title: "Choose another sound" }); if (!e || e === i.effect) return; const on = lasts(e), was = i.effect ? lasts(i.effect) : on; if (r) row({ SoundLabel: e, ...(on !== was && r.SoundType !== 8 ? { SoundType: placeOf(r.SoundType) + (on ? 1 : 0), EndFrame: on ? r.EndFrame : -1 } : {}) }, "Another sound"); else bas({ id: s.effect(e).id, ...(on !== was ? goes(on) : {}) }, "Another sound"); };
  const goes = (on: boolean) => ({ flags: on ? (b.flags | GOES_ON) & ~STOPS_AT_END : b.flags & ~(GOES_ON | STOPS_STILL), end: on ? Math.max(b.start + 1, length || b.start + 60) : b.start }), flag = (bit: number, on: boolean, label: string) => bas({ flags: on ? b.flags | bit : b.flags & ~bit }, label);
  const setGoes = (on: boolean) => (r ? row({ SoundType: placeOf(r.SoundType) + (on ? 1 : 0), EndFrame: -1 }, "How long a sound lasts") : bas(goes(on), "How long a sound lasts"));
  const time = (label: string, text: string, value: number, set: (f: number) => void, max?: number) => <Row label={label} text={text}><NumberField value={secs(value)} min={0} max={max} step={0.05} onValue={(v) => set(v * 60)} aria-label={label} /></Row>;
  const curve = (kind: "Pitch" | "Volume") => { const type = r[`${kind}ChangeType`], arg = (n: number, label: string, text: string, step: number) => <Row label={label} text={text}><NumberField value={r[`${kind}ChangeArg${n}`]} step={step} onValue={(v) => row({ [`${kind}ChangeArg${n}`]: v }, `${kind} of a sound`, `sound:${i.key}:${kind}${n}`)} aria-label={label} /></Row>; return <><Row label={kind === "Pitch" ? "How high" : "How loud"} text={kind === "Pitch" ? "An engine can sound higher while it goes faster." : "A sound can be louder while the object goes faster."}><SelectBox value={type} onChange={(e) => { const v = Number(e.target.value), d = v >= 0 && type < 0 && !r[`${kind}ChangeArg1`] && !r[`${kind}ChangeArg2`]; row({ [`${kind}ChangeType`]: v, ...(d ? { [`${kind}ChangeArg1`]: v === 0 ? 1 : 0.01, [`${kind}ChangeArg3`]: 0.5, [`${kind}ChangeArg4`]: kind === "Pitch" ? 2 : 1 } : {}) }, `${kind} of a sound`); }} className="w-full" aria-label={kind === "Pitch" ? "How high" : "How loud"}>{CHANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox></Row>
    {type >= 0 && <>{arg(1, "How much it follows", "The number is multiplied by this.", type === 0 ? 0.1 : 0.001)}{arg(2, "Added to it", type === 0 ? "1 is the normal value: this is added to it." : "Added after multiplying.", 0.1)}{arg(3, "At least", "1 is the normal value; 0 is no limit.", 0.1)}{arg(4, "At most", "1 is the normal value; 0 is no limit.", 0.1)}</>}</>; };
  return (
    <div className="flex flex-col gap-3 p-3" data-sound-details={i.key}>
      <div className="flex items-center gap-2"><Button size="icon" variant="outline" className="size-8" aria-label="Listen" disabled={!i.effect} onClick={() => listen.listen(i.effect!, { volume: i.volume, pitch: i.pitch, goesOn: i.goesOn })}>{listen.now ? <Square className="!size-3 fill-current" /> : <Headphones />}</Button><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{soundTitle(i)}</span><span className="block truncate font-mono text-[10.5px] text-muted-foreground">{i.effect || `number ${b?.id.toString(16)}`}</span></span>
        <Button size="sm" variant="secondary" className="h-7 text-xs" data-change-sound onClick={() => void change()}><Volume2 />Choose another…</Button><Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" data-delete-sound onClick={() => { if (!needMod()) return; try { os.remove(i, doc); setChosen(null); } catch (e) { fail(e); } }}><Trash2 />Delete</Button></div>
      <div className="grid gap-x-8 gap-y-4 xl:grid-cols-2">
        <div>
          <SectionTitle>When</SectionTitle>
          {r && <Row label="Heard" text="Its program can also ask for any sound by its name."><SelectBox value={i.when} onChange={(e) => { const w = e.target.value as Item["when"]; row({ TriggerType: (WHEN as any)[w], ...(w === "animation" ? { TriggerName: anims.some((a) => low(a.name) === low(i.trigger)) ? i.trigger : anims.find((a) => a.path)?.name || i.trigger } : { StartFrame: 0, EndFrame: -1 }) }, "When a sound is heard"); }} className="w-full" aria-label="Heard"><option value="animation">With an animation</option><option value="action">When it starts an action</option><option value="asked">Only when its program asks</option></SelectBox></Row>}
          {i.when === "animation" ? <Row label="Animation"><SelectBox value={anims.find((a) => low(a.name) === low(i.trigger))?.name || i.trigger} onChange={(e) => (r ? row({ TriggerName: e.target.value }, "Animation of a sound") : run(() => os.moveBas(doc, i.bas, e.target.value, "Animation of a sound")))} className="w-full" aria-label="Animation of the sound">{anims.map((a) => <option key={a.name} value={a.name}>{fileName(a.name)}</option>)}</SelectBox></Row>
            : <Row label={i.when === "action" ? "Action" : "Name"} text={i.when === "action" ? "The name of the action, as its program calls it." : "The name its program asks for. In a script: startActionSound(name)."}><Input key={i.key + i.trigger} defaultValue={i.trigger} className="h-8 font-mono text-xs" aria-label="Name of the call" onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== i.trigger) row({ TriggerName: v }, "Name of a sound"); }} /></Row>}
          {i.when === "animation" && time("From (seconds)", "When it is heard, from the start of the animation.", i.start, (f) => { const k = place(os, doc, i, f, i.end === null ? null : Math.max(i.end, f + 1), `${i.key}:from`); if (k) setChosen(k); }, length ? secs(length) : undefined)}
          {(!r || r.SoundType !== 8) && <Row label="Goes on" text="The sound repeats for as long as it is needed, like an engine. Its recording has to be made for that: those with LV in their name are."><Checkbox checked={i.goesOn} onCheckedChange={(x) => setGoes(x === true)} aria-label="Goes on" /></Row>}
          {i.when === "animation" && i.goesOn && <Row label="Until the animation ends"><Checkbox checked={i.end === null} onCheckedChange={(x) => { const k = place(os, doc, i, i.start, x === true ? null : Math.max(i.start + 1, length || i.start + 60), `${i.key}:end`); if (k) setChosen(k); }} aria-label="Until the animation ends" /></Row>}
          {i.when === "animation" && i.goesOn && i.end !== null && time("To (seconds)", "When it stops.", i.end, (f) => { const k = place(os, doc, i, i.start, f, `${i.key}:to`); if (k) setChosen(k); }, length ? secs(length) : undefined)}
          {b && <Row label="Direction" text="Some animations are also played backwards by the program."><SelectBox value={b.flags & (NOT_FORWARD | NOT_BACKWARD)} onChange={(e) => bas({ flags: (b.flags & ~(NOT_FORWARD | NOT_BACKWARD)) | Number(e.target.value) }, "Direction of a sound")} className="w-full" aria-label="Direction"><option value={0}>Forwards and backwards</option><option value={NOT_BACKWARD}>Only forwards</option><option value={NOT_FORWARD}>Only backwards</option></SelectBox></Row>}
          {b && <Row label="Stops with it" text="The sound is cut when another animation starts."><Checkbox checked={!!(b.flags & STOPS_WITH)} onCheckedChange={(x) => flag(STOPS_WITH, x === true, "End of a sound")} aria-label="Stops with it" /></Row>}
        </div>
        <div>
          <SectionTitle>How</SectionTitle>
          {r ? <><Row label="Where it comes from" text={PLACES.find(([v]) => v === placeOf(r.SoundType))?.[2] as string}><SelectBox value={placeOf(r.SoundType)} onChange={(e) => { const p = Number(e.target.value); row({ SoundType: p === 8 ? 8 : p + (i.goesOn ? 1 : 0) }, "Where a sound comes from"); }} className="w-full" aria-label="Where it comes from">{PLACES.filter(([v]) => v < 6 || v === 10 || v === placeOf(r.SoundType)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox></Row>
            {placeOf(r.SoundType) === 0 && (joints.length > 0 || i.joint) && <Row label="Part of the object" text="The joint of the model the sound comes from."><SelectBox value={i.joint} onChange={(e) => row({ JointName: e.target.value }, "Joint of a sound")} className="w-full" aria-label="Part of the object"><option value="">The object itself</option>{[...new Set([...(i.joint ? [i.joint] : []), ...joints])].map((j) => <option key={j} value={j}>{j}</option>)}</SelectBox></Row>}
            {curve("Volume")}{curve("Pitch")}</>
          : <><Row label="Volume" text="127 is as loud as the sound is made."><NumberField integer value={b.volume} min={0} max={127} step={1} onValue={(v) => bas({ volume: v }, "Volume of a sound", `sound:${i.key}:volume`)} aria-label="Volume" /></Row><Row label="Pitch" text="1 is as recorded, 2 an octave higher, 0.5 an octave lower."><NumberField value={b.pitch} min={0.05} max={8} step={0.05} onValue={(v) => bas({ pitch: v }, "Pitch of a sound", `sound:${i.key}:pitch`)} aria-label="Pitch" /></Row></>}
        </div>
      </div>
      {effect && s.partial(effect.name) && <p className="m-0 text-xs leading-relaxed text-amber-200/90" data-partial>The game has the recording of this sound only in some galaxies. Elsewhere it stays silent.</p>}
      {effect && !os.table && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">Galaxy 1 keeps only part of its recordings ready in each galaxy. If a sound that belongs to another place stays silent, choose another one.</p>}
      {effect && effect.waves.length > 0 && <div><SectionTitle>{effect.waves.length > 1 ? "Its recordings" : "Its recording"}</SectionTitle><div className="flex flex-col gap-1.5">{effect.waves.slice(0, 12).map((w: any, n: number) => <Recording key={`${w.file.name}/${w.index}`} s={s} wave={w} title={effectTitle(i.effect!)} open={open === n} onOpen={() => setOpen(open === n ? -1 : n)} />)}</div></div>}
    </div>
  );
}

export function ObjectSoundsDialog({ name, entries, close }: { name: string; entries?: Entry[]; close: (v?: any) => void }) { usePaintKeys("objectSounds"); return <><DialogTitle className="sr-only">Sounds of {titleOf(name)}</DialogTitle><ObjectSounds name={name} entries={entries} close={() => close(null)} /></>; }

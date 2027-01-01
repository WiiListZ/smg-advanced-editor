// The sounds of an object: with which animation, action or call of its program each one is heard. The
// animations play in 3D with their sounds, which stand on a line of time and can be dragged on it.
import * as React from "react";
import { ClipboardPaste, Copy, CopyPlus, Headphones, ListMusic, Pause, Play, Plus, RotateCcw, Scissors, Search, Square, Table2, Trash2, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Empty, Hint, PanelHead, Row, SectionTitle, useJob } from "@/app/common";
import type { Action } from "@/app/context-actions";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor, type Entry } from "@/app/editor";
import { needMod } from "@/app/media";
import { MenuAt } from "@/app/menu-at";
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
import { parseAnim } from "../../../js/formats/j3danim.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { ObjectPicture } from "../level/Catalogue";
import type { Known } from "../level/browser";
import { makeUnique } from "../models/Unique";
import { usePaintKeys } from "../models/paint-session";
import { Recording } from "./Recording";
import { canHold, lasts, lastsFor, recordingOf, SoundLine, soundTitle, type Anim, type Item } from "./SoundLine";
import { useHear, useSounds } from "./sounds";

const low = (s: string) => s.toLowerCase(), secs = (frames: number) => Math.round(frames / 60 * 1000) / 1000, titleOf = (name: string) => (PROGRAM_SOUNDS as any)[name]?.[0] || objectInfo(name, ed.game.id).title;
/** The sound that was copied: it can be pasted in another animation and in another object. */
let copied: any = null;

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
      <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{found.length} {found.length === 1 ? "object" : "objects"}</div>
    </div>
  );
}

// ---- One object
export function ObjectSounds({ name, entries = [], close }: { name: string; entries?: Entry[]; /** Opened as a window. true: it goes on somewhere else. */ close?: (goesOn?: boolean) => void }) {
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
  const choose = (i: Item, play = true) => { setChosen(i.key); if (i.when === "animation") setPicked(i.trigger); if (play && i.effect) { view?.setPlaying(false); listen.listen(i.effect, { volume: i.volume, pitch: i.pitch, goesOn: i.goesOn, held: i.goesOn }); } };
  const fail = (e: any) => { ed.fail("The sounds could not be changed", e); };
  const add = async (when: Item["when"]) => {
    if (!needMod() || !os) return; view?.setPlaying(false); let trigger = anim?.name || ""; if (when !== "animation") { const v = await dialogs.form({ title: when === "action" ? "When it starts an action" : "When its program asks", description: when === "action" ? "The name of the action, as its program calls it. Most actions are called like their animation." : "The program of the object asks for a sound with this name. Scripts can ask with startActionSound.", confirmLabel: "Choose the sound…", fields: [{ key: "name", label: "Name", type: "text", value: "" }] } as any); trigger = String(v?.name || "").trim(); if (!trigger) return; }
    const effect = await dialogs.open<string>("pickSound", { title: `New sound for ${titleOf(name)}`, own: owned(name, items) }); if (!effect) return; const goesOn = lasts(effect), start = when === "animation" ? Math.min(Math.round(frame.current), Math.max(0, Math.round(anim?.frames || 0) - 1)) : 0;
    try { const at = { when, trigger, effect, goesOn, start, end: null }; setChosen(os.table && os.fits(name) ? os.addRow(name, at) : when === "animation" && doc ? os.addBas(name, doc, { ...at, end: anim?.frames || start }) : null); if (when === "animation") setPicked(trigger); } catch (e) { fail(e); }
  };
  const canAdd = !!os && ((os.table && os.fits(name)) || !!doc), root = React.useRef<HTMLDivElement>(null), rest = () => root.current?.focus({ preventScroll: true }), [menu, setMenu] = React.useState<{ x: number; y: number; items: Action[] } | null>(null), [, again] = React.useReducer((n: number) => n + 1, 0);
  /** Puts a copied sound into this object and chooses it. */
  const put = (c: any, to: any, label: string) => { if (!canAdd || !needMod()) return; try { const k = os.paste(name, doc, c, to, label); setChosen(k); const t = to.trigger || c.trigger; if ((to.when || c.when) === "animation") setPicked(t); } catch (e) { fail(e); } };
  const remove = (i = item) => { if (!i || !needMod()) return; try { os.remove(i, doc); setChosen(null); } catch (e) { fail(e); } }, copy = (i = item) => { if (!i) return; copied = os.copyOf(name, i); again(); toast(`Copied ${soundTitle(i)}`, { description: "Paste it where the white line is, also in another animation or object.", duration: 2500 }); };
  const paste = (at?: number) => {
    if (!copied) return; if (!anim) { put(copied, {}, "Paste a sound"); return; } const start = Math.max(0, Math.min(Math.round(anim.frames) - 1, Math.round(at ?? frame.current)));
    put(copied.lasts !== null && start + copied.lasts >= anim.frames ? { ...copied, lasts: null } : copied, { when: "animation", trigger: anim.name, start }, "Paste a sound"); // no longer than the animation it comes to
  };
  // After the first one, when there is room for it; otherwise a quarter of a second later.
  const duplicate = (i = item) => { if (!i) return; const frames = Math.round(anims.find((a) => low(a.name) === low(i.trigger))?.frames || 0), next = Math.round(i.start + lastsFor(i, frames, s)), at = next < frames - 1 ? next : i.start + 15 < frames ? i.start + 15 : i.start; put(os.copyOf(name, i), i.when === "animation" ? { start: at } : {}, "Duplicate a sound"); };
  /** Whether a key is for this window: nothing is open over it, and nobody is writing. */
  const free = (e: KeyboardEvent) => { const top = dialogs.stack.filter((d) => !d.closing).at(-1); return (close ? top?.kind === "objectSounds" : !top) && !(e.target as HTMLElement).closest?.("input,textarea,[contenteditable=true],[role=menu],[role=listbox],[role=combobox],[role=slider]"); };
  const edits = { add: () => void add("animation"), duplicate: () => duplicate(), copy: () => copy(), cut: () => { copy(); remove(); }, paste, remove: () => remove(), canAdd, canPaste: canAdd && !!copied };
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!os || !archive || !free(e) || e.altKey) return; const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, run = ctrl ? (e.shiftKey ? null : ({ c: item && edits.copy, x: item && edits.cut, d: item && edits.duplicate, v: edits.canPaste && (() => paste()) } as any)[k]) : k === "delete" || k === "backspace" ? item && edits.remove : k === "a" && !e.shiftKey ? canAdd && anim?.path && edits.add : null;
      if (run) { e.preventDefault(); e.stopPropagation(); run(); }
    }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  // A sound is known by its place: after an undo another one can stand there, and the keys must not touch it.
  const seen = React.useRef({ key: "", sign: "", redo: 0 }); React.useLayoutEffect(() => { const redo = ed.game.history.redoStack.length, b = seen.current, sign = item ? `${item.effect}|${item.when}|${low(item.trigger)}` : ""; if (item && b.key === item.key && b.sign !== sign && (redo > b.redo || (redo > 0 && redo < b.redo))) setChosen(null); seen.current = { key: item?.key || "", sign, redo }; }, [version, item?.key]);
  const openMenu = (e: React.MouseEvent, i: Item | null, at?: number) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY, items: [
    ...(i ? [{ label: "Listen", icon: Headphones, disabled: !i.effect, onSelect: () => choose(i) }, { separator: true }, { label: "Duplicate", icon: CopyPlus, shortcut: "Ctrl+D", disabled: !canAdd, onSelect: () => duplicate(i) }, { label: "Copy", icon: Copy, shortcut: "Ctrl+C", onSelect: () => copy(i) }, { label: "Cut", icon: Scissors, shortcut: "Ctrl+X", onSelect: () => { copy(i); remove(i); } }] : anim?.path ? [{ label: "Add a sound here…", icon: Plus, shortcut: "A", disabled: !canAdd, onSelect: () => void add("animation") }] : []),
    { label: "Paste", icon: ClipboardPaste, shortcut: "Ctrl+V", disabled: !edits.canPaste, onSelect: () => paste(at) },
    ...(i ? [{ separator: true }, { label: "Delete", icon: Trash2, shortcut: "Delete", destructive: true, onSelect: () => remove(i) }] : [])] }); };
  const program = (PROGRAM_SOUNDS as any)[name], groups: { id: string; title: string; note?: string; anim?: Anim; list: Item[] }[] = [
    ...loud.map((a) => ({ id: `a:${a.name}`, title: fileName(a.name), anim: a, list: items.filter((i) => i.when === "animation" && low(i.trigger) === low(a.name)).sort((x, y) => x.start - y.start) })),
    ...(["action", "asked"] as const).map((w) => ({ id: w, title: w === "action" ? "When it starts an action" : "When its program asks", list: items.filter((i) => i.when === w) })).filter((g) => g.list.length)];
  useActivityNote(close ? null : `Editing the sounds of ${titleOf(name)}`);
  const original = async () => { if (await dialogs.confirm({ title: `Put the game's own sounds of ${titleOf(name)} back?`, description: "Which sounds it makes and when goes back to how it was. You can undo this. Recordings you replaced stay as they are.", confirmLabel: "Put them back" })) try { await os.original(name, doc); setChosen(null); } catch (e) { fail(e); } };
  if (got.error) return <Empty icon={X} title="The sounds could not be read" text={got.error} />;
  return (
    <div ref={root} tabIndex={-1} className="flex h-full min-h-0 flex-col outline-none" data-object-sounds={os && archive ? name : ""} /* After a click on a button the keys are those of the line of time, not that button again. */ onClick={(e) => { const b = (e.target as HTMLElement).closest("button"); if (e.detail && b && root.current?.contains(b) && !b.matches("[aria-haspopup],[role=combobox],[role=checkbox]")) rest(); }}>
      <PanelHead icon={ListMusic} title={close ? `Sounds of ${titleOf(name)}` : titleOf(name)} type={<span className="font-mono text-[11px]">{name}</span>}>
        {os?.table && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { close?.(true); ed.openTable("AudioRes/Info/ActionSound.arc", "ActionSound.bcsv"); }}><Table2 />Table</Button>}
        {close && entries.length > 0 && <Hint title="Make unique" text="Gives this one a model and sounds of its own, so that changes do not touch the others."><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void makeUnique(entries[0].row.name, entries).then(() => { const to = modelNameOf(entries[0].row.name) || entries[0].row.name; if (to !== name) { close(true); void dialogs.open("objectSounds", { name: to, entries }); } })}><Copy />Make unique…</Button></Hint>}
        <Button size="sm" variant="ghost" className="h-7 text-xs" data-original-sounds disabled={!os} onClick={() => void original()}><RotateCcw />Original</Button>
        {close && <Button size="icon" variant="ghost" className="size-7" aria-label="Close" data-close-sounds onClick={() => close()}><X /></Button>}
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
              {g.list.map((i) => <div key={i.key} data-sound-item={i.key} onContextMenu={(e) => { choose(i, false); openMenu(e, i); }} className={cn("flex h-9 items-center gap-1 rounded pr-1.5 hover:bg-accent", i.key === chosen && "bg-accent")}>
                <Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={listen.now === i.effect ? "Stop" : "Listen"} disabled={!i.effect} onClick={() => choose(i)}>{listen.now === i.effect && i.key === chosen ? <Square className="!size-3 fill-current" /> : <Headphones className="!size-3.5" />}</Button>
                <button type="button" onClick={() => { choose(i, false); if (i.when === "animation") go(anims.find((a) => low(a.name) === low(i.trigger)), i.start, false); }} className="min-w-0 flex-1 cursor-pointer text-left"><span className="block truncate text-xs">{soundTitle(i)}</span><span className="block truncate text-[10px] text-muted-foreground">{i.when === "animation" ? `${secs(i.start).toFixed(2)} s${i.goesOn ? ` to ${i.end === null || (g.anim?.frames && i.end >= g.anim.frames) ? "the end" : `${secs(i.end).toFixed(2)} s`}` : ""}${i.joint ? `, ${i.joint}` : ""}` : fileName(i.trigger)}</span></button>
              </div>)}
            </div>)}
            {os && archive && !os.table && <p className="m-0 px-2 pt-1 text-[11px] leading-relaxed text-muted-foreground">Its other sounds are chosen by its program. In Sounds you can replace their recordings.</p>}
          </div>
        </div>
        <Grip id="object-sounds" min={220} />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className={cn("relative min-h-[140px] flex-[1_1_45%] bg-[#1d1f23]", !asset && "hidden")}><div ref={box} className="absolute inset-0 cursor-grab active:cursor-grabbing" /></div>
          {asset && <SoundLine view={view} anim={anim} anims={anims} loud={loud} asset={asset} s={s} items={here} chosen={chosen} frame={frame} free={free} edits={edits} onMenu={openMenu} onAnim={(n) => { setPicked(n); setChosen(null); listen.quiet(); setTimeout(rest, 50); }} onChoose={(i) => choose(i, false)} onMove={(i, start, end, goesOn, key) => { try { const next = place(os, doc, i, start, end, key, goesOn); if (next) setChosen(next); } catch (e) { fail(e); } }} />}
          {/* Always as high: the line of time must not move under the pointer when a sound is chosen. */}
          {asset && <Grip id="object-sound" of="after" tall min={90} />}
          <div className={cn("min-h-0 overflow-y-auto", asset ? "h-[42%] shrink-0 border-t" : "flex-1")}>
            {item ? <Details own={() => owned(name, items)} onDelete={() => remove()} key={`${name}|${item.key.split(":").slice(0, 2).join()}`} os={os} s={s} doc={doc} name={name} item={item} anims={anims} joints={asset?.model?.joints?.map((j: any) => j.name) || []} setChosen={setChosen} fail={fail} /> : <div className="p-4 text-xs leading-relaxed text-muted-foreground">{program ? program[1] : items.length ? "Choose a sound to change it. Play an animation to hear its sounds where they are." : null}{os?.table && !os.fits(name) && <p className="mb-0 mt-2">The game keeps the sounds and effects of at most {MOST_NAMES} names, and all of them are taken: sounds can only be added to its animations.</p>}</div>}
          </div>
        </div>
      </div>
      <MenuAt at={menu} items={menu?.items || []} onClose={() => { setMenu(null); setTimeout(rest, 50); }} />
    </div>
  );
}
/** The sounds an object has already, for the window that chooses one: each effect once, with the places where it is heard. */
function owned(name: string, items: Item[]) {
  const out = new Map<string, string[]>(); for (const i of items) if (i.effect) { const l = out.get(i.effect) || []; const t = fileName(i.trigger); if (!l.includes(t)) l.push(t); out.set(i.effect, l); }
  return { title: titleOf(name), sounds: [...out].map(([effect, where]) => ({ name: effect, note: `${where.slice(0, 3).join(", ")}${where.length > 3 ? ` and ${where.length - 3} more` : ""}` })) };
}
/** Moves a sound of an animation, or gives it another length. end null: until the animation ends. goesOn: whether it is held for that
 *  long, or lasts as long as its recording. Returns its key, which can change. */
function place(os: any, doc: any, i: Item, start: number, end: number | null, key: string, goesOn = i.goesOn): string | null {
  if (!needMod()) return null; const a = Math.max(0, start), merge = `sound:${key}`, turned = goesOn !== i.goesOn, label = turned || (i.goesOn && (i.end === null) !== (end === null)) || (end !== null && i.end !== null && end - a !== i.end - i.start) ? "How long a sound lasts" : "Move a sound";
  if (i.row) { os.changeRow(i.row, { StartFrame: Math.round(a), EndFrame: end === null || (turned && !goesOn) ? -1 : goesOn ? Math.max(Math.round(a) + 1, Math.round(end)) : Math.round(end + a - i.start), ...(turned ? { SoundType: placeOf(i.row.SoundType) + (goesOn ? 1 : 0) } : {}) }, label, merge); return i.key; }
  return os.changeBas(doc, i.bas, { ...(goesOn ? { start: a, end: end === null ? a : Math.max(a + 1, end) } : { start: a, end: a }), ...(turned ? { flags: goesOn ? (i.bas!.sound.flags | GOES_ON) & ~STOPS_AT_END : i.bas!.sound.flags & ~(GOES_ON | STOPS_STILL) } : {}) }, label, merge);
}

// ---- One sound
const CHANGES = [[-1, "Always the same"], [0, "Follows the speed of the animation"], [1, "Follows the first number of its program"], [2, "Follows the second number of its program"]] as const;
function Details({ os, s, doc, name, item: i, anims, joints, own, onDelete, setChosen, fail }: { own: () => any; onDelete: () => void; os: any; s: any; doc: any; name: string; item: Item; anims: Anim[]; joints: string[]; setChosen: (k: string | null) => void; fail: (e: any) => void }) {
  const [open, setOpen] = React.useState(-1), r = i.row, b = i.bas?.sound, effect = i.effect ? s.effect(i.effect) : null, length = anims.find((a) => low(a.name) === low(i.trigger))?.frames || 0, listen = useHear(s);
  const run = (fn: () => string | null | void) => { if (!needMod()) return; try { const k = fn(); if (typeof k === "string") setChosen(k); } catch (e) { fail(e); } };
  const row = (values: any, label: string, merge?: string) => run(() => os.changeRow(r, values, label, merge)), bas = (values: any, label: string, merge?: string) => run(() => os.changeBas(doc, i.bas, values, label, merge));
  const change = async () => { const e = await dialogs.open<string>("pickSound", { now: i.effect, title: "Choose another sound", own: own() }); if (!e || e === i.effect) return; const on = lasts(e), was = i.effect ? lasts(i.effect) : on; if (r) row({ SoundLabel: e, ...(on !== was && r.SoundType !== 8 ? { SoundType: placeOf(r.SoundType) + (on ? 1 : 0), EndFrame: on ? r.EndFrame : -1 } : {}) }, "Another sound"); else bas({ id: s.effect(e).id, ...(on !== was ? goes(on) : {}) }, "Another sound"); };
  const goes = (on: boolean) => ({ flags: on ? (b.flags | GOES_ON) & ~STOPS_AT_END : b.flags & ~(GOES_ON | STOPS_STILL), end: on ? Math.max(b.start + 1, length || b.start + 60) : b.start }), flag = (bit: number, on: boolean, label: string) => bas({ flags: on ? b.flags | bit : b.flags & ~bit }, label);
  const setGoes = (on: boolean) => (r ? row({ SoundType: placeOf(r.SoundType) + (on ? 1 : 0), EndFrame: -1 }, "How long a sound lasts") : bas(goes(on), "How long a sound lasts"));
  const time = (label: string, text: string, value: number, set: (f: number) => void, max?: number, min = 0) => <Row label={label} text={text}><NumberField value={secs(value)} min={secs(min)} max={max} step={0.05} onValue={(v) => set(v * 60)} aria-label={label} /></Row>;
  const curve = (kind: "Pitch" | "Volume") => { const type = r[`${kind}ChangeType`], arg = (n: number, label: string, text: string, step: number) => <Row label={label} text={text}><NumberField value={r[`${kind}ChangeArg${n}`]} step={step} onValue={(v) => row({ [`${kind}ChangeArg${n}`]: v }, `${kind} of a sound`, `sound:${i.key}:${kind}${n}`)} aria-label={label} /></Row>; return <><Row label={kind === "Pitch" ? "How high" : "How loud"} text={kind === "Pitch" ? "An engine can sound higher while it goes faster." : "A sound can be louder while the object goes faster."}><SelectBox value={type} onChange={(e) => { const v = Number(e.target.value), d = v >= 0 && type < 0 && !r[`${kind}ChangeArg1`] && !r[`${kind}ChangeArg2`]; row({ [`${kind}ChangeType`]: v, ...(d ? { [`${kind}ChangeArg1`]: v === 0 ? 1 : 0.01, [`${kind}ChangeArg3`]: 0.5, [`${kind}ChangeArg4`]: kind === "Pitch" ? 2 : 1 } : {}) }, `${kind} of a sound`); }} className="w-full" aria-label={kind === "Pitch" ? "How high" : "How loud"}>{CHANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox></Row>
    {type >= 0 && <>{arg(1, "How much it follows", "The number is multiplied by this.", type === 0 ? 0.1 : 0.001)}{arg(2, "Added to it", type === 0 ? "1 is the normal value: this is added to it." : "Added after multiplying.", 0.1)}{arg(3, "At least", "1 is the normal value; 0 is no limit.", 0.1)}{arg(4, "At most", "1 is the normal value; 0 is no limit.", 0.1)}</>}</>; };
  return (
    <div className="flex flex-col gap-3 p-3" data-sound-details={i.key}>
      <div className="flex items-center gap-2"><Button size="icon" variant="outline" className="size-8" aria-label="Listen" disabled={!i.effect} onClick={() => listen.listen(i.effect!, { volume: i.volume, pitch: i.pitch, goesOn: i.goesOn })}>{listen.now ? <Square className="!size-3 fill-current" /> : <Headphones />}</Button><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{soundTitle(i)}</span><span className="block truncate font-mono text-[10.5px] text-muted-foreground">{i.effect || `number ${b?.id.toString(16)}`}</span></span>
        <Button size="sm" variant="secondary" className="h-7 text-xs" data-change-sound onClick={() => void change()}><Volume2 />Choose another…</Button><Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" data-delete-sound onClick={onDelete}><Trash2 />Delete</Button></div>
      <div className="grid gap-x-8 gap-y-4 xl:grid-cols-2">
        <div>
          <SectionTitle>When</SectionTitle>
          {r && <Row label="Heard" text="Its program can also ask for any sound by its name."><SelectBox value={i.when} onChange={(e) => { const w = e.target.value as Item["when"]; row({ TriggerType: (WHEN as any)[w], ...(w === "animation" ? { TriggerName: anims.some((a) => low(a.name) === low(i.trigger)) ? i.trigger : anims.find((a) => a.path)?.name || i.trigger } : { StartFrame: 0, EndFrame: -1 }) }, "When a sound is heard"); }} className="w-full" aria-label="Heard"><option value="animation">With an animation</option><option value="action">When it starts an action</option><option value="asked">Only when its program asks</option></SelectBox></Row>}
          {i.when === "animation" ? <Row label="Animation"><SelectBox value={anims.find((a) => low(a.name) === low(i.trigger))?.name || i.trigger} onChange={(e) => (r ? row({ TriggerName: e.target.value }, "Animation of a sound") : run(() => os.moveBas(doc, i.bas, e.target.value, "Animation of a sound")))} className="w-full" aria-label="Animation of the sound">{anims.map((a) => <option key={a.name} value={a.name}>{fileName(a.name)}</option>)}</SelectBox></Row>
            : <Row label={i.when === "action" ? "Action" : "Name"} text={i.when === "action" ? "The name of the action, as its program calls it." : "The name its program asks for. In a script: startActionSound(name)."}><Input key={i.key + i.trigger} defaultValue={i.trigger} className="h-8 font-mono text-xs" aria-label="Name of the call" onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== i.trigger) row({ TriggerName: v }, "Name of a sound"); }} /></Row>}
          {i.when === "animation" && time("From (seconds)", "When it is heard, from the start of the animation.", i.start, (f) => { const k = place(os, doc, i, f, i.end === null ? null : Math.max(i.end, f + 1), `${i.key}:from`); if (k) setChosen(k); }, length ? secs(Math.max(length, i.start)) : undefined)}
          {(!r || r.SoundType !== 8) && <Row label="Goes on" text="It is heard for as long as you say: a longer recording is cut, a shorter one starts again. Without this it lasts as long as its recording. Those with LV in their name are made to go on, and repeat without a gap."><Checkbox checked={i.goesOn} onCheckedChange={(x) => setGoes(x === true)} aria-label="Goes on" /></Row>}
          {i.when === "animation" && i.goesOn && <Row label="Until the animation ends"><Checkbox checked={i.end === null} onCheckedChange={(x) => { const k = place(os, doc, i, i.start, x === true ? null : Math.max(i.start + 1, length || i.start + 60), `${i.key}:end`); if (k) setChosen(k); }} aria-label="Until the animation ends" /></Row>}
          {i.when === "animation" && i.goesOn && i.end !== null && time("To (seconds)", "When it stops.", i.end, (f) => { const k = place(os, doc, i, i.start, f, `${i.key}:to`); if (k) setChosen(k); }, length ? secs(Math.max(length, i.end)) : undefined)}
          {i.when === "animation" && !i.goesOn && i.effect && canHold(i) && i.start < length && recordingOf(i, s) > 0 && time("To (seconds)", "Now where its recording ends. At another time it is cut, or starts again.", i.start + recordingOf(i, s), (f) => { const k = place(os, doc, i, i.start, f >= length ? null : f, `${i.key}:to`, true); if (k) setChosen(k); }, secs(Math.max(length, i.start + recordingOf(i, s))), i.start + 1)}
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

export function ObjectSoundsDialog({ name, entries, close }: { name: string; entries?: Entry[]; close: (v?: any) => void }) { usePaintKeys("objectSounds"); return <><DialogTitle className="sr-only">Sounds of {titleOf(name)}</DialogTitle><ObjectSounds name={name} entries={entries} close={close} /></>; }

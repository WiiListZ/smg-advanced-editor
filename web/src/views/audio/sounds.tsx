// The sound effects of the game, where more than one window needs them: the list, listening, choosing one.
import * as React from "react";
import { Headphones, Search, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { useJob } from "@/app/common";
import { oneShot } from "@/app/player";
import { VirtualRows } from "@/app/virtual-rows";
import { Sounds } from "../../../js/core/sounds.js";
import { effectTitle } from "../../../js/formats/sounds.js";

let sounds: { game: any; doc: any; job: Promise<any> } | null = null;
/** The effects of the open game, read again when its files are (after changes were thrown away). */
export function useSounds() {
  const g = ed.game, open = () => g?.docs.get("audiores/smr.szs") || null, now = open();
  return useJob(() => { if (sounds?.game !== g || (sounds!.doc && sounds!.doc !== open())) { const mine = { game: g, doc: null as any, job: new Sounds(g).load().then((s: any) => { mine.doc = s.doc; return s; }) }; sounds = mine; } return sounds!.job; }, [g, !!sounds?.doc && sounds.doc !== now]);
}
export const OTHERS = "Without a name", waveName = (w: any) => `${w.file.name.replace(/\.aw$/i, "")} ${w.index + 1}`;

/** Plays an effect once, or until it is stopped when it goes on. held: one without a loop starts again when it is over, as
 *  the game does with a sound it keeps going. Returns what stops it. */
export function hear(s: any, name: string, { volume = 1, pitch = 1, goesOn = true, held = false, ended = undefined as (() => void) | undefined } = {}) {
  let off = false, stops: (() => void)[] = [];
  const start = () => void s.heard(name).then((parts: any[]) => { if (off) return; let left = parts.length; const again = held && parts.some((p) => p.pcm[0].length > 200) && !parts.some((p) => p.loop); if (!left) ended?.(); stops = parts.map((p) => oneShot(p.pcm, p.rate * pitch, { volume: p.volume * volume, loop: goesOn ? p.loop : null, ended: () => { if (--left || off) return; if (again) start(); else ended?.(); } })); }, () => ended?.());
  start(); return () => { off = true; stops.forEach((x) => x()); };
}
/** One effect at a time, for lists and buttons: { now: the name being heard, listen }. */
export function useHear(s: any) {
  const [now, setNow] = React.useState<string | null>(null), stop = React.useRef<(() => void) | null>(null), quiet = () => { stop.current?.(); stop.current = null; setNow(null); };
  React.useEffect(() => () => stop.current?.(), []);
  return { now, quiet, listen: (name: string, options: any = {}, again = false) => { const was = now; quiet(); if (!s || (was === name && !again)) return; setNow(name); stop.current = hear(s, name, { ...options, ended: () => setNow((n) => (n === name ? null : n)) }); } };
}
/** The sounds an object has already: { title, sounds: [{ name, note }] }. */
export interface Own { title: string; sounds: { name: string; note: string }[] }
export function EffectList({ s, now, onPick, onChoose, memory, others = true, own, heard, className }: { /** Shown before all the others. */ own?: Own; s: any; now: string | null; onPick: (name: string) => void; /** A double click. */ onChoose?: (name: string) => void; memory: { q: string; category: string }; others?: boolean; /** The effect being played. */ heard?: string | null; className?: string }) {
  const [q, setQ] = React.useState(memory.q), [category, setCategory] = React.useState(memory.category); memory.q = q; memory.category = category;
  const effects = s.effects.filter((e: any) => e.waves.length), categories = [...new Set(effects.map((e: any) => e.category))] as string[], words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const rows: any[] = category === OTHERS ? s.others.map((w: any) => ({ key: `@${w.file.name}/${w.index}`, title: waveName(w), note: `${(w.samples / w.rate).toFixed(2)} s`, w })) : effects.filter((e: any) => !category || e.category === category).map((e: any) => ({ key: e.name, title: effectTitle(e.name), note: `${e.category}${e.waves.length > 1 ? `, ${e.waves.length} recordings` : ""}${s.partial(e.name) ? ", only in some galaxies" : ""}` })), fits = (r: any) => words.every((w) => `${r.name || r.key} ${r.title} ${r.note}`.toLowerCase().replaceAll("_", " ").includes(w)), found = rows.filter(fits);
  const mine = (category === OTHERS ? [] : own?.sounds || []).filter((x) => !category || s.effect(x.name)?.category === category).map((x) => ({ key: `own ${x.name}`, name: x.name, title: effectTitle(x.name), note: x.note })).filter(fits), all: any[] = mine.length ? [{ key: "mine", head: `Already in ${own!.title}`, count: mine.length }, ...mine, { key: "all", head: "All the sounds", count: found.length }, ...found] : found;
  return (
    <div className={cn("flex h-full flex-col", className)}>
      <div className="flex flex-col gap-2 p-2 pb-1"><div className="relative"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a sound (e.g. jump, coin)" className="h-8 pl-8 text-xs" aria-label="Find a sound" /></div><SelectBox value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Kind of sound"><option value="">Every kind</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}{others && <option value={OTHERS}>{OTHERS}, and instruments</option>}</SelectBox></div>
      <VirtualRows items={all} rowHeight={38} resetKey={`${q}|${category}`} show={all.findIndex((r) => (r.name || r.key) === now)} row={(r: any) => r.head ? <div key={r.key} data-sound-head={r.key} className="flex h-[38px] items-end px-2 pb-1.5 text-xs font-semibold"><span className="truncate">{r.head}</span><span className="ml-2 font-normal text-muted-foreground">{r.count}</span></div> : <button key={r.key} type="button" data-effect={r.name || r.key} data-own={r.name ? "" : undefined} onClick={() => onPick(r.name || r.key)} onDoubleClick={() => onChoose?.(r.name || r.key)} className={cn("flex h-[38px] w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent", now === (r.name || r.key) && "bg-accent")}>{heard === (r.name || r.key) ? <Headphones className="size-4 shrink-0 text-foreground" /> : <Volume2 className="size-4 shrink-0 text-amber-300" />}<span className="min-w-0 flex-1"><span className="block truncate text-xs">{r.title}</span><span className="block truncate text-[10px] text-muted-foreground">{r.note}</span></span></button>} />
      <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{found.length} {found.length === 1 ? "sound" : "sounds"}</div>
    </div>
  );
}
const picked = { q: "", category: "" };
/** Chooses one of the effects of the game; a click plays it. */
export function SoundPicker({ now = null, title = "Choose a sound", own, close }: { now?: string | null; title?: string; own?: Own; close: (v?: string | null) => void }) {
  const s = useSounds().value as any, h = useHear(s), [chosen, setChosen] = React.useState(now), take = (name: string) => { setChosen(name); h.listen(name, {}, true); }, memory = React.useRef(own?.sounds.length ? { q: "", category: "" } : picked).current; // a search left from before would hide those of the object
  return <>
    <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>A click plays it. Sounds that go on, like engines and wind, play until you stop them.</DialogDescription></DialogHeader>
    <div className="min-h-0 flex-1 overflow-hidden rounded-md border" data-sound-picker>{s ? <EffectList s={s} now={chosen} memory={memory} own={own} others={false} heard={h.now} onPick={take} onChoose={(n) => close(n)} /> : <p className="p-3 text-xs text-muted-foreground">Reading the sounds…</p>}</div>
    <DialogFooter className="items-center"><Button variant="ghost" size="sm" className="mr-auto" disabled={!h.now} onClick={() => h.quiet()}><Square />Stop</Button><Button variant="outline" onClick={() => close(null)}>Cancel</Button><Button disabled={!chosen} data-take-sound onClick={() => close(chosen)}>Use this sound</Button></DialogFooter>
  </>;
}

// The short tunes that follow the music: the arpeggio of a Launch Star, coins, flip panels. Their notes are
// changed on a roll, over the chord the music has at a moment, and heard with it as in the game.
import * as React from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Headphones, KeyboardMusic, Plus, RotateCcw, Search, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Empty, Hint, PanelHead, Row, SectionTitle, useJob } from "@/app/common";
import { ed } from "@/app/editor";
import { needMod, useMedia } from "@/app/media";
import { NumberField } from "@/app/number-field";
import { clock, oneShot, player, usePlayer } from "@/app/player";
import { failed, findSong } from "@/app/songs";
import { VirtualRows } from "@/app/virtual-rows";
import { playEffect, releaseOf, renderEffect } from "../../../js/core/arpeggio-player.js";
import { Arpeggios as Core, echoOf, fillPattern, FRESH, hasSteps, insertStep, MOST_PARTS, MOST_STEPS, newNote, newRest, PATTERNS, plainSong, reachOf, removeStep, setStep, setVelocity, shiftNote, silence } from "../../../js/core/arpeggios.js";
import { allOwn, changeIn, inGalaxy, ownOf, removeFromGalaxy } from "../../../js/core/galaxy-arpeggios.js";
import { trackTitle } from "../../../js/core/music.js";
import { ARPEGGIOS, arpeggioTitle, arpeggioWhen, GROUPS, INSTRUMENTS, unusedIn2 } from "../../../js/data/arpeggios.js";
import { decodeAST } from "../../../js/formats/ast.js";
import { chordName, noteName } from "../../../js/formats/chords.js";
import { instrumentOf, OP, partsOf, settingOf, stepsOf, TONES, withInstrument, withSetting } from "../../../js/formats/musical-effect.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { ChordPanel } from "./ChordPanel";
import { Places } from "./Places";
import { Recording } from "./Recording";
import { Roll } from "./Roll";

let kept: { game: any; music: any; doc: any; job: Promise<any> } | null = null;
export function useArpeggios() {
  const g = ed.game, music = useMedia()?.music || null, open = () => g?.docs.get("audiores/info/jaime.arc") || null, old = !!kept?.doc && kept.doc !== open();
  return useJob(() => { if (!music) return new Promise<any>(() => {}); if (kept?.game !== g || kept!.music !== music || (kept!.doc && kept!.doc !== open())) { const mine = { game: g, music, doc: null as any, job: new Core(g, music).load().then((a: any) => { mine.doc = a.doc; return a; }) }; kept = mine; } return kept!.job; }, [g, music, old]);
}
const never = (name: string) => ed.game?.id === "smg2" && unusedIn2(name);
/** In which galaxy a change is heard: the name of one, or null for every galaxy. Only Galaxy 2 can tell them apart. */
export const scopeOf = (chosen: string | null | undefined) => { if (ed.game?.id !== "smg2") return null; const all = ed.galaxyOrder() as string[]; return chosen === undefined ? (ed.stage?.name && all.includes(ed.stage.name) ? (ed.stage.name as string) : null) : chosen && all.includes(chosen) ? chosen : null; };
/** What an arpeggio is called, and when it is heard. */
const titleOf = (name: string) => arpeggioTitle(ownOf(name)?.from || name), whenOf = (name: string) => { const o = ownOf(name); return o ? `In ${ed.galaxyTitle(o.stage)}` : arpeggioWhen(name, ed.game?.id); };

export function ArpeggioList({ a, now, scope, onPick }: { a: any; now: string | null; scope: string | null; onPick: (name: string) => void }) {
  const [q, setQ] = React.useState(""), version = ed.game.history.version, changed = useJob(() => a.changed(), [a, version]).value as Set<string> | null, words = q.toLowerCase().split(/\s+/).filter(Boolean), ofOne = allOwn(ed.game) as { stage: string; from: string; to: string }[], shown = (a.effects as any[]).filter((e) => !/TALKBLN|DUMMY/.test(e.name) && (!never(e.name) || words.length || changed?.has(e.name)) && !ofOne.some((o) => o.to === e.name) && words.every((w) => `${e.name} ${titleOf(e.name)} ${whenOf(e.name)}`.toLowerCase().replaceAll("_", " ").includes(w)));
  const group = (n: string) => (a.isOwn(n) ? "Your own" : ARPEGGIOS[n]?.[2] || "Others"), rows: any[] = GROUPS.flatMap((g) => { const mine = shown.filter((e) => group(e.name) === g); return mine.length ? [{ head: g, count: mine.length }, ...mine] : []; });
  return (
    <div className="flex h-full flex-col">
      <div className="relative m-2 mb-1"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an effect (e.g. star, coin)" className="h-8 pl-8 text-xs" aria-label="Find a musical effect" /></div>
      <VirtualRows items={rows} rowHeight={38} resetKey={q} show={rows.findIndex((r) => r.name === now)} row={(e: any) => e.head ? <div key={e.head} className="flex h-[38px] items-end px-2 pb-1.5 text-xs font-semibold">{e.head}<span className="ml-2 font-normal text-muted-foreground">{e.count}</span></div> : (
        <button key={e.name} type="button" data-arpeggio={e.name} onClick={() => onPick(e.name)} onDoubleClick={() => { onPick(e.name); setTimeout(() => (document.querySelector("[data-listen]") as HTMLElement)?.click(), 60); }} className={cn("flex h-[38px] w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent", now === e.name && "bg-accent")}>
          <KeyboardMusic className={cn("size-4 shrink-0", never(e.name) ? "text-muted-foreground/50" : "text-rose-300")} /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{titleOf(e.name)}{markOf(ofOne.filter((o) => o.from === e.name), scope, changed?.has(e.name))}</span><span className="block truncate text-[10px] text-muted-foreground">{never(e.name) ? "The game never plays it" : whenOf(e.name) || e.name}</span></span>
        </button>)} />
    </div>
  );
}

/** Beside a name in the list: who has other notes than those of the disc. */
const markOf = (own: { stage: string }[], scope: string | null, changed?: boolean) => { const text = scope && own.some((o) => o.stage === scope) ? "its own here" : own.length ? (own.length > 1 ? `own in ${own.length} galaxies` : `own in ${ed.galaxyTitle(own[0].stage)}`) : changed ? "changed" : null; return text && <span className="ml-1.5 text-[10px] text-sky-300">{text}</span>; };

// What is chosen stays while other sections are open.
const memory = { over: null as string | null, music: true, chord: false };
let decoded: { id: string; data: any; job: Promise<any> } | null = null;
/** The music of a track, ready to be heard under an effect. */
async function musicUnder(music: any, id: string) { const f = await music.file(id); if (!f) return null; if (decoded?.id !== id || decoded.data !== f.data) decoded = { id, data: f.data, job: Promise.resolve().then(() => { const s = decodeAST(f.data); return { pcm: s.pcm.slice(0, 2), rate: s.rate }; }) }; return decoded.job; }
const chance = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const FROM = { last: "The note before it", chord: "A note of the chord", remembered: "The last note it was heard with", fixed: "Always the same note" } as const, UNIT = { chord: "chord notes", scale: "scale notes", semitone: "semitones", octave: "octaves" } as const;
const TONE = { [TONES.root]: "The root", [TONES.bass]: "The bass", [TONES.third]: "The third", [TONES.fifth]: "The fifth", [TONES.sixth]: "The sixth", [TONES.seventh]: "The seventh", [TONES.ninth]: "The ninth", [TONES.eleventh]: "The eleventh" } as Record<number, string>;
const toneText = (list: number[]) => list.map((m, i) => { const t = Object.entries(TONE).filter(([bit]) => +bit & m).map(([, n]) => n.replace("The ", "")).join(" or "); return i ? t : `The ${t}`; }).join(", or else the ");
const SPEEDS: [number, string][] = [[3, "Fast, as each music asks"], [2, "Four notes a beat"], [1, "Two notes a beat"], [0, "One note a beat"], [4, "Three notes a beat"], [6, "At once"]];

function Key({ value, onValue, label }: { value: number; onValue: (n: number) => void; label: string }) { return <div className="flex items-center gap-2"><NumberField integer value={value} min={0} max={127} step={1} onValue={onValue} aria-label={label} /><span className="w-8 shrink-0 text-xs text-muted-foreground">{noteName(value)}</span></div>; }

export function ArpeggioDetail({ a, s, base, scope, onScope, onSound }: { a: any; s: any; base: string; /** The galaxy to change it in, or null for all of them. */ scope: string | null; onScope: (stage: string | null) => void; /** Shows another sound of the game. */ onSound: (name: string) => void }) {
  const m = useMedia()!, music = m.music, version = ed.game.history.version, p = usePlayer(), ofOne = allOwn(ed.game) as { stage: string; from: string; to: string }[], other = a.isOwn(base), one = other ? null : scope, own1 = one ? inGalaxy(ed.game, one, base) as string | null : null, name = own1 || base, e = a.effect(name), id = `arpeggio:${base}:${one}`, known = ownOf(base)?.from || base, mine = p.id === id, root = React.useRef<HTMLDivElement>(null);
  // ---- Over which music, and at which moment of it
  const tracks = React.useMemo(() => (music.list() as any[]).filter((t) => a.hasChords(t.id)).map((t) => { const used = music.usersOf(t.id) as string[]; return { id: t.id, used, title: used.length ? `${ed.galaxyTitle(used[0])}${used.length > 1 ? ` +${used.length - 1}` : ""}, ${trackTitle(t.id)}` : trackTitle(t.id) }; }).sort((x, y) => +!!y.used.length - +!!x.used.length || x.title.localeCompare(y.title)), [a, music, version]);
  const stage = (one || ed.stage?.name) as string | undefined, own = stage ? (music.trackOf(stage, stage === ed.stage?.name ? ed.scenario : 1).id as string | null) : null, silent = !!own && !a.hasChords(own), here = one ? tracks.filter((t) => t.used.includes(one)) : [], choice = here.length ? here : tracks, [over, setOver] = React.useState(memory.over), [finding, setFinding] = React.useState(false), track = choice.find((t) => t.id === over)?.id || (own && !silent ? own : null) || here[0]?.id || tracks.find((t) => /GALAXY_0?1$/.test(t.id))?.id || tracks[0]?.id || null;
  const song = React.useMemo(() => a.harmonyOf(track) || plainSong(), [a, track, version]), [place, setPlace] = React.useState(0), moment = Math.min(place, song.moments.length - 1), at = song.moments[moment].time as number, [withMusic, setWithMusic] = React.useState(memory.music), hasAudio = !!music.streamOf(track)?.path; memory.over = over; memory.music = withMusic; const [chordOpen, setChordOpen] = React.useState(memory.chord); memory.chord = chordOpen;
  // ---- What it plays there. The notes it remembers go on from one time to the next.
  const [begun, setBegun] = React.useState<{ kept: Map<number, number>; seed: number }>({ kept: new Map(), seed: 1 }), after = React.useRef<Map<number, number> | null>(null), options = { ...song, at, random: chance(begun.seed) };
  const played = React.useMemo(() => playEffect(e || { code: [] }, { ...song, at, memory: new Map(begun.kept), random: chance(begun.seed) }), [e, song, at, begun]), climbs = !!e?.code && partsOf(e).some((c) => stepsOf(c.part).some((x) => x.note?.from === "remembered")), byChance = !!e?.code && partsOf(e).some((c) => stepsOf(c.part).some((x) => x.note?.random || (x.note?.mix && x.note.tones.length > 1)));
  const parts = e?.code ? partsOf(e).map((c) => ({ slot: c.args[0] as number, code: c.part as any[] })) : [], [slotNow, setSlot] = React.useState(0), part = parts.find((x) => x.slot === slotNow) || parts[0] || null, slot = part?.slot ?? 0, steps = part ? stepsOf(part.code).filter((x) => x.kind !== "other") : [], [step, setStepNow] = React.useState<number | null>(null), chosen = steps.find((x) => x.index === step) || null, order = chosen ? steps.indexOf(chosen) : -1;
  React.useEffect(() => { setSlot(0); setStepNow(null); setBegun({ kept: new Map(), seed: 1 }); after.current = null; }, [base, one]); React.useEffect(() => () => { if (player.id === id) player.stop(); }, [id]);
  const from = React.useRef(0), heardAt = chosen ? played.notes.find((n: any) => n.slot === slot && n.index === chosen.index) : null;
  const listen = async (again = false) => {
    if (!again && mine && p.playing) { player.stop(); return; }
    const start = { kept: after.current || begun.kept, seed: begun.seed + 1 }, left = new Map(start.kept), r = playEffect(e, { ...song, at, memory: left, random: chance(start.seed) }); setBegun(start); after.current = left; if (!r.notes.length) { toast("There are no notes to hear"); return; }
    try { const under = withMusic && hasAudio ? await musicUnder(music, track!) : null, first = Math.min(...r.notes.map((n: any) => n.time)); from.current = Math.max(0, under ? at - 0.8 : first - 0.05); const out = await renderEffect(e, r, s, { from: from.current, under: under && { ...under, volume: music.volumeOf(track) / 127 }, tail: under ? 0.8 : 0.05 }); player.open(id, titleOf(name), out.pcm, out.rate, null); player.play(); } catch (x) { ed.fail("The effect could not be played", x); }
  };
  // What is chosen from a list is heard at once.
  const [soon, setSoon] = React.useState(0), hear = () => setSoon((x) => x + 1); React.useEffect(() => { if (soon) void listen(true); }, [soon]);
  /** One note alone, while it is dragged. */
  const tap = (index: number, key: number) => { const n = played.notes.find((x: any) => x.slot === slot && x.index === index); if (n) void renderEffect(e, { notes: [{ ...n, key, time: 0, until: 0.2 }], end: 0.2 }, s).then((o) => oneShot(o.pcm, o.rate), () => {}); };
  // ---- Changes
  // For one galaxy, the first change gives it notes of its own.
  const run = (fn: (name: string) => void) => { if (!needMod()) return; try { changeIn(ed.game, a, one, base, fn); } catch (x: any) { toast(x?.message || String(x)); } }, change = (label: string, fn: (code: any[]) => any[], merge?: string) => run((to) => a.setNotes(to, slot, fn, label, merge && `${slot}:${merge}`));
  const drag = React.useRef<{ code: any[]; way: { by: number; key: number }[]; all: boolean; n: number } | null>(null), count = React.useRef(0), closest = (way: { by: number; key: number }[], key: number) => way.reduce((x, y) => { const d = Math.abs(y.key - key) - Math.abs(x.key - key); return d < 0 || (!d && Math.abs(y.by) < Math.abs(x.by)) ? y : x; }, way[0] || { by: 0, key });
  const reach = (index: number, all: boolean, code = part!.code) => reachOf(code === part!.code ? e : { ...e, code: e.code.map((c: any) => (c.op === OP.open && c.args[0] === slot ? { ...c, part: code } : c)) }, slot, index, all, { ...options, memory: begun.kept });
  const onDrag = (index: number, key: number, all: boolean, first: boolean) => { if (!needMod() || !part) return; if (first || !drag.current || drag.current.all !== all) { const code = first || !drag.current ? part.code : drag.current.code; drag.current = { code, all, way: reach(index, all, code), n: ++count.current }; } const d = drag.current, to = closest(d.way, key); if (!d.way.length) return; run((x) => a.setPart(x, slot, () => shiftNote(d.code, index, to.by, all), "Move a note", `${slot}:note:${d.n}`)); if (to.key !== heard.current) { heard.current = to.key; tap(index, to.key); } }, heard = React.useRef<number | null>(null);
  const loudN = React.useRef(0), onLoud = (index: number, v: number, first: boolean) => { if (first) loudN.current++; change("Loudness of a note", (code) => setVelocity(code, index, v), `loud:${loudN.current}`); };
  const nudge = (by: number, all: boolean) => { if (!chosen?.note || !part) return; const now = heardAt?.key, way = reach(chosen.index, all), next = way.filter((w) => now === undefined || (by > 0 ? w.key > now : w.key < now)).sort((x, y) => Math.abs(x.key - now!) - Math.abs(y.key - now!) || Math.abs(x.by) - Math.abs(y.by))[0]; if (!next) return; change("Move a note", (code) => shiftNote(code, chosen.index, next.by, all), `key:${chosen.index}`); tap(chosen.index, next.key); };
  const onPut = (index: number | null, key: number, gap: number) => {
    if (!part) return; const old = steps.find((x) => x.index === index); if (old?.kind === "note") { change("Take a note away", (code) => silence(code, old.index)); return; }
    let code = part.code, to = index; if (to === null) { to = (steps.at(-1)?.index ?? code.findIndex((c) => c.op === OP.end) - 1) + 1; const rests = Math.min(gap, MOST_STEPS - steps.length - 1); if (rests < 0) { toast(`A part has at most ${MOST_STEPS} steps`); return; } for (let i = 0; i < rests; i++) code = insertStep(code, to++, newRest()); code = insertStep(code, to, newRest()); }
    const first = !steps.some((x) => x.kind === "note" && x.index < to!), before = [...steps].reverse().find((x) => x.kind === "note" && x.index < to!), made = setStep(code, to, newNote(first ? { ...FRESH, from: "chord", tones: [TONES.root], by: 0, moves: false } : { ...FRESH, by: 0, moves: false }, before?.velocity || 110)), best = closest(reach(to, false, made), key); change("New note", () => shiftNote(made, to!, best.by)); setStepNow(to); tap(before?.index ?? to, best.key);
  };
  const add = (command: any, label: string) => { if (steps.length >= MOST_STEPS) { toast(`A part has at most ${MOST_STEPS} steps`); return; } const to = chosen ? chosen.index + 1 : (steps.at(-1)?.index ?? part!.code.findIndex((c) => c.op === OP.end) - 1) + 1; change(label, (code) => insertStep(code, to, command)); setStepNow(to); };
  const drop = () => { if (!chosen) return; if (chosen.kind === "note") change("Take a note away", (code) => silence(code, chosen.index)); else { change("Delete a rest", (code) => removeStep(code, chosen.index)); const next = steps[order + 1]; setStepNow(next ? next.index - 1 : steps[order - 1]?.index ?? null); } };
  React.useEffect(() => {
    const key = (k: KeyboardEvent) => {
      const t = k.target as HTMLElement; if (k.ctrlKey || k.metaKey || k.altKey || t.closest("input,textarea,[role=slider],[role=combobox],[role=listbox],[role=menu],[role=tab],[role=checkbox]") || (t !== document.body && !t.closest("[role=dialog]")?.contains(root.current) && !!t.closest("[role=dialog]"))) return;
      if (k.key === "ArrowLeft" || k.key === "ArrowRight") { k.preventDefault(); const n = steps[order < 0 ? 0 : Math.max(0, Math.min(steps.length - 1, order + (k.key === "ArrowLeft" ? -1 : 1)))]; if (n) { setStepNow(n.index); const h = played.notes.find((x: any) => x.slot === slot && x.index === n.index); if (h) tap(n.index, h.key); } }
      else if (k.key === "ArrowUp" || k.key === "ArrowDown") { k.preventDefault(); nudge(k.key === "ArrowUp" ? 1 : -1, k.shiftKey); } else if ((k.key === "Delete" || k.key === "Backspace") && chosen) { k.preventDefault(); drop(); }
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  });
  if (!e) return <Empty icon={KeyboardMusic} title="No effect chosen" />;
  if (!e.code) return <Empty icon={KeyboardMusic} title={titleOf(name)} text="This one is written in a way the editor does not read. It stays as it is." />;
  // ---- The part and the step
  const value = (op: number, usual: number) => (part && settingOf(part.code, op)?.[0]) ?? settingOf(e.code, op, true)?.[0] ?? usual, tool = part ? instrumentOf(part.code) : { bank: 0, program: 0 }, toolId = `${tool.bank}:${tool.program}`, table = s.table, toolTitle = (k: string) => INSTRUMENTS[k] || (k.startsWith("0:") ? `Instrument ${+k.slice(2) + 1}` : `Instrument ${k}`);
  const tools = [...new Set([...Object.keys(INSTRUMENTS).filter((k) => { const [b, n] = k.split(":"); return table.banks.get(+b)?.[+n]?.length; }), ...Object.keys(table.banks.get(0) || {}).filter((n) => table.banks.get(0)[n]?.length).map((n) => `0:${n}`), toolId])], waves = [...new Set((table.banks.get(tool.bank)?.[tool.program] || []).flatMap((z: any) => z.waves).map((w: any) => table.groups.get(w[0])?.get(w[1])).filter(Boolean))] as any[];
  const release = part ? releaseOf(table, { bank: tool.bank, program: tool.program, release: value(OP.release, 0) }) : 0, setting = (label: string, op: number, args: number[]) => change(label, (code) => withSetting(code, op, args), `set:${op}`), n = chosen?.note, put = (label: string, v: any, merge?: string) => change(label, (code) => setStep(code, chosen!.index, newNote({ ...n, ...v }, chosen!.velocity)), merge), reserve = ARPEGGIOS[known]?.[3], speed = a.paceOf(e) as number, tabs = !other && !never(base) && ed.game.id === "smg2";
  return (
    <div ref={root} className="flex h-full flex-col" data-arpeggio-page={name}>
      <PanelHead icon={KeyboardMusic} title={titleOf(name)} type={<span className="font-mono text-[11px]">{name}</span>}>
        {other ? <Button size="sm" variant="ghost" className="h-7 text-xs" data-delete-arpeggio onClick={() => { if (needMod()) removeFromGalaxy(ed.game, a, name); }}><Trash2 />Delete</Button> : !tabs && <Original a={a} name={name} />}
      </PanelHead>
      {tabs && <Places a={a} base={base} one={one} all={ofOne.filter((o) => o.from === base)} onPick={(x) => { setOver(null); setPlace(0); player.stop(); onScope(x); }}><Original a={a} name={name} /></Places>}
      <div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="mx-auto flex max-w-5xl flex-col gap-4">
        <p className="m-0 text-xs leading-relaxed text-muted-foreground">{arpeggioWhen(known, ed.game.id)} {never(base) ? "The game has it in its files but never plays it." : "Its notes follow the chord the music has at that moment."}{ed.game.id === "smg1" && !never(base) && " They are the same in every galaxy, but each music has its own chords."}{silent && stage && !never(name) && <> The music of {ed.galaxyTitle(stage)} has no chords: there {reserve ? <>the game plays <button type="button" className="cursor-pointer text-foreground underline-offset-2 hover:underline" onClick={() => onSound(reserve)}>an ordinary sound</button> instead.</> : "it is not heard."}{music.beside.can(own) && <> <button type="button" data-find-song disabled={finding} className="cursor-pointer text-foreground underline-offset-2 hover:underline disabled:cursor-default disabled:text-muted-foreground disabled:no-underline" onClick={() => { setFinding(true); void findSong(own!).catch(failed).then(() => setFinding(false)); }}>{finding ? "Listening to the music…" : "Find its chords"}</button></>}</>}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" data-listen onClick={() => void listen()}>{mine && p.playing ? <Square className="!size-3 fill-current" /> : <Headphones />}{mine && p.playing ? "Stop" : "Listen"}</Button>
          <span className="text-xs text-muted-foreground">over</span>{here.length === 1 ? <span className="text-xs" data-only-music>{trackTitle(track!)}</span> : <SelectBox value={track || ""} onChange={(x) => { setOver(x.target.value); setPlace(0); player.stop(); }} className="max-w-72" aria-label="Over which music">{choice.map((t) => <option key={t.id} value={t.id}>{here.length ? trackTitle(t.id) : t.title}</option>)}</SelectBox>}
          <div className="flex items-center"><Button size="icon" variant="ghost" className="size-8" aria-label="Chord before" title="Chord before" disabled={moment < 1} onClick={() => setPlace(moment - 1)}><ChevronLeft /></Button><SelectBox value={moment} onChange={(x) => setPlace(+x.target.value)} className="min-w-28" aria-label="Moment of the music">{song.moments.map((x: any, i: number) => <option key={i} value={i}>{`${clock(x.time)}  ${chordName(x.chord)}`}</option>)}</SelectBox><Button size="icon" variant="ghost" className="size-8" aria-label="Next chord" title="Next chord" disabled={moment >= song.moments.length - 1} onClick={() => setPlace(moment + 1)}><ChevronRight /></Button></div>
          <Hint title="Change the chord" text="For this music alone: this is how the same effect can sound different in one galaxy."><Button size="sm" variant={chordOpen ? "secondary" : "outline"} aria-expanded={chordOpen} data-chord onClick={() => setChordOpen(!chordOpen)}>Change the chord<ChevronDown /></Button></Hint>
          <label className="flex cursor-pointer items-center gap-2 text-xs"><Checkbox checked={withMusic && hasAudio} disabled={!hasAudio} onCheckedChange={(x) => setWithMusic(x === true)} aria-label="With the music" />With the music</label>
          {climbs && <Hint title="It climbs" text="It goes on from the note it was last heard with, so each time it is higher, until it starts again from below. Here too: listen more than once."><Button size="sm" variant="ghost" className="ml-auto text-xs" onClick={() => { after.current = null; setBegun({ kept: new Map(), seed: begun.seed }); }}><RotateCcw />Start over</Button></Hint>}
          {!climbs && byChance && <span className="ml-auto text-xs text-muted-foreground">Some of its notes are chosen by chance</span>}
        </div>
        {chordOpen && track && <ChordPanel a={a} music={music} track={track} title={trackTitle(track)} song={song} moment={moment} one={one} onChanged={hear} />}
        {part && <div className="flex flex-wrap items-center gap-1.5" data-patterns><span className="mr-1 text-xs text-muted-foreground">Ready patterns</span>{Object.entries(PATTERNS).map(([k, [title]]) => <Button key={k} size="sm" variant="outline" className="h-7 gap-1.5 px-2 text-xs" data-pattern={k} onClick={() => { const many = steps.filter((x) => x.kind === "note").length; change(`Pattern: ${title}`, (code) => fillPattern(code, k, many > 2 ? many : 12)); setStepNow(null); hear(); }}><Contour id={k} />{title as string}</Button>)}<Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { change("Take all the notes away", (code) => fillPattern(code, "up", 1)); setStepNow(null); }}>One note only</Button></div>}
        <div className="flex flex-wrap items-center gap-1.5">
          {parts.map((x, i) => <Button key={x.slot} size="sm" variant={x.slot === slot ? "secondary" : "ghost"} className="h-7 px-2.5 text-xs" data-part={x.slot} onClick={() => { setSlot(x.slot); setStepNow(null); }}>Part {i + 1}</Button>)}
          <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-7 px-2 text-xs" data-add-part disabled={parts.length >= MOST_PARTS}><Plus />Add a part<ChevronDown /></Button></DropdownMenuTrigger><DropdownMenuContent align="start">
            <DropdownMenuItem disabled={!part} onSelect={() => { run((to) => { setSlot(a.addPart(to, echoOf(part!.code, Math.max(1, Math.min(6, Math.floor(steps.length / 3) || 1))), "Echo of a part")); setStepNow(null); }); hear(); }}>Echo of this part: later and softer</DropdownMenuItem><DropdownMenuItem disabled={!part} onSelect={() => run((to) => { setSlot(a.addPart(to, part!.code, "Copy of a part")); setStepNow(null); })}>Copy of this part</DropdownMenuItem><DropdownMenuItem onSelect={() => run((to) => { setSlot(a.addPart(to, fillPattern([{ op: OP.instrument, args: [16] }, { op: OP.first, args: [60] }, { op: OP.end, args: [] }], "up", 4))); setStepNow(null); })}>New part with four notes</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          {part && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => run((to) => { a.removePart(to, slot); setSlot(0); setStepNow(null); })}><Trash2 />Delete part</Button>}
          {part && <div className="ml-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Hint title="Instrument" text="Of this part. The instruments are those of the game."><span>Instrument</span></Hint><SelectBox value={toolId} onChange={(x) => { const [b, k] = x.target.value.split(":").map(Number); change("Instrument", (code) => withInstrument(code, b, k)); hear(); }} className="h-7 max-w-52 text-foreground" aria-label="Instrument">{tools.map((k) => <option key={k} value={k}>{toolTitle(k)}</option>)}</SelectBox>
            <Hint title="Speed" text="How fast the notes follow each other. They always fall on the beat of the music. At once is for effects of one note, which then does not wait for the beat."><span className="ml-1">Speed</span></Hint><SelectBox value={speed} onChange={(x) => { run((to) => a.setPace(to, +x.target.value)); hear(); }} className="h-7 max-w-52 text-foreground" aria-label="Speed">{SPEEDS.filter(([k]) => k === speed || k !== 4 || ed.game.id === "smg1").map(([k, t]) => <option key={k} value={k} disabled={k === 6 && speed !== 6 && hasSteps(e)}>{t}</option>)}{!SPEEDS.some(([k]) => k === speed) && <option value={speed}>Very fast</option>}</SelectBox></div>}
        </div>
        {part ? <><Roll song={song} at={at} played={played} slot={slot} step={step} position={mine && p.playing ? p.position + from.current : null} onPick={setStepNow} onSlot={(x, i) => { setSlot(x); setStepNow(i); }} onDrag={onDrag} onDrop={() => { drag.current = null; heard.current = null; }} onPut={onPut} onLoud={onLoud} />
          <p className="m-0 -mt-2 text-[11px] leading-relaxed text-muted-foreground">Drag a note up or down: it goes through the notes of the chord, which are the lighter rows. With Shift the ones after it go along. Double click to put a note or to take one away, and drag the bars below for the loudness. Keys: arrows, Delete, Space.</p></> : <Empty icon={KeyboardMusic} title="No notes" text="Add a part to give it some." />}
        {part && <div className="grid gap-x-10 gap-y-6 lg:grid-cols-3">
          <div data-step-panel><SectionTitle>{chosen ? `${chosen.kind === "note" ? "Note" : "Rest"}, step ${order + 1} of ${steps.length}` : "Step"}</SectionTitle>
            {!chosen && <p className="m-0 text-xs leading-relaxed text-muted-foreground">Click a note to change where it comes from.</p>}
            {n && <><Row label="Heard here as"><span className="text-xs">{heardAt ? noteName(heardAt.key) : "Not heard: the chord does not have it"}</span></Row>
              <Row label="Starts from" text="What the game takes first. A note that starts from the one before it goes up and down with it."><SelectBox value={n.from} onChange={(x) => put("Where a note starts", { from: x.target.value, tones: x.target.value === "chord" ? (n.tones.length ? n.tones : [TONES.root]) : [], key: heardAt?.key ?? 60, slot: value(OP.remember, 0), moves: x.target.value === "last" || (x.target.value === "remembered") ? true : false, by: x.target.value === "remembered" ? 1 : x.target.value === "last" ? n.by || 1 : 0 })} className="w-full" aria-label="Starts from">{Object.entries(FROM).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</SelectBox></Row>
              {n.from === "chord" && <Row label="Which one"><SelectBox value={JSON.stringify(n.tones)} onChange={(x) => put("Note of the chord", { tones: JSON.parse(x.target.value) })} className="w-full" aria-label="Which note of the chord">{Object.entries(TONE).sort((x, y) => (+x[0] === 2 ? -1 : +y[0] === 2 ? 1 : 0)).map(([k, t]) => <option key={k} value={`[${k}]`}>{t}</option>)}{(n.tones.length !== 1 || !TONE[n.tones[0]]) && <option value={JSON.stringify(n.tones)}>{toneText(n.tones)}{n.mix ? ", by chance" : ""}</option>}</SelectBox></Row>}
              {n.from === "fixed" && <Row label="Note" text="It is the same in every galaxy, whatever the music does."><Key value={n.key} onValue={(v) => put("Fixed note", { key: v }, `fixed:${chosen!.index}`)} label="Fixed note" /></Row>}
              <Row label="Then goes by" text="How far from there. Below zero it goes down."><div className="flex gap-1.5"><div className="w-16 shrink-0"><NumberField integer value={n.by} min={n.random ? 0 : -24} max={24} step={1} onValue={(v) => put("Step of a note", { by: v, moves: v !== 0 || n.from !== "fixed" }, `by:${chosen!.index}`)} aria-label="Goes by" /></div><SelectBox value={n.unit} onChange={(x) => put("Step of a note", { unit: x.target.value })} className="min-w-0 flex-1" aria-label="Kind of step">{Object.entries(UNIT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</SelectBox></div></Row>
              <Row label="Up or down by chance"><Checkbox checked={n.random} onCheckedChange={(x) => put("Up or down by chance", { random: x === true, by: Math.abs(n.by), moves: true })} aria-label="Up or down by chance" /></Row>
              <Row label="Loudness" text="From 1 to 127."><NumberField integer value={chosen!.velocity} min={1} max={127} step={1} onValue={(v) => change("Loudness of a note", (code) => setVelocity(code, chosen!.index, v), `loudness:${chosen!.index}`)} aria-label="Loudness of the note" /></Row></>}
            {chosen?.kind === "note" && !n && <p className="m-0 text-xs leading-relaxed text-muted-foreground">This note is told in a way the editor does not show. It stays as it is.</p>}
            <div className="mt-2 flex flex-wrap gap-1.5"><Button size="sm" variant="outline" className="h-7 px-2 text-xs" data-add-note onClick={() => add(newNote(steps.length ? FRESH : { ...FRESH, from: "chord", tones: [TONES.root], by: 0, moves: false }, chosen?.velocity || 110), "New note")}><Plus />Note</Button><Button size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => add(newRest(), "New rest")}><Plus />Rest</Button>{chosen && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => { const next = steps[order + 1]; change("Delete a step", (code) => removeStep(chosen.kind === "note" ? silence(code, chosen.index) : code, chosen.index)); setStepNow(next ? next.index - 1 : steps[order - 1]?.index ?? null); }}><Trash2 />Delete the step</Button>}</div>
          </div>
          <div><SectionTitle>This part</SectionTitle>
            <Row label="First note above" text="The first note is moved by octaves until it is at this one, or in the octave over it."><Key value={value(OP.first, 60)} onValue={(v) => setting("First note", OP.first, [v])} label="First note above" /></Row>
            <Row label="Lowest note" text="Notes under it are played an octave higher."><Key value={value(OP.lowest, 0)} onValue={(v) => setting("Lowest note", OP.lowest, [v])} label="Lowest note" /></Row>
            <Row label="Highest note" text="Notes over it are played an octave lower. At least an octave above the lowest one."><Key value={value(OP.highest, 120)} onValue={(v) => setting("Highest note", OP.highest, [v])} label="Highest note" /></Row>
            <Row label="Fades in (seconds)" text="How long each note goes on after its time is over."><NumberField value={+release.toFixed(2)} min={0.01} max={10} step={0.05} onValue={(v) => setting("Fade of the notes", OP.release, [Math.max(1, Math.min(0x3fff, Math.round(v * 600)))])} aria-label="Fades in" /></Row>
          </div>
          <div><SectionTitle>The whole effect</SectionTitle>
            <Row label="Volume" text="From 0 to 127."><NumberField integer value={e.volume} min={0} max={127} step={1} onValue={(v) => run((to) => a.set(to, { volume: v }, "Volume", "volume"))} aria-label="Volume of the effect" /></Row>
            <Row label="Echo" text="From 0 to 127. The game adds it: it is not heard here."><NumberField integer value={e.echo} min={0} max={127} step={1} onValue={(v) => run((to) => a.set(to, { echo: v }, "Echo", "echo"))} aria-label="Echo of the effect" /></Row>
          </div>
        </div>}
        {part && waves.length > 0 && <Waves key={toolId} s={s} waves={waves} title={toolTitle(toolId)} />}
      </div></div>
    </div>
  );
}
/** The shape of a ready pattern. */
function Contour({ id }: { id: string }) { const n = 8, list = [0]; for (let i = 1; i < n; i++) list.push(list[i - 1] + (PATTERNS as any)[id][1](i, n)); const low = Math.min(...list), size = Math.max(...list) - low; return <svg viewBox="0 0 32 14" className="!h-3.5 !w-8 shrink-0" aria-hidden>{list.map((y, i) => <rect key={i} x={i * 4} y={12 - (y - low) * 12 / size} width={3} height={2} rx={0.5} className="fill-rose-400" />)}</svg>; }
function Original({ a, name }: { a: any; name: string }) { const changed = useJob(() => a.changed(), [a, ed.game.history.version]).value as Set<string> | null; return changed?.has(name) && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void a.original(name).then(() => toast.success("The original effect is back"), (x: any) => ed.fail("The original could not be put back", x))}><RotateCcw />Original</Button>; }
/** The recordings an instrument is made of. */
function Waves({ s, waves, title }: { s: any; waves: any[]; title: string }) {
  const [shown, setShown] = React.useState(false), [open, setOpen] = React.useState(-1);
  return <div><button type="button" aria-expanded={shown} onClick={() => setShown(!shown)} className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold">{shown ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}Recordings of the instrument<span className="font-normal text-muted-foreground">{waves.length}</span></button>
    {shown && <div className="mt-2 flex flex-col gap-2"><p className="m-0 text-xs leading-relaxed text-muted-foreground">Replace them to give the effect another sound. The game plays each one higher or lower for the notes around it, and uses them wherever this instrument is heard{waves.some((w) => w.names.length) ? `: ${[...new Set(waves.flatMap((w) => w.names.map((x: any) => effectTitle(x.name))))].slice(0, 6).join(", ")}` : ""}.</p>{waves.map((w, i) => <Recording key={`${w.file.name}/${w.index}`} s={s} wave={w} title={`${title}, ${noteName(w.key)}`} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} />)}</div>}</div>;
}

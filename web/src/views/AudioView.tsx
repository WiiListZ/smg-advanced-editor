// The music and the sounds of the game: listen, see where they are used, change them.
import * as React from "react";
import { AudioLines, Boxes, Ear, FileAudio, FileDown, Gamepad2, KeyboardMusic, Layers, Music2, Pause, Play, Plus, RotateCcw, Search, Square, Table2, Trash2, Volume2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { Empty, Hint, PanelHead, Row, SectionTitle, useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { openGalaxy } from "@/app/windows";
import { useActivityNote } from "@/app/discord-activity";
import { MusicMenu, deleteTrack, needMod, newTrack, replaceAudio, restoreAudio, trackNote, useMedia } from "@/app/media";
import { NumberField } from "@/app/number-field";
import { clock, player, usePlayer } from "@/app/player";
import { VirtualRows } from "@/app/virtual-rows";
import { ArpeggioDetail, ArpeggioList, scopeOf, useArpeggios } from "@/views/audio/Arpeggios";
import { ObjectList, ObjectSounds, useObjectSounds } from "@/views/audio/ObjectSounds";
import { dropped, fileName, Recording, saveFile } from "@/views/audio/Recording";
import { SpeakerDetail, SpeakerList, useSpeaker } from "@/views/audio/Speaker";
import { EffectList, useSounds, waveName } from "@/views/audio/sounds";
import { Wave } from "@/views/MediaDialogs";
import { ownOf } from "../../js/core/galaxy-arpeggios.js";
import { trackTitle } from "../../js/core/music.js";
import { decodeAST, setLoop } from "../../js/formats/ast.js";
import { forAudio } from "../../js/core/songs.js";
import { aboutAudio, editSong, failed, findSong, songText } from "@/app/songs";
import { effectTitle } from "../../js/formats/sounds.js";
import { buildWAV } from "../../js/formats/wav.js";

// What is chosen stays while other sections are open.
const memory = { tab: "music", track: null as string | null, effect: null as string | null, object: null as string | null, remote: null as string | null, arpeggio: "ME_MAGIC_L", scope: undefined as string | null | undefined, category: "", q: "" };

function Transport({ id, title, pcm, rate, loop, onLoop, children }: { id: string; title: string; pcm: Int16Array[]; rate: number; loop: [number, number] | null; onLoop?: (l: [number, number] | null) => void; children?: React.ReactNode }) {
  const p = usePlayer(), mine = p.id === id, open = () => { if (!mine) player.open(id, title, pcm, rate, loop); };
  React.useEffect(() => { if (player.id === id && JSON.stringify(player.loop) !== JSON.stringify(loop)) player.setLoop(loop); }, [loop?.[0], loop?.[1]]);
  const shown = mine && p.layers > 1 ? pcm.slice(p.layer * 2, p.layer * 2 + 2) : pcm, layers = Math.floor(pcm.length / 2);
  return (
    <div className="flex flex-col gap-3">
      <Wave pcm={shown} rate={rate} loop={loop} onLoop={onLoop} position={mine ? p.position : 0} height={128} onSeek={(t) => { open(); player.seek(t); }} />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" data-play onClick={() => { if (mine) player.toggle(); else { open(); player.play(); } }}>{mine && p.playing ? <Pause /> : <Play />}{mine && p.playing ? "Pause" : "Play"}</Button>
        <Button size="icon" variant="ghost" className="size-8" aria-label="Stop" title="Stop" disabled={!mine} onClick={() => player.stop()}><Square /></Button>
        <span className="w-24 text-xs tabular-nums text-muted-foreground">{clock(mine ? p.position : 0)} / {clock(pcm[0].length / rate)}</span>
        {loop && <Hint title="Hear the join" text="Plays the last three seconds before it goes back, to check that the repeat is smooth."><Button size="sm" variant="outline" onClick={() => { open(); player.play(Math.max(0, loop[1] / rate - 3)); }}>Hear the join</Button></Hint>}
        {layers > 1 && <Hint wrap title="Layers" text={`This track is made of several recordings that play together. The game turns them up and down${ed.game.id === "smg2" ? ", for instance when Mario rides Yoshi" : " while Mario plays"}.`}><span className="flex items-center gap-1.5 text-xs"><Layers className="size-3.5 text-muted-foreground" />{Array.from({ length: layers }, (_, i) => <Button key={i} size="sm" variant={(mine ? p.layer : 0) === i ? "secondary" : "ghost"} className="h-7 px-2 text-xs" onClick={() => { open(); player.setLayer(i); }}>Layer {i + 1}</Button>)}</span></Hint>}
        <span className="ml-auto flex w-32 items-center gap-2" title="Volume of the editor"><Volume2 className="size-3.5 shrink-0 text-muted-foreground" /><Slider value={[p.volume]} min={0} max={1} step={0.01} onValueChange={([v]) => player.setVolume(v)} aria-label="Volume of the editor" /></span>
      </div>
      {children}
    </div>
  );
}
function RepeatRows({ loop, length, rate, onLoop }: { loop: [number, number] | null; length: number; rate: number; onLoop: (l: [number, number] | null) => void }) {
  return <>
    <Row label="Repeats" text="When it reaches the end of the blue part it goes back to its start. Drag the edges of the blue part, or type the seconds. What comes after it is left out when you save."><Checkbox checked={!!loop} onCheckedChange={(x) => onLoop(x === true ? [0, length] : null)} aria-label="Repeats" /></Row>
    {loop && <><Row label="Repeat from (seconds)"><NumberField value={loop[0] / rate} min={0} max={loop[1] / rate - 0.05} step={0.01} onValue={(s) => onLoop([Math.round(s * rate), loop[1]])} aria-label="Repeat from" /></Row><Row label="Repeat to (seconds)"><NumberField value={loop[1] / rate} min={loop[0] / rate + 0.05} max={length / rate} step={0.01} onValue={(s) => onLoop([loop[0], Math.round(s * rate)])} aria-label="Repeat to" /></Row></>}
  </>;
}

// ---- Music
const GROUPS: [string, (n: string) => boolean][] = [["Your own", (n) => /^(MBGM|STM)_OWN_/.test(n)], ["Galaxies", (n) => /GALAXY|SLIDER|GLIDER|TOMB/.test(n) && !/INTER|COMPLETE/.test(n)], ["Bosses", (n) => /BOSS|KOOPA/.test(n)], ["Maps and home", (n) => /WORLDMAP|SHIP|ASTRO|LIBRARY|TITLE|FILE_SELECT/.test(n)], ["Story", (n) => /PROLO|EPILOGUE|ENDING|STAFF|_EV_/.test(n)], ["Events and short tunes", () => true]];
function TrackList({ now, onPick }: { now: string | null; onPick: (id: string) => void }) {
  const m = useMedia(), [q, setQ] = React.useState(""), all = React.useMemo(() => (m?.music?.list() || []).map((t: any) => { const used = m!.music.usersOf(t.id).length > 0, note = trackNote(m, t.id); return { ...t, title: used ? note : trackTitle(t.id), note: used ? trackTitle(t.id) : note }; }), [m, ed.game.history.version]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), found = all.filter((t: any) => words.every((w) => `${t.title} ${t.note} ${t.id} ${t.stream?.file || ""}`.toLowerCase().includes(w)));
  const rows = React.useMemo(() => { const out: any[] = [], left = new Set(found); for (const [name, test] of GROUPS) { const mine = [...left].filter((t: any) => test(t.id)); if (!mine.length) continue; mine.forEach((t) => left.delete(t)); out.push({ head: name, count: mine.length }, ...mine); } return out; }, [all, q]);
  return (
    <div className="flex h-full flex-col">
      <div className="m-2 mb-1 flex gap-1.5"><div className="relative flex-1"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a track or a galaxy" className="h-8 pl-8 text-xs" aria-label="Find a track" /></div>{m?.music?.canChoose && <Hint title="New track" text="Adds your own audio file to the music of the game, after its tracks. Then any galaxy or star can play it."><Button size="icon" variant="outline" className="size-8 shrink-0" aria-label="New track" data-add-track onClick={() => void newTrack(null).then((id) => id && onPick(id))}><Plus /></Button></Hint>}</div>
      {!m ? <p className="p-3 text-xs text-muted-foreground">Reading the music…</p> : <VirtualRows items={rows} rowHeight={38} resetKey={q} row={(t: any, i) => t.head ? <div key={t.head} className="flex h-[38px] items-end px-2 pb-1.5 text-xs font-semibold">{t.head}<span className="ml-2 font-normal text-muted-foreground">{t.count}</span></div> : (
        <button key={t.id} type="button" data-track={t.id} onClick={() => onPick(t.id)} onDoubleClick={() => { onPick(t.id); setTimeout(() => (document.querySelector("[data-play]") as HTMLElement)?.click(), 60); }} className={cn("flex h-[38px] w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent", now === t.id && "bg-accent")}>
          <Music2 className={cn("size-4 shrink-0", t.stream?.path ? "text-violet-300" : "text-muted-foreground/50")} /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{t.title}{m.music.isReplaced(t.id) && !m.music.isOwn(t.id) && <span className="ml-1.5 text-[10px] text-sky-300">changed</span>}</span><span className="block truncate text-[10px] text-muted-foreground">{t.note}</span></span>
        </button>)} />}
    </div>
  );
}
/** The beat and the chords that musical effects follow in a track. */
function SongBlock({ id, music, replaced }: { id: string; music: any; replaced: boolean }) {
  const version = ed.game.history.version, song = React.useMemo(() => music.beside.read(id), [id, music, version]), own = music.beside.isOwn(id), [busy, setBusy] = React.useState(false); if (!music.beside.can(id)) return null;
  return <div className="mt-5" data-song={own ? "own" : song ? "disc" : "none"}><SectionTitle>Beat and chords</SectionTitle>
    <p className="m-0 text-xs leading-relaxed text-muted-foreground">{!song ? "None: over this track the notes of Launch Stars and the other musical effects are ordinary sounds." : replaced && !own ? `${songText(song)}. They are those of the music of the disc, not of your audio.` : `${songText(song)}. Musical effects, like the notes of a Launch Star, follow them.`}</p>
    <div className="mt-2 flex gap-1.5">{song && <Button size="sm" variant="secondary" data-edit-song onClick={() => editSong(id)}><AudioLines />Edit…</Button>}{(!song || replaced || own) && <Button size="sm" variant={song ? "ghost" : "secondary"} disabled={busy} data-find-song onClick={() => { setBusy(true); void findSong(id).catch(failed).then(() => setBusy(false)); }}><Ear />{busy ? "Listening to the music…" : song ? "Find them again" : "Find them"}</Button>}</div>
  </div>;
}
function TrackDetail({ id }: { id: string }) {
  const m = useMedia()!, music = m.music, stream = music.streamOf(id), version = ed.game.history.version, users: string[] = music.usersOf(id), key = `track:${stream?.name || id}`, p = usePlayer();
  const job = useJob(async () => { const f = await music.file(id); if (!f) return null; const s = decodeAST(f.data); return { ...s, file: f }; }, [id, stream?.path]), a = job.value;
  // The samples are read again only when the audio itself changed, not its loop.
  const [live, setLive] = React.useState<any>(null); React.useEffect(() => { if (!a) { setLive(null); return; } const s = a.file.data === a.data ? a : decodeAST(a.file.data); if (live && live.pcm[0].length !== s.pcm[0].length && player.id === key) player.stop(); setLive({ ...s, file: a.file }); }, [a, version]);
  const s = live, loop: [number, number] | null = s?.loop ? [s.loopStart, s.loopEnd] : null, edit = (l: [number, number] | null) => {
    if (!needMod()) return; const song = music.beside.isOwn(id) ? forAudio(music.beside.read(id), aboutAudio({ pcm: s.pcm, rate: s.rate, loop: l })) : null;
    ed.game.history.join(() => { if (song) music.beside.write(id, song); ed.edit("Repeat of the music", [s.file], () => { s.file.data = setLoop(s.file.data, !!l, l?.[0] || 0, l?.[1] || 0); }, `loop:${id}`); });
  };
  React.useEffect(() => { dropped.audio = stream?.path ? (data) => { if (needMod()) void dialogs.open("audioImport", { data, track: id }); } : null; return () => { dropped.audio = null; }; }, [id]);
  const volume = (v: number) => { if (needMod()) music.setVolume(id, v); };
  const replaced = music.isReplaced(id);
  return (
    <div className="flex h-full flex-col">
      <PanelHead icon={Music2} title={trackTitle(id)} type={stream?.file.split("/").pop()}>
        <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!stream?.path} onClick={() => void replaceAudio(id)}><FileAudio />Replace…</Button>
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!s}><FileDown />Save as…</Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => void saveFile(fileName(trackTitle(id)), "wav", "WAV audio", buildWAV({ pcm: s.pcm, rate: s.rate, loop }))}>WAV, for other programs</DropdownMenuItem><DropdownMenuItem onSelect={() => void saveFile(stream.file.split("/").pop().replace(/\.ast$/i, ""), "ast", "Music of the game", s.file.build())}>AST, as the game keeps it</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        {music.isOwn(id) ? <Button size="sm" variant="ghost" className="h-7 text-xs" data-delete-track onClick={() => void deleteTrack(id)}><Trash2 />Delete…</Button> : <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!replaced} onClick={() => void restoreAudio(id)}><RotateCcw />Original</Button>}
      </PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="mx-auto flex max-w-4xl flex-col gap-6">
        {!stream?.path ? <Empty icon={Music2} title="Played note by note" text="This track has no audio file: the game plays it with its own instruments, so it can be chosen for a galaxy but not replaced with a file." /> : job.error ? <p className="text-xs text-red-400">{job.error}</p> : !s ? <p className="py-16 text-center text-xs text-muted-foreground">Reading the audio…</p> : <>
          <Transport id={key} title={trackTitle(id)} pcm={s.pcm} rate={s.rate} loop={loop} onLoop={edit} />
          <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
            <div><SectionTitle>Playback</SectionTitle><RepeatRows loop={loop} length={s.pcm[0].length} rate={s.rate} onLoop={edit} /><Row label="Volume in the game" text="How loud the game plays this track, from 0 to 127. Most tracks are between 70 and 110."><NumberField integer value={music.volumeOf(id)} min={0} max={127} step={1} onValue={volume} aria-label="Volume in the game" /></Row><Row label="File"><span className="text-xs">{s.rate} Hz, {s.channels} channels, {(s.file.data.length / 1048576).toFixed(1)} MB</span></Row><SongBlock id={id} music={music} replaced={replaced} /></div>
            <div><SectionTitle action={ed.game.id === "smg2" ? <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => ed.openTable("AudioRes/Info/StageBgmInfo.arc", "ScenarioBgmInfo.bcsv")}><Table2 />Table</Button> : undefined}>Where it plays</SectionTitle>
              {users.length ? <div className="flex flex-col gap-1.5">{users.slice(0, 12).map((n) => <div key={n} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-2"><button type="button" onClick={() => void openGalaxy(n)} className="cursor-pointer truncate text-left text-xs hover:underline" title="Open it">{ed.galaxyTitle(n)}</button><MusicMenu name={n} /></div>)}{users.length > 12 && <p className="m-0 text-xs text-muted-foreground">and {users.length - 12} more</p>}</div> : <p className="m-0 text-xs leading-relaxed text-muted-foreground">{music.isOwn(id) ? "No galaxy plays it yet. Choose it in the settings of a galaxy, under Music." : "No galaxy has it in its table. The game may start it by itself, for instance in a cutscene or when something happens."}</p>}</div>
          </div></>}
      </div></div>
    </div>
  );
}

// ---- Sound effects
function EffectDetail({ s, name }: { s: any; name: string }) {
  const [open, setOpen] = React.useState(0), effect = name.startsWith("@") ? null : s.effects.find((e: any) => e.name === name), waves = effect ? effect.waves : s.others.filter((w: any) => `@${w.file.name}/${w.index}` === name), title = effect ? effectTitle(name) : waves[0] ? waveName(waves[0]) : name;
  React.useEffect(() => setOpen(0), [name]);
  return (
    <div className="flex h-full flex-col">
      <PanelHead icon={Volume2} title={title} type={effect?.category}>{effect && <Hint title="Use it" text={`Copies the name, for the sound columns of the tables${ed.game.id === "smg2" ? ", sound objects and Syati code" : " and sound objects"}.`}><Button size="sm" variant="ghost" className="h-7 font-mono text-[11px]" onClick={() => { void navigator.clipboard.writeText(name); toast.success("Name copied"); }}>{name}</Button></Hint>}</PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto p-4"><div className="mx-auto flex max-w-3xl flex-col gap-2">
        {waves.length > 1 && <p className="m-0 mb-1 text-xs leading-relaxed text-muted-foreground">The game chooses among these recordings, or plays them together. It may also change their pitch.</p>}
        {effect && <div className="mb-2 max-w-md"><Row label="Volume" text="How loud the game plays it wherever it is used, from 0 to 127."><NumberField integer value={effect.volume} min={0} max={127} step={1} onValue={(v) => { if (needMod()) s.setVolume(name, v); }} aria-label="Volume of the sound" /></Row></div>}
        {effect && s.partial(name) && <p className="m-0 mb-1 text-xs leading-relaxed text-muted-foreground">The game has its recording only in some galaxies: given to an object elsewhere, it stays silent.</p>}
        {waves.map((w: any, i: number) => <Recording key={`${w.file.name}/${w.index}`} s={s} wave={w} title={title} open={open === i} onOpen={() => setOpen(open === i ? -1 : i)} />)}
      </div></div>
    </div>
  );
}

const TABS = [["music", "Music", Music2, "text-violet-300"], ["effects", "Sounds", Volume2, "text-amber-300"], ["objects", "Objects", Boxes, "text-sky-300"], ["arpeggios", "Musical effects", KeyboardMusic, "text-rose-300"], ["remote", "Wii Remote", Gamepad2, "text-emerald-300"]] as const;
export function AudioView() {
  useEditor(); const m = useMedia(), p = usePlayer(), sfx = useSounds(), [tab, setTab] = React.useState(memory.tab), [track, setTrack] = React.useState(memory.track), [effect, setEffect] = React.useState(memory.effect), [object, setObject] = React.useState(memory.object), [remote, setRemote] = React.useState(memory.remote), [arpeggio, setArpeggio] = React.useState(memory.arpeggio), [place, setPlace] = React.useState(memory.scope), scope = scopeOf(place), os = useObjectSounds(), spk = useSpeaker(), arp = useArpeggios(); memory.arpeggio = arpeggio; memory.scope = place; memory.remote = remote; memory.tab = tab; memory.track = track; memory.effect = effect; memory.object = object;
  // Coming from a file: the track or the sound it belongs to is chosen.
  const target = ed.audioTarget; React.useEffect(() => {
    if (!target) return; if (/^ME_/.test(target)) { const one = ownOf(target); ed.audioTarget = null; setTab("arpeggios"); setArpeggio(one?.from || target); setPlace(one?.stage); return; } const file = target.split("/").pop()!, low = target.toLowerCase(), music = !/\.aw$/i.test(file);
    if (music ? !m : !sfx.value && !sfx.error) { setTab(music ? "music" : "effects"); return; } ed.audioTarget = null;
    if (music) { const all = m!.music.list(), t = all.filter((x: any) => x.stream?.path?.toLowerCase() === low), one = t.find((x: any) => m!.music.usersOf(x.id).length) || t[0]; setTab("music"); if (one) setTrack(one.id); else if (/\.ast$/i.test(file)) toast(`${file} is not a track of the game`, { description: "Nothing in its sound table names this file, so the game never plays it." }); return; }
    const all = sfx.value as any, of = (w: any) => w.file.name.toLowerCase() === file.toLowerCase(), e = all?.effects.find((x: any) => x.waves.some(of)), w = e ? null : all?.others.find(of); setTab("effects"); if (e) setEffect(e.name); else if (w) setEffect(`@${w.file.name}/${w.index}`);
  }, [target, m, sfx.value, sfx.error]);
  useActivityNote(p.playing && p.title ? `Listening to ${p.title}` : null);
  const list: any[] = m?.music?.list() || [], now = track && list.some((t) => t.id === track) ? track : (list.find((t) => t.stream?.path && m!.music.usersOf(t.id).length) || list.find((t) => t.stream?.path))?.id || null, s = sfx.value as any, chosen = effect && s && (effect.startsWith("@") || s.effects.some((e: any) => e.name === effect)) ? effect : s?.effects.find((e: any) => e.waves.length)?.name;
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code !== "Space" || tab === "objects" || (e.target as HTMLElement).closest("input,textarea,button,[role=slider],[role=dialog]")) return; e.preventDefault(); (document.querySelector(tab === "music" ? "[data-play]" : "[data-listen]") as HTMLElement)?.click(); };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [tab]);
  React.useEffect(() => () => player.stop(), []); const thing = object || "Kuribo", near = remote && (spk.value as any)?.table.some((r: any) => r.name === remote) ? remote : (spk.value as any)?.table[0]?.name || null;
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="audio-list">
      <ResizablePanel defaultSize={24} minSize={16} maxSize={42}><div className="flex h-full flex-col"><Tabs value={tab} onValueChange={setTab} className="m-2 mb-0"><TabsList className="flex h-auto w-full">{TABS.map(([id, label, Icon, color]) => <TabsTrigger key={id} value={id} data-audio-tab={id} title={label} className="min-w-0 flex-auto flex-col gap-0.5 px-1.5 py-1 text-[11px]"><Icon className={cn("size-4 shrink-0", color)} /><span className="max-w-full truncate">{label}</span></TabsTrigger>)}</TabsList></Tabs><div className="min-h-0 flex-1">{tab === "music" ? <TrackList now={now} onPick={setTrack} /> : tab === "remote" ? (spk.value ? <SpeakerList s={spk.value} now={near} onPick={setRemote} /> : <p className="p-3 text-xs text-muted-foreground">{spk.error || "Reading the sounds…"}</p>) : tab === "arpeggios" ? (arp.value ? <ArpeggioList a={arp.value} now={arpeggio} scope={scope} onPick={setArpeggio} /> : <p className="p-3 text-xs text-muted-foreground">{arp.error || "Reading the musical effects…"}</p>) : tab === "objects" ? (os.value ? <ObjectList os={os.value} now={thing} onPick={setObject} /> : <p className="p-3 text-xs text-muted-foreground">{os.error || "Reading the sounds…"}</p>) : s ? <EffectList s={s} now={chosen} memory={memory} onPick={setEffect} onChoose={() => setTimeout(() => (document.querySelector("[data-listen]") as HTMLElement)?.click(), 60)} /> : <p className="p-3 text-xs text-muted-foreground">{sfx.error || "Reading the sounds…"}</p>}</div></div></ResizablePanel><ResizableHandle />
      <ResizablePanel>{tab === "music" ? (now ? <TrackDetail key={now} id={now} /> : <Empty icon={X} title={m ? "No music found" : "Reading the music…"} />) : tab === "arpeggios" ? (arp.value && s ? <ArpeggioDetail a={arp.value} s={s} base={arpeggio} scope={scope} onScope={setPlace} onSound={(n) => { setTab("effects"); setEffect(n); }} /> : null) : tab === "objects" ? <ObjectSounds name={thing} /> : tab === "remote" ? (spk.value && near ? <SpeakerDetail key={near} s={spk.value} name={near} /> : null) : s && chosen ? <EffectDetail s={s} name={chosen} /> : null}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

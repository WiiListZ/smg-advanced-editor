// The movies of Galaxy 1: those of the game and those made here, each with its time line.
import * as React from "react";
import { Captions, Clapperboard, FileVideo, Film, ImageDown, Loader2, MapPinPlus, MoreHorizontal, Music, Pause, Play, Plus, Redo2, RotateCcw, Save, Scissors, SkipBack, Square, Trash2, Type, Undo2, Video, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Empty, Hint, SectionTitle, sizeText, useJob } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor } from "@/app/editor";
import { useMedia } from "@/app/media";
import { paint, squareOf } from "@/app/movie";
import { canAdd, listMovies, movies, useMovies, type Listed } from "@/app/movie-edit";
import { putInGalaxy } from "@/app/movie-place";
import { clock, usePlayer } from "@/app/player";
import { trackTitle } from "../../../js/core/music.js";
import { Details } from "./Details";
import { Timeline } from "./Timeline";

const time = (s: number) => `${clock(s)}.${Math.floor((s % 1) * 10)}`;
export async function newMovie() { const v = await dialogs.form({ title: "New movie", fields: [{ key: "name", label: "Name", type: "text", value: "" }], confirmLabel: "Create" }), name = v?.name.trim(); if (!v) return false; return movies.create((name || "My movie").slice(0, 40)); }

/** The picture at the line, or while it plays. Frames that would come too late are left out. */
function Picture() {
  const m = useMovies(); usePlayer(); const canvas = React.useRef<HTMLCanvasElement>(null), busy = React.useRef(false), want = React.useRef(""), at = m.at, sign = `${m.path}|${at}|${m.version}`, sub = m.cut.subtitles.find((s) => at >= s.at && at < s.at + s.frames), square = squareOf(m.cut, 960), box = React.useRef<HTMLDivElement>(null), [room, setRoom] = React.useState([960, 540]), wide = Math.min(room[0], room[1] * square.width / square.height), size = { width: wide, height: wide * square.height / square.width };
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const see = () => setRoom([el.clientWidth, el.clientHeight]), o = new ResizeObserver(see); o.observe(el); see(); return () => o.disconnect(); }, []);
  React.useEffect(() => { want.current = sign; if (busy.current) return; busy.current = true; void (async () => { try { for (let shown = ""; shown !== want.current;) { shown = want.current; const g = canvas.current?.getContext("2d"); if (!g) break; await paint(g, m.cut, m.sources, m.at, m.playing); } } catch (e) { console.warn("Movie", e); } finally { busy.current = false; } })(); }, [sign]);
  return (
    <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black/40 p-2">
      <div ref={box} className="flex h-full w-full items-center justify-center"><div className="relative" style={size}><canvas ref={canvas} width={square.width} height={square.height} data-movie-picture className="h-full w-full bg-black" onClick={() => m.toggle()} />
        {sub && !m.busy && <span className="pointer-events-none absolute inset-x-[8%] bottom-[7%] text-center text-[clamp(11px,1.5vw,17px)] font-medium leading-snug text-white [text-shadow:0_1px_3px_#000,0_0_2px_#000]">{m.words.get(sub.message)?.text || sub.message}</span>}</div></div>
      {m.busy && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 text-xs" data-movie-busy><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" />{m.busy}{m.done && m.done[1] > 1 ? ` ${Math.floor((m.done[0] / m.done[1]) * 100)}%` : ""}</span>{m.done && <><div className="h-1 w-64 overflow-hidden rounded bg-muted"><div className="h-full bg-primary" style={{ width: `${(m.done[0] / m.done[1]) * 100}%` }} /></div><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => m.stop()}><Square />Stop</Button></>}</div>}
    </div>);
}

function List({ list, onOpen, onNew }: { list: Listed[] | null; onOpen: (p: string) => void; onNew: () => void }) {
  const m = useMovies(), own = (list || []).filter((x) => x.own), game = (list || []).filter((x) => !x.own);
  const row = (x: Listed) => (
    <div key={x.path} className="group relative"><button type="button" data-movie={x.name} aria-pressed={m.path === x.path} onClick={() => onOpen(x.path)} title={`${x.name} · ${sizeText(x.size)}`} className="flex h-9 w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent aria-pressed:bg-accent"><Film className="size-4 shrink-0 text-sky-300" /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{m.path === x.path ? m.title : x.title}</span></span>{x.changed && !x.own && <span title="Changed by you" className="mr-1 size-1.5 shrink-0 rounded-full bg-sky-400 group-hover:invisible" />}</button>
      {(x.own || x.changed) && <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="absolute right-1 top-1.5 size-6 opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100" aria-label={`More for ${x.title}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{x.own ? <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void movies.takeAway(x)}><Trash2 />Delete</DropdownMenuItem> : <DropdownMenuItem onSelect={() => void movies.takeAway(x)}><RotateCcw />Put the original back</DropdownMenuItem>}</DropdownMenuContent></DropdownMenu>}</div>);
  return (
    <aside className="flex w-[216px] shrink-0 flex-col border-r"><div className="min-h-0 flex-1 overflow-y-auto p-2">
      <SectionTitle className="px-2" action={<Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-new-movie onClick={onNew}><Plus />New</Button>}>Yours</SectionTitle>
      {m.isNew && <div className="flex h-9 items-center gap-2 rounded bg-accent px-2 text-xs"><Film className="size-4 shrink-0 text-sky-300" /><span className="truncate">{m.title}</span><span className="ml-auto shrink-0 text-[10px] text-muted-foreground">not made yet</span></div>}
      {own.map(row)}{!own.length && !m.isNew && <p className="m-0 px-2 pb-2 text-[11.5px] leading-relaxed text-muted-foreground">None yet. A movie of your own can start wherever you like in a galaxy.</p>}
      <SectionTitle className="mt-4 px-2">Of the game</SectionTitle>{list ? game.map(row) : <p className="m-0 px-2 text-xs text-muted-foreground">Reading…</p>}
    </div></aside>);
}

export function MoviesWindow({ path, create, close, guard }: { path?: string; create?: boolean; close: (v?: any) => void; guard: { current: (() => Promise<boolean>) | null } }) {
  useEditor(); const m = useMovies(), media = useMedia(), [over, setOver] = React.useState(false), { value: list } = useJob<Listed[]>(() => listMovies(), [ed.game, ed.version]), tracks = React.useMemo(() => (media?.music?.list() || []).map((t: any) => ({ id: t.id as string, title: String(trackTitle(t.id)) })).sort((a: any, b: any) => a.title.localeCompare(b.title)), [media]);
  useActivityNote("Editing a movie"); guard.current = () => movies.mayClose(); const leave = async () => { if (!(await movies.mayClose())) return false; movies.close(); close(); return true; };
  React.useEffect(() => { if (path) void movies.open(path); else if (create) void newMovie(); return () => movies.close(); }, []);
  React.useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (dialogs.stack.filter((d) => !d.closing).at(-1)?.kind !== "movies" || el.closest?.("[role=listbox],[role=menu]")) return; const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName), k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey; let done = true;
      if (ctrl && k === "s") { if (movies.isOpen && movies.dirty) void movies.make().then((ok) => { if (ok) void ed.save(); }); else void ed.save(); } else if (typing) return; else if (movies.busy) return;
      else if (ctrl && (k === "z" || k === "y")) { if (k === "y" || e.shiftKey) movies.redo(); else movies.undo(); } else if (ctrl && k === "d") movies.duplicate(); else if (ctrl || e.altKey) return;
      else if (k === " " && el.tagName !== "BUTTON") movies.toggle(); else if (k === "s") movies.split(); else if (k === "delete" || k === "backspace") movies.removeSelected(); else if (k === "arrowleft" || k === "arrowright") { movies.pause(); movies.seek(movies.at + (k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 60 : 1)); } else if (k === "home") movies.seek(0); else if (k === "end") movies.seek(movies.length - 1); else done = false;
      if (done) { e.preventDefault(); e.stopPropagation(); }
    }; window.addEventListener("keydown", f, true); return () => window.removeEventListener("keydown", f, true);
  }, []);
  const drop = async (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(false); const files = [...e.dataTransfer.files].filter((f) => canAdd(f.name)); if (!files.length || movies.busy) return; if (!movies.isOpen && !(await movies.create(files[0].name.replace(/\.[^.]+$/, "").slice(0, 40)))) return; await movies.addFiles(await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) })))); };
  const tool = (Icon: any, label: string, text: string | undefined, shortcut: string | undefined, run: () => void, off = false) => <Hint title={label} text={text} shortcut={shortcut}><Button size="icon-sm" variant="ghost" aria-label={label} disabled={off} onClick={run}><Icon /></Button></Hint>, free = m.isOpen && !m.busy;
  return (
    <div className="flex h-full min-h-0 flex-col" data-movies-window data-ready={m.isOpen && !m.busy ? "" : undefined} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (e.target === e.currentTarget) setOver(false); }} onDropCapture={(e) => void drop(e)}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <DialogTitle className="truncate text-[13px]">{m.isOpen ? m.title || "Movie" : "Movies"}</DialogTitle><span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{m.isOpen && m.dirty ? m.isNew ? "Not made yet" : "Not made yet: the game still has the old one" : ""}</span>
        {tool(Undo2, "Undo", undefined, "Ctrl+Z", () => m.undo(), !m.canUndo || !!m.busy)}{tool(Redo2, "Redo", undefined, "Ctrl+Y", () => m.redo(), !m.canRedo || !!m.busy)}
        {m.isOpen && <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" disabled={!free || !m.length}><FileVideo />Save as…</Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => void m.saveVideo()}><Video />Video (MP4)…</DropdownMenuItem><DropdownMenuItem onSelect={() => void m.savePicture()}><ImageDown />This picture (PNG)…</DropdownMenuItem></DropdownMenuContent></DropdownMenu>}
        {m.own && m.isOpen && <Hint title="Put it in a galaxy" text="Choose the place that starts it. The movie is made first when it has to be."><Button size="sm" variant="secondary" data-put-movie disabled={!free || !m.length} onClick={() => void putInGalaxy(leave)}><MapPinPlus />Put it in a galaxy…</Button></Hint>}
        {m.isOpen && <Hint title="Make the movie" text="Writes the file the game plays. Until then only this window knows what you changed."><Button size="sm" data-make-movie disabled={!free || !m.length || (!m.dirty && !m.isNew)} onClick={() => void m.make()}><Clapperboard />Make the movie</Button></Hint>}
        <Button size="sm" variant="secondary" disabled={!ed.game?.dirty || !!m.busy} onClick={() => void ed.save()}><Save />Save</Button><Button size="icon-sm" variant="ghost" aria-label="Close" data-close-movies onClick={() => void leave()}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <List list={list} onOpen={(p) => { if (p !== m.path) void m.open(p); }} onNew={() => void newMovie()} />
        <Grip id="movies" min={150} max={38} />
        <section className={cn("relative flex min-w-0 flex-1 flex-col", over && "outline-dashed outline-1 -outline-offset-4 outline-sky-400")}>
          {!m.isOpen ? <Empty icon={Film} title="Choose a movie" text="Cut it, put your own videos and pictures into it, write over it, change its sound. Or start a new one."><Button size="sm" variant="secondary" className="mt-3" onClick={() => void newMovie()}><Plus />New movie</Button></Empty>
            : m.error ? <Empty icon={Film} title="This movie cannot be read" text={m.error} /> : <>
              {!m.length && !m.busy ? <Empty icon={Film} title="Nothing in it yet" text="Drop videos and pictures here, or choose where to begin."><div className="mt-3 flex gap-2"><Button size="sm" variant="secondary" data-add-files onClick={() => void m.pick("picture")}><FileVideo />Videos or pictures…</Button></div></Empty> : <Picture />}
              <div className="flex h-11 shrink-0 items-center gap-1 border-t px-2">
                {tool(SkipBack, "To the beginning", undefined, "Home", () => m.seek(0), !free)}<Hint title={m.playing ? "Pause" : "Play"} shortcut="Space"><Button size="icon-sm" variant="secondary" aria-label={m.playing ? "Pause" : "Play"} data-play-movie disabled={!free || !m.length} onClick={() => m.toggle()}>{m.playing ? <Pause /> : <Play />}</Button></Hint>
                <span className="w-28 text-center text-xs tabular-nums text-muted-foreground" data-movie-time>{time(m.length ? m.at / m.fps : 0)} / {time(m.seconds)}</span><span className="mx-1 h-5 w-px bg-border" />
                <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" data-movie-add disabled={!free}><Plus />Add</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuItem onSelect={() => void m.pick("picture")}><FileVideo />Videos or pictures…</DropdownMenuItem>
                  <DropdownMenuSub><DropdownMenuSubTrigger><Film />A movie that is here</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-[60vh] overflow-y-auto">{(list || []).map((x) => <DropdownMenuItem key={x.path} onSelect={() => void m.addMovie(x.path)}>{x.title}</DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>
                  <DropdownMenuItem onSelect={() => m.addBlack()}><Square />Black screen</DropdownMenuItem><DropdownMenuSeparator />
                  <DropdownMenuItem disabled={!m.length} data-add-words onSelect={() => m.addText()}><Type />Words in the picture</DropdownMenuItem>
                  {m.canSubtitle && <DropdownMenuSub><DropdownMenuSubTrigger disabled={m.cut.subtitles.length >= 5}><Captions />Subtitle of the game</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-[60vh] w-80 overflow-y-auto">{[...m.words].map(([name, w]) => <DropdownMenuItem key={name} onSelect={() => m.addSubtitle(name)}><span className="truncate">{w.text || name}</span></DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>}<DropdownMenuSeparator />
                  <DropdownMenuItem disabled={!m.length} onSelect={() => void m.pick("sound")}><Music />Music, a voice or a sound…</DropdownMenuItem>
                  <DropdownMenuSub><DropdownMenuSubTrigger disabled={!m.length || !tracks.length}><Music />Music of the game</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-[60vh] w-72 overflow-y-auto">{tracks.map((t: any) => <DropdownMenuItem key={t.id} onSelect={() => void m.addTrack(t.id, t.title)}><span className="truncate">{t.title}</span></DropdownMenuItem>)}</DropdownMenuSubContent></DropdownMenuSub>
                </DropdownMenuContent></DropdownMenu>
                <Hint title="Cut" text="Cuts the clip in two where the line is." shortcut="S"><Button size="sm" variant="ghost" data-movie-cut disabled={!free || !m.length} onClick={() => m.split()}><Scissors />Cut</Button></Hint>
                <Hint title="Remove" text="What is chosen on the time line." shortcut="Delete"><Button size="sm" variant="ghost" disabled={!free || !m.selected} onClick={() => m.removeSelected()}><Trash2 />Remove</Button></Hint>
              </div>
              <Timeline /></>}
        </section>
        {m.isOpen && !m.error && <Grip id="movie-details" of="after" min={220} max={38} />}
        {m.isOpen && !m.error && <aside className="w-[280px] shrink-0 overflow-y-auto border-l"><Details leave={leave} /></aside>}
      </div>
      <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground"><span>Space: play</span><span>S: cut</span><span>Del: remove</span><span>Arrows: one picture (Shift: one second)</span><span>Ctrl + wheel: zoom</span><span>Right click: more</span></div>
    </div>);
}

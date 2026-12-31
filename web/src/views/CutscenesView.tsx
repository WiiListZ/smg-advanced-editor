// Cutscenes: the list, what the camera sees, the time line with its tracks and the values of what is
// selected. The picture comes from the galaxy when that is open.
import * as React from "react";
import { Clapperboard, Copy, Ellipsis, Film, Globe2, PencilLine, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { Empty, Hint, PanelHead, useJob } from "@/app/common";
import { scene, seconds, useScene } from "@/app/cutscene";
import { MARIO, act, begin, personBy, setShot } from "@/app/cutscene-direct";
import { addKey, deleteKey, keyHere, picked, renameScene } from "@/app/shot-camera";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { needMod, useMedia } from "@/app/media";
import { VirtualRows } from "@/app/virtual-rows";
import { zoneTitle } from "../../js/core/names.js";
import { Bar, asStory } from "./cutscene/Bar";
import { Details } from "./cutscene/Details";
import { Draft } from "./cutscene/Draft";
import { Picture, openGalaxy } from "./cutscene/Picture";
import { Story } from "./cutscene/Story";
import { Timeline } from "./cutscene/Timeline";
import { titleOfItem } from "./cutscene/words";
import { listMovies, type Listed } from "@/app/movie-edit";
import { showMovies } from "@/app/movie-place";

/** Asks for the galaxy it plays in when none is open, then for what happens first. */
export async function newCutscene() { if (!needMod()) return; if (!ed.stage) { if (await dialogs.confirm({ title: "Open a galaxy first", description: "A cutscene belongs to a place: open the galaxy where it should play, then come back here.", confirmLabel: "Choose a galaxy" })) ed.setWorkspace("galaxies"); return; } scene.startDraft(); }

export function CutscenesView() {
  const s = useScene(), target = ed.cutsceneTarget; useMedia(); useActivityNote(s.item ? `Cutscene: ${titleOfItem(s.item)}` : ""); const [adding, setAdding] = React.useState(false);
  React.useEffect(() => { void s.load(); }, [ed.game]); React.useEffect(() => { s.adopt(); s.bump(); }, [ed.stage]); React.useEffect(() => s.tidy(), [ed.game?.history.version]);
  React.useEffect(() => { if (!s.list || !target) return; ed.cutsceneTarget = null; const same = (c: any) => target.name && c.sheet.toLowerCase() === target.name.toLowerCase(), it = s.list.find((c) => same(c) && c.zone === target.zone) || s.list.find(same); if (it && it !== s.item) void s.open(it); }, [s.list, target]);
  React.useEffect(() => () => { s.stop(); s.disposePreview(); }, []);
  // The keys of this section; the ones of the 3D view are off while it is open.
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (el.closest("input, textarea, [role=dialog], [role=listbox], [role=menu]") || !s.cut) return;
      const go = (f: () => void) => { e.preventDefault(); e.stopPropagation(); f(); };
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "d" && s.selected && s.selected.kind !== "subpart") { go(() => s.duplicateSelected()); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === " ") go(() => s.toggle());
      else if ((e.key === "Delete" || e.key === "Backspace") && picked.key && keyHere(s.flightAt())?.key === picked.key) go(() => deleteKey(keyHere(s.flightAt()).n));
      else if (k === "k" && s.flightAt()) go(addKey);
      else if ((e.key === "Delete" || e.key === "Backspace") && s.selected) go(() => s.removeSelected());
      else if (e.key === "Home") go(() => s.seek(0));
      else if (e.key === "End") go(() => s.seek(s.cut.layout().total));
      else if (e.key === "ArrowRight") go(() => { s.stop(); s.seek(s.head + (e.shiftKey ? 10 : 1)); });
      else if (e.key === "ArrowLeft") go(() => { s.stop(); s.seek(s.head - (e.shiftKey ? 10 : 1)); });
      else if (e.key === "[") go(() => s.stepPart(-1));
      else if (e.key === "]") go(() => s.stepPart(1));
      else if (e.key === "," || e.key === "<") { if (s.selected) go(() => s.nudgeLength(-(e.shiftKey ? 30 : 5))); }
      else if (e.key === "." || e.key === ">") { if (s.selected) go(() => s.nudgeLength(e.shiftKey ? 30 : 5)); }
      else if (k === "s") { const p = s.partAt(); if (p && s.head > p.start && s.head < p.start + p.length) go(() => s.split()); }
      else if (k === "l") go(() => s.setLoopPart(!s.loopPart));
      else if (k === "p") go(() => s.addPart());
      else if (k === "a") go(() => setAdding(true));
      else if (k === "1") go(() => { const v = s.seen(s.head).view; if (v && s.inOpenGalaxy) setShot(v, { fresh: true }); else s.addAt("camera", s.head); });
      else if (k === "2") go(() => { const p = personBy(MARIO); if (p) act(p, "anim"); });
      else if (k === "3" || k === "4" || k === "5") go(() => (k === "3" ? setAdding(true) : s.addAt(k === "4" ? "sound" : "wipe", s.head)));
      else if (e.key === "Escape") { if (s.playing) go(() => s.stop()); else if (s.selected || s.who) go(() => s.select(null)); }
    };
    window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, []);
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="cutscenes">
      <ResizablePanel defaultSize={20} minSize={14}><List /></ResizablePanel><ResizableHandle />
      <ResizablePanel defaultSize={57} minSize={30}>{s.draft && ed.stage ? <Draft /> : s.cut ? <Stage key={s.item.id} adding={adding} setAdding={setAdding} /> : <Empty icon={Clapperboard} title={s.item ? "Reading…" : "Choose a cutscene"} text={s.item ? undefined : "Talks, arrivals, bosses that enter: whatever the game shows by itself is in this list. Or make one of your own."}>{!s.item && <Button size="sm" variant="secondary" className="mt-3" onClick={() => void newCutscene()}><Plus />New cutscene</Button>}</Empty>}</ResizablePanel><ResizableHandle />
      <ResizablePanel defaultSize={23} minSize={16}>{s.cut && !s.draft ? <Details /> : <div className="h-full p-4 text-xs leading-relaxed text-muted-foreground">{s.draft && "Choose what happens first. The scene is made at once, with its first camera, and starts when Mario comes near who is in it. Its name and all the rest can be changed here afterwards."}</div>}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

function List() {
  const s = useScene(), [q, setQ] = React.useState(""), [onlyHere, setOnlyHere] = React.useState(() => !!ed.stage), v2 = ed.game?.id === "smg2", text = q.trim().toLowerCase(), movies = useJob<Listed[]>(async () => (v2 ? [] : listMovies()), [ed.game, ed.version]).value;
  React.useEffect(() => { setOnlyHere(!!ed.stage); }, [ed.stage]);
  const isHere = (c: any) => { const now = ed.stage?.name; return !!now && !!(c.places.find((p: any) => p[2] === now) || (c.zone && ed.stage.zones.has(c.zone))); };
  const hereCount = React.useMemo(() => (s.list || []).filter(isHere).length, [s.list, s.version, ed.stage, ed.version]);
  const allCount = s.list?.length || 0;
  const rows = React.useMemo(() => {
    const films = onlyHere ? [] : (movies || []).filter((m) => !text || `${m.title} ${m.name} movie`.toLowerCase().includes(text)).map((m) => ({ movie: m, title: m.title })); const groups = new Map<string, any[]>(), add = (k: string, c: any) => { if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(c); };
    const now = ed.stage?.name, open = now ? String(ed.galaxyTitle(now)) : ""; // the ones of the open galaxy come first
    for (const c of s.list || []) { const title = titleOfItem(c), here = now && (c.places.find((p: any) => p[2] === now) || (c.zone && ed.stage.zones.has(c.zone) && [c.zone, "", now])); if (onlyHere && !here) continue; const place = here || c.places[0], galaxy = place?.[2] ? String(ed.galaxyTitle(place[2])) : "", group = v2 ? galaxy || zoneTitle(c.zone) : galaxy || "Not used by any galaxy"; if (text && !`${title} ${c.sheet} ${galaxy} ${place?.[2] || ""} ${c.zone || place?.[0] || ""}`.toLowerCase().includes(text)) continue; add(group, { c, title, note: place || v2 ? `${zoneTitle(place?.[0] || c.zone)} · ${c.sheet}` : `Left over from the making of the game · ${c.sheet}` }); }
    const mine = open && groups.get(open); if (mine) groups.delete(open);
    return [...(mine ? [{ head: open, count: mine.length, open: true }, ...mine] : []), ...(films.length ? [{ head: "Movies", count: films.length }, ...films] : []), ...[...groups].sort((a, b) => Number(a[0].startsWith("Not used")) - Number(b[0].startsWith("Not used")) || a[0].localeCompare(b[0])).flatMap(([head, list]) => [{ head, count: list.length }, ...list])] as any[];
  }, [s.list, s.version, text, movies, ed.version, ed.stage, onlyHere]);
  const shownCount = React.useMemo(() => rows.filter((r) => r.c).length, [rows]);
  const footerText = onlyHere
    ? text ? `${shownCount} of ${hereCount} in this galaxy` : `${hereCount} ${hereCount === 1 ? "cutscene" : "cutscenes"} in this galaxy`
    : text ? `${shownCount} of ${allCount} cutscenes` : `${allCount} ${allCount === 1 ? "cutscene" : "cutscenes"}`;
  return (
    <div className="flex h-full flex-col" data-cutscene-list>
      <div className="flex gap-1.5 p-2 pb-1"><div className="relative min-w-0 flex-1"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a cutscene or a galaxy" className="h-8 pl-8 text-xs" aria-label="Find a cutscene" /></div><Hint title="New cutscene" text="A talk, a view of a place, or a copy of another scene, in the open galaxy."><Button size="sm" variant="outline" className="h-8 px-2 text-xs" aria-label="New cutscene" onClick={() => void newCutscene()}><Plus />New</Button></Hint></div>
      {ed.stage && (
        <div className="flex gap-1 px-2 pb-1">
          <button type="button" onClick={() => setOnlyHere(true)} className={cn("flex flex-1 cursor-pointer items-center justify-center gap-1.5 truncate rounded px-2 py-1 text-[11px]", onlyHere ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}>
            <span className="truncate">This galaxy</span>
            {s.list && <span className="tabular-nums text-[10px] opacity-75">{hereCount}</span>}
          </button>
          <button type="button" onClick={() => setOnlyHere(false)} className={cn("flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded px-2 py-1 text-[11px]", !onlyHere ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}>
            <span>All</span>
            {s.list && <span className="tabular-nums text-[10px] opacity-75">{allCount}</span>}
          </button>
        </div>
      )}
      {!s.list ? <p className="p-3 text-xs text-muted-foreground">Reading the cutscenes…</p> : s.error ? <p className="p-3 text-xs text-red-400">{s.error}</p> : !rows.length ? (
        <div className="flex flex-1 flex-col items-start gap-2 p-3 text-xs text-muted-foreground">
          <span>{onlyHere ? (text ? "Nothing in this galaxy with these words." : "None in this galaxy yet.") : "Nothing with these words."}</span>
          {onlyHere && !text && <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void newCutscene()}><Plus />New cutscene</Button>}
        </div>
      ) : <VirtualRows items={rows} rowHeight={38} resetKey={`${q}|${onlyHere}`} show={rows.findIndex((r) => r.c === s.item)} row={(r) => r.head ? <div key={r.head} className="flex h-[38px] items-end px-2 pb-1.5 text-xs font-semibold"><span className="truncate">{r.head}</span><span className="ml-2 font-normal text-muted-foreground">{r.count}</span>{r.head === "Movies" && <button type="button" data-new-movie-row aria-label="New movie" title="New movie" onClick={() => showMovies(undefined, true)} className="ml-auto flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"><Plus className="size-3.5" /></button>}{r.open && <span className="ml-auto shrink-0 pl-2 text-[10px] font-normal text-muted-foreground">open now</span>}</div>
        : r.movie ? <button key={r.movie.path} type="button" data-movie-row={r.movie.name.replace(/\.thp$/i, "")} onClick={() => showMovies(r.movie.path)} className="flex h-[38px] w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent"><Film className="size-4 shrink-0 text-sky-300" /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{r.title}</span><span className="block truncate text-[10px] text-muted-foreground">{r.movie.own ? "Your movie" : "Movie"} · {r.movie.name}</span></span></button>
        : <button key={r.c.id} type="button" data-cutscene={r.c.sheet} onClick={() => void s.open(r.c)} className={cn("flex h-[38px] w-full cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent", s.item === r.c && "bg-accent")}><Clapperboard className="size-4 shrink-0 text-[#ff8fa3]" /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{r.title}</span><span className="block truncate text-[10px] text-muted-foreground">{r.note}</span></span></button>} />}
      <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{footerText}</div>
    </div>
  );
}

/** The name of the scene; of one made here it can be changed where it stands. */
function SceneName() {
  const s = useScene(), title = s.item.own && s.demo ? s.demo : titleOfItem(s.item), [text, setText] = React.useState<string | null>(null); React.useEffect(() => { if (s.renaming) { s.renaming = false; setText(title); } });
  if (!s.item.own || !s.inOpenGalaxy) return <>{title}</>; const done = () => { const v = text; setText(null); if (v !== null && v.trim() && v.trim() !== title) void renameScene(v); };
  return text === null ? <button type="button" data-scene-name title="Rename" className="max-w-full cursor-text truncate rounded px-1 hover:bg-accent" onClick={() => setText(title)}>{title}</button> : <Input autoFocus value={text} aria-label="Name of the cutscene" className="h-6 w-64 px-1 text-[13px] font-semibold" onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") done(); if (e.key === "Escape") { e.preventDefault(); setText(null); } }} />;
}
function Stage({ adding, setAdding }: { adding: boolean; setAdding: (v: boolean) => void }) {
  const s = useScene(), place = s.item.places[0], entry = s.entry, l = s.cut.layout();
  return (
    <div className="flex h-full flex-col">
      <PanelHead icon={Clapperboard} title={<SceneName />} type={seconds(l.total)}>
        {s.inOpenGalaxy && entry ? <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { ed.setWorkspace("level"); ed.select([entry], { focus: true }); }}><Globe2 />Show it in the galaxy</Button> : place?.[2] && <Button size="sm" variant="ghost" className="h-7 text-xs" data-open-galaxy onClick={() => void openGalaxy(place[2])}><Globe2 />Open {ed.galaxyTitle(place[2])}</Button>}
        {s.inOpenGalaxy && <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" className="size-7" aria-label="More about this cutscene" data-scene-menu><Ellipsis /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
          {s.item.own && <DropdownMenuItem onSelect={() => { s.renaming = true; s.bump(); }}><PencilLine />Rename…</DropdownMenuItem>}<DropdownMenuItem onSelect={() => { if (needMod()) void begin({ does: "show", like: s.item }); }}><Copy />Make a copy in this galaxy</DropdownMenuItem>
          {s.item.own && <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive" data-delete-scene onSelect={() => s.deleteScene()}><Trash2 />Delete the cutscene</DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu>}
      </PanelHead>
      <ResizablePanelGroup direction="vertical" autoSaveId="cutscene-stage"><ResizablePanel defaultSize={58} minSize={25}><Picture /></ResizablePanel><ResizableHandle /><ResizablePanel defaultSize={42} minSize={25}>{asStory() ? <div className="flex h-full flex-col bg-sidebar" data-cutscene-story><Bar adding={adding} setAdding={setAdding} /><Story /></div> : <Timeline adding={adding} setAdding={setAdding} />}</ResizablePanel></ResizablePanelGroup>
    </div>
  );
}

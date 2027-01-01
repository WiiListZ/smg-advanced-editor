// Galaxy Level Engine: putting it into the mod, and everything it lets one decide.
import * as React from "react";
import { BookmarkCheck, Brain, ChevronDown, ChevronRight, DoorOpen, Download, ExternalLink, FileArchive, Flag, Globe2, House, ListChecks, ListOrdered, Map as MapIcon, Milestone, Music, Orbit, PackagePlus, Save, Settings2, Shapes, Star, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Empty, useJob } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor } from "@/app/editor";
import { gleRegion, installEngine } from "@/app/gle";
import { newMod } from "@/app/mods";
import { api } from "../../js/api.js";
import { SYSTEM } from "../../js/core/gle.js";
import { REGIONS } from "../../js/core/game.js";
import { Galaxies, Hub, Memory, Saves, Settings, StarList, Tracks, Values, useWholeProblems } from "./gle/whole";
import { GameMapPage } from "./gle/Map";
import { Exits, Kind, NeedsGalaxy, Progress, Rules, Stars, Warps } from "./gle/galaxy";

// What every game needs; the rest is there for those who look for it.
const MAIN: [string, string, LucideIcon][] = [["map", "Map", MapIcon], ["galaxies", "Galaxies", Globe2], ["list", "Star list", ListOrdered], ["events", "Hub", House]];
const REST: [string, string, LucideIcon][] = [["saves", "Start and saving", Save], ["settings", "Settings", Settings2], ["values", "Saved values", BookmarkCheck], ["music", "Music that changes", Music], ["memory", "Memory", Brain]];
const OWN: [string, string, LucideIcon][] = [["stars", "Stars", Star], ["rules", "Rules", ListChecks], ["warps", "Warps", DoorOpen], ["exits", "Where the game goes", Milestone], ["kind", "Kind of galaxy", Shapes], ["progress", "Progress in the level", Flag]];
let last = "map";
export function GleView() { useEditor(); useActivityNote("Setting up the game"); return ed.gle ? <Engine /> : ed.engine === 1 ? <First /> : <Install />; }
/** Version 1 keeps its lists in another form. */
function First() {
  return <Empty icon={Orbit} title="Made with version 1 of Galaxy Level Engine" text="Its galaxies, texts, music and models can be changed like those of any mod. Its own lists have another form than in versions 2 and 3, which this window works with: they are in the Tables."><Button size="sm" onClick={() => ed.setWorkspace("galaxies")}>Its galaxies</Button><Button size="sm" variant="outline" onClick={() => ed.openTable(SYSTEM, "GalaxyOrderList.bcsv")}>Its tables</Button></Empty>;
}

let show: ((tab: string) => void) | null = null;
/** Opens one of the pages of this window. */
export function go(tab: string) { last = tab; show?.(tab); }
function Engine() {
  const [tab, setTab] = React.useState(last), [more, setMore] = React.useState(false); React.useEffect(() => { show = setTab; return () => { show = null; }; }, []); const found = useWholeProblems(), /* Nothing is wrong with a game that has no galaxies yet. */ problems = ed.gle?.registered.length ? found : found.filter((p) => p.where === "install"), go = (t: string) => { last = t; setTab(t); }; const button = ([id, label, Icon]: [string, string, LucideIcon]) => { const n = problems.filter((p) => p.where === id).length; return <button key={id} type="button" data-gle-tab={id} aria-pressed={tab === id} onClick={() => go(id)} className={cn("flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground", tab === id && "bg-accent text-foreground")}><Icon className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{label}</span>{n > 0 && <span className="size-1.5 shrink-0 rounded-full bg-red-400" />}</button>; };
  if (tab === "install") return <Install code />; const open = more || REST.some(([id]) => id === tab), galaxy = !!ed.stage?.scenarios || OWN.some(([id]) => id === tab);
  const PARTS: Record<string, () => React.ReactNode> = { galaxies: () => <Galaxies problems={problems} go={go} />, saves: () => <Saves />, list: () => <StarList />, events: () => <Hub />, settings: () => <Settings />, values: () => <Values />, music: () => <Tracks />, memory: () => <Memory />, ...Object.fromEntries(([["stars", Stars], ["rules", Rules], ["warps", Warps], ["exits", Exits], ["kind", Kind], ["progress", Progress]] as [string, React.ComponentType][]).map(([id, Part]) => [id, () => <NeedsGalaxy>{() => <Part />}</NeedsGalaxy>])) };
  return (
    <div className="flex h-full" data-gle={tab}>
      <nav aria-label="Your game" className="flex w-[196px] shrink-0 flex-col gap-0.5 overflow-y-auto border-r p-3"><div className="truncate px-2 pb-1 text-[11px] font-medium text-muted-foreground" title={ed.modName || undefined}>{ed.modName || "Your game"}{ed.engine === 2 && " (version 2)"}</div>{MAIN.map(button)}
        <button type="button" aria-expanded={open} data-gle-more onClick={() => setMore(!open)} disabled={REST.some(([id]) => id === tab)} className="mt-1 flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:pointer-events-none">{open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}<span className="flex-1">More</span>{!open && REST.some(([id]) => problems.some((p) => p.where === id)) && <span className="size-1.5 rounded-full bg-red-400" />}</button>{open && REST.map(button)}
        {galaxy && <><div className="truncate px-2 pb-1 pt-4 text-[11px] font-medium text-muted-foreground" title={ed.stage?.name}>{ed.stage ? ed.galaxyTitle(ed.stage.name) : "The open galaxy"}</div>{OWN.map(button)}</>}</nav>
      <Grip id="gle" min={140} max={40} />
      {tab === "map" ? <div className="min-w-0 flex-1"><GameMapPage problems={problems} go={go} /></div> : <div className="min-w-0 flex-1 overflow-y-auto"><div key={`${tab}|${ed.stage?.name}`} className="mx-auto flex max-w-[1080px] flex-col gap-4 p-5">{PARTS[tab]?.()}</div></div>}
    </div>
  );
}
/** Before the engine is there: what it is for, and the way in. code: its tables are there, only the patches are missing. */
function Install({ code }: { code?: boolean }) {
  const [again, setAgain] = React.useState(0), state = useJob(() => api.gle.status() as Promise<{ version: string; url: string; folder: string | null }>, [again]).value, region = gleRegion(), here = (REGIONS as any)[region] || region, [busy, setBusy] = React.useState(false), mod = ed.modName;
  const run = async () => { setBusy(true); try { if (await installEngine()) last = "map"; } finally { setBusy(false); } };
  // A copy the person has takes the place of the download, whatever is made with it then.
  const own = async () => { const p = await api.openFile([{ name: "Release of the engine", extensions: ["7z"] }], `Choose GLE-V${state?.version || ""}.7z`); if (!p) return; await ed.during("Unpacking the release", () => api.gle.fetch(p)); setAgain((n) => n + 1); };
  const list = (items: string[]) => <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-xs leading-relaxed text-muted-foreground">{items.map((t) => <li key={t}>{t}</li>)}</ul>;
  return (
    <div className="flex h-full overflow-y-auto"><div className="m-auto flex w-full max-w-[600px] flex-col gap-5 p-8" data-gle="install">
      <div className="flex flex-col gap-2"><Orbit className="size-7 text-muted-foreground" /><h1 className="m-0 text-[15px] font-semibold">{code ? "The code of the engine is missing" : "Make a new game with your own galaxies"}</h1><p className="m-0 text-xs leading-relaxed text-muted-foreground">{code ? `The tables of Galaxy Level Engine are in ${mod || "this mod"}, but not its code: the game would not start. Putting it in again adds what is missing.` : "A hub that leads to your galaxies, a star list of your own, warps and rules. Super Mario Galaxy 2 is what it runs on, with Galaxy Level Engine by SuperHackio, which the editor sets up for you."}</p></div>
      {!code && !mod && <><div className="flex flex-wrap items-center gap-2"><Button data-gle-new onClick={() => void newMod({ kind: "game" })}><PackagePlus />Make a new game…</Button></div><p className="m-0 text-xs leading-relaxed text-muted-foreground">It is made in a mod: the game itself stays as it is.</p></>}
      {(code || mod) && <>
        <div className="flex flex-wrap items-center gap-2"><Button disabled={busy} data-gle-install onClick={() => void run()}><Download />{code ? "Put it in again" : `Turn ${mod} into a new game`}</Button>{!code && <Button variant="outline" disabled={busy} data-gle-new onClick={() => void newMod({ kind: "game" })}><PackagePlus />Make another mod for it…</Button>}</div>
        {!code && list([`The world maps and the galaxies of the original go out of ${mod}. You can take over any of them again.`, "What you changed in menus, texts and tables is kept where it can stay beside the engine's. The files as they were are kept too.", `Afterwards the mod only works with discs of ${here}, and has its own saves.`])}</>}
      <p className="m-0 border-t pt-3 text-[11.5px] leading-relaxed text-muted-foreground">{state?.folder ? `Version ${state.version} of the engine is ready.` : `Version ${state?.version || ""} of the engine is downloaded once from its official page (3 MB).`} {!state?.folder && <button type="button" data-gle-file className="inline-flex cursor-pointer items-center gap-1 text-foreground underline underline-offset-2" onClick={() => void own()}><FileArchive className="size-3" />I have the .7z already</button>} <button type="button" className="inline-flex cursor-pointer items-center gap-1 text-foreground underline underline-offset-2" onClick={() => void api.openUrl("https://github.com/SuperHackio/GalaxyLevelEngine")}>Its page<ExternalLink className="size-3" /></button></p>
    </div></div>
  );
}

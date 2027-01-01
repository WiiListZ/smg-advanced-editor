// The first screen, laid out like the one of the MKWii editor: what is open, tiles for everything that can be
// done with it, and cards with its folder and the state of the object descriptions. The game itself is enough
// to work: what only mods have is shown while one is open.
import * as React from "react";
import { AppWindow, ArrowRight, AudioLines, Boxes, CircleHelp, CirclePlus, Clapperboard, Code2, Disc3, FileCode2, FileCog, Film, FolderArchive, FolderOpen, Globe2, History, Map, Orbit, MessageSquareText, PackageCheck, Pencil, Play, RefreshCw, Settings, Share, Table2, X } from "lucide-react";
import { WikiButton } from "@/app/wiki";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { LanguageBox } from "@/app/language-box";
import { cn } from "@/lib/utils";
import { ed, useEditor, type GameId, type Workspace } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Backdrop } from "@/app/media";
import { createGalaxy, exportMod, playInDolphin, workspaceOf } from "@/app/commands";
import { modDetails, showMods } from "@/app/mods";
import { GAMES, REGIONS } from "../../js/core/game.js";
import { api } from "../../js/api.js";
import { DiscordIcon, openDiscord } from "@/app/discord-server";
import { showMovies } from "@/app/movie-place";
import { openGalaxy } from "@/app/windows";
import { KINDS } from "./mods/ModList";

type Tool = [icon: any, title: string, text: string, open: Workspace | (() => void), detail: string];
export function Home() {
  useEditor(); if (!ed.ready) return null;
  const game = ed.game, id = ed.gameId, last = ed.lastGalaxy, count = game?.modFiles.size || 0, files = ed.filesOnly, mod = ed.modName && !files ? ed.mod! : null;
  // A tool opens on the game that is set.
  const tool = async (w: Workspace) => { if (!ed.game && w !== "syati") { if (ed.base) await ed.browseGame(); else await ed.openFolder(); if (!ed.game) return; } ed.setWorkspace(w); };
  const films = async () => { if (!ed.game && ed.base) await ed.browseGame(); if (ed.game) showMovies(); };
  const code: Tool = [Code2, "Code", "Lua scripts and Syati modules", "syati", "Write new objects in Lua, turn C++ modules on and off, or write your own"];
  const tools: Tool[] = [
    [MessageSquareText, "Dialogue and text", "Messages with a preview, flow of each talk", "text", "What characters and signs say (MSBT, BMG) and how each talk goes on (MSBF), as a graph"],
    [Clapperboard, "Cutscenes", "Told step by step, or on a time line", "cutscenes", "Cameras, characters, sounds and actions of every cutscene"],
    ...(id === "smg1" ? [[Film, "Movies", "Cut them, or make your own", () => void films(), "Cut and change the movies of the story, put your own videos and pictures into them, or make new ones that start in a galaxy"] as Tool] : []),
    [AudioLines, "Music", "Listen, replace and loop", "audio", "Play the game's music, put in your own with its loop, and choose what each galaxy plays"],
    ...(id === "smg1" || ed.engine ? [] : [[Map, "World map", "Points, ways, gates and galaxies", "worldmap", "The maps the ship travels on: move points, draw ways, place galaxies, star gates, pipes and portals"] as Tool]),
    [Boxes, "Models", "Models, textures, animations, collision", "models", "Every model of the game: look at it, play its animations, change textures, import your own"],
    [AppWindow, "Screens and HUD", "Counters, menus and title cards", "screens", "Everything the game draws over the picture: move its parts, change their pictures and colours, and how they appear"],
    [Table2, "Tables", "Any BCSV table of the game", "tables", "Edit every table with names, search, CSV import and export"],
    [FolderArchive, "Files", "Inside every archive", "files", "Look inside any archive: save, replace, add and remove its files"],
    [PackageCheck, "Your changes", "What you changed, and the way back", "mod", "Every file you changed, with a way back to the original, and checks before playing"],
    // Somebody else's disc with code in it, or scripts that were written here before.
    ...(!mod && id !== "smg1" && (ed.customCode || game?.scripts?.list.length) ? [code] : []),
  ];
  const ofMod: Tool[] = !mod ? [] : [
    ...(id === "smg1" ? [] : [code, ...(ed.gle ? [] : [[Orbit, "Galaxy Level Engine", "For a new game with your own galaxies", "gle", "An engine for new games: any number of galaxies of your own, hubs, warps, a star list and rules"] as Tool])]),
    [FileCog, "Riivolution menu", "The options players choose", () => void dialogs.open("riivolution"), "What players see in Riivolution before the game starts, and what each option replaces"],
    [Pencil, "Name and details", mod.xml ? "How it is called in your list" : "Name, author, version", () => void modDetails(mod), mod.path],
  ];
  const tiles = (list: Tool[]) => list.map(([icon, title, text, open, detail]) => <Tile key={title} icon={icon} title={title} text={text} detail={detail} onClick={() => (typeof open === "string" ? void tool(open) : open())} />);
  return (
    <div className="flex h-full overflow-y-auto bg-background p-6 short:py-4">
      <div className="mx-auto my-auto flex w-full max-w-[1040px] flex-col gap-5 short:gap-3">
        <header className="flex items-center gap-3">
          <img src="icon.png" className="size-14 shrink-0 select-none short:size-11" alt="" draggable={false} />
          <div className="min-w-0 flex-1"><h1 className="m-0 text-lg font-semibold tracking-tight">SMG Advanced Editor</h1><p className="m-0 truncate text-xs text-muted-foreground">{id ? `${GAMES[id].name}${ed.base ? `, ${(REGIONS as any)[ed.base.region] || ed.base.region}` : ""}` : "Edit Super Mario Galaxy 1 or 2 visually, with the game's real models."}</p></div>
          <Button variant="ghost" size="sm" data-open-backups onClick={() => void dialogs.open("backups")}><History /> Backups</Button>
          <WikiButton />
          <Button variant="ghost" size="sm" onClick={() => void dialogs.open("settings")}><Settings /> Settings</Button>
          <Button variant="ghost" size="sm" onClick={() => void dialogs.open("help", { tab: "tutorials" })}><CircleHelp /> Help</Button>
        </header>
        {!game && !ed.base && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-3 py-3" data-start>
            <div className="min-w-0 flex-1 basis-64"><div className="text-[13px] font-medium">Open the folder of your game</div><div className="text-[11px] text-muted-foreground">Super Mario Galaxy 1 or 2, or a mod of them: the editor sees by itself what it is.</div></div>
            <Button size="sm" data-choose-game onClick={() => void ed.openFolder()}><FolderOpen /> Open folder…</Button>
            <Button size="sm" variant="secondary" title="Without the game's folder, only what the mod holds can be seen and changed" onClick={() => void ed.openXml()}><FileCode2 /> Open Riivolution XML…</Button>
          </div>
        )}
        {game && (
          <div className="relative flex flex-wrap items-center gap-2 overflow-hidden rounded-lg border bg-card px-3 py-2.5" data-working={mod?.path || "game"}>
            {last && <Backdrop name={last} />}
            <div className="relative min-w-0 flex-1"><div className="truncate text-[13px] font-medium">{ed.modName || game.info.name}</div><div className="truncate text-[11px] text-muted-foreground" data-changes={count} title={mod?.path}>{[files && "Saved where it is", mod && (ed.engine ? "Your new game" : `Mod of ${game.info.name}`), game.dirty ? "changes not saved yet" : files ? "no changes to save" : count ? `${count} changed ${count === 1 ? "file" : "files"}` : "nothing changed yet"].filter(Boolean).join(" · ").replace(/^./, (c) => c.toUpperCase())}</div></div>
            <div className="relative flex items-center gap-1">
              {ed.stage ? <Button size="sm" onClick={() => ed.setWorkspace("level")}><ArrowRight /> Continue in {ed.galaxyTitle(ed.stage.name)}</Button> : last && <Button size="sm" data-continue onClick={() => void openGalaxy(last)}><ArrowRight /> Continue in {ed.galaxyTitle(last)}</Button>}
              {files && <><Button size="sm" onClick={() => ed.setWorkspace("files")}><ArrowRight /> Show {ed.modName}</Button><Button size="sm" variant="ghost" className="bg-background/60" data-close-mod onClick={() => void ed.closeMod()}><X /> Close</Button></>}
              {ed.base && !files && <Button size="sm" variant="outline" className="bg-background/80" data-play-home onClick={() => void playInDolphin()}><Play /> Play</Button>}
              {mod && <Button size="sm" variant="outline" className="bg-background/80" data-export-home onClick={() => void exportMod()}><Share /> Export…</Button>}
              {mod && <Button size="sm" variant="ghost" className="bg-background/60" data-close-mod title={ed.base ? "Close the mod and go back to the game" : "Close the mod"} onClick={() => void ed.closeMod()}><X /> Close mod</Button>}
            </div>
          </div>
        )}
        <div className="grid min-h-0 flex-1 items-start gap-5 short:gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="flex min-h-0 min-w-0 flex-col gap-5 short:gap-3">
            {(!files || ed.stages.galaxies.length + ed.stages.zones.length > 0) && <Section title={ed.gle ? "Your game" : "Galaxies"}>
              <div className={cn("grid grid-cols-1 gap-2", ed.gle ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
                {ed.gle && <Tile icon={Orbit} title="Map of your game" text="Its galaxies and what leads where" primary detail="Add galaxies, join them, and choose where the game begins" onClick={() => void tool("gle")} />}
                <Tile icon={Globe2} title={workspaceOf("galaxies").label} text="Choose a galaxy and edit it" primary={!ed.gle} detail="Every galaxy of the game with its picture and stars: click one to edit it" onClick={() => void tool("galaxies")} />
                {!files && <Tile icon={CirclePlus} title="New galaxy" text="Make one of your own" detail={id === "smg1" ? "In place of a galaxy of the game: from a planet under a sky, or from a copy of another galaxy" : ed.gle ? "For your game: from a planet under a sky, or from a copy of another galaxy" : "In place of a galaxy of the game, on a world map, or in a new world"} shortcut="Ctrl+Shift+N" onClick={() => void createGalaxy()} />}
              </div>
            </Section>}
            {mod && <Section title="This mod"><div className={cn("grid grid-cols-2 gap-2", ofMod.length > 3 ? "sm:grid-cols-4" : ofMod.length > 2 && "sm:grid-cols-3")} data-mod-tools={ofMod.length}>{tiles(ofMod)}</div></Section>}
            <Section title={files ? "Open it in" : "Rest of the game"}><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{tiles(files ? tools.filter((t) => !["mod", "worldmap"].includes(t[3] as string)) : tools)}</div></Section>
          </div>
          <aside className="flex min-h-0 min-w-0 flex-col gap-5 short:gap-3">{(game || ed.base) && <><WorkspaceCard /><ModsCard /></>}<DatabaseCard /><p className="m-0 text-xs text-muted-foreground">Tip: you can also drop files and folders of the game, a model, a picture or a song onto this window.</p><Button size="sm" variant="ghost" className="self-start text-muted-foreground" onClick={openDiscord} data-discord><DiscordIcon />Discord server</Button></aside>
        </div>
      </div>
    </div>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) { return <section className="flex flex-col gap-2 short:gap-1.5"><h2 className="m-0 text-xs font-medium text-muted-foreground">{title}</h2>{children}</section>; }
function Tile({ icon: Icon, title, text, detail, shortcut, primary, onClick }: { icon: any; title: string; text: string; detail?: string; shortcut?: string; primary?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} title={detail} className={cn("flex min-h-[92px] min-w-0 cursor-pointer flex-col justify-between gap-3 rounded-lg p-3 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring short:min-h-0 short:flex-row short:items-center short:justify-start short:gap-2.5 short:py-2.5", primary ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-secondary hover:bg-secondary/70")}>
      <span className="flex items-center justify-between gap-2 short:contents"><Icon className="size-5 shrink-0 short:size-4" />{shortcut && <Kbd className="short:order-last short:ml-auto">{shortcut}</Kbd>}</span>
      <span className="flex min-w-0 flex-col gap-0.5"><span className="line-clamp-2 text-[13px] font-semibold leading-tight short:line-clamp-1">{title}</span><span className={cn("line-clamp-2 text-[11.5px] leading-snug short:hidden", primary ? "text-primary-foreground/75" : "text-muted-foreground")}>{text}</span></span>
    </button>
  );
}
// What is open: the folder of one game, and the mod over it when there is one.
function WorkspaceCard() {
  const g = ed.base, files = ed.filesOnly, mod = ed.modName ? ed.mod! : null, id = ed.gameId!, before = (["smg1", "smg2"] as GameId[]).find((x) => x !== id && ed.settings.games?.[x]?.root), [Icon, kind] = KINDS[mod?.xml ? "xml" : ed.engine ? "game" : "changes"], tail = (p: string) => p.split(/[\\/]/).slice(-2).join("/");
  const line = (I: any, title: string, note: string, path: string, end?: React.ReactNode) => <span className="flex items-start gap-2"><I className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{title}</span><span className="block truncate text-[11px] text-muted-foreground" title={path}>{note}</span></span>{end}</span>;
  return (
    <div className="flex flex-col gap-2.5 rounded-lg border bg-card p-3" data-workspace={mod ? "mod" : "game"}>
      <h2 className="m-0 text-[13px] font-semibold">Workspace</h2>
      <div className="flex flex-col gap-2 text-xs" data-game={id}>
        {mod && (files ? line(FolderOpen, mod.info.name, tail(mod.path.slice(7).split("|")[0]), mod.path.slice(7).split("|").join("\n")) : line(Icon, mod.info.name, `${kind} · ${tail(mod.path)}`, mod.path))}
        {g ? line(Disc3, GAMES[g.id].name, `${(REGIONS as any)[g.region] || g.region} · ${tail(g.root)}`, g.root, !mod && <button type="button" className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground" title="Forget this folder" aria-label="Forget the game folder" onClick={() => void ed.forgetGame()}><X className="size-3" /></button>)
          : <span className="flex items-center gap-2 text-[11px] text-muted-foreground"><span className="flex-1">The folder of the game is not set: only what the mod holds can be seen.</span><Button size="sm" variant="secondary" className="h-7 shrink-0 text-xs" data-choose-game onClick={() => void ed.chooseGameFolder(id)}>Set it…</Button></span>}
      </div>
      <span className="flex gap-1.5"><Button size="sm" variant="secondary" className="h-7 text-xs" data-open-folder title="The folder of a game or of a mod (Ctrl+O)" onClick={() => void ed.openFolder()}><FolderOpen /> Open folder…</Button>{!ed.game && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void ed.browseGame()}>Open this one</Button>}</span>
      <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{files ? "What you save goes into the opened files. The game is only read." : mod ? (g ? "What you save goes into the mod: the game's own files stay as they are." : "What you save goes into the files of the mod.") : ed.direct ? "Saving changes these files. The originals are kept, and “Your changes” can put them back." : "Your changes are kept in a folder apart: these files stay as they are."}</p>
      {before && !files && <button type="button" data-game-before={before} className="cursor-pointer self-start rounded px-1.5 py-0.5 text-left text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground" title={ed.settings.games[before].root} onClick={() => void ed.browseGame(before)}>Use {GAMES[before].name} instead</button>}
      {ed.languages.length > 0 && <label className="flex items-center justify-between gap-2 text-xs">Names and text in<LanguageBox value={ed.language || ""} onChange={(l) => void ed.setLanguage(l)} /></label>}
    </div>
  );
}
// The way to the mods, for those who want one.
function ModsCard() {
  const n = ed.mods.filter((m) => !m.info.own).length;
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3" data-mods-card>
      <h2 className="m-0 text-[13px] font-semibold">Mods</h2>
      <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{ed.modName ? "Choose another one, make a new one or import one." : `Not needed to edit the game. A mod is for ${ed.gameId === "smg1" ? "work you want to share" : "code, a new game of your own, or work you want to share"}.`}</p>
      <Button size="sm" variant="secondary" className="self-end" data-open-mods onClick={() => showMods()}>{n ? "Your mods…" : "Make or import one…"}</Button>
    </div>
  );
}
function DatabaseCard() {
  const [busy, setBusy] = React.useState(false);
  const sync = async () => { setBusy(true); await ed.syncObjects(); setBusy(false); };
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <h2 className="m-0 text-[13px] font-semibold">Object descriptions</h2>
      <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{ed.databaseReady ? "Names, descriptions and options of the objects come from the community's galaxy database." : "The most used objects are described. The community's galaxy database describes over 2,000, with the options of each."} <button type="button" className="cursor-pointer underline underline-offset-2 hover:text-foreground" onClick={() => void api.openUrl("https://github.com/SMGCommunity/galaxydatabase")}>Its page</button></p>
      <Button size="sm" variant="secondary" className="self-end" disabled={busy} onClick={() => void sync()}><RefreshCw className={cn(busy && "animate-spin")} /> {ed.databaseReady ? "Update" : "Download"}</Button>
    </div>
  );
}

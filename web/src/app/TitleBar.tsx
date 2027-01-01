// The top of the window: menus, what is open, and the window's own buttons (it has no native frame).
import * as React from "react";
import { BookMarked, BookOpenText, BrickWall, ChevronDown, ChevronLeft, ChevronRight, Copy, FileCog, FileUp, Film, Globe2, House, Import, LayoutGrid, List, Minus, Orbit, PackagePlus, Pencil, Share, Square, TextCursorInput, X } from "lucide-react";
import { Menubar, MenubarCheckboxItem, MenubarContent, MenubarItem, MenubarMenu, MenubarSeparator, MenubarShortcut, MenubarSub, MenubarSubContent, MenubarSubTrigger, MenubarTrigger } from "@/components/ui/menubar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { ed, useEditor, KINDS, type Workspace } from "./editor";
import { KIND_ICON } from "./common";
import { dialogs, useDialogStack } from "./dialogs-store";
import { canAddZones } from "./zones";
import { showMovies } from "./movie-place";
import { ADD_OBJECTS, modToolsOf, toolsOf, addable, cameraAreaName, closeApp, copyCameraCoords, createGalaxy, exportMod, playInDolphin, screenshot } from "./commands";
import { DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "@/components/ui/dropdown-menu";
import { SHAPES, SHAPE_ICONS } from "@/views/level/CollisionPanel";
import { collision, type Shape } from "./collision";
import { gravityIcon } from "@/views/level/icons";
import { openLessons } from "@/views/code/Learn";
import { api } from "../../js/api.js";
import { colorOf } from "../../js/data/colors.js";
import { addEngine } from "./gle";
import { importMod, modDetails, newMod, showMods } from "./mods";
import { DiscordIcon, openDiscord } from "./discord-server";
import { openGalaxy } from "./windows";
import { reportProblem, updates } from "./updates";
import { openWiki } from "./wiki";
import { tutorialHere } from "@/views/help/Tutorials";

export const hasWindow = () => !!(window as any).__winctl;
/** Is the window maximized? Asked again whenever its size changes. */
function useMaximized() {
  const [on, setOn] = React.useState(false), native = hasWindow();
  React.useEffect(() => { if (!native) return; const check = () => void Promise.resolve(ed.windowAction("state")).then((s: any) => setOn(!!s?.maximized)); check(); window.addEventListener("resize", check); return () => window.removeEventListener("resize", check); }, [native]);
  return on;
}
export function TitleBar() {
  useEditor();
  // With a dialog open, or while something is read or saved, the menus rest but the window still moves, shrinks and closes.
  const maximized = useMaximized(), resting = useDialogStack().some((d) => !d.closing) || !!ed.busy, start = React.useRef<{ x: number; y: number } | null>(null), native = hasWindow(), h = ed.game?.history, v = ed.viewport, stage = ed.stage;
  const down = (e: React.PointerEvent) => { if (native && e.button === 0 && !(e.target as HTMLElement).closest("button,[role=menubar],[role=menuitem]")) start.current = { x: e.clientX, y: e.clientY }; };
  const move = (e: React.PointerEvent) => { const s = start.current; if (!s || !(e.buttons & 1) || Math.hypot(e.clientX - s.x, e.clientY - s.y) < 5) return; start.current = null; ed.windowAction("drag"); };
  return (
    <header data-window-chrome style={resting ? { pointerEvents: "auto" } : undefined} className={cn("relative flex h-10 shrink-0 items-center gap-1 border-b bg-sidebar pl-3", resting && "z-[60] [&>*:not([data-window-controls])]:pointer-events-none [&>*:not([data-window-controls])]:opacity-40")} onPointerDown={down} onPointerMove={move} onPointerUp={() => { start.current = null; }} onDoubleClick={(e) => { if (native && !(e.target as HTMLElement).closest("button,[role=menubar]")) ed.windowAction("toggle"); }}>
      <img src="icon.png" alt="" className="size-5 select-none" draggable={false} />
      <span className="ml-1 whitespace-nowrap text-[13px] font-semibold tracking-tight">SMG Advanced Editor</span>
      <span className="mr-2 text-[10px] text-muted-foreground">v{ed.info.version}</span>
      {ed.workspace !== "home" && <TopButton icon={House} label="Home" onClick={() => void ed.goTo("home")} />}
      {ed.stage && ed.workspace !== "level" && !ed.under.includes("level") && <TopButton icon={Globe2} label="Galaxy" onClick={() => void ed.goTo("level")} />}
      <Menubar className="h-8 border-0 bg-transparent p-0 shadow-none">
        <MenubarMenu><MenubarTrigger>File</MenubarTrigger><MenubarContent>
          <MenubarItem data-open-folder onSelect={() => void ed.openFolder()}>Open folder…<MenubarShortcut>Ctrl+O</MenubarShortcut></MenubarItem>
          <MenubarItem data-open-files onSelect={() => void ed.pickFiles()}>Open files…<MenubarShortcut>Ctrl+Shift+O</MenubarShortcut></MenubarItem>
          <MenubarItem onSelect={() => void ed.openXml()}>Open Riivolution XML…</MenubarItem>
          {!ed.solo && ed.filesOnly && <MenubarItem data-close-files onSelect={() => void ed.closeMod()}>Close {ed.modName}</MenubarItem>}
          <MenubarSeparator />
          {!ed.solo && <MenubarItem disabled={!ed.base || ed.filesOnly} onSelect={() => void createGalaxy()}>New galaxy…<MenubarShortcut>Ctrl+Shift+N</MenubarShortcut></MenubarItem>}
          <MenubarItem disabled={!ed.game} onSelect={() => void ed.save()}>Save<MenubarShortcut>Ctrl+S</MenubarShortcut></MenubarItem>
          <MenubarSeparator />
          <MenubarItem disabled={!ed.game || ed.filesOnly} onSelect={() => void playInDolphin()}>Play in Dolphin<MenubarShortcut>F5</MenubarShortcut></MenubarItem>
          <MenubarItem disabled={!ed.game || ed.filesOnly} onSelect={() => void ed.goTo("mod")}>Your changes</MenubarItem>
          <MenubarItem data-menu-backups onSelect={() => void dialogs.open("backups")}>Backups…</MenubarItem>
          <MenubarItem disabled={!ed.base && !ed.mod} onSelect={() => void api.reveal(ed.filesOnly ? ed.mod!.path.slice(7).split("|")[0] : ed.inGame ? `${ed.base!.root}/files` : ed.mod?.path || ed.base!.root)}>{ed.filesOnly ? "Show it in Explorer" : ed.modName ? "Show the folder of the mod" : "Show the folder of the game"}</MenubarItem>
          <MenubarSeparator />
          <MenubarItem onSelect={() => void dialogs.open("settings")}>Settings…<MenubarShortcut>Ctrl+,</MenubarShortcut></MenubarItem>
          {native && <MenubarItem onSelect={() => void closeApp()}>{ed.solo ? "Close this galaxy" : "Exit"}</MenubarItem>}
        </MenubarContent></MenubarMenu>
        <MenubarMenu><MenubarTrigger>Edit</MenubarTrigger><MenubarContent>
          <MenubarItem disabled={!h?.undoStack.length} onSelect={() => ed.undo()}>Undo{h?.top ? ` ${h.top.label}` : ""}<MenubarShortcut>Ctrl+Z</MenubarShortcut></MenubarItem>
          <MenubarItem disabled={!h?.redoStack.length} onSelect={() => ed.redo()}>Redo{h?.redoStack.length ? ` ${h.redoStack.at(-1).label}` : ""}<MenubarShortcut>Ctrl+Y</MenubarShortcut></MenubarItem>
          <MenubarSeparator />
          <MenubarItem disabled={!ed.selection.length} onSelect={() => ed.copy()}>Copy<MenubarShortcut>Ctrl+C</MenubarShortcut></MenubarItem>
          <MenubarItem disabled={!ed.clipboard.length || !stage} onSelect={() => ed.paste()}>Paste<MenubarShortcut>Ctrl+V</MenubarShortcut></MenubarItem>
          <MenubarItem disabled={!ed.selection.length} onSelect={() => ed.duplicate()}>Duplicate<MenubarShortcut>Ctrl+D</MenubarShortcut></MenubarItem>
          <MenubarItem disabled={!ed.selection.length} onSelect={() => ed.removeSelected()}>Delete<MenubarShortcut>Del</MenubarShortcut></MenubarItem>
          <MenubarSeparator />
          <MenubarItem disabled={!stage} onSelect={() => ed.selectAll()}>Select everything shown<MenubarShortcut>Ctrl+A</MenubarShortcut></MenubarItem>
          <MenubarItem disabled={!ed.selection.length} onSelect={() => ed.drop()}>Snap to ground<MenubarShortcut>G</MenubarShortcut></MenubarItem>
        </MenubarContent></MenubarMenu>
        <MenubarMenu><MenubarTrigger disabled={!stage}>Add</MenubarTrigger><MenubarContent>
          <AddMenuItems Item={MenubarItem} Separator={MenubarSeparator} Sub={MenubarSub} SubTrigger={MenubarSubTrigger} SubContent={MenubarSubContent} Shortcut={MenubarShortcut} />
        </MenubarContent></MenubarMenu>
        <MenubarMenu><MenubarTrigger disabled={!stage}>View</MenubarTrigger><MenubarContent>
          {(["models", "both", "collision"] as const).map((x) => <MenubarCheckboxItem key={x} checked={ed.view === x} onSelect={() => ed.setView(x)}>{{ models: "Models", both: "Models and collision", collision: "Collision only" }[x]}</MenubarCheckboxItem>)}
          <MenubarSeparator />
          <MenubarCheckboxItem checked={ed.playing} onSelect={() => ed.setPlaying(!ed.playing)}>Play animations<MenubarShortcut>Space</MenubarShortcut></MenubarCheckboxItem>
          <MenubarCheckboxItem checked={v?.showSky} disabled={!v} onSelect={() => { v.showSky = !v.showSky; v.layout(); ed.notify(); }}>Sky</MenubarCheckboxItem>
          <MenubarCheckboxItem checked={v?.showGrid} onSelect={() => { v.showGrid = !v.showGrid; v.dirty = true; ed.notify(); }}>Grid</MenubarCheckboxItem>
          <MenubarSeparator />
          {Object.entries(KINDS).map(([k, info]) => <MenubarCheckboxItem key={k} checked={v?.show[k]} onSelect={(e) => { e.preventDefault(); ed.setShow(k, !v.show[k]); }}>{info.many}</MenubarCheckboxItem>)}
          <MenubarSeparator />
          <MenubarItem onSelect={() => v?.focus()}>Look at the selection<MenubarShortcut>F</MenubarShortcut></MenubarItem>
          <MenubarItem onSelect={() => v?.topView()}>Top view<MenubarShortcut>T</MenubarShortcut></MenubarItem>
          <MenubarItem onSelect={() => v?.frameAll()}>Go to the start point<MenubarShortcut>Home</MenubarShortcut></MenubarItem>
          <MenubarSeparator />
          <MenubarItem onSelect={() => void copyCameraCoords("vec")}>Copy camera coordinates (vec)</MenubarItem>
          {ed.game?.id === "smg2" && <MenubarItem onSelect={() => void copyCameraCoords("look")}>Copy camera.look(…)</MenubarItem>}
          <MenubarItem onSelect={() => void copyCameraCoords("xyz")}>Copy camera X, Y, Z</MenubarItem>
          <MenubarItem onSelect={() => void screenshot()}>Save a picture of the view…</MenubarItem>
        </MenubarContent></MenubarMenu>
        <MenubarMenu><MenubarTrigger>Tools</MenubarTrigger><MenubarContent>{toolsOf(ed.gameId).filter((w) => w.id !== "home").map((w) => <MenubarItem key={w.id} disabled={!ed.game && w.id !== "syati" || w.id === "level" && !stage} onSelect={() => void ed.goTo(w.id as Workspace)}><w.icon />{w.label}</MenubarItem>)}<MenubarSeparator />{ed.gameId === "smg1" && <MenubarItem data-menu-movies disabled={!ed.game} onSelect={() => showMovies()}><Film />Movies…</MenubarItem>}<MenubarItem disabled={!ed.game} onSelect={() => void dialogs.open("objectDatabase")}><BookOpenText />Object database…</MenubarItem></MenubarContent></MenubarMenu>
        <MenubarMenu><MenubarTrigger data-menu-mods>Mods</MenubarTrigger><MenubarContent>
          <MenubarItem disabled={!ed.base} onSelect={() => void newMod()}><PackagePlus />New mod…<MenubarShortcut>Ctrl+N</MenubarShortcut></MenubarItem>
          <MenubarItem data-menu-list onSelect={() => showMods()}><List />Your mods…</MenubarItem>
          <MenubarItem onSelect={() => importMod()}><Import />Import a mod…</MenubarItem>
          <MenubarSeparator />
          <MenubarItem disabled={!ed.game || ed.filesOnly} data-menu-export onSelect={() => void exportMod()}><Share />{ed.modName && !ed.filesOnly ? "Export the mod…" : "Share as a mod…"}</MenubarItem>
          {ed.modName && !ed.filesOnly && <MenubarItem onSelect={() => void modDetails(ed.mod!)}><Pencil />Name and details…</MenubarItem>}
          <MenubarItem disabled={ed.filesOnly} onSelect={() => void dialogs.open("riivolution")}><FileCog />Riivolution menu…</MenubarItem>
          {modToolsOf(ed.gameId).map((w) => <MenubarItem key={w.id} disabled={ed.filesOnly || !ed.game && w.id !== "syati"} onSelect={() => void ed.goTo(w.id as Workspace)}><w.icon />{w.label}</MenubarItem>)}
          {!ed.solo && ed.modName && !ed.filesOnly && <><MenubarSeparator /><MenubarItem data-menu-close onSelect={() => void ed.closeMod()}><X />Close {ed.modName}</MenubarItem></>}
        </MenubarContent></MenubarMenu>
        <MenubarMenu><MenubarTrigger>Help</MenubarTrigger><MenubarContent>
          <MenubarItem onSelect={() => void dialogs.open("help")}>Guide<MenubarShortcut>F1</MenubarShortcut></MenubarItem>
          <MenubarItem onSelect={() => void dialogs.open("help", { tab: "tutorials", tutorial: tutorialHere() })}>Tutorials</MenubarItem>
          {ed.gameId !== "smg1" && <MenubarItem onSelect={() => openLessons()}>Learn scripting</MenubarItem>}
          <MenubarItem onSelect={() => openWiki()} data-menu-wiki><BookMarked />Wiki (the whole guide)</MenubarItem>
          {ed.gameId !== "smg1" && <MenubarItem onSelect={() => openWiki("scripts")} data-menu-wiki="scripts"><BookMarked />Wiki: Lua scripting</MenubarItem>}
          <MenubarItem onSelect={() => void dialogs.open("help", { tab: "shortcuts" })}>Keyboard and mouse<MenubarShortcut>Ctrl+/</MenubarShortcut></MenubarItem>
          <MenubarSeparator />
          <MenubarItem onSelect={openDiscord} data-discord><DiscordIcon />Discord server (help and questions)</MenubarItem>
          <MenubarItem onSelect={reportProblem}>Report a problem on GitHub</MenubarItem>
          <MenubarSeparator />
          <MenubarItem data-menu-notes onSelect={() => void updates.showNotes()}>Release notes</MenubarItem>
          {!ed.solo && <MenubarItem data-menu-update onSelect={() => { void dialogs.open("about"); void updates.check(false); }}>Check for updates</MenubarItem>}
          <MenubarItem onSelect={() => void dialogs.open("about")}>About</MenubarItem>
        </MenubarContent></MenubarMenu>
      </Menubar>
      <Centred>{stage && (ed.workspace === "level" || ed.under.includes("level")) ? <GalaxySwitcher /> : ed.game && <button type="button" data-working-on title="Choose what to work on" onClick={() => showMods()} className="flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded px-2 hover:bg-accent hover:text-foreground">{ed.game.dirty && <span className="size-1.5 shrink-0 rounded-full bg-primary" title="Not saved" />}<span className="truncate font-medium text-foreground">{ed.modName || ed.game.info.name}</span><ChevronDown className="size-3 shrink-0 opacity-60" /></button>}</Centred>
      {native && <div data-window-controls style={{ pointerEvents: "auto" }} className="flex h-full self-stretch">
        <WinButton label="Minimize" onClick={() => ed.windowAction("minimize")}><Minus /></WinButton>
        <WinButton label={maximized ? "Restore" : "Maximize"} onClick={() => ed.windowAction("toggle")}>{maximized ? <Copy className="!size-3.5 -scale-x-100" /> : <Square className="!size-3.5" />}</WinButton>
        <WinButton label="Close" onClick={() => void closeApp()} close><X /></WinButton>
      </div>}
    </header>
  );
}
/** What is open, in the middle of the window: beside the menus only when there is no room for that. */
function Centred({ children }: { children: React.ReactNode }) {
  const room = React.useRef<HTMLDivElement>(null), text = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const place = () => { const a = room.current, b = text.current; if (!a || !b) return; const r = a.getBoundingClientRect(), w = b.offsetWidth, x = Math.max(0, Math.min(r.width - w, window.innerWidth / 2 - w / 2 - r.left)); b.style.left = `${Math.round(x)}px`; };
    place(); const o = new ResizeObserver(place); o.observe(room.current!); o.observe(text.current!); window.addEventListener("resize", place); return () => { o.disconnect(); window.removeEventListener("resize", place); };
  }, []);
  return <div ref={room} className="relative h-full min-w-0 flex-1 text-xs text-muted-foreground"><div ref={text} data-title className="absolute inset-y-0 flex max-w-full items-center gap-1.5">{children}</div></div>;
}
/** What the Add menus offer: the same list under the title bar's Add and the toolbar's button. */
/** What Galaxy Level Engine adds: name, words, kind, only in version 3. */
const ENGINE_ITEMS: [string, string, string, boolean?][] = [["SceneChangeArea", "Way to another galaxy…", "area"], ["QuickWarpArea", "Way inside this galaxy", "area", true], ["RestartArea", "Checkpoint", "area"], ["GalaxyInfoArea", "Picture of a galaxy", "area"], ["ScenarioSwitch", "Switch that looks at the progress", "object"], ["SetFlagSwitch", "Switch that saves something", "object", true]];
export function AddMenuItems({ Item, Separator, Sub = DropdownMenuSub, SubTrigger = DropdownMenuSubTrigger, SubContent = DropdownMenuSubContent, Shortcut }: any) {
  const put = (kind: string, name: string, values?: any) => { ed.setWorkspace("level"); void ed.startPlacing(kind, name, values); }, icon = (kind: string) => { const Icon = KIND_ICON[kind]; return <Icon style={{ color: (KINDS as any)[kind].color }} />; };
  return <>
    <Item onSelect={() => void ed.openAdd()} data-add-object><LayoutGrid />Object…{Shortcut && <Shortcut>Shift+A</Shortcut>}</Item>
    <Item onSelect={() => void ed.openAddByName()} data-add-by-name><TextCursorInput />By name…</Item>
    {ADD_OBJECTS.map(([kind, name, label, values]) => <Item key={label} onSelect={() => put(kind, name, values)}>{icon(kind)}{label}</Item>)}
    <Separator />
    {(["gravity", "area"] as const).map((kind) => <Sub key={kind}><SubTrigger>{icon(kind)}{kind === "gravity" ? "Gravity" : "Area"}</SubTrigger><SubContent className="max-h-[70vh] overflow-y-auto">{addable(kind).map(([, name, label, values]) => { const Icon = kind === "gravity" ? gravityIcon(name) : KIND_ICON.area; return <Item key={name} onSelect={() => put(kind, name, values)}><Icon style={{ color: colorOf(kind, { name }) }} />{label}<span className="ml-auto pl-4 text-[10px] text-muted-foreground">{name}</span></Item>; })}<Separator /><Item onSelect={() => void ed.openAdd(kind === "gravity" ? "gravity" : "areas")}><LayoutGrid />All of them…</Item><Item onSelect={() => void ed.openAddByName("", kind)}><TextCursorInput />By name…</Item></SubContent></Sub>)}
    <Item onSelect={() => put("camarea", cameraAreaName(), { Obj_arg0: 0 })}>{icon("camarea")}Camera area</Item>
    <Item onSelect={() => put("start", "Mario")}>{icon("start")}Start point</Item>
    <Item onSelect={() => put("path", "")}>{icon("path")}Path</Item>
    <Item onSelect={() => put("pos", "GeneralPos")}>{icon("pos")}Named position</Item>
    {canAddZones() && <Item data-add-zone-menu onSelect={() => { ed.setWorkspace("level"); void dialogs.open("addZone"); }}>{icon("zone")}Zone…</Item>}
    {ed.gameId === "smg1" && <Item data-add-movie onSelect={() => showMovies()}><Film className="text-sky-300" />Movie…</Item>}
    <Sub><SubTrigger><BrickWall />Invisible solid</SubTrigger><SubContent>{(Object.keys(SHAPES) as Shape[]).map((k) => { const Icon = SHAPE_ICONS[k]; return <Item key={k} data-solid={k} onSelect={() => { ed.setWorkspace("level"); collision.stop(); collision.draw(k); }}><Icon className="size-4" />{SHAPES[k].label}</Item>; })}</SubContent></Sub>
    {ed.gle && <Sub><SubTrigger data-add-engine><Orbit />Galaxy Level Engine</SubTrigger><SubContent>{ENGINE_ITEMS.filter(([, , , newest]) => !newest || ed.engine > 2).map(([name, label, kind]) => <Item key={name} data-engine={name} onSelect={() => void addEngine(name)}>{icon(kind)}{label}</Item>)}</SubContent></Sub>}
    <Separator />
    <Item onSelect={() => void dialogs.open("importModel")}><FileUp />My 3D model…</Item>
  </>;
}
function TopButton({ icon: Icon, label, onClick }: { icon: any; label: string; onClick: () => void }) { return <button type="button" aria-label={label} title={label} onClick={onClick} className="flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"><Icon className="size-3.5" />{label}</button>; }
/** The open galaxy, with the others one click away. */
function GalaxySwitcher() {
  const [open, setOpen] = React.useState(false), [q, setQ] = React.useState("");
  const all = ed.galaxyOrder(), at = all.indexOf(ed.stage.name), go = (n: string) => { setOpen(false); void openGalaxy(n); }, step = async (n: string) => { if (await ed.mayLeaveStage()) await ed.openStage(n); };
  const arrow = (d: number, Icon: any, label: string) => <button type="button" aria-label={label} title={label} disabled={!all[at + d]} onClick={() => void step(all[at + d])} className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-30"><Icon className="size-3.5" /></button>;
  const text = q.trim().toLowerCase();
  return <>{arrow(-1, ChevronLeft, "Previous galaxy, in this window")}
    <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><button type="button" className="flex h-6 min-w-0 cursor-pointer items-center gap-1.5 rounded px-2 hover:bg-accent hover:text-foreground">{ed.game.dirty && <span className="size-1.5 shrink-0 rounded-full bg-primary" title="Not saved" />}<span className="truncate font-medium text-foreground">{ed.galaxyTitle(ed.stage.name)}</span>{ed.modName && <span className="truncate" title="The open mod">{ed.modName}</span>}<ChevronDown className="size-3 shrink-0 opacity-60" /></button></PopoverTrigger>
      <PopoverContent className="w-96 p-0" align="center"><Command shouldFilter={false}><CommandInput value={q} onValueChange={setQ} placeholder="Search a galaxy or zone…" /><CommandList className="max-h-[60vh]"><CommandEmpty>Nothing with this name.</CommandEmpty>
        {([["Galaxies", ed.stages.galaxies], ["Zones", ed.stages.zones]] as const).map(([head, list]) => { const shown = (list as any[]).map((s) => ({ ...s, title: ed.galaxyTitle(s.name) })).filter((s) => !text || `${s.title} ${s.name}`.toLowerCase().includes(text)).slice(0, 80); return shown.length ? <CommandGroup key={head} heading={head}>{shown.map((s) => <CommandItem key={s.name} value={s.name} onSelect={() => go(s.name)}><span className="flex-1 truncate">{s.title}</span><span className="text-[10px] text-muted-foreground">{s.name}</span></CommandItem>)}</CommandGroup> : null; })}
      </CommandList></Command></PopoverContent></Popover>{arrow(1, ChevronRight, "Next galaxy, in this window")}</>;
}
function WinButton({ children, onClick, label, close }: { children: React.ReactNode; onClick: () => void; label: string; close?: boolean }) {
  return <button type="button" aria-label={label} title={label} onClick={onClick} className={cn("flex h-full w-12 cursor-pointer items-center justify-center text-foreground/80 transition-colors [&_svg]:size-4 [&_svg]:stroke-[1.5]", close ? "hover:bg-[#e81123] hover:text-white" : "hover:bg-accent")}>{children}</button>;
}
/** The edges the window is resized with. A maximized one has none: there the border belongs to what is under it. */
export function WindowEdges() {
  const maximized = useMaximized(); if (!hasWindow() || maximized) return null;
  const edges = [["top", "top-0 left-2 right-2 h-1 cursor-ns-resize"], ["left", "left-0 top-2 bottom-2 w-1 cursor-ew-resize"], ["right", "right-0 top-2 bottom-2 w-1 cursor-ew-resize"], ["bottom", "bottom-0 left-2 right-2 h-1 cursor-ns-resize"], ["topleft", "top-0 left-0 size-2 cursor-nwse-resize"], ["topright", "top-0 right-0 size-2 cursor-nesw-resize"], ["bottomleft", "bottom-0 left-0 size-2 cursor-nesw-resize"], ["bottomright", "bottom-0 right-0 size-2 cursor-nwse-resize"]];
  return <>{edges.map(([edge, cls]) => <div key={edge} data-window-chrome data-edge={edge} style={{ pointerEvents: "auto" }} className={cn("fixed z-[90]", cls)} onPointerMove={(e) => { if (e.buttons & 1) ed.windowAction("resize", edge); }} />)}</>;
}

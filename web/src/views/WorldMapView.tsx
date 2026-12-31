// The world maps of Galaxy 2, drawn with the game's miniatures: move points, draw ways between them,
// put galaxies, star gates, pipes and the rest on them, and choose what opens each way.
import * as React from "react";
import { ArrowDownToLine, ArrowRight, CircleCheck, CircleX, FileUp, Grid3x3, Hash, Image as ImageIcon, Info, Link2, Lock, Map as MapIcon, Mountain, MousePointer2, Orbit, Plus, Scan, Spline, Table2, Trash2, TriangleAlert, Type, Wrench, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Empty, Hint, PanelHead, Row, SectionTitle, useJob } from "@/app/common";
import type { Action } from "@/app/context-actions";
import { dialogs } from "@/app/dialogs-store";
import { openGalaxy } from "@/app/windows";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor } from "@/app/editor";
import { renameGalaxy } from "@/app/media";
import { MenuAt } from "@/app/menu-at";
import { NumberField } from "@/app/number-field";
import { FLAGS, GALAXY_TYPES, GRAND, PARTS, WORLDS, checkWorldMap, mapPath, openWorldMap, partTitle, setWorldOf } from "../../js/core/world-map.js";
import { miniatureOf } from "../../js/data/worlds.js";
import { makeMiniature } from "../../js/core/new-model.js";
import { WorldMapView as MapView3D } from "../../js/editor/world-map-view.js";

type Hit = { kind: "point" | "link" | "galaxy" | "part"; row: any };
const memory = { no: 0, above: false, numbers: false, sky: true, snap: false };
const TOOLS: [string, LucideIcon, string, string, string][] = [["select", MousePointer2, "Move", "Click something to see its values. Drag a point to move it, with what stands on it. Drag empty space to slide the map, or use W A S D; the right button turns it.", "V"], ["add", Plus, "Add points", "Each click on empty space puts a new point there, connected to the one chosen. Escape stops.", "P"], ["connect", Spline, "Connect", "Click one point and then another: a way joins them. Go on clicking to draw a longer way. Escape stops.", "C"]];
const PART_ICON: Record<string, string> = { StarCheckPoint: "★", TicoRouteCreator: "◆", EarthenPipe: "▮", WorldWarpPoint: "◎", StarPieceMine: "✦", StarRoadWarpPoint: "●" };
/** The world a galaxy belongs to, also when it was changed and not saved yet. */
const worldNow = (stage: string) => { const path = `StageData/${stage}/${stage}Scenario.arc`.toLowerCase(), doc = ed.game.docs.get(path), f = doc?.files?.find((x: any) => /galaxyinfo/i.test(x.path)); return f ? doc.table(f.path).rows[0]?.WorldNo || 0 : ed.worlds.get(stage) || 0; };
const yes = (v: string) => v === "o", flag = (on: boolean) => (on ? "o" : "x");

export function WorldMapView() {
  useEditor(); const game = ed.game, version = game.history.version, front = ed.workspace === "worldmap", box = React.useRef<HTMLDivElement>(null), [view, setView] = React.useState<any>(null);
  const [no, setNo] = React.useState(() => memory.no || (ed.stage && worldNow(ed.stage.name)) || 1), [chosen, setChosen] = React.useState<Hit[]>([]), [tool, setTool] = React.useState("select"), [above, setAbove] = React.useState(memory.above), [numbers, setNumbers] = React.useState(memory.numbers), [sky, setSky] = React.useState(memory.sky), [snap, setSnap] = React.useState(memory.snap), [menu, setMenu] = React.useState<any>(null); Object.assign(memory, { no, above, numbers, sky, snap });
  const maps = useJob(async () => { const out = new Map<number, any>(); for (const n of WORLDS) { const m = await openWorldMap(game, n).catch(() => null); if (m) out.set(n, m); } return out; }, [game, game.spare, front, ed.previewStamp]).value, map = maps?.get(no) || null, titleOf = (n: string) => ed.galaxyTitle(n), galaxies = ed.stages.galaxies.map((s: any) => s.name) as string[];
  // Those of the files, and those made since the last save.
  const minis = useJob(async () => [...new Set([...((await game.list("ObjectData")) as any[]).map((f) => f.path), ...[...game.docs.values()].filter((d: any) => d.created && d.files?.length).map((d: any) => d.path.split("/").pop())].map((p) => p.replace(/\.arc$/i, "")).filter((n) => /^Mini\w+Galaxy$/.test(n)))] as string[], [game, game.spare, game.modFiles.size, game.docs.size]).value || [];
  const problems = useJob(async () => (map ? checkWorldMap(map, { galaxies, worldOf: worldNow, others: maps!, titleOf } as any) : []), [map, version]).value as any[] | null;
  useActivityNote(front ? `On the map of ${ed.worldName(no)}` : null);
  // What is chosen stays chosen while it exists (undo can take it away).
  const live = chosen.filter((c) => map?.tables.some((t: any) => t.rows.includes(c.row))), one = live.length === 1 ? live[0] : null, points = live.map((c) => view?.pointOf(c)).filter(Boolean) as any[];
  const select = (list: Hit[]) => setChosen(list), go = (hit: Hit) => { select([hit]); const p = hit.kind === "link" ? map.point(hit.row.PointIndexA) : view?.pointOf(hit); if (p) view?.lookAt(p); };

  React.useEffect(() => { const v = new MapView3D(box.current!) as any; v.worldTitle = (n: number) => ed.worldName(n); v.titleOf = titleOf; (window as any).worldMapView = v; setView(v); return () => { v.dispose(); setView(null); }; }, []);
  React.useEffect(() => { if (!view) return; view.titleOf = titleOf; view.showSky = sky; view.showNumbers = numbers; view.snap = snap ? 1000 : 0; view.playing = ed.settings.animations !== false; view.chosen = live; view.setMap(map, ed.library); }, [view, map, version, chosen, sky, numbers, snap, ed.library]);
  React.useEffect(() => { view?.setAbove(above); }, [view, above]);
  // Behind the window of another tool the map keeps its last picture. What was changed there is read again on the way back.
  const stamp = React.useRef(ed.previewStamp);
  React.useEffect(() => { if (!view) return; view.paused = !front; view.release(); if (front) { view.renew(stamp.current !== ed.previewStamp); stamp.current = ed.previewStamp; } }, [view, front, ed.previewStamp]);
  React.useEffect(() => { if (view && view.tool !== tool) view.setTool(tool); }, [view, tool]);
  const act = React.useRef<any>({}); act.current = {
    select: ({ hit, add }: any) => select(!hit ? (add ? live : []) : add ? (live.some((c) => c.row === hit.row) ? live.filter((c) => c.row !== hit.row) : [...live, hit]) : [hit]),
    move: ({ list, id }: any) => map.move(list, id), connect: ({ a, b }: any) => { const l = map.connect(a, b); if (l) select([{ kind: "link", row: l }]); },
    add: ({ x, z }: any) => select([{ kind: "point", row: map.addPoint(x, z, points.at(-1) || null) }]), open: (hit: Hit) => { if (hit.kind === "galaxy" && galaxies.includes(hit.row.StageName)) void openGalaxy(hit.row.StageName); },
    menu: (m: any) => { if (m.hit && !live.some((c) => c.row === m.hit.row)) select([m.hit]); setMenu(m); },
  };
  React.useEffect(() => { if (!view) return; const names = ["select", "move", "connect", "add", "open", "menu"], on = (e: any) => act.current[e.type](e.detail); names.forEach((n) => view.addEventListener(n, on)); return () => names.forEach((n) => view.removeEventListener(n, on)); }, [view]);

  // ---- Changes made from the buttons
  const remove = () => { if (!live.length) return; const only = live.filter((c) => c.kind !== "point"), pts = live.filter((c) => c.kind === "point").map((c) => c.row); if (pts.length) map.removePoints(pts); for (const c of only) map.remove(c.row, c.kind === "link" ? "Delete way" : c.kind === "galaxy" ? "Take galaxy off the map" : `Delete ${partTitle(c.row.PartsTypeName).toLowerCase()}`); select([]); };
  const addConnected = (p: any) => { const [x, z] = map.besides(p); select([{ kind: "point", row: map.addPoint(x, z, p) }]); };
  const askGalaxy = async (title: string, type = "Galaxy") => {
    const used = new Set([...maps!.values()].flatMap((m: any) => m.galaxies.map((g: any) => g.StageName))), rank = (n: string) => (used.has(n) ? 1 : ed.names.galaxies.has(n) ? 0 : 2), list = [...galaxies].filter((n) => !/^WorldMap0\d/.test(n)).sort((a, b) => rank(a) - rank(b) || titleOf(a).localeCompare(titleOf(b)));
    const v = await dialogs.form({ title, confirmLabel: "Add", fields: [{ key: "stage", label: "Galaxy", type: "select", value: list[0], options: list.map((n) => [n, `${titleOf(n)}${used.has(n) ? " (already on a map)" : rank(n) === 2 ? " (no name in the game)" : ""}`]) }, { key: "type", label: "Shown", type: "select", value: type, options: GALAXY_TYPES.map(([k, l]) => [k, l]) as any }, { key: "world", label: `It belongs to ${ed.worldName(no)}`, type: "switch", value: true, hint: "Written in the galaxy's own archive: the game counts its stars for that world." }] }); if (!v) return null;
    const mini = minis.includes(miniatureOf(v.stage)) ? miniatureOf(v.stage) : minis.includes("MiniFlowerHighlandGalaxy") ? "MiniFlowerHighlandGalaxy" : minis[0] || miniatureOf(v.stage); if (v.world && worldNow(v.stage) !== no) await setWorldOf(game, v.stage, no).catch((e) => ed.fail("The world of the galaxy was not changed", e)); return { stage: v.stage as string, miniature: mini, type: v.type as string };
  };
  const putGalaxy = async (p: any) => { const g = await askGalaxy("Put a galaxy on this point"); if (g) select([{ kind: "galaxy", row: map.addGalaxy(p, g.stage, g.miniature, g.type) }]); };
  const putPart = async (p: any, type: string) => { let galaxy = null; if (type === "TicoRouteCreator") { galaxy = await askGalaxy("Which galaxy does the Hungry Luma become?", "MiniGalaxy"); if (!galaxy) return; } select([{ kind: "part", row: map.addPart(p, type, { galaxy }) }]); };
  const kinds = Object.keys(PARTS).filter((t) => (no === GRAND) === (t === "StarRoadWarpPoint")), putMenu = (p: any, children: React.ReactElement) => <DropdownMenu><DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger><DropdownMenuContent className="w-72">{map.hasGalaxies && <DropdownMenuItem data-put="galaxy" onSelect={() => void putGalaxy(p)}><Orbit />Galaxy…</DropdownMenuItem>}{kinds.map((t) => <DropdownMenuItem key={t} data-put={t} onSelect={() => void putPart(p, t)}><span className="w-4 text-center text-xs text-muted-foreground">{PART_ICON[t]}</span><span className="min-w-0"><span className="block">{(PARTS as any)[t][0]}</span><span className="block text-[11px] leading-snug text-muted-foreground">{(PARTS as any)[t][1]}</span></span></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
  const menuItems = (): Action[] => { const at = menu?.at, hit = menu?.hit as Hit | null, p = view?.pointOf(hit); return [
    ...(hit?.kind === "galaxy" ? [{ label: `Edit ${titleOf(hit.row.StageName)}`, icon: ArrowRight, disabled: !galaxies.includes(hit.row.StageName), onSelect: () => void openGalaxy(hit.row.StageName) }] : []),
    ...(p ? [{ label: "New connected point", icon: Plus, onSelect: () => addConnected(p) }, { label: "Connect to…", icon: Spline, onSelect: () => { setTool("connect"); view.setTool("connect"); view.from = p; } }, ...(map.hasGalaxies && !map.galaxyAt(p.Index) ? [{ label: "Put a galaxy here…", icon: Orbit, onSelect: () => void putGalaxy(p) }] : [])] : []),
    ...(hit?.kind === "link" ? [{ label: "New point in the middle", icon: Plus, onSelect: () => { const q = map.insertPoint(hit.row); if (q) select([{ kind: "point", row: q }]); } }] : []),
    ...(!hit && at ? [{ label: "New point here", icon: Plus, onSelect: () => select([{ kind: "point", row: map.addPoint(at.x, at.z, null) }]) }, { label: "Whole map in view", icon: Scan, onSelect: () => view.frame() }] : []),
    ...(hit ? [{ separator: true, label: "" }, { label: live.length > 1 ? `Delete ${live.length} things` : "Delete", icon: Trash2, shortcut: "Del", onSelect: remove }] : []),
  ] as Action[]; };
  React.useEffect(() => { const key = (e: KeyboardEvent) => {
    if (!front || dialogs.stack.some((d) => !d.closing)) { view?.release(); return; } if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.("input, textarea, [role=combobox], [role=menu], [role=listbox], [contenteditable=true]")) { view?.release(); return; } const k = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.key === "Escape" && (tool !== "select" || live.length)) { done(); if (tool !== "select") setTool("select"); else select([]); return; } if (!map) return; if (view?.press(e)) { done(); return; }
    const t = TOOLS.find((x) => x[4].toLowerCase() === k); if (t) { done(); setTool(t[0]); return; } if (k === "f") { done(); view?.frame(); } if (k === "t") { done(); setAbove(!above); } if (e.key === "Delete" || e.key === "Backspace") { done(); remove(); }
  }; window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true); });

  if (maps && !maps.size) return <Empty icon={MapIcon} title="There are no world maps here" text={game.root || game.spare ? "This game folder has no ObjectData/WorldMap archives." : "They are in the game's ObjectData folder, which this mod does not have."}>{!game.root && <Button size="sm" variant="outline" onClick={() => void ed.setObjectData()}>Folder for missing models…</Button>}</Empty>;
  const wait = problems?.filter((p) => p.level !== "info").length || 0, LOOK: Record<string, [LucideIcon, string]> = { error: [CircleX, "text-red-400"], warning: [TriangleAlert, "text-warning"], info: [Info, "text-sky-300"] };
  const fix = async (f: any) => { if (f.galaxy) await setWorldOf(game, f.galaxy, no).catch((e) => ed.fail("The world of the galaxy was not changed", e)); else f.run(); };
  const listRow = (key: string, hit: Hit, icon: React.ReactNode, title: string, text?: string) => <button key={key} type="button" data-map-row={hit.kind} onClick={() => go(hit)} className={cn("flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent", live.some((c) => c.row === hit.row) && "bg-accent")}><span className="flex w-4 shrink-0 justify-center text-muted-foreground [&_svg]:size-3.5">{icon}</span><span className="min-w-0 flex-1 truncate">{title}</span>{text && <span className="shrink-0 text-[11px] text-muted-foreground">{text}</span>}</button>;
  const locked = map?.links.filter((l: any) => l.CloseStageName || l.CloseGameFlag || l.IsSubRoute === "o") || [];
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="worldmap" className="h-full">
      <ResizablePanel defaultSize={19} minSize={14} maxSize={32}><div className="flex h-full flex-col">
        <div className="flex flex-col gap-2 border-b p-2"><SelectBox aria-label="World" className="w-full" value={String(no)} onChange={(e) => { setNo(Number(e.target.value)); select([]); setTool("select"); setTimeout(() => (document.activeElement as HTMLElement | null)?.blur?.(), 50); }}>{WORLDS.filter((n) => !maps || maps.has(n)).map((n) => <option key={n} value={n}>{ed.worldName(n)}</option>)}</SelectBox></div>
        {map && <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-2">
          {map.hasGalaxies && <><SectionTitle className="mb-1 px-2">Galaxies <span className="ml-1 font-normal text-muted-foreground">{map.galaxies.length}</span></SectionTitle>{map.galaxies.map((g: any, i: number) => listRow(`galaxy${i}`, { kind: "galaxy", row: g }, <Orbit />, titleOf(g.StageName), `point ${g.PointPosIndex}`))}</>}
          <SectionTitle className="mb-1 px-2">On the points <span className="ml-1 font-normal text-muted-foreground">{map.parts.length}</span></SectionTitle>{map.parts.map((p: any, i: number) => listRow(`part${i}`, { kind: "part", row: p }, PART_ICON[p.PartsTypeName] || "·", partWords(p), `point ${p.PointIndex}`))}
          {locked.length > 0 && <><SectionTitle className="mb-1 px-2">Ways hidden until they open <span className="ml-1 font-normal text-muted-foreground">{locked.length}</span></SectionTitle>{locked.map((l: any, i: number) => listRow(`link${i}`, { kind: "link", row: l }, <Lock />, `${l.PointIndexA} – ${l.PointIndexB}`, l.CloseStageName ? titleOf(l.CloseStageName) : l.CloseGameFlag ? "game flag" : ""))}</>}
          <SectionTitle className="mb-1 px-2">Check</SectionTitle>
          <div data-map-problems={problems?.length ?? ""} className="flex flex-col gap-2 px-2 text-[11.5px]">{!problems ? <span className="text-muted-foreground">Checking…</span> : !problems.length ? <span className="flex items-center gap-1.5 text-muted-foreground"><CircleCheck className="size-3.5 text-emerald-300" />No mistakes found.</span> : problems.map((p, i) => { const [I, color] = LOOK[p.level]; return <div key={i} className="flex gap-2"><I className={cn("mt-0.5 size-3.5 shrink-0", color)} /><span className="min-w-0 flex-1"><button type="button" className="block cursor-pointer text-left hover:underline" onClick={() => { const r = p.row, k = r && (map.points.includes(r) ? "point" : map.links.includes(r) ? "link" : map.galaxies.includes(r) ? "galaxy" : "part"); if (r) go({ kind: k as any, row: r }); }}>{p.title}</button><span className="block leading-snug text-muted-foreground">{p.text}</span>{p.fix && <Button size="sm" variant="secondary" className="mt-1 h-6 px-2 text-[11px]" onClick={() => void fix(p.fix)}><Wrench />{p.fix.label}</Button>}</span></div>; })}</div>
        </div>}
      </div></ResizablePanel>
      <ResizableHandle />
      <ResizablePanel minSize={35}><div className="flex h-full flex-col">
        <div className="flex h-10 shrink-0 items-center gap-1 border-b px-2">
          {TOOLS.map(([id, Icon, label, text, key]) => <Hint key={id} title={label} text={text} shortcut={key}><Button size="sm" variant={tool === id ? "secondary" : "ghost"} aria-pressed={tool === id} data-map-tool={id} className="h-7 text-xs" onClick={() => setTool(id)}><Icon />{label}</Button></Hint>)}
          <span className="mx-1 h-5 w-px bg-border" />
          {([["Seen from above", "Straight down, instead of the way the game shows the map.", "T", ArrowDownToLine, above, () => setAbove(!above)], ["Numbers of the points", "", "", Hash, numbers, () => setNumbers(!numbers)], ["Snap to a grid", "Points move in steps of 1000, like most of the game's own.", "", Grid3x3, snap, () => setSnap(!snap)], ["Background", "The scenery and the sky of this world.", "", ImageIcon, sky, () => setSky(!sky)]] as [string, string, string, LucideIcon, boolean, () => void][]).map(([label, text, key, Icon, on, run]) => <Hint key={label} title={label} text={text} shortcut={key || undefined}><Button size="icon-sm" variant={on ? "secondary" : "ghost"} aria-label={label} aria-pressed={on} onClick={run}><Icon /></Button></Hint>)}
          <Hint title="Whole map in view" shortcut="F"><Button size="icon-sm" variant="ghost" aria-label="Whole map in view" onClick={() => view?.frame()}><Scan /></Button></Hint><span className="flex-1" />
          <Hint title="Scenery" text="The background of the map is a galaxy of its own: open it to change its objects, lights and cameras."><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!galaxies.includes(sceneOf(no))} onClick={() => void openGalaxy(sceneOf(no))}><Mountain />Scenery</Button></Hint><Hint title="Tables" text="The same data as plain tables."><Button size="icon-sm" variant="ghost" aria-label="Open the tables" disabled={!map} onClick={() => ed.openTable(mapPath(no), map.pointTable.inner)}><Table2 /></Button></Hint>
        </div>
        <div className="relative min-h-0 flex-1 bg-[#14161a]" data-world-map={map ? no : ""}><div ref={box} className="absolute inset-0" />{tool !== "select" && <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-md bg-black/70 px-3 py-1.5 text-xs text-white/90">{tool === "add" ? (points.length ? `Click where the next point goes. It is connected to point ${points.at(-1).Index}.` : "Click where the point goes.") : "Click a point, then the one to connect it to."} Escape stops.</div>}</div>
      </div></ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={22} minSize={17} maxSize={36}><div className="flex h-full flex-col">
        <PanelHead title={!live.length ? ed.worldName(no) : live.length > 1 ? `${live.length} things chosen` : one!.kind === "point" ? `Point ${one!.row.Index}` : one!.kind === "link" ? `Way from ${one!.row.PointIndexA} to ${one!.row.PointIndexB}` : one!.kind === "galaxy" ? titleOf(one!.row.StageName) : partTitle(one!.row.PartsTypeName)}>{live.length > 0 && <Button size="icon-sm" variant="ghost" title="Delete (Del)" aria-label="Delete" data-map-delete onClick={remove}><Trash2 /></Button>}</PanelHead>
        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3" key={one ? `${one.kind}${map?.tables.map((t: any) => t.rows.indexOf(one.row)).join()}` : "none"}>
          {map && (one ? <Inspect hit={one} map={map} maps={maps!} minis={minis} galaxies={galaxies} titleOf={titleOf} select={select} go={go} putMenu={putMenu} addConnected={addConnected} connect={(p: any) => { setTool("connect"); view.setTool("connect"); view.from = p; view.sync(); }} />
            : live.length > 1 ? <p className="m-0 text-xs leading-relaxed text-muted-foreground">Drag one of them to move them all. Delete takes them off the map.</p>
            : <div className="flex flex-col gap-3 text-xs leading-relaxed text-muted-foreground"><p className="m-0">{map.points.length} points, {map.links.length} ways{map.hasGalaxies ? `, ${map.galaxies.length} galaxies` : ""}. Click something on the map to change it.</p>{no !== GRAND && <Button size="sm" variant="secondary" className="self-start" data-world-name onClick={() => renameGalaxy(sceneOf(no))}><Type />Name of this world…</Button>}<p className="m-0">The ship starts on point 0 the first time a world opens. The ways from it are open at once; the others open when the galaxies beside them are finished.</p>{no === GRAND && <p className="m-0">Each point here is a whole world.</p>}{wait > 0 && <p className="m-0 text-foreground">{wait} {wait === 1 ? "thing" : "things"} to look at under Check.</p>}</div>)}
        </div>
      </div></ResizablePanel>
      <MenuAt at={menu} items={menu ? menuItems() : []} onClose={() => setMenu(null)} />
    </ResizablePanelGroup>
  );
}
const sceneOf = (no: number) => `WorldMap0${no}Galaxy`;
const partWords = (p: any) => ({ StarCheckPoint: `Star gate, ${p.Param00} stars`, TicoRouteCreator: `Hungry Luma, ${p.Param00} Star Bits`, EarthenPipe: `Pipe to point ${p.Param00}`, WorldWarpPoint: `Portal to ${ed.worldName(p.Param00)}`, StarPieceMine: "Star Bit cluster", StarRoadWarpPoint: ed.worldName(p.Param00) } as any)[p.PartsTypeName] || partTitle(p.PartsTypeName);

function Inspect({ hit, map, maps, minis, galaxies, titleOf, select, go, putMenu, addConnected, connect }: any) {
  const r = hit.row, game = ed.game, set = (values: any, label: string, merge?: string) => map.set(r, values, label, merge), [open, setOpen] = React.useState(false);
  const num = (field: string, label: string, text: string, what: string, extra: any = {}) => <Row label={label} text={text}><NumberField aria-label={label} value={r[field] ?? 0} step={extra.step ?? 1} min={extra.min} max={extra.max} onValue={(v) => set({ [field]: v }, what, `${what}|${field}`)} /></Row>;
  const check = (label: string, text: string, on: boolean, change: (on: boolean) => void) => <Row label={label} text={text}><Checkbox checked={on} aria-label={label} onCheckedChange={(v) => change(v === true)} /></Row>;
  const pointPick = (value: number, onPick: (i: number) => void, label: string, of = map) => <SelectBox aria-label={label} className="w-full" value={String(value)} onChange={(e) => onPick(Number(e.target.value))}>{!of.point(value) && <option value={String(value)}>{value} (missing)</option>}{[...of.points].sort((a: any, b: any) => a.Index - b.Index).map((p: any) => <option key={p.Index} value={String(p.Index)}>{pointWords(of, p.Index, titleOf)}</option>)}</SelectBox>;
  const color = (table: any, what: string) => { const f = map.colorField(table); return f && check("Pink", "Pink is what the game uses for the ways a Hungry Luma opens. Otherwise yellow.", yes(r[f]), (on) => set({ [f]: flag(on) }, what)); };
  if (hit.kind === "point") {
    const g = map.galaxyAt(r.Index), parts = map.partsAt(r.Index), links = map.linksOf(r.Index);
    return <>
      {num("PointPosX", "Left and right", "Along the map: smaller is further left.", "Move point", { step: 500 })}{num("PointPosZ", "Up and down the map", "Smaller is further from the player.", "Move point", { step: 500 })}{num("PointPosY", "Height", "All the points of the game are at 0.", "Move point", { step: 100 })}
      {color(map.pointTable, "Change point")}{check("Shown", "The game itself uses this to put aside points it does not need. Pointing at a hidden one on the map crashes the game, so leave no way to it.", yes(r.Valid), (on) => set({ Valid: flag(on) }, "Change point"))}
      <Row label="Number" text="Other worlds' portals name points by their number. On this map the ways, galaxies and pipes follow a new number by themselves."><NumberField aria-label="Number" value={r.Index} min={0} max={999} step={1} integer onValue={(v) => { if (v !== r.Index && !map.renumber(r, v)) toast(`Point ${v} already exists`); }} /></Row>
      <SectionTitle className="mb-1 mt-4" action={putMenu(r, <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" data-put-menu><Plus />Put here</Button>)}>On this point</SectionTitle>
      {g && <Jump onClick={() => go({ kind: "galaxy", row: g })} icon={<Orbit />}>{titleOf(g.StageName)}</Jump>}{parts.map((p: any, i: number) => <Jump key={i} onClick={() => go({ kind: "part", row: p })} icon={PART_ICON[p.PartsTypeName]}>{partWords(p)}</Jump>)}{!g && !parts.length && <p className="m-0 text-xs text-muted-foreground">Nothing: the ship only passes here.</p>}
      <SectionTitle className="mb-1 mt-4">Ways from here</SectionTitle>
      {links.map((l: any, i: number) => <Jump key={i} onClick={() => go({ kind: "link", row: l })} icon={l.CloseStageName || l.CloseGameFlag || yes(l.IsSubRoute) ? <Lock /> : <Link2 />}>{`to ${pointWords(map, l.PointIndexA === r.Index ? l.PointIndexB : l.PointIndexA, titleOf)}`}</Jump>)}{!links.length && <p className="m-0 text-xs text-muted-foreground">None: the ship cannot come here.</p>}
      <div className="mt-2 flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" data-add-connected onClick={() => addConnected(r)}><Plus />New connected point</Button><Button size="sm" variant="secondary" onClick={() => connect(r)}><Spline />Connect to…</Button></div>
    </>;
  }
  if (hit.kind === "link") {
    const how = r.CloseStageName ? "galaxy" : r.CloseGameFlag ? "flag" : "", flags = [...new Set([...Object.keys(FLAGS), r.CloseGameFlag].filter(Boolean))] as string[];
    return <>
      <Row label="From">{pointPick(r.PointIndexA, (i) => set({ PointIndexA: i }, "Change way"), "From")}</Row><Row label="To">{pointPick(r.PointIndexB, (i) => set({ PointIndexB: i }, "Change way"), "To")}</Row>
      {color(map.linkTable, "Change way")}{check("Hidden until it opens", "Otherwise a closed way is drawn as a dotted line.", yes(r.IsSubRoute), (on) => set({ IsSubRoute: flag(on) }, "Change way"))}
      <SectionTitle className="mb-1 mt-4">When it opens</SectionTitle>
      <Row label="Opens"><SelectBox aria-label="Opens" className="w-full" value={how} onChange={(e) => { const v = e.target.value; set(v === "galaxy" ? { CloseStageName: map.galaxies[0]?.StageName || galaxies[0], CloseStageScenarioNo: 0, CloseGameFlag: "" } : v === "flag" ? { CloseStageName: "", CloseStageScenarioNo: -1, CloseGameFlag: Object.keys(FLAGS)[0] } : { CloseStageName: "", CloseStageScenarioNo: -1, CloseGameFlag: "" }, "Change when a way opens"); }}><option value="">With the galaxy beside it</option><option value="galaxy">With a galaxy I choose</option><option value="flag">With a flag of the save file</option></SelectBox></Row>
      {how === "galaxy" && <><Row label="Galaxy"><SelectBox aria-label="Galaxy" className="w-full" value={r.CloseStageName} onChange={(e) => set({ CloseStageName: e.target.value }, "Change when a way opens")}>{!galaxies.includes(r.CloseStageName) && <option value={r.CloseStageName}>{r.CloseStageName}</option>}{[...galaxies].sort((a: string, b: string) => titleOf(a).localeCompare(titleOf(b))).map((n: string) => <option key={n} value={n}>{titleOf(n)}</option>)}</SelectBox></Row><Row label="Star"><SelectBox aria-label="Star" className="w-full" value={String(r.CloseStageScenarioNo)} onChange={(e) => set({ CloseStageScenarioNo: Number(e.target.value) }, "Change when a way opens")}><option value="0">Any star</option>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={String(n)}>{ed.starTitle(r.CloseStageName, n)}</option>)}</SelectBox></Row></>}
      {how === "flag" && <Row label="Flag" text="The way is not seen until the game turns this flag on."><SelectBox aria-label="Flag" className="w-full" value={r.CloseGameFlag} onChange={(e) => set({ CloseGameFlag: e.target.value }, "Change when a way opens")}>{flags.map((f) => <option key={f} value={f}>{(FLAGS as any)[f] || f}</option>)}</SelectBox></Row>}
      <div className="mt-3 flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" data-insert-point onClick={() => { const p = map.insertPoint(r); if (p) select([{ kind: "point", row: p }]); }}><Plus />New point in the middle</Button></div>
    </>;
  }
  if (hit.kind === "galaxy") {
    const type = GALAXY_TYPES.find(([k]) => k === r.StageType), world = worldNow(r.StageName);
    return <>
      <Row label="Galaxy"><SelectBox aria-label="Galaxy" className="w-full" value={r.StageName} onChange={(e) => { const n = e.target.value, m = miniatureOf(n); set({ StageName: n, ...(minis.includes(m) ? { MiniatureName: m } : {}) }, "Change galaxy on the map"); }}>{!galaxies.includes(r.StageName) && <option value={r.StageName}>{r.StageName} (missing)</option>}{[...galaxies].sort((a: string, b: string) => titleOf(a).localeCompare(titleOf(b))).map((n: string) => <option key={n} value={n}>{titleOf(n)}</option>)}</SelectBox></Row>
      <Row label="Miniature" text="The model on the map: that of another galaxy, or your own 3D file."><div className="flex items-center gap-1"><SelectBox aria-label="Miniature" className="w-full min-w-0 flex-1" value={r.MiniatureName} onChange={(e) => set({ MiniatureName: e.target.value }, "Change miniature")}>{!minis.includes(r.MiniatureName) && <option value={r.MiniatureName}>{r.MiniatureName} (missing)</option>}{minis.map((n: string) => <option key={n} value={n}>{titleOf(n.slice(4))}</option>)}</SelectBox><Button size="icon" variant="outline" className="size-7 shrink-0" title="Your own miniature, from a 3D file" aria-label="Your own miniature, from a 3D file" data-own="miniature" onClick={async () => { const made = await dialogs.open("importModel", { use: "miniature" }); if (made) set({ MiniatureName: await makeMiniature(ed.game, r.StageName, made.bmd) }, "Change miniature"); }}><FileUp /></Button></div></Row>
      <Row label="On">{pointPick(r.PointPosIndex, (i) => set({ PointPosIndex: i }, "Move galaxy"), "On")}</Row>
      <Row label="Shown as" text={type?.[2]}><SelectBox aria-label="Shown as" className="w-full" value={r.StageType} onChange={(e) => set({ StageType: e.target.value }, "Change galaxy on the map")}>{!type && <option value={r.StageType}>{r.StageType}</option>}{GALAXY_TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</SelectBox></Row>
      <Row label="World" text="Which world the game counts its stars for. Written in the galaxy's own archive."><SelectBox aria-label="World of the galaxy" className="w-full" value={String(world)} disabled={!galaxies.includes(r.StageName)} onChange={(e) => void setWorldOf(game, r.StageName, Number(e.target.value)).catch((x) => ed.fail("The world was not changed", x))}>{![1, 2, 3, 4, 5, 6, 7].includes(world) && <option value={String(world)}>{world}</option>}{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={String(n)}>{ed.worldName(n)}</option>)}</SelectBox></Row>
      <div className="my-2 flex flex-wrap gap-1.5"><Button size="sm" variant="secondary" disabled={!galaxies.includes(r.StageName)} onClick={() => void openGalaxy(r.StageName)}><ArrowRight />Edit the galaxy</Button><Button size="sm" variant="secondary" disabled={!galaxies.includes(r.StageName)} onClick={() => void renameGalaxy(r.StageName)}><Type />Names…</Button><Button size="sm" variant="secondary" disabled={!minis.includes(r.MiniatureName)} onClick={() => ed.openModel(r.MiniatureName)}><Orbit />Miniature…</Button></div>
      <SectionTitle className="mb-1 mt-3">Size</SectionTitle>{num("ScaleMin", "Normally", "1 is the size of the model.", "Resize miniature", { step: 0.05, min: 0 })}{num("ScaleMax", "While pointed at", "It grows to this size under the pointer.", "Resize miniature", { step: 0.05, min: 0 })}
      <SectionTitle className="mb-1 mt-3">Place, from its point</SectionTitle>{num("PosOffsetX", "Right", "", "Move miniature", { step: 100 })}{num("PosOffsetY", "Up", "", "Move miniature", { step: 100 })}{num("PosOffsetZ", "Towards the player", "", "Move miniature", { step: 100 })}
      <button type="button" className="mt-3 cursor-pointer self-start text-xs text-muted-foreground hover:text-foreground" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"} the name plate and the icon</button>
      {open && <>{num("NamePlatePosX", "Name: right", "From the miniature.", "Move name plate", { step: 100 })}{num("NamePlatePosY", "Name: up", "From the miniature.", "Move name plate", { step: 100 })}{num("NamePlatePosZ", "Name: towards the player", "From the miniature.", "Move name plate", { step: 100 })}{num("IconOffsetX", "Icon: right", "In the list of galaxies of the grand world map.", "Move icon", { step: 1 })}{num("IconOffsetY", "Icon: up", "In the list of galaxies of the grand world map.", "Move icon", { step: 1 })}</>}
    </>;
  }
  const type = r.PartsTypeName, other = maps.get(r.Param00), what = `Change ${partTitle(type).toLowerCase()}`;
  return <>
    <p className="m-0 mb-1 text-xs leading-relaxed text-muted-foreground">{(PARTS as any)[type]?.[1] || "The editor does not know this kind of thing."}</p>
    <Row label="On">{pointPick(r.PointIndex, (i) => set({ PointIndex: i }, "Move it"), "On")}</Row>
    {type === "StarCheckPoint" && <>{num("Param00", "Power Stars needed", "", what, { min: 0, max: 999 })}{num("PartsIndex", "Number", "Each gate of a world needs its own: the save file remembers by it which ones are open.", what, { min: 0, max: 30 })}</>}
    {type === "TicoRouteCreator" && <>{num("Param00", "Star Bits needed", "At least 100: with less he cannot be fed.", what, { min: 0, max: 9999, step: 50 })}<Row label="Opens the way to">{pointPick(r.Param01, (i) => set({ Param01: i }, what), "Opens the way to")}</Row></>}
    {type === "EarthenPipe" && <Row label="Comes out on">{pointPick(r.Param00, (i) => set({ Param00: i }, what), "Comes out on")}</Row>}
    {/WarpPoint$/.test(type) && <><Row label="World"><SelectBox aria-label="Leads to world" className="w-full" value={String(r.Param00)} onChange={(e) => set({ Param00: Number(e.target.value), Param01: 0 }, what)}>{WORLDS.filter((n) => n !== GRAND && maps.has(n)).map((n) => <option key={n} value={String(n)}>{ed.worldName(n)}</option>)}</SelectBox></Row>{other && <Row label="Arrives on">{pointPick(r.Param01, (i) => set({ Param01: i }, what), "Arrives on", other)}</Row>}</>}
    {!(PARTS as any)[type] && <>{num("Param00", "Value 1", "", what)}{num("Param01", "Value 2", "", what)}{map.partTable.has("Param02") && num("Param02", "Value 3", "", what)}</>}
  </>;
}
const Jump = ({ onClick, icon, children }: { onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) => <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent [&_svg]:size-3.5"><span className="flex w-4 shrink-0 justify-center text-muted-foreground">{icon}</span><span className="min-w-0 flex-1 truncate">{children}</span></button>;
const pointWords = (map: any, i: number, titleOf: (n: string) => string) => { const g = map.galaxyAt(i), p = map.partsAt(i)[0]; return `${i}${g ? `, ${titleOf(g.StageName)}` : p ? `, ${partTitle(p.PartsTypeName).toLowerCase()}` : ""}`; };

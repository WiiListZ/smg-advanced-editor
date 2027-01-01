// Every item of the galaxy, kind by kind and zone by zone, with the galaxy's own settings on top.
// Only the rows in sight are drawn: a galaxy can have thousands.
import * as React from "react";
import { ChevronRight, Clapperboard, Cloud, Copy, CopyPlus, Crosshair, Eye, EyeOff, Ghost, Image as ImageIcon, Layers3, Lightbulb, MessageSquareText, MoreHorizontal, Music, Plus, Search, Star, ToggleRight, Unplug } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ed, useEditor, KINDS, rowId } from "@/app/editor";
import { ghosts } from "@/app/ghosts";
import { dialogs } from "@/app/dialogs-store";
import { Hint, KIND_ICON } from "@/app/common";
import { MenuAt } from "@/app/menu-at";
import { usePreview } from "@/app/previews";
import { useGalaxyPicture } from "@/app/media";
import { contextActions } from "@/app/context-actions";
import { addable, cameraAreaName } from "@/app/commands";
import { addZone, canAddZones, makeZoneUnique, takeZoneOut } from "@/app/zones";
import { colorOf } from "../../../js/data/colors.js";
import { zoneTitle } from "../../../js/core/names.js";
import { layerLabel } from "../../../js/core/stage.js";
import { switchGroups } from "../../../js/core/checks.js";
import { skiesOf } from "./SkyWindow";
import { iconOf } from "./icons";

type Line = { type: "tool" | "head" | "zone" | "kind" | "item"; key: string; h: number; label: string; count?: number; open?: boolean; item?: any; kind?: string; zone?: string; tool?: any };
const HEAD = 36, ZONE = 50, KIND = 32, ITEM = 24, TOOL = 32;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// What was open and how far it was scrolled: an object's collision takes the place of this list for a while.
const memory: { stage: any; open: Set<string>; top: number } = { stage: null, open: new Set(), top: 0 };
export function Outliner() {
  useEditor();
  const stage = ed.stage, v = ed.viewport, multi = stage.zones.size > 1;
  const [q, setQ] = React.useState(""), [open, setOpen] = React.useState<Set<string>>(() => (memory.stage === stage ? memory.open : new Set([`z:${stage.name}`]))), [menu, setMenu] = React.useState<{ x: number; y: number } | null>(null);
  const box = React.useRef<HTMLDivElement>(null), last = React.useRef<any>(null), [view, setView] = React.useState({ top: 0, height: 700 }), reveal = React.useRef<any>(null);
  const text = q.trim().toLowerCase(), chosen = new Set(ed.selection.map((e) => (e.kind === "point" ? e.path!.row : e.row))), single = ed.selection[0];
  React.useLayoutEffect(() => { if (memory.stage !== stage) { memory.stage = stage; memory.top = 0; setOpen(new Set([`z:${stage.name}`])); } if (box.current) box.current.scrollTop = memory.top; }, [stage]);
  React.useEffect(() => { if (memory.stage === stage) memory.open = open; }, [open]);
  const switches = React.useMemo(() => switchGroups(stage).length, [stage, ed.version]);
  // Opens the branch of what is selected in the 3D view, and scrolls to it.
  React.useEffect(() => { if (!single) return; const k = single.kind === "point" ? "path" : single.kind, row = single.kind === "point" ? single.path!.row : single.row; if (last.current !== row) reveal.current = row; setOpen((o) => { const a = `z:${single.zone.name}`, b = `k:${single.zone.name}:${k}`; if (o.has(a) && o.has(b)) return o; return new Set([...o, a, b]); }); }, [single?.row]);

  const lines: Line[] = [];
  if (!text) {
    const sky = skiesOf(stage), stars = stage.scenarios?.rows.length || 0, demos = stage.items("demo").length;
    const tool = (id: string, Icon: any, color: string, label: string, note: string, hint: string, run: () => void) => lines.push({ type: "tool", key: `t:${id}`, h: TOOL, label, tool: { Icon, color, note, hint, run } });
    if (stars) tool("picture", ImageIcon, "#7dd3fc", "Picture and name", "", "The preview picture, the galaxy's name and the names of its stars.", () => void dialogs.open("galaxySettings"));
    if (stars) tool("stars", Star, "#ffd84a", "Stars", plural(stars, "star"), "What each star shows: layers, comets, and which star is given.", () => ed.setLevelTab("stars"));
    if (sky.length || stars) tool("sky", Cloud, "#93c5fd", "Sky", !sky.length ? "None" : sky.length === 1 ? ed.objectTitle(sky[0].row.name) : plural(sky.length, "sky", "skies"), "The background around the galaxy, and every other sky to put in its place.", () => ed.setLevelTab("sky"));
    tool("lights", Lightbulb, "#fff2b8", "Lights", "", "The colour and direction of the light on planets, characters and objects.", () => ed.setLevelTab("lights"));
    tool("switches", ToggleRight, "#ffe54b", "Switches", switches ? plural(switches, "switch", "switches") : "", "What turns each switch on, and what waits for it.", () => ed.setLevelTab("switches"));
    tool("music", Music, "#c98bff", "Music", "", "The music of each star, and the player for every track of the game.", () => void dialogs.open("galaxySettings"));
    tool("cutscenes", Clapperboard, "#ff8fa3", "Cutscenes", demos ? plural(demos, "cutscene") : "", "Tell a scene step by step, with its pictures and words, or on a time line.", () => ed.setWorkspace("cutscenes"));
    if (stars && ed.game.id === "smg2") { const n = ghosts.targets().length; tool("ghosts", Ghost, "#b8c7ff", "Ghosts", n ? plural(n, "ghost") : "", "Ghost Luigi, Cosmic Spirits and Tip Networks: the runs they play, recorded while you play in Dolphin.", () => ghosts.open()); }
    tool("dialogue", MessageSquareText, "#9be27a", "Dialogue", "", "What characters and signs say here, with a preview.", () => void ed.textOf(stage.name).then((d: any) => (d ? ed.openText(d.path) : ed.setWorkspace("text"))));
  }
  if ((multi || canAddZones()) && !text && !v?.isolated) lines.push({ type: "head", key: "zones", h: HEAD, label: "Zones", count: stage.zones.size });
  for (const zone of stage.zones.values()) {
    if (v?.isolated && zone.name !== v.isolated) continue;
    const items = zone.items().map((it: any) => ({ ...it, label: ed.titleOf(it) })).filter((it: any) => !text || `${it.label} ${it.row.name || ""} ${it.row.l_id ?? ""}`.toLowerCase().includes(text));
    if (text && !items.length) continue;
    const zk = `z:${zone.name}`, zo = !multi || !!text || open.has(zk);
    if (multi) lines.push({ type: "zone", key: zk, h: ZONE, label: zone === stage.main ? ed.galaxyTitle(stage.name) : zoneTitle(zone.name), count: items.length, open: zo, zone: zone.name });
    if (!zo) continue;
    for (const kind of Object.keys(KINDS)) {
      const list = items.filter((i: any) => i.kind === kind), always = !text && ["object", "gravity", "area", "camarea", "start", "path"].includes(kind); if (!list.length && !always) continue;
      const kk = `k:${zone.name}:${kind}`, ko = !!text || open.has(kk);
      lines.push({ type: "kind", key: kk, h: KIND, label: kind === "zone" ? "Where the zones are" : KINDS[kind as keyof typeof KINDS].many, count: list.length, open: ko, kind, zone: zone.name });
      if (ko) for (const it of list) lines.push({ type: "item", key: `i:${rowId(it.row)}`, h: ITEM, label: it.label, item: it, kind, zone: zone.name });
    }
  }
  const tops: number[] = []; let total = 0; for (const l of lines) { tops.push(total); total += l.h; }
  const at = (y: number) => { let a = 0, b = lines.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (tops[m] <= y) a = m; else b = m - 1; } return Math.max(0, a); };
  const first = Math.max(0, at(view.top) - 6), end = Math.min(lines.length, at(view.top + view.height) + 7);
  // The heading of the section being read stays at the top.
  let head = -1; for (let i = at(view.top); i >= 0 && lines.length; i--) if (lines[i].type === "kind" || lines[i].type === "zone") { head = i; break; } else if (lines[i].type === "tool") break;
  const pinned = head >= 0 && lines[head].type === "kind" && lines[head].open && tops[head] < view.top ? lines[head] : null;
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const measure = () => setView({ top: el.scrollTop, height: el.clientHeight }); measure(); const o = new ResizeObserver(measure); o.observe(el); return () => o.disconnect(); }, []);
  React.useEffect(() => { if (box.current && text) box.current.scrollTop = 0; }, [text]);
  React.useEffect(() => { const row = reveal.current, el = box.current; if (!row || !el) return; const i = lines.findIndex((l) => l.type === "item" && l.item.row === row); if (i < 0) return; reveal.current = null; if (tops[i] < el.scrollTop + KIND || tops[i] + ITEM > el.scrollTop + el.clientHeight) el.scrollTop = Math.max(0, tops[i] - el.clientHeight / 2); });

  const toggle = (k: string) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const pick = (l: Line, e: React.MouseEvent) => {
    const it = l.item, items = lines.filter((x) => x.type === "item");
    if (e.shiftKey && last.current) { const a = items.findIndex((x) => x.item.row === last.current), b = items.indexOf(l); if (a >= 0) { ed.select(items.slice(Math.min(a, b), Math.max(a, b) + 1).map((x) => x.item)); return; } }
    last.current = it.row;
    if (e.ctrlKey) v.select([v.keyOfRow(it.row)], { toggle: true }); else ed.select([it]);
  };
  const draw = (l: Line, sticky = false) => l.type === "tool" ? <ToolRow key={l.key} line={l} /> : l.type === "head" ? <ZonesHead key={l.key} count={l.count!} /> : l.type === "zone" ? <ZoneRow key={l.key} line={l} toggle={toggle} /> : l.type === "kind" ? <KindRow key={sticky ? "pinned" : l.key} line={l} toggle={toggle} sticky={sticky} inset={multi} /> : <ItemRow key={l.key} line={l} inset={multi} on={chosen.has(l.item.row)} onPick={pick} onMenu={(e) => { if (!chosen.has(l.item.row)) ed.select([l.item]); last.current = l.item.row; setMenu({ x: e.clientX, y: e.clientY }); }} />;
  return (
    <div className="flex h-full flex-col">
      <div className="relative shrink-0 p-2"><Search className="absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find (e.g. coin, 12, launch star)" aria-label="Find in this galaxy" className="h-8 pl-7 text-xs" /></div>
      <div ref={box} className="relative min-h-0 flex-1 overflow-y-auto pb-2" onScroll={(e) => { memory.top = e.currentTarget.scrollTop; setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight }); }} data-outliner>
        {pinned && <div className="sticky top-0 z-10 h-0"><div className="bg-sidebar">{draw(pinned, true)}</div></div>}
        <div className="relative" style={{ height: total }}><div className="absolute inset-x-0" style={{ top: tops[first] || 0 }}>{lines.slice(first, end).map((l) => draw(l))}</div></div>
        {text && !lines.length && <p className="px-3 py-6 text-center text-xs text-muted-foreground">Nothing in this galaxy matches.</p>}
      </div>
      <MenuAt at={menu} items={menu ? contextActions() : []} onClose={() => setMenu(null)} />
    </div>
  );
}
function ToolRow({ line }: { line: Line }) {
  const { Icon, color, note, hint, run } = line.tool;
  return <Hint title={line.label} text={hint} side="right"><button type="button" data-tool-row={line.key.slice(2)} onClick={run} className="flex h-8 w-full cursor-pointer items-center gap-2 border-b border-border/60 pl-[30px] pr-2 text-left hover:bg-accent/60"><Icon className="size-3.5 shrink-0" style={{ color }} /><span className="shrink-0 text-[12.5px] font-semibold">{line.label}</span><span className="min-w-0 flex-1 truncate text-right text-[11px] text-muted-foreground">{note}</span><span className="shrink-0 px-1.5 text-[10px] text-muted-foreground">Edit…</span></button></Hint>;
}
function ZonesHead({ count }: { count: number }) {
  return <div className="flex h-9 items-end justify-between pb-1 pl-3 pr-1.5"><div className="flex items-baseline gap-2 pb-1 text-xs font-semibold">Zones<span className="font-normal text-muted-foreground">{count}</span></div>{canAddZones() && <Button size="sm" variant="ghost" data-add-zone-button className="h-6 gap-1 px-1.5 text-[11px] font-normal text-muted-foreground" onClick={() => void dialogs.open("addZone")}><Plus className="size-3.5" />Add zone…</Button>}</div>;
}
function ZoneRow({ line: l, toggle }: { line: Line; toggle: (k: string) => void }) {
  const v = ed.viewport, stage = ed.stage, zone = stage.zones.get(l.zone), main = zone === stage.main, isolated = v?.isolated === l.zone, drawn = usePreview("galaxy", main ? null : l.zone!), official = useGalaxyPicture(main ? l.zone! : null).url, url = main ? official : drawn;
  const places = stage.items("zone").filter((i: any) => i.row.name === l.zone), here = main || stage.zoneIn(l.zone, ed.scenario && stage.playedIn(ed.scenario)), button = "cursor-pointer rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground";
  const go = () => { if (main) v.frameAll(); else if (places[0]) ed.select([places[0]], { focus: true }); };
  return (
    <div className={cn("group flex h-[50px] items-center gap-1 border-t bg-muted/40 pl-2 pr-1.5", !here && "opacity-60")} data-zone-row={l.zone}>
      <button type="button" onClick={() => toggle(l.key)} onDoubleClick={go} title={l.zone} className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">
        <ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", l.open && "rotate-90")} />
        <span className="flex h-[34px] w-[58px] shrink-0 items-center justify-center overflow-hidden rounded border bg-black/40">{url ? <img src={url} alt="" className="size-full object-cover" /> : <Layers3 className="size-4 text-muted-foreground/60" />}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[12.5px] font-semibold">{l.label}</span><span className="block truncate text-[10.5px] text-muted-foreground">{main ? "Main zone" : !places.length ? "Zone, placed nowhere" : !here ? "Zone, not in this star" : `Zone${places.length > 1 ? `, placed ${places.length} times` : ""}`} · {plural(l.count!, "thing")}</span></span>
      </button>
      <Hint title="Go to this zone" text="The 3D view moves there. A double click on the name does the same."><button type="button" aria-label={`Go to ${l.label}`} onClick={go} className={cn(button, "opacity-0 group-hover:opacity-100")}><Crosshair className="size-3.5" /></button></Hint>
      <Hint title={isolated ? "Back to the whole galaxy" : "Edit only this zone"} text={isolated ? "Shows the other zones again." : "The 3D view shows this zone alone, and new things go into it."}><button type="button" data-edit-zone={l.zone} aria-label={isolated ? "Whole galaxy" : `Edit only ${l.label}`} onClick={() => ed.editZone(isolated ? null : l.zone!)} className="shrink-0 cursor-pointer rounded px-1.5 py-1 text-[10.5px] text-muted-foreground hover:bg-accent hover:text-foreground">{isolated ? "Whole galaxy" : "Edit…"}</button></Hint>
      {!main && canAddZones() && <DropdownMenu><DropdownMenuTrigger asChild><button type="button" data-zone-menu={l.zone} aria-label={`More for ${l.label}`} title="More" className={cn(button, "shrink-0")}><MoreHorizontal className="size-3.5" /></button></DropdownMenuTrigger><DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => void dialogs.open("addZone", { way: "copy", zone: l.zone })}><Copy />Add a copy of it…</DropdownMenuItem>
        {!places.length && <DropdownMenuItem onSelect={() => void addZone({ name: l.zone! })}><Plus />Place it in the galaxy</DropdownMenuItem>}
        <DropdownMenuItem data-zone-unique onSelect={() => void makeZoneUnique(l.zone!)}><CopyPlus />Make it unique…</DropdownMenuItem>
        <DropdownMenuSeparator /><DropdownMenuItem data-zone-out onSelect={() => takeZoneOut(l.zone!)}><Unplug />Take it out of the galaxy</DropdownMenuItem>
      </DropdownMenuContent></DropdownMenu>}
    </div>);
}
function KindRow({ line: l, toggle, sticky, inset }: { line: Line; toggle: (k: string) => void; sticky?: boolean; inset?: boolean }) {
  const info = KINDS[l.kind as keyof typeof KINDS], Icon = KIND_ICON[l.kind!], shown = ed.viewport?.show[l.kind!];
  const place = (name: string, values?: any) => { ed.zone = l.zone!; void ed.startPlacing(l.kind!, name, values); };
  const button = "flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground";
  const canAdd = ["object", "gravity", "area", "camarea", "start", "path", "pos"].includes(l.kind!);
  return (
    <div className={cn("flex h-8 items-center gap-1.5 border-y border-border/60 bg-sidebar px-2", inset && "pl-6", sticky && "shadow-sm")} data-kind-row={l.kind}>
      <Hint title={l.label} text={info.text} side="right"><button type="button" onClick={() => toggle(l.key)} className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left"><ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", l.open && "rotate-90")} /><Icon className="size-3.5 shrink-0" style={{ color: info.color }} /><span className="truncate text-[12.5px] font-semibold">{l.label}</span><Badge variant="outline" className="ml-0.5 h-4 px-1.5 text-[10px] tabular-nums">{l.count}</Badge>{sticky && inset && <span className="min-w-0 truncate pl-1 text-[11px] text-muted-foreground">{zoneTitle(l.zone!)}</span>}</button></Hint>
      <button type="button" aria-label={`${shown ? "Hide" : "Show"} ${l.label}`} title={shown ? "Hide in the view" : "Show in the view"} onClick={() => ed.setShow(l.kind!, !shown)} className={cn(button, !shown && "text-foreground/40")}>{shown ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</button>
      {!canAdd ? <span className="size-6 shrink-0" /> : l.kind === "gravity" || l.kind === "area" ? <DropdownMenu><DropdownMenuTrigger asChild><button type="button" aria-label={`Add: ${info.one}`} title="Add" className={button}><Plus className="size-3.5" /></button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto">{addable(l.kind).map(([kind, name, label, values]) => { const I = iconOf(kind, name); return <DropdownMenuItem key={name} onSelect={() => place(name, values)}><I style={{ color: colorOf(kind, { name }) }} />{label}<span className="ml-auto pl-4 text-[10px] text-muted-foreground">{name}</span></DropdownMenuItem>; })}<DropdownMenuSeparator /><DropdownMenuItem onSelect={() => { ed.zone = l.zone!; void ed.openAdd(l.kind === "gravity" ? "gravity" : "areas"); }}>All of them…</DropdownMenuItem><DropdownMenuItem onSelect={() => { ed.zone = l.zone!; void ed.openAddByName("", l.kind); }}>By name…</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
        : <button type="button" aria-label={`Add: ${info.one}`} title="Add" className={button} onClick={() => { if (l.kind === "object") { ed.zone = l.zone!; ed.openAdd(); } else place(l.kind === "camarea" ? cameraAreaName() : l.kind === "start" ? "Mario" : l.kind === "pos" ? "GeneralPos" : "", l.kind === "camarea" ? { Obj_arg0: 0 } : undefined); }}><Plus className="size-3.5" /></button>}
    </div>);
}
function ItemRow({ line: l, on, inset, onPick, onMenu }: { line: Line; on: boolean; inset?: boolean; onPick: (l: Line, e: React.MouseEvent) => void; onMenu: (e: React.MouseEvent) => void }) {
  const row = l.item.row, Icon = iconOf(l.kind!, row.name), v = ed.viewport, hidden = !v?.entries.get(v.keyOfRow(row))?.visible;
  return (
    <button type="button" data-item={row.name || l.kind} onClick={(e) => onPick(l, e)} onDoubleClick={() => { if (l.kind === "zone") ed.editZone(row.name); else ed.select([l.item], { focus: true }); }} onContextMenu={(e) => { e.preventDefault(); onMenu(e); }}
      className={cn("mx-1 flex h-6 w-[calc(100%-8px)] cursor-pointer items-center gap-1.5 rounded pl-6 pr-1.5 text-left text-[12.5px] hover:bg-accent/70", on && "bg-primary/12 ring-1 ring-inset ring-primary/20", inset && "pl-10", hidden && "opacity-45")}>
      <Icon className="size-3.5 shrink-0" style={{ color: colorOf(l.kind!, row) }} /><span className="min-w-0 flex-1 truncate" title={row.name}>{l.label}</span>
      {l.item.layer !== "Common" && <span className="shrink-0 rounded border px-1 text-[9.5px] leading-3.5 text-muted-foreground" title={`${layerLabel(l.item.layer)}: shown only in some stars`}>{l.item.layer.slice(-1)}</span>}
      {row.l_id !== undefined && row.l_id >= 0 && <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground/70">{row.l_id}</span>}
    </button>);
}

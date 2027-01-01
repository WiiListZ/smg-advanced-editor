// Every object of the game with its picture, for the windows that add an object or choose one.
import * as React from "react";
import { Axis3d, BookOpenText, Bomb, FolderHeart, PencilLine, Bone, Boxes, Clapperboard, Code2, CircleDollarSign, Flame, Flower2, Globe, LayoutGrid, FileUp, Moon, MoveDown, Package, PackageOpen, PackagePlus, Plus, RefreshCw, Rocket, Rotate3d, Search, Settings2, CircleHelp, TextCursorInput, Ship, Skull, Sparkles, Star, ToggleRight, UserRound, Video, Wrench, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Hint } from "@/app/common";
import { usePreview, usePreviewsAhead } from "@/app/previews";
import { VirtualRows } from "@/app/virtual-rows";
import { KIND_COLORS, colorOf } from "../../../js/data/colors.js";
import { zoneTitle } from "../../../js/core/names.js";
import { layerLabel } from "../../../js/core/stage.js";
import { ObjectStage } from "@/app/model-stage";
import { SECTIONS, aboutObject, groupLabel, groupsNow, countGroups, findObjects, knownList, optionsOf, readOwnModels, type Known } from "./browser";
import { iconOf } from "./icons";

const GROUP_ICON: Record<string, LucideIcon> = { "": LayoutGrid, edited: PencilLine, mine: PackagePlus, scripts: Code2, coins: CircleDollarSign, stars: Star, items: PackageOpen, enemies: Bomb, bosses: Skull, people: UserRound, travel: Rocket, switches: ToggleRight, blocks: Boxes, hazards: Flame, moving: Ship, features: Settings2, planets: Globe, plants: Flower2, background: Moon, effects: Sparkles, gravity: MoveDown, areas: Axis3d, camareas: Video, helpers: Wrench, cutscenes: Clapperboard, other: Bone, unknown: CircleHelp };
const GROUP_COLOR: Record<string, string> = { coins: "#eab308", stars: "#facc15", items: "#f472b6", enemies: "#f97316", bosses: "#ef4444", people: "#fb923c", travel: "#a78bfa", switches: "#38bdf8", blocks: "#d6a06a", hazards: "#f43f5e", planets: "#60a5fa", plants: "#4ade80", background: "#818cf8", effects: "#e879f9", gravity: KIND_COLORS.gravity, areas: KIND_COLORS.area, camareas: KIND_COLORS.camarea };
let keep = { q: "", group: "" };
const PICTURED = ["object", "mappart", "child"];
/** look: the colour it has, when that is not the usual one. */
export function ObjectPicture({ o, className, look }: { o: { kind: string; name: string }; className?: string; look?: number }) {
  const url = usePreview("object", PICTURED.includes(o.kind) ? o.name : null, look), Icon = iconOf(o.kind, o.name);
  return <span className={cn("flex items-center justify-center overflow-hidden rounded bg-[#1d1f23]", className)}>{url ? <img src={url} alt="" draggable={false} className="size-full object-contain" /> : <Icon className="size-5" style={{ color: colorOf(o.kind, o) }} />}</span>;
}
/** The categories with their icons, and how many objects each one holds. */
function Categories({ value, onChange, counts, edited }: { value: string; onChange: (id: string) => void; counts: Map<string, number>; edited?: boolean }) {
  let at = ""; const all = groupsNow().map(([id, label]) => [id, label, (at = (SECTIONS as any)[id] || at)]); if (edited) all.splice(1, 0, ["edited", "Changed by you", ""]);
  const shown = all.filter(([id]) => !id || id === value || counts.get(id)); let last = "";
  return (
    <nav aria-label="Categories" className="flex w-[196px] shrink-0 flex-col overflow-y-auto border-r p-1.5">
      {shown.map(([id, label, head]) => { const Icon = GROUP_ICON[id] || (id[0] === "=" ? FolderHeart : Package), n = counts.get(id) || 0; const first = head !== last; last = head; return (
        <React.Fragment key={id}>
          {first && head && <div className="px-2 pb-0.5 pt-2.5 text-[11px] text-muted-foreground">{head}</div>}
          <button type="button" data-group={id || "all"} aria-current={value === id ? "true" : undefined} onClick={() => onChange(id)} className={cn("flex h-7 w-full shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-accent", value === id && "bg-accent font-medium", !n && "opacity-50")}>
            <Icon className="size-3.5 shrink-0" style={{ color: GROUP_COLOR[id] }} /><span className="min-w-0 flex-1 truncate">{label}</span><span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{n}</span>
          </button>
        </React.Fragment>); })}
    </nav>
  );
}
/** What to do with a name that is in no list; without it the grid offers only what it knows. */
const ByName = React.createContext<((name: string) => void) | null>(null);
/** The categories, the search box and the grid; `onPick` is what a click does. */
export function ObjectGrid({ kinds = null, onPick, columns, draggable, chosen, onDragged, onDouble, edited }: { edited?: boolean; kinds?: string[] | null; onPick: (o: Known) => void; columns: number; draggable?: boolean; chosen?: string; onDragged?: () => void; onDouble?: (o: Known) => void }) {
  useEditor(); const byName = React.useContext(ByName), [q, setQ] = React.useState(keep.q), [group, setGroup] = React.useState(kinds ? "" : keep.group); if (!kinds) keep = { q, group };
  React.useEffect(() => { void readOwnModels(); }, [ed.game, ed.game?.modFiles.size]);
  if (group && group !== "edited" && !groupsNow().some(([id]) => id === group) || group === "edited" && !edited) setGroup("");
  const all = knownList(), counts = React.useMemo(() => countGroups(q, kinds), [q, all, kinds?.join()]), list = React.useMemo(() => findObjects(q, group, kinds), [q, group, all, kinds?.join()]), rows: Known[][] = []; for (let i = 0; i < list.length; i += columns) rows.push(list.slice(i, i + columns));
  usePreviewsAhead(React.useMemo(() => list.filter((o) => PICTURED.includes(o.kind)).map((o) => o.name), [list]));
  const elsewhere = q && !list.length ? counts.get("") || 0 : 0, typed = q.trim(), own = byName && /^\w{3,}$/.test(typed) && !all.some((o) => o.name.toLowerCase() === typed.toLowerCase());
  return <div className="flex min-h-0 flex-1">
    <Categories value={group} onChange={setGroup} counts={counts} edited={edited} />
    <Grip id="categories" min={130} max={45} />
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="relative shrink-0 border-b p-2"><Search className="absolute left-4.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input data-catalogue-search autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={group ? `Find in ${(groupLabel(group) || "these").toLowerCase()}` : "Find (e.g. goomba, planet, launch star)"} aria-label="Find an object" className="h-8 pl-7 text-xs" /></div>
      {list.length ? <VirtualRows items={rows} rowHeight={112} overscan={2} resetKey={`${q}|${group}`} className="min-h-0 flex-1 overflow-y-auto p-1.5" row={(r, i) => <div key={i} className="grid h-[112px] gap-1.5 pb-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{r.map((o) => <Tile key={`${o.kind}${o.name}`} o={o} onPick={onPick} draggable={draggable} onDragged={onDragged} onDouble={onDouble} on={chosen === o.name} />)}</div>} />
        : <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-xs text-muted-foreground"><span>Nothing with this name{group ? " in this category" : ""}.</span>{elsewhere > 0 && <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setGroup("")}>Show the {elsewhere} in the other categories</Button>}</div>}
      {own && <button type="button" data-by-name onClick={() => byName(typed)} className="flex h-8 shrink-0 cursor-pointer items-center gap-2 border-t px-3 text-left text-xs text-muted-foreground hover:bg-accent hover:text-foreground"><TextCursorInput className="size-3.5" />Use the name “{typed}” as it is</button>}
    </div>
  </div>;
}
function Tile({ o, onPick, draggable, on, onDragged, onDouble }: { o: Known; onPick: (o: Known) => void; draggable?: boolean; on?: boolean; onDragged?: () => void; onDouble?: (o: Known) => void }) {
  const start = (e: React.DragEvent) => {
    e.dataTransfer.setData("text/x-object", JSON.stringify({ kind: o.kind, name: o.name, values: o.values })); e.dataTransfer.effectAllowed = "copy";
    const blank = document.createElement("canvas"); blank.width = blank.height = 1; e.dataTransfer.setDragImage(blank, 0, 0); void ed.startPlacing(o.kind, o.name, o.values, true);
    setTimeout(() => { document.documentElement.dataset.dragging = "1"; }); // the window steps aside (app.css) but stays, or the drag would lose its source
  };
  return <Hint title={o.title} text={`${o.text ? `${o.text} ` : ""}(${o.name}${o.count ? `, used ${o.count} times in the game` : ""})`} side="right" hoverable={false}>
    <button type="button" data-object={o.name} draggable={draggable} onDragStart={start} onDragEnd={() => { delete document.documentElement.dataset.dragging; if (ed.viewport?.placing?.dragged) ed.viewport.stopPlacing(); onDragged?.(); }} onClick={() => onPick(o)} onDoubleClick={() => onDouble?.(o)} className={cn("flex min-w-0 cursor-pointer flex-col items-stretch gap-1 rounded-md border bg-card p-1 text-left hover:border-foreground/30", on && "ring-2 ring-ring", ed.placing?.name === o.name && "border-primary")}>
      <ObjectPicture o={o} className="h-[68px] w-full" /><span className="line-clamp-2 px-0.5 text-[10.5px] leading-tight">{o.title}</span>
    </button></Hint>;
}
/** What an object is: a 3D view of it to turn around, a description and its options. */
export function AboutObject({ o, children, edit = true }: { o: Known; children?: React.ReactNode; edit?: boolean }) {
  const [busy, setBusy] = React.useState(false), text = aboutObject(o), options = optionsOf(o);
  return (
    <aside data-about={o.name} className="flex min-h-0 flex-1 flex-col gap-3 text-xs">
      <ObjectStage kind={o.kind} name={o.name} values={o.values} className="h-[clamp(180px,34vh,300px)] w-full shrink-0" fallback={<ObjectPicture o={o} className="size-12 bg-transparent" />} />
      <div className="shrink-0"><div className="flex items-center gap-1"><span className="min-w-0 flex-1 text-sm font-semibold">{o.title}</span>{edit && <Hint title="Edit its description" text="Its name in the lists, its category, what it does and what its options mean."><Button size="icon" variant="ghost" className="size-6" aria-label="Edit its description" data-edit-description onClick={() => void dialogs.open("objectDatabase", { name: o.name, kind: o.kind })}><PencilLine className="size-3.5" /></Button></Hint>}</div><div className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-muted-foreground"><span className="font-mono">{o.name}</span><span>{o.mine ? "Custom · " : ""}{groupLabel(o.group)}</span>{o.count > 0 && <span>{o.count === 1 ? "used once in the game" : `used ${o.count} times in the game`}</span>}</div></div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
        <p className="m-0 whitespace-pre-line leading-relaxed">{text.main}</p>
        {text.general && <p className="m-0 leading-relaxed text-muted-foreground">{text.general}</p>}
        {!text.known && !ed.databaseReady && <Button size="sm" variant="outline" className="h-7 shrink-0 self-start text-xs" disabled={busy} onClick={async () => { setBusy(true); await ed.syncObjects(); setBusy(false); }}><RefreshCw className={cn(busy && "animate-spin")} />Download the descriptions</Button>}
        {options.length > 0 && <div><div className="mb-1.5 font-semibold">Options</div><dl className="m-0 flex flex-col gap-2">{options.map(([label, help], i) => <div key={i}><dt>{label}</dt>{help && <dd className="m-0 mt-0.5 leading-relaxed text-muted-foreground">{help}</dd>}</div>)}</dl></div>}
      </div>
      {children}
    </aside>
  );
}
/** The grid on the left and, for the object clicked, its 3D view, what it is and the button that uses it. */
export function ObjectChooser({ kinds = null, start, action, icon: Icon = Plus, draggable, onDone }: { kinds?: string[] | null; start?: Known | null; action: string; icon?: LucideIcon; draggable?: boolean; onDone: (o?: Known) => void }) {
  useEditor(); const details = ed.settings.objectDetails !== false, [picked, setChosen] = React.useState<Known | null>(start || null), chosen = picked && (knownList().find((x) => x.kind === picked.kind && x.name === picked.name) || picked);
  const byName = async (name: string) => { const o = await dialogs.open<Known>("addByName", { name, kind: kinds?.length === 1 ? kinds[0] : undefined }); if (o) onDone(o); };
  return <ByName.Provider value={byName}><div className="flex min-h-0 flex-1 gap-4">
    <div className="flex min-w-0 flex-1 rounded-md border"><ObjectGrid kinds={kinds} columns={details ? 4 : 7} draggable={draggable} chosen={chosen?.name} onPick={(o) => (details ? setChosen(o) : onDone(o))} onDouble={(o) => onDone(o)} onDragged={() => onDone()} /></div>
    {details && <Grip id="object-about" of="after" gap={4} min={240} />}
    {details && <div className="flex w-[340px] shrink-0 flex-col">{chosen ? <AboutObject o={chosen}><Button data-add-chosen className="w-full shrink-0" onClick={() => onDone(chosen)}><Icon />{action}</Button></AboutObject> : <div className="flex h-[clamp(180px,34vh,300px)] flex-col items-center justify-center gap-2 rounded-md border p-4 text-center text-xs text-muted-foreground"><Rotate3d className="size-6 opacity-60" />Click an object to see it in 3D and read what it is.</div>}</div>}
  </div></ByName.Provider>;
}
/** The window behind "Add > Object". A click shows what the object is and the Add button; without
 *  descriptions (Settings) it is added at once. Dragging one into the view always works. */
export function AddObject({ group, close }: { group?: string; close: (v?: any) => void }) {
  useEditor(); React.useState(() => { if (group !== undefined) keep = { q: "", group }; });
  const zones = [...ed.stage.zones.keys()] as string[], layers = ed.stage.zones.get(ed.zone)?.layers || ["Common"], details = ed.settings.objectDetails !== false;
  React.useEffect(() => () => { delete document.documentElement.dataset.dragging; }, []);
  return <>
    <DialogHeader><DialogTitle>Add an object</DialogTitle><DialogDescription>{details ? "Click one to turn it around and read what it is. Double-click it, or drag it straight into the view, to add it." : "Click one, then click where it goes. Or drag it straight into the view."}</DialogDescription></DialogHeader>
    <div data-add-objects className="flex min-h-0 flex-1"><ObjectChooser action="Add" draggable onDone={(o) => close(o)} /></div>
    <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
      <span className="shrink-0">Goes into</span>
      {zones.length > 1 && <SelectBox value={ed.zone!} onChange={(e) => { ed.zone = e.target.value; ed.notify(); }} className="h-8 w-52" aria-label="Zone for new objects">{zones.map((z) => <option key={z} value={z}>{zoneTitle(z)}</option>)}</SelectBox>}
      <SelectBox value={ed.layer} onChange={(e) => { ed.layer = e.target.value; ed.notify(); }} className="h-8 w-44" aria-label="Layer for new objects">{layers.map((l: string) => <option key={l} value={l}>{l === "Common" ? "Always there" : layerLabel(l)}</option>)}</SelectBox>
      <span className="flex-1" /><Button size="sm" variant="ghost" data-open-by-name onClick={async () => { const o = await dialogs.open("addByName"); if (o) close(o); }}><TextCursorInput />By name…</Button><Button size="sm" variant="ghost" data-open-database onClick={() => void dialogs.open("objectDatabase")}><BookOpenText />Object database…</Button><Button size="sm" variant="outline" onClick={() => { close(); void dialogs.open("importModel"); }}><FileUp />My 3D model…</Button>
    </div>
  </>;
}

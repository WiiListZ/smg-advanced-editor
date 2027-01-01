// The path a thing follows, always in sight in the Inspector, under what it says.
// For a path, the things that follow it.
import * as React from "react";
import { Check, ChevronDown, Plus, Route } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Hint } from "@/app/common";
import { ed, type Entry } from "@/app/editor";
import { FieldRow } from "@/app/fields";
import { colorOf } from "../../../js/data/colors.js";
import { givePaths, mustFollow } from "../../../js/core/paths.js";
import { iconOf } from "./icons";

const FIELD = "CommonPath_ID";
export const hasPathBox = (list: Entry[]) => list.every((e) => e.kind !== "path" && e.kind !== "point" && e.table.has(FIELD) && e.zone === list[0].zone);
const followers = (zone: any, id: number) => zone.items().filter((i: any) => i.kind !== "path" && i.row[FIELD] === id) as any[];

/** A path that begins at the first thing and goes where it looks, linked to all of them in one step to undo. */
function newPath(list: Entry[]) {
  const v = ed.viewport, others = list.slice(1);
  try { ed.game.history.join(() => { const [p] = givePaths(ed.game, [list[0]], "Add a path"); if (others.length) ed.setValues(others.map((entry) => ({ entry, values: { [FIELD]: p.l_id } })), "Add a path"); }); v.sync(); if (!v.show.path) ed.setShow("path", true); v.select(list.map((e) => v.keyOfRow(e.row))); } catch (err) { ed.fail("The path could not be added", err); }
}

/** The name somebody gave to a path; the ones of the game are only numbers. */
const ownName = (p: any) => { const n = String(p.row.name || "").trim(); return !n || /^(未入力|Path )\d*$/.test(n) ? "" : n; };
const pathLabel = (p: any) => `${ed.titleOf(p)}${ownName(p) ? ` · ${ownName(p)}` : ""}`;
/** Every word somewhere in the text; the path with exactly that number comes first. */
const find = (text: string, search: string) => { const q = search.trim().toLowerCase(); return !q ? 1 : text.toLowerCase().startsWith(`path ${q} `) ? 1 : q.split(/\s+/).every((w) => text.toLowerCase().includes(w)) ? 0.5 : 0; };
/** The paths of a zone in a list that can be searched: by number, by name, or by what follows them. */
function PathPicker({ zone, paths, value, label, onValue }: { zone: any; paths: any[]; value: number | null; label: string; onValue: (id: number) => void }) {
  const [open, setOpen] = React.useState(false), [q, setQ] = React.useState(""), typed = /^\d{1,9}$/.test(q.trim()) ? Number(q) : -1, free = typed >= 0 && !paths.some((p) => p.row.l_id === typed), pick = (id: number) => { setOpen(false); setQ(""); if (id !== value) onValue(id); }, users = React.useMemo(() => { const m = new Map<number, string[]>(); if (open) for (const i of zone.items()) if (i.kind !== "path" && i.row[FIELD] >= 0) { const l = m.get(i.row[FIELD]) || [], n = ed.titleOf(i); if (!l.includes(n)) l.push(n); m.set(i.row[FIELD], l); } return m; }, [open, zone, paths]);
  return <Popover open={open} onOpenChange={(v) => { setOpen(v); setQ(""); }}>
    <PopoverTrigger asChild><button type="button" role="combobox" aria-label="Path" aria-expanded={open} data-path-picker data-value={value ?? ""} className="flex h-7 min-w-0 flex-1 cursor-pointer items-center justify-between gap-1.5 rounded-md border border-input bg-background px-2 text-xs outline-none focus-visible:ring-1 focus-visible:ring-ring"><span className="truncate">{label}</span><ChevronDown className="size-4 shrink-0 opacity-50" /></button></PopoverTrigger>
    <PopoverContent align="start" className="w-72 p-0" onKeyDown={(e) => { if (e.key !== "Escape") e.stopPropagation(); }}><Command filter={find}><CommandInput value={q} onValueChange={setQ} placeholder="Name, any number or what follows it" aria-label="Find a path" className="h-9 text-xs" /><CommandList className="max-h-72 p-1">
      {!free && <CommandEmpty>No path matches.</CommandEmpty>}{free && <CommandItem value={`Path ${typed} `} data-path-number={typed} className="text-xs" onSelect={() => pick(typed)}><Check className="invisible !size-3.5" /><span>Use number {typed}</span><span className="ml-auto pl-2 text-[11px] text-muted-foreground">no path has it yet</span></CommandItem>}<CommandItem value="None" data-path-option={-1} className="text-xs" onSelect={() => pick(-1)}><Check className={value === -1 ? "!size-3.5" : "invisible !size-3.5"} />None</CommandItem>
      {paths.map((p) => { const id = p.row.l_id, who = users.get(id) || []; return <CommandItem key={id} value={`Path ${id} ${p.row.name || ""} ${who.join(" ")}`} data-path-option={id} className="text-xs" onSelect={() => pick(id)}><Check className={value === id ? "!size-3.5" : "invisible !size-3.5"} /><span className="shrink-0">Path {id}</span>{ownName(p) && <span className="truncate font-medium">{ownName(p)}</span>}<span className="ml-auto truncate pl-2 text-[11px] text-muted-foreground">{who.length ? `${who.slice(0, 2).join(", ")}${who.length > 2 ? ", …" : ""}` : p.row.usage === "Camera" ? "cameras" : "nothing"}</span></CommandItem>; })}
    </CommandList></Command></PopoverContent>
  </Popover>;
}

export function PathBox({ list }: { list: Entry[] }) {
  const e = list[0], id = e.row[FIELD] as number, mixed = list.some((x) => x.row[FIELD] !== id), paths = e.zone.items("path") as any[], p = !mixed && id >= 0 ? paths.find((x) => x.row.l_id === id) : null, lost = !mixed && id >= 0 && !p;
  const points = p ? e.zone.pointsOf(p.row)?.rows.length || 0 : 0, others = p ? followers(e.zone, id).filter((i) => !list.some((x) => x.row === i.row)).length : 0;
  const set = (v: number) => ed.setValues(list.map((entry) => ({ entry, values: { [FIELD]: v } })), v < 0 ? "Follow no path" : "Follow a path");
  const help = mixed ? "They follow different paths." : lost ? "This zone has no such path." : p ? `${points} ${points === 1 ? "point" : "points"}${p.row.closed === "CLOSE" ? ", closed" : ""}.${others ? ` ${others === 1 ? "Another thing follows" : `${others} other things follow`} it too.` : ""}` : mustFollow(ed.game.id, e.row.name) ? "The game stops when this has no path to follow." : "It follows no path. Not every object can follow one.";
  return <FieldRow label="Path" help={help} action={p && <button type="button" data-new-path className="cursor-pointer text-[11px] text-muted-foreground hover:text-foreground" onClick={() => newPath(list)}>New path</button>}>
    <div className="flex items-center gap-1.5" data-path-box={mixed ? "mixed" : p ? "path" : lost ? "lost" : "none"}>
      <PathPicker zone={e.zone} paths={paths} value={mixed ? null : id} label={mixed ? "different" : lost ? `Path ${id}, not there` : p ? pathLabel(p) : "None"} onValue={set} />
      {p ? <Hint title="Show the path" text="Selects it, to move its points, add others or turn it around."><Button size="sm" variant="secondary" className="h-7 shrink-0 gap-1.5 px-2.5 text-xs" data-show-path onClick={() => ed.select([p], { focus: true })}><Route />Show it</Button></Hint>
        : <Hint title="New path" text="It begins here and goes where this looks. Then move its points and add others."><Button size="sm" variant="secondary" className="h-7 shrink-0 gap-1.5 px-2.5 text-xs" data-new-path onClick={() => newPath(list)}><Plus />New path</Button></Hint>}
    </div>
  </FieldRow>;
}

/** What follows the selected path. */
export function Followers({ e }: { e: Entry }) {
  const list = followers(e.zone, e.row.l_id), [all, setAll] = React.useState(false);
  return <FieldRow label="Followed by" help={list.length ? undefined : "Nothing yet. Select an object and choose this path under Path."}><div className="flex flex-col gap-0.5" data-followers={list.length}>
    {(all ? list : list.slice(0, 6)).map((i, n) => { const I = iconOf(i.kind, i.row.name); return <button key={n} type="button" onClick={() => ed.select([i], { focus: true })} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs hover:bg-accent"><I className="size-3.5 shrink-0" style={{ color: colorOf(i.kind, i.row) }} /><span className="truncate">{ed.titleOf(i)}</span></button>; })}
    {!all && list.length > 6 && <button type="button" className="cursor-pointer self-start text-[11px] text-muted-foreground hover:text-foreground" onClick={() => setAll(true)}>{list.length - 6} more</button>}
  </div></FieldRow>;
}

/** The path a point is of, and what follows it. */
export function OfPath({ e }: { e: Entry }) {
  const p = e.path!, n = p.zone.pointsOf(p.row)?.rows.length || 0;
  return <><FieldRow label="Path" help={`Point ${(e.index ?? 0) + 1} of ${n}${p.row.closed === "CLOSE" ? ", closed" : ""}.`}><div className="flex items-center gap-1.5" data-of-path={p.row.l_id}>
    <span className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md border border-input bg-background px-2 text-xs"><Route className="size-3.5 shrink-0" style={{ color: colorOf("path", p.row) }} /><span className="truncate" title={pathLabel(p)}>{pathLabel(p)}</span></span>
    <Hint title="Select the path" text="All of it: its name, its options and every point."><Button size="sm" variant="secondary" className="h-7 shrink-0 gap-1.5 px-2.5 text-xs" data-select-path onClick={() => ed.select([p], { focus: true })}><Route />Show it</Button></Hint>
  </div></FieldRow><Followers e={p} /></>;
}

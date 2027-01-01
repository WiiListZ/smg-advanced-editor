// Pieces of the window of Galaxy Level Engine: choosing galaxies, stars and start points, lists of
// entries, and the conditions that can stand on almost everything.
import * as React from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Row, useJob } from "@/app/common";
import { ed } from "@/app/editor";
import { Choice, Flag, ScrubNumber } from "@/app/fields";
import { useMedia } from "@/app/media";
import { PickText, type PickOption } from "@/app/pick-text";
import { addRow, checkWords, readChecks, readValue, removeRow, setRow, startsOf, writeChecks } from "../../../js/core/gle.js";
import { starsOf } from "../../../js/core/make-galaxy.js";
import { zoneTitle } from "../../../js/core/names.js";
import { GAME_FLAGS } from "../../../js/data/gle.js";

export const galaxyTitle = (n: string) => (!n ? "" : n === "FileSelect" ? "The title screen" : ed.galaxyTitle(n));
export const words = {
  star: (g: string, n: number) => `${galaxyTitle(g)}, star ${n}`,
  value: (v: any) => [v.title, v.galaxy ? `${galaxyTitle(v.galaxy)}, ${v.id === "silver" ? `star ${v.no}, number ${v.index}` : v.id === "chimpHigh" || v.id === "chimpLow" ? `star ${v.no}` : `number ${v.no}`}` : v.id === "event" || v.id.startsWith("race") ? `number ${v.no}` : ""].filter(Boolean).join(": "),
};
export const useStars = (galaxy: string) => useJob(async () => (galaxy ? starsOf(ed.game, galaxy) as Promise<number[]> : []), [galaxy, ed.stages, ed.gle]).value || [];
/** Galaxies to choose from, the ones the game knows first. */
export function galaxyOptions(): PickOption[] {
  const known = new Set(ed.gle!.registered.map((n) => n.toLowerCase())), all = ed.stages.galaxies.map((s: any) => s.name as string).filter((n) => !/^WorldMap0\d/.test(n)), list = (yes: boolean, group: string) => all.filter((n) => known.has(n.toLowerCase()) === yes).map((n) => ({ value: n, title: galaxyTitle(n), note: n, group })); return [...list(true, "In the mod's game"), ...list(false, "Not registered yet")];
}
/** Where a warp can lead besides the galaxies. */
export const TITLE = "FileSelect", ELSEWHERE: PickOption[] = [{ value: TITLE, title: "The title screen", note: "The game ends: back to where a file is chosen", group: "Out of the game" }];
export function GalaxyBox({ value, onValue, label = "Galaxy", none = null, extra = [] }: { value: string; onValue: (v: string) => void; label?: string; none?: string | null; extra?: PickOption[] }) {
  return <PickText name={label} value={value} options={() => [...extra, ...galaxyOptions()]} none={none} title={extra.find((o) => o.value === value)?.title || galaxyTitle(value) || undefined} onValue={onValue} />;
}
/** any: what -1 stands for; without it only a star can be chosen. */
export function StarBox({ galaxy, value, onValue, any, label = "Star" }: { galaxy: string; value: number; onValue: (v: number) => void; any?: string; label?: string }) {
  const stars = useStars(galaxy); return <Choice name={label} number value={value} options={[...(any ? [[-1, any] as [number, string]] : []), ...stars.map((n) => [n, `${n}: ${ed.starTitle(galaxy, n)}`] as [number, string])]} onValue={onValue} />;
}
export function StartBox({ galaxy, zone, no, onValue }: { galaxy: string; zone: string; no: number; onValue: (zone: string, no: number) => void }) {
  const list = (useJob(async () => (galaxy ? startsOf(ed.game, galaxy) : []), [galaxy, ed.game.history.version]).value || []) as { zone: string; no: number }[], own = zone === galaxy ? "" : zone || "", now = `${own}|${no}`, name = (z: string, n: number) => `Start ${n}${z ? ` in ${zoneTitle(z)}` : ""}`;
  return <SelectBox className="h-7 w-full" aria-label="Start point" value={now} onChange={(e) => { const [z, n] = e.target.value.split("|"); onValue(z, Number(n)); }}>{list.map((s) => <option key={`${s.zone}|${s.no}`} value={`${s.zone}|${s.no}`}>{name(s.zone, s.no)}</option>)}{!list.some((s) => s.zone === own && s.no === no) && <option value={now}>{name(own, no)} (missing)</option>}</SelectBox>;
}
export function TrackBox({ value, onValue, label = "Music", none }: { value: string; onValue: (v: string) => void; label?: string; none: string }) {
  const m = useMedia(), options = React.useMemo(() => ((m?.music?.tracks || []) as string[]).map((id) => ({ value: id, group: /^MBGM/.test(id) ? "Short pieces" : "Music" })), [m]); return <PickText name={label} value={value} none={none} options={options} onValue={onValue} />;
}

/** The place a warp leads to: columns shared by several tables. */
export function Where({ table, row, label, anyStar = "The star menu", rest = true }: { table: any; row: any; label: string; anyStar?: string; rest?: boolean }) {
  const set = (v: any, key?: string) => setRow(ed.game, table, row, v, label, key), [more, setMore] = React.useState(false), used = (row.ResultPathId ?? -1) >= 0 || (row.EntryPathId ?? -1) >= 0;
  return <>
    <Row label="Leads to"><GalaxyBox value={row.GalaxyName} extra={anyStar ? ELSEWHERE : []} onValue={(GalaxyName) => set({ GalaxyName, ZoneName: "", MarioNo: 0, ...(GalaxyName === TITLE ? { ScenarioNo: 1 } : {}) })} /></Row>
    {row.GalaxyName !== TITLE && <><Row label="Star" text={anyStar ? "Which star is played there, or the menu where the player chooses." : "The star that is played there."}><StarBox galaxy={row.GalaxyName} value={row.ScenarioNo} any={anyStar || undefined} onValue={(ScenarioNo) => set({ ScenarioNo })} /></Row>
    <Row label="Start point" text="Where Mario appears. The game stops when the start point does not exist in that star."><StartBox galaxy={row.GalaxyName} zone={row.ZoneName} no={row.MarioNo ?? 0} onValue={(ZoneName, MarioNo) => set({ ZoneName, MarioNo })} /></Row></>}
    {rest && <Row label="Who plays"><Choice name="Who plays" number value={row.Player ?? -1} options={[[-1, "Whoever is playing"], [0, "Mario"], [1, "Luigi"], [2, "The other one"]]} onValue={(Player) => set({ Player })} /></Row>}
    {rest && (more || used ? <><Row label="Path -2 is" text="Things that follow the path with the ID -2 follow this one, for instance the way a star comes back on."><ScrubNumber name="ResultPathId" int min={-1} value={row.ResultPathId ?? -1} onValue={(ResultPathId, k) => set({ ResultPathId }, k)} /></Row><Row label="Path -3 is" text="Things that follow the path with the ID -3 follow this one, for instance the way Mario arrives on."><ScrubNumber name="EntryPathId" int min={-1} value={row.EntryPathId ?? -1} onValue={(EntryPathId, k) => set({ EntryPathId }, k)} /></Row></> : <button type="button" className="cursor-pointer self-start py-1 text-left text-[11.5px] text-muted-foreground underline" onClick={() => setMore(true)}>Paths for the arrival</button>)}
  </>;
}

/** The conditions of a row, one below the other. All of them must be met. */
export function Checks({ table, row, title = "Only when", none = "Always.", invert }: { table: any; row: any; title?: string; none?: string; invert?: boolean }) {
  const c = readChecks(row) as any, save = (patch: any, key?: string) => setRow(ed.game, table, row, writeChecks(row, { ...c, ...patch }), "Change what is needed", key), first = ed.gle!.registered[0] || ed.stages.galaxies[0]?.name || "", values = (ed.gle!.system.GameEventValueTable?.rows || []) as any[];
  const [open, setOpen] = React.useState<{ stars?: boolean; medals?: boolean }>({}); React.useEffect(() => setOpen({}), [row]);
  const at = (list: any[], i: number, v: any) => list.map((x, j) => (j === i ? v : x)), without = (list: any[], i: number) => list.filter((_, j) => j !== i);
  const item = (key: string, head: string, body: React.ReactNode, remove: () => void) => <div key={key} data-check={head} className="flex items-start gap-2 rounded-md border bg-card px-2 py-1.5"><span className="w-[92px] shrink-0 pt-1.5 text-[11.5px] text-muted-foreground">{head}</span><div className="flex min-w-0 flex-1 flex-col gap-1">{body}</div><Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label={`Take away: ${head}`} onClick={remove}><X /></Button></div>;
  const list = [
    ...(c.stars > 0 || open.stars ? [item("stars", "Stars", <ScrubNumber name="PowerStarNum" int min={0} value={c.stars} onValue={(stars, k) => save({ stars }, k)} />, () => { setOpen((o) => ({ ...o, stars: false })); save({ stars: 0 }); })] : []),
    ...(c.medals > 0 || open.medals ? [item("medals", "Comet Medals", <ScrubNumber name="TicoCoinNum" int min={0} value={c.medals} onValue={(medals, k) => save({ medals }, k)} />, () => { setOpen((o) => ({ ...o, medals: false })); save({ medals: 0 }); })] : []),
    ...c.needs.map(([g, n]: [string, number], i: number) => item(`need${i}`, "This star", <><GalaxyBox value={g} onValue={(v) => save({ needs: at(c.needs, i, [v, 1]) })} /><StarBox galaxy={g} value={n} onValue={(v) => save({ needs: at(c.needs, i, [g, v]) })} /></>, () => save({ needs: without(c.needs, i) }))),
    ...c.flags.map((f: string, i: number) => item(`flag${i}`, "It happened", <PickText name="It happened" value={f} none={null} title={GAME_FLAGS.find(([n]) => n === f)?.[1]} options={GAME_FLAGS.map(([value, t]) => ({ value, title: t }))} onValue={(v) => save({ flags: at(c.flags, i, v) })} />, () => save({ flags: without(c.flags, i) }))),
    ...c.values.map(([n, least]: [string, number], i: number) => item(`value${i}`, "Saved value", <><PickText name="Saved value" value={n} none={null} title={words.value(readValue(n))} options={() => values.map((r) => ({ value: r.ValueName, title: words.value(readValue(r.ValueName)) }))} onValue={(v) => save({ values: at(c.values, i, [v, least]) })} /><div className="flex items-center gap-2 text-[11.5px] text-muted-foreground">at least<ScrubNumber name="EventValue" int value={least} onValue={(v, k) => save({ values: at(c.values, i, [n, v]) }, k)} /></div></>, () => save({ values: without(c.values, i) }))),
  ];
  return (
    <div className="flex flex-col gap-1.5" data-checks>
      <div className="flex min-h-7 items-center gap-2"><span className="min-w-0 flex-1 text-xs font-medium">{title}</span>
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline" className="h-7 text-xs font-normal" data-add-check><Plus />Condition</Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-60">
          {!(c.stars > 0) && <DropdownMenuItem onSelect={() => { setOpen((o) => ({ ...o, stars: true })); save({ stars: 1 }); }}>A number of stars</DropdownMenuItem>}{!(c.medals > 0) && ed.engine > 2 && <DropdownMenuItem onSelect={() => { setOpen((o) => ({ ...o, medals: true })); save({ medals: 1 }); }}>A number of Comet Medals</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => save({ needs: [...c.needs, [first, 1]] })}>One star of a galaxy</DropdownMenuItem><DropdownMenuItem onSelect={() => save({ flags: [...c.flags, GAME_FLAGS[0][0]] })}>Something that happened</DropdownMenuItem><DropdownMenuItem disabled={!values.length} onSelect={() => save({ values: [...c.values, [values[0].ValueName, 1]] })}>A saved value</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu></div>
      {list.length ? list : <p className="m-0 text-[11.5px] text-muted-foreground">{none}</p>}
      {invert && list.length > 0 && <label className="flex cursor-pointer items-center gap-2 text-xs"><Flag name="Invert" value={c.invert} onValue={(v) => save({ invert: v })} />The other way round: when this is not so</label>}
    </div>
  );
}
export const saysChecks = (row: any) => { const c = readChecks(row), w = checkWords(c, words); return w.length ? `${c.invert ? "Not with " : ""}${w.join(", ")}` : ""; };

export function Head({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return <div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h2 className="m-0 text-[14px] font-semibold">{title}</h2><p className="m-0 mt-0.5 max-w-[720px] text-xs leading-relaxed text-muted-foreground">{text}</p></div>{children && <div className="flex shrink-0 gap-1.5">{children}</div>}</div>;
}
/** A list of entries on the left, the chosen one on the right. */
export function Records({ table, rows = table.rows, name, title, note, add, addLabel = "New", empty, order, numbered, remove, children }: { table: any; rows?: any[]; name: string; title: (r: any, i: number) => React.ReactNode; note?: (r: any, i: number) => string; add?: () => any; addLabel?: string; empty: string; order?: boolean; numbered?: boolean; remove?: (r: any) => Promise<boolean>; children: (r: any, i: number) => React.ReactNode }) {
  const [chosen, setChosen] = React.useState<any>(null), row = rows.includes(chosen) ? chosen : rows[0] || null, i = rows.indexOf(row);
  const make = async () => { const v = await add!(); if (v) setChosen(addRow(ed.game, table, v, `New ${name}`)); };
  const move = (by: number) => { const other = rows[i + by]; if (!other) return; ed.edit(`Move ${name}`, [table], () => { const a = table.rows.indexOf(row), b = table.rows.indexOf(other); table.rows[a] = other; table.rows[b] = row; }); };
  return (
    <div className="flex min-h-0 items-start gap-4" data-records={name}>
      <div className="flex w-[38%] min-w-[220px] shrink-0 flex-col rounded-md border">
        <div className="max-h-[56vh] overflow-y-auto p-1">{rows.map((r, n) => <button key={n} type="button" data-record={n} aria-pressed={r === row} onClick={() => setChosen(r)} className={cn("flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-accent", r === row && "bg-accent")}>{numbered && <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{n}</span>}<span className="min-w-0 flex-1"><span className="block truncate text-xs">{title(r, n)}</span>{note?.(r, n) && <span className="block truncate text-[11px] text-muted-foreground">{note(r, n)}</span>}</span></button>)}{!rows.length && <p className="m-0 px-3 py-6 text-center text-xs text-muted-foreground">{empty}</p>}</div>
        {(add || row) && <div className="flex items-center gap-1 border-t p-1.5">{add && <Button size="sm" variant="outline" className="h-7 text-xs font-normal" data-new-record onClick={() => void make()}><Plus />{addLabel}</Button>}<span className="flex-1" />{order && row && <><Button size="icon" variant="ghost" className="size-7" aria-label="Move up" disabled={i <= 0} onClick={() => move(-1)}><ArrowUp /></Button><Button size="icon" variant="ghost" className="size-7" aria-label="Move down" disabled={i >= rows.length - 1} onClick={() => move(1)}><ArrowDown /></Button></>}{row && <Button size="icon" variant="ghost" className="size-7 text-destructive hover:text-destructive" aria-label="Delete" onClick={() => { const next = rows[i + 1] || rows[i - 1] || null; if (remove) return void remove(row).then((ok) => { if (ok) setChosen(next); }); setChosen(next); removeRow(ed.game, table, row, `Delete ${name}`); }}><Trash2 /></Button>}</div>}
      </div>
      <Grip id="gle-records" gap={4} min={220} />
      {row && <div key={table.rows.indexOf(row)} className="flex min-w-0 flex-1 flex-col gap-1">{children(row, i)}</div>}
    </div>
  );
}

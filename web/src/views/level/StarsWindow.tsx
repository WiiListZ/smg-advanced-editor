// The stars of the galaxy: which layers of which zone each one shows, comets and timers.
import * as React from "react";
import { Check, ChevronDown, Copy, Pencil, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TextIcon } from "@/views/text/balloon";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Empty, Hint } from "@/app/common";
import { StarGiver } from "./StarGiver";
import { LiveView, useStageStays, useWindowKeys } from "./LiveView";
import { Choice, FieldRow, Flag, ScrubNumber, TextValue } from "@/app/fields";
import { MusicMenu, renameGalaxy } from "@/app/media";
import { addStar, deleteStar, setStarKind, starTint } from "@/app/stars";
import { SCENARIO_FIELDS } from "../../../js/data/fields.js";
import { STAR_COLORS, STAR_TYPES } from "../../../js/data/gle.js";
import { zoneTitle } from "../../../js/core/names.js";
import { LAYERS, layerBit, layerLabel } from "../../../js/core/stage.js";

/** Red, Dark, Quick, Purple and Ghost are the colours Galaxy 1 gives its comets. Galaxy 2 draws them all yellow: the others are only to tell them apart. */
const COMET: Record<string, string> = { Red: "#ff3c3c", Dark: "#b4b4b4", Quick: "#ffb43c", Purple: "#963cff", Ghost: "#3c8cff", Mimic: "#3cdcff", Exterminate: "#ff6ebe", Black: "#c8a0ff" };
/** The comet star of the game's own text pictures, in the colour of this comet. */
const CometIcon = ({ comet, size = 25 }: { comet: string; size?: number }) => <span className="-mx-1 -my-1 inline-flex shrink-0" data-comet-icon={comet}><TextIcon value={53} size={size} tint={COMET[comet] || "#ffffff"} /></span>;
function CometMenu({ value, options, onValue }: { value: string; options: [string, string][]; onValue: (v: string) => void }) {
  const title = options.find(([v]) => v === value)?.[1] || value;
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><button type="button" data-field="Comet" aria-label="Comet" className="flex h-7 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-black/20 px-2 text-left text-xs hover:bg-accent/60">{value && <CometIcon comet={value} />}<span className="min-w-0 flex-1 truncate">{title}</span><ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /></button></DropdownMenuTrigger>
    <DropdownMenuContent align="start" className="min-w-60"><DropdownMenuRadioGroup value={value} onValueChange={(v) => v !== value && onValue(v)}>{options.map(([v, l]) => <DropdownMenuRadioItem key={v} value={v} data-comet={v || "none"} className="text-xs">{v ? <CometIcon comet={v} /> : <span className="w-5 shrink-0" />}{l}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent>
  </DropdownMenu>;
}
/** A time kept as seconds, written as hours, minutes and seconds. 0: no limit. */
function TimeLimit({ name, value, onValue }: { name: string; value: number; onValue: (v: number, key?: string) => void }) {
  const all = Math.max(0, value || 0), h = Math.floor(all / 3600), m = Math.floor(all / 60) % 60, s = all % 60;
  return <div className="flex min-w-0 flex-1 gap-1.5" data-time={name}><ScrubNumber name={`${name}_h`} label="h" int min={0} max={99} value={h} onValue={(v, k) => onValue(v * 3600 + m * 60 + s, k)} /><ScrubNumber name={`${name}_m`} label="min" int min={0} max={59} value={m} onValue={(v, k) => onValue(h * 3600 + v * 60 + s, k)} /><ScrubNumber name={`${name}_s`} label="s" int min={0} max={59} value={s} onValue={(v, k) => onValue(h * 3600 + m * 60 + v, k)} /></div>;
}
const TIMERS = ["CometLimitTimer", "LuigiModeTimer"];
export function StarsWindow({ close }: { close: (goesOn?: boolean) => void }) {
  useEditor(); useWindowKeys("stars"); const here = useStageStays(close); if (!here) return null;
  const stage = ed.stage, t = stage.scenarios, title = <DialogHeader><DialogTitle>Stars</DialogTitle><DialogDescription>The stars of {ed.galaxyTitle(stage.name)}, and what each one shows.</DialogDescription></DialogHeader>;
  if (!t?.rows.length) return <>{title}<Empty icon={Star} title="A zone has no stars of its own" text="Open the galaxy that uses this zone to choose what each star shows." /></>;
  const rows = [...t.rows].sort((a: any, b: any) => a.ScenarioNo - b.ScenarioNo) as any[], row = rows.find((r) => r.ScenarioNo === ed.scenario) || rows[0], no = row.ScenarioNo, name = stage.name;
  const set = (f: string, v: any, key?: string) => ed.edit(`Change star ${no}`, [t], () => { row[f] = v; }, key), field = (f: string) => (ed.gle && f === "PowerStarType" ? { ...(SCENARIO_FIELDS as any)[f], options: STAR_TYPES } : ed.gle && f === "PowerStarColor" ? { label: "Colour of the star", text: "", options: STAR_COLORS.map(([v, l]) => [v, l]) } : (SCENARIO_FIELDS as any)[f] || { label: f, text: "" });
  // The new star has a name from the start: the game stops at one without.
  const host = stage.playedIn(no);
  const remove = async () => { if (rows.length < 2) { toast.error("A galaxy needs at least one star"); return; } if (!(await dialogs.confirm({ title: `Delete star ${no}?`, description: `Its Power Star goes with it. The other objects of its layers stay in the galaxy.${no < rows.at(-1)!.ScenarioNo ? " The stars after it move up by one: the game counts them without gaps." : ""}`, confirmLabel: "Delete", destructive: true }))) return; await ed.during(`Deleting star ${no}`, () => deleteStar(no)); };
  const zones = [...stage.zones.values()].filter((z: any) => t.has(z.name)) as any[];
  const simple = ["AppearPowerStarObj", "Comet", "CometLimitTimer", "LuigiModeTimer", "PowerStarType", ...(ed.gle ? ["PowerStarColor"] : []), "IsHidden", "ScenarioName"].filter((f) => t.has(f));
  return (
    <>{title}<div className="grid min-h-0 flex-1 grid-cols-[290px_minmax(0,1fr)_minmax(0,1fr)] gap-5" data-stars>
      <div className="flex min-h-0 flex-col gap-1 overflow-y-auto border-r pr-4">
        {rows.map((r) => <button key={r.ScenarioNo} type="button" data-star={r.ScenarioNo} aria-pressed={r === row} onClick={() => ed.setScenario(r.ScenarioNo)} className={cn("flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent/70", r === row && "bg-primary/12 ring-1 ring-inset ring-primary/20")}><Star className="size-4 shrink-0 fill-current" style={{ color: starTint(r.ScenarioNo) }} /><span className="w-3 text-xs tabular-nums text-muted-foreground">{r.ScenarioNo}</span><span className="min-w-0 flex-1 truncate text-xs">{ed.starTitle(name, r.ScenarioNo)}</span>{r.Comet && <span className="flex shrink-0 items-center gap-1 text-[10.5px] text-muted-foreground"><CometIcon comet={r.Comet} />{field("Comet").options.find((o: any) => o[0] === r.Comet)?.[1].split(" (")[0] || r.Comet}</span>}</button>)}
        <div className="flex gap-1.5 pt-2"><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => void addStar(row)}><Copy />New from this one</Button><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => renameGalaxy(name)}><Pencil />Rename…</Button><Button size="icon" variant="ghost" className="ml-auto size-7 text-destructive hover:text-destructive" aria-label="Delete this star" onClick={() => void remove()}><Trash2 /></Button></div>
      </div>
      <div className="flex min-h-0 flex-col gap-3.5 overflow-y-auto p-0.5 pr-2" data-star-settings={no}>
        <div className="text-[13px] font-semibold">Star {no}: {ed.starTitle(name, no)}</div>
        <FieldRow label="Music"><MusicMenu name={name} star={no} /></FieldRow>
        <FieldRow label="Stars it gives" help="Which stars Mario can take here. A hidden star is given beside the normal one."><div className="flex flex-wrap gap-2.5">{Array.from({ length: 8 }, (_, i) => <label key={i} className="flex cursor-pointer items-center gap-1 text-xs"><Checkbox checked={!!(row.PowerStarId & (1 << i))} onCheckedChange={(v) => set("PowerStarId", v === true ? row.PowerStarId | (1 << i) : row.PowerStarId & ~(1 << i))} />{i + 1}</label>)}</div></FieldRow>
        {simple.map((f) => { const i = field(f), text = [1, 6].includes(t.field(f).type); if (f === "AppearPowerStarObj") return <StarGiver key={`${f}${no}`} row={row} set={(v) => set(f, v)} close={close} />; if (f === "Comet") return <FieldRow key={f} label={i.label} help={i.text}><CometMenu value={row[f] || ""} options={i.options} onValue={(v) => set(f, v)} /></FieldRow>; if (TIMERS.includes(f)) { const both = f === "CometLimitTimer" && t.has("LuigiModeTimer"), same = both && row.LuigiModeTimer === row.CometLimitTimer; return <FieldRow key={f} label={i.label} help="Hours, minutes and seconds. All at 0: no limit."><TimeLimit name={f} value={row[f]} onValue={(v, k) => set(f, v, k)} />{both && <Button size="sm" variant="outline" data-same-for-luigi className="h-7 self-start text-xs font-normal" disabled={same} onClick={() => set("LuigiModeTimer", row.CometLimitTimer)}>{same ? <Check /> : <Copy />}{same ? "Luigi has the same time" : "Same time for Luigi"}</Button>}</FieldRow>; } return i.type === "flag" ? <FieldRow key={f} label={i.label} help={i.text} inline><Flag name={f} value={!!row[f]} onValue={(v) => set(f, v ? 1 : 0)} /></FieldRow> : <FieldRow key={f} label={i.label} help={i.text}>{i.options ? <Choice name={f} number={typeof i.options[0]?.[0] === "number"} value={row[f]} options={i.options} onValue={(v) => (f === "PowerStarType" ? void setStarKind(row, v) : set(f, v))} /> : text ? <TextValue name={f} value={row[f]} onValue={(v) => set(f, v)} /> : <ScrubNumber name={f} int min={0} value={row[f]} onValue={(v, k) => set(f, v, k)} />}</FieldRow>; })}
      </div>
      <div className="flex min-h-0 flex-col gap-3">
        <LiveView className="h-[230px] w-full" />
        <div className="min-h-0 flex-1 overflow-y-auto"><h3 className="m-0 text-[13px] font-semibold">What this star shows</h3>
        {host !== no && <div className="mt-1.5 flex flex-col items-start gap-2" data-star-host={host}><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{row.PowerStarType === "Hidden" ? "A hidden" : "A green"} star shows nothing of its own: Mario finds it in star {host}, with everything that star shows.</p><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => ed.setScenario(host)}>Go to star {host}</Button></div>}
        {host === no && <><p className="mb-3 mt-1.5 text-[11px] leading-relaxed text-muted-foreground">Every zone has layers: groups of things shown only in some stars. "Always" is shown in every star. A dot means the layer holds something.</p>
          <div className="flex flex-col gap-2.5">{zones.map((z) => <Layers key={z.name} zone={z} no={no} row={row} />)}</div></>}
        </div>
      </div>
    </div></>
  );
}
function Layers({ zone, no, row }: { zone: any; no: number; row: any }) {
  const stage = ed.stage, filled = new Set(zone.items().map((i: any) => i.layer));
  return (
    <div data-layers={zone.name}><div className="mb-1 truncate text-[11.5px]">{zoneTitle(zone.name)}</div>
      <div className="flex flex-wrap gap-0.5">{LAYERS.filter((l) => l !== "Common").map((l) => { const on = !!((row[zone.name] >> layerBit(l)) & 1), has = filled.has(l); return <Hint key={l} title={`${zoneTitle(zone.name)}, ${layerLabel(l)}`} text={`${on ? "Shown" : "Not shown"} in star ${no}. ${has ? `${zone.items().filter((i: any) => i.layer === l).length} things.` : "It is empty."}`} hoverable={false}><button type="button" aria-pressed={on} aria-label={`${zone.name} ${l}`} onClick={() => stage.setLayer(zone.name, l, no, !on)} className={cn("relative flex size-5 cursor-pointer items-center justify-center rounded border text-[10px]", on ? "border-sky-400/60 bg-sky-400/25 text-foreground" : "border-border text-muted-foreground hover:border-foreground/40", !has && !on && "opacity-45")}>{l.slice(-1)}{has && <span className="absolute -right-px -top-px size-1.5 rounded-full bg-[#ffd84a]" />}</button></Hint>; })}</div>
    </div>
  );
}

// The stars of the galaxy: which layers of which zone each one shows, comets and timers.
import * as React from "react";
import { ChevronRight, Copy, Pencil, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Empty, Hint } from "@/app/common";
import { Choice, FieldRow, Flag, ScrubNumber, TextValue } from "@/app/fields";
import { MusicMenu, renameGalaxy } from "@/app/media";
import { addStar, deleteStar, setStarKind, starTint } from "@/app/stars";
import { SCENARIO_FIELDS } from "../../../js/data/fields.js";
import { STAR_COLORS, STAR_TYPES } from "../../../js/data/gle.js";
import { zoneTitle } from "../../../js/core/names.js";
import { LAYERS, layerBit, layerLabel } from "../../../js/core/stage.js";

const COMET: Record<string, string> = { Red: "#ff6b5e", Purple: "#c58bff", Dark: "#9aa4b5", Exterminate: "#7fd6ff", Mimic: "#6f8cff", Quick: "#ffd27a", Ghost: "#d9e4ff", Black: "#b78bff" };
export function StarsPanel() {
  useEditor(); const stage = ed.stage, t = stage.scenarios, [open, setOpen] = React.useState(true);
  if (!t?.rows.length) return <Empty icon={Star} title="A zone has no stars of its own" text="Open the galaxy that uses this zone to choose what each star shows." />;
  const rows = [...t.rows].sort((a: any, b: any) => a.ScenarioNo - b.ScenarioNo) as any[], row = rows.find((r) => r.ScenarioNo === ed.scenario) || rows[0], no = row.ScenarioNo, name = stage.name;
  const set = (f: string, v: any, key?: string) => ed.edit(`Change star ${no}`, [t], () => { row[f] = v; }, key), field = (f: string) => (ed.gle && f === "PowerStarType" ? { ...(SCENARIO_FIELDS as any)[f], options: STAR_TYPES } : ed.gle && f === "PowerStarColor" ? { label: "Colour of the star", text: "", options: STAR_COLORS.map(([v, l]) => [v, l]) } : (SCENARIO_FIELDS as any)[f] || { label: f, text: "" });
  // The new star has a name from the start: the game stops at one without.
  const host = stage.playedIn(no);
  const remove = async () => { if (rows.length < 2) { toast.error("A galaxy needs at least one star"); return; } if (!(await dialogs.confirm({ title: `Delete star ${no}?`, description: `Its Power Star goes with it. The other objects of its layers stay in the galaxy.${no < rows.at(-1)!.ScenarioNo ? " The stars after it move up by one: the game counts them without gaps." : ""}`, confirmLabel: "Delete", destructive: true }))) return; await ed.during(`Deleting star ${no}`, () => deleteStar(no)); };
  const zones = [...stage.zones.values()].filter((z: any) => t.has(z.name)) as any[];
  const simple = ["Comet", "CometLimitTimer", "LuigiModeTimer", "PowerStarType", ...(ed.gle ? ["PowerStarColor"] : []), "IsHidden", "AppearPowerStarObj", "ScenarioName"].filter((f) => t.has(f));
  return (
    <div className="h-full overflow-y-auto" data-stars>
      <div className="flex flex-col gap-1 border-b p-2">
        {rows.map((r) => <button key={r.ScenarioNo} type="button" data-star={r.ScenarioNo} aria-pressed={r === row} onClick={() => ed.setScenario(r.ScenarioNo)} className={cn("flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-accent/70", r === row && "bg-primary/12 ring-1 ring-inset ring-primary/20")}><Star className="size-4 shrink-0 fill-current" style={{ color: starTint(r.ScenarioNo) }} /><span className="w-3 text-xs tabular-nums text-muted-foreground">{r.ScenarioNo}</span><span className="min-w-0 flex-1 truncate text-xs">{ed.starTitle(name, r.ScenarioNo)}</span>{r.Comet && <span className="flex shrink-0 items-center gap-1 text-[10.5px] text-muted-foreground"><span className="size-2 rounded-full" style={{ background: COMET[r.Comet] || "#fff" }} />{field("Comet").options.find((o: any) => o[0] === r.Comet)?.[1].split(" (")[0] || r.Comet}</span>}</button>)}
        <div className="flex gap-1.5 pt-1"><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => void addStar(row)}><Copy />New from this one</Button><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => renameGalaxy(name)}><Pencil />Rename…</Button><Button size="icon" variant="ghost" className="ml-auto size-7 text-destructive hover:text-destructive" aria-label="Delete this star" onClick={() => void remove()}><Trash2 /></Button></div>
      </div>
      <div className="flex flex-col gap-3.5 p-3">
        <div className="text-xs font-semibold">Star {no}: {ed.starTitle(name, no)}</div>
        <FieldRow label="Music"><MusicMenu name={name} star={no} /></FieldRow>
        <FieldRow label="Stars it gives" help="Which stars Mario can take here. A hidden star is given beside the normal one."><div className="flex flex-wrap gap-2.5">{Array.from({ length: 8 }, (_, i) => <label key={i} className="flex cursor-pointer items-center gap-1 text-xs"><Checkbox checked={!!(row.PowerStarId & (1 << i))} onCheckedChange={(v) => set("PowerStarId", v === true ? row.PowerStarId | (1 << i) : row.PowerStarId & ~(1 << i))} />{i + 1}</label>)}</div></FieldRow>
        {simple.map((f) => { const i = field(f), text = [1, 6].includes(t.field(f).type); return i.type === "flag" ? <FieldRow key={f} label={i.label} help={i.text} inline><Flag name={f} value={!!row[f]} onValue={(v) => set(f, v ? 1 : 0)} /></FieldRow> : <FieldRow key={f} label={i.label} help={i.text}>{i.options ? <Choice name={f} number={typeof i.options[0]?.[0] === "number"} value={row[f]} options={i.options} onValue={(v) => (f === "PowerStarType" ? void setStarKind(row, v) : set(f, v))} /> : text ? <TextValue name={f} value={row[f]} onValue={(v) => set(f, v)} /> : <ScrubNumber name={f} int min={0} value={row[f]} onValue={(v, k) => set(f, v, k)} />}</FieldRow>; })}
      </div>
      <div className="border-t p-3">
        <button type="button" onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center gap-1.5 text-left text-xs font-semibold"><ChevronRight className={cn("size-3.5 text-muted-foreground transition-transform", open && "rotate-90")} />What this star shows</button>
        {open && host !== no && <div className="mt-1.5 flex flex-col items-start gap-2" data-star-host={host}><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{row.PowerStarType === "Hidden" ? "A hidden" : "A green"} star shows nothing of its own: Mario finds it in star {host}, with everything that star shows.</p><Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => ed.setScenario(host)}>Go to star {host}</Button></div>}
        {open && host === no && <><p className="mb-3 mt-1.5 text-[11px] leading-relaxed text-muted-foreground">Every zone has layers: groups of things shown only in some stars. "Always" is shown in every star. A dot means the layer holds something.</p>
          <div className="flex flex-col gap-2.5">{zones.map((z) => <Layers key={z.name} zone={z} no={no} row={row} />)}</div></>}
      </div>
    </div>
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

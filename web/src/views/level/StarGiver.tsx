// Who gives a star: a boss when it is beaten, a crystal when it breaks. The table has a Japanese name; here it is
// the object with its picture, whether it is in the galaxy, and the way to it.
import * as React from "react";
import { Crosshair, FileCode2, Plus, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { FieldRow } from "@/app/fields";
import { PickText, type PickOption } from "@/app/pick-text";
import { COIN_COMETS, GIVERS, NO_OBJECT } from "../../../js/data/star-givers.js";
import { givenByScript, starScripts } from "../../../js/core/star-scripts.js";
import { isShown } from "../../../js/core/star-places.js";
import { zoneTitle } from "../../../js/core/names.js";
import { openScript } from "../code/Scripts";
import { ObjectPicture } from "./Catalogue";
import { knownList } from "./browser";

const known = (jp: string): [string, string] | undefined => (NO_OBJECT as any)[jp] || (GIVERS as any)[ed.japanese.get(jp) || ""];
/** The object with this name in the table. Those made by scripts are called the same there and in the levels. */
const objectOf = (jp: string) => ed.japanese.get(jp) || (ed.game.scripts?.of(jp) ? jp : undefined);
const titleOf = (jp: string) => { const en = objectOf(jp); return known(jp)?.[0] || (en ? ed.objectTitle(en) : jp); };

/** The object behind a name, as it looks; a star for what is not an object. */
function Look({ jp, className }: { jp: string; className: string }) {
  const name = objectOf(jp), kind = (name && knownList().find((o) => o.name === name)?.kind) || "object";
  return name ? <ObjectPicture o={{ kind, name }} className={className} /> : <span className={cn("flex items-center justify-center rounded bg-[#1d1f23]", className)}><Star className="size-5 text-[#ffd84a]" /></span>;
}
export function StarGiver({ row, set, close }: { row: any; set: (jp: string) => void; close: (goesOn?: boolean) => void }) {
  const stage = ed.stage, jp = row.AppearPowerStarObj || "", no = row.ScenarioNo, scripts = starScripts(ed.game), object = objectOf(jp), when = scripts.get(jp)?.when || known(jp)?.[1], itself = jp in NO_OBJECT;
  // A hidden star is found while another one is played: every mission that gives it counts.
  const scenes = (stage.scenarios.rows as any[]).filter((r) => (r.PowerStarId >> (no - 1)) & 1).map((r) => r.ScenarioNo).sort((a, b) => Number(b === no) - Number(a === no)), sceneOf = (i: any) => scenes.find((n) => isShown(stage, i, n));
  const here = object ? stage.items().filter((i: any) => i.row.name === object) : [], there = here.find((i: any) => sceneOf(i) !== undefined), auto = jp || COIN_COMETS.includes(row.Comet) ? null : givenByScript(stage, no, scenes, scripts), script = scripts.get(jp || auto?.name || ""), go = there || auto?.item, like = object && knownList().find((o) => o.name === object);
  const options = (): PickOption[] => {
    const seen = new Set<string>(), all = new Map<string, any[]>(), out: PickOption[] = [], rest: PickOption[] = []; for (const i of stage.items()) if (i.row.name) all.set(i.row.name, [...(all.get(i.row.name) || []), i]);
    const add = (value: string, group: string, list = out) => { const en = ed.japanese.get(value)!, k = known(value); list.push({ value, title: titleOf(value), note: k ? `${k[1][0].toUpperCase()}${k[1].slice(1)}` : en, group }); };
    for (const [value, en] of ed.japanese) { if (seen.has(en)) continue; seen.add(en); const items = all.get(en), g = (GIVERS as any)[en]; if (g) add(value, !items ? "Others of the game" : items.some((i) => sceneOf(i) !== undefined) ? "In this star" : "In other stars of this galaxy"); else add(value, items ? "Placed here, with a script that gives it" : "Every other object", rest); }
    for (const [name, s] of scripts) { const items = all.get(name); out.push({ value: name, title: ed.objectTitle(name), note: `Script: ${s.when}`, group: !items ? "Your scripts" : items.some((i) => sceneOf(i) !== undefined) ? "In this star" : "In other stars of this galaxy" }); }
    if (ed.game.id === "smg1") for (const value of Object.keys(NO_OBJECT)) add(value, "Others of the game");
    const order = ["In this star", "In other stars of this galaxy", "Your scripts", "Others of the game", "Placed here, with a script that gives it", "Every other object"]; return [...out, ...rest].sort((a, b) => order.indexOf(a.group!) - order.indexOf(b.group!) || a.title!.localeCompare(b.title!));
  };
  const says = auto ? `The star is hidden. ${ed.objectTitle(auto.name)} gives it, ${script!.when}: its script says so.` : !jp ? (COIN_COMETS.includes(row.Comet) ? "With this comet the star appears when all the purple coins are collected." : "The star is there from the start, at its place.") : `The star is hidden. It appears ${when || (object ? "when this object gives it: only a script can make it do that" : "when the object with this name gives it")}.`;
  return (
    <FieldRow label="Who gives this star">
      <div className="flex items-center gap-2" data-star-giver={object || ""} data-by-script={script ? auto?.name || jp : undefined}>
        <Look jp={jp || auto?.name || ""} className="h-11 w-14 shrink-0" />
        <div className="min-w-0 flex-1"><PickText name="AppearPowerStarObj" value={jp} title={jp ? titleOf(jp) : undefined} none={auto ? `${ed.objectTitle(auto.name)}, from its script` : "Nobody"} options={options} onValue={set} picture={(v) => <Look jp={v} className="size-full" />} /></div>
      </div>
      <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{says}{go && ` It is placed in ${zoneTitle(go.zone.name)}.`}</p>
      {jp && !itself && !there && <p className="m-0 text-[11px] leading-relaxed text-warning" data-giver-lost>{here.length ? "It is in this galaxy, but not in what this star shows: the star would never appear." : "It is not in this galaxy: the star would never appear."}</p>}
      <div className="flex flex-wrap gap-1.5">{go ? <Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => { const scene = sceneOf(go)!; close(true); if (scene !== ed.scenario) ed.setScenario(scene); ed.select([go], { focus: true }); }}><Crosshair />Go to it</Button>
        : object && !here.length && <Button size="sm" variant="outline" className="h-7 text-xs font-normal" onClick={() => { close(true); void ed.startPlacing(like?.kind || "object", object, like?.values); }}><Plus />Place it…</Button>}
        {script && <Button size="sm" variant="outline" className="h-7 text-xs font-normal" data-giver-script onClick={() => { close(true); openScript(script.file.name); }}><FileCode2 />Open its script</Button>}</div>
    </FieldRow>
  );
}

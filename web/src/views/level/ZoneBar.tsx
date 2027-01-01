// While one zone is edited alone: which one, what of it the chosen star leaves out, and the way back.
import * as React from "react";
import { ArrowLeft, Layers3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ed, useEditor } from "@/app/editor";
import { zoneTitle } from "../../../js/core/names.js";

export function ZoneBar() {
  useEditor(); const v = ed.viewport, zone = v?.isolated && ed.stage?.zones.get(v.isolated); if (!zone) return null;
  const no = ed.scenario && ed.stage.playedIn(ed.scenario), out = no ? zone.items().filter((i: any) => !ed.stage.layerOn(zone.name, i.layer, no)).length : 0;
  return (
    <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex justify-center" data-zone-bar={zone.name}>
      <div className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border bg-popover py-1.5 pl-3 pr-1.5 text-xs shadow">
        <span className="flex items-center gap-1.5"><Layers3 className="size-3.5 text-muted-foreground" />Editing only the zone <b className="font-semibold">{zoneTitle(zone.name)}</b></span>
        {out > 0 && <span className="flex items-center gap-1.5 text-muted-foreground">{out} {out === 1 ? "thing is" : "things are"} not in this star<button type="button" data-zone-all className="cursor-pointer text-foreground underline-offset-2 hover:underline" onClick={() => ed.setScenario(0)}>Show all</button></span>}
        <Button size="sm" variant="secondary" className="h-7 text-xs" data-zone-back onClick={() => ed.editZone(null)}><ArrowLeft />Whole galaxy</Button>
      </div>
    </div>
  );
}

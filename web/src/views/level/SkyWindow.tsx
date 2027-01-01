// The sky around the galaxy: which one it has, and every other sky of the game to put in its place.
import * as React from "react";
import { Check, Cloud, Crosshair, Paintbrush, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor } from "@/app/editor";
import { Hint } from "@/app/common";
import { ObjectStage } from "@/app/model-stage";
import { usePreviewsAhead } from "@/app/previews";
import { isSky } from "../../../js/data/object-models.js";
import { zoneTitle } from "../../../js/core/names.js";
import { layerLabel } from "../../../js/core/stage.js";
import { ObjectPicture } from "./Catalogue";
import { knownList, readOwnModels } from "./browser";
import { LiveView, useStageStays, useWindowKeys } from "./LiveView";

/** Every sky placed in a galaxy. There can be one for each star. */
export const skiesOf = (stage: any) => [...stage.zones.values()].flatMap((z: any) => z.items("object")).filter((i: any) => isSky(i.row.name)) as any[];

export function SkyWindow({ close }: { close: (goesOn?: boolean) => void }) {
  useEditor(); useWindowKeys("sky"); const here = useStageStays(close), [at, setAt] = React.useState(0), [q, setQ] = React.useState(""), [picked, setPicked] = React.useState<string | null>(null);
  React.useEffect(() => { void readOwnModels(); }, []);
  const known = knownList(), all = React.useMemo(() => known.filter((o) => o.kind === "object" && isSky(o.name)).sort((a, b) => Number(!!b.mine) - Number(!!a.mine) || b.count - a.count || a.title.localeCompare(b.title)), [known]);
  usePreviewsAhead(React.useMemo(() => all.map((o) => o.name), [all]));
  if (!here) return null;
  const placed = skiesOf(ed.stage), now = placed[Math.min(at, placed.length - 1)], text = q.trim().toLowerCase(), list = all.filter((o) => !text || `${o.title} ${o.name}`.toLowerCase().includes(text)), shown = picked || now?.row.name || all[0]?.name, title = shown ? ed.objectTitle(shown) : "";
  const use = (name = shown) => {
    if (!name || name === now?.row.name) return; setPicked(name);
    if (now) ed.setValues([{ entry: now, values: { name } }], `Sky: ${ed.objectTitle(name)}`); else try { ed.addItems([{ kind: "object", zone: ed.stage.name, layer: "Common", values: { name, pos_x: 0, pos_y: 0, pos_z: 0 } }], `Add the sky ${ed.objectTitle(name)}`); } catch (e) { ed.fail("The sky could not be added", e); return; }
    ed.viewport?.sync();
  };
  return (
    <>
      <DialogHeader><DialogTitle>Sky</DialogTitle><DialogDescription>The background around the galaxy. Click one to look at it, double-click to use it.</DialogDescription></DialogHeader>
      <div className="flex min-h-0 flex-1 gap-4" data-sky-window>
        <div className="flex min-w-0 flex-1 flex-col rounded-md border">
          <div className="relative shrink-0 border-b p-2"><Search className="absolute left-4.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a sky" aria-label="Find a sky" className="h-8 pl-7 text-xs" /></div>
          <div className="grid min-h-0 flex-1 auto-rows-[112px] grid-cols-4 gap-1.5 overflow-y-auto p-1.5">{list.map((o) => <button key={o.name} type="button" data-sky={o.name} title={o.name} aria-pressed={shown === o.name} onClick={() => setPicked(o.name)} onDoubleClick={() => use(o.name)} className={cn("flex min-w-0 cursor-pointer flex-col items-stretch gap-1 rounded-md border bg-card p-1 text-left hover:border-foreground/30", shown === o.name && "ring-2 ring-ring")}><ObjectPicture o={o} className="h-[68px] w-full" /><span className="flex items-start gap-1 px-0.5 text-[10.5px] leading-tight"><span className="line-clamp-2 min-w-0 flex-1">{o.title}</span>{now?.row.name === o.name && <Check className="size-3 shrink-0" aria-label="In use" />}</span></button>)}{!list.length && <p className="col-span-4 py-6 text-center text-xs text-muted-foreground">No sky with this name.</p>}</div>
        </div>
        <Grip id="sky" of="after" gap={4} min={260} />
        <div className="flex w-[380px] shrink-0 flex-col gap-3 overflow-y-auto text-xs">
          {placed.length > 1 && <div className="flex flex-col gap-1" data-placed-skies><div className="font-semibold">Skies of this galaxy</div>{placed.map((s, i) => <button key={i} type="button" aria-pressed={s === now} onClick={() => { setAt(i); setPicked(null); }} className={cn("flex h-7 cursor-pointer items-center gap-2 rounded px-2 text-left hover:bg-accent/70", s === now && "bg-accent")}><Cloud className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{ed.objectTitle(s.row.name)}</span><span className="shrink-0 text-[11px] text-muted-foreground">{s.zone.name === ed.stage.name ? "" : `${zoneTitle(s.zone.name)}, `}{layerLabel(s.layer)}</span></button>)}</div>}
          {shown && <ObjectStage key={shown} kind="object" name={shown} className="h-[210px] w-full shrink-0" fallback={<Cloud className="size-6" />} />}
          <div><div className="text-sm font-semibold">{title}</div><div className="font-mono text-[11px] text-muted-foreground">{shown}</div></div>
          <Button data-use-sky className="w-full shrink-0" disabled={!shown || shown === now?.row.name} onClick={() => use()}>{now ? <Check /> : <Plus />}{!now ? "Add this sky" : shown === now.row.name ? "This is the sky of the galaxy" : "Use this sky"}</Button>
          {now && <div className="flex flex-wrap gap-1.5"><Hint title="Textures" text={`The pictures ${ed.objectTitle(now.row.name)} is made of.`}><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => ed.openTextures(now.row.name, [now])}><Paintbrush />Textures…</Button></Hint><Hint title="Select it" text="Goes back to the 3D view with the sky selected: the Inspector has its layer, its switches and the rest."><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => { close(true); ed.select([now]); }}><Crosshair />Select it</Button></Hint></div>}
          <LiveView className="h-[190px] w-full" />
        </div>
      </div>
    </>
  );
}

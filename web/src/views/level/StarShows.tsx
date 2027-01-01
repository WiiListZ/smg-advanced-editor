// What the star shows: every group of things that is not always there, by what is in it, with a tick to show it.
import * as React from "react";
import { ChevronRight, Crosshair, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { Hint } from "@/app/common";
import { GIVERS } from "../../../js/data/star-givers.js";
import { contentsOf, freeLayer, shownIn, starShows } from "../../../js/core/star-shows.js";
import { zoneTitle } from "../../../js/core/names.js";
import { layerLabel } from "../../../js/core/stage.js";
import { ZonePicture } from "./AddZoneWindow";
import { ObjectPicture } from "./Catalogue";

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`, known = (name: string) => name in GIVERS || /PowerStar|GrandStar|GreenStar/.test(name);
export function StarShows({ no }: { no: number }) {
  const stage = ed.stage, { stars, zones, same, away } = starShows(stage, no) as any, nameOf = (z: any) => (z === stage.main ? `${zoneTitle(z.name)}, the main zone` : zoneTitle(z.name));
  const add = (name: string) => { const layer = freeLayer(stage, name); if (!layer) { toast.error("All 16 layers of this zone are in use"); return; } stage.setLayer(name, layer, no, true); toast(`${layerLabel(layer)} of ${zoneTitle(name)} is only in star ${no}`, { description: `Now select the things that only this star should show, and choose ${layerLabel(layer)} under Layer in the Inspector.`, duration: 9000 }); };
  const room = [...zones, ...same].map((x: any) => x.zone), button = <Button size="sm" variant="outline" data-new-layer className="h-7 self-start text-xs font-normal" onClick={room.length === 1 ? () => add(room[0].name) : undefined}><Plus />New layer for this star{room.length > 1 && "…"}</Button>;
  return (
    <div className="mt-2 flex flex-col gap-4" data-star-shows={no}>
      {zones.map(({ zone, always, layers, empty }: any) => <div key={`${zone.name} ${no}`} data-layers={zone.name} className="flex flex-col">
        <div className="flex items-baseline gap-2 pb-1"><span className="min-w-0 truncate text-xs font-semibold">{nameOf(zone)}</span><span className="shrink-0 text-[11px] text-muted-foreground">{things(always)} always there</span></div>
        <Rows zone={zone} layers={layers} no={no} stars={stars} />
        {empty.length > 0 && <div className="flex flex-wrap items-center gap-1 pt-1 text-[11px] text-muted-foreground">Empty:{empty.map((l: string) => <Hint key={l} title={`${layerLabel(l)} is empty`} text={`This star shows it, but nothing is in it. Choose ${layerLabel(l)} for an object in the Inspector, or click to turn it off.`}><button type="button" data-empty-layer={l} aria-label={`Turn ${layerLabel(l)} off`} onClick={() => stage.setLayer(zone.name, l, no, false)} className="flex h-5 cursor-pointer items-center gap-0.5 rounded border px-1 hover:bg-accent hover:text-foreground">{layerLabel(l)}<X className="size-3" /></button></Hint>)}</div>}
      </div>)}
      {!!same.length && <Others title={zones.length ? "The same in every star that has them" : "Everything is always there"} names={same.map((x: any) => nameOf(x.zone))} />}
      {!!away.length && <Others title="Not in this star" names={away.map((x: any) => `${zoneTitle(x.zone.name)}${x.by.length ? ` (${x.by.map((b: any) => `${layerLabel(b.layer)} of ${zoneTitle(b.zone)}`).join(" or ")})` : ""}`)} />}
      {room.length > 1 ? <DropdownMenu><DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger><DropdownMenuContent align="start">{room.map((z: any) => <DropdownMenuItem key={z.name} data-in-zone={z.name} className="text-xs" onSelect={() => add(z.name)}>In {nameOf(z)}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu> : button}
    </div>
  );
}
const Others = ({ title, names }: { title: string; names: string[] }) => <div className="text-[11px] leading-relaxed"><div className="font-semibold">{title}</div><div className="text-muted-foreground">{names.join(" · ")}</div></div>;
/** When a zone has many layers, those this star did not show when it was opened are folded: they stay in their place once they are changed. */
function Rows({ zone, layers, no, stars }: { zone: any; layers: any[]; no: number; stars: number[] }) {
  const [folded] = React.useState(() => { const off = layers.filter((l) => !l.on).map((l) => l.layer); return new Set<string>(off.length > 3 ? off : []); }), [open, setOpen] = React.useState(false);
  const draw = (l: any) => <LayerRow key={l.layer} zone={zone} l={l} no={no} stars={stars} />, rest = layers.filter((l) => folded.has(l.layer));
  return <>{layers.filter((l) => !folded.has(l.layer)).map(draw)}{rest.length > 0 && <button type="button" data-more-layers aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 text-left text-[11.5px] text-muted-foreground hover:bg-accent/50 hover:text-foreground"><ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />{rest.length} more that this star {rest.some((l) => l.on) ? "did" : "does"} not show</button>}{open && rest.map(draw)}</>;
}
function LayerRow({ zone, l, no, stars }: { zone: any; l: any; no: number; stars: number[] }) {
  const { names, more, face } = contentsOf(l.items, (i: any) => (i.kind === "object" && (GIVERS as any)[i.row.name]?.[0]) || ed.titleOf(i), known) as { names: string[]; more: number; face: any }, label = layerLabel(l.layer), look = cn("h-9 w-12 shrink-0", !l.on && "opacity-50");
  return (
    <div data-layer={l.layer} data-on={l.on || undefined} className="group flex items-center gap-1 rounded-md hover:bg-accent/50">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 px-1.5 py-1.5">
        <Checkbox checked={l.on} aria-label={`Show ${label} of ${zoneTitle(zone.name)}`} onCheckedChange={(v) => ed.stage.setLayer(zone.name, l.layer, no, v === true)} />
        {face.kind === "zone" ? <ZonePicture name={face.row.name} className={look} /> : <ObjectPicture o={{ kind: face.kind, name: face.row.name }} className={look} />}
        <span className="min-w-0 flex-1"><span className={cn("line-clamp-2 text-xs leading-snug", !l.on && "text-muted-foreground")}>{names.join(", ")}{more > 0 && ` and ${more} more`}</span><span className="block truncate text-[11px] text-muted-foreground">{shownIn(l.on, l.others, stars)} · {label}</span></span>
      </label>
      {l.on && <Hint title="Find them in the picture" text="Selects them and moves the view above there."><button type="button" aria-label={`Find ${label} of ${zoneTitle(zone.name)}`} onClick={() => ed.select(l.items, { focus: true })} className="mr-1 cursor-pointer rounded p-1 text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"><Crosshair className="size-3.5" /></button></Hint>}
    </div>
  );
}

// A zone to add to the galaxy: an empty one, a copy of another, or one that the game has.
import * as React from "react";
import { Layers3, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor } from "@/app/editor";
import { Row, useJob } from "@/app/common";
import { ObjectStage } from "@/app/model-stage";
import { PickText, WhenSeen } from "@/app/pick-text";
import { usePreview } from "@/app/previews";
import { addZone, noRoom } from "@/app/zones";
import { ROUND_PLANETS } from "../../../js/data/gle.js";
import { isSky } from "../../../js/data/object-models.js";
import { zoneTitle } from "../../../js/core/names.js";
import { freeZoneName, zoneNameFor, zoneProblem, zoneUsers } from "../../../js/core/zones.js";
import { knownList } from "./browser";
import { useStageStays } from "./LiveView";

export type ZoneWay = "new" | "copy" | "game";
const WAYS: [ZoneWay, string, string][] = [["new", "New", "With nothing in it but the planet you choose"], ["copy", "Copy of a zone", "The same things, in files of its own: changing it changes no other galaxy"], ["game", "Zone of the game", "As it is: a change to it is seen in every galaxy that has it"]];
export function ZonePicture({ name, className }: { name: string; className?: string }) { const url = usePreview("galaxy", name); return <span className={cn("flex items-center justify-center overflow-hidden rounded bg-[#1d1f23]", className)}>{url ? <img src={url} alt="" draggable={false} className="size-full object-cover" /> : <Layers3 className="size-5 text-muted-foreground/60" />}</span>; }

export function AddZoneWindow({ way: asked, zone, close }: { way?: ZoneWay; zone?: string; close: (ok?: boolean) => void }) {
  useEditor(); const here = useStageStays(() => close()), game = ed.game, [way, setWay] = React.useState<ZoneWay>(asked || "new"), [title, setTitle] = React.useState(""), [copyTitle, setCopyTitle] = React.useState<string | null>(null), [chosen, setChosen] = React.useState<string | null>(null), [q, setQ] = React.useState(""), [picked, setPicked] = React.useState<string | null>(zone || null), [busy, setBusy] = React.useState(false);
  const known = knownList(), round = new Set(ROUND_PLANETS), planets = React.useMemo(() => known.filter((o) => o.kind === "object" && ed.library?.isPlanet(o.name) && !isSky(o.name)).sort((a, b) => Number(round.has(b.name)) - Number(round.has(a.name)) || b.count - a.count || a.title.localeCompare(b.title)), [known]);
  const planet = chosen ?? (ROUND_PLANETS.find((n: string) => planets.some((o) => o.name === n)) || planets[0]?.name || "");
  const users = useJob(() => zoneUsers(game), [game]).value as Map<string, { galaxy: string }[]> | null, usersOf = (n: string) => users?.get(n.toLowerCase())?.map((u) => u.galaxy) || [];
  const zones = React.useMemo(() => ed.stages.zones.map((z: any) => ({ name: z.name as string, title: zoneTitle(z.name) })).sort((a: any, b: any) => a.title.localeCompare(b.title)), [ed.stages]), text = q.trim().toLowerCase(), list = zones.filter((z: any) => !text || `${z.title} ${z.name} ${usersOf(z.name).map((g) => `${ed.galaxyTitle(g)} ${g}`).join(" ")}`.toLowerCase().includes(text));
  const free = useJob(async () => (way === "copy" && picked ? freeZoneName(game, picked) : ""), [way, picked]).value || "", shownCopy = copyTitle ?? (free ? zoneTitle(free) : "");
  const name = way === "new" ? zoneNameFor(title) : way === "copy" ? (copyTitle === null || copyTitle === zoneTitle(free) ? free : zoneNameFor(copyTitle)) : picked || "", bad = useJob(async () => (way !== "game" && name ? zoneProblem(game, name) : null), [way, name]);
  if (!here) return null;
  const inHere = (n: string) => ed.stage.zones.has(n), full = noRoom(way === "game" && picked ? picked : ""), unnamed = way === "new" ? !title.trim() : way === "copy" && !!picked && !shownCopy.trim(), problem = full || (way !== "new" && !picked ? "Choose a zone." : unnamed ? "Give it a name." : !name ? (way === "copy" && copyTitle === null ? "" : "Write a name with letters and digits.") : bad.busy ? "" : bad.value), ready = !problem && !!name && !bad.busy && !busy;
  const add = async () => { if (!ready) return; setBusy(true); const ok = await addZone(way === "new" ? { name, fresh: true, planet } : way === "copy" ? { name, like: picked! } : { name }, users as any); if (ok) close(true); else setBusy(false); };
  const nameRow = (value: string, set: (v: string) => void) => <Row label="Name"><Input autoFocus={way === "new"} value={value} onChange={(e) => set(e.target.value)} aria-label="Name of the zone" placeholder="Snowy hill" className="h-8 text-xs" /></Row>, files = name && way !== "game" ? <Row label="Name of its files"><span className="block truncate font-mono text-[11px]" data-zone-files>{name}</span></Row> : null;
  const also = picked ? usersOf(picked) : [];
  return (
    <form className="contents" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <DialogHeader><DialogTitle>Add a zone</DialogTitle><DialogDescription>A piece of the galaxy with things of its own, which moves and turns as one.</DialogDescription></DialogHeader>
      <ToggleGroup type="single" value={way} onValueChange={(v) => { if (v) setWay(v as ZoneWay); }} className="w-full shrink-0 gap-0.5 rounded-md border bg-muted/40 p-0.5">{WAYS.map(([id, label, hint]) => <ToggleGroupItem key={id} value={id} title={hint} data-zone-way={id} className="h-7 flex-1 text-xs">{label}</ToggleGroupItem>)}</ToggleGroup>
      <div className="flex min-h-0 flex-1 gap-4" data-add-zone-window>
        {way === "new" ? <>
          <div className="flex w-[340px] shrink-0 flex-col">{nameRow(title, setTitle)}{files}<Row label="Planet" text="With its gravity. Everything else is added later, in the 3D view."><PickText name="Planet" value={planet} free={false} none="None" title={planets.find((o) => o.name === planet)?.title} options={[{ value: "", title: "None" }, ...planets.map((o) => ({ value: o.name, title: o.title, group: round.has(o.name) ? "Round" : "Other shapes" }))]} onValue={setChosen} /></Row></div>
          <Grip id="new-zone" gap={4} min={280} />
          {planet ? <ObjectStage key={planet} kind="object" name={planet} className="min-h-0 min-w-0 flex-1" fallback={<Layers3 className="size-6" />} /> : <div className="flex min-w-0 flex-1 items-center justify-center rounded-md border text-xs text-muted-foreground">An empty zone</div>}
        </> : <>
          <div className="flex min-w-0 flex-1 flex-col rounded-md border">
            <div className="relative shrink-0 border-b p-2"><Search className="absolute left-4.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} placeholder="Find a zone, or a galaxy that has it" aria-label="Find a zone" className="h-8 pl-7 text-xs" /></div>
            <div className="grid min-h-0 flex-1 auto-rows-[118px] grid-cols-4 gap-1.5 overflow-y-auto p-1.5">{list.map((z: any) => <button key={z.name} type="button" data-zone={z.name} title={z.name} aria-pressed={picked === z.name} onClick={() => { setPicked(z.name); setCopyTitle(null); }} onDoubleClick={() => { if (way === "game") void add(); }} className={cn("flex min-w-0 cursor-pointer flex-col gap-1 rounded-md border bg-card p-1 text-left hover:border-foreground/30", picked === z.name && "ring-2 ring-ring")}><WhenSeen className="block h-[72px] w-full shrink-0">{() => <ZonePicture name={z.name} className="size-full" />}</WhenSeen><span className="line-clamp-1 px-0.5 text-[11px] leading-tight">{z.title}</span><span className="line-clamp-1 px-0.5 text-[10px] leading-tight text-muted-foreground">{inHere(z.name) ? "In this galaxy" : usersOf(z.name).slice(0, 1).map((g) => ed.galaxyTitle(g))}</span></button>)}{!list.length && <p className="col-span-4 py-6 text-center text-xs text-muted-foreground">No zone with this name.</p>}</div>
          </div>
          <Grip id="add-zone" of="after" gap={4} min={260} />
          <div className="flex w-[330px] shrink-0 flex-col gap-3 overflow-y-auto text-xs">{picked && <>
            <ZonePicture key={picked} name={picked} className="h-[155px] w-full shrink-0" />
            <div><div className="text-sm font-semibold">{zoneTitle(picked)}</div><div className="font-mono text-[11px] text-muted-foreground">{picked}</div></div>
            {way === "copy" && <div>{nameRow(shownCopy, setCopyTitle)}{files}</div>}
            {also.length > 0 && <div><div className="pb-1 font-semibold">{also.length === 1 ? "Galaxy that has it" : "Galaxies that have it"}</div>{also.map((g) => <div key={g} className="truncate py-0.5 text-muted-foreground" title={g}>{ed.galaxyTitle(g)}</div>)}</div>}
          </>}</div>
        </>}
      </div>
      <DialogFooter className="items-center"><span className="mr-auto text-xs text-muted-foreground" data-zone-problem={problem || ""}>{problem}</span><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!ready} data-add-zone>Add zone</Button></DialogFooter>
    </form>
  );
}

// Whose notes are on the page: a tab for all galaxies, and one for each galaxy that has its own or is open now.
// What is changed is changed for the tab that is shown.
import * as React from "react";
import { ChevronDown, Plus, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { giveTo, removeFromGalaxy } from "../../../js/core/galaxy-arpeggios.js";

/** A button that opens a list of galaxies to choose from. */
function Pick({ galaxies, all, onPick, children }: { galaxies: string[]; all?: boolean; onPick: (stage: string | null) => void; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false), pick = (n: string | null) => { setOpen(false); onPick(n); };
  return (
    <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0" onKeyDown={(e) => e.stopPropagation()}><Command><CommandInput placeholder="Find a galaxy" /><CommandList className="max-h-80"><CommandEmpty>Nothing found</CommandEmpty>
        {all && <CommandItem value="All galaxies" data-place-option="all" onSelect={() => pick(null)} className="text-xs font-medium">All galaxies</CommandItem>}{galaxies.map((n) => <CommandItem key={n} value={`${ed.galaxyTitle(n)} ${n}`} data-place-option={n} onSelect={() => pick(n)} className="text-xs">{ed.galaxyTitle(n)}</CommandItem>)}
      </CommandList></Command></PopoverContent></Popover>
  );
}
export function Places({ a, base, one, all, onPick, children }: { a: any; base: string; /** The galaxy shown, or null for all of them. */ one: string | null; /** Those that have notes of their own. */ all: { stage: string; to: string }[]; onPick: (stage: string | null) => void; /** What can be done with the notes of all galaxies. */ children?: React.ReactNode }) {
  const order = ed.galaxyOrder() as string[], open = ed.stage?.name && order.includes(ed.stage.name) ? (ed.stage.name as string) : null, row = React.useRef<HTMLDivElement>(null), own = all.find((o) => o.stage === one);
  const shown = [...new Set([open, ...all.map((o) => o.stage).sort((x, y) => order.indexOf(x) - order.indexOf(y)), one].filter(Boolean) as string[])];
  React.useEffect(() => { row.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "nearest" }); }, [one]);
  const give = (to: string | null) => { if (!own || !needMod()) return; try { giveTo(ed.game, a, own.to, to); toast.success(to ? `${ed.galaxyTitle(to)} has the same notes now` : "All galaxies have these notes now"); if (!to) onPick(null); } catch (x: any) { toast(x?.message || String(x)); } };
  const tab = (stage: string | null) => { const on = one === stage, mine = !!stage && all.some((o) => o.stage === stage), title = stage ? ed.galaxyTitle(stage) : "All galaxies"; return (
    <button key={stage || "all"} type="button" role="tab" aria-selected={on} data-place={stage || "all"} onClick={() => onPick(stage)} title={!stage ? "The notes of every galaxy that has none of its own" : mine ? `${title} has notes of its own` : `${title} has the same notes as all galaxies, until you change them here`}
      className={cn("-mb-px flex h-9 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-3 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:bg-accent", on && "border-foreground font-medium text-foreground")}>{title}{mine && <span className="size-1.5 rounded-full bg-sky-400" aria-label="its own notes" />}</button>); };
  return (
    <div className="flex shrink-0 items-center border-b pl-1 pr-2" data-places={one || "all"}>
      <div ref={row} role="tablist" aria-label="Whose notes" className="flex min-w-0 overflow-x-auto overflow-y-hidden">{tab(null)}{shown.map(tab)}</div>
      <Pick galaxies={order.filter((n) => !shown.includes(n))} onPick={onPick}><button type="button" data-place-add aria-label="Another galaxy" title="Another galaxy" className="ml-0.5 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"><Plus className="size-3.5" /></button></Pick>
      <div className="ml-auto flex shrink-0 items-center gap-1 pl-3">{own ? <>
        <Pick galaxies={order.filter((n) => n !== one)} all onPick={give}><Button size="sm" variant="ghost" className="h-7 px-2 text-xs" data-place-copy>Copy to<ChevronDown /></Button></Pick>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" data-place-remove title="Takes its own notes away" onClick={() => { if (needMod()) removeFromGalaxy(ed.game, a, own.to); }}><RotateCcw />Same as all galaxies</Button></> : !one && children}</div>
    </div>
  );
}

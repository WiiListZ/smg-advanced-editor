// A new way from one galaxy to another: how Mario takes it, and where he appears.
import * as React from "react";
import { DoorOpen, LogOut, Star, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { SelectBox } from "@/components/ui/select-box";
import { Row } from "@/app/common";
import { ed, useEditor } from "@/app/editor";
import { makeWay, type NewWay } from "@/app/gle";
import { ELSEWHERE, GalaxyBox, StarBox, StartBox, TITLE, galaxyTitle } from "./parts";

const HOW: [NewWay["how"], string, string, LucideIcon][] = [["walk", "Mario walks in", "Into a pipe, or an area of your own. You place it next.", DoorOpen], ["star", "After a star", "Instead of coming back to where he entered.", Star], ["leave", "When leaving", "From the pause menu, or backing out of the star menu.", LogOut]];
/** pick: only the answers are returned, for something that is placed right after, or that is there already. */
export function NewWayDialog({ from, to: wanted = "", how: first = "walk", pick, there, close }: { from: string; to?: string; how?: NewWay["how"]; pick?: boolean; there?: boolean; close: (v?: any) => void }) {
  useEditor(); const others = ed.gle!.registered.filter((n) => n !== from), [v, set] = React.useState<NewWay>({ from, to: wanted || others[0] || from, how: first, star: -1, startZone: "", start: 0, after: -1 }), put = (p: Partial<NewWay>) => set((s) => ({ ...s, ...p })), out = v.to === TITLE;
  // A hub has no star menu to choose from.
  const [seen, setSeen] = React.useState(""), kind = React.useCallback(async (n: string) => { const { gameMap } = await import("../../../js/core/gle-map.js"), g = ((await gameMap(ed.game)) as any).galaxies.find((x: any) => x.name === n); set((s) => (s.to === n ? { ...s, star: g?.mode ? g.stars[0] || 1 : -1 } : s)); setSeen(n); }, []); React.useEffect(() => { if (v.to && v.to !== TITLE && v.to !== seen) void kind(v.to); }, [v.to]);
  const ok = async () => { const way = { ...v, ...(out ? { star: 1, startZone: "", start: 0 } : {}) }; if (pick) return close(way); close(true); await makeWay(way); };
  return (
    <form className="flex flex-col gap-4" data-new-way-form onSubmit={(e) => { e.preventDefault(); void ok(); }}>
      <DialogHeader><DialogTitle>{pick ? "Where does it lead?" : `A way from ${galaxyTitle(from)}`}</DialogTitle><DialogDescription>{pick ? "Mario is taken there when he walks into it." : "Where it leads, and how Mario takes it."}</DialogDescription></DialogHeader>
      {!pick && <div className="grid grid-cols-3 gap-2">{HOW.map(([id, title, text, I]) => <button key={id} type="button" data-how={id} aria-pressed={v.how === id} onClick={() => put({ how: id })} className={cn("flex cursor-pointer flex-col gap-1 rounded-md border p-2.5 text-left hover:bg-accent", v.how === id && "border-primary/60 bg-accent")}><span className="flex items-center gap-1.5 text-xs font-semibold"><I className="size-3.5" />{title}</span><span className="text-[11px] leading-snug text-muted-foreground">{text}</span></button>)}</div>}
      <div className="flex flex-col gap-1">
        {v.how !== "walk" && <Row label="Which star" text="Of this galaxy: the way can be another for each of them."><StarBox galaxy={from} value={v.after} any="Any star" onValue={(after) => put({ after })} /></Row>}
        <Row label="Leads to"><GalaxyBox value={v.to} extra={ELSEWHERE} onValue={(to) => put({ to, startZone: "", start: 0 })} /></Row>
        {!out && <><Row label="Star" text="Which star is played there, or the menu where the player chooses."><StarBox galaxy={v.to} value={v.star} any="The star menu" onValue={(star) => put({ star })} /></Row>
        <Row label="Mario appears at" text="A start point of that galaxy. More of them can be placed there, in the 3D view."><StartBox galaxy={v.to} zone={v.startZone} no={v.start} onValue={(startZone, start) => put({ startZone, start })} /></Row></>}
        {v.how === "walk" && !there && <Row label="What is there to see" text="The way itself is an area, which cannot be seen in the game."><SelectBox className="w-full" aria-label="What is there to see" value={v.bare ? "none" : "pipe"} onChange={(e) => put({ bare: e.target.value === "none" })}><option value="pipe">A pipe, with the area on top</option><option value="none">Nothing: only the area</option></SelectBox></Row>}
      </div>
      <DialogFooter><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!v.to} data-make-way>{v.how === "walk" ? "Place it in 3D" : "Make the way"}</Button></DialogFooter>
    </form>
  );
}

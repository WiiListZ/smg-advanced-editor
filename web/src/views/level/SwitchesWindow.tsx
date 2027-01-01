// What turns on what: every switch of the galaxy with everything that uses it.
import * as React from "react";
import { ArrowRight, Search, ToggleRight, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ed, useEditor } from "@/app/editor";
import { Empty, Hint } from "@/app/common";
import { switchGroups } from "../../../js/core/checks.js";
import { fieldInfo } from "../../../js/data/fields.js";
import { colorOf } from "../../../js/data/colors.js";
import { zoneTitle } from "../../../js/core/names.js";
import { iconOf } from "./icons";
import { useStageStays } from "./LiveView";

// The same kind of object using the switch the same way is one line: "Red Blue Turn Block 46×".
function Uses({ list, onPick }: { list: any[]; onPick: (items: any[]) => void }) {
  const groups = new Map<string, any[]>(); for (const u of list) { const k = `${u.item.row.name}|${u.field}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(u); }
  return <>{[...groups].map(([k, l]) => { const u = l[0], I = iconOf(u.item.kind, u.item.row.name), word = `${(fieldInfo(u.field) as any).label} (${u.field})`;
    return <button key={k} type="button" title={l.length > 1 ? `${word}. Click to select all ${l.length}.` : word} onClick={() => onPick(l.map((x) => x.item))} className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-[11.5px] hover:bg-accent"><I className="size-3 shrink-0" style={{ color: colorOf(u.item.kind, u.item.row) }} /><span className="truncate">{ed.titleOf(u.item)}</span>{l.length > 1 && <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">{l.length}×</span>}</button>; })}</>;
}
export function SwitchesWindow({ close }: { close: () => void }) {
  useEditor(); const here = useStageStays(close), [q, setQ] = React.useState(""), text = q.trim().toLowerCase(); if (!here) return null;
  const show = (items: any[]) => { close(); ed.select(items, { focus: true }); };
  const groups = switchGroups(ed.stage).filter((g: any) => !text || String(g.id) === text || g.uses.some((u: any) => `${ed.titleOf(u.item)} ${u.item.row.name}`.toLowerCase().includes(text))), scopes = [...new Set(groups.map((g: any) => g.scope))] as string[];
  return (
    <><DialogHeader><DialogTitle>Switches</DialogTitle><DialogDescription>Left: what turns it on. Right: what waits for it. Click something to go to it in the 3D view.</DialogDescription></DialogHeader>
    <div className="flex min-h-0 flex-1 flex-col rounded-md border" data-switches>
      <div className="shrink-0 border-b p-2"><div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Find by number or object" aria-label="Find a switch" className="h-8 pl-7 text-xs" /></div></div>
      {!groups.length ? <Empty icon={ToggleRight} title={text ? "No switch matches" : "Nothing uses switches here"} text="Give an object a switch in its Switches section, then give the same number to what should wait for it." /> : <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {scopes.map((s) => <div key={s} className="mb-3"><div className="px-1 pb-1 text-xs font-semibold">{s === "*" ? "Whole galaxy" : zoneTitle(s)}</div>
          <div className="grid grid-cols-2 items-start gap-1.5">{groups.filter((g: any) => g.scope === s).map((g: any) => {
            const sets = g.uses.filter((u: any) => u.role === "sets"), waits = g.uses.filter((u: any) => u.role === "waits"), both = g.uses.filter((u: any) => u.role === "both");
            return <div key={g.key} data-switch={g.id} className="rounded-md border bg-card p-1.5"><div className="mb-0.5 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><ToggleRight className="size-3.5 text-[#ffe54b]" /><span className="font-medium tabular-nums text-foreground">{g.id}</span>{!sets.length && !both.length && <Hint text="Nothing turns this switch on."><TriangleAlert className="size-3 text-warning" /></Hint>}</div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1"><div><Uses list={[...sets, ...both]} onPick={show} />{!sets.length && !both.length && <span className="px-1 text-[11px] text-muted-foreground">Nothing</span>}</div><ArrowRight className="size-3 text-muted-foreground" /><div><Uses list={waits} onPick={show} />{!waits.length && <span className="px-1 text-[11px] text-muted-foreground">{both.length > 1 ? "Among them" : "Nothing waits"}</span>}</div></div></div>;
          })}</div></div>)}
      </div>}
    </div></>
  );
}

// What turns on what: every switch of the galaxy with everything that uses it.
import * as React from "react";
import { ArrowRight, Search, ToggleRight, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ed, useEditor } from "@/app/editor";
import { Empty, Hint } from "@/app/common";
import { switchGroups } from "../../../js/core/checks.js";
import { fieldInfo } from "../../../js/data/fields.js";
import { colorOf } from "../../../js/data/colors.js";
import { zoneTitle } from "../../../js/core/names.js";
import { iconOf } from "./icons";

// The same kind of object using the switch the same way is one line: "Red Blue Turn Block 46×".
function Uses({ list }: { list: any[] }) {
  const groups = new Map<string, any[]>(); for (const u of list) { const k = `${u.item.row.name}|${u.field}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(u); }
  return <>{[...groups].map(([k, l]) => { const u = l[0], I = iconOf(u.item.kind, u.item.row.name), word = (fieldInfo(u.field) as any).label;
    return <button key={k} type="button" title={l.length > 1 ? `${word}. Click to select all ${l.length}.` : word} onClick={() => ed.select(l.map((x) => x.item), { focus: true })} className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left text-[11.5px] hover:bg-accent"><I className="size-3 shrink-0" style={{ color: colorOf(u.item.kind, u.item.row) }} /><span className="truncate">{ed.titleOf(u.item)}</span>{l.length > 1 && <span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">{l.length}×</span>}</button>; })}</>;
}
export function SwitchesPanel() {
  useEditor(); const [q, setQ] = React.useState(""), text = q.trim().toLowerCase();
  const groups = switchGroups(ed.stage).filter((g: any) => !text || String(g.id) === text || g.uses.some((u: any) => `${ed.titleOf(u.item)} ${u.item.row.name}`.toLowerCase().includes(text))), scopes = [...new Set(groups.map((g: any) => g.scope))] as string[];
  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b p-2"><div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find by number or object" aria-label="Find a switch" className="h-8 pl-7 text-xs" /></div></div>
      {!groups.length ? <Empty icon={ToggleRight} title={text ? "No switch matches" : "Nothing uses switches here"} text="Give an object a switch in its Switches section, then give the same number to what should wait for it." /> : <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {scopes.map((s) => <div key={s} className="mb-3"><div className="px-1 pb-1 text-xs font-semibold">{s === "*" ? "Whole galaxy" : zoneTitle(s)}</div>
          <div className="flex flex-col gap-1.5">{groups.filter((g: any) => g.scope === s).map((g: any) => {
            const sets = g.uses.filter((u: any) => u.role === "sets"), waits = g.uses.filter((u: any) => u.role === "waits"), both = g.uses.filter((u: any) => u.role === "both");
            return <div key={g.key} data-switch={g.id} className="rounded-md border bg-card p-1.5"><div className="mb-0.5 flex items-center gap-1.5 px-1 text-[11px] text-muted-foreground"><ToggleRight className="size-3.5 text-[#ffe54b]" /><span className="font-medium tabular-nums text-foreground">{g.id}</span>{!sets.length && !both.length && <Hint text="Nothing turns this switch on."><TriangleAlert className="size-3 text-warning" /></Hint>}</div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1"><div><Uses list={[...sets, ...both]} />{!sets.length && !both.length && <span className="px-1 text-[11px] text-muted-foreground">Nothing</span>}</div><ArrowRight className="size-3 text-muted-foreground" /><div><Uses list={waits} />{!waits.length && <span className="px-1 text-[11px] text-muted-foreground">{both.length > 1 ? "Among them" : "Nothing waits"}</span>}</div></div></div>;
          })}</div></div>)}
      </div>}
      <p className="m-0 shrink-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">Left: what turns it on. Right: what waits for it.</p>
    </div>
  );
}

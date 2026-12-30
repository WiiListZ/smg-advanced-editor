// Mistakes found in the galaxy, with a button that fixes them when there is one right way.
import * as React from "react";
import { ArrowRight, CircleCheck, CircleX, Info, RefreshCw, TriangleAlert, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ed, useEditor } from "@/app/editor";

const LOOK = { error: [CircleX, "text-red-400"], warning: [TriangleAlert, "text-warning"], info: [Info, "text-sky-300"] } as any;
export function ChecksPanel() {
  useEditor(); const list = [...ed.problems].sort((a, b) => ["error", "warning", "info"].indexOf(a.level) - ["error", "warning", "info"].indexOf(b.level)), fixable = list.filter((p) => p.fix && !p.fix.open && p.level !== "info");
  const fixAll = async () => { await ed.mend(fixable); await ed.check(); };
  return (
    <div className="flex h-full flex-col" data-checks={list.length}>
      <div className="flex shrink-0 items-center gap-2 border-b p-2"><span className="min-w-0 flex-1 px-1 text-xs text-muted-foreground">{list.length ? `${list.length} ${list.length === 1 ? "thing" : "things"} to look at` : "No mistakes found"}</span>{fixable.length > 1 && <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void fixAll()}><Wrench />Fix all</Button>}<Button size="icon" variant="ghost" className="size-7" aria-label="Look again" title="Look again" onClick={() => void ed.check()}><RefreshCw /></Button></div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        {!list.length && <div className="flex flex-col items-center gap-2 px-6 py-10 text-center text-xs text-muted-foreground"><CircleCheck className="size-6 text-green-400" />Start points, stars, links, zones and models are all there.</div>}
        {list.map((p, i) => { const [I, color] = LOOK[p.level]; return <div key={i} data-problem={p.level} className="flex gap-2 rounded-md border bg-card p-2.5"><I className={`mt-0.5 size-3.5 shrink-0 ${color}`} /><div className="flex min-w-0 flex-1 flex-col gap-1.5"><div className="text-xs font-medium">{p.title}</div><p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">{p.text}</p>{(p.items?.length > 0 || p.fix) && <div className="flex flex-wrap gap-1.5">{p.fix && <Button size="sm" variant="secondary" className="h-6 px-2 text-[11px]" data-fix onClick={async () => { await ed.mend([p]); if (!p.fix.open) await ed.check(); }}>{p.fix.open ? <ArrowRight /> : <Wrench />}{p.fix.label}</Button>}{p.items?.length > 0 && <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" onClick={() => ed.select(p.items, { focus: true })}>Show {p.items.length === 1 ? "it" : `them (${p.items.length})`}</Button>}</div>}</div></div>; })}
      </div>
    </div>
  );
}

// The materials of a model as a list: what lies on each of them, and what it does or sounds like when it is
// touched. Several can be ticked and changed together. The same list is in the galaxy, in the collision
// editor and in the Collision tab of Models.
import * as React from "react";
import { BrickWall, Footprints, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { useCollision } from "@/app/collision";
import { Hint } from "@/app/common";
import { ed } from "@/app/editor";
import { playSteps } from "@/app/footsteps";
import { StepsSelect } from "@/app/surface-fields";
import { STEPS, SURFACES, typesOf } from "../../../js/editor/collision-colors.js";
import { codesIn } from "../../../js/formats/pa.js";
import { Pixels } from "../models/Textures";

/** surface, steps: the type of everything on it, or "mixed". place: where the model stands. */
export interface MaterialRow { key: string; asset: any; index: number; mat: any; tris: number[]; surface: string; steps: string; place?: any }
/** list: what materialsUnder found. */
export function materialRows(asset: any, list: any[], place?: any): MaterialRow[] {
  const k = ed.library.collision(asset), of = (as: string) => { const type = typesOf(asset, as); return (tris: number[]) => { const all = new Set<string>(tris.map((t) => type(k.flags[t]))); return all.size === 1 ? [...all][0] : "mixed"; }; }, surface = of("surface"), steps = of("steps");
  return list.map((x) => ({ ...x, key: `${asset.name}|${x.index}`, asset, place, surface: surface(x.tris), steps: steps(x.tris) }));
}
const same = (rows: MaterialRow[], by: "surface" | "steps") => (rows.every((r) => r[by] === rows[0][by]) ? rows[0][by] : "mixed");
/** The footsteps of a surface are heard when they are chosen. */
export const hear = (type: string) => { if (type[0] === "S" && type !== "S0") void playSteps(Number(type.slice(1))).catch(() => {}); };

function TypeSelect({ value, by, label, className, onValue }: { value: string; by: "surface" | "steps"; label: string; className?: string; onValue: (type: string) => void }) {
  const list = codesIn(by === "steps" ? STEPS : SURFACES, ed.game.id) as any[];
  return <SelectBox aria-label={label} className={cn("h-7 px-1.5 text-[11px] text-foreground", className)} value={value} onChange={(e) => { if (e.target.value === "mixed") return; onValue(e.target.value); hear(e.target.value); }}>{value === "mixed" && <option value="mixed">Different</option>}{list.map((x) => <option key={x.key} value={x.key}>{x.title}</option>)}{value !== "mixed" && !list.some((x) => x.key === value) && <option value={value}>{value.slice(1)}</option>}</SelectBox>;
}

/** What the colours, the lists and the brush are about: what a surface does, or how steps sound on it. */
export function ByToggle({ className }: { className?: string }) {
  const c = useCollision();
  return <div role="radiogroup" aria-label="What is shown and changed" data-collision-by={c.by} className={cn("grid shrink-0 grid-cols-2 gap-0.5 rounded-md border p-0.5", className)}>{([["surface", "Surface", BrickWall, "What it does to whoever touches it. The colours, the lists and the brush are about that."], ["steps", "Footsteps", Footprints, "How steps sound on it. The colours, the lists and the brush are about that, and what the surface does stays as it is."]] as const).map(([id, label, Icon, text]) => <Hint key={id} title={label} text={text}><button type="button" role="radio" aria-checked={c.by === id} data-by={id} onClick={() => c.setBy(id)} className={cn("flex h-6 cursor-pointer items-center justify-center gap-1.5 rounded text-[11.5px] text-muted-foreground hover:text-foreground [&_svg]:size-3.5", c.by === id && "bg-accent text-foreground")}><Icon />{label}</button></Hint>)}</div>;
}

/** ticked: keys of rows. onTick: the rows ticked from now on. give: everything on these rows gets this type. */
export function MaterialList({ rows, ticked, onTick, onOpen, give, className }: { rows: MaterialRow[]; ticked: Set<string>; onTick: (rows: MaterialRow[]) => void; onOpen?: (row: MaterialRow) => void; give: (rows: MaterialRow[], type: string) => void; className?: string }) {
  const { by } = useCollision(), last = React.useRef<string | null>(null), on = rows.filter((r) => ticked.has(r.key)), many = on.length > 1, tris = React.useMemo(() => { const by = new Map<any, Set<number>>(); for (const r of on) { let s = by.get(r.asset); if (!s) by.set(r.asset, s = new Set()); for (const t of r.tris) s.add(t); } return [...by.values()].reduce((n, s) => n + s.size, 0); }, [on.map((r) => r.key).join(), rows]);
  const flip = (r: MaterialRow) => { last.current = r.key; onTick(ticked.has(r.key) ? on.filter((x) => x !== r) : rows.filter((x) => x === r || ticked.has(x.key))); };
  const click = (r: MaterialRow, e: React.MouseEvent) => { const from = rows.findIndex((x) => x.key === last.current), to = rows.indexOf(r); if (e.ctrlKey || e.metaKey) flip(r); else if (e.shiftKey && from >= 0) onTick(rows.filter((x, i) => ticked.has(x.key) || (i >= Math.min(from, to) && i <= Math.max(from, to)))); else { last.current = r.key; onTick([r]); } };
  return <>
    <label className="flex h-8 shrink-0 cursor-pointer items-center gap-2 px-2.5 text-[11px] text-muted-foreground"><Checkbox aria-label="All materials" checked={on.length === rows.length ? true : on.length ? "indeterminate" : false} onCheckedChange={() => onTick(on.length === rows.length ? [] : rows)} />All {rows.length} {rows.length === 1 ? "material" : "materials"}</label>
    <div className={cn("min-h-0 overflow-y-auto px-1 pb-1", className)}>{rows.map((r) => { const t = r.mat.texNo.find((n: any) => n != null && r.asset.model.textures[n]), lit = ticked.has(r.key); return <div key={r.key} data-collision-material={r.mat.name} data-type={r[by]} data-ticked={lit || undefined} className={cn("flex h-11 items-center gap-2 rounded px-1.5 hover:bg-accent/70", lit && "bg-accent")}>
      <Checkbox aria-label={`Choose ${r.mat.name}`} checked={lit} onCheckedChange={() => flip(r)} />
      <button type="button" title={r.mat.name} onClick={(e) => click(r, e)} onDoubleClick={() => onOpen?.(r)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">{t != null ? <Pixels t={r.asset.model.textures[t]} className="size-7 shrink-0" /> : <span className="size-7 shrink-0 rounded border bg-muted" />}<span className="min-w-0"><span className="block truncate text-[11.5px] leading-tight">{r.mat.name}</span><span className="block text-[10px] tabular-nums text-muted-foreground">{r.tris.length.toLocaleString("en")} △</span></span></button>
      <TypeSelect value={r[by]} by={by} label={`${by === "steps" ? "Footsteps" : "Surface"} of ${r.mat.name}`} className="w-[104px] shrink-0" onValue={(type) => give([r], type)} />
    </div>; })}</div>
    <div className="shrink-0 border-t p-2.5" data-material-group={on.length}>{on.length ? <>
      <div className="mb-2 flex items-center gap-2 text-xs"><span className="min-w-0 flex-1 truncate font-semibold" title={many ? on.map((r) => r.mat.name).join(", ") : undefined}>{many ? `${on.length} materials together` : on[0].mat.name}</span><span className="shrink-0 text-[10.5px] tabular-nums text-muted-foreground">{tris.toLocaleString("en")} △</span><Button size="icon" variant="ghost" className="size-5" aria-label="Choose none" onClick={() => onTick([])}><X /></Button></div>
      <div className="grid grid-cols-[62px_1fr] items-center gap-x-2 gap-y-1.5 text-[11px] text-muted-foreground">
        <span>Surface</span><TypeSelect by="surface" value={same(on, "surface")} label={many ? "Surface of the chosen materials" : "Surface of the chosen material"} className="h-8 w-full" onValue={(type) => give(on, type)} />
        <span>Footsteps</span><StepsSelect value={same(on, "steps") === "mixed" ? 0 : Number(same(on, "steps").slice(1))} mixed={same(on, "steps") === "mixed"} onValue={(n) => give(on, `S${n || 0}`)} />
      </div>
    </> : <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">Tick materials to change them together: what they do, and how steps sound on them.</p>}</div>
  </>;
}

// The collision of the model in the Models section: what each material does when it is touched. The
// triangles themselves are changed in a window of their own.
import * as React from "react";
import { BrickWall, Repeat } from "lucide-react";
import { Button } from "@/components/ui/button";
import { collision, materialsLabel, useCollision } from "@/app/collision";
import { SectionTitle } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { editCollision } from "../../../js/core/edit-collision.js";
import { nameInCopy } from "../../../js/core/new-model.js";
import { codesOfType, surfaceInfo, typesOf } from "../../../js/editor/collision-colors.js";
import { materialsUnder } from "../../../js/editor/collision-materials.js";
import { isNothing } from "../../../js/editor/collision-shapes.js";
import { Swatch } from "../level/CollisionPanel";
import { ByToggle, MaterialList, materialRows, type MaterialRow } from "../level/MaterialList";
import type { OpenModel } from "./state";
import { modelCollisionScope } from "./Unique";

/** Opens another copy in the section when a change was only for some objects. */
const follow = (m: OpenModel, to: any) => { if (typeof to === "string" && to !== m.name) { ed.modelKeep = true; ed.openModel(to, ed.modelFrom); } };
export function Collisions({ m, onChoose }: { m: OpenModel; onChoose: (material: number) => void }) {
  const { by } = useCollision(), [ticked, setTicked] = React.useState<Set<number>>(() => new Set()), kept = React.useRef(m.name); React.useEffect(() => { if (kept.current !== m.name) setTicked(new Set()); kept.current = m.name; }, [m.name]); React.useEffect(() => () => { if (!collision.stage) collision.setBy("surface"); }, []);
  const a = m.asset, k = ed.library.collision(a), has = !!k && !isNothing(k), files = a.files.filter((f: any) => /\.kcl$/i.test(f.path)) as any[], open = (file?: string) => ed.openCollision(m.name, ed.modelFrom, file);
  const { rows, counts } = React.useMemo(() => { if (!has) return { rows: [] as MaterialRow[], counts: [] as [string, number][] }; const type = typesOf(a), by = new Map<string, number>(); for (let t = 0; t < k.count; t++) if (!k.valid || k.valid[t]) { const x = type(k.flags[t]); by.set(x, (by.get(x) || 0) + 1); } return { rows: materialRows(a, materialsUnder(a, k).list), counts: [...by].sort((x, y) => y[1] - x[1]) }; }, [a, k, a.pa, by]);
  const give = async (list: MaterialRow[], type: string) => {
    const to = await modelCollisionScope(m.name, ed.modelFrom); if (!to) return; const name = to === true ? m.name : to, tris = [...new Set(list.flatMap((r) => r.tris))], codes = codesOfType(type); if (name !== m.name) kept.current = name;
    try { await editCollision(ed.game, materialsLabel(list, type), [{ path: `ObjectData/${name}.arc`, kcl: nameInCopy(a.kclFile.path, m.name, name), tris, codes: () => codes }] as any); follow(m, name); } catch (e) { ed.fail("The collision was not changed", e); }
  };
  return (
    <div className="flex h-full flex-col" data-collisions={has ? "has" : "none"}>
      <div className="flex shrink-0 flex-col gap-2 border-b p-3"><Button size="sm" data-collision-start onClick={() => open()}><BrickWall />Open the collision editor…</Button><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{has ? "Paint, move and draw triangles on the model. Here you can change whole materials." : "Mario passes through it now. Give it a collision made from its model, or draw one."}</p>{has && <ByToggle />}</div>
      {rows.length > 0 ? <div className="flex min-h-0 flex-1 flex-col" data-collision-materials={rows.length}><MaterialList rows={rows} ticked={new Set(rows.filter((r) => ticked.has(r.index)).map((r) => r.key))} onTick={(list) => { setTicked(new Set(list.map((r) => r.index))); if (list.length === 1) onChoose(list[0].index); }} onOpen={() => open()} give={(list, type) => void give(list, type)} className="flex-1" /></div>
        : <div className="min-h-0 flex-1">{has && <p className="m-0 p-4 text-xs leading-relaxed text-muted-foreground">Its collision does not lie on what is seen: it is changed in the collision editor.</p>}</div>}
      {files.length > 1 && <div className="max-h-40 shrink-0 overflow-y-auto border-t p-2"><SectionTitle className="mt-0 px-1.5 first:mt-0">Its parts</SectionTitle><div className="flex flex-col">{files.map((f) => <button key={f.path} type="button" data-collision-file={f.path} onClick={() => open(f.path)} className="flex h-7 cursor-pointer items-center gap-2 rounded px-2 text-left text-xs hover:bg-accent"><BrickWall className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{f.path.split("/").pop().replace(/\.kcl$/i, "")}</span></button>)}</div></div>}
      <div className="flex shrink-0 flex-col gap-2 border-t p-3">
        {has && <div className="flex max-h-28 flex-col gap-1 overflow-y-auto" data-collision-counts={counts.length}>{counts.map(([type, n]) => <div key={type} className="flex items-center gap-2 text-[11.5px]"><Swatch type={type} /><span className="min-w-0 flex-1 truncate">{surfaceInfo(type).title}</span><span className="tabular-nums text-muted-foreground">{n.toLocaleString("en")}</span></div>)}</div>}
        <Button size="sm" variant="outline" data-collision-whole onClick={() => void dialogs.open("objectCollision", { name: m.name, from: ed.modelFrom }).then((to) => follow(m, to))}><Repeat />{has ? "Make it again, or take it away…" : "Give it a collision…"}</Button>
      </div>
    </div>
  );
}

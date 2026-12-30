// Gives a collision to any object, changes the one it has, or takes it away.
import * as React from "react";
import * as THREE from "three";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { useJob } from "@/app/common";
import { NumberField } from "@/app/number-field";
import { StepsSelect } from "@/app/surface-fields";
import { ed, type Entry } from "@/app/editor";
import { addSolid } from "@/app/solids";
import { collision } from "@/app/collision";
import { SURFACES, surfaceInfo } from "../../../js/editor/collision-colors.js";
import { boxOf, simplify } from "../../../js/editor/collision-shapes.js";
import { collisionFiles, hasCollision, setObjectCollision, takesCollision } from "../../../js/core/object-collision.js";
import { classOf, freeName } from "../../../js/core/new-model.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { codesIn } from "../../../js/formats/pa.js";
import { sharedByName, sharesCollision } from "@/views/models/Unique";
import { ObjectPicture } from "./Catalogue";

type Tri = number[][];
/** The model at rest as triangles, facing outwards. */
function trianglesOf(assets: any[]): Tri[] {
  const out: Tri[] = []; for (const a of assets) { const p = a.rest.attributes.position, x = a.rest.index; for (let i = 0; i + 2 < x.count; i += 3) { const t = [0, 1, 2].map((k) => { const n = x.getX(i + k); return [p.getX(n), p.getY(n), p.getZ(n)]; }), u = new THREE.Vector3(...(t[1] as [number, number, number])).sub(new THREE.Vector3(...(t[0] as [number, number, number]))), w = new THREE.Vector3(...(t[2] as [number, number, number])).sub(new THREE.Vector3(...(t[0] as [number, number, number]))); if (u.cross(w).length() > 0.02) out.push(t); } } return out;
}
function Option({ on, onClick, label, text, id }: { on: boolean; onClick: () => void; label: string; text: string; id: string }) {
  return <button type="button" role="radio" aria-checked={on} data-choice={id} onClick={onClick} className={cn("flex w-full cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-left hover:bg-accent", on && "border-foreground/50 bg-accent")}><span className={cn("mt-0.5 size-3.5 shrink-0 rounded-full border border-muted-foreground", on && "border-[4px] border-foreground")} /><span className="min-w-0"><span className="block text-[13px] font-medium">{label}</span><span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted-foreground">{text}</span></span></button>;
}
/** Of an object of the galaxy (entry), or of a model by its name (name, with the objects it was opened from). inside: as part of another window. close: gets the name of the model that has it now. */
export function ObjectCollision({ entry, name: model, from = [], inside, close }: { entry?: Entry; name?: string; from?: Entry[]; inside?: boolean; close: (v?: any) => void }) {
  const mine = React.useMemo(() => (entry ? [entry] : from.filter((e) => (modelNameOf(e.row.name) || e.row.name) === model)), [entry, from, model]), name: string = mine[0]?.row.name || model!, archive = modelNameOf(name) || name, title = ed.objectTitle(name), here = React.useMemo(() => [...(ed.viewport?.entries.values() || [])].filter((e: any) => e.row?.name === name).length, [name]);
  const info = useJob(async () => {
    const assets = await ed.library.get(name), doc = await ed.game.peek(`ObjectData/${archive}.arc`), files = doc?.files || [], glass = !!assets[0]?.glass, tris = glass ? [] : trianglesOf(assets);
    return { coded: !(await classOf(ed.game, name)), has: hasCollision(files, archive), takes: !!doc && (await takesCollision(ed.game, name, files)), tris, glass, files: !!doc };
  }, [name]).value;
  const [shared, setShared] = React.useState(true); React.useEffect(() => { void (entry ? sharesCollision(entry) : sharedByName(archive, mine.length)).then(setShared); }, [entry, archive, mine]);
  const [what, setWhat] = React.useState<"model" | "simple" | "box" | "none" | null>(null), [target, setTarget] = React.useState(300), [chosen, setScope] = React.useState<"all" | "one" | null>(null), scope = info && !info.takes && !mine.length ? "one" : !shared ? "all" : chosen ?? (info?.takes && !info.coded ? "one" : "all"), [type, setType] = React.useState("F0"), [sound, setSound] = React.useState(0), [busy, setBusy] = React.useState(false);
  // The code of the object never looks for a collision, and there is no place for a solid: only a copy can have one.
  const copyOnly = !!info && !info.takes && !mine.length;
  const n = info?.tris.length || 0, big = n > 3000, how = what ?? (info?.has ? "none" : big ? "simple" : "model"), apart = !!info && !info.takes && !copyOnly, can = !!info && (how === "none" ? info.has : n > 0), s = surfaceInfo(type);
  const rename = (to: string | null) => (to && mine.length ? { targets: mine.map((e) => e.table), fn: () => { for (const e of mine) e.row.name = to; } } : null);
  const done = async () => {
    setBusy(true); let now = archive;
    try {
      if (how === "none") {
        const to = scope === "one" ? await freeName(ed.game, archive) : null; await setObjectCollision(ed.game, archive, null, { to, label: `Take the collision away from ${title}`, also: rename(to) } as any); now = to || archive;
        toast.success(`${title}: collision taken away`, { description: "Mario passes through it. Ctrl+Z brings it back." });
      } else {
        const all = info!.tris, tris = how === "model" ? all : how === "simple" ? simplify(all, target) : boxOf(all), codes = { [s.part]: s.value, Sound_code: sound };
        if (apart) await addSolid(tris, codes, mine[0]);
        else { const to = scope === "one" ? await freeName(ed.game, archive) : null; await setObjectCollision(ed.game, archive, collisionFiles(tris, codes), { to, label: `Give ${title} a collision`, also: rename(to) } as any); now = to || archive; toast.success(`${title} can be touched now`, { description: `${to ? `The copy is called ${to}. ` : ""}${tris.length.toLocaleString("en")} triangles.`, action: inside || collision.stage ? undefined : { label: "Edit it", onClick: () => { const e = entry && ed.viewport?.entries.get(entry.key); if (e) void collision.open(e); else ed.openCollision(now, mine); } } }); }
      }
      ed.library.planets = null; ed.viewport?.sync(); collision.changed(); if (inside) setBusy(false); close(now);
    } catch (e) { ed.fail("The collision was not changed", e); setBusy(false); }
  };
  return <>
    {!inside && <DialogHeader><DialogTitle>Collision of {title}</DialogTitle><DialogDescription>{!info ? "Reading its files…" : info.has ? "It can be touched. Take its collision away, or make a new one from its model." : "Mario passes through it now. Give it a collision made from its model."}</DialogDescription></DialogHeader>}
    {info && <div className="flex min-w-0 flex-col gap-4" data-object-collision={info.has ? "has" : "none"}>
      <div className="flex items-start gap-4">{!inside && <ObjectPicture o={{ kind: "object", name }} className="h-24 w-28 shrink-0" />}
        <div className="flex min-w-0 flex-1 flex-col gap-2" role="radiogroup" aria-label="Collision">
          {info.has && <Option id="none" on={how === "none"} onClick={() => setWhat("none")} label="No collision" text="Mario, enemies and shells pass through it. It is still drawn." />}
          {n > 0 && <><Option id="model" on={how === "model"} onClick={() => setWhat("model")} label="Like the model" text={`Every one of its ${n.toLocaleString("en")} triangles.${big ? " That is a lot for the console: a simpler one works better." : ""}`} />
            {n > 40 && <Option id="simple" on={how === "simple"} onClick={() => setWhat("simple")} label="Like the model, simpler" text="Fewer and larger triangles with the same outline." />}
            <Option id="box" on={how === "box"} onClick={() => setWhat("box")} label="A box" text="The box the model fits in." /></>}
          {!n && !info.has && <p className="m-0 text-xs leading-relaxed text-muted-foreground">It has no model to take a shape from. Put an Invisible solid there, from the Add menu.</p>}
        </div></div>
      {how !== "none" && n > 0 && <div className={cn("grid items-center gap-y-2 text-xs", inside ? "grid-cols-[72px_1fr] gap-x-2" : "grid-cols-[112px_1fr] gap-x-4")}>
        {how === "simple" && <><span>Triangles</span><NumberField aria-label="Triangles" value={target} min={12} max={5000} step={50} integer onValue={setTarget} className="w-32" /></>}
        <span>Surface</span><SelectBox aria-label="Surface" className="w-full" value={type} onChange={(e) => setType(e.target.value)}>{codesIn(SURFACES, ed.game.id).map((x: any) => <option key={x.key} value={x.key}>{x.title}</option>)}</SelectBox>
        <span>Footsteps</span><StepsSelect value={sound} onValue={(n) => setSound(n || 0)} />
        <span /><p className="m-0 text-[11.5px] text-muted-foreground">{s.text}</p>
      </div>}
      {apart && how !== "none" ? <p className="m-0 text-xs leading-relaxed text-muted-foreground" data-apart>A {title} is run by code of its own that never looks for a collision. An invisible solid of the same shape is put in its place: it does not follow the object if it moves.</p>
        : copyOnly && n > 0 ? <p className="m-0 text-xs leading-relaxed text-muted-foreground" data-copy-only>A {title} is run by code of its own that never looks for a collision. A copy of it gets one: it looks the same and can be touched, but it stands still. Find it in Add › Object, under Custom.</p>
        : can && shared && <div className="flex flex-col gap-2" role="radiogroup" aria-label="Which ones">
          {info.takes && <Option id="one" on={scope === "one"} onClick={() => setScope("one")} label="Only this one" text={info.coded ? "It becomes a copy that looks the same, but stands still and does nothing by itself: the game knows what this object does by its name." : "It becomes a copy with files of its own. The others stay as they are."} />}
          <Option id="all" on={scope === "all"} onClick={() => setScope("all")} label={`Every ${title}`} text={`${here > 1 ? `${here} in this galaxy, and all` : "All"} the others in the game: they share one collision.`} />
        </div>}
    </div>}
    <DialogFooter>{!inside && <Button variant="outline" onClick={() => close()}>Cancel</Button>}<Button data-collision-go className={cn(inside && "w-full")} disabled={!can || busy} onClick={() => void done()}>{how === "none" ? "Take it away" : apart ? "Add the solid" : copyOnly ? "Make the copy" : info?.has ? "Replace the collision" : "Give it a collision"}</Button></DialogFooter>
  </>;
}

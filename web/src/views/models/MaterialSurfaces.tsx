// What every material of a new model does when it is touched: one card for each, with its picture. As in
// the collision editor, several can be ticked and changed together.
import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/app/common";
import { ed } from "@/app/editor";
import { NumberField } from "@/app/number-field";
import { CodeSelect, StepsSelect, SURFACE_HELP } from "@/app/surface-fields";
import { surfaceFromName } from "../../../js/data/material-names.js";
import { CAMERA_CODES, codesIn, CODE_LISTS, FLOOR_CODES, WALL_CODES } from "../../../js/formats/pa.js";

/** solid: can it be touched. named: the values come from the name of the material. */
export interface Surface { solid: boolean; Floor_code: number; Wall_code: number; Sound_code: number; Camera_through: number; camera_id: number; named?: boolean }
const PLAIN: Surface = { solid: true, Floor_code: 0, Wall_code: 0, Sound_code: 0, Camera_through: 0, camera_id: 255 };
/** A first guess for each material, from what it or its texture is called. */
export const guessSurfaces = ({ materials, textures }: any): Surface[] => materials.map((m: any) => { const has = (f: string, v: number) => codesIn((CODE_LISTS as any)[f], ed.game.id).some((c: any) => c.value === v), g = surfaceFromName(m.name, has) || (m.texture >= 0 && surfaceFromName(textures[m.texture].name, has)); return { ...PLAIN, ...g, named: !!g }; });
export const codesOfSurface = ({ solid, named, ...codes }: Surface) => (solid ? codes : null);

/** The texture of a material, or its colour. */
export function MaterialPicture({ source, index, className }: { source: any; index: number; className?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null), m = source.materials[index], t = source.textures[m.texture];
  React.useEffect(() => {
    const c = ref.current; if (!c) return; c.width = c.height = 128; const x = c.getContext("2d")!, rgb = `rgb(${m.color.slice(0, 3).map((v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join()})`; x.clearRect(0, 0, 128, 128);
    if (!t) { x.fillStyle = rgb; x.fillRect(0, 0, 128, 128); return; }
    const s = 128 / Math.min(t.width, t.height), w = t.width * s, h = t.height * s; x.drawImage(t.image, (128 - w) / 2, (128 - h) / 2, w, h); if (m.color.slice(0, 3).some((v: number) => v < 0.99)) { x.globalCompositeOperation = "multiply"; x.fillStyle = rgb; x.fillRect(0, 0, 128, 128); x.globalCompositeOperation = "destination-in"; x.drawImage(t.image, (128 - w) / 2, (128 - h) / 2, w, h); }
  }, [m, t]);
  return <canvas ref={ref} className={cn("shrink-0 rounded border bg-[#2a2c31]", className)} />;
}
const F = ({ label, help, children }: { label: string; help: string; children: React.ReactNode }) => <div className="flex min-w-0 flex-col gap-1"><span className="flex items-center gap-1 text-[11px] text-muted-foreground">{label}<InfoTip text={help} className="size-3" /></span>{children}</div>;
function Fields({ s, mixed, onChange }: { s: Surface; mixed?: (k: keyof Surface) => boolean; onChange: (patch: Partial<Surface>) => void }) {
  const mix = (k: keyof Surface) => !!mixed?.(k);
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2">
    <F label="Ground" help={SURFACE_HELP.ground}><CodeSelect label="Ground" list={codesIn(FLOOR_CODES, ed.game.id)} value={s.Floor_code} mixed={mix("Floor_code")} onValue={(v) => onChange({ Floor_code: v! })} /></F>
    <F label="Walls" help={SURFACE_HELP.other}><CodeSelect label="Walls" list={WALL_CODES} value={s.Wall_code} mixed={mix("Wall_code")} onValue={(v) => onChange({ Wall_code: v! })} /></F>
    <F label="Footsteps" help={SURFACE_HELP.sound}><StepsSelect value={s.Sound_code} mixed={mix("Sound_code")} onValue={(v) => onChange({ Sound_code: v! })} /></F>
    <F label="Camera" help={SURFACE_HELP.camera}><CodeSelect label="Camera" list={CAMERA_CODES} value={s.Camera_through} mixed={mix("Camera_through")} onValue={(v) => onChange({ Camera_through: v! })} /></F>
    <F label="Camera number" help={SURFACE_HELP.number}>{s.camera_id === 255 && !mix("camera_id") ? <button type="button" onClick={() => onChange({ camera_id: 0 })} className="h-8 w-full cursor-pointer rounded-md border bg-background px-2 text-left text-xs hover:bg-accent" aria-label="Camera number">None</button> : <NumberField aria-label="Camera number" value={mix("camera_id") ? 255 : s.camera_id} min={0} max={255} step={1} onValue={(v) => onChange({ camera_id: Math.round(v) })} />}</F>
  </div>;
}
/** triangles: how many each material has. A click on a card makes that part of the model blink. ticked: those that are changed together; with none it is all of them. */
export function MaterialSurfaces({ source, triangles, surfaces, onChange, chosen, onChoose, ticked, onTick }: { source: any; triangles: number[]; surfaces: Surface[]; onChange: (s: Surface[]) => void; chosen: number; onChoose: (i: number) => void; ticked: Set<number>; onTick: (t: Set<number>) => void }) {
  const used = surfaces.map((_, i) => i).filter((i) => triangles[i] > 0), some = used.filter((i) => ticked.has(i)), group = some.length ? some : used, solid = group.filter((i) => surfaces[i].solid), first = surfaces[solid[0]] || PLAIN, named = used.filter((i) => surfaces[i].named).length, list = React.useRef<HTMLDivElement>(null);
  const change = (which: number[], patch: Partial<Surface>) => onChange(surfaces.map((s, i) => (which.includes(i) ? { ...s, ...patch, named: false } : s)));
  const tick = (i: number) => { const n = new Set(ticked); if (n.has(i)) n.delete(i); else n.add(i); onTick(n); }, last = React.useRef(-1), choose = (i: number, e: React.MouseEvent) => { if (e.ctrlKey || e.metaKey) tick(i); else if (e.shiftKey && last.current >= 0) { const [a, b] = [used.indexOf(last.current), used.indexOf(i)].sort((x, y) => x - y); onTick(new Set([...ticked, ...used.slice(a, b + 1)])); } else onChoose(i); last.current = i; };
  React.useEffect(() => { list.current?.querySelector(`[data-material="${chosen}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [chosen]);
  return <div ref={list} className="flex flex-col gap-2.5" data-materials={used.length}>
    <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">Say what each material does when Mario touches it. Click a card, or a part of the model, to see which one it is.{named > 0 ? ` ${named === used.length ? "They are" : `${named} ${named === 1 ? "is" : "are"}`} filled in from ${named === 1 && used.length === 1 ? "its name" : "their names"}: check them.` : ""}{used.length > 1 ? " Tick several to change them together." : ""}</p>
    {used.length > 1 && <section className="sticky top-0 z-10 flex flex-col gap-2.5 rounded-lg border bg-background p-3 shadow-md" data-all-materials={some.length}>
      <div className="flex items-center gap-2.5 text-xs"><Checkbox checked={some.length === used.length ? true : some.length ? "indeterminate" : false} onCheckedChange={() => onTick(new Set(some.length === used.length ? [] : used))} aria-label="Choose all materials" /><span className="flex-1 truncate font-semibold">{some.length && some.length < used.length ? (some.length === 1 ? source.materials[some[0]].name : `${some.length} materials together`) : `All ${used.length} materials`}</span><label className="flex shrink-0 cursor-pointer items-center gap-2"><Switch checked={solid.length === group.length} onCheckedChange={() => change(group, { solid: solid.length !== group.length })} aria-label="They can be touched" />Mario can touch {group.length === 1 ? "it" : "them"}</label></div>
      {solid.length > 0 && <Fields s={first} mixed={(k) => solid.some((i) => surfaces[i][k] !== first[k])} onChange={(p) => change(solid, p)} />}
    </section>}
    {used.map((i) => { const m = source.materials[i], s = surfaces[i]; return <section key={i} data-material={i} data-material-name={m.name} data-ticked={ticked.has(i) || undefined} onClick={(e) => { if (!(e.target as HTMLElement).closest("button,label,input")) choose(i, e); }} className={cn("flex scroll-mt-44 flex-col gap-2.5 rounded-lg border bg-card p-3", chosen === i && "border-foreground/50", ticked.has(i) && "bg-accent")}>
      <div className="flex items-center gap-3">{used.length > 1 && <Checkbox checked={ticked.has(i)} onCheckedChange={() => { last.current = i; tick(i); }} aria-label={`Choose ${m.name}`} />}<MaterialPicture source={source} index={i} className="size-14" />
        <div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold" title={m.name}>{m.name}</div><div className="truncate text-[11px] text-muted-foreground">{triangles[i].toLocaleString("en")} {triangles[i] === 1 ? "triangle" : "triangles"}{m.texture >= 0 ? `, ${source.textures[m.texture].name}` : ", no texture"}</div>
          <label className="mt-1 flex w-fit cursor-pointer items-center gap-2 text-xs"><Switch checked={s.solid} onCheckedChange={(v) => change([i], { solid: v })} aria-label={`${m.name} can be touched`} />Mario can touch it</label></div></div>
      {s.solid && <Fields s={s} onChange={(p) => change([i], p)} />}
    </section>; })}
  </div>;
}

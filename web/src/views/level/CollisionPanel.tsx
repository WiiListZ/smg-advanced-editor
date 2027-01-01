// The collision of one object: what each of its surfaces does, as a list and in the 3D view. Triangles
// can be chosen, moved and changed, drawn as new shapes, and painted with a brush.
import * as React from "react";
import { ArrowLeft, Box, BrickWall, ChevronDown, ChevronRight, Circle, Copy, Cylinder, Eye, EyeOff, FlipVertical2, Globe, Hexagon, Maximize2, MousePointer2, Move, PaintBucket, Paintbrush, Plus, Repeat, RectangleHorizontal, RectangleVertical, RotateCw, Scale3d, SwatchBook, Trash2, Triangle, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { SelectBox } from "@/components/ui/select-box";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { collision, useCollision, type Brush, type Group, type Shape } from "@/app/collision";
import { Hint, InfoTip, SectionTitle } from "@/app/common";
import { CameraNumber, CodeSelect, StepsSelect, SURFACE_HELP as HELP, surfaceOptions, words } from "@/app/surface-fields";
import { dialogs } from "@/app/dialogs-store";
import { StepsButton } from "@/app/footsteps";
import { NumberField } from "@/app/number-field";
import { shownBy, STEPS, SURFACE, SURFACES, surfaceInfo, typesOf } from "../../../js/editor/collision-colors.js";
import { COLLISION_SHAPES, collisionPieces } from "../../../js/editor/collision-shapes.js";
import { CAMERA_CODES, codesIn, FLOOR_CODES, SOUND_CODES, WALL_CODES } from "../../../js/formats/pa.js";
import { ByToggle, hear, MaterialList, materialRows, type MaterialRow } from "./MaterialList";

export const BRUSHES: { id: Brush; icon: any; label: string; text: string }[] = [
  { id: "single", icon: Triangle, label: "Triangle", text: "Paints the triangle under the cursor." },
  { id: "radius", icon: Circle, label: "Round", text: "Paints every triangle within the radius. [ and ] change it." },
  { id: "fill", icon: PaintBucket, label: "Fill", text: "Paints the connected surface of the same type." },
  { id: "plane", icon: RectangleHorizontal, label: "Flat area", text: "Paints the connected triangles lying on the same plane." },
  { id: "material", icon: SwatchBook, label: "Material", text: "Paints everything that lies on the same material of the model: all the grass, all the stone…" },
];
export const SHAPES = COLLISION_SHAPES as Record<Shape, { label: string; points: number; help: string }>, KINDS = Object.keys(SHAPES) as Shape[];
export const SHAPE_ICONS: Record<Shape, React.ComponentType<{ className?: string }>> = { triangle: Triangle, rectangle: RectangleHorizontal, wall: RectangleVertical, box: Box, cylinder: Cylinder, sphere: Globe, polygon: Hexagon }, TALL: Shape[] = ["wall", "box", "cylinder"];
const field = "h-8 w-full rounded-md border bg-background px-2 text-xs text-foreground";
export const Swatch = ({ type, className }: { type: string; className?: string }) => <span className={cn("size-3 shrink-0 rounded-sm border border-black/30", className)} style={{ background: surfaceInfo(type).color }} />;

function Section({ icon: Icon, title, description, children }: { icon: React.ComponentType<{ className?: string }>; title: string; description?: string; children: React.ReactNode }) {
  return <Collapsible className="mt-3 shrink-0 rounded-lg border bg-muted/10">
    <CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-2.5 rounded-lg p-3 text-left hover:bg-accent/40"><Icon className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1"><span className="block text-xs font-semibold">{title}</span>{description && <span className="mt-0.5 block text-[11px] text-muted-foreground">{description}</span>}</span><ChevronDown className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" /></CollapsibleTrigger>
    <CollapsibleContent><div className="border-t p-3">{children}</div></CollapsibleContent>
  </Collapsible>;
}
export const AddItems = ({ type }: { type: string }) => <>{KINDS.map((k) => <DropdownMenuItem key={k} onSelect={() => collision.draw(k, type)}>{React.createElement(SHAPE_ICONS[k], { className: "size-4" })} {SHAPES[k].label}</DropdownMenuItem>)}</>;

export function ShapeOptions() {
  const c = useCollision(), { shape } = c, info = SHAPES[shape.kind], n = c.draft.length;
  return <>
    <div className="grid grid-cols-4 gap-1">{KINDS.map((kind) => { const Icon = SHAPE_ICONS[kind]; return <Hint key={kind} title={SHAPES[kind].label} text={SHAPES[kind].help} side="right"><button type="button" aria-pressed={shape.kind === kind} onClick={() => c.setShape({ kind })} className={cn("flex cursor-pointer flex-col items-center gap-1 rounded-md border py-2 text-[11px]", shape.kind === kind ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-accent")}><Icon className="size-4" /> {SHAPES[kind].label}</button></Hint>; })}</div>
    <p className="mb-0 mt-2 text-[11px] leading-relaxed text-muted-foreground">{info.help}</p>
    <div className="mt-2 grid grid-cols-[80px_1fr] items-center gap-x-3 gap-y-2">
      {TALL.includes(shape.kind) && <><Label className="text-[11px]">Height</Label><NumberField aria-label="Height" value={shape.height} min={1} step={100} onValue={(height) => c.setShape({ height })} /></>}
      {["cylinder", "sphere"].includes(shape.kind) && <><Label className="text-[11px]">Segments</Label><NumberField aria-label="Segments" value={shape.segments} min={3} max={64} integer onValue={(segments) => c.setShape({ segments })} /></>}
    </div>
    <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground"><span className="flex-1" data-draft={n}>{Number.isFinite(info.points) ? `${n} of ${info.points} points placed` : `${n} points placed`} in the 3D view</span>{shape.kind === "polygon" && <Button size="sm" variant="secondary" disabled={n < 3} onClick={() => void c.finish()}>Close (Enter)</Button>}<Button size="sm" variant="ghost" onClick={() => c.select()}>Cancel</Button></div>
  </>;
}

/** What every type covers, counted once for each model. */
export function useCounts(models: { asset: any }[]) {
  const mark = models.map((m) => m.asset), flags = models.map((m) => ed.library.collision(m.asset).flags);
  return React.useMemo(() => { const out = new Map<string, number>(); for (const a of mark) { const k = ed.library.collision(a), type = typesOf(a); for (let t = 0; t < k.count; t++) if (!k.valid || k.valid[t]) { const key = type(k.flags[t]); out.set(key, (out.get(key) || 0) + 1); } } return out; }, [useStable([...mark, ...flags, shownBy()])]);
}
/** What the brush paints: the surface in hand, and all there are. */
export function Palette({ counts }: { counts: Map<string, number> }) {
  const c = useCollision(), steps = c.by === "steps", current = surfaceInfo(c.hand), surfaces = codesIn(steps ? STEPS : SURFACES, ed.game.id) as any[], grid = [["ground", surfaces.filter((s) => s.part !== "Wall_code")], ...(steps ? [] : [["walls", surfaces.filter((s) => s.part === "Wall_code")]])] as [string, any[]][];
  return <div className="shrink-0">
    <div className="flex items-center gap-3 rounded-lg border bg-muted/20 p-2.5" data-paint-type={c.hand}><span className="size-9 shrink-0 rounded-md border border-black/30 shadow-inner" style={{ background: current.color }} /><div className="min-w-0"><div className="truncate text-[13px] font-semibold">{current.title}</div><div className="line-clamp-2 text-[11px] leading-snug text-muted-foreground">{current.text}</div></div>{steps && <><span className="flex-1" /><StepsButton code={c.paint.step} /></>}</div>
    {grid.map(([id, list]) => <React.Fragment key={id}>{id === "walls" && <div className="mt-2.5 text-[11px] text-muted-foreground">Walls</div>}<div className="mt-2 grid grid-cols-4 gap-1.5">{list.map((s) => (
      <Hint key={s.key} title={s.title} text={s.text} side="right"><button type="button" aria-label={s.title} data-surface={s.key} onClick={() => { c.hold(s.key); hear(s.key); }} className={cn("relative flex h-11 cursor-pointer flex-col items-center justify-end overflow-hidden rounded-md border border-black/30 pb-0.5 shadow-inner transition-transform hover:scale-[1.04]", s.key === c.hand && "ring-2 ring-primary ring-offset-1 ring-offset-background")} style={{ background: s.color }}>
        <span className="w-full truncate bg-black/45 px-0.5 text-center text-[9px] leading-3 text-white">{s.title}</span>{(counts.get(s.key) || 0) > 0 && <span className="absolute right-0.5 top-0.5 rounded bg-black/50 px-0.5 text-[8px] tabular-nums text-white">{counts.get(s.key)}</span>}
      </button></Hint>))}</div></React.Fragment>)}
  </div>;
}
/** How far the round brush reaches: from, to, step. */
export function RadiusField({ range: [min, max, step], className }: { range: [number, number, number]; className?: string }) {
  const c = useCollision(), p = c.paint; if (p.brush !== "radius") return null;
  return <div className={cn("grid grid-cols-[80px_1fr] items-center gap-x-3", className)}><Label>Radius</Label><div className="flex items-center gap-2"><Slider aria-label="Radius" min={min} max={max} step={step} value={[p.radius]} onValueChange={([r]) => c.setPaint({ radius: r })} /><span className="w-12 text-right text-xs tabular-nums">{p.radius}</span></div></div>;
}
/** What else the brush gives. */
export function PaintOptions() {
  const c = useCollision(), p = c.paint, floor = surfaceInfo(p.type).part === "Floor_code"; if (c.by === "steps") return <p className="mb-0 mt-3 text-[11px] leading-relaxed text-muted-foreground">Only the footsteps change. What the ground and the walls do stays as it is.</p>;
  return <div className="mt-3 grid grid-cols-[80px_1fr] items-center gap-x-3 gap-y-2.5">
    {floor ? <><Label className="flex items-center gap-1">On walls <InfoTip text={HELP.other} /></Label><CodeSelect label="On walls" list={WALL_CODES} keep value={p.other} onValue={(other) => c.setPaint({ other })} /></> : <><Label className="flex items-center gap-1">On ground <InfoTip text={HELP.ground} /></Label><CodeSelect label="On ground" list={codesIn(FLOOR_CODES, ed.game.id)} keep value={p.other} onValue={(other) => c.setPaint({ other })} /></>}
    <Label className="flex items-center gap-1">Footsteps <InfoTip text={HELP.sound} /></Label><StepsSelect keep value={p.sound} onValue={(sound) => c.setPaint({ sound })} />
    <Label className="flex items-center gap-1">Camera <InfoTip text={HELP.camera} /></Label><CodeSelect label="Camera" list={CAMERA_CODES} keep value={p.camera} onValue={(camera) => c.setPaint({ camera })} />
    <Label className="flex items-center gap-1">Camera no. <InfoTip text={HELP.number} /></Label><div className="flex min-w-0 gap-1"><SelectBox aria-label="Camera number of the brush" className="h-8 min-w-0 flex-1 bg-background text-foreground" value={p.number === null ? "" : p.number === 255 ? "255" : "n"} onChange={(e) => c.setPaint({ number: e.target.value === "" ? null : e.target.value === "n" ? 0 : 255 })}><option value="">Keep as it is</option><option value="255">None</option><option value="n">Number</option></SelectBox>{p.number !== null && p.number !== 255 && <NumberField className="w-20" aria-label="Camera number" value={p.number} min={0} max={254} step={1} onValue={(v) => c.setPaint({ number: Math.round(v) })} />}</div>
  </div>;
}

export function CollisionPanel() {
  useEditor(); const c = useCollision(), v = ed.viewport, e = c.entry, models = c.models(), look = v?.kcl.look, over = !!v?.kcl.over, p = c.paint, painting = c.tool === "paint", current = surfaceInfo(p.type), counts = useCounts(models), total = [...counts.values()].reduce((a, b) => a + b, 0), inHand = surfaceInfo(c.hand), steps = c.by === "steps";
  const opacity = <div className="flex items-center gap-2"><Slider aria-label="Collision opacity" min={0.15} max={0.95} step={0.05} value={[look?.opacity ?? 0.55]} onValueChange={([opacity]) => { v.kcl.setLook({ opacity }); c.changed(); }} /><span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-muted-foreground">{Math.round((look?.opacity ?? 0.55) * 100)}%</span></div>, edges = <Switch aria-label="Show triangle edges" checked={!!look?.edges} onCheckedChange={(edges) => { v.kcl.setLook({ edges }); c.changed(); }} />;
  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto p-3" data-collision-panel={c.tool || "off"}>
      <div className="mb-2.5 flex items-center gap-2 text-[11px] text-muted-foreground">
        <Hint title="Back to the galaxy" text="Closes the collision of this object (Esc)."><Button size="icon" variant="ghost" className="size-7 shrink-0" aria-label="Back to the galaxy" data-collision-close onClick={() => c.stop()}><ArrowLeft /></Button></Hint>
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold leading-tight text-foreground" title={e?.row.name}>Collision of {e ? ed.titleOf(e) : "nothing"}</span><span className="block truncate tabular-nums">{total.toLocaleString("en")} triangles · {counts.size} {steps ? "kinds of footsteps" : counts.size === 1 ? "type" : "types"}</span></span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="sm" variant="secondary" className="h-7 px-2 text-xs" aria-label="Add collision" data-collision-add><Plus /> Add</Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="flex items-center gap-2 text-xs font-medium normal-case tracking-normal text-foreground"><Swatch type={p.type} /> New {current.title}</DropdownMenuLabel>
            <AddItems type={p.type} /><DropdownMenuSeparator />
            <DropdownMenuSub><DropdownMenuSubTrigger>Surface: {current.title}</DropdownMenuSubTrigger><DropdownMenuSubContent className="max-h-80 overflow-y-auto"><DropdownMenuRadioGroup value={p.type} onValueChange={(type) => c.setPaint({ type })}>{codesIn(SURFACES, ed.game.id).map((s: any) => <DropdownMenuRadioItem key={s.key} value={s.key} onSelect={(e) => e.preventDefault()}><Swatch type={s.key} /> {s.title}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuSubContent></DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mb-2.5 grid shrink-0 grid-cols-2 gap-1.5"><Button size="sm" variant="outline" className="h-7 text-xs" data-collision-window disabled={!e} title="The model by itself, in a large window" onClick={() => { const { row } = e!; c.stop(); ed.openCollision(row.name, [e!]); }}><Maximize2 /> In a window</Button><Button size="sm" variant="outline" className="h-7 text-xs" data-collision-whole disabled={!e} title="Take the collision away, or make it again from the model" onClick={() => void dialogs.open("objectCollision", { entry: e })}><Repeat /> Whole collision…</Button></div>
      <div role="tablist" aria-label="Collision mode" className="grid grid-cols-2 gap-1 rounded-md border bg-muted/30 p-0.5">
        {([["show", Eye, "Show"], ["paint", Paintbrush, "Paint"]] as const).map(([id, Icon, label]) => { const on = (id === "paint") === painting; return <button key={id} type="button" role="tab" aria-selected={on} data-collision-mode={id} onClick={() => (id === "paint" ? !painting && c.startPaint() : c.tool !== "select" && c.select())} className={cn("flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-[12.5px] font-medium transition-colors", on ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}><Icon className="size-3.5" /> {label}</button>; })}
      </div>

      <ByToggle className="mt-2.5" />

      {!painting && <>
        {c.tool === "draw" && <div className="mt-3 shrink-0 space-y-2 rounded-lg border bg-muted/10 p-3" data-collision-drawing>
          <div className="flex items-center gap-2 text-xs font-semibold">{React.createElement(SHAPE_ICONS[c.shape.kind], { className: "size-4 text-primary" })}<span className="flex-1">Drawing a {SHAPES[c.shape.kind].label.toLowerCase()}</span></div>
          <label className="block space-y-1.5 text-[11px] text-muted-foreground">Surface<SelectBox aria-label="Surface" className={field} value={p.type} onChange={(e) => c.setPaint({ type: e.target.value })}>{surfaceOptions()}</SelectBox></label>
          <ShapeOptions />
        </div>}
        <SelectionCard />
        <Highlight />
        <Materials models={models} counts={counts} />
        <List models={models} counts={counts} />
        <Section icon={Eye} title="View settings" description="Opacity and triangle edges"><div className="grid grid-cols-[80px_1fr] items-center gap-x-3 gap-y-3 text-[11px]">{over && <><Label className="text-[11px]">Opacity</Label>{opacity}</>}<Label className="text-[11px]">Triangle edges</Label>{edges}</div></Section>
      </>}

      {painting && <>
        <SectionTitle className="mt-4 first:mt-4">Preview</SectionTitle>
        <div className="grid grid-cols-[80px_1fr] items-center gap-x-3 gap-y-3 rounded-lg border bg-muted/20 p-3">
          <Label>Models</Label><Switch aria-label="Show the models under the collision" checked={!!look?.model} onCheckedChange={(model) => { v.kcl.setLook({ model }); c.changed(); }} />
          {look?.model && <><Label>Opacity</Label>{opacity}</>}
          <Label>Triangles</Label>{edges}
        </div>
        <SectionTitle>{steps ? "Footsteps to paint" : "Surface to paint"}</SectionTitle>
        <Palette counts={counts} />
        <SectionTitle>Brush</SectionTitle>
        <div className="grid grid-cols-5 gap-1">{BRUSHES.map((b) => <Hint key={b.id} title={b.label} text={b.text}><button type="button" data-brush={b.id} aria-pressed={p.brush === b.id} onClick={() => c.setPaint({ brush: b.id })} className={cn("flex cursor-pointer flex-col items-center gap-1 rounded-md border py-2 text-[11px]", p.brush === b.id ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground hover:bg-accent")}><b.icon className="size-4" /> {b.label}</button></Hint>)}</div>
        <RadiusField range={[50, 8000, 50]} className="mt-3" /><PaintOptions />
        <p className="mb-0 mt-3 border-l-2 pl-2 text-[11px] leading-relaxed text-muted-foreground"><span className="font-medium text-foreground">Painting {steps ? "the footsteps " : ""}{inHand.title}.</span> Click or drag on the object. Alt + click takes what a surface already has. Esc stops.</p>
      </>}
    </div>
  );
}
/** A number that changes only when one of the items does. */
function useStable(items: any[]) { const last = React.useRef<{ items: any[]; n: number }>({ items: [], n: 0 }); if (items.length !== last.current.items.length || items.some((x, i) => x !== last.current.items[i])) last.current = { items, n: last.current.n + 1 }; return last.current.n; }

export function SelectionCard() {
  const c = useCollision(), on = c.tool === "select", n = c.count, first = c.picked[0], row = first ? c.rowOf(first.asset, first.tris[0]) : null, one = n === 1;
  const same = (f: string) => c.picked.every((g) => g.tris.every((t) => (c.rowOf(g.asset, t)[f] || 0) === (row[f] || 0))), type = row && (row.Wall_code ? `W${row.Wall_code}` : `F${row.Floor_code || 0}`), k = first && ed.library.collision(first.asset);
  return <div className="mt-3 shrink-0 rounded-lg border bg-muted/10" data-collision-selection={n}>
    <div className="flex items-center gap-2 border-b px-3 py-2.5"><MousePointer2 className="size-4 text-primary" /><span className="flex-1 text-xs font-semibold">Selection</span>
      {on && n > 0 && <Hint title="Clear selection" text="Deselects the triangles without changing them."><Button aria-label="Clear collision selection" size="icon" variant="ghost" className="size-6" onClick={() => c.clear()}><X /></Button></Hint>}
    </div>
    <div className="space-y-3 p-3">
      {on ? <>
        <div role="group" aria-label="Transform collision selection" className="grid grid-cols-3 gap-1 rounded-md bg-muted/40 p-0.5">{([["translate", Move, "Move", "W"], ["rotate", RotateCw, "Rotate", "E"], ["scale", Scale3d, "Scale", "R"]] as const).map(([id, Icon, label, key]) => <Hint key={id} title={`${label} (${key})`} text={`${label} the selected triangles with the handles in the 3D view.`}><button type="button" aria-pressed={c.mode === id} onClick={() => c.setMode(id)} className={cn("flex cursor-pointer items-center justify-center gap-1 rounded py-1.5 text-[11px]", c.mode === id ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground")}><Icon className="size-3.5" />{label}</button></Hint>)}</div>
        {n > 0 && row ? <>
          <div className="flex items-center gap-2 text-xs font-medium"><Swatch type={type!} className="size-3.5 rounded" /><span className="min-w-0 flex-1 truncate">{one ? `Triangle ${first.tris[0] + 1}` : `${n.toLocaleString("en")} triangles selected`}</span></div>
          <div className="grid grid-cols-[72px_1fr] items-center gap-x-3 gap-y-2 text-[11px]" data-collision-settings>
            <Label className="flex items-center gap-1 text-[11px]">Ground <InfoTip text={HELP.ground} /></Label><CodeSelect label="Ground" list={codesIn(FLOOR_CODES, ed.game.id)} value={row.Floor_code || 0} mixed={!same("Floor_code")} onValue={(x) => void c.setSelected({ Floor_code: x! })} />
            <Label className="flex items-center gap-1 text-[11px]">Wall <InfoTip text={HELP.other} /></Label><CodeSelect label="Wall" list={WALL_CODES} value={row.Wall_code || 0} mixed={!same("Wall_code")} onValue={(x) => void c.setSelected({ Wall_code: x! })} />
            <Label className="flex items-center gap-1 text-[11px]">Footsteps <InfoTip text={HELP.sound} /></Label><StepsSelect value={row.Sound_code || 0} mixed={!same("Sound_code")} onValue={(x) => void c.setSelected({ Sound_code: x! })} />
            <Label className="flex items-center gap-1 text-[11px]">Camera <InfoTip text={HELP.camera} /></Label><CodeSelect label="Camera" list={CAMERA_CODES} value={row.Camera_through || 0} mixed={!same("Camera_through")} onValue={(x) => void c.setSelected({ Camera_through: x! })} />
            <Label className="flex items-center gap-1 text-[11px]">Camera no. <InfoTip text={HELP.number} /></Label><CameraNumber value={row.camera_id ?? 255} mixed={!same("camera_id")} onValue={(x) => void c.setSelected({ camera_id: x })} />
          </div>
          {same("Floor_code") && same("Wall_code") && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{surfaceInfo(type!).text}</p>}
          <div className="grid grid-cols-3 gap-1 [&_button]:gap-1 [&_button]:px-1 [&_button]:text-[11px] [&_svg]:size-3.5">
            <Hint title="Duplicate selection" text="Makes a copy of the selected triangles, ready to be moved."><Button size="sm" variant="secondary" onClick={() => c.duplicate()}><Copy /> Duplicate</Button></Hint>
            <Hint title="Flip normal" text="Turns the selected triangles around: only the side they face is solid."><Button size="sm" variant="secondary" onClick={() => c.flip()}><FlipVertical2 /> Flip normal</Button></Hint>
            <Hint title="Delete selection" text="Takes the selected triangles away: Mario passes through there. Ctrl+Z undoes it."><Button size="sm" variant="ghost" className="text-destructive" onClick={() => c.remove()}><Trash2 /> Delete</Button></Hint>
          </div>
          {one && k && <Collapsible className="border-t pt-2"><CollapsibleTrigger className="group flex w-full cursor-pointer items-center justify-between py-1 text-[11px] text-muted-foreground hover:text-foreground">Vertex coordinates<ChevronDown className="size-3.5 transition-transform group-data-[state=open]:rotate-180" /></CollapsibleTrigger>
            <CollapsibleContent><div className="mt-2 grid grid-cols-[25px_repeat(3,minmax(0,1fr))] items-center gap-1 text-[11px]"><span />{["X", "Y", "Z"].map((a, i) => <span key={a} className={cn("text-center font-semibold", ["text-red-400", "text-green-400", "text-blue-400"][i])}>{a}</span>)}
              {[0, 1, 2].map((corner) => <React.Fragment key={corner}><span className="text-muted-foreground">V{corner + 1}</span>{[0, 1, 2].map((axis) => <Coordinate key={`${first.tris[0]}-${corner}-${axis}`} label={`Vertex ${corner + 1} ${"XYZ"[axis]}`} value={k.verts[first.tris[0] * 9 + corner * 3 + axis]} onCommit={(x) => c.setVertex(corner, axis, x)} />)}</React.Fragment>)}</div></CollapsibleContent></Collapsible>}
        </> : <div className="rounded-md border border-dashed px-3 py-4 text-center"><Triangle className="mx-auto mb-2 size-5 text-muted-foreground" /><p className="m-0 text-xs font-medium">Click a triangle in the 3D view, or a piece in the list</p><p className="mb-0 mt-1 text-[11px] leading-relaxed text-muted-foreground">Shift + click to add more.<br />Shift + drag to select an area.</p></div>}
      </> : c.tool === "draw" ? <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">Triangles can be selected again once the shape is finished.</p> : <>
        <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">Select triangles to move them, change what they do or edit their corners, in the 3D view or from the list below.</p>
        <Button size="sm" className="w-full" data-collision-select onClick={() => c.select()}><MousePointer2 /> Select triangles</Button>
      </>}
    </div>
  </div>;
}
function Coordinate({ label, value, onCommit }: { label: string; value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = React.useState<string | null>(null), commit = () => { if (draft === null) return; const n = Number(draft.replace(",", ".")); setDraft(null); if (Number.isFinite(n) && draft.trim() && n !== value) onCommit(n); };
  return <input aria-label={label} className="h-7 min-w-0 rounded-md border bg-background px-1 text-right text-[11px] tabular-nums" value={draft ?? String(Number(value.toFixed(3)))} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />;
}

const MODES: [string, string, string][] = [
  ["none", "None", ""], ["hurts", "Hurts or kills", "Lava, spikes, poison, quicksand and everything else that costs health or a life."], ["slips", "Slippery", "Ice and slides."], ["bounces", "Bouncy", "Surfaces that throw Mario up."],
  ["walls", "Special walls", "Walls with a rule of their own: no wall jumps, honeycomb…"], ["camera", "Camera goes through", "The camera passes through these instead of staying in front."], ["custom", "Custom", "Triangles with the codes chosen below. Any left at Any is not compared."],
];
export function Highlight() {
  const c = useCollision(), hl = c.highlight, mode = MODES.find((m) => m[0] === hl.mode) || MODES[0], found = c.kcl?.found || 0;
  const any = (key: "floor" | "wall" | "sound" | "camera", label: string, list: any[]) => <label className="flex min-w-0 flex-col gap-1 text-[11px] text-muted-foreground">{label}<SelectBox aria-label={`Highlight ${label}`} className="h-7 w-full px-1.5" value={hl[key]} onChange={(e) => c.setHighlight({ [key]: Number(e.target.value) })}><option value={-1}>Any</option>{list.map((x) => <option key={x.value} value={x.value}>{words(x.name)}</option>)}</SelectBox></label>;
  return <div className="mt-3 flex shrink-0 flex-col gap-2 rounded-lg border px-3 py-2" data-collision-highlight={hl.mode}>
    <div className="flex items-center gap-2"><span className="flex-1 text-xs font-semibold">Highlight</span><SelectBox aria-label="Collision highlight" className="h-7 w-44 px-1.5" value={hl.mode} onChange={(e) => c.setHighlight({ mode: e.target.value })}>{MODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</SelectBox></div>
    {mode[2] && <p className="m-0 text-[11px] leading-snug text-muted-foreground">{mode[2]}</p>}
    {hl.mode === "custom" && <div className="grid grid-cols-2 gap-2">{any("floor", "Ground", codesIn(FLOOR_CODES, ed.game.id))}{any("wall", "Wall", WALL_CODES)}{any("sound", "Footsteps", codesIn(SOUND_CODES, ed.game.id))}{any("camera", "Camera", CAMERA_CODES)}</div>}
    {hl.mode !== "none" && <p className="m-0 text-[11px] text-muted-foreground" data-highlight-count={found}>{found.toLocaleString("en")} shown {found === 1 ? "triangle matches" : "triangles match"}, in yellow. Hidden types are not counted.</p>}
  </div>;
}

/** By type, then piece of joined triangles. */
const ORDER = [...SURFACE.keys()] as string[];
type Part = { asset: any; place: any; tris: number[] };
export function List({ models, counts }: { models: { asset: any; list: any[] }[]; counts: Map<string, number> }) {
  const c = useCollision(), hidden: Set<string> = c.kcl?.hidden || new Set(), [open, setOpen] = React.useState<Set<string>>(() => new Set()), scroller = React.useRef<HTMLDivElement>(null);
  const groups = React.useMemo(() => {
    const out = new Map<string, Map<any, Part>>(); for (const m of models) { const k = ed.library.collision(m.asset), type = typesOf(m.asset); for (let t = 0; t < k.count; t++) { if (k.valid && !k.valid[t]) continue; const key = type(k.flags[t]); let g = out.get(key); if (!g) out.set(key, g = new Map()); let l = g.get(m.asset); if (!l) g.set(m.asset, l = { asset: m.asset, place: m.list[0], tris: [] }); l.tris.push(t); } }
    return [...out].map(([type, by]) => [type, [...by.values()]] as [string, Part[]]).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]));
  }, [counts]);
  const pieces = React.useMemo(() => new Map<string, Part[]>(), [counts]), piecesOf = (type: string, parts: Part[]) => { let p = pieces.get(type); if (!p) pieces.set(type, p = parts.flatMap((x) => collisionPieces(ed.library.collision(x.asset), x.tris).map((y: any) => ({ ...x, tris: y.tris })))); return p; };
  const toggle = (key: string) => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const chosen = new Map(c.picked.map((g) => [g.asset, new Set(g.tris)])), isOn = (parts: Part[]) => parts.length > 0 && parts.every(({ asset, tris }) => { const s = chosen.get(asset); return !!s && tris.length <= s.size && tris.every((t) => s.has(t)); });
  const pick = (parts: Part[], focus = false) => (e: React.MouseEvent) => c.pick(parts.map((p): Group => ({ asset: p.asset, entry: p.place[0], matrix: p.place[1], tris: [...p.tris] })), focus ? "replace" : e.ctrlKey || e.metaKey ? "toggle" : e.shiftKey ? "add" : "replace", focus);
  // The rows of what was just selected open, and are scrolled to inside the list only.
  const first = c.picked[0], tri = first?.tris[0] ?? -1;
  React.useEffect(() => {
    if (!first) return; const k = ed.library.collision(first.asset), type = typesOf(first.asset)(k.flags[tri]); if (c.count < 2) setOpen((s) => (s.has(type) ? s : new Set([...s, type])));
    requestAnimationFrame(() => { const box = scroller.current, row = box?.querySelector<HTMLElement>("[data-chosen=true]"); if (!box || !row) return; const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 40; if (top < box.scrollTop || top + row.offsetHeight + 40 > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, top - box.clientHeight / 3); });
  }, [first?.asset, tri]);
  const lit = "bg-primary/12 text-foreground ring-1 ring-inset ring-primary/20 hover:bg-primary/15";
  return <div className="mt-3 shrink-0 rounded-lg border bg-muted/10" data-collision-list>
    <div className="flex items-center gap-2 border-b px-3 py-2"><BrickWall className="size-4 text-muted-foreground" /><span className="flex-1 text-xs font-semibold">{c.by === "steps" ? "Footsteps" : "Surfaces"}</span><Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={() => c.setAll(true)}>Show all</Button><Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={() => c.setAll(false)}>Hide all</Button></div>
    <div ref={scroller} className="max-h-[55vh] min-h-16 overflow-y-auto pb-1.5" data-collision-rows>
      {!groups.length && <p className="m-0 px-4 py-5 text-center text-xs text-muted-foreground">It has no collision now.</p>}
      {groups.map(([type, parts]) => {
        const s = surfaceInfo(type), on = open.has(type), seen = !hidden.has(type), list = on ? piecesOf(type, parts) : [];
        return <div key={type} data-collision-type={type}>
          <div className={cn("sticky top-0 z-10 flex h-8 items-center gap-1.5 border-b border-border/60 bg-sidebar/95 px-2 backdrop-blur", isOn(parts) && "text-primary")}>
            <button type="button" aria-label={`Pieces of ${s.title}`} aria-expanded={on} className="cursor-pointer" onClick={() => toggle(type)}><ChevronRight className={cn("size-3.5 text-muted-foreground transition-transform", on && "rotate-90")} /></button><Swatch type={type} className={cn("size-3.5 rounded", !seen && "opacity-40")} />
            <Hint title={s.title} text={`${s.text} Click to select all of it.`} side="right"><span className={cn("min-w-0 flex-1 cursor-pointer truncate text-[12.5px] font-semibold", !seen && "opacity-50")} onClick={pick(parts)} onDoubleClick={pick(parts, true)}>{s.title}</span></Hint>
            <Badge variant="outline" className="tabular-nums">{(counts.get(type) || 0).toLocaleString("en")}</Badge>
            <Hint title={seen ? "Hide" : "Show"} text={`Shows or hides ${s.title} in the 3D view. It stays in the file.`}><Button variant="ghost" size="icon" className="size-6" aria-label={`${seen ? "Hide" : "Show"} ${s.title}`} aria-pressed={seen} onClick={() => c.toggleType(type)}>{seen ? <Eye /> : <EyeOff className="opacity-50" />}</Button></Hint>
            <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-6" aria-label={`Add ${s.title}`} title={`Add ${s.title}`}><Plus /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64"><DropdownMenuLabel className="text-xs font-medium normal-case tracking-normal text-foreground">Add {s.title}</DropdownMenuLabel><AddItems type={type} /></DropdownMenuContent></DropdownMenu>
          </div>
          {list.slice(0, 300).map((p, i) => <div key={i} className={cn("mx-1 flex h-6 cursor-pointer items-center gap-1.5 rounded pl-8 pr-1.5 text-[12px] hover:bg-accent/70", isOn([p]) && lit)} data-chosen={isOn([p])} data-collision-piece={i} onClick={pick([p])} onDoubleClick={pick([p], true)}><span className="min-w-0 flex-1 truncate">Piece {i + 1}</span><span className="text-[10px] tabular-nums text-muted-foreground">{p.tris.length} △</span></div>)}
          {list.length > 300 && <div className="px-3 py-1 pl-8 text-[11px] text-muted-foreground">{(list.length - 300).toLocaleString("en")} more pieces: select them in the 3D view.</div>}
        </div>;
      })}
    </div>
  </div>;
}

/** By the material of the model each piece lies on: all of it can be selected, or get another surface or other footsteps, also several materials at once. */
export function Materials({ models, counts }: { models: { asset: any; list: any[] }[]; counts: Map<string, number> }) {
  const c = useCollision(), rows = React.useMemo(() => models.flatMap((m) => materialRows(m.asset, c.materials(m.asset).list, m.list[0])), [counts]), chosen = new Map(c.picked.map((g) => [g.asset, new Set(g.tris)])); if (!rows.length) return null;
  const ticked = new Set(rows.filter((r) => { const s = chosen.get(r.asset); return !!s && r.tris.every((t) => s.has(t)); }).map((r) => r.key));
  const pick = (list: MaterialRow[], look = false) => { if (!list.length) { c.clear(); return; } const by = new Map<any, { place: any; tris: Set<number> }>(); for (const r of list) { let g = by.get(r.asset); if (!g) by.set(r.asset, g = { place: r.place, tris: new Set() }); for (const t of r.tris) g.tris.add(t); } c.pick([...by].map(([asset, g]): Group => ({ asset, entry: g.place[0], matrix: g.place[1], tris: [...g.tris] })), "replace", look); };
  return <div className="mt-3 flex shrink-0 flex-col rounded-lg border bg-muted/10" data-collision-materials={rows.length}>
    <div className="flex items-center gap-2 border-b px-3 py-2"><SwatchBook className="size-4 text-muted-foreground" /><span className="flex-1 text-xs font-semibold">Materials</span><InfoTip text="What lies on each material of the model. Click one to select all of it, with Ctrl or the boxes to choose several, or change one on the right. A piece under two layers, like grass over earth, counts for both." /></div>
    <MaterialList rows={rows} ticked={ticked} onTick={pick} onOpen={(r) => pick([r], true)} give={(list, type) => void c.setMaterials(list, type)} className="max-h-[40vh]" />
  </div>;
}

/** Drawing an invisible solid: over the 3D view, because no object is open. */
export function SolidBar() {
  const c = useCollision(), { shape } = c, info = SHAPES[shape.kind], n = c.draft.length; if (c.tool !== "draw" || c.entry || c.stage) return null;
  return <div className="absolute left-1/2 top-3 flex max-w-[95%] -translate-x-1/2 flex-wrap items-center gap-x-4 gap-y-2 rounded-md border bg-popover px-3 py-2 text-xs shadow" data-solid-bar={shape.kind}>
    <span className="flex items-center gap-1.5 font-medium">{React.createElement(SHAPE_ICONS[shape.kind], { className: "size-4" })}Invisible {info.label.toLowerCase()}</span><span className="text-muted-foreground" data-draft={n}>{info.help} {Number.isFinite(info.points) ? `${n} of ${info.points}` : `${n} points`}</span>
    <label className="flex items-center gap-1.5 text-muted-foreground">Surface<SelectBox aria-label="Surface" className="h-7 w-32" value={c.paint.type} onChange={(e) => c.setPaint({ type: e.target.value })}>{surfaceOptions()}</SelectBox></label>
    {TALL.includes(shape.kind) && <label className="flex items-center gap-1.5 text-muted-foreground">Height<NumberField aria-label="Height" className="h-7 w-20" value={shape.height} min={1} step={100} onValue={(height) => c.setShape({ height })} /></label>}
    {shape.kind === "polygon" && <Button size="sm" variant="secondary" className="h-7" disabled={n < 3} onClick={() => void c.finish()}>Close (Enter)</Button>}
    <Button size="sm" variant="ghost" className="h-7" onClick={() => c.stop()}>Cancel</Button>
  </div>;
}

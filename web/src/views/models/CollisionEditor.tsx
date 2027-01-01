// The collision editor: a large window with a model by itself, what each of its materials does when it
// is touched, and the tools that choose, paint and draw the triangles. It works for every object and
// model of the game, also for those that are in no galaxy.
import * as React from "react";
import { BrickWall, Columns2, Box, Grid3x3, MousePointer2, PersonStanding, Pipette, Plus, Redo2, Repeat, RotateCcw, Save, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SelectBox } from "@/components/ui/select-box";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { collision, useCollision, type Brush, type Codes, type Stage } from "@/app/collision";
import { Hint, SectionTitle } from "@/app/common";
import { surfaceOptions } from "@/app/surface-fields";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor, type Entry } from "@/app/editor";
import { needMod } from "@/app/media";
import { StageButton, useModelView } from "@/app/model-stage";
import { CollisionStage } from "../../../js/editor/collision-stage.js";
import { SURFACES, surfaceInfo } from "../../../js/editor/collision-colors.js";
import { isNothing } from "../../../js/editor/collision-shapes.js";
import { collisionFiles, kclOf, originalCollision, setObjectCollision, takesCollision } from "../../../js/core/object-collision.js";
import { codesIn } from "../../../js/formats/pa.js";
import { ByToggle } from "../level/MaterialList";
import { AddItems, BRUSHES, Highlight, List, Materials, PaintOptions, Palette, RadiusField, SelectionCard, ShapeOptions, SHAPE_ICONS, SHAPES, Swatch, useCounts } from "../level/CollisionPanel";
import { ObjectCollision } from "../level/ObjectCollision";
import { NOT_HERE } from "./state";
import { modelCollisionScope } from "./Unique";

type Shown = "models" | "both" | "collision"; const memory = { shown: "both" as Shown };
const SHOWN: [Shown, string, any][] = [["models", "Model", Box], ["both", "Both", Columns2], ["collision", "Collision", BrickWall]];
const typing = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest?.("input:not([type=range]),textarea,select,[role=menu],[role=listbox]"), onTop = () => dialogs.stack.filter((d) => !d.closing).at(-1)?.kind === "collision";
const fileTitle = (p: string) => p.split("/").pop()!.replace(/\.kcl$/i, "");

/** The model in the window, and everything the collision tools ask of it. */
class Work implements Stage {
  view: any; error: string | null = null; ready = false; /** Does the game look for a collision in its files? */ takes = true; #revision = -1; #job = 0; dead = false;
  constructor(public small: any, public name: string, public from: Entry[], public redraw: () => void) { this.view = new CollisionStage(small, ed.library); this.view.setView(memory.shown === "models" ? "both" : memory.shown); }
  get path() { return `ObjectData/${this.name}.arc`; }
  get files(): string[] { return this.view.asset?.files.filter((f: any) => /\.kcl$/i.test(f.path)).map((f: any) => f.path) || []; }
  get file(): string | null { return this.view.asset?.kclFile?.path || null; }
  /** Is there something that can be touched? */
  get has() { const a = this.view.asset, k = a && ed.library.collision(a); return !!k && !isNothing(k); }
  /** The files of the whole collision, not those of a moving part. */
  get main() { const a = this.view.asset; return !!a && (!a.kclFile || kclOf(a.files, this.name)?.path === a.kclFile.path); }
  async load(name = this.name, { file, keep = false }: { file?: string; keep?: boolean } = {}) {
    const job = ++this.#job, doc = await ed.game.archive(`ObjectData/${name}.arc`); if (!doc) throw new Error(NOT_HERE); doc.flush(); const takes = await takesCollision(ed.game, name, doc.files), a: any = await ed.library.copy(name, 0); if (job !== this.#job || this.dead) { a?.dispose(); return; } if (!a) throw new Error("It has no model, and no collision.");
    this.name = name; this.takes = takes; this.#revision = doc.revision; this.small.setAssets([a], { keepView: keep }); this.small.setPlaying(false); a.play("bck", null); this.small.seek(0); /* in the pose it was made in */ const other = file && a.files.find((f: any) => f.path === file); if (other) a.kclFile = other; this.view.setAsset(a, name); this.small.touched = true; this.error = null; this.ready = true; if (collision.stage !== this) collision.enter(this); collision.applyFilter(); this.redraw();
  }
  async mine() {
    const to = await modelCollisionScope(this.name, this.from); if (!to) return false; if (to === true) return true;
    const file = this.file, at = file && file.toLowerCase().includes(this.name.toLowerCase()) ? file.replace(new RegExp(this.name.replace(/[^\w]/g, "."), "i"), to) : file; await this.load(to, { file: at || undefined, keep: true }); return true;
  }
  async update() {
    if (!this.ready) return; const doc = ed.game.docs.get(this.path.toLowerCase());
    // The copy that was being worked on is gone again: back to the model it was made from.
    if (!doc || !doc.files.length) { const of = this.name.replace(/Own(Sky)?\d*$/, "$1"); if (of !== this.name && !(await ed.game.exists(this.path))) { collision.clear(); await this.load(of, { keep: true }); } return; }
    if (doc.revision === this.#revision) return; this.#revision = doc.revision; const main = this.view.asset?.kclFile; if (!this.view.update(doc)) { const file = main?.path; await this.load(this.name, { file, keep: true }); } this.takes = await takesCollision(ed.game, this.name, doc.files); this.redraw();
  }
  async first(tris: number[][][], codes: Codes) { if (!(await this.mine())) return; await setObjectCollision(ed.game, this.name, collisionFiles(tris, codes), { label: `Give ${ed.objectTitle(this.name)} a collision` } as any); ed.library.planets = null; }
  setFile(path: string) { collision.clear(); this.view.setFile(path); collision.applyFilter(); this.redraw(); }
  setShown(v: Shown) { if (v === "models") collision.stop(); this.view.setView(v); if (v !== "models" && !collision.tool && this.has) collision.select(); this.redraw(); }
  dispose() { this.dead = true; collision.leave(this); this.view.dispose(); }
}
/** The collision editor for a model: made once the 3D view is there. */
function useWork(view: any, name: string, from: Entry[], file?: string) {
  const [work, setWork] = React.useState<Work | null>(null), [, redraw] = React.useReducer((n) => n + 1, 0);
  React.useEffect(() => {
    if (!view) return; const w = new Work(view, name, from, redraw); setWork(w); (globalThis as any).collisionWork = w; w.load(name, { file }).then(() => { if (w.dead) return; if (memory.shown === "models") w.setShown("models"); else if (w.has) collision.select(); }).catch((e) => { w.error = e instanceof Error ? e.message : String(e); redraw(); }); return () => { w.dispose(); setWork(null); };
  }, [view]);
  return work;
}

const TOOL = "flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[11.5px] text-muted-foreground hover:bg-accent hover:text-foreground disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent [&_svg]:size-4";
function Tools({ w, picking, setPicking }: { w: Work; picking: boolean; setPicking: (on: boolean) => void }) {
  const c = useCollision(), can = w.has, type = surfaceInfo(c.paint.type), look = w.view.kcl.look, paint = (brush: Brush) => { setPicking(false); c.setPaint({ brush }); if (c.tool !== "paint") c.startPaint(); };
  return <div className="flex shrink-0 flex-wrap items-center gap-0.5 border-b px-2 py-1">
    <Hint title="Select" text="Click a triangle to choose it, with Shift to add more. Drag to turn the model, drag with Shift to choose an area."><button type="button" data-collision-tool="select" aria-pressed={c.tool === "select"} disabled={!can} onClick={() => { setPicking(false); c.select(); }} className={cn(TOOL, c.tool === "select" && "bg-accent text-foreground")}><MousePointer2 />Select</button></Hint>
    <span className="mx-1 h-5 border-l" />
    {BRUSHES.map((b) => <Hint key={b.id} title={b.label} text={b.text}><button type="button" data-collision-tool={b.id} aria-pressed={c.tool === "paint" && !picking && c.paint.brush === b.id} disabled={!can} onClick={() => paint(b.id)} className={cn(TOOL, c.tool === "paint" && !picking && c.paint.brush === b.id && "bg-accent text-foreground")}><b.icon />{b.label}</button></Hint>)}
    <Hint title="Pick" text="Click a surface to paint with what it has. Alt and a click does it with any brush."><button type="button" data-collision-tool="pick" aria-pressed={picking} disabled={!can} onClick={() => { if (c.tool !== "paint") c.startPaint(); setPicking(true); }} className={cn(TOOL, picking && "bg-accent text-foreground")}><Pipette />Pick</button></Hint>
    <span className="mx-1 h-5 border-l" />
    <DropdownMenu><DropdownMenuTrigger asChild><button type="button" data-collision-tool="draw" disabled={!w.ready || !w.takes} className={cn(TOOL, c.tool === "draw" && "bg-accent text-foreground")}><Plus />Add a shape</button></DropdownMenuTrigger><DropdownMenuContent className="w-56"><DropdownMenuLabel className="flex items-center gap-2 text-xs font-medium normal-case tracking-normal text-foreground"><Swatch type={c.paint.type} /> New {type.title}</DropdownMenuLabel><AddItems type={c.paint.type} /></DropdownMenuContent></DropdownMenu>
    <span className="flex-1" />
    {can && w.view.kcl.over && w.view.view !== "models" && <label className="flex items-center gap-2 px-2 text-[11px] text-muted-foreground">Opacity<Slider aria-label="Collision opacity" className="w-24" min={0.15} max={0.95} step={0.05} value={[look.opacity]} onValueChange={([opacity]) => { w.view.kcl.setLook({ opacity }); c.changed(); }} /></label>}
  </div>;
}
/** Everything at once: make it again, take it away, or as it was on the disc. */
function Whole({ w }: { w: Work }) {
  const c = useCollision(), [was, setWas] = React.useState<{ kcl: Uint8Array; pa: Uint8Array | null } | null>(null), file = w.file, asset = w.view.asset, now = asset?.kclFile?.data as Uint8Array | undefined, table = asset?.files.find((f: any) => /\.pa$/i.test(f.path) && f.path.replace(/\.\w+$/, "").toLowerCase() === file?.replace(/\.\w+$/, "").toLowerCase())?.data as Uint8Array | undefined, equal = (a?: Uint8Array | null, b?: Uint8Array | null) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]); void c;
  React.useEffect(() => { let off = false; setWas(null); if (file) void originalCollision(ed.game, w.name, file).then((x: any) => { if (!off) setWas(x); }).catch(() => {}); return () => { off = true; }; }, [w, w.name, file]);
  const changed = React.useMemo(() => !!was && (!equal(was.kcl, now) || (!!was.pa && !equal(was.pa, table))), [was, now, table]);
  const back = async () => { if (!was || !file || !needMod()) return; const doc = await ed.game.archive(w.path); c.clear(); ed.edit(`Original collision of ${ed.objectTitle(w.name)}`, [doc], () => { doc.setFile(file, was.kcl.slice()); if (was.pa) doc.setFile(`${file.replace(/\.\w+$/, "")}.pa`, was.pa.slice()); }); toast.success("The collision is as it was"); };
  return <div className="flex flex-col gap-1.5 border-t pt-3">
    <SectionTitle>Whole collision</SectionTitle>
    {w.main && <Button size="sm" variant="secondary" data-collision-whole onClick={() => void dialogs.open("objectCollision", { name: w.name, from: w.from }).then((to: any) => { if (typeof to === "string" && to !== w.name) void w.load(to, { keep: true }).then(() => { if (w.has) c.select(); }); })}><Repeat />Make it again, or take it away…</Button>}
    {was && <Button size="sm" variant="ghost" className="h-7 text-xs" data-collision-original disabled={!changed} onClick={() => void back()}><RotateCcw />Put the original collision back</Button>}
    {!w.main && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">This one belongs to a part that moves by itself. It is shown on its joint where the model has one with that name.</p>}
  </div>;
}

export function CollisionEditor({ name: first, from = [], file, close }: { name: string; from?: Entry[]; file?: string; close: () => void }) {
  useEditor(); const c = useCollision(), { box, view } = useModelView(), w = useWork(view, first, from, file), [mario, setMario] = React.useState(false), [picking, setPicking] = React.useState(false), name = w?.name || first, title = ed.objectTitle(name), on = !!w?.ready && c.stage === w, models = on && w!.has ? c.models() : [], counts = useCounts(models), total = [...counts.values()].reduce((a, b) => a + b, 0), h = ed.game.history, shown: Shown = on ? w!.view.view : memory.shown; if (on) memory.shown = shown;
  useActivityNote(`Editing the collision of ${title}`);
  React.useEffect(() => { if (!view) return; let off = false; void (async () => { const list = mario ? await ed.library.copies("Mario") : []; if (off) list.forEach((a: any) => a.dispose()); else if (list.length || view.friends.length) view.setFriends(list); })(); return () => { off = true; }; }, [view, mario, name]);
  // With Pick in hand one click takes the surface, then the brush is back.
  React.useEffect(() => { if (!on || !picking) return; const v = w!.view, take = (e: PointerEvent) => { if (e.button !== 0) return; e.stopImmediatePropagation(); const hit = v.kcl.pick(e); if (hit) { c.take(hit); setPicking(false); } }, el = box.current!; el.addEventListener("pointerdown", take, true); return () => el.removeEventListener("pointerdown", take, true); }, [on, picking, w]);
  React.useEffect(() => { if (c.tool !== "paint") setPicking(false); }, [c.tool]);
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!onTop()) return; const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey, take = (fn: () => void) => { e.preventDefault(); e.stopPropagation(); fn(); }; if (typing(e)) return;
      if (ctrl) { const go: any = { s: () => void ed.save(), z: () => (e.shiftKey ? ed.redo() : ed.undo()), y: () => ed.redo(), d: () => c.duplicate() }[k]; if (go) take(go); return; }
      if (e.key === "Escape") { if (picking) take(() => setPicking(false)); else if (c.stage && c.escape()) take(() => {}); return; } if (!c.stage || e.altKey) return;
      if ((e.key === "Delete" || e.key === "Backspace") && c.count) take(() => c.remove()); else if (e.key === "Enter" && c.tool === "draw" && c.draft.length > 2) take(() => void c.finish());
      else if (c.tool === "paint" && (k === "[" || k === "]")) take(() => c.setPaint({ brush: "radius", radius: Math.max(5, Math.min(Math.round(w!.view.size * 2), Math.round(c.paint.radius * (k === "]" ? 1.25 : 0.8)))) }));
      else if (k === "f") take(() => (c.count ? c.focus() : w!.view.focus())); else if (c.tool === "select" && "wer".includes(k) && k) take(() => c.setMode(({ w: "translate", e: "rotate", r: "scale" } as const)[k as "w"]));
    }; window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, [c, w, picking]);
  const size = on ? w!.view.size : 1000, step = Math.max(1, Math.round(size / 200)), look = on ? w!.view.kcl.look : null;
  return (
    <div className="flex h-full min-h-0 flex-col" data-collision-editor={name} data-ready={on ? "" : undefined} data-has={on ? String(w!.has) : undefined}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <BrickWall className="size-4 shrink-0 text-muted-foreground" /><DialogTitle className="truncate text-[13px]">Collision of {title}</DialogTitle>{name !== title && <span className="truncate font-mono text-[11px] text-muted-foreground">{name}</span>}
        {on && w!.files.length > 1 && <SelectBox value={w!.file || ""} onChange={(e) => w!.setFile(e.target.value)} className="ml-2 h-7 w-44" aria-label="Part of the object">{w!.files.map((p) => <option key={p} value={p}>{fileTitle(p)}</option>)}</SelectBox>}
        {total > 0 && <span className="ml-1 shrink-0 text-[11px] tabular-nums text-muted-foreground">{total.toLocaleString("en")} {total === 1 ? "triangle" : "triangles"}, {counts.size} {c.by === "steps" ? "kinds of footsteps" : counts.size === 1 ? "surface" : "surfaces"}</span>}
        <span className="flex-1" />
        <div className="mr-2 flex rounded-md border p-0.5" role="radiogroup" aria-label="Shown">{SHOWN.map(([id, label, Icon]) => <button key={id} type="button" role="radio" aria-checked={shown === id} data-shown={id} disabled={!on} onClick={() => w!.setShown(id)} className={cn("flex h-6 cursor-pointer items-center gap-1.5 rounded px-2 text-[11px] text-muted-foreground hover:text-foreground [&_svg]:size-3.5", shown === id && "bg-accent text-foreground")}><Icon />{label}</button>)}</div>
        <Hint title="Undo" shortcut="Ctrl+Z"><Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={!h.undoStack.length} onClick={() => ed.undo()}><Undo2 /></Button></Hint><Hint title="Redo" shortcut="Ctrl+Y"><Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={!h.redoStack.length} onClick={() => ed.redo()}><Redo2 /></Button></Hint>
        <Button size="sm" variant="secondary" disabled={!ed.game.dirty} onClick={() => void ed.save()}><Save />Save</Button><Button size="icon-sm" variant="ghost" aria-label="Close" data-close-collision onClick={() => close()}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[286px] shrink-0 flex-col overflow-y-auto border-r px-3 pb-3" data-collision-lists>
          {on && w!.has && <ByToggle className="mt-3" />}
          {models.length > 0 && <><Materials models={models} counts={counts} /><List models={models} counts={counts} /></>}
          {on && !w!.has && <p className="m-0 pt-3 text-xs leading-relaxed text-muted-foreground">Mario passes through it. Once it has a collision, its materials and surfaces are listed here.</p>}
        </aside>
        <Grip id="collision-lists" min={220} max={38} />
        <div className="flex min-w-0 flex-1 flex-col">
          {w && <Tools w={w} picking={picking} setPicking={setPicking} />}
          <div className="relative min-h-0 flex-1 bg-[#1d1f23]"><div ref={box} className={cn("absolute inset-0", c.tool !== "paint" && c.tool !== "draw" && "cursor-grab active:cursor-grabbing")} />
            {on && <div className="absolute right-2 top-2 flex gap-1"><StageButton label="Triangle edges" on={!!look?.edges} onClick={() => { w!.view.kcl.setLook({ edges: !look!.edges }); c.changed(); }}><Grid3x3 /></StageButton><StageButton label="Mario beside it" text="Shows how big it is." on={mario} onClick={() => setMario(!mario)}><PersonStanding /></StageButton><StageButton label="Whole model in view" onClick={() => { view.touched = false; view.frame(false); view.touched = true; }}><RotateCcw /></StageButton></div>}
            {w?.error && <p className="absolute inset-0 m-0 flex items-center justify-center p-6 text-center text-xs text-muted-foreground">{w.error}</p>}
          </div>
          <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground">{c.tool === "paint" ? <><span>Right button: turn the model</span><span>Alt + click: take what a surface has</span><span>[ and ]: size of the round brush</span></> : c.tool === "draw" ? <><span>Click: a corner of the shape</span><span>Right click: take back the last one</span><span>Drag: turn the model</span></> : <><span>Drag: turn the model</span><span>Shift + click: choose more</span><span>Shift + drag: choose an area</span><span>W, E, R: move, turn, scale</span></>}<span>Wheel: zoom</span></div>
        </div>
        <Grip id="collision-side" of="after" min={240} max={38} />
        <aside className="flex w-[300px] shrink-0 flex-col gap-3 overflow-y-auto border-l p-3" data-collision-side>
          {on && <>
            {!w!.has && w!.main && c.tool !== "draw" && <><SectionTitle className="mt-0">Give it a collision</SectionTitle><ObjectCollision key={w!.name} name={w!.name} from={w!.from} inside close={(to) => { if (typeof to === "string") void (to === w!.name ? w!.update() : w!.load(to, { keep: true })).then(() => { if (w!.has) c.select(); }); }} /></>}
            {w!.has && c.tool === "paint" && <div><SectionTitle className="mt-0">{c.by === "steps" ? "Footsteps to paint" : "Surface to paint"}</SectionTitle><RadiusField range={[step, Math.max(step * 10, Math.round(size * 1.5)), step]} className="mb-3" /><Palette counts={counts} /><PaintOptions /></div>}
            {c.tool === "draw" && <div data-collision-drawing><div className="mb-2 flex items-center gap-2 text-xs font-semibold">{React.createElement(SHAPE_ICONS[c.shape.kind], { className: "size-4 text-muted-foreground" })}Drawing a {SHAPES[c.shape.kind].label.toLowerCase()}</div><label className="mb-3 block space-y-1.5 text-[11px] text-muted-foreground">Surface<SelectBox aria-label="Surface" className="h-8 w-full" value={c.paint.type} onChange={(e) => c.setPaint({ type: e.target.value })}>{surfaceOptions()}</SelectBox></label><ShapeOptions /></div>}
            {w!.has && c.tool !== "paint" && c.tool !== "draw" && <div className="-mt-3"><SelectionCard /><Highlight /></div>}
            {w!.has && <Whole w={w!} />}
          </>}
        </aside>
      </div>
    </div>
  );
}

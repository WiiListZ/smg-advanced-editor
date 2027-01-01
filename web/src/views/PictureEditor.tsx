// The editor of the pictures that the game shows of its galaxies: the brushes of the texture editor,
// pictures of one's own, and photos taken inside the galaxy.
import * as React from "react";
import { Camera, ChevronDown, Copy, FileDown, FlipHorizontal2, ImageUp, Mountain, Redo2, RotateCcw, Save, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SelectBox } from "@/components/ui/select-box";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Hint, Row, SectionTitle } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor } from "@/app/editor";
import { officialPicture, replacePicture, savePicture, useChanges, useMedia } from "@/app/media";
import { freshGame } from "@/app/previews";
import * as info from "../../js/core/galaxy-info.js";
import { openLighting } from "../../js/core/lights.js";
import { openStage } from "../../js/core/stage.js";
import { ModelLibrary } from "../../js/editor/library.js";
import { Viewport } from "../../js/editor/viewport.js";
import { readBTI, textureRGBA } from "../../js/formats/j3d.js";
import { BrushOptions, Flat, Tools, Whole } from "./models/Paint";
import { PaintSession, useBrush, usePaintKeys } from "./models/paint-session";
import { pictureTarget } from "./models/Textures";

const [W, H] = info.PICTURE_SIZE, KINDS: [number, string, string][] = [[14, "Small", "The kind of the game's own pictures. Thin lines get a little blurred."], [4, "Exact", "Four times as big, with sharp lines. Fine for some pictures; all of them would take much of the console's memory."]];

/** The picture being painted, as the paint tools want it: like the only texture of a model without parts. */
function sessionFor(doc: any, name: string, keep: (data: Uint8Array | null) => void) {
  const f = info.pictureFile(doc, name), plain = () => { const p = new Uint8Array(W * H * 4); for (let i = 0; i < p.length; i += 4) p.set([24, 27, 34, 255], i); return p; };
  const texture = (data: Uint8Array) => ({ name, ...readBTI(data) } as any), first = f ? texture(f.data) : { name, width: W, height: H, format: 14, levels: 1, wrapS: 0, wrapT: 0, data: new Uint8Array(0), dataAt: 0, _rgba: plain() };
  const m: any = { name, path: "", models: [], view: null, playing: {}, asset: { files: [], draws: [], textures: [{}], model: { textures: [first] }, bvh() { /* nothing to point at */ } },
    readOriginals: async () => { const p = await info.originalPicture(ed.game, name); return p && [{ ...p, _rgba: p.rgba }]; },
    repaint: (label: string, [[, l]]: [number, any][]) => {
      try { const data = info.paintPicture(ed.game, doc, name, l, `${label.split(":")[0]}: picture of ${ed.galaxyTitle(name)}`), t = texture(data); l.view.set(textureRGBA(t)); t._rgba = l.view; l.t = t; m.asset.model.textures = [t]; keep(data); return true; }
      catch (e) { ed.fail("The picture could not be changed", e); return false; }
    } };
  return new PaintSession(m);
}
/** The session of a galaxy's picture; a new one when the picture is changed by anything but its own strokes. */
function usePicture(doc: any, name: string): PaintSession | null {
  const now = React.useRef<{ doc: any; name: string; data: Uint8Array | null; s: PaintSession } | null>(null), data = (doc && info.pictureFile(doc, name)?.data) || null; let k = now.current;
  if (doc && (!k || k.doc !== doc || k.name !== name || k.data !== data)) { if (k) k.s.dead = true; const mine: any = { doc, name, data }; mine.s = sessionFor(doc, name, (d) => { mine.data = d; }); now.current = k = mine; }
  React.useEffect(() => () => { const s = now.current?.s; if (s) { s.cancel(); s.dead = true; } }, []); return doc ? k!.s : null;
}
const inList = (doc: any, n: string, open: string) => n === open || info.hasPicture(doc, n);

function OneOfThem({ name, on, onClick }: { name: string; on: boolean; onClick: () => void }) {
  const changed = useChanges(name).picture, url = officialPicture(name), ref = React.useRef<HTMLButtonElement>(null); React.useEffect(() => { if (on) ref.current?.scrollIntoView({ block: "nearest" }); }, []);
  return <button ref={ref} type="button" data-picture-of={name} aria-pressed={on} onClick={onClick} className={cn("flex w-full cursor-pointer flex-col gap-1 rounded-md p-1.5 text-left hover:bg-accent", on && "bg-accent")}>
    <span className="block aspect-[256/72] w-full overflow-hidden rounded border bg-black/30">{url && <img src={url} alt="" draggable={false} className="size-full object-cover" />}</span>
    <span className="flex items-baseline gap-1.5 text-[11.5px]"><span className="min-w-0 flex-1 truncate">{ed.galaxyTitle(name)}</span>{changed && <span className="shrink-0 text-[10.5px] text-muted-foreground">changed</span>}</span></button>;
}

export function PictureEditor({ name: first, close }: { name: string; close: () => void }) {
  useEditor(); useBrush(); const media = useMedia(), doc = media?.pictures, [name, setName] = React.useState(first), s = usePicture(doc, name), t = s?.m.asset.model.textures[0], title = ed.galaxyTitle(name), has = !!doc && info.hasPicture(doc, name), changed = useChanges(name).picture, open = ed.stage?.name === name && !!ed.viewport, h = ed.game.history;
  useActivityNote(`Editing the picture of ${title}`); usePaintKeys("galaxyPicture");
  const [, redraw] = React.useReducer((n) => n + 1, 0); React.useEffect(() => { s?.addEventListener("originals", redraw); return () => s?.removeEventListener("originals", redraw); }, [s]);
  React.useEffect(() => { pictureTarget.window = (image) => void replacePicture(name, image); return () => { pictureTarget.window = null; }; }, [name]);
  const pixels = () => new Uint8Array(s!.layer(0).pixels), put = (rgba: Uint8Array, label: string, format?: number) => { info.setPicture(ed.game, doc, name, rgba, { label: `${label}: picture of ${title}`, format }); };
  const flip = () => { const p = pixels(), o = new Uint8Array(p.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o.set(p.subarray((y * W + x) * 4, (y * W + x) * 4 + 4), (y * W + W - 1 - x) * 4); put(o, "Flip"); };
  const others = doc ? ed.galaxyOrder().filter((n) => inList(doc, n, name)) : [], list = others.includes(name) ? others : [name, ...others], kind = KINDS.find(([f]) => f === t?.format);
  return (
    <div className="flex h-full min-h-0 flex-col" data-picture-editor={name} data-ready={s ? "" : undefined}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <DialogTitle className="truncate text-[13px]">Picture of {title}</DialogTitle><span className="flex-1" />
        <Hint title="Undo" shortcut="Ctrl+Z"><Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={!h.undoStack.length} onClick={() => ed.undo()}><Undo2 /></Button></Hint><Hint title="Redo" shortcut="Ctrl+Y"><Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={!h.redoStack.length} onClick={() => ed.redo()}><Redo2 /></Button></Hint>
        <Button size="sm" variant="secondary" disabled={!ed.game.dirty} onClick={() => void ed.save()}><Save />Save</Button><Button size="icon-sm" variant="ghost" aria-label="Close" data-close-picture onClick={() => close()}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className="w-[204px] shrink-0 overflow-y-auto border-r p-1.5">{list.map((n) => <OneOfThem key={n} name={n} on={n === name} onClick={() => setName(n)} />)}</aside>
        <Grip id="texture-list" min={150} max={38} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Tools format={4} alone />
          <div className="min-h-0 flex-1 p-2">{s && t ? <Flat s={s} index={0} /> : <p className="m-0 py-16 text-center text-xs text-muted-foreground">Reading the pictures…</p>}</div>
          <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground"><span>Right button: move the picture</span><span>Wheel: zoom</span><span>Alt + click: take a colour</span><span>Shift + click: straight line</span><span>[ and ]: brush size</span></div>
        </div>
        <Grip id="texture-side" of="after" min={240} max={38} />
        <aside className="flex w-[290px] shrink-0 flex-col gap-4 overflow-y-auto border-l p-3">
          {s && t && <>
            <BrushOptions s={s} index={0} alone />
            <div className="border-t pt-3"><SectionTitle>Another picture</SectionTitle>
              {!has && <p className="m-0 mb-2 text-[11px] leading-relaxed text-muted-foreground">The game has no picture of this place. One made here is used only if the game asks for it.</p>}
              <div className="grid grid-cols-2 gap-1.5">
                <Hint title="Take a photo" text="Opens the galaxy in 3D, in the shape of the picture: turn the camera and take it."><Button size="sm" variant="secondary" data-photo onClick={() => void takePhoto(name)}><Camera />Photo…</Button></Hint>
                <Hint title="Picture file" text="Any picture; you choose the part that is shown. It can also be dropped on this window."><Button size="sm" variant="secondary" data-picture-file onClick={() => void replacePicture(name)}><ImageUp />File…</Button></Hint>
                <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="secondary"><Copy />Galaxy<ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="max-h-[60vh] overflow-y-auto">{others.filter((n) => n !== name).map((n) => <DropdownMenuItem key={n} onSelect={() => put(info.readPicture(doc, n)!.rgba, "Copy")}><img src={officialPicture(n)!} alt="" className="h-5 w-[71px] rounded-sm object-cover" />{ed.galaxyTitle(n)}</DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>
                <Hint title="Flip left to right"><Button size="sm" variant="secondary" data-flip onClick={flip}><FlipHorizontal2 />Flip</Button></Hint>
                {open && <Button size="sm" variant="secondary" className="col-span-2" onClick={() => void replacePicture(name, ed.viewport.screenshot(1024, 288))}><Mountain />What the 3D view shows</Button>}
                <Button size="sm" variant="secondary" className="col-span-2" disabled={!has} onClick={() => void savePicture(name)}><FileDown />Save as PNG…</Button>
                <Button size="sm" variant="ghost" className="col-span-2 h-7 text-xs" data-original-picture disabled={!changed} onClick={() => void info.restorePicture(ed.game, doc, name)}><RotateCcw />Put the original picture back</Button>
              </div></div>
            <Whole key={name} s={s} index={0} />
            <div className="border-t pt-3"><SectionTitle>How the game keeps it</SectionTitle><Row label="Kind" text={kind?.[2]}><SelectBox value={t.format} onChange={(e) => put(pixels(), "Kind", Number(e.target.value))} className="h-7 w-36" aria-label="Kind of picture">{!kind && <option value={t.format}>Other</option>}{KINDS.map(([f, l]) => <option key={f} value={f}>{l}</option>)}</SelectBox></Row></div>
          </>}
        </aside>
      </div>
    </div>
  );
}

/** Opens the galaxy as a photographer sees it, and puts the photo in the game. */
export async function takePhoto(name: string) {
  const c = await dialogs.open<HTMLCanvasElement>("photo", { name }), doc = c && ed.game && (await ed.game.archive(info.PICTURES)); if (!doc) return;
  info.setPicture(ed.game, doc, name, new Uint8Array(c!.getContext("2d")!.getImageData(0, 0, W, H).data), { label: `Photo: picture of ${ed.galaxyTitle(name)}` }); toast.success(`New picture for ${ed.galaxyTitle(name)}`, { description: "Save to keep it." });
}
// Beside the first start point, also while Mario is not shown.
function atStart(v: any) { const was = v.show.start; v.show.start = true; v.sync(); v.frameAll(); v.show.start = was; v.sync(); v.dirty = true; }
/** The galaxy in 3D in the shape of the game's pictures. */
export function PhotoDialog({ name, close }: { name: string; close: (v?: any) => void }) {
  const box = React.useRef<HTMLDivElement>(null), [view, setView] = React.useState<any>(null), [state, setState] = React.useState<"loading" | "ready" | string>("loading"), [stars, setStars] = React.useState<any[]>([]), [star, setStar] = React.useState(1), [fov, setFov] = React.useState(50), [show, setShow] = React.useState({ things: true, sky: true, mario: false }), moving = React.useRef(true); moving.current = ed.settings.animations !== false;
  React.useEffect(() => {
    let off = false, frame = 0, last = performance.now(), ready = false; const game = freshGame(), library: any = new ModelLibrary(game), v: any = new Viewport(box.current!, { still: true }); v.setClean(true); v.fly.simple = true; for (const k of Object.keys(v.show)) v.show[k] = ["object", "mappart", "child"].includes(k); (window as any).photoView = v;
    const loop = () => { frame = requestAnimationFrame(loop); const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (!ready) return; if (v.fly.update(dt)) v.dirty = true; if (moving.current) { v.time += dt * 60; for (const set of v.instanced.values()) if (set.list.length && set.asset.animated) { set.asset.update(v.time); v.dirty = true; } } if (v.dirty) { v.dirty = false; v.render(); } };
    void (async () => {
      try {
        const stage: any = await openStage(game, name, null); if (off) return; const rows = [...(stage.scenarios?.rows || [])].sort((a: any, b: any) => a.ScenarioNo - b.ScenarioNo), at = ed.stage?.name === name && ed.viewport ? ed.viewport : null, n = at?.scenario || rows[0]?.ScenarioNo || 0; setStars(rows); setStar(n);
        v.scenario = n; v.setStage(stage, library); v.setLighting(await openLighting(game, stage)); await v.whenLoaded(); if (off) return;
        // From where the galaxy is being looked at, when it is the one that is open.
        if (at) { const p = at.pose(); v.fly.lookFrom(p.eye, p.target, p.up); } else atStart(v); v.fly.finish(); ready = true; v.dirty = true; setView(v); setState("ready");
      } catch (e) { if (!off) setState((e as Error).message || "This galaxy cannot be shown"); }
    })(); loop();
    return () => { off = true; cancelAnimationFrame(frame); v.dispose(); library.dispose(); };
  }, []);
  const change = (x: Partial<typeof show>) => { const next = { ...show, ...x }; setShow(next); view.showSky = next.sky; view.show.object = view.show.child = next.things; view.show.start = next.mario; view.sync(); view.dirty = true; };
  const take = () => { const big: HTMLCanvasElement = view.screenshot(W * 4, H * 4), half = document.createElement("canvas"), c = document.createElement("canvas"); half.width = W * 2; half.height = H * 2; c.width = W; c.height = H; for (const [to, from] of [[half, big], [c, half]] as const) { const g = to.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, to.width, to.height); } close(c); };
  return <>
    <DialogHeader><DialogTitle>Photo of {ed.galaxyTitle(name)}</DialogTitle><DialogDescription>Drag to go round, right button to look around, wheel to come closer, W A S D to fly. The galaxy is shown as it was last saved.</DialogDescription></DialogHeader>
    <div className="relative aspect-[256/72] w-full overflow-hidden rounded-md border bg-[#15171b]" data-photo-view={state === "ready" ? "ready" : "loading"}><div ref={box} className="absolute inset-0 cursor-grab active:cursor-grabbing" />{state !== "ready" && <p className="absolute inset-0 m-0 flex items-center justify-center p-6 text-center text-xs text-muted-foreground">{state === "loading" ? "Opening the galaxy…" : state}</p>}</div>
    <div className="grid grid-cols-2 gap-x-8 gap-y-1">
      {stars.length > 1 ? <Row label="Star" text="What is there and the sky can change from one star to another."><SelectBox value={star} disabled={!view} onChange={(e) => { const n = Number(e.target.value); setStar(n); view.setScenario(n); view.dirty = true; }} className="h-7 w-full" aria-label="Star">{stars.map((r) => <option key={r.ScenarioNo} value={r.ScenarioNo}>{r.ScenarioNo}. {ed.starTitle(name, r.ScenarioNo)}</option>)}</SelectBox></Row> : <span />}
      <Row label="Lens" text="Low: far away and flat, high: wide."><Slider value={[fov]} min={12} max={95} step={1} disabled={!view} onValueChange={([x]) => { setFov(x); view.camera.fov = x; view.camera.updateProjectionMatrix(); view.dirty = true; }} aria-label="Lens" /></Row>
      <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">{([["things", "Objects"], ["sky", "Sky"], ["mario", "Mario"]] as const).map(([k, l]) => <label key={k} className="flex cursor-pointer items-center gap-1.5"><Checkbox checked={show[k]} disabled={!view} onCheckedChange={(x) => change({ [k]: x === true })} aria-label={l} />{l}</label>)}</div>
    </div>
    <DialogFooter><Button variant="outline" className="mr-auto" disabled={!view} onClick={() => atStart(view)}><RotateCcw />Back to the start</Button><Button variant="outline" onClick={() => close()}>Cancel</Button><Button data-take-photo disabled={!view} onClick={take}><Camera />Take the picture</Button></DialogFooter>
  </>;
}

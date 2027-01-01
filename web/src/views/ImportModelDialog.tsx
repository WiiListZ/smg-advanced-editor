// Turns a 3D file made by the person into an object of the game, or into the new look of one.
import * as React from "react";
import { ArrowLeft, ArrowRight, BrickWall, FileUp, Loader2, PersonStanding, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { collision, useCollision } from "@/app/collision";
import { Row, SectionTitle } from "@/app/common";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { StageButton, useModelView } from "@/app/model-stage";
import { NumberField } from "@/app/number-field";
import { api, disk } from "../../js/api.js";
import { MINIATURE_SIZE, aroundModel, kindsFor, makeObject, modelFiles, replaceModel, validName } from "../../js/core/new-model.js";
import { MODEL_FILES, makeCollision, readModelFile, scaleFor, solidParts, toGameModel } from "../../js/editor/model-import.js";
import { ModelAsset } from "../../js/editor/model-asset.js";
import { LightTable } from "../../js/editor/tev.js";
import { spaced } from "../../js/core/names.js";
import { groupLabel } from "../../js/data/object-groups.js";
import { ByToggle } from "./level/MaterialList";
import { CategorySelect } from "./level/ObjectDatabase";
import { ImportedMoves, readOld, useMoves, type Clip, type OldModel } from "./models/ImportedMoves";
import { MaterialSurfaces, codesOfSurface, guessSurfaces, type Surface } from "./models/MaterialSurfaces";

/** The category a new object goes into when nothing else is chosen. */
const USUAL: Record<string, string> = { planet: "planets", RailMoveObj: "moving", RotateMoveObj: "moving", SimpleMapObj: "plants", ProjectionMapSky: "background" };
const FILTER = [{ name: "3D models", extensions: MODEL_FILES }], idOf = (s: string) => { const n = s.replace(/\.[^.]+$/, "").replace(/[^A-Za-z0-9_]+(.)?/g, (_, c) => (c || "").toUpperCase()).replace(/^[^A-Za-z]+/, "").slice(0, 31); return n.length > 1 ? n[0].toUpperCase() + n.slice(1) : "MyObject"; };
const num = (v: number) => (v < 100 ? Math.round(v * 10) / 10 : Math.round(v)).toLocaleString("en"), kb = (n: number) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** A model that is ready but not in the game yet: whoever asked for it writes it. */
export interface MadeModel { name: string; kind: string; title: string; group: string; files: [string, Uint8Array][]; bmd: Uint8Array }
const FOR = { miniature: ["Your own miniature", "The small galaxy that is seen where galaxies are chosen."], planet: ["Your own planet", "The galaxy begins with it, and it can be placed in others too."], sky: ["Your own sky", "It is drawn behind everything, around the camera."] };
// The skies of the game are about this wide: anything smaller would be nearer than the galaxy itself.
const SKY_SIZE = 180000, skyScale = (s: any) => { const k = scaleFor(s, SKY_SIZE); return s.scale > k ? s.scale : k; };
/** use: only gives the finished model back (MadeModel). across: how wide a miniature should be. */
export function ImportModelDialog({ file, path, replace, use, across = MINIATURE_SIZE, close }: { file?: { name: string; data: Uint8Array; beside?: (n: string) => Promise<Uint8Array | null> }; path?: string; replace?: string; use?: keyof typeof FOR; across?: number; close: (v?: any) => void }) {
  const mini = use === "miniature";
  const [source, setSource] = React.useState<any>(null), [error, setError] = React.useState(""), [busy, setBusy] = React.useState(false), [name, setName] = React.useState("MyObject"), [kind, setKind] = React.useState(use === "sky" ? "ProjectionMapSky" : "planet"), [scale, setScale] = React.useState(100), [turn, setTurn] = React.useState<[number, number, number]>([0, 0, 0]), [place, setPlace] = React.useState(mini ? "centre" : "keep"), [maxTexture, setMax] = React.useState(mini ? 256 : 512), [quality, setQuality] = React.useState("small"), [solid, setSolid] = React.useState(true), [step, setStep] = React.useState<"object" | "surfaces">("object"), [surfaces, setSurfaces] = React.useState<Surface[]>([]), [chosen, setChosen] = React.useState(-1), [ticked, setTicked] = React.useState<Set<number>>(() => new Set()), [coloured, setColoured] = React.useState(true), [paintIt, setPaintIt] = React.useState(false), [title, setTitle] = React.useState(""), [group, setGroup] = React.useState(""), [after, setAfter] = React.useState(true), [mario, setMario] = React.useState(!mini), [made, setMade] = React.useState<any>(null), [over, setOver] = React.useState(false);
  const [old, setOld] = React.useState<OldModel | null>(null), [carried, setCarried] = React.useState(true); React.useEffect(() => { if (replace) void readOld(replace).then((o) => { setOld(o); if (o && !o.solid) setSolid(false); }); }, [replace]);
  const moves = useMoves(mini ? null : source?.rig, old, !!replace), rig = moves.rig;
  const { by } = useCollision(); React.useEffect(() => () => collision.setBy("surface"), []);
  const { box, view } = useModelView(), sky = kind === "ProjectionMapSky", kinds = kindsFor(ed.game.id), touched = solid && !sky && !mini, second = step === "surfaces" && touched && !!source;
  const read = async (n: string, data: Uint8Array | null, beside?: (n: string) => Promise<Uint8Array | null>) => {
    if (!data) return; setBusy(true); setError(""); try { const s = await readModelFile(n, data, beside); const k = mini ? scaleFor(s, across) : use === "sky" ? skyScale(s) : s.scale; setScale(k < 1 ? Number(k.toPrecision(3)) : Math.round(k * 1000) / 1000); setTurn([0, 0, 0]); setName(idOf(n.split(/[\\/]/).pop()!)); setSurfaces(guessSurfaces(s)); setChosen(-1); setTicked(new Set()); setStep("object"); setSource(s); } catch (e) { setError((e as Error).message); setSource(null); } setBusy(false);
  };
  const fromPath = async (p: string) => { const dir = p.replace(/[\\/][^\\/]+$/, ""); await read(p.split(/[\\/]/).pop()!, await disk.read(p), (n) => disk.read(`${dir}/${n}`)); };
  const choose = async () => { const p = await api.openFile(FILTER, "Choose a 3D model"); if (p) await fromPath(p); };
  React.useEffect(() => { if (file) void read(file.name, file.data, file.beside); else if (path) void fromPath(path); }, []);
  const drop = async (e: React.DragEvent) => { e.preventDefault(); e.stopPropagation(); setOver(false); const all = [...e.dataTransfer.files], f = all.find((x) => MODEL_FILES.includes(x.name.split(".").pop()!.toLowerCase())); if (!f) { setError("Drop a .glb, .obj, .fbx, .dae or .stl file."); return; } await read(f.name, new Uint8Array(await f.arrayBuffer()), async (n) => { const x = all.find((y) => y.name.toLowerCase() === n.toLowerCase()); return x ? new Uint8Array(await x.arrayBuffer()) : null; }); };
  // What the game will show: made again when something changes.
  const goes = carried && touched && !moves.same && rig?.carrier >= 0, build = (clips?: Clip[], largest = maxTexture) => toGameModel(source, replace || name, { scale, turn, place, maxTexture: largest, quality, bones: moves.use, clip: moves.first, clips, carried: goes, like: moves.same ? old!.model : null, others: moves.same ? old!.moves.map((o) => o.anim) : [] } as any) as any;
  /** The movement a row of the list stands for. */
  const moveOf = (key: string, m: any): Uint8Array | null => { if (!m?.rig) return null; const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)], c = moves.clip(kind === "clip" ? id : moves.taken[id] || ""); if (c) return m.rig.bck(c, kind === "clip" ? moves.loopOf(c) : old!.moves.find((o) => o.path === id)!.anim.loop === 2); return kind === "old" && moves.same ? old!.moves.find((o) => o.path === id)?.data || null : null; };
  const playing = moves.look ?? (replace ? (old?.idle ? `old:${old.idle}` : "") : moves.main ? `clip:${moves.main}` : "");
  React.useEffect(() => {
    if (!source || !view || (replace && rig && !old)) return; const t = setTimeout(() => {
      try { const m = build(); setMade(m); const a = new ModelAsset("Model", [{ path: "Model.bmd", data: m.bmd }], new LightTable(), { light: "Planet" }); (a as any).kcl = null; asset.current = a; view.setAssets([a], { keepView: !!made }); setError(""); } catch (e) { setMade(null); setError((e as Error).message); }
    }, 60); return () => clearTimeout(t);
  }, [source, view, scale, turn.join(), place, maxTexture, quality, old, moves.use, moves.first, moves.same, goes]);
  // Which movement of the file is meant for which of the game, as far as the names say it. Needs the model once.
  const guessed = React.useRef<any>(null); React.useEffect(() => { if (!made?.rig || !old || !replace || guessed.current === source) return; guessed.current = source; moves.guess(made.rig.where); }, [made, old]);
  // The movement that is looked at. While materials are chosen the model stands still, in the shape its collision gets.
  React.useEffect(() => { const a = asset.current; if (!view || !a || !made) return; const d = second || !playing ? null : moveOf(playing, made); a.play("bck", d ? { path: "Model.bck", data: d } : second && moves.first && made.rig ? { path: "Model.bck", data: made.rig.bck(moves.first, false) } : null); view.seek(0); view.setPlaying(!!d); }, [view, made, playing, second, moves.taken, moves.loops]);
  const asset = React.useRef<any>(null), triangles = React.useMemo(() => { const n = (source?.materials || []).map(() => 0); for (const m of source?.meshes || []) n[m.material] += m.positions.length / 9; return n; }, [source]);
  // The colours of the surfaces over the model, as the 3D editor shows them.
  React.useEffect(() => {
    const a = asset.current; if (!view || !a || !made) return; const on = second && coloured; if (on) { const s = solidParts(made.verts, surfaces.map(codesOfSurface) as any, made.of); a.kcl = { verts: s.verts, flags: s.flags, count: s.flags.length }; a.pa = s.table; } else a.kcl = null; view.setShow(on ? "both" : "model"); view.render();
  }, [view, made, second, coloured, surfaces, by]);
  const choose1 = (i: number) => { setChosen(i); const a = asset.current; if (a) view?.blink((d: any) => a.model.materials.indexOf(d.mat) === i); };
  // A click on the model, not a drag, says which material it is.
  const down = React.useRef([0, 0]), pick = (e: React.MouseEvent) => { if (!second || Math.hypot(e.clientX - down.current[0], e.clientY - down.current[1]) > 4) return; const hit = view?.pick(e.clientX, e.clientY); if (hit?.asset !== asset.current) return; const i = hit.asset.model.materials.indexOf(hit.draw.mat); if (e.ctrlKey || e.metaKey || e.shiftKey) { const n = new Set(ticked); if (n.has(i)) n.delete(i); else n.add(i); setTicked(n); } choose1(i); };
  React.useEffect(() => { if (!view || !source) return; let off = false; void (async () => { const list = mario && !sky ? await ed.library.copies("Mario") : []; if (off) list.forEach((a: any) => a.dispose()); else view.setFriends(list); })(); return () => { off = true; }; }, [view, mario, sky, !!source]);
  React.useEffect(() => { if (!view || !made) return; view.setFriends(view.friends.length ? view.friends.splice(0) : []); }, [made]);
  const taken = !replace && !mini && !!made && (ed.library?.planets?.has(name) || ed.game.docs.get(`objectdata/${name}.arc`.toLowerCase())?.files?.length), bad = !replace && !mini && !validName(name);
  const finish = async () => {
    if (!needMod() || !made) return; setBusy(true); await new Promise((r) => setTimeout(r, 30));
    try {
      const c = touched ? makeCollision(made.touch, surfaces.map(codesOfSurface) as any, made.of) : null;
      if (replace) {
        const used = moves.use && old ? old.moves.filter((o) => moves.taken[o.path] && moves.clip(moves.taken[o.path])) : [], list = used.length ? [...new Set(used.map((o) => moves.clip(moves.taken[o.path])!))] : undefined, m = list ? build(list) : made, around = await aroundModel(ed.game, replace);
        replaceModel(ed.game, await ed.game.archive(`ObjectData/${replace}.arc`), replace, m.bmd, c as any, undefined, { ...around, small: around.far.length ? build(list, Math.max(64, maxTexture / 4)).bmd : m.bmd, same: moves.same, moves: Object.fromEntries(used.map((o) => [o.path, moveOf(`old:${o.path}`, m)])) } as any); toast.success(`${ed.objectTitle(replace)} has a new model`); close(replace); if (c && paintIt) ed.openCollision(replace); return; }
      const names = new Set([name.toLowerCase()]), called = (n: string) => { const base = n.replace(/[^A-Za-z0-9_]/g, "") || "Move"; let x = base; for (let i = 2; names.has(x.toLowerCase()); i++) x = `${base}${i}`; names.add(x.toLowerCase()); return x; }, m = moves.kept.length > 1 ? build(moves.kept) : made;
      const files = modelFiles(ed.game, { bmd: m.bmd, kcl: c?.kcl, pa: c?.pa, moves: moves.kept.map((k) => { const d = m.rig.bck(k, moves.loopOf(k)); if (k.name !== moves.main) k.forget(); return [k.name === moves.main ? "%s" : called(k.name), d]; }) } as any) as [string, Uint8Array][]; if (use) { close({ name, kind, title: title.trim(), group: group || USUAL[kind], files, bmd: made.bmd } as MadeModel); return; }
      await makeObject(ed.game, { name, kind, files: files as any }); ed.library.planets = null; await ed.describe({ [name]: { title: title.trim() || undefined, group: group || USUAL[kind] } }, () => true);
      toast.success(`${title.trim() || spaced(name)} is ready`, { description: `Find it in Add › Object, under Custom and under ${groupLabel(group || USUAL[kind])}.` }); close(name); if (c && paintIt) ed.openCollision(name); else if (after && ed.stage) { ed.setWorkspace("level"); void ed.startPlacing("object", name, {}); } else if (!ed.stage) ed.openModel(name);
    } catch (e) { ed.fail("The object could not be made", e); setBusy(false); }
  };
  const spin = (axis: number) => setTurn((t) => t.map((v, i) => (i === axis ? (v + 90) % 360 : v)) as any);
  return <>
    <DialogHeader><DialogTitle>{second ? "What each material does" : replace ? `New model for ${ed.objectTitle(replace)}` : use ? FOR[use][0] : "Your own 3D model"}</DialogTitle><DialogDescription>{second ? "The collision of the model, material by material." : replace ? "It takes the place of the old model everywhere in the game." : use ? FOR[use][1] : "Makes a new object that you can place in any galaxy."}</DialogDescription></DialogHeader>
    <div className="flex min-h-0 flex-1 gap-4" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => void drop(e)}>
      <div className={cn("relative min-w-0 flex-1 overflow-hidden rounded-md border bg-[#1d1f23]", over && "border-primary")}>
        <div ref={box} onMouseDownCapture={(e) => { down.current = [e.clientX, e.clientY]; }} onClick={pick} className={cn("absolute inset-0 cursor-grab active:cursor-grabbing", !source && "invisible")} />
        {!source && <button type="button" data-choose-model onClick={() => void choose()} className="absolute inset-3 flex cursor-pointer flex-col items-center justify-center gap-3 rounded-md border border-dashed text-center hover:border-foreground/40">{busy ? <Loader2 className="size-7 animate-spin text-muted-foreground" /> : <FileUp className="size-7 text-muted-foreground" />}<span className="text-sm font-medium">Drop a 3D file here, or click to choose one</span><span className="max-w-xs text-xs leading-relaxed text-muted-foreground">.glb is best, because it holds its textures. Also .obj (drop its .mtl and pictures with it), .fbx, .dae and .stl.</span>{error && <span className="max-w-sm text-xs text-red-400">{error}</span>}</button>}
        {source && <div className="absolute inset-x-2 bottom-2 flex items-center gap-1"><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void choose()}><FileUp />Other file…</Button><span className="flex-1" />{second && coloured && <ByToggle className="w-52 bg-black/60" />}{second && <StageButton label="Colours of the surfaces" text="Shows over the model what each part does, with the colours of the collision editor." on={coloured} onClick={() => setColoured(!coloured)}><BrickWall /></StageButton>}{!sky && !mini && <StageButton label="Mario beside it" text="Shows how big it is." on={mario} onClick={() => setMario(!mario)}><PersonStanding /></StageButton>}</div>}
      </div>
      {source && <Grip key={second ? "b" : "a"} id={second ? "import-materials" : "import-model"} of="after" gap={4} min={second ? 360 : 300} />}
      {source && second && <div className="w-[440px] shrink-0 overflow-y-auto pr-1"><MaterialSurfaces source={source} triangles={triangles} surfaces={surfaces} onChange={setSurfaces} chosen={chosen} onChoose={choose1} ticked={ticked} onTick={setTicked} /></div>}
      {source && !second && <div className="w-[360px] shrink-0 overflow-y-auto pr-1">
        {!replace && !mini && <><Row label="Name" text="The name the game uses: letters, digits and _, without spaces."><Input value={name} onChange={(e) => setName(e.target.value)} className={cn("h-8 text-xs", (bad || taken) && "border-red-500")} aria-label="Name" data-model-name /></Row>{(bad || taken) && <p className="m-0 mb-1 text-[11px] text-red-400">{taken ? "This name is already used." : "Use 2 to 31 letters, digits and _, starting with a letter."}</p>}
          {!use && <><Row label="What it is"><SelectBox value={kind} onChange={(e) => { const next = e.target.value; setKind(next); if ((next === "ProjectionMapSky") !== sky) { const k = next === "ProjectionMapSky" ? skyScale(source) : source.scale; setScale(k < 1 ? Number(k.toPrecision(3)) : Math.round(k * 1000) / 1000); } }} className="h-8 w-full" aria-label="What it is">{kinds.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</SelectBox></Row><p className="m-0 mb-1 text-[11px] leading-relaxed text-muted-foreground">{kinds.find((k) => k.id === kind)?.text}</p></>}
          <Row label="Shown as" text="What it is called in the lists of the editor. The game does not see it."><Input value={title} placeholder={spaced(name)} onChange={(e) => setTitle(e.target.value)} className="h-8 text-xs" aria-label="Shown as" /></Row><Row label="Category" text="Where the list of objects keeps it, besides Custom. It can be changed later in the object database."><CategorySelect value={group || USUAL[kind]} onValue={setGroup} /></Row></>}
        {rig && <ImportedMoves m={moves} playing={playing} />}
        <SectionTitle className="mt-4">Size and direction</SectionTitle>
        <Row label="Times" text="How many units of the game one unit of the file becomes. 100 when the file is in metres."><NumberField value={scale} min={0.0001} max={100000} step={scale >= 10 ? 10 : 0.1} onValue={setScale} aria-label="Times" /></Row>
        <Row label="Width, height, depth" text={mini || sky ? `Those of the game are about ${(mini ? MINIATURE_SIZE : SKY_SIZE).toLocaleString("en")} across.` : "Mario is about 160 tall."}><span className="text-xs tabular-nums">{made ? made.size.map(num).join(" × ") : "…"}</span></Row>
        <Row label="Turn by 90°"><div className="flex gap-1">{["X", "Y", "Z"].map((a, i) => <Button key={a} size="sm" variant="outline" className="h-7 flex-1 text-xs" onClick={() => spin(i)}><RotateCw />{a}</Button>)}</div></Row>
        <Row label="Its position is" text="The point of the model that sits exactly on the object's position in the galaxy. Planets turn around it."><SelectBox value={place} onChange={(e) => setPlace(e.target.value)} className="h-8 w-full" aria-label="Its position is"><option value="keep">Where the file has it</option><option value="ground">Under its middle</option><option value="centre">In its middle</option></SelectBox></Row>
        {!sky && !mini && <><SectionTitle className="mt-4">Collision</SectionTitle><Row label={replace ? "New collision too" : "Mario can touch it"} text={replace ? (old && !old.solid ? "The old one had none: characters and enemies do without." : "Made from the new model. Off: the old collision stays.") : "Off: Mario walks through it."}><Checkbox checked={solid} onCheckedChange={(v) => setSolid(v === true)} aria-label="Collision" /></Row>
          {solid && moves.use && rig.carrier >= 0 && !moves.same && <Row label="Goes with the animation" text="Mario stands on the part that moves and is carried by it. Off: the collision stays where the animation begins."><Checkbox checked={carried} onCheckedChange={(v) => setCarried(v === true)} aria-label="Goes with the animation" /></Row>}
          {solid && <p className="m-0 mt-1 text-[11px] leading-relaxed text-muted-foreground">{moves.use && moves.first && !goes ? "The collision does not move: it has the shape the animation begins with. " : ""}Next you say what each material does: ground, walls, footsteps and camera.</p>}</>}
        {source.textures.length > 0 && <><SectionTitle className="mt-4">Textures</SectionTitle><Row label="Largest side"><SelectBox value={maxTexture} onChange={(e) => setMax(Number(e.target.value))} className="h-8 w-full" aria-label="Largest side">{[128, 256, 512, 1024].map((v) => <option key={v} value={v}>{v} pixels</option>)}</SelectBox></Row><Row label="Quality" text="The best quality takes eight times the memory: use it for few, small textures."><SelectBox value={quality} onChange={(e) => setQuality(e.target.value)} className="h-8 w-full" aria-label="Quality"><option value="small">Normal</option><option value="best">Best, bigger file</option></SelectBox></Row></>}
        {replace && !moves.use && !!old?.moves.length && <p className="m-0 mt-4 text-[11px] leading-relaxed text-muted-foreground">{rig ? "Without its bones" : "This file has no bones:"} the model stands still in every animation of the game. Planets, scenery and platforms are fine that way; characters and enemies usually need theirs.</p>}
        {error && <p className="m-0 mt-3 text-xs text-red-400">{error}</p>}
      </div>}
    </div>
    <DialogFooter className="items-center"><span className="mr-auto text-xs text-muted-foreground">{made ? `${source.triangles.toLocaleString("en")} triangles, ${source.textures.length} ${source.textures.length === 1 ? "texture" : "textures"}, ${kb(made.bmd.length)}${source.triangles > (mini ? 5000 : 40000) ? `. This is a lot for ${mini ? "a miniature" : "the console"}: expect slowdowns` : ""}` : ""}</span>
      {second && !use && <label title="The window where triangles are painted, moved and drawn one by one" className="mr-2 flex cursor-pointer items-center gap-2 text-xs"><Checkbox checked={paintIt} onCheckedChange={(v) => setPaintIt(v === true)} aria-label="Then open the collision editor" />Then open the collision editor</label>}
      {!replace && !use && ed.stage && source && !(second && paintIt) && <label className="mr-2 flex cursor-pointer items-center gap-2 text-xs"><Checkbox checked={after} onCheckedChange={(v) => setAfter(v === true)} aria-label="Place it now" />Place it now</label>}
      <Button variant="outline" onClick={() => close()}>Cancel</Button>{second && <Button variant="outline" data-back disabled={busy} onClick={() => setStep("object")}><ArrowLeft />Back</Button>}{touched && !second ? <Button data-next-step disabled={!made || busy || bad || !!taken} onClick={() => setStep("surfaces")}>Next: materials<ArrowRight /></Button> : <Button data-make-model disabled={!made || busy || bad || !!taken} onClick={() => void finish()}>{busy && source && <Loader2 className="animate-spin" />}{replace ? "Replace the model" : use ? "Use it" : "Make the object"}</Button>}</DialogFooter>
  </>;
}

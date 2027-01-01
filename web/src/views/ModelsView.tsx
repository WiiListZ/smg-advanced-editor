// Models: every object's model in 3D, with its textures, collision, materials, animations and joints.
import * as React from "react";
import { BoxSelect, Boxes, BrickWall, Camera, ChevronDown, Copy, Film, Bone as BoneIcon, FileDown, FileUp, FolderOpen, Image as ImageIcon, Info, Palette, PersonStanding, RotateCcw, Search, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { SelectBox } from "@/components/ui/select-box";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { Empty, PanelHead, useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { useActivityNote } from "@/app/discord-activity";
import { needMod } from "@/app/media";
import { StageButton, useModelView } from "@/app/model-stage";

import { usePreviewsAhead } from "@/app/previews";
import { VirtualRows } from "@/app/virtual-rows";
import { api, disk } from "../../js/api.js";
import { databaseObjects, objectInfo } from "../../js/core/names.js";
import { aroundModel, replaceModel } from "../../js/core/new-model.js";
import { groupOf, groupsNow } from "../../js/data/object-groups.js";
import { docsVersion } from "../../js/data/object-docs.js";
import { ownModels, readOwnModels } from "./level/browser";
import { isSky, modelNameOf } from "../../js/data/object-models.js";
import { exportGLB } from "../../js/editor/model-export.js";
import { isJ3D, parseJ3D } from "../../js/formats/j3d.js";
import { parseRARC } from "../../js/formats/rarc.js";
import { ObjectPicture } from "./level/Catalogue";
import { About } from "./models/About";
import { useCollision } from "@/app/collision";
import { Collisions } from "./models/Collisions";
import { chooseScope, makeUnique } from "./models/Unique";
import { Materials } from "./models/Materials";
import { Animations, Joints, Transport } from "./models/Motion";
import { extOf, NOT_HERE, useModel, type OpenModel } from "./models/state";
import { pictureTarget, replaceTextureWith, Textures } from "./models/Textures";

const memory = { q: "", group: "", tab: "textures", name: null as string | null };
interface Item { name: string; title: string; group: string; mine: boolean; changed: boolean; search: string }
const SMALL = /(Low|Middle|Bloom|Indirect|Anim)$/;

function useList(): Item[] {
  const g = ed.game, files = useJob(() => g.list("ObjectData") as Promise<any[]>, [g, g.modFiles.size, g.spare]).value, version = g.history.version, own = ownModels().join();
  React.useEffect(() => { void readOwnModels(); }, [g, g.modFiles.size]);
  return React.useMemo(() => {
    const known = new Map(databaseObjects(g.id).map((o: any) => [o.name, o.group])), seen = new Set<string>(), mine = new Set(own.toLowerCase().split(",")), out: Item[] = [], add = (name: string) => { if (seen.has(name.toLowerCase())) return; seen.add(name.toLowerCase()); const path = `objectdata/${name}.arc`.toLowerCase(), doc = g.docs.get(path), i = objectInfo(name, g.id); out.push({ name, title: i.title, mine: mine.has(name.toLowerCase()), group: (i as any).own || groupOf("object", name, { known: (known.get(name) as string) || "", sky: isSky(name), planet: ed.library?.isPlanet(name.replace(SMALL, "")) }), changed: g.modFiles.has(path) || !!doc?.dirty, search: `${i.title} ${name}`.toLowerCase() }); };
    for (const f of files || []) if (/\.arc$/i.test(f.path)) add(f.path.replace(/\.arc$/i, "")); for (const d of g.docs.values() as any) if (d?.created && d.files.length && /^ObjectData\//i.test(d.path)) add(d.path.slice(11, -4));
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }, [files, version, ed.databaseReady, own, docsVersion()]);
}
function Picture({ name }: { name: string }) { return <ObjectPicture o={{ kind: "object", name }} className="h-9 w-12 shrink-0" />; }
function List({ now, onPick }: { now: string | null; onPick: (n: string) => void }) {
  const all = useList(), [q, setQ] = React.useState(memory.q), [group, setGroup] = React.useState(memory.group); memory.q = q; memory.group = group;
  const here = React.useMemo(() => { const s = new Set<string>(); if (ed.stage) for (const e of (ed.stage as any).entries?.() || []) s.add(String(modelNameOf(e.row?.name) || "").toLowerCase()); if (ed.viewport?.entries) for (const e of ed.viewport.entries.values()) for (const a of e.assets || []) s.add(a.name.toLowerCase()); return s; }, [ed.stage, ed.workspace]);
  const found = React.useMemo(() => { const words = q.toLowerCase().split(/\s+/).filter(Boolean); return all.filter((o) => (group === "changed" ? o.changed : group === "here" ? here.has(o.name.toLowerCase()) : !group || o.group === group || group === "mine" && o.mine) && (q || !SMALL.test(o.name) || group === "changed") && words.every((w) => o.search.includes(w))); }, [all, q, group, here]);
  usePreviewsAhead(React.useMemo(() => found.map((o) => o.name), [found]));
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 p-2 pb-1"><div className="relative"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a model" className="h-8 pl-8 text-xs" aria-label="Find a model" /></div>
        <SelectBox value={group} onChange={(e) => setGroup(e.target.value)} className="h-7 w-full" aria-label="Category"><option value="">Everything</option>{here.size > 0 && <option value="here">In the open galaxy</option>}{!ed.filesOnly && <option value="changed">Changed by this mod</option>}{groupsNow().filter(([id]) => id && all.some((o) => o.group === id || id === "mine" && o.mine)).map(([id, l]) => <option key={id} value={id}>{l}</option>)}</SelectBox></div>
      <VirtualRows items={found} rowHeight={46} resetKey={`${q}|${group}`} show={found.findIndex((o) => o.name === now)} row={(o) => <button key={o.name} type="button" data-model={o.name} onClick={() => onPick(o.name)} className={cn("flex h-[46px] w-full cursor-pointer items-center gap-2 rounded px-1.5 text-left hover:bg-accent", now === o.name && "bg-accent")}><Picture name={o.name} /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{o.title}{o.changed && <span className="ml-1.5 text-[10px] text-sky-300">changed</span>}</span><span className="block truncate font-mono text-[10.5px] text-muted-foreground">{o.name}</span></span></button>} />
      <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{found.length} {found.length === 1 ? "model" : "models"}</div>
    </div>
  );
}

async function exportModel(m: OpenModel, animated: boolean) {
  const path = await api.saveFile(`${m.name}.glb`, [{ name: "3D model (glTF)", extensions: ["glb"] }], "Save the 3D model"); if (!path) return;
  try { const list = animated ? m.asset.files.filter((f: any) => extOf(f.path) === "bck").map((f: any) => ({ name: f.path.split("/").pop().replace(/\.\w+$/, ""), data: f.data })) : []; await disk.write(path, await exportGLB(m.asset, { animations: list })); toast.success("Model saved", { description: animated && list.length ? `With ${list.length} ${list.length === 1 ? "animation" : "animations"}` : undefined, action: { label: "Show", onClick: () => void api.reveal(path) } }); } catch (e) { ed.fail("The model could not be saved", e); }
}
async function replaceRaw(m: OpenModel) {
  if (!needMod()) return; const p = await api.openFile([{ name: "Models of the game", extensions: ["bmd", "bdl"] }], "Choose the new model"); if (!p) return;
  try { const data = await disk.read(p); if (!isJ3D(data)) throw new Error("This is not a BMD or BDL model"); const now = parseJ3D(data), was = parseJ3D(m.doc.file(m.path).data), bdl = data[5] === 0x64, name = m.path.replace(/\.\w+$/, bdl ? ".bdl" : ".bmd");
    if (m.models.length === 1) {
      // The model of an object: what the code of the game looks for has to be there too, also when it is far away.
      const to = await chooseScope(m.name, ed.modelFrom.filter((e) => (modelNameOf(e.row.name) || e.row.name) === m.name)); if (!to) return; const names = (l: any[]) => l.map((x) => x.name).join("|"), has = new Set(now.materials.map((x: any) => x.name));
      replaceModel(ed.game, await ed.game.archive(`ObjectData/${to}.arc`), to, data, null, undefined, { ...(await aroundModel(ed.game, to)), same: names(now.joints) === names(was.joints), looks: was.materials.every((x: any) => has.has(x.name)) } as any); if (to !== m.name) { ed.modelKeep = true; ed.openModel(to, ed.modelFrom); }
    } else m.changeFile(`New model for ${m.name}`, (d) => { if (name.toLowerCase() !== m.path.toLowerCase()) d.removeFile(m.path); d.setFile(name, data); });
    toast.success("Model changed"); } catch (e) { ed.fail("This model could not be used", e); }
}
async function restore(m: OpenModel) {
  if (!(await dialogs.confirm({ title: `Put the game's own ${m.name} back?`, description: "Everything you changed in it is undone: model, textures, animations and collision. You can still undo this.", confirmLabel: "Put it back" }))) return;
  try { const raw = await ed.game.readOriginal(`ObjectData/${m.name}.arc`), all = [{ doc: m.doc, files: parseRARC(raw).files }];
    // The models for far away were changed with it.
    for (const f of (await aroundModel(ed.game, m.name)).far) if (f.doc.dirty || ed.game.modFiles.has(f.doc.path.toLowerCase())) { const files = await ed.game.originalFiles(f.doc.path); if (files) all.push({ doc: f.doc, files }); }
    ed.edit(`Original ${m.name}`, all.map((x) => x.doc), () => { for (const { doc: d, files } of all) { d.arc.files = files.map((f: any) => ({ ...f })); d.tables.clear(); d.texts.clear(); } }); } catch (e) { ed.fail("The original could not be read", e); }
}
const TABS = [["textures", "Textures", ImageIcon, "text-sky-300"], ["collision", "Collision", BrickWall, "text-orange-300"], ["materials", "Materials", Palette, "text-pink-300"], ["animations", "Animations", Film, "text-amber-300"], ["joints", "Joints", BoneIcon, "text-emerald-300"], ["about", "Whole", Info, "text-violet-300"]] as const;

export function ModelsView() {
  useEditor(); const { box, view } = useModelView(), [name, setName] = React.useState<string | null>(null), [tab, setTab] = React.useState(memory.tab), [texture, setTexture] = React.useState(0), [material, setMaterial] = React.useState(0), [joint, setJoint] = React.useState(0), [frame, setFrame] = React.useState(0), [show, setShow] = React.useState("model"), [mario, setMario] = React.useState(false); memory.tab = tab;
  const choose = (n: string | null, keep = false) => { setName(n); memory.name = n; if (!keep) { setTexture(0); setMaterial(0); setJoint(0); } };
  React.useEffect(() => { const t = ed.modelTarget; if (t) { ed.modelTarget = null; choose(modelNameOf(t) || t, ed.modelKeep); ed.modelKeep = false; } else if (!name) choose(memory.name || (ed.game.id === "smg2" ? "Kuribo" : "Kuribo")); }, [ed.modelTarget, ed.game]);
  const { model: m, error } = useModel(name, view), ready = m?.asset, title = name ? objectInfo(name, ed.game.id).title : "", canRestore = !!m && ed.game.modFiles.has(`objectdata/${m.name}.arc`.toLowerCase()) || !!m?.doc.dirty;
  useActivityNote(name ? `Looking at the model of ${title}` : null);
  const { by } = useCollision(); React.useEffect(() => { view?.setShow(show); }, [view, show, ready, by]);
  // In its tab the collision is seen over the model.
  const was = React.useRef(""); React.useEffect(() => { if (tab === "collision") setShow("both"); else if (was.current === "collision") setShow("model"); was.current = tab; }, [tab]);
  React.useEffect(() => { if (!view) return; let off = false; void (async () => { const list = mario ? await ed.library.copies("Mario") : []; if (off) list.forEach((a: any) => a.dispose()); else if (list.length || view.friends.length) view.setFriends(list); })(); return () => { off = true; }; }, [view, mario, name]);
  // A click on the model (not a drag) chooses what is under the pointer.
  React.useEffect(() => {
    if (!view || !ready) return; const c = view.canvas as HTMLCanvasElement; let down: [number, number] | null = null; const press = (e: PointerEvent) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; }, release = (e: PointerEvent) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return; const hit = view.pick(e.clientX, e.clientY); if (!hit?.draw) return; const i = ready.model.materials.indexOf(hit.draw.mat); setMaterial(i); view.blink((d: any) => d.mat === hit.draw.mat); const t = hit.draw.mat.texNo.find((n: any) => n != null && ready.model.textures[n]); if (memory.tab === "textures" && t != null) setTexture(t); else if (!["textures", "collision"].includes(memory.tab)) setTab("materials"); };
    c.addEventListener("pointerdown", press); c.addEventListener("pointerup", release); return () => { c.removeEventListener("pointerdown", press); c.removeEventListener("pointerup", release); };
  }, [view, ready]);
  React.useEffect(() => { const key = (e: KeyboardEvent) => { if (e.code !== "Space" || !view || (e.target as HTMLElement).closest("input,textarea,button,select,[role=slider],[role=dialog]")) return; e.preventDefault(); view.setPlaying(!view.playing); }; window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key); }, [view]);
  React.useEffect(() => { pictureTarget.models = m && ready ? (image) => void replaceTextureWith(m, Math.min(texture, ready.model.textures.length - 1), image) : null; return () => { pictureTarget.models = null; }; });
  const picture = async () => { const c = view.picture(), blob = await new Promise<Blob>((r) => c.toBlob((b: Blob) => r(b), "image/png")), p = await api.saveFile(`${name}.png`, [{ name: "PNG picture", extensions: ["png"] }], "Save the picture"); if (p) { await disk.write(p, new Uint8Array(await blob.arrayBuffer())); toast.success("Picture saved"); } };
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="models">
      <ResizablePanel defaultSize={18} minSize={13} maxSize={34}><List now={name} onPick={(n) => { ed.modelFrom = []; choose(n); }} /></ResizablePanel>
      <ResizableHandle />
      <ResizablePanel>
        <div className="flex h-full flex-col">
          <PanelHead icon={Boxes} title={title} type={name && name !== title ? <span className="font-mono text-[11px]">{name}</span> : undefined}>
            {m && m.models.length > 1 && <SelectBox value={m.path} onChange={(e) => m.setPath(e.target.value)} className="h-7 w-44" aria-label="Model in this archive">{m.models.map((p) => <option key={p} value={p}>{p}</option>)}</SelectBox>}
            <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!ready} data-export-model><FileDown />Save as…<ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => m && void exportModel(m, true)}>3D file for Blender (.glb), with animations</DropdownMenuItem><DropdownMenuItem onSelect={() => m && void exportModel(m, false)}>3D file for Blender (.glb), only the model</DropdownMenuItem><DropdownMenuItem onSelect={() => m && void (async () => { const f = m.doc.file(m.path), p = await api.saveFile(m.path, [{ name: "Model of the game", extensions: [extOf(m.path)] }], "Save the model"); if (p) { await disk.write(p, f.data); toast.success("Model saved"); } })()}>File of the game (.{m?.path ? extOf(m.path) : "bdl"})</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
            <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!m} data-replace-model><FileUp />Replace<ChevronDown className="!size-3 opacity-60" /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem disabled={!m?.path} onSelect={() => { if (m && needMod()) void dialogs.open("importModel", { replace: m.name }); }}>With my 3D model (.glb, .obj, .fbx)…</DropdownMenuItem><DropdownMenuItem disabled={!m?.path} onSelect={() => m && void replaceRaw(m)}>With a file of the game (.bdl, .bmd)…</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => m && void makeUnique(m.name, ed.modelFrom)}><Copy />Copy as a new object…</DropdownMenuItem><DropdownMenuItem disabled={!canRestore || !!m?.doc.created} onSelect={() => m && void restore(m)}><Undo2 />Back to the original</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          </PanelHead>
          <div className="relative min-h-0 flex-1 bg-[#1d1f23]" data-model-stage={ready ? m!.name : ""}>
            <div ref={box} className={cn("absolute inset-0 cursor-grab active:cursor-grabbing", m && !m.models.length && "invisible")} />
            {ready && <div className="absolute inset-x-2 top-2 flex items-center gap-1">
              {ready.kclFile && <SelectBox value={show} onChange={(e) => setShow(e.target.value)} className="h-7 w-40 border-0 bg-black/45 text-white/90" aria-label="Shown"><option value="model">Model</option><option value="both">Model and collision</option><option value="collision">Collision</option></SelectBox>}<span className="flex-1" />
              <StageButton label="Mario beside it" text="Shows how big it is." on={mario} onClick={() => setMario(!mario)}><PersonStanding /></StageButton><StageButton label="Save a picture" onClick={() => void picture()}><Camera /></StageButton><StageButton label="Whole model in view" text="Drag to turn it, use the wheel to zoom, drag with the right button to move it. Click a part to find its material and texture." onClick={() => { view.touched = false; view.frame(false); }}><RotateCcw /></StageButton>
            </div>}
            {error && <div className="absolute inset-0"><Empty icon={BoxSelect} title="This model could not be opened" text={error}>{error === NOT_HERE && <Button size="sm" variant="outline" title="An ObjectData folder that missing models are read from" onClick={() => void ed.setObjectData()}><FolderOpen />Folder for missing models…</Button>}</Empty></div>}
            {m && !m.models.length && <div className="absolute inset-0">{m.doc.files.some((f: any) => /\.kcl$/i.test(f.path)) ? <Empty icon={BrickWall} title="Only a collision in here" text="It is not seen in the game: it stops what touches it."><Button size="sm" variant="outline" data-collision-start onClick={() => ed.openCollision(m.name, ed.modelFrom)}><BrickWall />Open the collision editor…</Button></Empty> : <Empty icon={BoxSelect} title="No model in here" text="This archive only holds data, such as tables or animations of another model."><Button size="sm" variant="outline" onClick={() => ed.openFiles(`ObjectData/${m.name}.arc`)}>Open in Files</Button></Empty>}</div>}
          </div>
          {ready && <Transport m={m!} joint={tab === "joints" ? joint : -1} onFrame={setFrame} />}
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={24} minSize={18} maxSize={40}>
        <div className="flex h-full flex-col">
          <Tabs value={tab} onValueChange={setTab} className="m-2 mb-1.5 shrink-0"><TabsList className="grid h-auto w-full grid-cols-6">{TABS.map(([id, label, Icon, color]) => <TabsTrigger key={id} value={id} data-model-tab={id} className="min-w-0 flex-col gap-0.5 px-0.5 py-1 text-[10.5px]"><Icon className={cn("size-4", color)} />{label}</TabsTrigger>)}</TabsList></Tabs>
          <div className="min-h-0 flex-1 border-t">{!ready ? <p className="m-0 p-4 text-xs text-muted-foreground">{error || m && !m.models.length ? "" : "Reading the model…"}</p> : tab === "textures" ? <Textures m={m!} chosen={texture} onChoose={setTexture} /> : tab === "collision" ? <Collisions m={m!} onChoose={(i) => { setMaterial(i); view.blink((d: any) => d.mat === ready.model.materials[i]); }} /> : tab === "materials" ? <Materials m={m!} chosen={material} onChoose={setMaterial} onTexture={(i) => { setTexture(i); setTab("textures"); }} /> : tab === "animations" ? <Animations m={m!} /> : tab === "joints" ? <Joints m={m!} chosen={Math.min(joint, ready.model.joints.length - 1)} onChoose={setJoint} frame={frame} /> : <About m={m!} />}</div>
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

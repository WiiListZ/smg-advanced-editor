// Every file of the disc: the folders on the left, what an archive holds in the middle, and what the
// chosen file is on the right, with the ways to change it.
import * as React from "react";
import { Archive as ArchiveIcon, AudioLines, BrickWall, Box, Camera, ChevronDown, ChevronRight, Code2, Download, File as FileIcon, FilePlus2, Film, Folder, FolderOpen, Image as ImageIcon, ImageDown, ImageUp, Languages, LayoutTemplate, MoreHorizontal, Music, Pause, Pencil, Play, Replace, RotateCcw, Search, Sparkles, Table2, Trash2, Type, Waypoints, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { Empty, sizeText, useJob } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { dialogs } from "@/app/dialogs-store";
import { openGalaxy } from "@/app/windows";
import { openCameraFile } from "@/app/canm-list";
import { needMod, toCanvas } from "@/app/media";
import { player, usePlayer } from "@/app/player";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { VirtualRows } from "@/app/virtual-rows";
import { api, disk } from "../../js/api.js";
import { DISC_FOLDERS, kindOfFile } from "../../js/data/file-kinds.js";
import { factsOf, hexLines, picturesOf, plainOf, sameKind, withPicture } from "../../js/core/inside.js";
import { zoneTitle } from "../../js/core/names.js";
import { LooseFile, looksLikeArchive } from "../../js/core/game.js";
import { pixelsOf } from "../../js/editor/model-import.js";
import { parseRARC } from "../../js/formats/rarc.js";
import { Movie } from "./files/Movie";
import { checker, PICTURES } from "./models/Textures";
import { editPictureFile } from "./files/PictureFile";

const ICON: Record<string, LucideIcon> = { model: Box, materials: Box, bones: Film, look: Film, swap: Film, colour: Film, shown: Film, layoutAnim: Film, collision: BrickWall, surfaces: BrickWall, table: Table2, text: Languages, flow: Waypoints, picture: ImageIcon, layout: LayoutTemplate, font: Type, camera: Camera, music: Music, samples: AudioLines, sound: AudioLines, sequence: Music, chords: Music, movie: Film, particles: Sparkles, code: Code2, archive: ArchiveIcon };
const iconOf = (path: string) => ICON[kindOfFile(path).id] || FileIcon, base = (p: string) => p.split("/").pop()!, parent = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
const ANY = [{ name: "Any file", extensions: ["*"] }];
/** What a file is about, when its name alone does not say it. */
function about(path: string) {
  const n = base(path).replace(/\.arc$/i, ""); if (/^(ObjectData|MapPartsData)\//i.test(path)) { const t = ed.objectTitle(n); return t !== n ? t : ""; }
  const z = path.match(/^StageData\/(?:([^/]+)\/)?/i), name = z && (z[1] || n); return name && /(Galaxy|Zone)$/i.test(name) ? (/Galaxy$/i.test(name) ? ed.galaxyTitle(name) : zoneTitle(name)) : "";
}
async function saveCopy(name: string, data: Uint8Array) { const p = await api.saveFile(name, ANY, "Save a copy"); if (p) { await disk.write(p, data); toast.success(`${name} saved`); } }
async function pick(title: string) { const p = await api.openFile(ANY, title); if (!p) return null; const data = await disk.read(p); return data ? { name: base(p.replaceAll("\\", "/")), data: data as Uint8Array } : null; }
const fits = async (old: Uint8Array, now: Uint8Array, name: string) => sameKind(old, now) || dialogs.confirm({ title: "This looks like another kind of file", description: `The game expects in ${name} the same kind of file that is there now. Another kind usually makes it stop.`, confirmLabel: "Use it anyway", destructive: true });

// ---- The folders of the disc -------------------------------------------------------------------
// to: its place on the disc, for a file opened by itself: path is then where it is shown.
type Line = { path: string; to: string; name: string; dir: boolean; depth: number; size: number; mod: boolean; open?: boolean };
const memory = { open: new Set<string>(), path: null as string | null, inner: null as string | null, own: false, game: null as any };

function DiscTree({ files, now, onChoose }: { files: any[]; now: string | null; onChoose: (p: string) => void }) {
  const alone = ed.filesOnly, tops = alone ? [...new Set(files.filter((f) => f.path.includes("/")).map((f) => f.path.split("/")[0].toLowerCase()))] : []; // an opened folder is open
  React.useEffect(() => { if (tops.length) setOpen((s) => { const n = new Set([...s, ...tops]); memory.open = n; return n; }); }, [tops.join("|")]);
  const [q, setQ] = React.useState(""), [open, setOpen] = React.useState(memory.open), [own, setOwn] = React.useState(memory.own), text = q.trim().toLowerCase();
  React.useEffect(() => { if (!now) return; setOpen((s) => { const n = new Set(s); for (let p = parent(now); p; p = parent(p)) n.add(p.toLowerCase()); memory.open = n; return n; }); }, [now]);
  const toggle = (p: string) => setOpen((s) => { const n = new Set(s), k = p.toLowerCase(); if (n.has(k)) n.delete(k); else n.add(k); memory.open = n; return n; });
  const lines = React.useMemo<Line[]>(() => {
    const words = text.split(/\s+/).filter(Boolean), out: Line[] = [], shown = files.filter((f) => !f.dir && (!own || f.mod) && (!words.length || words.every((w) => f.path.toLowerCase().includes(w) || about(f.to || f.path).toLowerCase().includes(w))));
    if (words.length) return shown.slice(0, 3000).map((f) => ({ path: f.path, to: f.to || f.path, name: base(f.path), dir: false, depth: 0, size: f.size, mod: f.mod }));
    const kids = new Map<string, { dirs: Map<string, string>; files: any[] }>(), at = (p: string) => { const k = p.toLowerCase(); if (!kids.has(k)) { kids.set(k, { dirs: new Map(), files: [] }); if (p) at(parent(p)).dirs.set(k, p); } return kids.get(k)!; };
    at(""); for (const f of shown) at(parent(f.path)).files.push(f);
    const walk = (p: string, depth: number) => { const n = kids.get(p.toLowerCase())!; for (const d of [...n.dirs.values()].sort((a, b) => a.localeCompare(b, "en", { numeric: true }))) { const on = open.has(d.toLowerCase()) || own; out.push({ path: d, to: d, name: base(d), dir: true, depth, size: 0, mod: false, open: on }); if (on) walk(d, depth + 1); } for (const f of n.files) out.push({ path: f.path, to: f.to || f.path, name: base(f.path), dir: false, depth, size: f.size, mod: f.mod }); };
    walk("", 0); return out;
  }, [files, text, open, own, ed.names]);
  const add = async () => {
    if (!(await ed.ensureMod())) return; const f = await pick("Choose a file to add to the disc"); if (!f) return; const folder = now ? parent(now) : "ObjectData";
    const v = await dialogs.form({ title: "Add a file to the disc", description: "The game only opens files it knows the name of, or that a table or an object names.", fields: [{ key: "folder", label: "Folder", type: "text", value: folder }, { key: "name", label: "Name", type: "text", value: f.name }], confirmLabel: "Add" }); if (!v) return;
    const path = `${v.folder.trim().replaceAll("\\", "/").replace(/^\/+|\/+$/g, "")}/${v.name.trim()}`.replace(/^\//, ""); if (!v.name.trim() || /[<>:"|?*]/.test(path) || path.split("/").includes("..")) { toast.error("This name cannot be used"); return; }
    if (await ed.game.exists(path)) { toast.error("There is already a file with this name", { description: "Choose it and use Replace." }); return; }
    await ed.game.put(path, f.data); ed.notify(); onChoose(path); toast.success(`${v.name} is on the disc now`);
  };
  return (
    <aside className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b p-2">
        <div className="flex gap-1.5"><div className="relative min-w-0 flex-1"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a file" aria-label="Find a file" className="h-8 pl-8 text-xs" /></div>{!alone && <Button size="icon" variant="outline" className="size-8 shrink-0" title="Add a file to the disc…" aria-label="Add a file to the disc" onClick={() => void add()}><FilePlus2 /></Button>}</div>
        {ed.mod && !alone && <label className="flex cursor-pointer items-center gap-2 px-0.5 text-xs text-muted-foreground"><Switch checked={own} onCheckedChange={(v) => { memory.own = v; setOwn(v); }} data-only-mod />Only what the mod changes</label>}
      </div>
      {!lines.length && <p className="m-0 p-4 text-xs text-muted-foreground">{own && !text ? "The mod changes no files yet." : "No file with this name."}</p>}
      <VirtualRows items={lines} rowHeight={26} resetKey={text} show={text ? -1 : lines.findIndex((l) => l.path === now)} showKey={now} row={(l) => {
        const I = l.dir ? (l.open ? FolderOpen : Folder) : iconOf(l.path), note = alone && l.dir ? "" : l.dir ? (l.depth === 0 ? (DISC_FOLDERS as any)[l.name.toLowerCase()]?.[0] : /^StageData$/i.test(parent(l.path)) ? about(`${l.path}/x.arc`) : "") : about(l.to);
        return (
          <button key={l.path} type="button" data-disc-file={l.dir ? undefined : l.path} data-disc-folder={l.dir ? l.path : undefined} title={`${l.path}${l.dir ? "" : ` · ${sizeText(l.size)}`}`} onClick={() => (l.dir ? toggle(l.path) : onChoose(l.path))} style={{ paddingLeft: 6 + l.depth * 13 + (l.dir || !l.depth ? 0 : 18) }} className={cn("flex h-[26px] w-full cursor-pointer items-center gap-1.5 rounded pr-2 text-left text-xs hover:bg-accent/70", l.path === now && "bg-accent")}>
            {l.dir ? l.open ? <ChevronDown className="size-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3 shrink-0 text-muted-foreground" /> : null}<I className={cn("size-3.5 shrink-0", l.dir ? "text-amber-200/80" : "text-muted-foreground")} />
            <span className="shrink-0 truncate">{l.name}</span><span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">{note}</span>{l.mod && !alone && <span title="Changed by you" className="size-1.5 shrink-0 rounded-full bg-sky-400" />}
          </button>);
      }} />
    </aside>
  );
}

// ---- One file ------------------------------------------------------------------------------------
/** Where a file is edited with something better than this section. */
function editorOf(path: string, inner: string | null): [string, () => void] | null {
  const kind = kindOfFile(inner || path).id, name = base(path).replace(/\.arc$/i, ""), model = /^ObjectData\//i.test(path);
  if (kind === "picture") return ["Edit the picture", () => editPictureFile(path, inner)];
  if (inner) {
    if (kind === "layout") return ["Open in Screens and HUD", () => ed.openScreen(path, inner)]; if (kind === "layoutAnim") return ["Open in Screens and HUD", () => ed.openScreen(path, inner)];
    if (kind === "table") return ["Open in Tables", () => ed.openTable(path, inner)]; if (kind === "camera") return ["Open in the camera editor", () => void openCameraFile(path, inner)];
    if (kind === "surfaces" || kind === "collision" || ["model", "bones", "look", "swap", "colour", "shown"].includes(kind)) return model && inner ? ["Open in Models", () => ed.openModel(name)] : null;
    if (kind === "text" || kind === "flow") return ["Open in Dialogue", () => ed.openText(path)];
  }
  if (kind === "music" || kind === "samples" || /^AudioRes\//i.test(path)) return ["Open in Audio", () => ed.openAudio(path)];
  if (!inner && model) return ["Open in Models", () => ed.openModel(name)];
  const stage = path.match(/^StageData\/(?:([^/]+)\/)?([^/]+)\.arc$/i), scene = stage && (stage[1] || stage[2]); if (scene && [...ed.stages.galaxies, ...ed.stages.zones].some((s: any) => s.name === scene)) return ["Open in the galaxy editor", () => void openGalaxy(scene)];
  const screen = !inner && ed.game.docs.get(path.toLowerCase())?.files?.find((f: any) => /\.brlyt$/i.test(f.path)); if (screen) return ["Open in Screens and HUD", () => ed.openScreen(path)];
  if (/MessageData\//i.test(path)) return ["Open in Dialogue", () => ed.openText(path)];
  return null;
}
function Pictures({ path, data, onReplace }: { path: string; data: Uint8Array; onReplace: ((i: number, c: ImageBitmap) => void) | null }) {
  const list = React.useMemo(() => { try { return picturesOf(path, data).map((p: any) => ({ ...p, url: toCanvas(p.rgba, p.width, p.height).toDataURL() })); } catch { return []; } }, [data]); if (!list.length) return null;
  const save = async (p: any) => { const to = await api.saveFile(`${p.name.replace(/\.[^.]+$/, "")}.png`, [{ name: "PNG picture", extensions: ["png"] }], "Save the picture"); if (!to) return; const b = await new Promise<Blob | null>((r) => toCanvas(p.rgba, p.width, p.height).toBlob(r, "image/png")); if (b) { await disk.write(to, new Uint8Array(await b.arrayBuffer())); toast.success("Picture saved"); } };
  const replace = async (i: number) => { const p = await api.openFile(PICTURES, "Choose a picture"); if (!p) return; try { onReplace!(i, await createImageBitmap(new Blob([await disk.read(p)]))); } catch (e) { ed.fail("This picture could not be opened", e); } };
  return <div className="flex flex-col gap-3">{list.map((p: any, i: number) => (
    <figure key={i} className="m-0 flex flex-col gap-1.5" data-picture={i}><span className="flex max-h-64 items-center justify-center overflow-hidden rounded border" style={checker}><img src={p.url} alt="" draggable={false} className="max-h-64 max-w-full object-contain" style={{ width: Math.max(p.width, p.height) < 96 ? p.width * 2 : undefined, imageRendering: Math.max(p.width, p.height) < 96 ? "pixelated" : undefined }} /></span>
      <figcaption className="flex items-center gap-1 text-[11px] text-muted-foreground"><span className="min-w-0 flex-1 truncate">{p.name} · {p.width} × {p.height} · {p.format}</span><Button size="icon" variant="ghost" className="size-6" title="Save as PNG…" aria-label="Save as PNG" onClick={() => void save(p)}><ImageDown /></Button>{onReplace && p.canReplace && <Button size="icon" variant="ghost" className="size-6" title="Use another picture…" aria-label="Use another picture" data-replace-picture={i} onClick={() => void replace(i)}><ImageUp /></Button>}</figcaption></figure>))}</div>;
}
function Detail({ path, inner, data, actions, file }: { path: string; inner: string | null; data: Uint8Array; actions: React.ReactNode; file?: any }) {
  usePlayer(); const name = inner || path, kind = kindOfFile(name), I = iconOf(name), go = editorOf(path, inner), facts = React.useMemo(() => factsOf(name, data), [data, name]), text = React.useMemo(() => (["plain", "fur", "version", "other", "camera"].includes(kind.id) || /\.(txt|csv|ini)$/i.test(name) ? plainOf(data) : null), [data]);
  const [raw, setRaw] = React.useState(false), known = !["other", "version"].includes(kind.id), id = `file:${path}`, playing = player.playing && player.id === id;
  return (
    <div className="flex h-full min-h-0 flex-col" data-file-detail={name}>
      <div className="flex shrink-0 flex-col gap-2 border-b p-3">
        <div className="flex items-start gap-2"><I className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div className="min-w-0 flex-1"><div className="break-all text-[13px] font-semibold leading-snug">{base(name)}</div><div className="text-[11.5px] text-muted-foreground">{kind.label} · {sizeText(data.length)}</div></div></div>
        <p className="m-0 text-[11.5px] leading-relaxed text-muted-foreground">{kind.text}</p>
        <div className="flex flex-wrap gap-1.5">{go && <Button size="sm" className="h-7 text-xs" data-open-editor onClick={go[1]}><FolderOpen />{go[0]}</Button>}{kind.id === "music" && <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => { if (player.id === id) player.toggle(); else { player.openAST(id, base(path), data); player.play(); } }}>{playing ? <Pause /> : <Play />}{playing ? "Stop" : "Listen"}</Button>}{actions}</div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 text-xs">
        {facts.length > 0 && <dl className="m-0 grid grid-cols-[92px_1fr] gap-x-3 gap-y-1.5">{facts.map(([a, b], i) => <React.Fragment key={i}><dt className="truncate text-muted-foreground" title={a}>{a}</dt><dd className="m-0 min-w-0 break-words">{b}</dd></React.Fragment>)}</dl>}
        <Pictures path={name} data={data} onReplace={inner ? (i, image) => { const p = picturesOf(name, data)[i], a = ed.game.docs.get(path.toLowerCase()); if (!a || !p) return; try { const next = withPicture(name, data, i, pixelsOf(image, p.width, p.height)); ed.edit(`New picture in ${base(name)}`, [a], () => a.setFile(inner, next)); toast.success("Picture changed", { description: `Drawn at ${p.width} × ${p.height}, the size of the old one.` }); } catch (e) { ed.fail("The picture was not changed", e); } } : null} />
        {kind.id === "movie" && file && <Movie path={path} file={file} />}
        {text !== null && <pre data-allow-menu className="m-0 max-h-[60vh] select-text overflow-auto whitespace-pre-wrap break-words rounded border bg-[#131418] p-2 font-mono text-[11px] leading-relaxed">{text.slice(0, 20000)}</pre>}
        {(known || text !== null) && !raw ? <button type="button" className="cursor-pointer self-start text-[11px] text-muted-foreground hover:text-foreground hover:underline" onClick={() => setRaw(true)}>Show the bytes</button> : <pre data-allow-menu className="m-0 select-text overflow-x-auto rounded border bg-[#131418] p-2 font-mono text-[10px] leading-[1.5]">{hexLines(data).join("\n")}{data.length > 4096 ? `\n… ${sizeText(data.length - 4096)} more` : ""}</pre>}
      </div>
    </div>
  );
}

// ---- An archive ----------------------------------------------------------------------------------
function Contents({ doc, inner, onChoose }: { doc: any; inner: string | null; onChoose: (p: string | null) => void }) {
  const [q, setQ] = React.useState(""), [over, setOver] = React.useState(false), text = q.trim().toLowerCase(), path = doc.path as string;
  const rows = React.useMemo(() => { const list = doc.files.filter((f: any) => !text || f.path.toLowerCase().includes(text)).map((f: any) => ({ f, folder: parent(f.path) })).sort((a: any, b: any) => a.folder.localeCompare(b.folder) || a.f.path.localeCompare(b.f.path, "en", { numeric: true })), out: any[] = []; let last = ""; for (const r of list) { if (r.folder !== last) { out.push({ folder: r.folder }); last = r.folder; } out.push(r); } return out; }, [doc, doc.revision, doc.files, text, ed.version]);
  const add = async (files: { name: string; data: Uint8Array }[]) => {
    if (!needMod() || !files.length) return; const folder = inner ? parent(inner) : "", at = (n: string) => doc.files.find((f: any) => f.path.toLowerCase() === n.toLowerCase()) || doc.files.find((f: any) => base(f.path).toLowerCase() === base(n).toLowerCase());
    for (const f of files) if (/[^\x20-\x7e]/.test(f.name)) { toast.error(`${f.name} cannot be used`, { description: "Names in an archive are made of plain letters, digits and symbols." }); return; }
    const there = files.filter((f) => at(f.name)); if (there.length && !(await dialogs.confirm({ title: there.length === 1 ? `Replace ${there[0].name}?` : `Replace ${there.length} files?`, description: "The archive already has a file with this name.", confirmLabel: "Replace" }))) return;
    let last = ""; ed.edit(files.length === 1 ? `${there.length ? "Replace" : "Add"} ${files[0].name}` : `Add ${files.length} files`, [doc], () => { for (const f of files) { last = at(f.name)?.path || (folder ? `${folder}/${f.name}` : ed.game.id === "smg1" ? f.name.toLowerCase() : f.name); doc.setFile(last, f.data); } }); onChoose(last);
  };
  // Archives and folders are not put into an archive: they are opened, like anywhere else on the window.
  const toOpen = (e: React.DragEvent) => ed.game.overlay?.apart?.(path) || [...e.dataTransfer.items].some((i) => i.webkitGetAsEntry?.()?.isDirectory) || [...e.dataTransfer.files].some((f) => /\.(arc|xml|zip|7z)$/i.test(f.name));
  const drop = async (e: React.DragEvent) => { if (toOpen(e)) { setOver(false); return; } e.preventDefault(); e.stopPropagation(); setOver(false); const list = await Promise.all([...e.dataTransfer.files].map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))); void add(list); };
  return (
    <section className="flex min-w-0 flex-1 flex-col" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)} onDropCapture={drop}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b px-3"><button type="button" onClick={() => onChoose(null)} title="About this archive" className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"><ArchiveIcon className="size-4 shrink-0 text-muted-foreground" /><span className="truncate text-[13px] font-semibold">{ed.game.overlay?.nameOf?.(path) || base(path)}</span><span className="truncate text-xs text-muted-foreground">{about(path) || (ed.filesOnly ? "" : parent(path))}</span></button>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in this archive" aria-label="Find in this archive" className="h-7 w-44 text-xs" /><Button size="sm" variant="secondary" className="h-7 text-xs" data-add-inside onClick={async () => { if (!needMod()) return; const f = await pick(`Choose a file to put into ${base(path)}`); if (f) await add([f]); }}><FilePlus2 />Add a file…</Button></div>
      <div className="flex h-7 shrink-0 items-center gap-2 border-b px-4 text-[11px] text-muted-foreground"><span className="flex-1">Name</span><span className="w-40">What it is</span><span className="w-20 text-right">Size</span></div>
      {!rows.length && <p className="m-0 p-4 text-xs text-muted-foreground">{text ? "No file with this name." : "The archive is empty."}</p>}
      <VirtualRows items={rows} rowHeight={27} resetKey={`${path}|${text}`} show={rows.findIndex((r: any) => r.f?.path === inner)} className={cn("min-h-0 flex-1 overflow-y-auto p-1", over && "outline-dashed outline-1 -outline-offset-4 outline-sky-400")} row={(r: any) => {
        if (!r.f) return <div key={`d:${r.folder}`} className="flex h-[27px] items-center gap-1.5 px-2 text-[11.5px] text-muted-foreground"><Folder className="size-3.5 text-amber-200/80" />{r.folder}</div>;
        const I = iconOf(r.f.path); return <button key={r.f.path} type="button" data-inner={r.f.path} onClick={() => onChoose(r.f.path)} onDoubleClick={() => editorOf(path, r.f.path)?.[1]()} className={cn("flex h-[27px] w-full cursor-pointer items-center gap-2 rounded px-3 text-left text-xs hover:bg-accent/70", r.f.path === inner && "bg-accent", r.folder && "pl-7")}><I className="size-3.5 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate">{base(r.f.path)}</span><span className="w-40 truncate text-[11px] text-muted-foreground">{kindOfFile(r.f.path).label}</span><span className="w-20 text-right text-[11px] tabular-nums text-muted-foreground">{sizeText(r.f.data.length)}</span></button>;
      }} />
      <div className="flex h-8 shrink-0 items-center border-t px-3 text-[11px] text-muted-foreground">{doc.files.length} {doc.files.length === 1 ? "file" : "files"}. {ed.game.overlay?.apart?.(path) ? "Each is saved as a file of its own." : "Drop files here to add them, or to replace those with the same name."}</div>
    </section>
  );
}

export function FilesView() {
  useEditor(); const game = ed.game; if (memory.game !== game) Object.assign(memory, { game, path: null, inner: null, open: new Set(), own: false });
  const [, again] = React.useReducer((n: number) => n + 1, 0), choose = (path: string | null, inner: string | null = null) => { memory.path = path; memory.inner = inner; again(); };
  React.useEffect(() => { const t = ed.filesTarget; if (!t) return; ed.filesTarget = null; const [p, i] = t.split("|"); choose(p, i || null); });
  const path = memory.path, { value: files } = useJob<any[]>(async () => (ed.filesOnly ? game.overlay.tree : game.list("", true)), [game, game.modFiles.size, game.touched.size, game.overlay?.tree]);
  // A file is opened the way it is edited: its archive, or the file itself.
  const { value: found, busy } = useJob<any>(async () => { if (!path) return null; const open = await game.docs.get(path.toLowerCase()); if (open) return open instanceof LooseFile ? { path, loose: open } : { path, doc: open }; const raw = /\.arc$/i.test(path) ? await game.read(path) : null; if (raw && looksLikeArchive(raw)) { try { const a = await game.archive(path); if (a) return { path, doc: a }; } catch (e) { console.warn(path, e); } } const l = await game.loose(path); return { path, loose: l }; }, [game, path]);
  const file = found?.path === path ? found : null, doc = file?.doc, loose = file?.loose, inner = doc && memory.inner && doc.file(memory.inner) ? doc.file(memory.inner).path : null, { value: size } = useJob<Uint8Array | null>(async () => (doc && !inner ? (doc.dirty ? doc.build() : await game.read(path)) : null), [doc, inner, doc?.revision]);
  useActivityNote("Looking inside the game's files"); const shownAt = path && ed.filesOnly ? files?.find((f) => f.to === path && (!f.inner || f.inner === inner))?.path || files?.find((f) => f.to === path)?.path || null : null;
  const replaceWhole = async () => {
    if (!needMod() || !path) return; const f = await pick(`Choose what replaces ${base(path)}`); if (!f) return;
    if (doc) { let arc: any; try { arc = parseRARC(f.data); } catch { toast.error("This is not an archive the game can read here"); return; } ed.edit(`Replace ${base(path)}`, [doc], () => { doc.arc.files = arc.files; doc.arc.folders = arc.folders; doc.tables.clear(); doc.texts.clear(); }); }
    else if (loose) { if (!(await fits(loose.data, f.data, base(path)))) return; ed.edit(`Replace ${base(path)}`, [loose], () => { loose.data = f.data; }); }
    toast.success(`${base(path)} replaced`, { description: "Save to keep it." });
  };
  const original = async () => {
    if (!path) return; const raw = await game.readOriginal(path); if (!raw) { toast.error("The game has no original of this file"); return; }
    if (doc && inner) { const old = parseRARC(raw).files.find((f: any) => f.path.toLowerCase() === inner.toLowerCase()); if (!old) { toast.error("The original archive does not have this file"); return; } ed.edit(`Original ${base(inner)}`, [doc], () => doc.setFile(inner, old.data)); }
    else if (doc) { const arc = parseRARC(raw); ed.edit(`Original ${base(path)}`, [doc], () => { doc.arc.files = arc.files; doc.arc.folders = arc.folders; doc.tables.clear(); doc.texts.clear(); }); }
    else if (loose) ed.edit(`Original ${base(path)}`, [loose], () => { loose.data = raw; });
    toast.success("Back to the original");
  };
  const more = (items: React.ReactNode) => <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label="More" data-file-more><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{items}</DropdownMenuContent></DropdownMenu>;
  const whole = (data: () => Uint8Array) => <><Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void saveCopy(base(path!), data())}><Download />Save a copy…</Button>{!game.overlay?.apart?.(path) && <Button size="sm" variant="secondary" className="h-7 text-xs" data-replace-whole onClick={() => void replaceWhole()}><Replace />Replace…</Button>}{!ed.filesOnly && more(<DropdownMenuItem disabled={!game.root} onSelect={() => void original()}><RotateCcw />Back to the original</DropdownMenuItem>)}</>;
  const flushed = (d: any) => { d.flush(); return d; }, one = inner ? flushed(doc).file(inner) : null;
  const ofInner = one && <>
    <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void saveCopy(base(inner), one.data)}><Download />Save a copy…</Button>
    <Button size="sm" variant="secondary" className="h-7 text-xs" data-replace-inner onClick={async () => { if (!needMod()) return; const f = await pick(`Choose what replaces ${base(inner)}`); if (!f || !(await fits(one.data, f.data, base(inner)))) return; ed.edit(`Replace ${base(inner)}`, [doc], () => doc.setFile(inner, f.data)); toast.success(`${base(inner)} replaced`, { description: "Save to keep it." }); }}><Replace />Replace…</Button>
    {more(<>
      <DropdownMenuItem onSelect={async () => { if (!needMod()) return; const v = await dialogs.form({ title: "Rename the file", description: "The game looks for files by name: the archive's own files usually have to keep theirs.", fields: [{ key: "name", label: "Name", type: "text", value: base(inner) }], confirmLabel: "Rename" }), n = v?.name.trim(); if (!n || n === base(inner)) return; const to = parent(inner) ? `${parent(inner)}/${n}` : n; if (/[^\x20-\x7e]|[\\/]/.test(n) || (doc.file(to) && to.toLowerCase() !== inner.toLowerCase())) { toast.error("This name cannot be used"); return; } const f = one.data; ed.edit(`Rename ${base(inner)}`, [doc], () => { doc.removeFile(inner); doc.setFile(to, f); }); choose(path, to); }}><Pencil />Rename…</DropdownMenuItem>
      <DropdownMenuItem disabled={!game.root} onSelect={() => void original()}><RotateCcw />Back to the original</DropdownMenuItem>
      <DropdownMenuItem data-remove-inner onSelect={() => { if (!needMod()) return; ed.edit(`Remove ${base(inner)}`, [doc], () => doc.removeFile(inner)); choose(path); toast(`${base(inner)} removed`, { action: { label: "Undo", onClick: () => ed.undo() } }); }}><Trash2 />Remove</DropdownMenuItem>
    </>)}
  </>;
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="files">
      <ResizablePanel defaultSize={20} minSize={12} maxSize={50}><DiscTree files={files || []} now={ed.filesOnly ? shownAt : path} onChoose={(p) => { const t = ed.filesOnly && files?.find((f) => f.path === p); choose(t ? t.to : p, t ? t.inner : null); }} /></ResizablePanel><ResizableHandle />
      <ResizablePanel minSize={35} className="flex">{!path ? <Empty icon={ArchiveIcon} title="Choose a file" text="Most files are archives: open one to see the models, tables, text and sounds packed inside it." />
        : !file ? <Empty title={busy ? "Reading…" : "This file could not be read"} />
        : doc ? <ResizablePanelGroup direction="horizontal" autoSaveId="files-one"><ResizablePanel minSize={30} className="flex"><Contents doc={doc} inner={inner} onChoose={(i) => choose(path, i)} /></ResizablePanel><ResizableHandle /><ResizablePanel defaultSize={28} minSize={17}><aside className="h-full">{one ? <Detail key={`${path}|${inner}`} path={path} inner={inner} data={one.data} actions={ofInner} /> : size ? <Detail key={path} path={path} inner={null} data={size} actions={whole(() => doc.build())} /> : null}</aside></ResizablePanel></ResizablePanelGroup>
        : loose ? <div className="mx-auto w-full max-w-[760px]"><Detail key={path} path={path} inner={null} data={loose.data} file={loose} actions={whole(() => loose.data)} /></div> : <Empty title="This file could not be read" />}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

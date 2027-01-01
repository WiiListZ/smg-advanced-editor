// The parts of a screen as a tree, in the order they are drawn: the lower ones are in front.
import * as React from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, FolderPlus, Image as ImageIcon, ImagePlus, MousePointerClick, Plus, Square, Trash2, Type, AppWindow, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { Hint } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { api, disk } from "../../../js/api.js";
import { buildTPL } from "../../../js/formats/layout-write.js";
import { pictureOf } from "../../../js/editor/game-layout.js";
import * as le from "../../../js/editor/layout-edit.js";
import { codeOf } from "../../../js/editor/layout-languages.js";
import { PICTURES, Pixels } from "../models/Textures";
import { base, languagesAt, stem, type Screen } from "./state";

const ICON: Record<string, LucideIcon> = { pan: Square, pic: ImageIcon, txt: Type, wnd: AppWindow, bnd: MousePointerClick };
export const tplFiles = (s: Screen) => s.doc.files.filter((f: any) => /\.tpl$/i.test(f.path)) as { path: string; data: Uint8Array }[];
/** Where a new part goes: into the group that is chosen, or beside the part that is. */
const parentFor = (s: Screen) => (!s.pane ? s.L.root.name : s.pane.kind === "pan" ? s.pane.name : s.pane.parent?.name || s.L.root.name);
/** Puts a picture of the archive on the screen. */
export function addPicture(s: Screen, path: string) { const p = pictureOf(s.doc.file(path).data), name = s.change(`Add ${stem(path)}`, (L) => le.addPicture(L, parentFor(s), base(path), p.width, p.height, codeOf(ed.language)), undefined, "layout"); if (name) s.select(name); }
/** Brings in a picture from the disk as a new file of the archive, and puts it on the screen. */
export async function addOwnPicture(s: Screen, image?: ImageBitmap | null, called = "Picture") {
  if (!image) { const p = await api.openFile(PICTURES, "Choose a picture"); if (!p) return; called = stem(p.replaceAll("\\", "/")); try { image = await createImageBitmap(new Blob([await disk.read(p)])); } catch (e) { ed.fail("This picture could not be opened", e); return; } }
  const r: any = await dialogs.open("textureImport", { image, texture: { name: "the screen", width: 64, height: 64, format: 5, levels: 1, _rgba: new Uint8Array(64 * 64 * 4) }, free: true, fresh: true }); if (!r) return;
  const list = tplFiles(s), folder = list[0]?.path.includes("/") ? list[0].path.slice(0, list[0].path.lastIndexOf("/") + 1) : "timg/", stemmed = called.replace(/[^A-Za-z0-9_]/g, "").slice(0, 24) || "Picture", small = ed.game.id === "smg1"; let file = `${stemmed}.tpl`; for (let n = 2; list.some((f) => base(f.path).toLowerCase() === file.toLowerCase()); n++) file = `${stemmed}${n}.tpl`; if (small) file = file.toLowerCase();
  let name: string | undefined; ed.game.history.join(() => { ed.edit(`Add ${file}`, [s.doc], () => s.doc.setFile(folder + file, buildTPL(r.rgba, r.width, r.height, r.format))); name = s.change(`Add ${stem(file)}`, (L) => le.addPicture(L, parentFor(s), file, r.width, r.height, codeOf(ed.language)), undefined, "layout"); }); if (name) s.select(name);
}
export async function removePart(s: Screen) {
  const p = s.pane; if (!p?.parent) return; const inside = le.paneList({ root: p }).length - 1;
  if (!(await dialogs.confirm({ title: `Delete ${p.name}?`, description: `${inside ? `It has ${inside} ${inside === 1 ? "part" : "parts"} inside, which go too. ` : ""}The program of the game looks for some parts by name and stops when one is missing. To only take it off the screen, turn off "Shown".`, confirmLabel: "Delete", destructive: true }))) return;
  s.change(`Delete ${p.name}`, (L, list) => le.removePane(L, list, p.name)); s.select(null);
}
export function copyPart(s: Screen) { if (!s.pane?.parent) return; const n = s.pane.name, to = s.change(`Copy ${n}`, (L, list) => le.copyPart(L, list, n)); if (to) s.select(to); }
export function movePart(s: Screen, by: number) { const n = s.selected; if (n && s.pane?.parent) s.change(by > 0 ? `${n} forward` : `${n} backward`, (L) => le.reorder(L, n, by), undefined, "layout"); }

export function Parts({ s }: { s: Screen }) {
  const [q, setQ] = React.useState(""), [drop, setDrop] = React.useState<{ name: string; where: "before" | "in" | "after" } | null>(null), dragged = React.useRef<string | null>(null), text = q.trim().toLowerCase(), list = le.paneList(s.L) as { pane: any; depth: number }[], rows = text ? list.filter(({ pane: p }) => p.name.toLowerCase().includes(text) || p.text?.toLowerCase().includes(text)) : list, chosen = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { chosen.current?.scrollIntoView({ block: "nearest" }); }, [s.selected]);
  const where = (e: React.DragEvent) => { const r = e.currentTarget.getBoundingClientRect(), k = (e.clientY - r.top) / r.height; return k < 0.28 ? "before" as const : k > 0.72 ? "after" as const : "in" as const; };
  const put = (to: any, w: "before" | "in" | "after") => { const n = dragged.current; if (!n || n === to.name) return; const into = w === "in" || !to.parent ? to : to.parent, i = into === to ? undefined : into.children.indexOf(to) + (w === "after" ? 1 : 0); s.change(`Move ${n}`, (L) => le.moveInto(L, n, into.name, i), undefined, "layout"); };
  const fixed = !s.pane?.parent;
  return <>
    <div className="shrink-0 border-b p-2"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a part" aria-label="Find a part" className="h-7 text-xs" /></div>
    <div className="min-h-0 flex-1 overflow-auto p-1" role="tree" aria-label="Parts of the screen">{rows.map(({ pane: p, depth }) => { const I = ICON[p.kind] || Square, on = p.name === s.selected, off = s.hidden.has(p.name), at = drop?.name === p.name ? drop.where : null, lang = languagesAt(p); return (
      <div key={p.name} ref={on ? chosen : undefined} role="treeitem" aria-selected={on} data-part={p.name} draggable={!!p.parent} tabIndex={-1} onClick={() => s.select(p.name)}
        onDragStart={(e) => { dragged.current = p.name; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.name); }} onDragEnd={() => { dragged.current = null; setDrop(null); }} onDragOver={(e) => { if (!dragged.current) return; e.preventDefault(); const w = where(e); if (at !== w) setDrop({ name: p.name, where: w }); }} onDrop={(e) => { if (!dragged.current) return; e.preventDefault(); e.stopPropagation(); put(p, where(e)); setDrop(null); }}
        style={{ paddingLeft: 6 + (text ? 0 : depth * 12) }} title={`${p.name} · ${(le.KIND_TITLE as any)[p.kind]}`} className={cn("group flex h-6 cursor-pointer select-none items-center gap-1.5 rounded pr-1 text-xs hover:bg-accent/70", on && "bg-accent", at === "in" && "outline outline-1 -outline-offset-1 outline-primary", at === "before" && "shadow-[0_-1px_0_0_hsl(var(--primary))]", at === "after" && "shadow-[0_1px_0_0_hsl(var(--primary))]")}>
        <I className="size-3.5 shrink-0 text-muted-foreground" /><span className={cn("min-w-0 flex-auto truncate", (!p.visible || off) && "text-muted-foreground line-through decoration-transparent")}>{p.name}{!p.visible && <span className="ml-1.5 text-[10.5px]">not shown</span>}</span>{lang && <span className="min-w-4 shrink-[9999] truncate text-[10.5px] text-muted-foreground" title={lang} data-part-language>{lang}</span>}
        {p.parent && <button type="button" aria-label={off ? `Show ${p.name} here` : `Hide ${p.name} here`} title={off ? "Show it here again" : "Hide it here, while you work. The game still shows it."} onClick={(e) => { e.stopPropagation(); const n = new Set(s.hidden); if (off) n.delete(p.name); else n.add(p.name); s.setHidden(n); }} className={cn("flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:text-foreground [&_svg]:size-3.5", !off && "opacity-0 group-hover:opacity-100")}>{off ? <EyeOff /> : <Eye />}</button>}
      </div>); })}{!rows.length && <p className="m-0 p-2 text-xs text-muted-foreground">No part with this name.</p>}</div>
    {s.lyt && <div className="flex shrink-0 items-center gap-0.5 border-t p-1.5">
      <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="secondary" className="h-7 text-xs" data-add-part><Plus />Add</Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-h-[60vh] overflow-y-auto">
        <DropdownMenuItem data-own-picture onSelect={() => void addOwnPicture(s).catch((e) => ed.fail("The picture was not added", e))}><ImagePlus />Your picture…</DropdownMenuItem><DropdownMenuItem onSelect={() => { const n = s.change("Add a group", (L) => le.addGroup(L, parentFor(s), codeOf(ed.language)), undefined, "layout"); if (n) s.select(n); }}><FolderPlus />Group</DropdownMenuItem>{tplFiles(s).length > 0 && <DropdownMenuSeparator />}
        {tplFiles(s).map((f) => <DropdownMenuItem key={f.path} data-add-picture={base(f.path)} onSelect={() => { try { addPicture(s, f.path); } catch (e) { toast.error("This picture cannot be read"); console.warn(e); } }}><Pixels t={{ ...pictureOf(f.data), _rgba: pictureOf(f.data).rgba }} className="size-6" />{stem(f.path)}</DropdownMenuItem>)}
      </DropdownMenuContent></DropdownMenu><span className="flex-1" />
      <Hint title="Behind" text="It is drawn before the one above it."><Button size="icon-sm" variant="ghost" aria-label="Behind" disabled={fixed} onClick={() => movePart(s, -1)}><ArrowUp /></Button></Hint><Hint title="In front" text="It is drawn over the next one."><Button size="icon-sm" variant="ghost" aria-label="In front" disabled={fixed} onClick={() => movePart(s, 1)}><ArrowDown /></Button></Hint>
      <Hint title="Duplicate" shortcut="Ctrl+D" text="With what is in it and its movements."><Button size="icon-sm" variant="ghost" aria-label="Duplicate the part" disabled={fixed} onClick={() => copyPart(s)}><Copy /></Button></Hint><Hint title="Delete"><Button size="icon-sm" variant="ghost" aria-label="Delete the part" disabled={fixed} onClick={() => void removePart(s)}><Trash2 /></Button></Hint>
    </div>}
  </>;
}

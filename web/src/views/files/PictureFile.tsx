// The pictures of the game that are files of their own (.tpl and .bti), painted in a window: with the
// brushes of the texture editor, or changed for another picture of any size.
import * as React from "react";
import { FileDown, FlipHorizontal2, ImageUp, Image as ImageIcon, Redo2, RotateCcw, Save, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Hint, Row, SectionTitle, useJob } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor } from "@/app/editor";
import { Grip } from "@/app/grip";
import { needMod, toCanvas } from "@/app/media";
import { api, disk } from "../../../js/api.js";
import { parseTPL } from "../../../js/formats/brlyt.js";
import { decodeGX, isIndexed } from "../../../js/formats/gx.js";
import { readBTI, textureRGBA } from "../../../js/formats/j3d.js";
import { setBTI, setTPL } from "../../../js/formats/layout-write.js";
import { encodeOver } from "../../../js/editor/texture-paint.js";
import { BrushOptions, Flat, Tools, Whole } from "../models/Paint";
import { PaintSession, useBrush, usePaintKeys } from "../models/paint-session";
import { FORMATS, formatName, GREY, PICTURES, pictureTarget, Pixels } from "../models/Textures";

const base = (p: string) => p.split("/").pop()!, isPicture = (p: string) => /\.(tpl|bti)$/i.test(p), KINDS = [...FORMATS, ...GREY];
/** An archive, or a file that lies on the disc by itself. */
export async function openDoc(path: string, inner: string | null) { return inner ? ed.game.archive(path) : ed.game.loose(path); }
const dataOf = (doc: any, inner: string | null): Uint8Array | null => (inner ? doc.file(inner)?.data : doc.data) || null;
const put = (doc: any, inner: string | null, data: Uint8Array) => { if (inner) doc.setFile(inner, data); else doc.data = data; };
/** The pictures of a file as textures that can be painted. */
function texturesOf(name: string, data: Uint8Array): any[] {
  if (/\.bti$/i.test(name)) return [{ name: base(name), ...readBTI(data) }];
  return parseTPL(data).map(({ image: t, palette }: any, i: number, all: any[]) => ({ name: all.length > 1 ? `${base(name)} ${i + 1}` : base(name), width: t.width, height: t.height, format: t.format, levels: 1, wrapS: 0, wrapT: 0, data, dataAt: t.dataOffset, ...(palette ? { _rgba: decodeGX(data, t.dataOffset, t.width, t.height, t.format, palette.colors) } : {}) }));
}
const withPicture = (name: string, data: Uint8Array, i: number, p: { rgba: Uint8Array; width: number; height: number; format: number }) => (/\.bti$/i.test(name) ? setBTI(data, p.rgba, p.width, p.height, p.format) : setTPL(data, i, p.rgba, p.width, p.height, p.format));

/** Asks for a picture, its size and its kind, and puts it in the place of one in a file. */
export async function replacePictureFile(doc: any, inner: string | null, name: string, index = 0, image?: ImageBitmap | null) {
  if (!needMod()) return false; if (!image) { const p = await api.openFile(PICTURES, "Choose a picture"); if (!p) return false; try { image = await createImageBitmap(new Blob([await disk.read(p)])); } catch (e) { ed.fail("This picture could not be opened", e); return false; } }
  const t = texturesOf(name, dataOf(doc, inner)!)[index], r: any = await dialogs.open("textureImport", { image, texture: t, free: true }); if (!r) return false;
  try { ed.edit(`New picture in ${base(name)}`, [doc], () => put(doc, inner, withPicture(name, dataOf(doc, inner)!, index, r))); toast.success("Picture changed", { description: "Save to keep it." }); return true; } catch (e) { ed.fail("The picture was not changed", e); return false; }
}
export const editPictureFile = (path: string, inner: string | null, index = 0) => { if (needMod()) void dialogs.open("pictureFile", { path, inner, index }); };

function sessionFor(doc: any, path: string, inner: string | null, index: number, keep: (d: Uint8Array) => void) {
  const name = inner || path, t = texturesOf(name, dataOf(doc, inner)!)[index];
  const m: any = { name, path: "", models: [], view: null, playing: {}, asset: { files: [], draws: [], textures: [{}], model: { textures: [t] }, bvh() { /* nothing to point at */ } },
    readOriginals: async () => { const raw = await ed.game.readOriginal(path); if (!raw) return null; const { parseRARC } = await import("../../../js/formats/rarc.js"), data = inner ? parseRARC(raw).files.find((f: any) => f.path.toLowerCase() === inner.toLowerCase())?.data : raw; return data ? [texturesOf(name, data)[index]] : null; },
    repaint: (label: string, [[, l]]: [number, any][]) => {
      try {
        const now = m.asset.model.textures[0], old = dataOf(doc, inner)!; let data: Uint8Array; if (isIndexed(now.format)) data = withPicture(name, old, index, { rgba: new Uint8Array(l.pixels), width: now.width, height: now.height, format: 5 }); else { data = old.slice(); encodeOver({ ...now, data: old }, l.pixels, l.base, data, l.view); }
        ed.edit(`${label.split(":")[0]}: ${base(name)}`, [doc], () => put(doc, inner, data)); const next = texturesOf(name, data)[index]; l.view.set(textureRGBA(next)); next._rgba = l.view; l.t = next; m.asset.model.textures = [next]; keep(data); return true;
      } catch (e) { ed.fail("The picture could not be changed", e); return false; }
    } };
  return new PaintSession(m);
}
/** A session for the picture; a new one when it is changed by anything but its own strokes. */
function usePicture(doc: any, path: string, inner: string | null, index: number): PaintSession | null {
  const now = React.useRef<{ doc: any; key: string; data: Uint8Array; s: PaintSession } | null>(null), data = doc ? dataOf(doc, inner) : null, key = `${path}|${inner}|${index}`; let k = now.current;
  if (data && (!k || k.doc !== doc || k.key !== key || k.data !== data)) { if (k) k.s.dead = true; const mine: any = { doc, key, data }; mine.s = sessionFor(doc, path, inner, index, (d) => { mine.data = d; }); now.current = k = mine; }
  React.useEffect(() => () => { const s = now.current?.s; if (s) { s.cancel(); s.dead = true; } }, []); return data ? k!.s : null;
}
type One = { inner: string | null; index: number; t: any };

export function PictureFile({ path, inner: first, index: start = 0, close }: { path: string; inner: string | null; index?: number; close: () => void }) {
  useEditor(); useBrush(); const { value: doc } = useJob<any>(() => openDoc(path, first), [path]), [at, setAt] = React.useState<{ inner: string | null; index: number }>({ inner: first, index: start }), { inner, index } = at, name = inner || path, h = ed.game.history;
  const list = React.useMemo<One[]>(() => { if (!doc) return []; const files: (string | null)[] = first ? doc.files.filter((f: any) => isPicture(f.path)).map((f: any) => f.path) : [null]; return files.flatMap((p) => { try { return texturesOf(p || path, dataOf(doc, p)!).map((t, i) => ({ inner: p, index: i, t })); } catch { return []; } }); }, [doc, doc?.revision, ed.version]);
  const s = usePicture(doc, path, inner, index), t = s?.m.asset.model.textures[0], title = t?.name || base(name); useActivityNote(`Editing the picture ${base(name)}`); usePaintKeys("pictureFile");
  const [, redraw] = React.useReducer((n) => n + 1, 0); React.useEffect(() => { s?.addEventListener("originals", redraw); return () => s?.removeEventListener("originals", redraw); }, [s]);
  React.useEffect(() => { if (!doc) return; pictureTarget.window = (image) => void replacePictureFile(doc, inner, name, index, image); return () => { pictureTarget.window = null; }; }, [doc, name, index]);
  const change = (label: string, p: { rgba: Uint8Array; width: number; height: number; format: number }) => { try { ed.edit(`${label}: ${base(name)}`, [doc], () => put(doc, inner, withPicture(name, dataOf(doc, inner)!, index, p))); } catch (e) { ed.fail("The picture was not changed", e); } };
  const pixels = () => new Uint8Array(s!.layer(0).pixels), flip = () => { const p = pixels(), o = new Uint8Array(p.length), { width: w, height: hh } = t; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) o.set(p.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (y * w + w - 1 - x) * 4); change("Flip", { rgba: o, width: w, height: hh, format: isIndexed(t.format) ? 5 : t.format }); };
  const save = async () => { const to = await api.saveFile(`${title.replace(/\.[^.]+$/, "")}.png`, [{ name: "PNG picture", extensions: ["png"] }], "Save the picture"); if (!to) return; const b = await new Promise<Blob | null>((r) => toCanvas(textureRGBA(t), t.width, t.height).toBlob(r, "image/png")); if (b) { await disk.write(to, new Uint8Array(await b.arrayBuffer())); toast.success("Picture saved"); } };
  const was = s?.originals?.[0], changed = !!was && !!t && (was.width !== t.width || was.height !== t.height || was.format !== t.format || textureRGBA(was).some((x: number, i: number) => x !== textureRGBA(t)[i]));
  return (
    <div className="flex h-full min-h-0 flex-col" data-picture-file={name} data-ready={s ? "" : undefined}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <ImageIcon className="size-4 shrink-0 text-muted-foreground" /><DialogTitle className="truncate text-[13px]">{title}</DialogTitle><span className="truncate text-[11px] text-muted-foreground">{first ? base(path) : ""}</span><span className="flex-1" />
        <Hint title="Undo" shortcut="Ctrl+Z"><Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={!h.undoStack.length} onClick={() => ed.undo()}><Undo2 /></Button></Hint><Hint title="Redo" shortcut="Ctrl+Y"><Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={!h.redoStack.length} onClick={() => ed.redo()}><Redo2 /></Button></Hint>
        <Button size="sm" variant="secondary" disabled={!ed.game.dirty} onClick={() => void ed.save()}><Save />Save</Button><Button size="icon-sm" variant="ghost" aria-label="Close" data-close-picture-file onClick={() => close()}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1">
        {list.length > 1 && <><aside className="w-[196px] shrink-0 overflow-y-auto border-r p-1.5">{list.map((x) => { const on = x.inner === inner && x.index === index; return <button key={`${x.inner}|${x.index}`} type="button" data-one-picture={x.inner} onClick={() => setAt({ inner: x.inner, index: x.index })} className={cn("flex w-full cursor-pointer items-center gap-2 rounded-md p-1.5 text-left hover:bg-accent", on && "bg-accent")}><Pixels t={x.t} className="size-11 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate text-[11.5px]" title={x.t.name}>{x.t.name}</span><span className="block text-[10.5px] text-muted-foreground">{x.t.width} × {x.t.height}</span></span></button>; })}</aside><Grip id="texture-list" min={150} max={38} /></>}
        <div className="flex min-w-0 flex-1 flex-col">
          <Tools format={t?.format} alone />
          <div className="min-h-0 flex-1 p-2">{s && t ? <Flat s={s} index={0} /> : <p className="m-0 py-16 text-center text-xs text-muted-foreground">Reading the picture…</p>}</div>
          <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground"><span>Right button: move the picture</span><span>Wheel: zoom</span><span>Alt + click: take a colour</span><span>[ and ]: brush size</span></div>
        </div>
        <Grip id="texture-side" of="after" min={240} max={38} />
        <aside className="flex w-[290px] shrink-0 flex-col gap-4 overflow-y-auto border-l p-3">{s && t && <>
          <BrushOptions s={s} index={0} alone />
          <div className="border-t pt-3"><SectionTitle>Another picture</SectionTitle><div className="grid grid-cols-2 gap-1.5">
            <Hint title="Picture file" text="Any picture, of any size. It can also be dropped on this window."><Button size="sm" variant="secondary" data-use-file onClick={() => void replacePictureFile(doc, inner, name, index)}><ImageUp />File…</Button></Hint><Hint title="Flip left to right"><Button size="sm" variant="secondary" onClick={flip}><FlipHorizontal2 />Flip</Button></Hint>
            <Button size="sm" variant="secondary" className="col-span-2" onClick={() => void save()}><FileDown />Save as PNG…</Button>
            <Button size="sm" variant="ghost" className="col-span-2 h-7 text-xs" disabled={!changed} onClick={() => change("Original", { rgba: new Uint8Array(textureRGBA(was)), width: was.width, height: was.height, format: isIndexed(was.format) ? 5 : was.format })}><RotateCcw />Put the original picture back</Button>
          </div></div>
          <Whole key={`${name}|${index}`} s={s} index={0} />
          <div className="border-t pt-3"><SectionTitle>How the game keeps it</SectionTitle>
            <Row label="Size"><span className="text-xs tabular-nums">{t.width} × {t.height}</span></Row>
            <Row label="Kind" text={KINDS.find(([f]) => f === t.format)?.[2] || undefined}><SelectBox value={t.format} onChange={(e) => change("Kind", { rgba: pixels(), width: t.width, height: t.height, format: Number(e.target.value) })} className="h-7 w-40" aria-label="Kind of picture">{!KINDS.some(([f]) => f === t.format) && <option value={t.format}>{formatName(t.format)}</option>}{KINDS.map(([f, l]) => <option key={f} value={f}>{l}</option>)}</SelectBox></Row></div>
        </>}</aside>
      </div>
    </div>
  );
}

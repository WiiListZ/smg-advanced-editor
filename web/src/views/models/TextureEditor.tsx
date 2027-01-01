// The texture editor: a large window with the textures of a model, the flat picture and the model in
// 3D side by side. What is painted on one shows on the other at once.
import * as React from "react";
import { Box, Columns2, FileDown, Hand, Image as ImageIcon, ImageUp, Paintbrush, PersonStanding, Redo2, RotateCcw, Save, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogTitle } from "@/components/ui/dialog";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { Hint, Row, SectionTitle } from "@/app/common";
import { useActivityNote } from "@/app/discord-activity";
import { ed, useEditor, type Entry } from "@/app/editor";
import { StageButton, useModelView } from "@/app/model-stage";
import { textureRGBA } from "../../../js/formats/j3d.js";
import { setTexture, setTextureOptions } from "../../../js/formats/j3dedit.js";
import { texturesSize } from "../../../js/formats/gx.js";
import { BrushOptions, Flat, setStamp, Tools, Whole } from "./Paint";
import { useBrush, usePaint, usePaintKeys } from "./paint-session";
import { useModel, type OpenModel } from "./state";
import { FORMATS, formatName, GREY, Pixels, pictureTarget, replaceTextureWith, saveTextures } from "./Textures";

const REPEAT: [number, string][] = [[0, "No, the edge is stretched"], [1, "Yes"], [2, "Yes, mirrored"]];
type Shown = "both" | "flat" | "model"; const memory = { shown: "both" as Shown };
const SHOWN: [Shown, string, any][] = [["flat", "Picture", ImageIcon], ["both", "Both", Columns2], ["model", "Model", Box]];

/** Puts the game's own picture back in one texture. */
function original(m: OpenModel, i: number, from: any) {
  const t = m.asset.model.textures[i], size = texturesSize(from.width, from.height, from.format, from.levels), alike = from.format === t.format && from.width === t.width && from.height === t.height && from.levels === t.levels;
  m.change(`Original ${t.name}`, (d) => { if (!alike) return setTexture(d, i, { rgba: textureRGBA(from), width: from.width, height: from.height, format: from.format }); const out = d.slice(); out.set(from.data.subarray(from.dataAt, from.dataAt + size), t.dataAt); return out; });
}
function Use({ m, i }: { m: OpenModel; i: number }) {
  const t = m.asset.model.textures[i], kinds = t.format <= 3 ? [...GREY, ...FORMATS] : FORMATS, users = m.asset.model.materials.filter((x: any) => x.texNo.some((n: any) => n === i)).map((x: any) => x.name), option = (o: any) => m.change(`Texture ${t.name}`, (d) => setTextureOptions(d, i, o));
  return <div><SectionTitle>How the game uses it</SectionTitle>
    <Row label="Kind of texture" text={kinds.find(([f]) => f === t.format)?.[2]}><SelectBox value={t.format} onChange={(e) => { const format = Number(e.target.value); m.change(`Kind of ${t.name}`, (d) => setTexture(d, i, { rgba: textureRGBA(t), width: t.width, height: t.height, format })); }} className="h-7 w-36" aria-label="Kind of texture">{!kinds.some(([f]) => f === t.format) && <option value={t.format}>{formatName(t.format)}</option>}{kinds.map(([f, l]) => <option key={f} value={f}>{l}</option>)}</SelectBox></Row>
    <Row label="Repeats sideways"><SelectBox value={t.wrapS} onChange={(e) => option({ wrapS: Number(e.target.value) })} className="h-7 w-36" aria-label="Repeats sideways">{REPEAT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox></Row>
    <Row label="Repeats up and down"><SelectBox value={t.wrapT} onChange={(e) => option({ wrapT: Number(e.target.value) })} className="h-7 w-36" aria-label="Repeats up and down">{REPEAT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</SelectBox></Row>
    <Row label="Smooth from near" text="Off: the pixels stay visible, like in old games."><Checkbox checked={t.magFilter !== 0} onCheckedChange={(v) => option({ smooth: v === true })} aria-label="Smooth" /></Row>
    <p className="m-0 mt-1 text-[11px] leading-relaxed text-muted-foreground">{users.length ? `Materials: ${users.join(", ")}` : "No material uses it; an animation may."}</p>
  </div>;
}

export function TextureEditor({ name: first, from = [], texture = 0, path, close }: { name: string; from?: Entry[]; texture?: number; path?: string; close: () => void }) {
  useEditor(); const b = useBrush(), { box, view } = useModelView(), [name, setName] = React.useState(first), [chosen, setChosen] = React.useState(texture), [shown, setShown] = React.useState<Shown>(memory.shown), [mario, setMario] = React.useState(false); memory.shown = shown;
  const { model: m, error } = useModel(name, view, { from, onCopy: setName, path }), ready = m?.asset, T: any[] = ready?.model.textures || [], i = Math.min(chosen, Math.max(0, T.length - 1)), t = T[i], s = usePaint(m, !!T.length, i, setChosen), live = s && m && s.m.asset === ready ? s : null, title = ed.objectTitle(name);
  useActivityNote(`Painting ${title}`);
  const [, redraw] = React.useReducer((n) => n + 1, 0); React.useEffect(() => { live?.addEventListener("originals", redraw); return () => live?.removeEventListener("originals", redraw); }, [live]);
  React.useEffect(() => { view?.setShow("model"); }, [view, ready]);
  React.useEffect(() => { if (!view) return; let off = false; void (async () => { const list = mario ? await ed.library.copies("Mario") : []; if (off) list.forEach((a: any) => a.dispose()); else if (list.length || view.friends.length) view.setFriends(list); })(); return () => { off = true; }; }, [view, mario, name]);
  React.useEffect(() => { pictureTarget.window = (image) => setStamp(image); return () => { pictureTarget.window = null; }; }, []);
  usePaintKeys("textures");
  const drop = (e: React.DragEvent, k: number) => { const f = [...e.dataTransfer.files].find((x) => /^image\//.test(x.type)); if (!f || !m) return; e.preventDefault(); e.stopPropagation(); void createImageBitmap(f).then((image) => { setChosen(k); void replaceTextureWith(m, k, image); }).catch((x) => ed.fail("This picture could not be opened", x)); };
  const h = ed.game.history, was = live?.originals?.[i], changed = !!was && !!t && (was.format !== t.format || was.width !== t.width || was.height !== t.height || (() => { const n = texturesSize(t.width, t.height, t.format, 1), a = t.data, o = was.data; for (let k = 0; k < n; k++) if (a[t.dataAt + k] !== o[was.dataAt + k]) return true; return false; })());
  return (
    <div className="flex h-full min-h-0 flex-col" data-texture-editor={name} data-ready={live ? "" : undefined}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b pl-4 pr-2">
        <Paintbrush className="size-4 shrink-0 text-muted-foreground" /><DialogTitle className="truncate text-[13px]">Textures of {title}</DialogTitle>{name !== title && <span className="truncate font-mono text-[11px] text-muted-foreground">{name}</span>}
        {m && m.models.length > 1 && <SelectBox value={m.path} onChange={(e) => { setChosen(0); m.setPath(e.target.value); }} className="ml-2 h-7 w-44" aria-label="Model in this archive">{m.models.map((p) => <option key={p} value={p}>{p}</option>)}</SelectBox>}
        <span className="flex-1" />
        <div className="mr-2 flex rounded-md border p-0.5" role="radiogroup" aria-label="Shown">{SHOWN.map(([id, label, Icon]) => <button key={id} type="button" role="radio" aria-checked={shown === id} data-shown={id} onClick={() => setShown(id)} className={cn("flex h-6 cursor-pointer items-center gap-1.5 rounded px-2 text-[11px] text-muted-foreground hover:text-foreground [&_svg]:size-3.5", shown === id && "bg-accent text-foreground")}><Icon />{label}</button>)}</div>
        <Hint title="Undo" shortcut="Ctrl+Z"><Button size="icon-sm" variant="ghost" aria-label="Undo" disabled={!h.undoStack.length} onClick={() => ed.undo()}><Undo2 /></Button></Hint><Hint title="Redo" shortcut="Ctrl+Y"><Button size="icon-sm" variant="ghost" aria-label="Redo" disabled={!h.redoStack.length} onClick={() => ed.redo()}><Redo2 /></Button></Hint>
        <Button size="sm" variant="secondary" disabled={!ed.game.dirty} onClick={() => void ed.save()}><Save />Save</Button><Button size="icon-sm" variant="ghost" aria-label="Close" data-close-textures onClick={() => close()}><X /></Button>
      </div>
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[196px] shrink-0 flex-col border-r">
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">{T.map((x, k) => <button key={k} type="button" data-texture={x.name} title={`${x.name}\nDrop a picture here to use it instead`} onClick={() => setChosen(k)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, k)} className={cn("flex w-full cursor-pointer items-center gap-2 rounded-md p-1.5 text-left hover:bg-accent", k === i && "bg-accent")}><Pixels t={x} className="size-11 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate text-[11.5px]">{x.name}</span><span className="block text-[10.5px] text-muted-foreground">{x.width} × {x.height}</span></span></button>)}</div>
          {T.length > 1 && <div className="border-t p-1.5"><Button size="sm" variant="ghost" className="h-7 w-full justify-start text-xs" onClick={() => void saveTextures(T)}><FileDown />Save all as PNG…</Button></div>}
        </aside>
        <Grip id="texture-list" min={150} max={38} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Tools format={t?.format} />
          <ResizablePanelGroup direction="horizontal" autoSaveId="texture-editor" className="min-h-0 flex-1">
            <ResizablePanel defaultSize={50} minSize={20} className={cn(shown === "model" && "!grow-0")}><div className="h-full p-2">{live && t && <Flat s={live} index={i} />}</div></ResizablePanel><ResizableHandle className={cn(shown !== "both" && "hidden")} />
            <ResizablePanel defaultSize={50} minSize={20} className={cn(shown === "flat" && "!grow-0")}>
              <div className="relative h-full bg-[#1d1f23]"><div ref={box} className={cn("absolute inset-0", b.tool === "look" && "cursor-grab active:cursor-grabbing")} />
                {ready && <div className="absolute right-2 top-2 flex gap-1"><StageButton label="Mario beside it" text="Shows how big it is." on={mario} onClick={() => setMario(!mario)}><PersonStanding /></StageButton><StageButton label="Whole model in view" onClick={() => { view.touched = false; view.frame(false); }}><RotateCcw /></StageButton></div>}
                {error && <p className="absolute inset-0 m-0 flex items-center justify-center p-6 text-center text-xs text-muted-foreground">{error}</p>}{ready && !T.length && <p className="absolute inset-x-0 bottom-4 m-0 text-center text-xs text-muted-foreground">This model has no textures: its colours are in Models, under Materials.</p>}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
          <div className="flex h-8 shrink-0 items-center gap-x-4 overflow-hidden whitespace-nowrap border-t px-3 text-[11px] text-muted-foreground">{b.tool === "look" ? <><span>Drag: turn the model, move the picture</span><span>Click a part: choose its texture</span></> : <><span>Right button: turn the model, move the picture</span><span>Alt + click: take a colour</span><span>Shift + click on the picture: straight line</span><span>[ and ]: brush size</span></>}<span>Wheel: zoom</span></div>
        </div>
        <Grip id="texture-side" of="after" min={240} max={38} />
        <aside className="flex w-[290px] shrink-0 flex-col gap-4 overflow-y-auto border-l p-3" data-paint>
          {live && t && m && <>
            <BrushOptions s={live} index={i} />
            <div className="border-t pt-3"><div className="flex items-baseline gap-2"><span className="min-w-0 flex-1 truncate text-xs font-semibold">{t.name}</span><span className="shrink-0 text-[11px] text-muted-foreground">{t.width} × {t.height}, {formatName(t.format)}</span></div>
              <div className="mt-2 grid grid-cols-2 gap-1.5"><Button size="sm" variant="secondary" data-replace-texture onClick={() => void replaceTextureWith(m, i)}><ImageUp />Replace…</Button><Button size="sm" variant="secondary" onClick={() => void saveTextures([t])}><FileDown />Save as PNG</Button>{was && <Button size="sm" variant="ghost" className="col-span-2 h-7 text-xs" data-original-texture disabled={!changed} onClick={() => original(m, i, was)}><RotateCcw />Put the original picture back</Button>}</div></div>
            <Whole key={`${name}${i}`} s={live} index={i} />
            <Use m={m} i={i} />
          </>}
        </aside>
      </div>
    </div>
  );
}

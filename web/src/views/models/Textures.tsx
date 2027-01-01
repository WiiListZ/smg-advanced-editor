// The pictures on a model: look, save, replace, and how they repeat.
import * as React from "react";
import { FileDown, ImageUp, Paintbrush } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Row } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { needMod } from "@/app/media";
import { api, disk } from "../../../js/api.js";
import { decodeGX, encodeGX, texturesSize, TEXTURE_FORMATS } from "../../../js/formats/gx.js";
import { textureRGBA } from "../../../js/formats/j3d.js";
import { levelsFor, setTexture } from "../../../js/formats/j3dedit.js";
import { alphaOf, pixelsOf, powerOf2 } from "../../../js/editor/model-import.js";
import { texturePNG } from "../../../js/editor/model-export.js";
import type { OpenModel } from "./state";

export const PICTURES = [{ name: "Pictures", extensions: ["png", "jpg", "jpeg", "webp", "bmp", "gif"] }];
export const checker = { backgroundImage: "repeating-conic-gradient(#3a3d44 0% 25%, #2a2c32 0% 50%)", backgroundSize: "12px 12px" };
export function Pixels({ t, className }: { t: any; className?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useEffect(() => { const c = ref.current; if (!c) return; c.width = t.width; c.height = t.height; c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(textureRGBA(t)), t.width, t.height), 0, 0); }, [t]);
  return <span className={cn("flex items-center justify-center overflow-hidden rounded", className)} style={checker}><canvas ref={ref} className="max-h-full max-w-full object-contain" style={{ imageRendering: Math.max(t.width, t.height) < 64 ? "pixelated" : undefined, width: t.width >= t.height ? "100%" : undefined, height: t.height > t.width ? "100%" : undefined }} /></span>;
}
export const FORMATS: [number, string, string][] = [[14, "Small (CMPR)", "The usual one. Sharp see-through edges only."], [5, "Soft transparency (RGB5A3)", "Four times as big, with half see-through parts."], [6, "Best quality (RGBA32)", "Eight times as big: exact colours and transparency."], [4, "No transparency, fine colours (RGB565)", "Four times as big."]];
export const GREY: [number, string, string][] = [[0, "Grey, small (I4)", "Only light and dark."], [1, "Grey (I8)", "Only light and dark."], [2, "Grey with transparency, small (IA4)", ""], [3, "Grey with transparency (IA8)", ""]];
const kb = (n: number) => (n < 1024 ? `${n} bytes` : `${Math.round(n / 1024)} KB`);
export const formatName = (f: number) => (TEXTURE_FORMATS as any)[f] || "?";

/** Puts a picture in the place of a texture; asks for size and format when they are not obvious. */
export async function replaceTextureWith(m: OpenModel, index: number, image?: ImageBitmap | null) {
  if (!needMod()) return;
  if (!image) { const p = await api.openFile(PICTURES, "Choose a picture"); if (!p) return; try { image = await createImageBitmap(new Blob([await disk.read(p)])); } catch (e) { ed.fail("This picture could not be opened", e); return; } }
  const t = m.asset.model.textures[index], result: any = await dialogs.open("textureImport", { image, texture: t }); if (!result) return;
  if (m.change(`New texture: ${t.name}`, (d) => setTexture(d, index, result))) toast.success("Texture changed");
}
/** free: the picture is never repeated, so its sides can be any multiple of 4. */
export function TextureImport({ image, texture: t, free, close }: { image: ImageBitmap; texture: any; free?: boolean; close: (v?: any) => void }) {
  const alpha = React.useMemo(() => alphaOf(pixelsOf(image, Math.min(256, image.width), Math.min(256, image.height))), [image]), grey = t.format <= 3, by4 = Math.min(1, 1024 / Math.max(image.width, image.height)), side = (n: number) => Math.max(4, Math.round(n * by4 / 4) * 4), own = free ? [side(image.width), side(image.height)] : [powerOf2(image.width), powerOf2(image.height)], small = (n: number) => Math.max(free ? 4 : 8, free ? Math.round(n / 4) * 4 : n), sizes = [...new Map([[`${t.width}x${t.height}`, [t.width, t.height, "as before"]], [own.join("x"), [...own, "closest to your picture"]], ...[0.5, 0.25].map((k) => [`${small(own[0] * k)}x${small(own[1] * k)}`, [small(own[0] * k), small(own[1] * k), "smaller"]])].filter(([k], i, a) => a.findIndex((x) => x[0] === k) === i) as any).values()] as [number, number, string][];
  const [size, setSize] = React.useState(`${t.width}x${t.height}`), [format, setFormat] = React.useState<number>(grey ? t.format : alpha === "blend" && t.format === 14 ? 5 : FORMATS.some(([f]) => f === t.format) ? t.format : 14), [w, h] = size.split("x").map(Number);
  const made = React.useMemo(() => { const rgba = pixelsOf(image, w, h), data = encodeGX(rgba, w, h, format, 1); return { rgba, shown: { width: w, height: h, _rgba: decodeGX(data, 0, w, h, format) } }; }, [w, h, format]), bytes = texturesSize(w, h, format, t.levels > 1 ? levelsFor(w, h) : 1), before = texturesSize(t.width, t.height, t.format, t.levels), list = grey ? [...GREY, ...FORMATS] : FORMATS;
  return <>
    <DialogHeader><DialogTitle>New picture for {t.name}</DialogTitle><DialogDescription>This is how the game will show it.</DialogDescription></DialogHeader>
    <div className="grid grid-cols-2 gap-3 text-center text-[11px] text-muted-foreground"><div className="flex flex-col gap-1"><Pixels t={t} className="h-44" />Now</div><div className="flex flex-col gap-1"><Pixels t={made.shown} className="h-44" />New</div></div>
    <div className="flex flex-col gap-1">
      <Row label="Size" text="Bigger is sharper, and takes more of the console's memory."><SelectBox value={size} onChange={(e) => setSize(e.target.value)} className="h-8 w-60" aria-label="Size">{sizes.map(([a, b, note]) => <option key={`${a}x${b}`} value={`${a}x${b}`}>{a} × {b}, {note}</option>)}</SelectBox></Row>
      <Row label="Kind of texture" text={list.find(([f]) => f === format)?.[2]}><SelectBox value={format} onChange={(e) => setFormat(Number(e.target.value))} className="h-8 w-60" aria-label="Kind of texture">{list.map(([f, l]) => <option key={f} value={f}>{l}</option>)}</SelectBox></Row>
    </div>
    {alpha !== "opaque" && format === 4 && <p className="m-0 text-xs text-amber-300">Your picture has see-through parts: this kind loses them.</p>}{alpha === "blend" && format === 14 && <p className="m-0 text-xs text-amber-300">Your picture has half see-through parts: this kind makes them either solid or invisible.</p>}
    <DialogFooter className="items-center"><span className="mr-auto text-xs text-muted-foreground">{kb(bytes)}, was {kb(before)}</span><Button variant="outline" onClick={() => close()}>Cancel</Button><Button data-use-texture onClick={() => close({ rgba: made.rgba, width: w, height: h, format })}>Use it</Button></DialogFooter>
  </>;
}
export async function saveTextures(list: any[]) { if (list.length === 1) { const p = await api.saveFile(`${list[0].name}.png`, [{ name: "PNG picture", extensions: ["png"] }], "Save the texture"); if (!p) return; await disk.write(p, await texturePNG(list[0])); toast.success("Texture saved"); return; } const dir = await api.pickFolder("Where to save the textures", "", true); if (!dir) return; for (const x of list) await disk.write(`${dir}/${x.name}.png`, await texturePNG(x)); toast.success(`${list.length} textures saved`, { action: { label: "Show", onClick: () => void api.reveal(dir) } }); }
/** Where a picture dropped on the window goes: the texture editor, or the texture chosen in Models. */
export const pictureTarget = { window: null as ((image: ImageBitmap) => void) | null, models: null as ((image: ImageBitmap) => void) | null, screens: null as ((image: ImageBitmap) => void) | null };
/** The textures of the model in the Models section; they are changed in a window of their own. */
export function Textures({ m, chosen, onChoose }: { m: OpenModel; chosen: number; onChoose: (i: number) => void }) {
  const T = m.asset.model.textures as any[], t = T[chosen] || T[0], i = T.indexOf(t); if (!t) return <p className="m-0 p-4 text-xs text-muted-foreground">This model has no textures: its colours are in Materials.</p>;
  const open = (k: number) => ed.openTextures(m.name, ed.modelFrom, k, m.path), users = m.asset.model.materials.filter((x: any) => x.texNo.some((n: any) => n === i)).map((x: any) => x.name);
  const drop = (e: React.DragEvent, k: number) => { const f = [...e.dataTransfer.files].find((x) => /^image\//.test(x.type)); if (!f) return; e.preventDefault(); e.stopPropagation(); void createImageBitmap(f).then((b) => { onChoose(k); void replaceTextureWith(m, k, b); }).catch((x) => ed.fail("This picture could not be opened", x)); };
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 flex-col gap-2 border-b p-3"><Button size="sm" data-paint-start onClick={() => open(i)}><Paintbrush />Open the texture editor…</Button><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">Paint on the model or on the flat picture, change colours, use your own pictures. A double click on a texture opens it there.</p></div>
      <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(84px,1fr))] content-start gap-1.5 overflow-y-auto p-2">
        {T.map((x, k) => <button key={k} type="button" data-texture={x.name} onClick={() => onChoose(k)} onDoubleClick={() => open(k)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, k)} title={x.name} className={cn("flex min-w-0 cursor-pointer flex-col gap-1 rounded-md border bg-card p-1 text-left hover:border-foreground/30", k === i && "ring-2 ring-ring")}><Pixels t={x} className="h-16 w-full" /><span className="truncate px-0.5 text-[10.5px]">{x.name}</span></button>)}
      </div>
      <div className="flex shrink-0 flex-col gap-2 border-t p-3">
        <div className="flex items-baseline gap-2"><span className="min-w-0 flex-1 truncate text-xs font-semibold">{t.name}</span><span className="shrink-0 text-[11px] text-muted-foreground">{t.width} × {t.height}, {formatName(t.format)}</span></div>
        <p className="m-0 truncate text-[11px] text-muted-foreground" title={users.join(", ")}>{users.length ? `Materials: ${users.join(", ")}` : "No material uses it; an animation may."}</p>
        <div className="flex gap-2"><Button size="sm" variant="outline" className="flex-1" data-replace-texture onClick={() => void replaceTextureWith(m, i)}><ImageUp />Replace…</Button><Button size="sm" variant="outline" onClick={() => void saveTextures([t])}><FileDown />Save as PNG</Button></div>
        {T.length > 1 && <Button size="sm" variant="ghost" className="h-7 self-start text-xs" onClick={() => void saveTextures(T)}><FileDown />Save all {T.length} as PNG…</Button>}
      </div>
    </div>
  );
}

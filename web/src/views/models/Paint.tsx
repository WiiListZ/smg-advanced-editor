// The parts of the texture editor: tools, colour, brush, and the flat picture of the texture, painted
// together with the model in 3D.
import * as React from "react";
import { Blend, Droplet, Eraser, Grid3x3, Hand, ImagePlus, Moon, PaintBucket, Paintbrush, Pipette, RotateCcw, Scan, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";
import { Hint, SectionTitle } from "@/app/common";
import { ed } from "@/app/editor";
import { api, disk } from "../../../js/api.js";
import { makeStamp, paintSlot } from "../../../js/editor/texture-paint.js";
import { brush, setBrush, useBrush, type PaintSession, type Tool } from "./paint-session";
import { checker, PICTURES } from "./Textures";

const TOOLS: [Tool, string, any, string][] = [
  ["look", "Look", Hand, "Turns the model and moves the picture without painting. A click on the model chooses the texture of that part."],
  ["paint", "Brush", Paintbrush, "Paints with the colour below."], ["fill", "Fill", PaintBucket, "Click: the whole area of one colour becomes the colour below."], ["pick", "Pick", Pipette, "Click to take a colour from the texture. Alt and a click does it with any tool."], ["stamp", "Picture", ImagePlus, "Puts one of your pictures on the model: press, move it where you want, let go."], ["erase", "Bring back", Eraser, "Brings the game's own picture back where you paint."],
  ["tint", "Tint", Droplet, "Changes the colour and keeps lights and shadows."], ["lighten", "Lighten", Sun, "Makes it lighter."], ["darken", "Darken", Moon, "Makes it darker."], ["smooth", "Blur", Blend, "Softens lines and edges."], ["hole", "See-through", Scan, "Makes holes. It shows only on materials that can be see-through, such as leaves and fences."],
];
// The same tools over a picture that is not of a model.
const ALONE: Record<string, string> = { look: "Moves the picture without painting.", pick: "Click to take a colour from the picture. Alt and a click does it with any tool.", stamp: "Puts another picture on this one: press, move it where you want, let go." };
const hex = (c: number[]) => `#${c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`, rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const NO_ALPHA = [0, 1, 4], GREY = [0, 1, 2, 3];

export async function pickStamp() {
  const p = await api.openFile(PICTURES, "Choose the picture to put on it"); if (!p) return;
  try { setStamp(await createImageBitmap(new Blob([await disk.read(p)]))); } catch (e) { ed.fail("This picture could not be opened", e); }
}
export function setStamp(b: ImageBitmap) { const k = Math.min(1, 1024 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); const g = c.getContext("2d")!; g.drawImage(b, 0, 0, c.width, c.height); setBrush({ tool: "stamp", stamp: { ...makeStamp(new Uint8Array(g.getImageData(0, 0, c.width, c.height).data), c.width, c.height), url: c.toDataURL() } }); }

/** The lines of the model on a texture, so that each part can be found on the flat picture. */
function outlinesOf(asset: any, index: number, w: number, h: number) {
  const path = new Path2D(); let left = 12000;
  for (const d of asset.draws) { const s = paintSlot(d, index, asset) as any; if (!s || s.index !== index) continue; const n = d.shape.count / 3; for (let t = 0; t < n && left > 0; t++, left--) { const p = [0, 1, 2].map((k) => { const i = (t * 3 + k) * 2, u = s.uvs[i], v = s.uvs[i + 1], m = s.matrix; return m ? [(m[0] * u + m[3] * v + m[6]) * w, (m[1] * u + m[4] * v + m[7]) * h] : [u * w, v * h]; }), ox = Math.floor((p[0][0] + p[1][0] + p[2][0]) / 3 / w) * w, oy = Math.floor((p[0][1] + p[1][1] + p[2][1]) / 3 / h) * h; path.moveTo(p[0][0] - ox, p[0][1] - oy); path.lineTo(p[1][0] - ox, p[1][1] - oy); path.lineTo(p[2][0] - ox, p[2][1] - oy); path.closePath(); } }
  return path;
}

/** The texture as a flat picture that can be zoomed, moved and painted. */
export function Flat({ s, index }: { s: PaintSession; index: number }) {
  const box = React.useRef<HTMLDivElement>(null), ref = React.useRef<HTMLCanvasElement>(null), b = useBrush(), layer = s.layer(index), look = React.useRef({ zoom: 1, x: 0, y: 0, touched: false }), mouse = React.useRef<[number, number] | null>(null), draw = React.useRef(() => {});
  const copy = React.useMemo(() => { const c = document.createElement("canvas"); c.width = layer.w; c.height = layer.h; return c; }, [layer]), lines = React.useMemo(() => (b.outlines ? outlinesOf(s.m.asset, index, layer.w, layer.h) : null), [s, index, layer, b.outlines, s.painter.wanted]);
  const fit = () => { const e = box.current; if (!e) return; const z = Math.min((e.clientWidth - 16) / layer.w, (e.clientHeight - 16) / layer.h); look.current = { zoom: z, x: (e.clientWidth - layer.w * z) / 2, y: (e.clientHeight - layer.h * z) / 2, touched: false }; };
  draw.current = () => {
    const c = ref.current, e = box.current; if (!c || !e || !e.clientWidth) return; const r = window.devicePixelRatio || 1, W = Math.round(e.clientWidth * r), H = Math.round(e.clientHeight * r); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext("2d")!, { zoom, x, y } = look.current;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(r * zoom, 0, 0, r * zoom, r * x, r * y); g.imageSmoothingEnabled = zoom * r < 2; g.drawImage(copy, 0, 0); g.save(); g.beginPath(); g.rect(0, 0, layer.w, layer.h); g.clip(); if (lines) { g.lineWidth = 1 / zoom; g.strokeStyle = "rgba(255,255,255,.28)"; g.stroke(lines); } g.restore(); g.lineWidth = 1 / zoom; g.strokeStyle = "rgba(255,255,255,.35)"; g.strokeRect(0, 0, layer.w, layer.h);
    g.setTransform(r, 0, 0, r, 0, 0); const ring = (px: number, py: number, rad: number) => { for (const [color, d] of [["#000", 1], ["#fff", 0]] as const) { g.beginPath(); g.arc(px, py, rad + d, 0, Math.PI * 2); g.lineWidth = 1.25; g.strokeStyle = color; g.stroke(); } }, small = brush.tool === "pick" || brush.tool === "fill";
    if (mouse.current && brush.tool === "look") { /* only the picture moves */ } else if (mouse.current) ring(...mouse.current, small ? 4 : brush.size); else if (s.hover?.index === index) { const wrap = (v: number, n: number) => ((v % n) + n) % n; ring(x + wrap(s.hover.x, layer.w) * zoom, y + wrap(s.hover.y, layer.h) * zoom, 5); }
  };
  React.useLayoutEffect(() => { copy.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(layer.view), layer.w, layer.h), 0, 0); if (!look.current.touched) fit(); draw.current(); });
  React.useEffect(() => { look.current.touched = false; fit(); draw.current(); }, [layer]);
  React.useEffect(() => {
    let frame = 0; const paint = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; copy.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(layer.view), layer.w, layer.h), 0, 0); draw.current(); }); }, hover = () => draw.current(); s.addEventListener("paint", paint); s.addEventListener("hover", hover);
    const o = new ResizeObserver(() => { if (!look.current.touched) fit(); draw.current(); }); o.observe(box.current!); const c = ref.current!, wheel = (e: WheelEvent) => { e.preventDefault(); const q = c.getBoundingClientRect(), L = look.current, px = e.clientX - q.left, py = e.clientY - q.top, z = Math.max(0.1, Math.min(40, L.zoom * Math.exp(-e.deltaY * 0.0015))); L.x = px - (px - L.x) * z / L.zoom; L.y = py - (py - L.y) * z / L.zoom; L.zoom = z; L.touched = true; draw.current(); }; c.addEventListener("wheel", wheel, { passive: false });
    return () => { cancelAnimationFrame(frame); s.removeEventListener("paint", paint); s.removeEventListener("hover", hover); o.disconnect(); c.removeEventListener("wheel", wheel); };
  }, [s, layer, copy]);
  const last = React.useRef<[number, number] | null>(null), /** Where the last stroke ended, in texels: Shift draws a line from there. */ ended = React.useRef<[number, number] | null>(null), at = (e: React.PointerEvent) => { const q = ref.current!.getBoundingClientRect(); return [e.clientX - q.left, e.clientY - q.top] as [number, number]; }, texel = ([x, y]: [number, number]) => [(x - look.current.x) / look.current.zoom, (y - look.current.y) / look.current.zoom] as [number, number];
  React.useEffect(() => { ended.current = null; }, [layer]);
  /** Dabs close to each other up to a point. */
  const along = (p: [number, number]) => { const [x0, y0] = last.current!, d = Math.hypot(p[0] - x0, p[1] - y0), step = Math.max(1, brush.size * 0.25), n = Math.floor(d / step); for (let i = 1; i <= n; i++) { last.current = [x0 + (p[0] - x0) * i * step / d, y0 + (p[1] - y0) * i * step / d]; dab(last.current); } };
  const dab = (p: [number, number]) => { if (brush.tool === "stamp") s.again(); s.flat(index, ...texel(p), brush.size / look.current.zoom); };
  return <div ref={box} className="relative h-full min-h-0 w-full overflow-hidden rounded-md border" style={checker}>
    <canvas ref={ref} data-flat className={cn("absolute inset-0 size-full touch-none", b.tool === "look" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair")} onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { const p = at(e); e.currentTarget.setPointerCapture(e.pointerId); if (e.button || brush.tool === "look") { last.current = p; return; } const [x, y] = texel(p), inside = x >= 0 && y >= 0 && x < layer.w && y < layer.h; if (e.altKey || brush.tool === "pick") { if (inside) { s.pick(index, x, y); if (brush.tool === "pick") setBrush({ tool: "paint" }); } return; } if (brush.tool === "stamp" && !brush.stamp) return; if ((brush.tool === "fill" && !inside) || !s.begin()) return; if (brush.tool === "fill") { s.flat(index, x, y, 1); s.end(); return; } const from = e.shiftKey && brush.tool !== "stamp" ? ended.current : null; if (from) { const L = look.current; last.current = [from[0] * L.zoom + L.x, from[1] * L.zoom + L.y]; along(p); } last.current = p; dab(p); }}
      onPointerMove={(e) => { const p = at(e); mouse.current = p; if (last.current && (e.buttons & 6 || brush.tool === "look")) { look.current.x += p[0] - last.current[0]; look.current.y += p[1] - last.current[1]; look.current.touched = true; last.current = p; } else if (last.current && s.active) { if (brush.tool === "stamp") { dab(p); last.current = p; } else along(p); } draw.current(); }}
      onPointerUp={(e) => { if (s.active) ended.current = texel(at(e)); last.current = null; s.end(); }} onPointerCancel={() => { last.current = null; s.cancel(); }} onPointerLeave={() => { mouse.current = null; draw.current(); }} />
    <div className="absolute right-1.5 top-1.5 flex gap-1">{s.m.asset.draws.length > 0 && <Hint title="Outlines" text="The lines of the model on its texture: they show which part is where."><button type="button" aria-label="Outlines" aria-pressed={b.outlines} onClick={() => setBrush({ outlines: !b.outlines })} className={cn("flex size-6 cursor-pointer items-center justify-center rounded bg-black/55 text-white/85 hover:bg-black/80 [&_svg]:size-3.5", b.outlines && "bg-white/90 text-black hover:bg-white")}><Grid3x3 /></button></Hint>}<Hint title="Whole picture in view" text="Wheel to zoom, right button to move."><button type="button" aria-label="Whole picture in view" onClick={() => { fit(); draw.current(); }} className="flex size-6 cursor-pointer items-center justify-center rounded bg-black/55 text-white/85 hover:bg-black/80 [&_svg]:size-3.5"><RotateCcw /></button></Hint></div>
  </div>;
}
function Slide({ label, value, min, max, step = 1, shown, onChange, onDone }: { label: string; value: number; min: number; max: number; step?: number; shown: string; onChange: (v: number) => void; onDone?: () => void }) { return <div className="flex h-6 items-center gap-3 text-xs"><span className="w-20 shrink-0">{label}</span><Slider value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} onValueCommit={onDone} aria-label={label} /><span className="w-11 shrink-0 text-right tabular-nums text-muted-foreground">{shown}</span></div>; }

/** Hue, colour and light of a whole picture, shown while the slider moves. */
export function Whole({ s, index }: { s: PaintSession; index: number }) {
  const zero = { hue: 0, color: 0, light: 0 }, [v, setV] = React.useState(zero), now = React.useRef(v), change = (x: Partial<typeof zero>) => { if (!s.active && !s.begin()) return; now.current = { ...now.current, ...x }; setV(now.current); const l = s.open(index); l.reset(); l.adjust(now.current); s.show(); }, done = () => { s.end("Colours"); now.current = zero; setV(zero); };
  return <div><SectionTitle>Colours of the whole picture</SectionTitle><Slide label="Colour shift" value={v.hue} min={-180} max={180} shown={`${v.hue}°`} onChange={(hue) => change({ hue })} onDone={done} /><Slide label="Vividness" value={Math.round(v.color * 100)} min={-100} max={100} shown={`${Math.round(v.color * 100)}%`} onChange={(x) => change({ color: x / 100 })} onDone={done} /><Slide label="Light" value={Math.round(v.light * 100)} min={-100} max={100} shown={`${Math.round(v.light * 100)}%`} onChange={(x) => change({ light: x / 100 })} onDone={done} /></div>;
}

const swatch = (c: number[], k: string) => <button key={k} type="button" aria-label={`Colour ${hex(c)}`} title={hex(c)} onClick={() => setBrush({ color: c })} className={cn("size-5 cursor-pointer rounded border border-white/20", brush.color.join() === c.join() && "ring-2 ring-ring")} style={{ background: hex(c) }} />;
/** The tools, in one row over the pictures. */
export function Tools({ format, alone }: { format?: number; /** The picture is not of a model. */ alone?: boolean }) {
  const b = useBrush();
  return <div className="flex shrink-0 flex-wrap items-center gap-0.5 border-b px-2 py-1">{TOOLS.filter(([id]) => id !== "hole" || format === undefined || !NO_ALPHA.includes(format)).map(([id, label, Icon, text]) => <Hint key={id} title={label} text={(alone && ALONE[id]) || text}><button type="button" data-paint-tool={id} aria-pressed={b.tool === id} onClick={() => { if (id === "stamp" && !brush.stamp) void pickStamp(); else setBrush({ tool: id }); }} className={cn("flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[11.5px] text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-4", b.tool === id && "bg-accent text-foreground")}><Icon />{label}</button></Hint>)}</div>;
}
/** Colour, size and strength of the tool in hand. */
export function BrushOptions({ s, index: i, alone }: { s: PaintSession; index: number; alone?: boolean }) {
  const b = useBrush(), t = s.m.asset.model.textures[i], layer = s.layer(i), swatches = React.useMemo(() => layer.palette(8) as number[][], [layer, t]), [id, label,, text] = TOOLS.find(([x]) => x === b.tool)!, look = id === "look", colour = ["paint", "fill", "pick", "tint"].includes(id), sized = !["fill", "pick", "look"].includes(id), turns = s.painter.turnsWith(i).length;
  return <div className="flex flex-col gap-2.5">
    <div><SectionTitle>{label}</SectionTitle><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{(alone && ALONE[id]) || text}</p></div>
    {colour && <div className="flex items-center gap-2"><input type="color" aria-label="Colour of the brush" data-paint-colour value={hex(b.color)} onChange={(e) => setBrush({ color: rgb(e.target.value) })} className="h-11 w-14 shrink-0 cursor-pointer rounded border border-input bg-transparent p-0.5" /><div className="flex min-w-0 flex-col gap-1"><div className="flex flex-wrap gap-1">{swatches.map((c, k) => swatch(c, `s${k}`))}</div>{b.recent.length > 0 && <div className="flex flex-wrap gap-1">{b.recent.map((c, k) => swatch(c, `r${k}`))}</div>}</div></div>}
    {id === "stamp" && <div className="flex items-center gap-2">{b.stamp && <span className="flex size-12 items-center justify-center overflow-hidden rounded border" style={checker}><img src={b.stamp.url} alt="" className="max-h-full max-w-full" /></span>}<Button size="sm" variant="outline" onClick={() => void pickStamp()}><ImagePlus />{b.stamp ? "Another picture…" : "Choose a picture…"}</Button></div>}
    {!look && <div>{sized && <Slide label="Size" value={Math.round(Math.sqrt(b.size) * 10)} min={14} max={141} shown={String(b.size)} onChange={(v) => setBrush({ size: Math.max(2, Math.round((v / 10) ** 2)) })} />}{sized && id !== "stamp" && <Slide label="Hardness" value={Math.round(b.hardness * 100)} min={0} max={100} shown={`${Math.round(b.hardness * 100)}%`} onChange={(v) => setBrush({ hardness: v / 100 })} />}{id !== "pick" && <Slide label="Strength" value={Math.round(b.opacity * 100)} min={5} max={100} shown={`${Math.round(b.opacity * 100)}%`} onChange={(v) => setBrush({ opacity: v / 100 })} />}{id === "fill" && <Slide label="Reach" value={b.tolerance} min={0} max={120} shown={String(b.tolerance)} onChange={(v) => setBrush({ tolerance: v })} />}</div>}
    {turns > 0 && !look && <label className="flex cursor-pointer items-start gap-2 text-xs"><Checkbox className="mt-0.5" checked={b.together} onCheckedChange={(v) => setBrush({ together: v === true })} data-paint-together /><span>Also on the {turns === 1 ? "other picture" : `${turns} other pictures`} that take turns with this one<span className="block text-[11px] text-muted-foreground">An animation swaps them, such as blinking eyes.</span></span></label>}
    {GREY.includes(t.format) && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">This texture only holds light and dark: its colour comes from the material.</p>}
    {t.format === 14 && !look && <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">This small kind of texture blurs thin lines a little: after each stroke you see it as the game will. For sharper lines choose another kind below.</p>}
  </div>;
}

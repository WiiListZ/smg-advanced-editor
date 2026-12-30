// The materials of a model: their colours and which textures they use.
import * as React from "react";
import { Eye, EyeOff, Locate } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Hint, InfoTip, Row, SectionTitle } from "@/app/common";
import { ScrubNumber } from "@/app/fields";
import { ed } from "@/app/editor";
import { parseJ3D } from "../../../js/formats/j3d.js";
import { partGroups, setColor, setCull, setMaterialTexture, setPartGroups } from "../../../js/formats/j3dedit.js";
import { fileName } from "../../../js/data/animation-names.js";
import { isModel, type OpenModel } from "./state";
import { Pixels } from "./Textures";

type Colour = { kind: "mat" | "reg" | "konst"; n: number; label: string; rgba: number[]; alphaOnly?: boolean };
/** The colours a material really uses: the rest of its recipe has no effect. */
export function coloursOf(mat: any): Colour[] {
  const use = new Set<string>(), konst = (s: number) => { if (s >= 0x0c && s <= 0x0f) use.add(`konst${s - 0x0c}`); else if (s >= 0x10 && s < 0x20) use.add(`konst${(s - 0x10) & 3}`); };
  mat.stages.forEach((s: any, i: number) => {
    if (!s) return; for (const x of s.ci) if (x >= 2 && x <= 7) use.add(`reg${(x - 2) >> 1}`); else if (x === 14) konst(mat.kColorSel[i]); for (const x of s.ai) if (x >= 1 && x <= 3) use.add(`reg${x - 1}`); else if (x === 6) konst(mat.kAlphaSel[i]);
    // The light of the scene is multiplied by the base colour, unless the points of the model have their own.
    const c = mat.orders[i]?.chan, n = c === 1 || c === 3 || c === 5 ? 1 : c === 0 || c === 2 || c === 4 ? 0 : -1; if (n < 0) return;
    if ((s.ci.includes(10)) && mat.chans[n * 2] && !mat.chans[n * 2].matVertex) use.add(`mat${n}`); if ((s.ci.includes(11) || s.ai.includes(5)) && mat.chans[n * 2 + 1] && !mat.chans[n * 2 + 1].matVertex) use.add(`alpha${n}`);
  });
  const out: Colour[] = []; for (const n of [0, 1]) if (mat.matColor[n] && (use.has(`mat${n}`) || use.has(`alpha${n}`))) out.push({ kind: "mat", n, label: (use.has(`mat${n}`) ? ["Base colour", "Second base colour"] : ["Strength", "Second strength"])[n], rgba: mat.matColor[n], alphaOnly: !use.has(`mat${n}`) });
  let k = 0; for (const n of [0, 1, 2]) if (use.has(`reg${n}`)) out.push({ kind: "reg", n, label: `Colour ${++k}`, rgba: mat.regs[n] }); for (const n of [0, 1, 2, 3]) if (use.has(`konst${n}`)) out.push({ kind: "konst", n, label: `Colour ${++k}`, rgba: mat.konst[n] }); return out;
}
const byte = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 255), hex = (c: number[]) => `#${c.slice(0, 3).map((x) => byte(x).toString(16).padStart(2, "0")).join("")}`, rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export function ColourBox({ value, label, live, commit, alphaOnly }: { value: number[]; label: string; alphaOnly?: boolean; live?: (rgba: number[]) => void; commit: (rgba: number[], key?: string) => void }) {
  const ref = React.useRef<HTMLInputElement>(null), now = React.useRef({ value, commit }); now.current = { value, commit }; const [draft, setDraft] = React.useState<string | null>(null);
  // The colour window sends "change" once, when it is closed.
  React.useEffect(() => { const el = ref.current; if (!el) return; const done = () => { setDraft(null); const c = rgb(el.value); if (hex(now.current.value) !== el.value) now.current.commit([...c, now.current.value[3]]); }; el.addEventListener("change", done); return () => el.removeEventListener("change", done); }, []);
  return <div className="flex items-center gap-2">{!alphaOnly && <input ref={ref} type="color" data-colour={label} aria-label={label} value={draft ?? hex(value)} onChange={(e) => { setDraft(e.target.value); live?.([...rgb(e.target.value), value[3]]); }} className="h-7 w-14 shrink-0 cursor-pointer rounded border border-input bg-transparent p-0.5" />}<ScrubNumber name={`${label} strength`} label="A" value={byte(value[3])} int min={0} max={255} onValue={(v, key) => commit([...value.slice(0, 3), v / 255], key)} /></div>;
}
export function Materials({ m, chosen, onChoose, onTexture }: { m: OpenModel; chosen: number; onChoose: (i: number) => void; onTexture: (i: number) => void }) {
  const model = m.asset.model, M = model.materials as any[], mat = M[chosen] || M[0], i = M.indexOf(mat), draws = m.asset.draws.filter((d: any) => d.mat === mat), box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { box.current?.querySelector(`[data-material="${i}"]`)?.scrollIntoView({ block: "nearest" }); }, [i]); if (!mat) return null;
  const colours = coloursOf(mat), brk = m.asset.anims.brk, animated = (c: Colour) => !!brk && c.kind !== "mat" && (c.kind === "reg" ? brk.regs : brk.konst).some((t: any) => t.material === mat.name && t.index === c.n), slots = [...new Set(mat.orders.filter((o: any) => o && o.map < 8 && mat.texNo[o.map] != null).map((o: any) => o.map))] as number[];
  const live = (c: Colour) => (rgba: number[]) => { for (const d of draws) { const u = d.material.uniforms; (c.kind === "mat" ? u.uMat : c.kind === "reg" ? u.uRegs : u.uKonst).value[c.n]?.set(...rgba); } };
  const shapes = model.draws.filter((d: any) => d.material === i).map((d: any) => d.shape) as number[], hidden = shapes.length > 0 && shapes.every((s) => partGroups(model.data, s) === 0);
  const show = async (on: boolean) => {
    let groups = shapes.map(() => 1); if (on) { const raw = await ed.game.readOriginal(`ObjectData/${m.name}.arc`).catch(() => null); if (raw) try { const { parseRARC } = await import("../../../js/formats/rarc.js"), f = parseRARC(raw).files.find((x: any) => isModel(x.path) && x.path.toLowerCase() === m.path.toLowerCase()); if (f) { const n = parseJ3D(f.data).shapes.length; groups = shapes.map((s) => (s < n ? partGroups(f.data, s) || 1 : 1)); } } catch { /* a model of the mod's own */ } }
    m.change(on ? `Show ${mat.name}` : `Hide ${mat.name}`, (d) => shapes.reduce((x, s, k) => setPartGroups(x, s, on ? groups[k] : 0), d));
  };
  return (
    <div className="flex h-full flex-col">
      <div ref={box} className="max-h-[40%] shrink-0 overflow-y-auto border-b p-1.5">{M.map((x, k) => { const t = x.texNo.find((n: any) => n != null && model.textures[n]); return <button key={k} type="button" data-material={k} onClick={() => { onChoose(k); m.view.blink((d: any) => d.mat === x); }} className={cn("flex h-9 w-full cursor-pointer items-center gap-2 rounded px-1.5 text-left text-xs hover:bg-accent", k === i && "bg-accent")}>{t != null ? <Pixels t={model.textures[t]} className="size-7 shrink-0" /> : <span className="size-7 shrink-0 rounded border" style={{ background: hex(coloursOf(x)[0]?.rgba || [0.5, 0.5, 0.5]) }} />}<span className="min-w-0 flex-1 truncate">{x.name}</span></button>; })}</div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
        <div className="flex items-center gap-1"><span className="min-w-0 flex-1 truncate text-sm font-semibold">{mat.name}</span><Hint title="Where is it?" text="Blinks this part. A click on the model does the opposite: it chooses the material."><Button size="icon" variant="ghost" className="size-7" aria-label="Blink this part" onClick={() => m.view.blink((d: any) => d.mat === mat)}><Locate /></Button></Hint><Hint title={hidden ? "Show this part" : "Hide this part"} text="A hidden part is not drawn in the game either."><Button size="icon" variant="ghost" className="size-7" aria-label={hidden ? "Show this part" : "Hide this part"} disabled={!shapes.length} onClick={() => void show(hidden)}>{hidden ? <EyeOff /> : <Eye />}</Button></Hint></div>
        <div><SectionTitle action={<InfoTip title="Colours" text="A is how strong the colour is, or how see-through the part is, depending on the material. 255 is full." />}>Colours</SectionTitle>
          {colours.length ? <div className="flex flex-col gap-1.5">{colours.map((c) => <Row key={c.kind + c.n} label={c.label} text={animated(c) ? `The animation "${fileName(brk.file.path)}" changes it while it plays.` : undefined}><ColourBox alphaOnly={c.alphaOnly} value={c.rgba} label={c.label} live={live(c)} commit={(rgba, key) => m.change(`${c.label} of ${mat.name}`, (d) => setColor(d, i, c.kind, c.n, rgba), key ? `colour:${mat.name}:${key}` : undefined)} /></Row>)}</div> : <p className="m-0 text-[11px] leading-relaxed text-muted-foreground">All its colours come from its textures and from the points of the model.</p>}
        </div>
        {slots.length > 0 && <div><SectionTitle>Textures</SectionTitle><div className="flex flex-col gap-1.5">{slots.map((s) => <div key={s} className="flex items-center gap-2"><button type="button" title="Open this texture" onClick={() => onTexture(mat.texNo[s])} className="cursor-pointer"><Pixels t={model.textures[mat.texNo[s]]} className="size-9" /></button><SelectBox aria-label={`Texture ${s + 1}`} value={mat.texNo[s]} onChange={(e) => m.change(`Texture of ${mat.name}`, (d) => setMaterialTexture(d, i, s, Number(e.target.value)))} className="h-7 min-w-0 flex-1">{model.textures.map((t: any, k: number) => <option key={k} value={k}>{t.name}</option>)}</SelectBox></div>)}</div></div>}
        <div><SectionTitle>Surface</SectionTitle>
          <Row label="Seen from both sides" text="Off: a face is invisible from behind, as usual for solid things."><Checkbox checked={mat.cull === 0} onCheckedChange={(v) => m.change(`Sides of ${mat.name}`, (d) => setCull(d, i, v === true ? 0 : 2))} aria-label="Seen from both sides" /></Row>
          <p className="m-0 mt-1 text-[11px] leading-relaxed text-muted-foreground">{mat.blend?.type === 1 ? "Blends with what is behind it." : mat.alphaTest && mat.alphaTest.comp0 !== 7 ? "Has holes where its texture is see-through." : "Solid."} {mat.stages.length} {mat.stages.length === 1 ? "step" : "steps"}, {shapes.length} {shapes.length === 1 ? "part" : "parts"}.</p></div>
      </div>
    </div>
  );
}

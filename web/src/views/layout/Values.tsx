// Everything about the chosen part: where it is, its picture, its colours, its text. With an animation
// chosen the values are those of the moment shown, and changing one makes a key there.
import * as React from "react";
import { Diamond, ImageUp, Paintbrush, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Row, SectionTitle, useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { NumberField } from "@/app/number-field";
import { pictureOf } from "../../../js/editor/game-layout.js";
import * as le from "../../../js/editor/layout-edit.js";
import { readable } from "../../../js/formats/tags.js";
import { Pixels } from "../models/Textures";
import { editPictureFile, replacePictureFile } from "../files/PictureFile";
import { tplFiles } from "./Parts";
import { base, gameFonts, gesture, languagesAt, stem, useClock, type Screen, type Value } from "./state";
import { gameWords, wordOf } from "./words";

const V = Object.fromEntries((le.PANE_VALUES as any[]).map((v) => [v.id, v])) as Record<string, Value & { step: number; min?: number; max?: number }>;
const colour = (id: string, label: string, type: string, first: number, get: (o: any) => number[], material: boolean) => ({ label, parts: [0, 1, 2, 3].map((i) => ({ id: `${id}${i}`, label, type, target: first + i, index: 0, material, get: (o: any) => get(o)[i], set: (o: any, v: number) => { get(o)[i] = v; } }) as Value) });
const LIGHT = colour("white", "Light colour", "RLMC", 8, (m) => m.white, true), DARK = colour("black", "Dark colour", "RLMC", 4, (m) => m.black, true), WHOLE = colour("mat", "Colour over it", "RLMC", 0, (m) => m.matColor, true);
const CORNERS = ["Top left", "Top right", "Bottom left", "Bottom right"].map((l, i) => colour(`corner${i}`, l, "RLVC", i * 4, (p) => (p.colors || p.content?.colors)[i], false));
const PLACE = ([["tx", "Slides across", 0.01], ["ty", "Slides down", 0.01], ["rot", "Turned", 1], ["sx", "Times across", 0.1], ["sy", "Times down", 0.1]] as const).map(([k, label, step], target) => ({ k, step, v: (index: number): Value => ({ id: `srt${index}${k}`, label, type: "RLTS", target, index, material: true, get: (m) => m.srts[index]?.[k] ?? 0, set: (m, x) => { m.srts[index][k] = x; } }) }));
const hex = (c: number[]) => `#${c.slice(0, 3).map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join("")}`;

/** The mark of a value that the animation changes: full when there is a key at this moment. A click puts one there, or takes it away. */
function KeyMark({ s, list, name }: { s: Screen; list: Value[]; name: string }) {
  if (!s.now) return <span className="size-5 shrink-0" />; const at = Math.round(s.clock.frame), tracks = list.map((v) => le.findTrack(s.now!.anim, s.idOf(v, name)) as any), here = tracks.some((t) => t?.keys.some((k: any) => Math.abs(k.frame - at) < 0.5)), moves = tracks.some(Boolean);
  const click = () => s.change(here ? "Take a key away" : "New key", (L, _a, anim) => { for (const v of list) { const id = s.idOf(v, name), t = le.findTrack(anim, id) as any; if (here) { if (!t) continue; t.keys = t.keys.filter((k: any) => Math.abs(k.frame - at) >= 0.5); if (!t.keys.length) le.dropTrack(anim, id); } else le.setKey(t || le.trackFor(anim, id), at, s.valueNow(v, name)); } }, undefined, "anim");
  return <button type="button" aria-label={`Key: ${list[0].label}`} aria-pressed={here} title={here ? "Take this key away" : moves ? "Put a key here" : "Not in this animation. Click to put a key here"} onClick={click} className={cn("flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground [&_svg]:size-3", moves && "text-sky-400")}><Diamond fill={here ? "currentColor" : "none"} /></button>;
}
function Num({ s, v, name, step = 1, min, max }: { s: Screen; v: Value; name: string; step?: number; min?: number; max?: number }) {
  const key = React.useRef(""); return <div className="flex items-center gap-1"><KeyMark s={s} list={[v]} name={name} /><NumberField value={Math.round(s.valueNow(v, name) * 1000) / 1000} step={step} min={min} max={max} aria-label={v.label} data-value={v.id} onFocus={() => { key.current = gesture(); }} onValue={(x) => s.setValues(`${v.label} of ${name}`, [{ v, name, value: x }], key.current)} className="h-7 text-xs" /></div>;
}
function Colour({ s, c, name, alpha = true }: { s: Screen; c: { label: string; parts: Value[] }; name: string; alpha?: boolean }) {
  const key = React.useRef(""), now = c.parts.map((v) => s.valueNow(v, name)), to = (list: [number, number][]) => s.setValues(`${c.label} of ${name}`, list.filter(([i, x]) => Math.round(now[i]) !== x).map(([i, value]) => ({ v: c.parts[i], name, value })), key.current);
  return <Row label={c.label}><div className="flex items-center gap-1"><KeyMark s={s} list={c.parts.slice(0, alpha ? 4 : 3)} name={name} /><input type="color" aria-label={c.label} value={hex(now)} onFocus={() => { key.current = gesture(); }} onChange={(e) => to([1, 3, 5].map((i, k) => [k, parseInt(e.target.value.slice(i, i + 2), 16)]))} className="h-7 w-10 shrink-0 cursor-pointer rounded border border-input bg-transparent p-0.5" />{alpha && <NumberField value={Math.round(now[3] / 2.55)} min={0} max={100} title="Opacity, in percent" aria-label={`${c.label}, opacity`} onFocus={() => { key.current = gesture(); }} onValue={(x) => to([[3, Math.round(x * 2.55)]])} className="h-7 text-xs" />}</div></Row>;
}
function Nine({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} className="grid w-[66px] grid-cols-3 gap-px rounded border p-0.5">{Array.from({ length: 9 }, (_, i) => <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${["Top", "Middle", "Bottom"][Math.floor(i / 3)]} ${["left", "centre", "right"][i % 3]}`} onClick={() => onChange(i)} className="flex size-5 cursor-pointer items-center justify-center rounded-sm hover:bg-accent"><span className={cn("size-1.5 rounded-full bg-muted-foreground/40", value === i && "size-2.5 bg-primary")} /></button>)}</div>;
}
/** One picture of a material: which file, and how it lies on the part. */
function Shown({ s, material, slot }: { s: Screen; material: number; slot: number }) {
  const m = s.L.materials[material], t = m.textures[slot], swapped = s.pose()?.materials.get(m.name)?.swaps?.[slot], file = swapped || s.L.textures[t.index], files = tplFiles(s), f = files.find((x) => base(x.path).toLowerCase() === String(file).toLowerCase()), pic = f && pictureOf(f.data), wrap = (k: "wrapS" | "wrapT", v: number) => s.change("Repeat the picture", (L) => { L.materials[material].textures[slot][k] = v; }, undefined, "layout");
  const WRAP = [[0, "No"], [1, "Yes"], [2, "Mirrored"]] as const;
  return <div className="flex flex-col gap-1 border-t pt-2 first:border-0 first:pt-0" data-picture-slot={slot}>
    <div className="flex items-center gap-2"><button type="button" disabled={!f} title="Edit this picture" onClick={() => editPictureFile(s.doc.path, f!.path)} className="shrink-0 cursor-pointer">{pic ? <Pixels t={{ ...pic, _rgba: pic.rgba }} className="size-14" /> : <span className="flex size-14 items-center justify-center rounded border text-[10px] text-muted-foreground">none</span>}</button>
      <div className="flex min-w-0 flex-1 flex-col gap-1"><SelectBox value={String(file).toLowerCase()} onChange={(e) => { const to = files.find((x) => base(x.path).toLowerCase() === e.target.value)!; s.change(`Picture of ${m.name}`, (L) => le.setPicture(L, material, slot, base(to.path)), undefined, "layout"); }} disabled={!!swapped} className="h-7 w-full text-xs" aria-label="Which picture">{!f && <option value={String(file).toLowerCase()}>{stem(String(file))} (not in this archive)</option>}{files.map((x) => <option key={x.path} value={base(x.path).toLowerCase()}>{stem(x.path)}</option>)}</SelectBox>
        <div className="flex gap-1"><Button size="sm" variant="secondary" className="h-6 flex-1 px-2 text-[11px]" disabled={!f} data-edit-picture onClick={() => editPictureFile(s.doc.path, f!.path)}><Paintbrush />Edit</Button><Button size="sm" variant="secondary" className="h-6 flex-1 px-2 text-[11px]" disabled={!f} data-replace-picture onClick={() => void replacePictureFile(s.doc, f!.path, f!.path)}><ImageUp />Replace…</Button></div></div></div>
    {swapped && <p className="m-0 text-[11px] text-muted-foreground">This animation swaps the picture at this moment.</p>}
    <details className="text-xs"><summary className="cursor-pointer py-0.5 text-[11px] text-muted-foreground hover:text-foreground">How it lies on the part</summary>{m.srts[slot] && PLACE.map(({ k, step, v }) => <Row key={k} label={v(slot).label}><Num s={s} v={v(slot)} name={m.name} step={step} /></Row>)}
      <Row label="Repeats sideways"><SelectBox value={t.wrapS} onChange={(e) => wrap("wrapS", Number(e.target.value))} className="h-7 w-full text-xs" aria-label="Repeats sideways">{WRAP.map(([x, l]) => <option key={x} value={x}>{l}</option>)}</SelectBox></Row><Row label="Repeats up and down"><SelectBox value={t.wrapT} onChange={(e) => wrap("wrapT", Number(e.target.value))} className="h-7 w-full text-xs" aria-label="Repeats up and down">{WRAP.map(([x, l]) => <option key={x} value={x}>{l}</option>)}</SelectBox></Row></details>
  </div>;
}
function Colours({ s, material }: { s: Screen; material: number }) { const m = s.L.materials[material]; if (!m) return null; return <><Colour s={s} c={LIGHT} name={m.name} /><Colour s={s} c={DARK} name={m.name} />{((m.flags >> 27) & 1) === 1 && <Colour s={s} c={WHOLE} name={m.name} />}</>; }
function TextPart({ s, p }: { s: Screen; p: any }) {
  const key = React.useRef(""), set = (label: string, fn: (q: any) => void, merge?: string) => s.change(label, (L) => fn(le.paneNamed(L, p.name)), merge, "layout"), [fonts, setFonts] = React.useState<string[]>([]); React.useEffect(() => { let on = true; void gameFonts().then((m) => { if (on) setFonts([...m.keys()]); }); return () => { on = false; }; }, [ed.language]); const word = wordOf(useJob(() => gameWords(), [ed.language, ed.version]).value, stem(s.doc.path), p);
  const num = (label: string, get: (q: any) => number, put: (q: any, v: number) => void, step = 1) => <Row label={label}><NumberField value={Math.round(get(p) * 1000) / 1000} step={step} aria-label={label} onFocus={() => { key.current = gesture(); }} onValue={(v) => set(label, (q) => put(q, v), key.current)} className="h-7 text-xs" /></Row>, ink = (label: string, k: "topColor" | "bottomColor") => <Row label={label}><input type="color" aria-label={label} value={hex(p[k])} onFocus={() => { key.current = gesture(); }} onChange={(e) => set(label, (q) => { [1, 3, 5].forEach((i, n) => { q[k][n] = parseInt(e.target.value.slice(i, i + 2), 16); }); }, key.current)} className="h-7 w-10 cursor-pointer rounded border border-input bg-transparent p-0.5" /></Row>;
  const all = [...new Set([...s.L.fonts, ...fonts.filter((f) => !s.L.fonts.some((x: string) => x.toLowerCase() === f))])] as string[];
  return <div className="border-t pt-3"><SectionTitle>Text</SectionTitle>
    {word && <Row wide label="The game writes" text={`The message ${word.name}, in the language that is chosen.`}><div className="flex items-start gap-1.5"><span data-game-writes={word.name} className="min-w-0 flex-1 whitespace-pre-wrap break-words rounded-md border px-2 py-1 text-xs">{readable(word.text, ed.game.id === "smg2" ? "msbt" : "bmg") || word.name}</span><Button size="sm" variant="secondary" className="h-7 px-2 text-[11px]" onClick={() => ed.openText(word.doc, word.name)}><Pencil />Change…</Button></div></Row>}
    <Row wide label="Text in the file" text="Most texts are written by the game while it runs, from its messages: those are changed in Dialogue. This one is seen only where the game writes nothing."><textarea value={p.text} aria-label="Text in the file" rows={2} onFocus={() => { key.current = gesture(); }} onChange={(e) => set(`Text of ${p.name}`, (q) => { q.text = e.target.value.slice(0, 1000); }, key.current)} className="w-full resize-y rounded-md border border-input bg-transparent px-2 py-1 text-xs" /></Row>
    <Row label="Font"><SelectBox value={String(s.L.fonts[p.font])} onChange={(e) => s.change(`Font of ${p.name}`, (L) => { let i = L.fonts.indexOf(e.target.value); if (i < 0) { L.fonts.push(e.target.value); i = L.fonts.length - 1; } le.paneNamed(L, p.name).font = i; }, undefined, "layout")} className="h-7 w-full text-xs" aria-label="Font">{all.map((f) => <option key={f} value={f}>{stem(f)}</option>)}</SelectBox></Row>
    {num("Letter width", (q) => q.fontSize[0], (q, v) => { q.fontSize[0] = v; })}{num("Letter height", (q) => q.fontSize[1], (q, v) => { q.fontSize[1] = v; })}{num("Between letters", (q) => q.charSpace, (q, v) => { q.charSpace = v; })}{num("Between lines", (q) => q.lineSpace, (q, v) => { q.lineSpace = v; })}
    <Row label="Stands"><Nine label="Where the text stands" value={p.textOrigin} onChange={(n) => set(`Place of the text of ${p.name}`, (q) => { q.textOrigin = n; })} /></Row>{ink("Colour above", "topColor")}{ink("Colour below", "bottomColor")}
  </div>;
}

export function Values({ s }: { s: Screen }) {
  useClock(s.clock); const p = s.pane, key = React.useRef("");
  if (!p) return <p className="m-0 p-1 text-xs leading-relaxed text-muted-foreground">Click a part on the screen, or in the list, to change it.</p>;
  const mats = [...new Set(le.materialsOf(p) as number[])], more = mats.flatMap((i) => (s.L.materials[i]?.textures || []).map((_: any, slot: number) => [i, slot] as [number, number])), own = (label: string, fn: (q: any) => void) => s.change(label, (L) => fn(le.paneNamed(L, p.name)), undefined, "layout");
  const rename = async () => { const v = await dialogs.form({ title: "Rename the part", description: "The program of the game looks for some parts by name: its own parts usually have to keep theirs.", fields: [{ key: "name", label: "Name", type: "text", value: p.name }], confirmLabel: "Rename" }), n = v?.name.trim(); if (!n || n === p.name) return; const bad = le.badName(s.L, n, p.name); if (bad) { toast.error(bad); return; } s.change(`Rename ${p.name}`, (L, list) => le.renamePane(L, list, p.name, n)); s.select(n); };
  const row = (id: string) => <Row key={id} label={V[id].label}><Num s={s} v={V[id]} name={p.name} step={V[id].step} min={V[id].min} max={V[id].max} /></Row>, percent = { ...V.alpha, get: (o: any) => V.alpha.get(o) / 2.55, set: V.alpha.set };
  return <div className="flex flex-col gap-3" data-part-values={p.name}>
    <div><div className="flex items-center gap-1"><span className="min-w-0 flex-1 truncate text-[13px] font-semibold" title={p.name}>{p.name}</span>{p.parent && <Button size="icon" variant="ghost" className="size-6" title="Rename…" aria-label="Rename the part" onClick={() => void rename()}><Pencil /></Button>}</div><div className="text-[11.5px] text-muted-foreground">{(le.KIND_TITLE as any)[p.kind]}{languagesAt(p) ? ` · only ${languagesAt(p)}` : ""}{s.now ? ` · changes go to ${s.now.name}, frame ${Math.round(s.clock.frame)}` : ""}</div></div>
    {p.parent && <div>
      {["x", "y", "w", "h", "angle", "sx", "sy"].map(row)}
      <Row label="Opacity"><div className="flex items-center gap-1"><KeyMark s={s} list={[V.alpha]} name={p.name} /><NumberField value={Math.round(s.valueNow(percent, p.name))} min={0} max={100} aria-label="Opacity" title="In percent" onFocus={() => { key.current = gesture(); }} onValue={(x) => s.setValues(`Opacity of ${p.name}`, [{ v: V.alpha, name: p.name, value: Math.round(x * 2.55) }], key.current)} className="h-7 text-xs" /></div></Row>
      <Row label="Shown"><div className="flex items-center gap-1"><KeyMark s={s} list={[V.visible]} name={p.name} /><Checkbox checked={!!s.valueNow(V.visible, p.name)} onCheckedChange={(v) => s.setValues(v ? `Show ${p.name}` : `Hide ${p.name}`, [{ v: V.visible, name: p.name, value: v === true ? 1 : 0 }])} aria-label="Shown" /></div></Row>
      <Row label="Its own point" text="The point that Across and Up say the place of, around which it turns and grows."><div className="pl-6"><Nine label="Its own point" value={p.origin} onChange={(n) => own(`Point of ${p.name}`, (q) => le.setOrigin(q, n))} /></div></Row>
      {p.children.length > 0 && <Row label="Fades its parts" text="Its opacity counts for the parts inside it too."><Checkbox className="ml-6" checked={p.influencedAlpha} onCheckedChange={(v) => own(`Fade of ${p.name}`, (q) => { q.influencedAlpha = v === true; })} aria-label="Fades its parts" /></Row>}
    </div>}
    {more.length > 0 && <div className="border-t pt-3"><SectionTitle>{more.length > 1 ? "Pictures" : "Picture"}</SectionTitle><div className="flex flex-col gap-2">{more.map(([i, slot]) => <Shown key={`${i}|${slot}`} s={s} material={i} slot={slot} />)}</div></div>}
    {p.kind === "txt" && <TextPart s={s} p={p} />}
    {mats.length > 0 && <div className="border-t pt-3"><SectionTitle>Colours</SectionTitle>{mats.length > 1 ? mats.map((i) => <details key={i} className="text-xs"><summary className="cursor-pointer py-1 text-[11px] text-muted-foreground hover:text-foreground">{s.L.materials[i]?.name}</summary><Colours s={s} material={i} /></details>) : <Colours s={s} material={mats[0]} />}
      {(p.kind === "pic" || p.kind === "wnd") && <details className="text-xs"><summary className="cursor-pointer py-1 text-[11px] text-muted-foreground hover:text-foreground">Colour of each corner</summary>{CORNERS.map((c) => <Colour key={c.label} s={s} c={c} name={p.name} />)}</details>}</div>}
  </div>;
}

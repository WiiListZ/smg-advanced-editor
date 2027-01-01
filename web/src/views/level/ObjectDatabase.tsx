// The editor of the object database: what an object is called in the lists, its category, what it does
// and what its options mean. What is written here goes before the community's descriptions.
import * as React from "react";
import { ChevronRight, Download, FileDown, FileUp, PencilLine, Plus, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { InfoTip, SectionTitle } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed, useEditor, type ObjectDoc } from "@/app/editor";
import { ObjectStage } from "@/app/model-stage";
import { NumberField } from "@/app/number-field";
import { api, disk } from "../../../js/api.js";
import { known as knownInfo, objectInfo } from "../../../js/core/names.js";
import { allDocs, docOf, exportDocs, importDocs, ownGroup } from "../../../js/data/object-docs.js";
import { argInfo } from "../../../js/data/fields.js";
import { placesFor } from "../../../js/data/object-groups.js";
import { OWN } from "../../../js/data/own-objects.js";
import { ObjectGrid, ObjectPicture } from "./Catalogue";
import { knownList, ownModels, type Known } from "./browser";

const JSON_FILE = [{ name: "Object descriptions", extensions: ["json"] }], box = "w-full resize-y rounded-md border border-input bg-black/20 px-2 py-1.5 text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring";
/** Is it one of the objects this mod adds? What is written about it then travels with the mod. */
export const ofThisMod = (name: string) => OWN.has(name) || ownModels().includes(name);
/** The category of an object, one of the editor's or one with a name of the person's own. */
export function CategorySelect({ value, onValue, usual, className }: { value: string; onValue: (v: string) => void; usual?: string; className?: string }) {
  const list = placesFor(); if (value && !list.some(([id]) => id === value)) list.unshift([value, value.replace(/^=/, "")]);
  const change = async (v: string) => { if (v !== "+") return onValue(v); const r = await dialogs.form({ title: "New category", description: "It appears in the list of objects, under Custom.", confirmLabel: "Use it", fields: [{ key: "name", label: "Name", type: "text", value: "" }] }); if (r?.name?.trim()) onValue(ownGroup(r.name)); };
  return <SelectBox aria-label="Category" className={cn("h-8 w-full", className)} value={value} onChange={(e) => void change(e.target.value)}>{usual !== undefined && <option value="">Usual ({usual})</option>}{list.map(([id, l]) => <option key={id} value={id}>{l}</option>)}<option value="+">New category…</option></SelectBox>;
}
/** Text that counts when the box is left, or with Enter in a single line. */
function Text({ value, onValue, lines, placeholder, label }: { value: string; onValue: (v: string) => void; lines?: number; placeholder?: string; label: string }) {
  const [draft, setDraft] = React.useState<string | null>(null), latest = React.useRef({ draft, value, onValue }); latest.current = { draft, value, onValue };
  const done = () => { const { draft: d, value: v, onValue: f } = latest.current; if (d !== null && d.trim() !== v) f(d.trim()); };
  React.useEffect(() => done, []); // also when the window closes
  const props = { "aria-label": label, value: draft ?? value, placeholder, onChange: (e: any) => setDraft(e.target.value), onBlur: () => { done(); setDraft(null); } };
  return lines ? <textarea rows={lines} className={box} {...props} /> : <Input className="h-8 text-xs" {...props} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />;
}
type Option = { name: string; text: string; values: [number, string][] };
/** What is known about option i, whoever wrote it. */
function optionOf(name: string, i: number): Option {
  const mine = docOf(name)?.options?.[`Obj_arg${i}`]; if (mine) return { name: mine.name, text: mine.text || "", values: mine.values || [] };
  const own = argInfo(name, i) as any; if (own) return { name: own[0], text: own[1] || "", values: (own[2] || []).map(([v, l]: any) => [Number(v), String(l)]) };
  const f = objectInfo(name, ed.game.id).fields?.[`Obj_arg${i}`], bit = ed.game.id === "smg2" ? 2 : 1, tidy = (t: string) => (t || "").replace(/�/g, "°"); if (!f?.Name || (f.Games && !(f.Games & bit))) return { name: "", text: "", values: [] };
  return { name: tidy(f.Name), text: tidy(f.Description), values: (f.Values || []).filter((x: any) => /^-?\d+$/.test(x.Value)).map((x: any) => [Number(x.Value), tidy(x.Notes)]) };
}
function OptionRow({ o, i, changed, onChange }: { o: Option; i: number; changed: boolean; onChange: (v: Option | null) => void }) {
  const [open, setOpen] = React.useState(false), set = (patch: Partial<Option>) => onChange({ ...o, ...patch });
  return <div className="rounded-md border" data-option={i}>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-accent/40"><ChevronRight className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} /><span className="w-4 shrink-0 tabular-nums text-muted-foreground">{i}</span><span className={cn("min-w-0 flex-1 truncate", !o.name && "text-muted-foreground")}>{o.name || "Nothing known"}</span>{changed && <PencilLine className="size-3 shrink-0 text-muted-foreground" aria-label="Changed by you" />}</button>
    {open && <div className="flex flex-col gap-2 border-t p-2">
      <Text label={`Name of option ${i}`} value={o.name} placeholder="What it is called, e.g. Speed" onValue={(name) => (name ? set({ name }) : onChange(null))} />
      {o.name ? <><Text label={`What option ${i} does`} lines={3} value={o.text} placeholder="What it does, and what the numbers mean" onValue={(text) => set({ text })} />
        <div className="flex flex-col gap-1"><span className="flex items-center gap-1 text-[11px] text-muted-foreground">Choices <InfoTip text="With choices the Inspector shows a list to pick from instead of a number." /></span>
          {o.values.map(([v, l], k) => <div key={k} className="grid grid-cols-[84px_minmax(0,1fr)_24px] items-center gap-1"><NumberField aria-label="Number" value={v} step={1} onValue={(n) => set({ values: o.values.map((x, j) => (j === k ? [Math.round(n), l] : x)) as any })} /><Text label="Meaning" value={l} placeholder="What it means" onValue={(t) => set({ values: o.values.map((x, j) => (j === k ? [v, t] : x)) as any })} /><Button size="icon" variant="ghost" className="size-6" aria-label="Remove the choice" onClick={() => set({ values: o.values.filter((_, j) => j !== k) })}><X className="size-3" /></Button></div>)}
          <Button size="sm" variant="ghost" className="h-7 self-start text-xs" onClick={() => set({ values: [...o.values, [Math.max(-1, ...o.values.map(([v]) => v)) + 1, ""]] })}><Plus />Add a choice</Button></div></> : <p className="m-0 text-[11px] text-muted-foreground">Give it a name first.</p>}
      {changed && <Button size="sm" variant="ghost" className="h-7 self-start text-xs" onClick={() => onChange(null)}><RotateCcw />As it was</Button>}
    </div>}
  </div>;
}
const FROM: Record<string, string> = { community: "from the community's database", editor: "described by the editor", mod: "an object you added", "": "not described yet" };
function OneObject({ o }: { o: Known }) {
  const doc = (docOf(o.name) || {}) as ObjectDoc, base = knownInfo(o.name, ed.game.id), now = objectInfo(o.name, ed.game.id), custom = ofThisMod(o.name), has = !!docOf(o.name);
  const write = (patch: ObjectDoc) => { const next = { ...doc, ...patch }; void ed.describe({ [o.name]: next }, ofThisMod); };
  const option = (i: number, v: Option | null) => { const options = { ...doc.options }; if (v?.name) options[`Obj_arg${i}`] = v; else delete options[`Obj_arg${i}`]; write({ options }); };
  return <aside data-describe={o.name} className="flex min-h-0 w-[400px] shrink-0 flex-col gap-3 text-xs">
    <ObjectStage kind={o.kind} name={o.name} values={o.values} className="h-[clamp(130px,22vh,200px)] w-full shrink-0" fallback={<ObjectPicture o={o} className="size-12 bg-transparent" />} />
    <div className="flex shrink-0 flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground"><span className="font-mono text-foreground">{o.name}</span><span>{custom && base.from !== "mod" ? "an object you added" : FROM[base.from]}</span></div>
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
      <label className="flex flex-col gap-1">Name in the lists<Text key={`${o.name}t`} label="Name in the lists" value={now.title} onValue={(title) => write({ title: title === base.title ? undefined : title })} /></label>
      <div className="flex flex-col gap-1">Category<CategorySelect value={doc.group || ""} usual={custom ? "by its kind" : "by itself"} onValue={(group) => write({ group: group || undefined })} /></div>
      <label className="flex flex-col gap-1">What it is and does<Text key={`${o.name}n`} label="What it is and does" lines={6} value={(now.notes || o.text || "").replace(/�/g, "°")} placeholder="What it does, how to use it, what it needs beside it" onValue={(notes) => write({ notes: notes === base.notes ? undefined : notes })} /></label>
      {["object", "mappart", "child", "gravity", "area", "camarea"].includes(o.kind) && <><SectionTitle className="mb-0 mt-2">Options</SectionTitle><p className="m-0 text-[11px] leading-relaxed text-muted-foreground">The eight numbers of the object, as the Inspector shows them.</p>{Array.from({ length: 8 }, (_, i) => <OptionRow key={`${o.name}${i}`} i={i} o={optionOf(o.name, i)} changed={!!doc.options?.[`Obj_arg${i}`]} onChange={(v) => option(i, v)} />)}</>}
    </div>
    <div className="flex shrink-0 items-center gap-2 border-t pt-2 text-[11px] text-muted-foreground"><span className="min-w-0 flex-1">{custom ? "Saved beside your changes, so it goes where they go." : "Saved on this computer, for everything you edit."}</span><Button size="sm" variant="ghost" className="h-7 text-xs" data-restore-description disabled={!has} onClick={() => void ed.describe({ [o.name]: null }, ofThisMod)}><RotateCcw />Take away my changes</Button></div>
  </aside>;
}
export function ObjectDatabase({ name, kind, close }: { name?: string; kind?: string; close: (v?: any) => void }) {
  useEditor(); const list = knownList(), [picked, setPicked] = React.useState<[string, string] | null>(name ? [kind || "object", name] : null), [busy, setBusy] = React.useState(false);
  const o = picked && (list.find((x) => x.kind === picked[0] && x.name === picked[1]) || list.find((x) => x.name === picked[1]) || { kind: picked[0], name: picked[1], title: ed.objectTitle(picked[1]), text: "", group: "other", in: [], count: 0, values: {}, search: "" }), n = Object.keys(allDocs()).length;
  const load = async () => { const p = await api.openFile(JSON_FILE, "Open descriptions of objects"); if (!p) return; try { const docs = importDocs(new TextDecoder().decode((await disk.read(p))!)), k = Object.keys(docs).length; if (!k) throw new Error("There is nothing in this file"); if (!(await dialogs.confirm({ title: `Take in ${k} ${k === 1 ? "description" : "descriptions"}?`, description: "Objects described both here and in the file take the file's.", confirmLabel: "Take them in" }))) return; await ed.describe(docs as any, ofThisMod); toast.success(`${k} ${k === 1 ? "object" : "objects"} described`); } catch (e) { ed.fail("The descriptions could not be read", e); } };
  const save = async () => { const p = await api.saveFile("object descriptions.json", JSON_FILE, "Save my descriptions"); if (!p) return; try { await disk.write(p, new TextEncoder().encode(exportDocs())); toast.success("Descriptions saved"); } catch (e) { ed.fail("The descriptions could not be saved", e); } };
  return <>
    <DialogHeader><DialogTitle>Object database</DialogTitle><DialogDescription>Names, categories, descriptions and options of the objects, as the editor shows them. They change nothing in the game.</DialogDescription></DialogHeader>
    <div className="flex min-h-0 flex-1 gap-4">
      <div className="flex min-w-0 flex-1 rounded-md border"><ObjectGrid edited columns={4} chosen={o?.name} onPick={(x) => setPicked([x.kind, x.name])} /></div>
      <Grip id="object-database" of="after" gap={4} min={300} />
      {o ? <OneObject key={`${o.kind}${o.name}`} o={o as Known} /> : <div className="flex w-[400px] shrink-0 flex-col items-center justify-center gap-2 rounded-md border p-6 text-center text-xs text-muted-foreground"><PencilLine className="size-6 opacity-60" />Click an object to change its name, its category and what is written about it.</div>}
    </div>
    <DialogFooter className="items-center"><Button size="sm" variant="ghost" disabled={busy} title="The descriptions of over 2,000 objects, written by the community" onClick={async () => { setBusy(true); await ed.syncObjects(); setBusy(false); }}><Download />{ed.databaseReady ? "Update the community's" : "Download the community's"}</Button><Button size="sm" variant="ghost" onClick={() => void load()}><FileUp />Import…</Button><Button size="sm" variant="ghost" className="mr-auto" disabled={!n} onClick={() => void save()}><FileDown />Export mine…</Button><Button onClick={() => close()}>Close</Button></DialogFooter>
  </>;
}

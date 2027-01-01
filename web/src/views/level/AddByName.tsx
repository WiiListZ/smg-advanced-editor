// Adds something by the name the game knows it by: for objects and areas that no list of the editor has.
import * as React from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectBox } from "@/components/ui/select-box";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor, KINDS } from "@/app/editor";
import { VirtualRows } from "@/app/virtual-rows";
import { ObjectStage } from "@/app/model-stage";
import { colorOf } from "../../../js/data/colors.js";
import { FIELDS } from "../../../js/data/fields.js";
import { knownList, type Known } from "./browser";
import { iconOf } from "./icons";

const LISTS = ["object", "area", "camarea", "gravity", "mappart", "child", "sound"] as const;
/** What a name that is in no list looks like it is. */
const guess = (name: string) => ed.factory.get(name) || (/Area\w*$|(Cube|Sphere|Cylinder|Bowl)$/.test(name) ? (/Camera/.test(name) ? "camarea" : "area") : /^Global\w*Gravity/.test(name) ? "gravity" : "object");
export function AddByName({ name: first = "", kind: firstKind, close }: { name?: string; kind?: string; close: (v?: any) => void }) {
  useEditor(); const [text, setText] = React.useState(first), [chosen, setKind] = React.useState<string | null>(firstKind || null), [shape, setShape] = React.useState(0), [state, setState] = React.useState<"object" | "model" | null | undefined>(undefined);
  const name = text.trim(), valid = /^[\x21-\x7e]+$/.test(name), all = knownList(), low = name.toLowerCase(), same = all.filter((o) => o.name === name);
  const kind = chosen || same[0]?.kind || (valid ? guess(name) : "object"), match = same.find((o) => o.kind === kind), shapes = ed.game.id === "smg2" && (kind === "area" || kind === "camarea");
  const like = React.useMemo(() => { const list = all.filter((o) => (!firstKind || o.kind === firstKind) && (!low || o.name.toLowerCase().includes(low))), rank = (o: Known) => (o.name.toLowerCase() === low ? 0 : o.name.toLowerCase().startsWith(low) ? 1 : 2); return list.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)); }, [all, low, firstKind]);
  React.useEffect(() => { let on = true; setState(undefined); if (valid) { const t = setTimeout(() => void ed.knows(name).then((s) => { if (on) setState(s); }), 120); return () => { on = false; clearTimeout(t); }; } }, [name, valid, ed.factory.size]);
  const add = () => { if (valid) close({ kind, name, values: { ...(match?.values || {}), ...(shapes ? { AreaShapeNo: shape } : {}) } }); };
  const says = !name ? "Type the name exactly as the game writes it: capital letters count." : !valid ? "A name has only letters, numbers and signs, without spaces." : state === undefined ? "" : state === "object" ? (same.length ? "The game knows this name." : "The game knows this name, but nobody has written what it does.") : state === "model" ? "There is a model with this name, but the game itself makes no object from it. It needs code that does." : ed.factory.size ? "The game does not know this name, so it leaves it out of the level. It works if code in the mod adds an object called so." : "Whether the game knows this name cannot be checked without the game's folder.";
  return <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={(e) => { e.preventDefault(); add(); }}>
    <DialogHeader><DialogTitle>Add by name</DialogTitle><DialogDescription>For objects and areas that are not in the lists, such as those added by a module.</DialogDescription></DialogHeader>
    <div data-add-name className="flex min-h-0 flex-1 gap-4">
      <div className="flex min-w-0 flex-1 flex-col rounded-md border">
        <div className="shrink-0 border-b p-2"><Input autoFocus aria-label="Name" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, e.g. MirrorArea" className="h-8 font-mono text-xs" /></div>
        {like.length ? <VirtualRows items={like} rowHeight={28} resetKey={low} className="min-h-0 flex-1 overflow-y-auto p-1" row={(o) => { const Icon = iconOf(o.kind, o.name); return <button key={`${o.kind}${o.name}`} type="button" data-known={o.name} onClick={() => { setText(o.name); setKind(o.kind); }} onDoubleClick={() => close({ kind: o.kind, name: o.name, values: o.values })} className={cn("flex h-7 w-full cursor-pointer items-center gap-2 rounded px-2 text-left text-xs hover:bg-accent", o.name === name && o.kind === kind && "bg-accent")}><Icon className="size-3.5 shrink-0" style={{ color: colorOf(o.kind, o) }} /><span className="min-w-0 truncate font-mono text-[11px]">{o.name}</span>{o.title !== o.name && <span className="min-w-0 flex-1 truncate text-right text-[11px] text-muted-foreground">{o.title}</span>}</button>; }} />
          : <div className="px-4 py-8 text-center text-xs text-muted-foreground">No known name is like this one. It can be added all the same.</div>}
      </div>
      <Grip id="add-by-name" of="after" gap={4} min={240} />
      <div className="flex w-[300px] shrink-0 flex-col gap-3 text-xs">
        {valid && (["object", "mappart", "child"].includes(kind) ? state : kind !== "sound") ? <ObjectStage kind={kind} name={name} values={{ ...match?.values, ...(shapes ? { AreaShapeNo: shape } : {}) }} className="h-[200px] w-full shrink-0" fallback={<span className="text-muted-foreground">Nothing to show</span>} /> : null}
        <p data-name-state={state || ""} className="m-0 min-h-8 leading-relaxed text-muted-foreground">{says}</p>
        <div className="grid grid-cols-[72px_1fr] items-center gap-2"><Label className="text-xs">Add it as</Label><SelectBox aria-label="Add it as" value={kind} onChange={(e) => setKind(e.target.value)} className="h-8">{LISTS.map((k) => <option key={k} value={k}>{KINDS[k].one}</option>)}</SelectBox>
          {shapes && <><Label className="text-xs">Shape</Label><SelectBox aria-label="Shape" value={String(shape)} onChange={(e) => setShape(Number(e.target.value))} className="h-8">{(FIELDS as any).AreaShapeNo.options.map(([v, l]: any) => <option key={v} value={v}>{l}</option>)}</SelectBox></>}</div>
        <p className="m-0 leading-relaxed text-muted-foreground">{KINDS[kind as "object"].text}</p>
      </div>
    </div>
    <DialogFooter><Button type="button" variant="outline" onClick={() => close()}>Cancel</Button><Button type="submit" data-add-named disabled={!valid}><Plus />Add</Button></DialogFooter>
  </form>;
}

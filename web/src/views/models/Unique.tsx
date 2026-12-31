// A change of the look of an object: for every one like it, or only for the ones chosen, which get a
// copy of the object of their own.
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed, type Entry } from "@/app/editor";
import { needMod } from "@/app/media";
import { classOf, copyObject, freeName, isOwn, validName } from "../../../js/core/new-model.js";
import { setOption } from "../../../js/core/scripts.js";
import { OWN } from "../../../js/data/own-objects.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { knownObjects } from "../../../js/data/known-objects.js";
import { ObjectPicture } from "../level/Catalogue";

/** Objects for which "every one" was the answer, until the editor is closed. */
const every = new Set<string>(), keyOf = (name: string) => `${ed.mod?.path}|${name}`.toLowerCase();
/** Whether a change to this model should ask first which objects it is for. own: the mod added it. */
export function mustAsk(name: string, own: boolean) {
  const path = `objectdata/${name}.arc`.toLowerCase(), doc = ed.game.docs.get(path);
  return !own && ed.settings.askUnique !== false && !every.has(keyOf(name)) && !ed.game.modFiles.has(path) && !doc?.dirty;
}
/** Asks when it has to. Returns the model to change: the same one, a new copy, or null when cancelled. */
export async function chooseScope(name: string, entries: Entry[] = []): Promise<string | null> {
  if (!needMod()) return null; if (!mustAsk(name, await isOwn(ed.game, name))) return name;
  const r = await dialogs.open<{ all?: boolean; name?: string }>("uniqueObject", { name, entries }); if (!r) return null; if (r.all) { every.add(keyOf(name)); return name; } return r.name!;
}
/** Whether other objects stand on the same collision: in this galaxy, or in the rest of the game. */
export async function sharesCollision(e: Entry) {
  const archive = modelNameOf(e.row.name) || e.row.name; if (placesHere(e.row.name) > 1) return true; if (await isOwn(ed.game, archive)) return false;
  return knownObjects(ed.game.id).reduce((n: number, o: any) => n + ((modelNameOf(o.name) || o.name) === archive ? o.count : 0), 0) > 1;
}
/** Before the collision of an object changes. true: its model as it is; a name: the copy it became; null when cancelled. */
export async function collisionScope(e: Entry): Promise<string | true | null> {
  const name = modelNameOf(e.row.name) || e.row.name, key = `${keyOf(name)}|collision`; if (every.has(key) || !(await sharesCollision(e))) return true;
  const r = await dialogs.open<{ all?: boolean; name?: string }>("uniqueObject", { name, entries: [e], about: "collision" }); if (!r) return null; if (r.all) { every.add(key); return true; } return r.name!;
}
/** The same for a model opened by its name. from: the objects of the galaxy it was opened from. */
export async function modelCollisionScope(name: string, from: Entry[] = []): Promise<string | true | null> {
  if (!needMod()) return null; const key = `${keyOf(name)}|collision`; if (every.has(key) || !mustAsk(name, await isOwn(ed.game, name))) return true;
  const own = from.filter((e) => (modelNameOf(e.row.name) || e.row.name) === name); if (!(await sharedByName(name, own.length))) return true;
  const r = await dialogs.open<{ all?: boolean; name?: string }>("uniqueObject", { name, entries: own, about: "collision" }); if (!r) return null; if (r.all) { every.add(key); return true; } return r.name!;
}
/** Whether more objects than these stand on the collision of a model. */
export async function sharedByName(name: string, these = 0) { return !(await isOwn(ed.game, name)) && knownObjects(ed.game.id).reduce((n: number, o: any) => n + ((modelNameOf(o.name) || o.name) === name ? o.count : 0), 0) > these; }
const placesHere = (name: string) => [...(ed.viewport?.entries.values() || [])].filter((e: any) => e.row?.name === name && e.kind !== "point").length;
/** Makes the copy without asking anything else, and opens it. */
export async function makeUnique(name: string, entries: Entry[] = []) {
  if (!needMod()) return; const model = modelNameOf(name) || name, r = await dialogs.open<{ name?: string }>("uniqueObject", { name: model, entries, only: true }); if (!r?.name) return;
  toast.success(`${r.name} is ready`, { description: entries.length ? "It has a model of its own now. Paint it, or change its textures and materials." : "Find it in Add › Object, under Custom.", action: { label: "Paint it", onClick: () => ed.openTextures(r.name!, entries) } }); if (ed.workspace === "models") ed.openModel(r.name, entries);
}

export function UniqueObject({ name, entries = [], only, about = "look", close }: { name: string; entries?: Entry[]; only?: boolean; about?: "look" | "collision"; close: (v?: any) => void }) {
  const object = entries[0]?.row.name || name, title = ed.objectTitle(object), n = entries.length, here = React.useMemo(() => placesHere(object), [object]), its = about === "collision" ? "collision" : "model and textures";
  const info = useJob(async () => ({ list: await classOf(ed.game, object), free: await freeName(ed.game, name) }), [object]).value, script = OWN.get(object) ? ed.game.scripts.get(object) : null, coded = !!info && !info.list && !script, syati = coded && ed.game.id === "smg2";
  const [which, setWhich] = React.useState<"one" | "code" | "all">("one"), [wanted, setWanted] = React.useState<string | null>(null), [busy, setBusy] = React.useState(false), to = (wanted ?? info?.free ?? "").trim(), bad = which !== "all" && !validName(to);
  const us = n > 1 ? `Only these ${n}` : n ? "Only this one" : "A copy of its own";
  const done = async () => {
    if (which === "all") { close({ all: true }); return; } if (which === "code" && !(await ed.ensureMod())) return; setBusy(true);
    try {
      const moved = entries.filter((e) => e.row.name === object), copy = script && ed.game.scripts.file(to, script.pack); // a script's object is copied with its script
      await copyObject(ed.game, name, to, { label: `Unique ${title}`, also: moved.length || copy ? { targets: [...moved.map((e) => e.table), ...(copy ? [copy] : [])], fn: () => { for (const e of moved) e.row.name = to; if (copy) copy.text = setOption(script.text, "model", to); } } : null } as any); ed.library.planets = null;
      if (which === "code") await ed.updateMod({ unique: { ...ed.mod!.info.unique, [to]: object }, syati: { ...ed.mod!.info.syati, on: true } }); ed.viewport?.sync?.(); close({ name: to });
    } catch (e) { ed.fail("The copy could not be made", e); setBusy(false); }
  };
  const choices: [typeof which, string, string][] = [
    ["one", coded ? `${us}, as scenery` : us, script ? `${n ? "Becomes" : "Makes"} a copy of the script with a model of its own. The others stay as they are.` : coded ? `The game knows what a ${title} does by its name. A copy has another name: it looks the same and can be touched, but it stands still and does nothing by itself.` : `${n ? `Becomes a copy with its own ${its}.` : "Makes a new object with its own model and textures."} The others stay as they are, and the copy works in the same way.`],
    ...(syati ? [["code", `${us}, that still works`, "The copy does everything the first one does. The editor writes the code it needs and puts it into the mod."] as [typeof which, string, string]] : []),
    ...(only ? [] : [["all", `Every ${title}`, `${here > n ? `${here} in this galaxy, and all` : "All"} the others in the game.`] as [typeof which, string, string]]),
  ];
  return <>
    <DialogHeader><DialogTitle>{only ? `A ${title} of its own` : `Which ${title} changes?`}</DialogTitle><DialogDescription>{only ? "It can be changed without touching the others." : about === "collision" ? "Objects of the same kind share one collision, in every galaxy." : "Objects of the same kind share one model."}</DialogDescription></DialogHeader>
    <div className="flex items-start gap-4"><ObjectPicture o={{ kind: "object", name }} className="h-24 w-28 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-2" role="radiogroup">{choices.map(([id, label, text]) => <button key={id} type="button" role="radio" aria-checked={which === id} data-unique={id} onClick={() => setWhich(id)} className={cn("flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-left hover:bg-accent", which === id && "border-foreground/50 bg-accent")}><span className={cn("mt-0.5 size-3.5 shrink-0 rounded-full border border-muted-foreground", which === id && "border-[4px] border-foreground")} /><span><span className="block text-[13px] font-medium">{label}</span><span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted-foreground">{text}</span></span></button>)}</div></div>
    {which !== "all" && <div className="grid grid-cols-[112px_1fr] items-center gap-4"><span className="text-xs">Its name</span><Input value={wanted ?? info?.free ?? ""} onChange={(e) => setWanted(e.target.value)} className={cn("h-8 font-mono text-xs", info && bad && "border-red-500")} aria-label="Name of the copy" data-unique-name />{info && bad && <p className="col-start-2 m-0 text-[11px] text-red-400">Use 2 to 31 letters, digits and _, starting with a letter.</p>}</div>}
    <DialogFooter><Button variant="outline" onClick={() => close()}>Cancel</Button><Button data-unique-go disabled={!info || bad || busy} onClick={() => void done()}>{which === "all" ? "Change every one" : "Make the copy"}</Button></DialogFooter>
  </>;
}

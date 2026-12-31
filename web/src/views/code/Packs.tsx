// Packs of scripts: made here, turned on and off, given to others as one .zip and taken from them.
import * as React from "react";
import { Boxes, FileCode2, FileDown, FolderOpen, ListPlus, MoreHorizontal, Pencil, Plus, Trash2, TriangleAlert, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { PanelHead, SectionTitle } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { bytesOf, FILE_STATE, filesEdit, filesOf, meetFiles, type MetFile } from "@/app/pack-files";
import { api, disk } from "../../../js/api.js";
import { compile } from "../../../js/lua/compile.js";
import { meetPack, usesOf, withNeeded, zipOfPack } from "../../../js/core/script-files.js";
import { clashesNow, clashText, makes } from "./make-code";
import { known } from "./ScriptFiles";
import { KINDS, openPack, openScript, packRenamed, Sign } from "./Scripts";

const many = (n: number, one = "script") => `${n} ${n === 1 ? one : `${one}s`}`, scripts = () => ed.game?.scripts, box = "min-h-0 w-full rounded-md border border-input bg-black/20 px-2.5 py-1.5 text-xs leading-relaxed shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const line = "flex min-h-11 items-center gap-3 border-b px-3 py-1.5 last:border-b-0";

// ---- Making one, and what is in it
function Pickable({ list, on, set, empty }: { list: any[]; on: Set<string>; set: (s: Set<string>) => void; empty?: string }) {
  if (!list.length) return <p className="m-0 rounded-md border px-3 py-3 text-xs text-muted-foreground">{empty}</p>;
  return <div className="max-h-[300px] overflow-y-auto rounded-md border" data-pack-choices>{list.map((f) => <label key={f.path} className={cn(line, "cursor-pointer hover:bg-accent/40")} data-choose-script={f.name}><Checkbox checked={on.has(f.path)} onCheckedChange={(x) => { const s = new Set(on); if (x === true) s.add(f.path); else s.delete(f.path); set(s); }} aria-label={f.name} /><Sign kind={f.kind} name={f.name} className="size-8 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{f.name}</span><span className="block truncate text-[11px] text-muted-foreground">{f.pack ? `Now in ${f.pack}` : f.notes || KINDS[f.kind]}</span></span></label>)}</div>;
}
export function NewPack({ chosen = [], close }: { chosen?: string[]; close: (v?: any) => void }) {
  const s = scripts(), loose: any[] = s.list.filter((f: any) => !f.pack), [name, setName] = React.useState(""), [author, setAuthor] = React.useState<string>(ed.mod?.info.author || ""), [version, setVersion] = React.useState("1.0"), [description, setDescription] = React.useState(""), [on, setOn] = React.useState(() => new Set(loose.filter((f) => chosen.includes(f.name)).map((f) => f.path))), wrong = name ? s.packProblem(name.trim()) : "";
  const make = () => { const n = name.trim(); if (!n || wrong) return; s.makePack(n, { version: version.trim(), author: author.trim(), description: description.trim() }, loose.filter((f) => on.has(f.path))); close(n); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); make(); }} className="flex min-h-0 flex-col gap-3.5">
      <DialogHeader><DialogTitle>New pack</DialogTitle><DialogDescription>A folder of scripts that belong together. You can turn it on and off, and give it to others as one file.</DialogDescription></DialogHeader>
      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_84px] gap-3 text-xs font-medium">
        <label className="flex flex-col gap-1">Name<Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="My enemies" aria-label="Name of the pack" className="font-normal" /></label>
        <label className="flex flex-col gap-1">Author<Input value={author} onChange={(e) => setAuthor(e.target.value)} aria-label="Author" className="font-normal" /></label>
        <label className="flex flex-col gap-1">Version<Input value={version} onChange={(e) => setVersion(e.target.value)} aria-label="Version" className="font-normal" /></label>
      </div>
      {wrong && <p className="m-0 -mt-2 text-xs text-red-300">{wrong}</p>}
      <label className="flex flex-col gap-1 text-xs font-medium">Description<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} aria-label="Description" placeholder="What it adds to the game" className={cn(box, "resize-y font-normal")} /></label>
      {loose.length > 0 && <div className="flex min-h-0 flex-col gap-1.5"><span className="text-xs font-medium">Scripts to put in it</span><Pickable list={loose} on={on} set={setOn} /></div>}
      <DialogFooter><Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!name.trim() || !!wrong} data-make-pack>Make the pack</Button></DialogFooter>
    </form>
  );
}
export async function newPack(chosen: string[] = []) { scripts().flush(); const n = await dialogs.open<string>("newPack", { chosen }); if (n) openPack(n); }
/** Adds scripts that are here already to a pack. */
export function AddToPack({ pack, close }: { pack: string; close: (v?: any) => void }) {
  const s = scripts(), list: any[] = s.list.filter((f: any) => f.pack !== pack), [on, setOn] = React.useState(() => new Set<string>());
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!on.size) return; s.move(list.filter((f) => on.has(f.path)), pack); close(true); }} className="flex min-h-0 flex-col gap-3.5">
      <DialogHeader><DialogTitle>Add scripts to {pack}</DialogTitle><DialogDescription>They move into the pack. What is in the galaxies stays as it is.</DialogDescription></DialogHeader>
      <Pickable list={list} on={on} set={setOn} empty="Every script is in this pack already." />
      <DialogFooter><Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!on.size} data-add-to-pack>{on.size ? `Add ${many(on.size)}` : "Nothing chosen"}</Button></DialogFooter>
    </form>
  );
}
/** Asks which pack a script goes to. */
export async function moveScript(file: any) {
  const s = scripts(), v = await dialogs.form({ title: `Move ${file.name}`, confirmLabel: "Move", fields: [{ key: "to", label: "To", type: "select", value: file.pack ? "" : s.packs[0]?.name || "+", options: [...(file.pack ? [["", "No pack"]] : []), ...s.packs.filter((p: any) => p.name !== file.pack).map((p: any) => [p.name, p.name]), ["+", "A new pack…"]] as [string, string][] }] }); if (!v) return;
  if (v.to === "+") { if (file.pack) { const n = await dialogs.open<string>("newPack", {}); if (n) s.move([file], n); } else await newPack([file.name]); } else s.move([file], v.to);
}
/** The page and the list follow the new name. Gives back what is wrong with it, or "". */
function callPack(name: string, to: string): string { if (to === name) return ""; const s = scripts(), wrong = s.packProblem(to, name); if (wrong) return wrong; s.flush(); s.renamePack(name, to); packRenamed(name, to); return ""; }
export async function renamePack(name: string) {
  const v = await dialogs.form({ title: `Rename ${name}`, confirmLabel: "Rename", fields: [{ key: "name", label: "Name", type: "text", value: name }] }), to = String(v?.name || "").trim(); if (!v) return; const wrong = callPack(name, to); if (wrong) toast.error(wrong); else openPack(to);
}
export async function removePack(name: string) {
  const p = scripts().pack(name); if (!p) return; const n = p.scripts.length; if (!n) { scripts().removePack(name, false); return; }
  const how = await dialogs.choose({ title: `Delete the pack ${name}?`, description: `It has ${many(n)}. They can stay, in no pack, or go with it. Models that came with it stay under Models. You can undo this until you close the editor.`, confirmLabel: `Delete the ${n === 1 ? "script" : "scripts"} too`, otherLabel: `Keep the ${n === 1 ? "script" : "scripts"}`, destructive: true }); if (how) scripts().removePack(name, how === "other");
}
/** Turns it on or off, and says what that means for the open galaxy and for the scripts that use it. */
export function turnPack(name: string, on: boolean) {
  const s = scripts(), before = new Set(s.broken.map((f: any) => f.name)); s.flush(); s.turn(name, on); if (on) return; const left = s.broken.filter((f: any) => !before.has(f.name)).map((f: any) => f.name), here = placedOf(s.pack(name));
  if (left.length || here) toast(`${name} is off`, { description: [left.length ? `${left.join(", ")} ${left.length === 1 ? "uses" : "use"} it and ${left.length === 1 ? "stays" : "stay"} out of the game too.` : "", here ? `The open galaxy has ${many(here, "object")} of it, which the game will not know.` : ""].filter(Boolean).join(" ") });
}
const placedOf = (pack: any) => { if (!ed.stage || !pack) return 0; const names = new Set(pack.scripts.flatMap(makes)); return (ed.stage as any).items().filter((i: any) => names.has(i.row.name)).length; };

/** What the pack asks of scripts that are not in it, and who outside asks for its own. */
function ties(pack: any) { const all: any[] = scripts().list, own = new Set(pack.scripts), names = new Set(pack.scripts.map((f: any) => f.name)); return { uses: [...new Set<string>(pack.scripts.flatMap((f: any) => usesOf(f.text)))].filter((n) => !names.has(n)).map((n) => ({ name: n, file: scripts().get(n) })), usedBy: all.filter((f) => !own.has(f) && usesOf(f.text).some((n: string) => names.has(n))) }; }

/** The name is also the folder of the pack: it changes when it is whole, not with every letter. */
function PackName({ name }: { name: string }) {
  const [text, setText] = React.useState(name), wrong = text.trim() === name ? "" : scripts().packProblem(text.trim(), name); React.useEffect(() => setText(name), [name]);
  const keep = () => { if (!wrong) { setText(text.trim()); callPack(name, text.trim()); } };
  return <label className="col-span-2 flex flex-col gap-1 text-muted-foreground">Name<Input value={text} maxLength={40} onChange={(e) => setText(e.target.value)} onBlur={() => { if (wrong) setText(name); else keep(); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); keep(); } else if (e.key === "Escape" && text !== name) { e.preventDefault(); e.stopPropagation(); setText(name); } }} aria-label="Name" aria-invalid={!!wrong} data-pack-name className="h-8 text-xs text-foreground" />{wrong ? <span className="text-red-300" data-pack-name-wrong>{wrong}</span> : text.trim() !== name && <span>Enter renames it.</span>}</label>;
}
export function PackPage({ name }: { name: string }) {
  useEditor(); const s = scripts(), p = s.pack(name); if (!p) return null; const { uses, usedBy } = ties(p), files = filesOf(p), here = placedOf(p), names = new Set(p.scripts.map((f: any) => f.name)), clash = clashesNow().filter((c) => names.has(c.a) || names.has(c.b));
  const set = (key: string, v: string) => s.setPack(name, { [key]: v }, `Pack ${name}`, `pack:${name}:${key}`);
  const tie = (l: { name: string; file: any }[]) => l.map((x, i) => <React.Fragment key={x.name}>{i > 0 && ", "}{x.file ? <><button type="button" className="cursor-pointer text-foreground hover:underline" onClick={() => openScript(x.file)}>{x.name}</button>{x.file.pack ? ` (${x.file.pack}${x.file.on ? "" : ", off"})` : ""}</> : <span className="text-red-300">{x.name} (not here)</span>}</React.Fragment>);
  return (
    <div className="flex h-full min-h-0 flex-col" data-pack-page={name}>
      <PanelHead icon={Boxes} title={name}>
        <Button size="sm" variant="ghost" className="h-7 text-xs" data-export-pack onClick={() => void exportPack(name)}><FileDown />Export…</Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={async () => { try { if (!(await ed.ensureMod())) return; await s.writeOut(); await api.reveal(`${ed.game.overlay.home}/scripts/${name}`); } catch (e) { ed.fail("The folder did not open", e); } }}><FolderOpen />Show the folder</Button>
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label="More"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => void renamePack(name)}><Pencil />Rename…</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void removePack(name)}><Trash2 />Delete…</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
      </PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto"><div className="flex max-w-[760px] flex-col gap-6 p-5 text-xs">
        <label className="flex cursor-pointer items-center gap-3"><Switch checked={p.on} onCheckedChange={(on) => turnPack(name, on)} aria-label={`Use ${name}`} data-pack-on /><span><span className="block text-[13px] font-medium">{p.on ? "In the game" : "Off"}</span><span className="block text-muted-foreground">{p.on ? "Its scripts go into the build, and its objects are under Add." : "It stays here with everything in it, but nothing of it goes into the game."}</span></span></label>
        <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-3">
          <PackName name={name} />
          <label className="flex flex-col gap-1 text-muted-foreground">Author<Input value={p.info.author} onChange={(e) => set("author", e.target.value)} aria-label="Author" className="h-8 text-xs text-foreground" /></label>
          <label className="flex flex-col gap-1 text-muted-foreground">Version<Input value={p.info.version} onChange={(e) => set("version", e.target.value)} aria-label="Version" className="h-8 text-xs text-foreground" /></label>
          <label className="col-span-2 flex flex-col gap-1 text-muted-foreground">Description<textarea value={p.info.description} onChange={(e) => set("description", e.target.value)} rows={3} aria-label="Description" className={cn(box, "resize-y text-foreground")} /></label>
        </div>
        <section>
          <SectionTitle action={<span className="flex gap-1"><Button size="sm" variant="ghost" className="h-7 text-xs" data-new-in-pack onClick={async () => { const n = await dialogs.open<string>("newScript", { pack: name }); if (n) openScript(n); }}><Plus />New script</Button><Button size="sm" variant="ghost" className="h-7 text-xs" data-add-scripts onClick={() => void dialogs.open("addToPack", { pack: name })}><ListPlus />Add scripts…</Button></span>}>Scripts</SectionTitle>
          {!p.scripts.length ? <p className="m-0 rounded-md border px-3 py-3 text-muted-foreground">Nothing in it yet. Write a new script, or add some you have. You can also drag them onto the pack in the list.</p>
            : <div className="rounded-md border">{p.scripts.map((f: any) => { const bad = f.result.errors.length, other = s.doubleOf(f); return <div key={f.path} className={cn(line, "group py-1 pr-2 hover:bg-accent/40")}><button type="button" onClick={() => openScript(f)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"><Sign kind={f.kind} name={f.name} className="size-8 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.name}</span><span className={cn("block truncate text-[11px] text-muted-foreground", (bad > 0 || other) && "text-red-300")}>{bad ? many(bad, "mistake") : other ? `${other.pack || "No pack"} has a script with this name: this one stays out of the game` : f.notes || KINDS[f.kind]}</span></span></button><Button size="icon" variant="ghost" className="size-7 opacity-0 focus-visible:opacity-100 group-hover:opacity-100" title="Take it out of the pack" aria-label={`Take ${f.name} out of the pack`} onClick={() => s.move([f], "")}><X /></Button></div>; })}</div>}
        </section>
        {clash.map((c) => <p key={`${c.a}|${c.b}`} className="m-0 flex items-start gap-2 leading-relaxed" data-pack-clash><TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-300" />{clashText(c)}</p>)}
        {(uses.length > 0 || usedBy.length > 0 || files.length > 0 || here > 0) && <dl className="m-0 grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 text-muted-foreground">
          {uses.length > 0 && <><dt>Needs</dt><dd className="m-0">{tie(uses)}</dd></>}{usedBy.length > 0 && <><dt>Used by</dt><dd className="m-0">{tie(usedBy.map((f) => ({ name: f.name, file: f })))}</dd></>}
          {here > 0 && <><dt>In the open galaxy</dt><dd className="m-0 text-foreground">{many(here, "object")}</dd></>}{files.length > 0 && <><dt>Goes along with it</dt><dd className="m-0 text-foreground" data-pack-files>{files.map((f) => f.replace(/^ObjectData\/(.+)\.arc$/, "$1")).join(", ")}</dd></>}
        </dl>}
      </div></div>
    </div>
  );
}

// ---- Out
export async function exportPack(name: string) {
  const s = scripts(); s.flush(); const p = s.pack(name); if (!p) return; if (!p.scripts.length) { toast("There is nothing in this pack yet"); return; }
  const all = new Map<string, string>(s.list.map((f: any) => [f.name, f.text])), own = p.scripts.map((f: any) => f.name), more = withNeeded(own, all).filter((n: string) => !own.includes(n)); let names = own;
  if (more.length) { const how = await dialogs.choose({ title: `${name} uses scripts that are not in it`, description: `${more.join(", ")}: without ${more.length === 1 ? "it" : "them"}, the pack does not work for others.`, confirmLabel: `Put ${more.length === 1 ? "it" : "them"} in the file too`, otherLabel: "Leave them out" }); if (!how) return; if (how === "confirm") names = [...own, ...more]; }
  try {
    const files = await bytesOf(filesOf({ info: p.info, scripts: names.map((n) => s.get(n)) })), zip = zipOfPack({ name, info: p.info, scripts: names.map((n) => ({ name: n, text: all.get(n)! })), files }), path = await api.saveFile(zip.name, [{ name: "Pack of scripts (zip)", extensions: ["zip"] }], "Export the pack"); if (!path) return;
    await disk.write(path, zip.data); toast.success(`${name} exported`, { description: `${many(names.length)}${files.length ? ` and ${many(files.length, "file")} of its own` : ""}.`, action: { label: "Show", onClick: () => void api.reveal(path) } });
  } catch (e) { ed.fail("The pack could not be written", e); }
}

// ---- In
export interface InPack { name: string; info: any; scripts: { name: string; text: string; from: string }[]; files: { path: string; data: Uint8Array }[] }
export async function importPack(pack: InPack) { const files = await meetFiles(pack.files); return dialogs.open("importPack", { pack, files }); }
export const freeName = (name: string) => { const s = scripts(); if (!s.packProblem(name)) return name; for (let n = 2; ; n++) { const x = `${name.slice(0, 36)} ${n}`; if (!s.packProblem(x)) return x; } };
/** Which files go in unless the person says otherwise: never over something of the mod. */
export const usual = (files: MetFile[], update = false) => new Set(files.filter((f) => f.state === "new" || f.state === "game" || (update && f.state === "mine")).map((f) => f.path));
export function FileChoices({ files, on, set }: { files: MetFile[]; on: Set<string>; set: (s: Set<string>) => void }) {
  return <div className="max-h-40 shrink-0 overflow-y-auto rounded-md border" data-pack-disc>{files.map((f) => { const off = f.state === "same" || f.state === "broken"; return <label key={f.path} className={cn("flex min-h-9 items-center gap-3 border-b px-3 py-1 text-xs last:border-b-0", !off && "cursor-pointer hover:bg-accent/40")} data-disc-file={f.path} data-state={f.state}><Checkbox disabled={off} checked={!off && on.has(f.path)} onCheckedChange={(x) => { const s = new Set(on); if (x === true) s.add(f.path); else s.delete(f.path); set(s); }} aria-label={f.path} /><span className="min-w-0 flex-1 truncate font-mono text-[11.5px]">{f.path}</span><span className={cn("shrink-0 text-[11px] text-muted-foreground", (f.state === "mine" || f.state === "game") && "text-amber-200", f.state === "broken" && "text-red-300")}>{FILE_STATE[f.state]}</span></label>; })}</div>;
}
export function ImportPack({ pack, files, close }: { pack: InPack; files: MetFile[]; close: (v?: any) => void }) {
  const s = scripts(), mine = React.useMemo(() => s.packs.find((p: any) => p.name.toLowerCase() === pack.name.toLowerCase()) || null, [pack]), [both, setBoth] = React.useState(false), name: string = mine && !both ? mine.name : mine ? freeName(pack.name) : pack.name, update = !!mine && !both;
  const { rows, gone } = React.useMemo(() => meetPack(pack.scripts, s, name, known() as any) as { rows: any[]; gone: any[] }, [pack, name]), [on, setOn] = React.useState(() => usual(files, update)); React.useEffect(() => setOn(usual(files, update)), [update]);
  const looks = React.useMemo(() => new Map(rows.map((r) => [r.name, compile(r.as, r.text, { modules: [...s.modules, ...rows.map((x) => x.as)].filter((n) => n !== r.as) } as any) as any])), [rows]), here = new Set([...s.list.map((f: any) => f.name), ...rows.map((r) => r.as)]), needs = [...new Set(rows.flatMap((r) => usesOf(r.text)).filter((n) => !here.has(n)))];
  const nothing = update && !gone.length && rows.every((r) => r.state === "same") && !on.size && mine.info.version === pack.info.version, [busy, setBusy] = React.useState(false);
  const bring = async () => {
    setBusy(true); try {
      const take = files.filter((f) => on.has(f.path)), also = await filesEdit(take), kept = rows.filter((r) => r.state !== "there"), info = { ...pack.info, files: [...new Set([...(update ? mine.info.files : []), ...files.filter((f) => on.has(f.path) || f.state === "same").map((f) => f.path)])] };
      s.bringPack(name, info, kept, { gone: [...gone, ...kept.filter((r) => r.state === "free").map((r) => r.other)], also }); close(name); openPack(name); const bad = kept.filter((r) => looks.get(r.name).errors.length).length;
      toast.success(update ? `${name} is up to date` : `${name} is here`, { description: bad ? `${bad === 1 ? "One script has" : `${bad} scripts have`} mistakes and stays out of the build until they are corrected.` : "Ctrl+Z takes it back." });
    } catch (e) { ed.fail("The pack was not imported", e); setBusy(false); }
  };
  const says = (r: any) => { const l = looks.get(r.name), bad = l.errors.length; return r.state === "same" ? "No change" : bad ? `${many(bad, "mistake")}, line ${l.errors[0].line}: ${l.errors[0].message}` : r.state === "changed" ? "Takes the place of yours" : r.state === "free" ? "You have it in no pack: it goes into this one" : r.state === "there" ? `You have it in ${r.other.pack}, which stays as it is` : r.state === "taken" ? `${r.other ? `You have another ${r.name}` : `The game has an object named ${r.name}`}: this one gets another name` : l.info?.mod ? "In the whole game" : l.info?.module ? "Used by other scripts" : "An object"; };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!nothing && !busy) void bring(); }} className="flex min-h-0 flex-col gap-4" data-import-pack={pack.name}>
      <DialogHeader><DialogTitle>{update ? `Update ${name}` : `Import ${name}`}</DialogTitle><DialogDescription>{[pack.info.version && `Version ${pack.info.version}.`, pack.info.author && `By ${pack.info.author}.`].filter(Boolean).join(" ")} Nothing changes until you go on, and it is one step to undo.</DialogDescription></DialogHeader>
      {pack.info.description && <p className="m-0 max-h-24 overflow-y-auto whitespace-pre-line text-xs leading-relaxed">{pack.info.description}</p>}
      {mine && <label className="flex items-center gap-3 text-xs">You have {mine.name}{mine.info.version ? ` ${mine.info.version}` : ""} already<SelectBox value={both ? "both" : "update"} onChange={(e) => setBoth(e.target.value === "both")} className="h-7 w-52 text-xs" aria-label="What to do with yours"><option value="update">Bring mine up to date</option><option value="both">Keep both</option></SelectBox></label>}
      <div className="min-h-0 flex-1 overflow-y-auto rounded-md border" data-pack-rows>{rows.map((r) => { const l = looks.get(r.name), bad = l.errors.length > 0; return <div key={r.name} className={line} data-pack-row={r.name} data-state={r.state}><Sign kind={l.info?.mod ? "mod" : l.info?.module ? "module" : "object"} name={l.info?.options.model} className="size-8 shrink-0" /><span className="min-w-0 flex-1"><span className="block truncate font-mono text-xs">{r.as}</span><span className={cn("block truncate text-[11px] text-muted-foreground", bad && r.state !== "same" && "text-red-300")}>{says(r)}</span></span></div>; })}{gone.map((f) => <div key={f.path} className={line} data-pack-gone={f.name}><Sign kind={f.kind} name={f.name} className="size-8 shrink-0 opacity-50" /><span className="min-w-0 flex-1"><span className="block truncate font-mono text-xs line-through opacity-70">{f.name}</span><span className="block text-[11px] text-muted-foreground">Not in this version: it is deleted</span></span></div>)}{!rows.length && <p className="m-0 px-3 py-3 text-xs text-muted-foreground">There are no scripts in it.</p>}</div>
      {files.length > 0 && <div className="flex shrink-0 flex-col gap-1.5 text-xs"><span className="font-medium">Files for the game</span><FileChoices files={files} on={on} set={setOn} /></div>}
      {needs.length > 0 && <p className="m-0 flex items-start gap-2 text-xs text-muted-foreground"><TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-300" />It uses {needs.join(", ")}, which {needs.length === 1 ? "is" : "are"} not here: ask its author for {needs.length === 1 ? "that script" : "those scripts"} too.</p>}
      <DialogFooter><Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={nothing || busy || !rows.length} data-import-pack-go><FileCode2 />{nothing ? "Nothing new in it" : update ? "Update the pack" : "Import the pack"}</Button></DialogFooter>
    </form>
  );
}

// Scripts from files and into files: a .lua for one, a .zip for several, for a pack or for modules in C++.
// Files come from a button or are dropped on the window; names that are taken are asked about before
// anything is changed.
import * as React from "react";
import { FileCode2, FolderOutput, Globe, Package, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { api, disk } from "../../../js/api.js";
import { gameArchives } from "../../../js/data/archives.js";
import { knownObjects } from "../../../js/data/known-objects.js";
import { compile } from "../../../js/lua/compile.js";
import { packNameOf } from "../../../js/core/packs.js";
import { meet, packScripts, readScripts, renamed, usesOf, withNeeded } from "../../../js/core/script-files.js";
import { ObjectPicture } from "@/views/level/Catalogue";
import { importPack } from "./Packs";
import { openPack, openScript } from "./Scripts";

const LUA = [{ name: "Scripts, packs and modules", extensions: ["lua", "zip"] }], base = (p: string) => p.replaceAll("\\", "/").split("/").pop()!;
const many = (n: number) => (n === 1 ? "1 script" : `${n} scripts`), scripts = () => ed.game?.scripts;
/** Names of the objects of the game itself. */
export const known = () => { const set = new Set(knownObjects("smg2").map((o: any) => String(o.name).toLowerCase())); return (n: string) => set.has(n.toLowerCase()); };

/** Brings scripts in: from files that were dropped, { name, data }, or from ones chosen now. */
export async function importScripts(files?: { name: string; data: Uint8Array }[]) {
  if (ed.game?.id !== "smg2") { toast(ed.game ? "Scripts are for Galaxy 2" : "Open Galaxy 2 first"); return; }
  if (!files) { files = []; for (const p of (await api.openFiles(LUA, "Import scripts")) as string[]) { const data = await disk.read(p); if (data) files.push({ name: base(p), data }); } if (!files.length) return; }
  const { scripts: found, packs, modules, left } = readScripts(files) as { scripts: any[]; packs: any[]; modules: any[]; left: { from: string; why: string }[] }; scripts().flush();
  if (!found.length && !packs.length && !modules.length) { toast.error("There is no script to import", { description: left.map((x) => `${x.from}: ${x.why}`).join("\n") }); return; }
  for (const p of packs) await importPack(p); if (modules.length) await dialogs.open("fromCpp", { modules }); if (!found.length) { if (left.length) toast.warning("Not everything was taken over", { description: left.map((x) => `${x.from}: ${x.why}`).join("\n") }); return; }
  const list = meet(found, scripts(), known() as any), zips = files.filter((f) => /\.zip$/i.test(f.name));
  // One that is new needs no questions.
  if (list.length === 1 && list[0].state === "new" && !left.length) keep([{ name: list[0].name, as: list[0].name, text: list[0].text }]); else await dialogs.open("importScripts", { list, left, called: zips.length === 1 && !packs.length ? packNameOf(zips[0].name) : "" });
}
function keep(list: { name: string; as: string; text: string }[], pack = "") {
  const done = scripts().bring(renamed(list), pack); if (!done.length) return; if (pack && done.length > 1) openPack(pack); else openScript(done[0]);
  const bad = done.filter((f: any) => f.result.errors.length).length; toast.success(list.length === 1 ? `${done[0].name} imported` : `${many(done.length)} imported`, { description: bad ? `${list.length === 1 ? "It has" : bad === 1 ? "One has" : `${bad} have`} mistakes, listed under the text. ${bad === 1 ? "It stays" : "They stay"} out of the build until they are corrected.` : "Ctrl+Z takes it back." });
}

const Sign = ({ kind, model, name }: { kind: string; model?: string | null; name: string }) => { const I = kind === "mod" ? Globe : kind === "module" ? Package : FileCode2; return kind === "object" && model ? <ObjectPicture o={{ kind: "object", name: model }} className="size-8 shrink-0" /> : <span aria-label={name} className="flex size-8 shrink-0 items-center justify-center rounded border bg-muted/40 text-muted-foreground"><I className="size-4" /></span>; };
const kindOf = (r: any) => (r.info?.mod ? "mod" : r.info?.module ? "module" : "object");
const line = "flex min-h-12 items-center gap-3 border-b px-3 py-1.5 last:border-b-0";

/** called: the name of the .zip they come from, for a pack of their own. */
export function ImportScripts({ list, left, called = "", close }: { list: any[]; left: { from: string; why: string }[]; called?: string; close: (v?: any) => void }) {
  const packs: string[] = scripts().packs.map((p: any) => p.name), own = called && list.length > 1 && !scripts().packProblem(called) ? called : "", [to, setTo] = React.useState(""), moves = list.some((s) => !s.there);
  const [off, setOff] = React.useState(() => new Set(list.filter((s) => s.state === "same").map((s) => s.name))), [both, setBoth] = React.useState(() => new Set(list.filter((s) => s.state === "taken").map((s) => s.name)));
  const looks = React.useMemo(() => new Map(list.map((s) => [s.name, compile(s.name, s.text, { modules: [...scripts().modules, ...list.map((x) => x.name)].filter((n) => n !== s.name) } as any) as any])), [list]);
  const on = list.filter((s) => !off.has(s.name)), have = new Set([...scripts().list.map((f: any) => f.name), ...on.map((s) => s.name)]), needs = [...new Set(on.flatMap((s) => usesOf(s.text)).filter((n) => !have.has(n)))];
  const flip = (n: string, x: boolean) => setOff((o) => { const s = new Set(o); if (x) s.delete(n); else s.add(n); return s; });
  const go = () => { close(true); keep(on.map((s) => ({ name: s.name, as: both.has(s.name) ? s.free : s.there || s.name, text: s.text })), to); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (on.length) go(); }} className="flex min-h-0 flex-col gap-4">
      <DialogHeader><DialogTitle>Import scripts</DialogTitle><DialogDescription>Choose what to take over. Nothing changes until you import, and it is one step to undo.</DialogDescription></DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto rounded-md border" data-import-list>{list.map((s) => { const r = looks.get(s.name), bad = r.errors.length, name = both.has(s.name) ? s.free : s.name; return (
        <label key={s.name} className={cn(line, "cursor-pointer hover:bg-accent/40")} data-import={s.name} data-state={s.state}>
          <Checkbox checked={!off.has(s.name)} onCheckedChange={(x) => flip(s.name, x === true)} aria-label={`Import ${s.name}`} /><Sign kind={kindOf(r)} model={r.info?.options.model} name={name} />
          <span className="min-w-0 flex-1"><span className="block truncate font-mono text-xs">{name}</span><span className={cn("block truncate text-[11px] text-muted-foreground", bad > 0 && s.state !== "same" && "text-red-300")}>{s.state === "same" ? "You already have it, exactly like this" : bad > 0 ? `${bad} ${bad === 1 ? "mistake" : "mistakes"}, line ${r.errors[0].line}: ${r.errors[0].message}` : s.state === "other" ? "You have another script with this name" : s.state === "taken" ? `The game has an object named ${s.name}` : s.from !== `${s.name}.lua` ? `From ${s.from}` : "New"}</span></span>
          {s.state === "other" && !off.has(s.name) && <span onClick={(e) => e.preventDefault()}><SelectBox className="h-7 w-40 text-xs" aria-label={`What to do with ${s.name}`} value={both.has(s.name) ? "both" : "replace"} onChange={(e) => { const v = e.target.value; setBoth((o) => { const n = new Set(o); if (v === "both") n.add(s.name); else n.delete(s.name); return n; }); }}><option value="replace">Replace mine</option><option value="both">Keep both</option></SelectBox></span>}
        </label>); })}</div>
      {(left.length > 0 || needs.length > 0) && <div className="flex flex-col gap-1 text-xs text-muted-foreground">{left.map((x, i) => <span key={i} className="flex items-start gap-2"><TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-300" />{x.from}: {x.why}</span>)}{needs.length > 0 && <span className="flex items-start gap-2"><TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-300" />They use {needs.join(", ")}, which {needs.length === 1 ? "is" : "are"} not here: ask for {needs.length === 1 ? "that script" : "those scripts"} too.</span>}</div>}
      <DialogFooter>{moves && (packs.length > 0 || own) && <label className="mr-auto flex items-center gap-2 text-xs text-muted-foreground">Put new ones in<SelectBox value={to} onChange={(e) => setTo(e.target.value)} className="h-8 w-48 text-xs text-foreground" aria-label="Pack" data-import-to><option value="">No pack</option>{own && <option value={own}>A new pack, {own}</option>}{packs.map((p) => <option key={p} value={p}>{p}</option>)}</SelectBox></label>}<Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!on.length} data-import-go>{on.length ? `Import ${many(on.length)}` : "Nothing chosen"}</Button></DialogFooter>
    </form>
  );
}

const texts = () => new Map<string, string>([...scripts().list, ...scripts().active].map((f: any) => [f.name, f.text]));
/** Saves a script as a file. One that uses others is offered together with them. */
export async function exportScript(name: string) { scripts().flush(); const all = texts(), with_ = withNeeded([name], all); if (with_.length > 1) await dialogs.open("exportScripts", { chosen: with_, main: name }); else await save([name]); }
export const exportAll = () => { scripts().flush(); return dialogs.open("exportScripts", {}); };
async function save(names: string[]) {
  const all = texts(), { name, data } = packScripts(names.map((n) => ({ name: n, text: all.get(n) || "" }))), zip = names.length > 1;
  const path = await api.saveFile(name, [zip ? { name: "Scripts in one file (zip)", extensions: ["zip"] } : { name: "Lua script", extensions: ["lua"] }], zip ? "Export the scripts" : "Export the script"); if (!path) return false;
  try { await disk.write(path, data); toast.success(`${zip ? many(names.length) : names[0]} exported`, { action: { label: "Show", onClick: () => void api.reveal(path) } }); return true; } catch (e) { ed.fail("The file could not be written", e); return false; }
}
async function saveIn(names: string[]) {
  const to = await api.pickFolder("Where to put the scripts", "", true); if (!to) return false; const dir = to.replaceAll("\\", "/").replace(/\/$/, ""), all = texts();
  try {
    const there = new Set((await disk.list(dir)).map((f: any) => f.path.toLowerCase())), taken = names.filter((n) => there.has(`${n}.lua`.toLowerCase()));
    if (taken.length && !(await dialogs.confirm({ title: taken.length === 1 ? `Replace ${taken[0]}.lua?` : `Replace ${taken.length} files?`, description: `The folder already has ${taken.slice(0, 6).map((n) => `${n}.lua`).join(", ")}${taken.length > 6 ? " and others" : ""}.`, confirmLabel: "Replace" }))) return false;
    for (const n of names) await disk.write(`${dir}/${n}.lua`, packScripts([{ name: n, text: all.get(n) || "" }]).data); toast.success(`${many(names.length)} exported`, { action: { label: "Show", onClick: () => void api.reveal(`${dir}/${names[0]}.lua`) } }); return true;
  } catch (e) { ed.fail("The files could not be written", e); return false; }
}

export function ExportScripts({ chosen, main, close }: { chosen?: string[]; main?: string; close: (v?: any) => void }) {
  useEditor(); const list: any[] = scripts().list, all = React.useMemo(texts, [ed.game.history.version]), [on, setOn] = React.useState(() => new Set(chosen || list.map((f) => f.name))), [busy, setBusy] = React.useState(false);
  const names = list.map((f) => f.name).filter((n) => on.has(n)), needed = withNeeded(names, all).filter((n) => !on.has(n)), user = (n: string) => names.filter((x) => x !== n && usesOf(all.get(x)).includes(n));
  // Models of the mod itself do not travel inside a script.
  const own = [...new Set(list.filter((f) => on.has(f.name)).map((f) => f.result.info?.options.model).filter((m) => m && !gameArchives("smg2").has(String(m).toLowerCase())))];
  const run = async (how: (n: string[]) => Promise<boolean>) => { setBusy(true); const ok = await how(names); setBusy(false); if (ok) close(true); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (names.length && !busy) void run(save); }} className="flex min-h-0 flex-col gap-4">
      <DialogHeader><DialogTitle>Export scripts</DialogTitle><DialogDescription>{main ? `${main} uses other scripts and does not work without them: they are chosen too.` : "The Lua source, to keep, to share or to open elsewhere. Import brings it back into any project."}</DialogDescription></DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col rounded-md border">
        <label className="flex h-9 shrink-0 cursor-pointer items-center gap-3 border-b px-3 text-xs text-muted-foreground"><Checkbox checked={names.length === list.length ? true : names.length ? "indeterminate" : false} onCheckedChange={(x) => setOn(new Set(x === true ? list.map((f) => f.name) : []))} aria-label="All scripts" />{names.length} of {list.length}</label>
        <div className="min-h-0 flex-1 overflow-y-auto" data-export-list>{list.map((f) => { const by = user(f.name); return <label key={f.name} className={cn(line, "cursor-pointer hover:bg-accent/40")} data-export={f.name}><Checkbox checked={on.has(f.name)} onCheckedChange={(x) => setOn((o) => { const s = new Set(o); if (x === true) for (const n of withNeeded([f.name], all)) s.add(n); else s.delete(f.name); return s; })} aria-label={`Export ${f.name}`} /><Sign kind={f.kind} model={f.result.info?.options.model} name={f.name} /><span className="min-w-0 flex-1"><span className="block truncate font-mono text-xs">{f.name}</span><span className="block truncate text-[11px] text-muted-foreground">{by.length ? `Used by ${by.join(", ")}` : f.notes || (f.kind === "mod" ? "In the whole game" : f.kind === "module" ? "Used by other scripts" : "An object")}</span></span></label>; })}</div>
      </div>
      {(needed.length > 0 || own.length > 0) && <div className="flex flex-col gap-1 text-xs text-muted-foreground">{needed.length > 0 && <span className="flex items-start gap-2"><TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-300" />Without {needed.join(", ")} the chosen ones do not work.</span>}{own.length > 0 && <span className="flex items-start gap-2"><TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-300" />The model {own.join(", ")} is yours and is not in the file: give it along (Models, Save as…).</span>}</div>}
      <DialogFooter><Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button><Button type="button" variant="outline" disabled={!names.length || busy} onClick={() => void run(saveIn)} data-export-folder><FolderOutput />Into a folder…</Button><Button type="submit" disabled={!names.length || busy} data-export-go>{names.length > 1 ? "Save as one .zip…" : "Save as .lua…"}</Button></DialogFooter>
    </form>
  );
}

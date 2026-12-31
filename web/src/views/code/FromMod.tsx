// What an opened mod brings besides scripts, whoever made it: modules in C++ that lie in its folder, and the
// file with its compiled code. Both are only read here.
import * as React from "react";
import { Binary, FileCode2, FolderOpen, Loader2, Package } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { PanelHead, sizeText, useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { api } from "../../../js/api.js";
import { REGIONS } from "../../../js/core/game.js";
import { symbolsIn } from "../../../js/lua/convert/index.js";
import { functionsAt } from "../../../js/lua/code-file.js";
import { isOwnModule, setSyati, syati, syatiFiles, theirCode } from "./make-code";

/** path: of a module its folder, of a file where it is on the disc of the game. */
export interface Brought { key: string; kind: "module" | "code"; name: string; path: string; note: string; search: string; data: any }
const slashes = (p: string) => p.replaceAll("\\", "/").replace(/\/+$/, ""), low = (p: string) => slashes(p).toLowerCase(), above = (p: string) => slashes(p).slice(0, slashes(p).lastIndexOf("/")), many = (n: number, one: string) => `${n.toLocaleString("en")} ${n === 1 ? one : `${one}s`}`;

/** Where its modules can be: anywhere in the folder of the mod, and beside an XML only in folders called like code, for others may be there too. */
function placesOf(): { path: string; all: boolean }[] {
  const m = ed.mod, o = ed.game?.overlay; if (m && !m.xml && !m.info.own) return [{ path: m.path, all: true }]; if (!m || m.info.own) return ed.base ? [{ path: ed.base.root, all: false }] : []; return [...[o.home, ...o.own].map((path) => ({ path, all: true })), { path: o.dir, all: false }, { path: o.root, all: false }];
}
async function look(): Promise<Brought[]> {
  if (ed.game?.id !== "smg2") return []; const mods: any[] = await api.syati.within(placesOf()).catch((e: any) => { console.error(e); return []; }), files = (await ed.game.list("CustomCode").catch(() => [])).filter((f: any) => !f.dir && /\.bin$/i.test(f.path)), out: Brought[] = [];
  for (const m of mods) if (!isOwnModule(m)) out.push({ key: `module:${low(m.path)}`, kind: "module", name: m.name, path: m.path, note: m.error || m.description || m.author || "Written in C++", search: `${m.name} ${m.folder} ${Array.isArray(m.author) ? m.author.join(" ") : m.author} ${m.description} C++ module`, data: m });
  for (const f of files) { const path = `CustomCode/${f.path}`, c = await theirCode(path); if (c) out.push({ key: `code:${path.toLowerCase()}`, kind: "code", name: f.path, path, note: c.names.length ? many(c.names.length, "object") : "Compiled code", search: `${f.path} compiled code ${c.names.join(" ")}`, data: c }); }
  return out;
}
let last: { of: string; list: Brought[] } = { of: "", list: [] };
/** Looked for when the mod is another one, after a build, and when the window is used again. list: null until it was looked for once. */
export function useBrought(): Brought[] | null {
  const of = `${ed.game?.id}|${ed.mod?.path || ed.base?.root || ""}`, [stamp, setStamp] = React.useState(0), built = ed.mod?.info.syati?.built;
  React.useEffect(() => { const f = () => setStamp((n) => n + 1); window.addEventListener("focus", f); return () => window.removeEventListener("focus", f); }, []);
  const job = useJob(async () => { const list = await look(); last = { of, list }; return last; }, [of, ed.game, stamp, built]); const now = job.value?.of === of ? job.value : last.of === of ? last : null; return now ? now.list : job.error ? [] : null;
}

/** A row in the list of the scripts. */
export function BroughtRow({ x, now, onPick }: { x: Brought; now: boolean; onPick: () => void }) {
  const I = x.kind === "module" ? Package : Binary;
  return <button type="button" data-brought={x.key} aria-current={now ? "true" : undefined} onClick={onPick} className={cn("flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent", now && "bg-accent")}><span className="flex size-8 shrink-0 items-center justify-center rounded border bg-muted/40 text-muted-foreground"><I className="size-4" /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{x.name}</span><span className={cn("block truncate text-[10.5px] text-muted-foreground", x.data.error && "text-red-300")}>{x.note}</span></span></button>;
}

/** Below a module of the mod: what the build does with it. */
export function ModuleOfMod({ m }: { m: any }) {
  const folder = above(m.path), used = !!syati().modules && low(syati().modules) === folder.toLowerCase();
  return <div className="flex min-h-9 shrink-0 items-center gap-2 border-t px-2 py-1 text-[11px] text-muted-foreground" data-module-used={used}><span className="min-w-0 flex-1 leading-snug">{used ? "It is in the folder of your modules: under Modules you turn it on and off, and change it." : "It came with the mod. To build it again, turn it into Lua, or use its folder as the one of your modules, which needs a compiler."}</span>{used ? <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { ed.codeTab = "modules"; ed.notify(); }}>Open Modules</Button> : <Button size="sm" variant="ghost" className="h-7 text-xs" data-use-modules onClick={() => void useFolder(folder)}><FolderOpen />Use its folder</Button>}</div>;
}
export async function useFolder(folder: string) {
  const now = syati().modules; if (now && !(await dialogs.confirm({ title: "Use another folder for the modules?", description: `Now the build takes the modules of\n${now}\n\nIt would take those of\n${folder}\n\nThe folder is the same for every mod. You can choose the other one again under Modules.`, confirmLabel: "Use this one" }))) return;
  await setSyati({ modules: folder }); toast.success("The modules of this mod are under Modules now"); ed.notify();
}

/** What can be told of code that is compiled already. */
export function CodeFile({ x }: { x: Brought }) {
  const c = x.data, disc = ed.game?.overlay?.files.get(x.path.toLowerCase())?.abs, code = /_(SB4)?([EPJKW])\.bin$/i.exec(x.name)?.[2]?.toUpperCase() || { USA: "E", PAL: "P", JPN: "J", KOR: "K", TWN: "W" }[/_(\w{3})\.bin$/i.exec(x.name)?.[1]?.toUpperCase() || ""], abs = disc || (ed.base ? `${ed.base.root}/files/${x.path}` : "");
  // The names of the functions, only when a list of them is on this computer.
  const at = useJob<any[]>(async () => { if (!c.changes.length || !code) return []; const t = await api.syati.names(syati().folder, `SB4${code}`).catch(() => ""); return t ? functionsAt(c.changes, symbolsIn(t)) : []; }, [x, syatiFiles.stamp]), where = at.value || [], dt = "text-muted-foreground", dd = "m-0 min-w-0";
  return (
    <div className="flex h-full min-h-0 flex-col" data-code-file={x.name}>
      <PanelHead icon={Binary} title={x.name}>{abs && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void api.reveal(abs)}><FolderOpen />Show in its folder</Button>}</PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto"><div className="flex max-w-[760px] flex-col gap-5 p-5 text-xs leading-relaxed">
        <p className="m-0 text-muted-foreground">This is the code the mod came with, already compiled. The game loads it as it is. {last.list.some((o) => o.kind === "module") && !c.ours ? "It cannot be opened as text: the modules in C++ of this mod, in the list on the left, are probably what it was made from." : `The text it was made from is not in the mod, so it cannot be opened as scripts or C++.${c.ours ? "" : " If its author gives out the modules in C++, “From C++…” turns those into scripts."}`}</p>
        <dl className="m-0 grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5">
          <dt className={dt}>Made of</dt><dd className={dd}>{c.ours ? "Scripts in Lua, with this editor" : c.memory ? "Modules in C++, with Syati" : "Unknown: it is not in the form Syati uses"}</dd>
          <dt className={dt}>For discs of</dt><dd className={dd}>{(REGIONS as any)[code || ""] || "Not said in its name"}</dd>
          <dt className={dt}>Size</dt><dd className={dd}>{sizeText(c.size)}{c.memory > 0 && `, ${sizeText(c.memory)} in the memory of the game`}</dd>
          {c.memory > 0 && <><dt className={dt}>Makes</dt><dd className={cn(dd, "select-text")} data-code-names={c.names.length}>{c.names.length ? c.names.join(", ") : "No objects with a name of their own"}</dd>
          <dt className={dt}>Changes</dt><dd className={dd}>{c.changes.length ? `${many(c.changes.length, "place")} in the code of the game` : "Nothing in the code of the game"}</dd></>}
        </dl>
        {at.busy && c.changes.length > 0 ? <Loader2 className="size-4 animate-spin text-muted-foreground" /> : where.length > 0 && <section><h3 className="m-0 mb-2 text-[13px] font-semibold">Functions of the game it changes</h3><div className="max-h-[360px] overflow-y-auto rounded-md border font-mono text-[11.5px]">{where.map((f) => <div key={f.name} className="flex min-h-7 items-center gap-3 border-b px-3 py-1 last:border-b-0"><span className="min-w-0 flex-1 select-text truncate" title={f.name}>{f.name}</span>{f.places > 1 && <span className="shrink-0 text-muted-foreground">{f.places} places</span>}</div>)}</div></section>}
        {ed.game?.scripts?.list.length > 0 && <p className="m-0 text-muted-foreground">The game loads one file only. When your scripts are built they take the place of this one: the editor asks before it does that.</p>}
        {!c.ours && <div><Button size="sm" variant="outline" onClick={() => void dialogs.open("fromCpp")}><FileCode2 />From C++…</Button></div>}
      </div></div>
    </div>
  );
}

// The Syati modules of the person: turned on and off, read, written, and added from the same list
// SyatiManager uses.
import * as React from "react";
import { Download, ExternalLink, FileCode2, FolderOpen, Library, Loader2, Package, Plus, RefreshCw, Save, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { SelectBox } from "@/components/ui/select-box";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor } from "@/app/editor";
import { Empty, PanelHead, useJob } from "@/app/common";
import { CodeBox } from "@/app/code-box";
import { dialogs } from "@/app/dialogs-store";
import { api, disk } from "../../../js/api.js";
import { langOf } from "../../../js/core/highlight.js";
import { folderIn as folderOf, pageOf } from "../../../js/lua/convert/libraries.js";
import { ModuleOfMod, useBrought, useFolder } from "./FromMod";
import { IdeButton } from "./ide";
import { isOwnModule, setSyati, syati } from "./make-code";

const memory = { tab: "mine", folder: null as string | null, file: null as string | null, from: null as string | null, q: "", category: "" };
const drafts = new Map<string, { text: string; saved: string }>();
export const unsavedModules = () => [...drafts.values()].filter((d) => d.text !== d.saved).length;
const plain = (s: any) => (Array.isArray(s) ? s.join(", ") : String(s || ""));
export async function chooseModules() { const p = await api.pickFolder("Choose the folder with your Syati modules", syati().modules || "", true); if (p) await setSyati({ modules: p }); return !!p; }

export function Modules() {
  useEditor(); const root = syati().modules, [tab, setTab] = React.useState(memory.tab), [stamp, setStamp] = React.useState(0), again = () => setStamp((n) => n + 1), [, redraw] = React.useState(0); memory.tab = tab;
  const mine = useJob<any[]>(() => (root ? api.syati.modules(root) : Promise.resolve([])), [root, stamp]), list = mine.value || [], now = list.find((m) => m.folder === memory.folder) || list[0];
  const make = async () => {
    const v = await dialogs.form({ title: "New C++ module", description: "Makes a folder with ModuleInfo.json and the first files.", confirmLabel: "Make the module", fields: [{ key: "name", label: "Name", type: "text", value: "" }, { key: "author", label: "Author", type: "text", value: ed.mod?.info.author || "" }, { key: "description", label: "Description", type: "text", value: "" }, { key: "sample", label: "Start from", type: "select", value: "object", options: [["object", "A new object"], ["hook", "A hook into the game"], ["empty", "An empty file"]] }] }); if (!v?.name?.trim()) return;
    try { const r = await api.syati.create({ modules: root, ...v, name: v.name.trim() }); memory.folder = r.folder; memory.file = null; again(); } catch (e) { ed.fail("The module was not made", e); }
  };
  const came = useBrought()?.filter((x) => x.kind === "module") || [], theirs = [...new Set(came.map((x) => x.path.replaceAll("\\", "/").replace(/\/[^/]+$/, "")))].sort((a, b) => came.filter((x) => x.path.replaceAll("\\", "/").startsWith(`${b}/`)).length - came.filter((x) => x.path.replaceAll("\\", "/").startsWith(`${a}/`)).length)[0];
  if (!root) return <Empty icon={Package} title="Where are your modules?" text="Modules are folders with C++ code for Galaxy 2. Choose the folder that holds them, for instance the one you use with SyatiManager, or an empty one."><Button size="sm" data-choose-modules onClick={() => void chooseModules()}><FolderOpen />Choose the folder…</Button>{theirs && <Button size="sm" variant="secondary" data-use-modules onClick={() => void useFolder(theirs)}><Package />Use the one of this mod ({came.length} {came.length === 1 ? "module" : "modules"})</Button>}</Empty>;
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="modules">
      <ResizablePanel defaultSize={27} minSize={18} maxSize={45}>
        <div className="flex h-full flex-col">
          <Tabs value={tab} onValueChange={setTab} className="m-2 mb-1"><TabsList className="grid w-full grid-cols-2"><TabsTrigger value="mine"><Package className="mr-1.5 size-3.5 text-amber-300" />In my folder</TabsTrigger><TabsTrigger value="library"><Library className="mr-1.5 size-3.5 text-sky-300" />Library</TabsTrigger></TabsList></Tabs>
          {tab === "mine" ? <>
            <div className="flex items-center gap-1 px-2 pb-1"><Button size="sm" variant="secondary" className="h-7 flex-1 text-xs" onClick={make}><Plus />New module</Button><Button size="icon" variant="ghost" className="size-7" title="Read the folder again" aria-label="Read the folder again" onClick={again}><RefreshCw className={cn(mine.busy && "animate-spin")} /></Button><Button size="icon" variant="ghost" className="size-7" title={`Another folder (now ${root})`} aria-label="Another folder" onClick={() => void chooseModules()}><FolderOpen /></Button></div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5 pt-0">
              {mine.error && <p className="px-2 py-3 text-xs text-red-300">{mine.error}</p>}
              {!mine.busy && !list.length && <p className="px-2 py-3 text-xs leading-relaxed text-muted-foreground">There are no modules in this folder. Make one, or take one from the library.</p>}
              {list.map((m) => { const own = isOwnModule(m); return <div key={m.folder} data-module={m.folder} className={cn("flex items-center gap-2 rounded px-2 py-1.5 hover:bg-accent", now === m && "bg-accent")}><button type="button" onClick={() => { memory.folder = m.folder; memory.file = null; redraw((n) => n + 1); }} className={cn("min-w-0 flex-1 cursor-pointer text-left", !m.on && "opacity-55")}><span className="block truncate text-xs">{own ? "Scripts of this mod" : m.name}</span><span className={cn("block truncate text-[10.5px] text-muted-foreground", m.error && "text-red-300")}>{m.error || (own ? "Written by the editor on every build" : m.description || m.author)}</span></button>{!own && <Switch checked={m.on} aria-label={`Use ${m.name}`} onCheckedChange={async (on) => { try { await api.syati.toggle({ modules: root, folder: m.folder, on }); again(); } catch (e) { ed.fail("The module was not changed", e); } }} />}</div>; })}
            </div>
            <p className="m-0 border-t px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">Modules that are on go into every build, whatever the mod.</p>
          </> : <LibraryList installed={list} onPick={() => redraw((n) => n + 1)} />}
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel>{tab === "mine" ? (now ? <OneModule key={now.folder} m={now} again={again} /> : <Empty icon={Package} title="No module chosen" />) : <FromLibrary installed={list} root={root} again={again} />}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

/** came: it lies in the folder of the open mod, and is only read. */
export function OneModule({ m, again, came = false }: { m: any; again: () => void; came?: boolean }) {
  const own = isOwnModule(m), fixed = own || came, first = m.files.find((f: string) => /source\/.*\.cpp$/i.test(f)) || m.files[0], [file, setFile] = React.useState<string>(memory.file && m.files.includes(memory.file) ? memory.file : first), key = `${m.path}/${file}`, [, redraw] = React.useState(0), [stamp, setStamp] = React.useState(0); memory.file = file;
  // Another program may change the file while it is open here.
  React.useEffect(() => { const t = window.setInterval(() => { if (!document.hidden) setStamp((n) => n + 1); }, 2000); return () => window.clearInterval(t); }, []);
  const read = useJob(async () => { if (!file) return null; const d = await disk.read(key); return { key, text: new TextDecoder().decode(d || new Uint8Array()).replace(/\r\n/g, "\n") }; }, [key, stamp]).value, d = drafts.get(key), text = d?.text ?? (read?.key === key ? read.text : null), dirty = !!d && d.text !== d.saved;
  const save = async () => { if (!d) return; try { await disk.write(key, new TextEncoder().encode(d.text)); d.saved = d.text; redraw((n) => n + 1); toast.success("File saved", { duration: 1500 }); if (/ModuleInfo\.json$/i.test(file)) again(); } catch (e) { ed.fail("The file was not saved", e); } };
  const removeIt = async () => { if (!(await dialogs.confirm({ title: `Delete the module ${m.name}?`, description: `Its folder and everything in it are deleted from the disk:\n${m.path}\n\nThis cannot be undone. To stop using it, turn it off instead.`, confirmLabel: "Delete the folder", destructive: true }))) return; try { await disk.remove(m.path); memory.folder = null; again(); } catch (e) { ed.fail("The module was not deleted", e); } };
  return (
    <div className="flex h-full flex-col">
      <PanelHead icon={Package} title={own ? "Scripts of this mod" : m.name} type={m.author || undefined}>
        {!own && <Button size="sm" variant="ghost" className="h-7 text-xs" data-convert title="Writes a script that does the same, without a compiler" onClick={() => void dialogs.open("fromCpp", { path: came ? m.path.replaceAll("\\", "/").replace(/\/[^/]+$/, "") : syati().modules, pick: m.folder })}><FileCode2 />Convert to Lua…</Button>}
        {file && <IdeButton folder={m.path} file={file} />}
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void api.reveal(m.path)}><FolderOpen />Open the folder</Button>
        {!fixed && <Button size="icon" variant="ghost" className="size-7" title="Delete the module" aria-label="Delete the module" onClick={removeIt}><Trash2 /></Button>}
      </PanelHead>
      {m.description && !own && <p className="m-0 border-b px-3 py-2 text-xs leading-relaxed text-muted-foreground">{m.description}{m.games.length > 0 && !m.games.some((g: string) => /^SB4/.test(g)) && <span className="block text-amber-200">It says it is not for Galaxy 2, so the build leaves it out.</span>}</p>}
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Files" className="w-[210px] shrink-0 overflow-y-auto border-r p-1.5">{m.files.map((f: string) => { const x = drafts.get(`${m.path}/${f}`); return <button key={f} type="button" onClick={() => setFile(f)} title={f} className={cn("flex h-7 w-full cursor-pointer items-center gap-1.5 rounded px-2 text-left text-xs hover:bg-accent", f === file && "bg-accent")}><FileCode2 className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{f}</span>{x && x.text !== x.saved && <span className="text-muted-foreground">•</span>}</button>; })}</nav>
        <Grip id="module-files" min={130} />
        <div className="flex min-w-0 flex-1 flex-col" onKeyDownCapture={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && dirty) { e.preventDefault(); e.stopPropagation(); void save(); } }}>
          {text === null ? <div className="flex flex-1 items-center justify-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div> : <CodeBox key={key} value={text} lang={langOf(file)} readOnly={fixed} label={file} className="min-h-0 flex-1" onChange={(v) => { drafts.set(key, { text: v, saved: d?.saved ?? text }); redraw((n) => n + 1); }} />}
          {came && <ModuleOfMod m={m} />}{!fixed && <div className="flex h-9 shrink-0 items-center gap-2 border-t px-2 text-[11px] text-muted-foreground"><span className="flex-1 truncate">{own ? "" : dirty ? "Not saved" : "Modules are used by every mod: they are saved on their own, not with the mod."}</span>{dirty && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { drafts.delete(key); redraw((n) => n + 1); }}>Undo the changes</Button>}<Button size="sm" variant="secondary" className="h-7 text-xs" disabled={!dirty} onClick={save}><Save />Save the file</Button></div>}
        </div>
      </div>
    </div>
  );
}

// ---- The library: SyatiManager's list
let shared: any[] | null = null;
const useLibrary = () => { const [stamp, set] = React.useState(0), job = useJob<any[]>(async () => { if (shared && !stamp) return shared; shared = await api.syati.library(stamp > 0); return shared!; }, [stamp]); return { ...job, sync: () => set((n) => n + 1) }; };
const sourceOf = (x: any) => plain(x.Install || x.InstallUrl);
const shownIn = (list: any[]) => { const words = memory.q.toLowerCase().split(/\s+/).filter(Boolean); return list.filter((x) => (!memory.category || (x.Categories || []).includes(memory.category)) && words.every((w) => `${x.Name} ${x.Description} ${plain(x.Author)}`.toLowerCase().includes(w))); };
function LibraryList({ installed, onPick }: { installed: any[]; onPick: () => void }) {
  const lib = useLibrary(), all = lib.value || [], categories = [...new Set(all.flatMap((x) => x.Categories || []))].sort() as string[], [, redraw] = React.useState(0), list = shownIn(all), have = new Set(installed.map((m) => m.folder.toLowerCase())), change = (p: Partial<typeof memory>) => { Object.assign(memory, p); redraw((n) => n + 1); onPick(); };
  return <>
    <div className="flex flex-col gap-1.5 px-2 pb-1.5"><div className="relative"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input defaultValue={memory.q} onChange={(e) => change({ q: e.target.value })} placeholder="Find a module" className="h-8 pl-8 text-xs" aria-label="Find a module" /></div>
      <div className="flex gap-1"><SelectBox value={memory.category} onChange={(e) => change({ category: e.target.value })} className="h-7 min-w-0 flex-1 text-xs" aria-label="Category"><option value="">All categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</SelectBox><Button size="icon" variant="ghost" className="size-7" title="Download the list again" aria-label="Download the list again" onClick={lib.sync}><RefreshCw className={cn(lib.busy && "animate-spin")} /></Button></div></div>
    <div className="min-h-0 flex-1 overflow-y-auto p-1.5 pt-0">
      {lib.error && <p className="px-2 py-3 text-xs leading-relaxed text-red-300">The list could not be downloaded. {lib.error}</p>}{lib.busy && !all.length && <p className="px-2 py-3 text-xs text-muted-foreground">Downloading the list…</p>}
      {list.map((x) => { const id = folderOf(x); return <button key={id + x.Name} type="button" data-library={id} onClick={() => change({ from: x.Name })} className={cn("flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-accent", memory.from === x.Name && "bg-accent")}><span className="min-w-0 flex-1"><span className="block truncate text-xs">{x.Name}</span><span className="block truncate text-[10.5px] text-muted-foreground">{x.Description}</span></span>{have.has(id.toLowerCase()) && <span className="shrink-0 text-[10.5px] text-emerald-300">added</span>}</button>; })}
    </div>
    <p className="m-0 border-t px-3 py-2 text-[11px] text-muted-foreground">{list.length} modules, from the list of SyatiManager.</p>
  </>;
}
function FromLibrary({ installed, root, again }: { installed: any[]; root: string; again: () => void }) {
  const lib = useLibrary(), list = shownIn(lib.value || []), x = list.find((m) => m.Name === memory.from) || list[0], [busy, setBusy] = React.useState(false); if (!x) return <Empty icon={Library} title={lib.busy ? "Downloading the list…" : "Nothing with these words"} />;
  const id = folderOf(x), have = installed.some((m) => m.folder.toLowerCase() === id.toLowerCase()), source = sourceOf(x), page = pageOf(source);
  const install = async () => { setBusy(true); try { await api.syati.install(source, `${root}/${id}`); toast.success(`${x.Name} is in your folder`, { description: "It goes into the next build." }); again(); } catch (e) { ed.fail(`${x.Name} was not added`, e); } setBusy(false); };
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-5 text-[13px]">
      <div><h2 className="m-0 text-base font-semibold">{x.Name}</h2><div className="mt-0.5 text-xs text-muted-foreground">{plain(x.Author)}{x.Categories?.length ? ` · ${plain(x.Categories)}` : ""}</div></div>
      <p className="m-0 max-w-[70ch] whitespace-pre-line leading-relaxed">{x.Description}</p>
      <div className="flex gap-2"><Button size="sm" data-install disabled={have || busy || !source} onClick={install}>{busy ? <Loader2 className="animate-spin" /> : <Download />}{have ? "Already in your folder" : "Add to my folder"}</Button>{/^https:/.test(page) && <Button size="sm" variant="outline" onClick={() => void api.openUrl(page)}><ExternalLink />See it on GitHub</Button>}</div>
      <p className="m-0 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">Modules are written by other people. The code is downloaded from where its author published it and can be read here before building. Some modules need others: their page says which.</p>
    </div>
  );
}

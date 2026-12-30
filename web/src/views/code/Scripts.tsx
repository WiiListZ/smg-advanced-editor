// Lua scripts of the mod: written here, checked while typing, tried without the game and made into a
// module of Syati.
import * as React from "react";
import { BookOpen, Box, CheckCircle2, CircleAlert, Clapperboard, Code2, Copy, Download, FileCode2, FileDown, FileUp, FlaskConical, Globe, GraduationCap, Hammer, MapPinPlus, MoreHorizontal, Package, Pencil, Plus, Search, Sparkles, Trash2, TriangleAlert, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { SelectBox } from "@/components/ui/select-box";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { Empty, Hint, PanelHead, useJob } from "@/app/common";
import { CodeBox, type CodeHandle, type Mark } from "@/app/code-box";
import { dialogs } from "@/app/dialogs-store";
import { api, disk } from "../../../js/api.js";
import { highlight } from "../../../js/core/highlight.js";
import { forOtherEditors } from "../../../js/lua/annotations.js";
import { modelNameOf } from "../../../js/data/object-models.js";
import { setOption } from "../../../js/core/scripts.js";
import { suggest, symbolNames } from "../../../js/lua/complete.js";
import { SAMPLES } from "../../../js/lua/samples.js";
import { formatCameraSnippet, isCutsceneBuilderScript } from "../../../js/lua/cutscene-builder.js";
import { shotCapture } from "@/app/shot-capture";
import { openCutsceneBuilder } from "./CutsceneBuilder";
import { ObjectPicture } from "@/views/level/Catalogue";
import { IdeButton } from "./ide";
import { getNames, oneScript, region, syati } from "./make-code";
import { Reference } from "./Reference";
import { exportAll, exportScript, importScripts, known } from "./ScriptFiles";
import { TryOut } from "./TryOut";

const memory = { name: null as string | null, side: "try", file: "source", caret: new Map<string, number>() };
let pendingInsert: { script: string; text: string } | null = null;
/** The script to open next time the section shows. */
export const openScript = (name: string) => { memory.name = ed.game?.scripts?.of(name)?.name || name; ed.setWorkspace("syati"); ed.codeTab = "scripts"; ed.notify(); };

/** What stands for a script in the lists: the model of its object, or a sign for those that are in no object. */
function Sign({ kind, name, className }: { kind: string; name?: string | null; className?: string }) { const I = kind === "mod" ? Globe : kind === "module" ? Package : FileCode2; return kind === "object" && name ? <ObjectPicture o={{ kind: "object", name }} className={className} /> : <span className={cn("flex items-center justify-center rounded border bg-muted/40 text-muted-foreground", className)}><I className="size-4" /></span>; }
const KINDS: Record<string, string> = { object: "Object", mod: "Whole game", module: "Module" };
const QUICK_STARTERS = ["lift", "trampoline", "chaser", "door", "whole-game", "tools"];

/** The names of the code of the game in its region, for the scripts that reach into it. */
const lists = new Map<string, string[]>();
async function symbolsOfGame() { const f = `${syati().folder}|${region()}`; if (!lists.has(f)) { const t = await api.syati.names(syati().folder, region()).catch(() => ""); if (!t) return []; lists.set(f, symbolNames(t)); } return lists.get(f)!; }

/** Chooses a model by looking at the objects of the game. */
async function chooseModel(current: string) { const o = await dialogs.open<any>("pickObject", { title: "Choose a model", text: "The script's object will look like the one you choose. What it does is up to the script.", kinds: ["object", "mappart"], current, action: "Use this model" }); if (!o) return null; const m = modelNameOf(o.name); if (!m) { toast("That object has no model of its own"); return null; } return m; }

export function NewScript({ close, initialSample }: { close: (v?: any) => void; initialSample?: string }) {
  const [name, setName] = React.useState(""), [sample, setSample] = React.useState(initialSample || "lift"), [filter, setFilter] = React.useState<"all" | "object" | "mod" | "module">("all"), [model, setModel] = React.useState<string | null>(null), taken = React.useMemo(known, []);
  const s: any = SAMPLES.find((x) => x.id === sample) || SAMPLES[0], kind = s.kind || "object", shown = model || s.model, wrong = name ? ed.game.scripts.problem(name, taken) : "";
  const shownSamples = SAMPLES.filter((x: any) => filter === "all" || (x.kind || "object") === filter);
  const previewCode = React.useMemo(() => (model && kind === "object" && model !== s.model ? setOption(s.code, "model", model) : s.code), [s, model, kind]);
  const previewHtml = React.useMemo(() => highlight(previewCode, "lua").join("\n"), [previewCode]);
  const make = () => { if (!name || wrong) return; ed.game.scripts.create(name, previewCode); close(name); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); make(); }} className="flex min-h-0 flex-col gap-3.5">
      <DialogHeader>
        <DialogTitle>New script</DialogTitle>
        <DialogDescription>Choose a name and a template to start from. Object scripts can be placed in any galaxy; whole-game scripts run everywhere; modules share functions with require().</DialogDescription>
      </DialogHeader>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium" htmlFor="script-name">Name</label>
          <Input id="script-name" autoFocus value={name} onChange={(e) => setName(e.target.value.replace(/\s+/g, ""))} placeholder={kind === "mod" ? "MyModRules" : kind === "module" ? "MyTools" : "MyLift"} className="font-mono" aria-label="Name of the script" />
          {wrong ? <p className="m-0 mt-1 text-xs text-red-300">{wrong}</p> : <p className="m-0 mt-1 text-xs text-muted-foreground">Letters, digits and _. {kind === "module" ? "Other scripts load it with require(\"Name\")." : kind === "mod" ? "Runs globally in every galaxy." : "Becomes the object's internal name in galaxies."}</p>}
        </div>
        {kind === "object" && (
          <div className="flex items-center gap-2.5 rounded-md border bg-muted/20 p-2 pt-1.5">
            <ObjectPicture o={{ kind: "object", name: shown }} className="size-10 shrink-0" />
            <div className="min-w-0 text-xs">
              <div className="text-[11px] text-muted-foreground">Model</div>
              <div className="max-w-[140px] truncate font-mono text-[11.5px]">{shown}</div>
            </div>
            <div className="flex flex-col gap-1">
              <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-[11px]" onClick={async () => { const m = await chooseModel(shown); if (m) setModel(m); }}>Choose…</Button>
              {model && <Button type="button" size="sm" variant="ghost" className="h-5 px-1.5 text-[10.5px]" onClick={() => setModel(null)}>Reset</Button>}
            </div>
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium">Start from</span>
          <Tabs value={filter} onValueChange={(v) => setFilter(v as any)}>
            <TabsList className="h-7">
              <TabsTrigger value="all" className="h-5 px-2 text-[11px]">All</TabsTrigger>
              <TabsTrigger value="object" className="h-5 px-2 text-[11px]">Objects</TabsTrigger>
              <TabsTrigger value="mod" className="h-5 px-2 text-[11px]">Whole game</TabsTrigger>
              <TabsTrigger value="module" className="h-5 px-2 text-[11px]">Modules</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] gap-3">
          <div role="radiogroup" aria-label="Start from" className="flex max-h-[340px] flex-col gap-1.5 overflow-y-auto pr-1">
            {shownSamples.map((x: any) => {
              const xk = x.kind || "object";
              return (
                <button key={x.id} type="button" role="radio" aria-checked={x.id === sample} data-sample={x.id} onClick={() => setSample(x.id)} className={cn("flex cursor-pointer items-center gap-2.5 rounded-md border p-2 text-left transition-colors hover:bg-accent/60", x.id === sample && "border-primary bg-accent")}>
                  <Sign kind={xk} name={x.model} className="size-10 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5"><span className="truncate text-xs font-medium">{x.title}</span><span className="shrink-0 text-[10px] text-muted-foreground">{KINDS[xk]}</span></span>
                    <span className="block text-[11px] leading-snug text-muted-foreground">{x.text}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex max-h-[340px] min-w-0 flex-col overflow-hidden rounded-md border bg-[#17181b]">
            <div className="flex h-7 shrink-0 items-center justify-between border-b border-border/60 px-2.5 text-[11px] text-muted-foreground">
              <span className="truncate font-medium text-foreground/90">{s.title}</span>
              <span className="font-mono text-[10.5px]">Preview</span>
            </div>
            <div className="code-box min-h-0 flex-1 overflow-auto px-3 py-2">
              <pre className="m-0 font-mono text-[11.5px] leading-relaxed" dangerouslySetInnerHTML={{ __html: previewHtml }} />
            </div>
          </div>
        </div>
      </div>
      <DialogFooter><Button type="button" variant="ghost" onClick={() => close()}>Cancel</Button><Button type="submit" disabled={!name || !!wrong}>Make the script</Button></DialogFooter>
    </form>
  );
}

async function rename(name: string) {
  const v = await dialogs.form({ title: `Rename ${name}`, description: "Objects already placed in the open galaxy follow the new name. Those in other galaxies keep the old one and must be changed there.", confirmLabel: "Rename", fields: [{ key: "name", label: "Name", type: "text", value: name }] }), to = String(v?.name || "").trim(); if (!v || to === name) return;
  const wrong = ed.game.scripts.problem(to, known(), name); if (wrong) { toast.error(wrong); return; }
  const tables = ed.stage ? [...new Set((ed.stage as any).items().filter((i: any) => i.row.name === name).map((i: any) => i.table))] : []; ed.game.scripts.rename(name, to, tables); memory.name = to; ed.notify();
}
async function duplicate(name: string) { const s = ed.game.scripts; let n = 2; while (s.problem(`${name}${n}`)) n++; s.create(`${name}${n}`, s.get(name).text); memory.name = `${name}${n}`; ed.notify(); }
async function remove(name: string) { const placed = ed.stage ? (ed.stage as any).items().filter((i: any) => i.row.name === name).length : 0; if (await dialogs.confirm({ title: `Delete ${name}?`, description: placed ? `The open galaxy has ${placed} of it. Without the script the game does not know that object: remove those too.` : "You can undo this until you close the editor.", confirmLabel: "Delete", destructive: true })) ed.game.scripts.remove(name); }
export async function placeScript(name: string) { ed.game.scripts.flush(); if (!ed.stage) { toast("Open a galaxy first", { description: `Then find ${name} under Add, in "Your scripts".`, action: { label: "Galaxies", onClick: () => ed.setWorkspace("galaxies") } }); return; } ed.setWorkspace("level"); await ed.startPlacing("object", name, {}); }

export function Scripts({ onBuild }: { onBuild: () => void }) {
  useEditor();
  const scripts = ed.game?.scripts, list: any[] = ed.game?.id === "smg2" ? scripts.list : [], now = list.find((f) => f.name === memory.name) || list[0] || null;
  const [query, setQuery] = React.useState(""), [, redraw] = React.useState(0);
  if (now) memory.name = now.name;
  const pick = (n: string) => { scripts.flush(); memory.name = n; redraw((x) => x + 1); };
  const add = async (initialSample?: string) => { const n = await dialogs.open<string>("newScript", initialSample ? { initialSample } : undefined); if (n) { memory.name = n; redraw((x) => x + 1); } };
  if (ed.game?.id !== "smg2") return <Empty icon={FileCode2} title={ed.game ? "Scripts are for Galaxy 2" : "Open Galaxy 2 first"} text={ed.game?.id === "smg1" ? "Syati, which adds code to the game, only works with Super Mario Galaxy 2." : "They are files in its folder, next to everything else you change."}><Button size="sm" variant="outline" onClick={() => ed.setWorkspace("home")}>Go to Home</Button></Empty>;
  if (!list.length) {
    const starters = QUICK_STARTERS.map((id) => SAMPLES.find((s) => s.id === id)).filter(Boolean) as any[];
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex max-w-[780px] flex-col gap-6 px-6 py-10">
          <div className="flex flex-col items-center text-center">
            <div className="mb-3 flex size-11 items-center justify-center rounded-xl border bg-muted/40"><FileCode2 className="size-5 text-sky-300" /></div>
            <h2 className="m-0 text-base font-semibold">No scripts yet</h2>
            <p className="m-0 mt-1 max-w-[52ch] text-xs leading-relaxed text-muted-foreground">Write custom objects, enemies, cutscenes, or global game rules in Lua. Test them live in the 3D simulator, then place them in any galaxy and press F5 — no C++ compiler needed.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button size="sm" data-new-script onClick={() => void add()}><Plus />New script</Button>
              <Button size="sm" variant="secondary" data-cutscene-builder-btn onClick={() => void openCutsceneBuilder()}><Clapperboard />Cutscene builder…</Button>
              <Button size="sm" variant="secondary" onClick={() => { ed.codeTab = "learn"; ed.notify(); }}><GraduationCap />Scripting system guides</Button>
              <Button size="sm" variant="outline" data-import-scripts onClick={() => void importScripts()}><FileUp />Import…</Button>
              <Button size="sm" variant="outline" data-from-cpp onClick={() => void dialogs.open("fromCpp")}><Code2 />From C++…</Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            {[
              ["1. Write or pick a template", "Start from an object, global mod script, or reusable module with autocomplete."],
              ["2. Test live in Try it", "Simulate touches, spins, switches, paths, and Wii Remote buttons right here."],
              ["3. Place & press F5", "Drop your object in any galaxy. The editor builds the code automatically."],
            ].map(([title, desc]) => (
              <div key={title} className="rounded-lg border bg-muted/15 p-3">
                <div className="font-medium text-foreground">{title}</div>
                <p className="m-0 mt-1 text-[11.5px] leading-relaxed text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground"><Sparkles className="size-3.5 text-sky-300" />Quick-start templates</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {starters.map((x) => {
                const xk = x.kind || "object";
                return (
                  <button key={x.id} type="button" onClick={() => void add(x.id)} className="flex cursor-pointer items-start gap-2.5 rounded-lg border bg-card/50 p-2.5 text-left transition-colors hover:border-foreground/30 hover:bg-accent/60">
                    <Sign kind={xk} name={x.model} className="size-10 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium">{x.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-[11px] leading-snug text-muted-foreground">{x.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }
  const q = query.trim().toLowerCase();
  const visible = q ? list.filter((f) => `${f.name} ${f.notes || ""} ${KINDS[f.kind] || ""}`.toLowerCase().includes(q)) : list;
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="scripts" className="size-full">
      <ResizablePanel defaultSize={18} minSize={13} maxSize={30} className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-col gap-1.5 border-b p-2">
            <Button size="sm" variant="secondary" className="h-8" data-new-script onClick={() => void add()}><Plus />New script</Button>
            <Button size="sm" variant="outline" className="h-7 text-xs font-normal" data-cutscene-builder-btn onClick={() => void openCutsceneBuilder()}><Clapperboard />Cutscene builder…</Button>
            {list.length > 4 && (
              <div className="relative">
                <Search className="pointer-events-none absolute left-2 top-1.5 size-3.5 text-muted-foreground" />
                <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a script" aria-label="Find a script" className="h-7 pl-7 text-xs" />
              </div>
            )}
            <div className="flex flex-wrap gap-1">
              <Hint title="Import…" text="Opens .lua files, or a .zip with several. You can also drop them on this window."><Button size="sm" variant="ghost" className="h-7 flex-1 px-1.5 text-xs" data-import-scripts onClick={() => void importScripts()}><FileUp />Import…</Button></Hint>
              <Hint title="Export…" text="Saves the source of the scripts you choose: one as a .lua file, several as a .zip or into a folder."><Button size="sm" variant="ghost" className="h-7 flex-1 px-1.5 text-xs" data-export-scripts onClick={() => void exportAll()}><FileDown />Export…</Button></Hint>
              <Hint title="From C++…" text="Turns a module of Syati written in C++ into a script."><Button size="sm" variant="ghost" className="h-7 flex-1 px-1.5 text-xs" data-from-cpp onClick={() => void dialogs.open("fromCpp")}><Code2 />From C++…</Button></Hint>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {!visible.length && <p className="m-0 px-2 py-4 text-center text-xs text-muted-foreground">No scripts match.</p>}
            {visible.map((f) => {
              const bad = f.result.errors.length;
              return (
                <ContextMenu key={f.name}>
                  <ContextMenuTrigger asChild>
                    <button type="button" data-script={f.name} aria-current={f === now ? "true" : undefined} onClick={() => pick(f.name)} className={cn("flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left hover:bg-accent", f === now && "bg-accent")}>
                      <Sign kind={f.kind} name={f.name} className="size-8 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="min-w-0 flex-1 truncate text-xs font-medium">{f.name}{f.dirty && <span className="text-muted-foreground"> •</span>}</span>
                          {bad > 0 ? <CircleAlert className="size-3 shrink-0 text-red-400" /> : f.kind !== "object" ? <span className="shrink-0 text-[10px] text-muted-foreground">{KINDS[f.kind]}</span> : null}
                        </span>
                        <span className={cn("block truncate text-[10.5px] text-muted-foreground", bad && "text-red-300")}>{bad ? `${bad} ${bad === 1 ? "mistake" : "mistakes"}` : f.notes || "No description"}</span>
                      </span>
                    </button>
                  </ContextMenuTrigger>
                  <ContextMenuContent>
                    {placeable(f) && <><ContextMenuItem onSelect={() => void placeScript(placeable(f)!)}><MapPinPlus />Place in the galaxy</ContextMenuItem><ContextMenuSeparator /></>}
                    <ContextMenuItem onSelect={() => void rename(f.name)}><Pencil />Rename…</ContextMenuItem>
                    <ContextMenuItem onSelect={() => void duplicate(f.name)}><Copy />Duplicate</ContextMenuItem>
                    <ContextMenuItem onSelect={() => void exportScript(f.name)}><FileDown />Export…</ContextMenuItem>
                    <ContextMenuSeparator />
                    <ContextMenuItem className="text-destructive focus:text-destructive" onSelect={() => void remove(f.name)}><Trash2 />Delete…</ContextMenuItem>
                  </ContextMenuContent>
                </ContextMenu>
              );
            })}
          </div>
          <div className="flex shrink-0 items-center gap-1 border-t p-1.5">
            <Button size="sm" variant="ghost" className="h-7 flex-1 justify-start px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => { ed.codeTab = "learn"; ed.notify(); }}><GraduationCap className="size-3.5 text-violet-300" />System guides</Button>
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => void dialogs.open("help", { tab: "tutorials", tutorial: "script" })}><BookOpen className="size-3.5" />Guides</Button>
          </div>
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel className="flex h-full min-h-0 flex-col">{now && <OneScript key={now.name} file={now} onBuild={onBuild} />}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

/** The object to put in the level for a script: itself, or the first one it makes with cpp.object. */
const placeable = (f: any): string | null => (f.kind === "object" ? f.name : f.objects[0] || null);

/** What is wrong with a script; a click goes there. */
export function Problems({ result, onGo }: { result: any; onGo: (line: number, col: number) => void }) {
  const list = [...result.errors.map((e: any) => [e, true]), ...result.warnings.map((e: any) => [e, false])];
  return <div data-problems={result.errors.length} className="max-h-[132px] shrink-0 overflow-y-auto border-t p-1 text-xs">
    {!list.length ? <div className="flex items-center gap-1.5 px-2 py-1 text-muted-foreground"><CheckCircle2 className="size-3.5 shrink-0 text-emerald-400" />No mistakes. Press <span className="font-mono text-foreground/80">Ctrl+Space</span> for suggestions.</div> : list.map(([e, bad]: any, i: number) => <button key={i} type="button" onClick={() => onGo(e.line, e.col)} className="flex w-full cursor-pointer items-start gap-2 rounded px-2 py-1 text-left hover:bg-accent">{bad ? <CircleAlert className="mt-px size-3.5 shrink-0 text-red-400" /> : <TriangleAlert className="mt-px size-3.5 shrink-0 text-amber-300" />}<span className="w-12 shrink-0 tabular-nums text-muted-foreground">Line {e.line}</span><span>{e.message}</span></button>)}
  </div>;
}

function OneScript({ file, onBuild }: { file: any; onBuild: () => void }) {
  const scripts = ed.game.scripts, code = React.useRef<CodeHandle>(null), [draft, setDraft] = React.useState<string>(file.text), [side, setSide] = React.useState(memory.side), [part, setPart] = React.useState(memory.file); memory.side = side; memory.file = part;
  const wait = React.useRef<{ timer: any; key: string; last: number }>({ timer: 0, key: "", last: 0 }), text = React.useRef(draft); text.current = draft;
  // Typing reaches the script (and its checks and the try-out) after a short rest.
  const commit = React.useCallback(() => { clearTimeout(wait.current.timer); scripts.pending = null; const w = wait.current, now = performance.now(); if (now - w.last > 2500 || !w.key) w.key = `script:${file.name}:${now}`; w.last = now; scripts.write(file.name, text.current, w.key); }, [file]);
  const type = (v: string) => { setDraft(v); text.current = v; clearTimeout(wait.current.timer); wait.current.timer = setTimeout(commit, 280); scripts.pending = commit; };
  React.useEffect(() => { if (!scripts.pending && file.text !== null && file.text !== text.current) setDraft(file.text); }, [file.text]);
  React.useEffect(() => () => { if (scripts.pending === commit) commit(); }, [commit]);
  const result = file.result, same = draft === file.text, marks: Mark[] = same ? [...result.errors.map((e: any) => ({ ...e, level: "error" })), ...result.warnings.map((e: any) => ({ ...e, level: "warning" }))] : [], good = React.useRef<any>(null); if (result.program) good.current = result;
  const model = (good.current || result).info.options.model || "", extras = useJob(async () => { const names = (await ed.game.list("ObjectData")).filter((f: any) => /\.arc$/i.test(f.path)).map((f: any) => f.path.slice(0, -4)); const m = model ? (await ed.library.get(model))[0] : null; return { models: names, animations: [...new Set((m?.files || []).filter((f: any) => /\.bck$/i.test(f.path)).map((f: any) => f.path.split("/").pop().slice(0, -4)))] as string[] }; }, [model]).value;
  const deep = /\b(kamek|cpp)\s*\./.test(draft), [asked, setAsked] = React.useState(0), names = useJob<string[]>(async () => (deep ? symbolsOfGame() : []), [deep, syati().folder, asked]), symbols = names.value || [], known = React.useMemo(() => new Set(symbols), [symbols]);
  const strange = known.size && result.program ? result.kamek.symbols.filter((n: string) => !known.has(n)).map((n: string) => { const lines = (file.text || "").split("\n"), line = lines.findIndex((l: string) => l.includes(n)), col = line < 0 ? 1 : lines[line].indexOf(n) + 1; return { line: Math.max(1, line + 1), col, end: col + n.length, message: `The game has nothing named "${n}" in ${region()}: the script cannot be built` }; }) : [], seen = strange.length ? { ...result, warnings: [...result.warnings, ...strange] } : result; if (same) for (const m of strange) marks.push({ ...m, level: "warning" });
  const files = React.useMemo(() => (side === "cpp" && good.current ? oneScript(file.name, file.text || "", good.current) : null), [side, good.current]), paths = Object.keys(files || {}), shown = paths.includes(part) ? part : paths[0];
  const kind = file.kind, toPlace = placeable(file), errCount = seen.errors.length, isVisualCutscene = isCutsceneBuilderScript(draft), pickModel = async () => { const m = await chooseModel(model); if (m) { type(setOption(text.current, "model", m)); commit(); } };
  // Apply a 3D camera snippet captured while this view was unmounted.
  React.useEffect(() => {
    if (!pendingInsert || pendingInsert.script !== file.name) return;
    const snippet = pendingInsert.text;
    pendingInsert = null;
    const cur = text.current;
    const rawAt = memory.caret.get(file.name);
    const at = rawAt !== undefined ? Math.max(0, Math.min(cur.length, rawAt)) : cur.length;
    const lineStart = cur.lastIndexOf("\n", at - 1) + 1;
    const indent = /^\s*/.exec(cur.slice(lineStart, at))?.[0] || "";
    const indented = snippet.replaceAll("\n", `\n${indent}`);
    const next = cur.slice(0, at) + indented + cur.slice(at);
    type(next);
    commit();
    memory.caret.set(file.name, at + indented.length);
    toast.success("Inserted 3D camera shot");
  }, [file.name]);
  const captureForScript = (camKind: "look" | "move") => {
    if (!ed.stage) { toast("Open a galaxy first to capture a 3D camera angle"); return; }
    commit();
    shotCapture.start({
      label: `${file.name}.lua (${camKind === "move" ? "camera.move" : "camera.look"})`,
      onCapture: (shot) => {
        pendingInsert = { script: file.name, text: formatCameraSnippet(shot, camKind) };
        memory.name = file.name;
      },
    });
  };
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="script-side" className="size-full min-h-0 flex-1">
      <ResizablePanel defaultSize={60} minSize={35} className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 flex-col">
          <PanelHead icon={FileCode2} title={<span className="inline-flex items-center gap-2"><span className="font-mono">{file.name}.lua</span>{kind !== "object" && <span className="text-[11px] font-normal text-muted-foreground">{KINDS[kind]}</span>}{errCount > 0 && <button type="button" onClick={() => code.current?.goTo(seen.errors[0].line, seen.errors[0].col)} className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-normal text-red-300 hover:underline"><CircleAlert className="size-3" />{errCount} {errCount === 1 ? "mistake" : "mistakes"}</button>}</span>}>
            {isVisualCutscene && <Hint title="Edit visually…" text="Reopens this cutscene in the visual step-by-step builder with 3D shot capture."><Button size="sm" variant="secondary" className="h-7 text-xs" data-edit-cutscene-visual onClick={() => { commit(); void openCutsceneBuilder({ editName: file.name }); }}><Clapperboard />Edit visually…</Button></Hint>}
            {ed.stage && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="ghost" className="h-7 text-xs" title="Fly in the open 3D galaxy and insert camera.look or camera.move at the cursor"><Video />3D camera</Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => captureForScript("look")}><Video />Capture camera.look from 3D…</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => captureForScript("move")}><Video />Capture camera.move from 3D…</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {kind === "object" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={pickModel} title="Changes the model line of the script"><Box />{model || "Model…"}</Button>}
            {toPlace && <Hint title="Place in the galaxy" text="Goes to the open galaxy: the next click puts this object there. It is also under Add, in Your scripts."><Button size="sm" variant="secondary" className="h-7 text-xs" data-place-script onClick={() => void placeScript(toPlace)}><MapPinPlus />Place</Button></Hint>}
            <Hint title="Build" text="Turns all the scripts into code the game can load."><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { scripts.flush(); onBuild(); }}><Hammer />Build</Button></Hint>
            <IdeButton folder={() => `${ed.game.overlay.home}/scripts`} file={`${file.name}.lua`} line={() => code.current?.line() || 1} before={async () => { if (!(await ed.ensureMod())) throw new Error("The script has no place on the disk yet"); await scripts.writeOut(); for (const [p, t] of Object.entries(forOtherEditors())) await disk.write(`${ed.game.overlay.home}/scripts/${p}`, new TextEncoder().encode(t)); }} />
            <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label="More"><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => void rename(file.name)}><Pencil />Rename…</DropdownMenuItem><DropdownMenuItem onSelect={() => void duplicate(file.name)}><Copy />Duplicate</DropdownMenuItem><DropdownMenuItem data-export-this onSelect={() => void exportScript(file.name)}><FileDown />Export…</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void remove(file.name)}><Trash2 />Delete…</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
          </PanelHead>
          <CodeBox ref={code} value={draft} onChange={type} onCaret={(at) => { memory.caret.set(file.name, at); }} lang="lua" label={`Script ${file.name}`} marks={marks} className="min-h-0 flex-1" suggest={(t, at) => suggest(t, at, { args: good.current?.info.args || [], animations: extras?.animations || [], models: extras?.models || [], modules: scripts.modules.filter((n: string) => n !== file.name), objects: scripts.list.flatMap((f: any) => [...(f.kind === "object" ? [f.name] : []), ...f.objects]), symbols }) as any} />
          {deep && !names.busy && !symbols.length && <div className="flex shrink-0 items-center gap-2 border-t px-3 py-1.5 text-xs text-muted-foreground"><span className="min-w-0 flex-1">With the list of the names of the game's code, they are suggested while you write and checked.</span><Button size="sm" variant="ghost" className="h-6 text-xs" data-get-names onClick={async () => { try { if (await getNames()) setAsked((n) => n + 1); } catch (e) { ed.fail("The download did not finish", e); } }}><Download />Download it…</Button></div>}
          <Problems result={seen} onGo={(line, col) => code.current?.goTo(line, col)} />
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel minSize={24} className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 flex-col">
          <Tabs value={side} onValueChange={setSide} className="m-2 mb-2 shrink-0"><TabsList className="grid w-full grid-cols-3"><TabsTrigger value="try"><FlaskConical className="mr-1.5 size-3.5 text-emerald-300" />Try it</TabsTrigger><TabsTrigger value="help"><BookOpen className="mr-1.5 size-3.5 text-sky-300" />What I can write</TabsTrigger><TabsTrigger value="cpp"><Code2 className="mr-1.5 size-3.5 text-violet-300" />C++</TabsTrigger></TabsList></Tabs>
          {side === "try" ? <TryOut result={good.current || result} wrong={!result.program} text={file.text || ""} className="flex-1" />
            : side === "help" ? <div className="min-h-0 flex-1"><Reference onInsert={(t, b) => code.current?.insert(t, b)} /></div>
            : files ? <><div className="flex items-center gap-2 border-b px-2 pb-2"><SelectBox value={shown} onChange={(e) => setPart(e.target.value)} className="h-7 flex-1 font-mono text-xs" aria-label="File">{paths.map((p) => <option key={p} value={p}>{p}</option>)}</SelectBox><Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { void navigator.clipboard.writeText(files[shown]).then(() => toast("Copied", { duration: 1200 })); }}><Copy />Copy</Button></div><CodeBox value={files[shown]} lang="cpp" label="C++ of the script" readOnly className="min-h-0 flex-1" /></>
            : <Empty icon={Code2} title="Nothing to show yet" text="Correct the mistakes of the script to see what it becomes." />}
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

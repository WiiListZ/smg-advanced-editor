// Turns modules of Syati written in C++ into scripts: the module on the left, what becomes of it on the
// right. Nothing of the module is changed; what has no way in Lua is said before the script is kept.
import * as React from "react";
import { ArrowRight, Check, CircleAlert, Download, FileCode2, FolderOpen, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CodeBox } from "@/app/code-box";
import { Empty, SectionTitle } from "@/app/common";
import { ed } from "@/app/editor";
import { api } from "../../../js/api.js";
import { convertModule, headersOf, modulesOf, nameFor, symbolsIn } from "../../../js/lua/convert/index.js";
import { region, syati } from "./make-code";
import { openScript } from "./Scripts";

// Read once: they are 3 MB of headers and a list of 60,000 names.
let headers: any = null, symbols: { key: string; map: Map<string, number> } | null = null, from = "";
async function haveHeaders() {
  if (!headers) { const files = await api.syati.headers(syati().folder) as Record<string, string> | null; if (!files) return false; headers = headersOf(files); }
  const key = `${syati().folder}|${region()}`; if (symbols?.key !== key) { const text = await api.syati.names(syati().folder, region()).catch(() => ""); if (!text) return false; symbols = { key, map: symbolsIn(text) }; } return true;
}
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : more}`;
const taken = (n: string) => ed.game.scripts.problem(n) as string;

/** path: a folder with modules, or one module. pick: the one to begin with. */
export function FromCpp({ path = "", pick = "", close }: { path?: string; pick?: string; close: (v?: any) => void }) {
  const [root, setRoot] = React.useState(path || from), [list, setList] = React.useState<any[] | null>(null), [error, setError] = React.useState(""), [at, setAt] = React.useState(pick), [ready, setReady] = React.useState<boolean | null>(null), [busy, setBusy] = React.useState(false), done = React.useRef(new Map<string, any>()), [, redraw] = React.useState(0);
  React.useEffect(() => { void haveHeaders().then(setReady, (e) => { setReady(false); setError(String(e.message || e)); }); }, []);
  React.useEffect(() => {
    if (!root) return; let live = true; setList(null); setError(""); done.current.clear(); from = root;
    api.syati.sources(root).then((l: any) => { if (!live) return; const m = modulesOf(l); setList(m); setAt((a) => (m.some((x: any) => x.folder === a) ? a : m[0]?.folder || "")); }, (e: any) => { if (live) { setList([]); setError(String(e?.message || e)); } }); return () => { live = false; };
  }, [root]);
  const now = list?.find((m) => m.folder === at), found = now && done.current.get(now.folder);
  // One takes a moment, during which nothing else can be done: the name is shown first.
  React.useEffect(() => { if (!now || !ready || found) return; const t = setTimeout(() => { let r: any; try { r = convertModule(now, { all: list!, headers, symbols: symbols!.map, region: region().slice(3) } as any); } catch (e) { console.error(e); r = { failed: String((e as Error).message || e) }; } done.current.set(now.folder, r); redraw((n) => n + 1); }, 30); return () => clearTimeout(t); }, [now, ready, found]);
  const choose = async () => { const p = await api.pickFolder("Choose the folder of a module, or one with several", root || syati().modules || "", false); if (p) setRoot(p); };
  const download = async () => { setBusy(true); try { await api.syati.getHeaders(); setReady(await haveHeaders()); } catch (e) { ed.fail("The headers were not downloaded", e); } setBusy(false); };
  return <>
    <DialogHeader><DialogTitle>From C++ to Lua</DialogTitle><DialogDescription>Reads a module of Syati and writes a script that does the same, so it no longer needs a compiler. The module itself stays as it is.</DialogDescription></DialogHeader>
    {ready === false && !busy ? <Empty icon={Download} title="The headers of the game are needed" text="They say what the classes and the functions named by a module are. They are downloaded once from the GitHub page of Syati, about 5 MB, and stay on this computer."><Button size="sm" data-get-headers onClick={() => void download()}><Download />Download them</Button>{error && <p className="m-0 text-xs text-red-300">{error}</p>}</Empty>
      : ready === null || busy ? <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" />{busy ? "Downloading" : "Reading the headers of the game"}</div>
      : !root ? <Empty icon={FolderOpen} title="Where is the module?" text="A folder with ModuleInfo.json and the files of the source, or a folder that holds several of them."><Button size="sm" data-choose-cpp onClick={() => void choose()}><FolderOpen />Choose the folder…</Button></Empty>
      : <div className="grid min-h-0 flex-1 grid-cols-[250px_1fr] gap-4">
        <div className="flex min-h-0 flex-col gap-2">
          <Button size="sm" variant="secondary" className="h-8 shrink-0" title={root} onClick={() => void choose()}><FolderOpen />Another folder…</Button>
          <nav aria-label="Modules" className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto rounded-md border p-1">{!list ? <Loader2 className="m-3 size-4 animate-spin text-muted-foreground" /> : !list.length ? <p className="m-0 p-2 text-xs text-muted-foreground">{error || "No module here: its folder has a file named ModuleInfo.json."}</p>
            : list.map((m) => { const r = done.current.get(m.folder), bad = r && (r.failed || r.errors?.length || r.problems?.length || r.missing?.length); return <button key={m.folder} type="button" data-cpp={m.folder} aria-pressed={m.folder === at} onClick={() => setAt(m.folder)} className={cn("flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-accent", m.folder === at && "bg-accent")}><span className="min-w-0 flex-1 truncate">{m.name}</span>{r?.kept ? <Check aria-label="Kept" className="size-3.5 shrink-0 text-emerald-400" /> : bad ? <CircleAlert aria-label="Something to look at" className="size-3.5 shrink-0 text-amber-300" /> : null}</button>; })}</nav>
        </div>
        {now ? found ? <Result key={now.folder} m={now} r={found} root={root} kept={() => redraw((n) => n + 1)} close={close} /> : <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" />Reading {now.name}</div> : <div />}
      </div>}
  </>;
}
function Result({ m, r, root, kept, close }: { m: any; r: any; root: string; kept: () => void; close: (v?: any) => void }) {
  const [name, setName] = React.useState(() => nameFor(m, taken as any)), wrong = r.kept ? "" : taken(name), slashes = (p: string) => p.replaceAll("\\", "/").toLowerCase(), used = !!syati().modules && slashes(m.path || m.dir).startsWith(`${slashes(syati().modules)}/`), [off, setOff] = React.useState(true);
  if (r.failed) return <Empty icon={CircleAlert} title={`${m.name} could not be read`} text={r.failed} />;
  const authors = [m.info.Author].flat().filter(Boolean).join(", "), broken = r.errors.length > 0, missing = r.missing as { needs: string; data: boolean }[];
  const keep = async (open: boolean) => {
    if (wrong || broken || !(await ed.ensureMod())) return; ed.game.scripts.create(name, r.text); r.kept = name; if (used && off) await api.syati.toggle({ modules: syati().modules, folder: m.folder, on: false }).catch(() => {});
    if (open) { close(name); openScript(name); } else { toast.success(`${name} is among your scripts`); kept(); }
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3" data-converted={m.folder}>
      <div><h3 className="m-0 text-sm font-semibold">{m.name}</h3><p className="m-0 mt-0.5 text-xs text-muted-foreground">{[authors, [many(r.functions, "function"), r.objects.length > 0 && many(r.objects.length, "object"), r.hooks > 0 && many(r.hooks, "change to the game", "changes to the game"), many(r.lines, "line")].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
        {r.objects.length > 0 && <p className="m-0 mt-1 truncate text-xs text-muted-foreground" title={r.objects.join(", ")}>Objects for the galaxies: <span className="text-foreground">{r.objects.join(", ")}</span></p>}{r.with.length > 0 && <p className="m-0 mt-1 text-xs text-muted-foreground">What it takes from {r.with.join(", ")} is written in too.</p>}</div>
      {m.rest.length > 0 && <p className="m-0 text-xs leading-relaxed text-muted-foreground" data-cpp-rest>It also comes with files that are not code ({m.rest.join(", ")}), such as models or effects. The script does not bring them in: add them under Files or Models, as its page says.</p>}
      {missing.length > 0 && <p className="m-0 text-xs leading-relaxed text-amber-200" data-cpp-missing>{missing.some((x) => !x.data) ? `It needs ${missing.filter((x) => !x.data).map((x) => x.needs).join(", ")}, which is not in ${root}: put that module beside this one and choose the folder again.` : `It gives something to a module that is not here (${missing.map((x) => x.needs).join(", ")}), so that part does nothing.`}</p>}
      {broken ? <Notes title="It cannot be used as it is" rows={r.errors.map((e: any) => ({ message: e.message, where: `line ${e.line}` }))} /> : r.problems.length > 0 ? <Notes title={`${many(r.problems.length, "place")} without a translation`} text="When the game gets there the script stops and says why. Look at them after keeping the script, and write that part by hand." rows={r.problems.map((p: any) => ({ message: p.message, where: p.file ? `${p.file}${p.line ? `:${p.line}` : ""}` : "" }))} /> : <p className="m-0 flex items-center gap-1.5 text-xs" data-cpp-clean><Check className="size-3.5 text-emerald-400" />Everything has a translation. How it behaves is seen in the game only.</p>}
      <CodeBox value={r.text} lang="lua" readOnly label={`${name}.lua`} className="min-h-0 flex-1 rounded-md border" />
      <div className="flex flex-wrap items-center gap-3 border-t pt-3">
        {r.kept ? <span className="flex-1 text-xs text-muted-foreground">It is among your scripts as {r.kept}.</span> : <><label className="flex items-center gap-2 text-xs">Name<Input value={name} onChange={(e) => setName(e.target.value.replace(/\s+/g, ""))} aria-label="Name of the script" className="h-8 w-52 font-mono text-xs" /></label><span className="min-w-0 flex-1 text-xs">{wrong ? <span className="text-red-300">{wrong}</span> : used && <label className="flex items-center gap-2 text-muted-foreground"><Switch checked={off} onCheckedChange={setOff} aria-label="Turn the C++ module off" />Turn the C++ module off, so that it is not there twice</label>}</span></>}
        {r.kept ? <Button size="sm" onClick={() => { close(r.kept); openScript(r.kept); }}>Open the script<ArrowRight /></Button> : <><Button size="sm" variant="outline" disabled={!!wrong || broken} data-keep-more onClick={() => void keep(false)}>Keep and go on</Button><Button size="sm" disabled={!!wrong || broken} data-keep-cpp onClick={() => void keep(true)}><FileCode2 />Keep the script</Button></>}
      </div>
    </div>
  );
}
function Notes({ title, text, rows }: { title: string; text?: string; rows: { message: string; where: string }[] }) {
  return <div className="shrink-0" data-cpp-notes={rows.length}><SectionTitle className="mb-1">{title}</SectionTitle>{text && <p className="m-0 mb-1.5 text-xs text-muted-foreground">{text}</p>}<div className="max-h-32 divide-y overflow-y-auto rounded-md border text-xs">{rows.slice(0, 200).map((x, i) => <div key={i} className="flex gap-3 px-2.5 py-1"><span className="min-w-0 flex-1">{x.message}</span><span className="shrink-0 font-mono text-[11px] text-muted-foreground">{x.where}</span></div>)}</div></div>;
}

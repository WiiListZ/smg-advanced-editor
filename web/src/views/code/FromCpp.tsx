// Turns modules of Syati written in C++ into scripts: the modules on the left, what becomes of them on the
// right. Each can be a pack of its own, with the files it brings for the game. Nothing of a module is
// changed; what has no way in Lua is said before the script is kept.
import * as React from "react";
import { ArrowRight, Check, CircleAlert, Download, FileCode2, FolderOpen, ListChecks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { CodeBox } from "@/app/code-box";
import { Empty, SectionTitle } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { ed } from "@/app/editor";
import { filesEdit, meetFiles, type MetFile } from "@/app/pack-files";
import { api } from "../../../js/api.js";
import { packNameOf } from "../../../js/core/packs.js";
import { convertModule, headersOf, modulesOf, nameFor, symbolsIn } from "../../../js/lua/convert/index.js";
import { folderIn, librariesFor, sayMissing } from "../../../js/lua/convert/libraries.js";
import { neededBy } from "../../../js/lua/convert/modules.js";
import { infoOf, nameOfJob, plan, said } from "../../../js/lua/convert/plan.js";
import { makes, region, syati, syatiFiles } from "./make-code";
import { FileChoices, freeName, usual } from "./Packs";
import { openPack, openScript } from "./Scripts";
import { SyatiNews } from "./syati-news";

// Read once: they are 3 MB of headers and a list of 60,000 names.
let headers: any = null, symbols: { key: string; map: Map<string, number> } | null = null, from = "", stamp = 0;
async function haveHeaders() {
  if (stamp !== syatiFiles.stamp) { headers = symbols = null; stamp = syatiFiles.stamp; }
  if (!headers) { const files = await api.syati.headers(syati().folder) as Record<string, string> | null; if (!files) return false; headers = headersOf(files); }
  const key = `${syati().folder}|${region()}`; if (symbols?.key !== key) { const text = await api.syati.names(syati().folder, region()).catch(() => ""); if (!text) return false; symbols = { key, map: symbolsIn(text) }; } return true;
}
const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : more}`, slashes = (p: string) => p.replaceAll("\\", "/").toLowerCase();
/** One of the modules the game is built with now. */
const inUse = (m: any) => !!syati().modules && slashes(m.path || m.dir).startsWith(`${slashes(syati().modules)}/`);
/** A script to be: what plan() gives. kept: the name it got. */
interface Job { parts: { m: any; r: any }[]; modules: any[]; r: any; into: string | null; again: boolean; shared: string[]; against: string[] }
interface Plan { key: string; jobs: Job[]; inside: any[]; files: MetFile[] }
const ALL = "*", bad = (r: any) => !!(r.failed || r.errors?.length || r.problems?.length || r.missing?.length);

/** path: a folder with modules, or one module. modules: what was in a .zip instead. pick: the one to begin with. */
export function FromCpp({ path = "", pick = "", modules, close }: { path?: string; pick?: string; modules?: any[]; close: (v?: any) => void }) {
  const [given, setGiven] = React.useState(modules || null), [root, setRoot] = React.useState(path || from), [list, setList] = React.useState<any[] | null>(null), [error, setError] = React.useState(""), [at, setAt] = React.useState(pick), [on, setOn] = React.useState(() => new Set<string>()), [ready, setReady] = React.useState<boolean | null>(null), [busy, setBusy] = React.useState(false), [libs, setLibs] = React.useState<any[]>([]), [getting, setGetting] = React.useState(false), done = React.useRef(new Map<string, any>()), [round, redraw] = React.useReducer((n: number) => n + 1, 0), [now, setNow] = React.useState<Plan | null>(null);
  // The libraries that were taken before are there from the start.
  React.useEffect(() => { void (async () => { setLibs(modulesOf(await api.syati.libraries().catch(() => []))); setReady(await haveHeaders()); })().catch((e) => { setReady(false); setError(String(e.message || e)); }); }, []);
  React.useEffect(() => {
    done.current.clear(); setError(""); setOn(new Set()); setNow(null);
    if (given) { const m = modulesOf(given); setList(m); setOn(new Set(m.length > 1 ? m.map((x: any) => x.folder) : [])); setAt(m.length > 1 ? ALL : m[0]?.folder || ""); return; }
    if (!root) return; let live = true; setList(null); from = root;
    api.syati.sources(root).then((l: any) => { if (!live) return; const m = modulesOf(l); setList(m); setAt((a) => (m.some((x: any) => x.folder === a) ? a : m[0]?.folder || "")); }, (e: any) => { if (live) { setList([]); setError(String(e?.message || e)); } }); return () => { live = false; };
  }, [root, given]);
  const wanted: any[] = (list || []).filter((m) => (at === ALL ? on.has(m.folder) : m.folder === at)), next = ready ? wanted.find((m) => !done.current.has(m.folder)) : null, key = wanted.map((m) => m.folder).join("|"), everything = (more: any[] = libs) => [...list!, ...more.filter((l) => !list!.some((m) => m.folder.toLowerCase() === l.folder.toLowerCase() || (m.id && m.id === l.id)))], options = () => ({ all: everything(), headers, symbols: symbols!.map, region: region().slice(3) }) as any;
  // One takes a moment, during which nothing else can be done: the name is shown first.
  React.useEffect(() => { if (!next) return; const t = setTimeout(() => { let r: any; try { r = convertModule(next, options()); } catch (e) { console.error(e); r = { failed: String((e as Error).message || e) }; } done.current.set(next.folder, r); redraw(); }, 30); return () => clearTimeout(t); }, [next, round]);
  // Then which scripts they become, together with those that are here.
  React.useEffect(() => {
    if (!ready || next || !wanted.length || now?.key === key) return; let live = true; const t = setTimeout(async () => {
      const good = wanted.map((m) => ({ m, r: done.current.get(m.folder) })).filter((x) => !x.r.failed && !x.r.kept), kept = ed.game.scripts.active.filter((f: any) => f.result.program).map((f: any) => ({ name: f.name, text: f.text, kamek: f.result.kamek, objects: makes(f) }));
      let p: any; try { p = good.length ? plan(good, { ...options(), kept }) : { jobs: [], inside: [] }; } catch (e) { console.error(e); p = { jobs: [], inside: [] }; }
      const files = await meetFiles([...new Map(good.flatMap((x) => x.m.extra).map((f: any) => [f.path.toLowerCase(), f])).values()] as any); if (live) setNow({ key, ...p, files });
    }, 30); return () => { live = false; clearTimeout(t); };
  }, [ready, next, key, now, round]);
  const choose = async () => { const p = await api.pickFolder("Choose the folder of a module, or one with several", root || syati().modules || "", false); if (p) { setGiven(null); setRoot(p); } };
  const download = async () => { setBusy(true); try { await api.syati.getHeaders(); setReady(await haveHeaders()); } catch (e) { ed.fail("The headers were not downloaded", e); } setBusy(false); };
  const get: Get = { busy: getting, run: async (modules, missing) => {
    setGetting(true); try {
      const list: any[] = await api.syati.library(), first = librariesFor(missing, list); if (!first.found.length) { toast.error(`${namesOf(missing).join(", ")} ${namesOf(missing).length === 1 ? "is" : "are"} not in the list of SyatiManager`, { description: "Put that module beside this one and choose the folder again." }); return; }
      if (!(await dialogs.confirm({ title: `Download ${first.found.map(folderIn).join(", ")}?`, description: `${first.found.map((x: any) => `${x.Name}, by ${said(x.Author)}`).join("\n")}\n\n${first.found.length === 1 ? "It comes" : "They come"} from the GitHub page of the author, together with what ${first.found.length === 1 ? "it needs" : "they need"} in turn, and ${first.found.length === 1 ? "stays" : "stay"} on this computer for the next modules. Nothing is run: the code is only read.${first.lost.length ? `\n\nNot in the list: ${first.lost.join(", ")}.` : ""}`, confirmLabel: "Download" }))) return;
      let have = libs, ask = first.found; const tried = new Set<string>();
      for (let n = 0; n < 6 && ask.length; n++) { const names = ask.map(folderIn); names.forEach((x: string) => tried.add(x)); have = modulesOf(await api.syati.libraries(names)); const all = everything(have), lack = neededBy(modules, all.filter((m) => !modules.includes(m)), have.filter((m: any) => tried.has(m.folder))).missing; ask = librariesFor(lack, list).found.filter((x: any) => !tried.has(folderIn(x))); }
      done.current.clear(); setNow(null); setLibs(have); redraw();
    } catch (e) { ed.fail("The libraries were not downloaded", e); } finally { setGetting(false); }
  } };
  const tick = (folders: string[], x: boolean) => { const s = new Set(on); for (const f of folders) if (x) s.add(f); else s.delete(f); setOn(s); setAt(s.size ? ALL : at === ALL ? folders[0] : at); };
  const read = wanted.filter((m) => done.current.has(m.folder)).length, sees = now?.key === key && !next, again = () => { setNow(null); redraw(); }, where = given ? "the .zip" : root;
  return <>
    <DialogHeader><DialogTitle>From C++ to Lua</DialogTitle><DialogDescription>Reads modules of Syati and writes scripts that do the same, so they no longer need a compiler. The modules themselves stay as they are.</DialogDescription></DialogHeader>
    {ready === false && !busy ? <Empty icon={Download} title="The headers of the game are needed" text="They say what the classes and the functions named by a module are. They are downloaded once from the GitHub page of Syati, about 5 MB, and stay on this computer."><Button size="sm" data-get-headers onClick={() => void download()}><Download />Download them</Button>{error && <p className="m-0 text-xs text-red-300">{error}</p>}</Empty>
      : ready === null || busy ? <Waiting text={busy ? "Downloading" : "Reading the headers of the game"} />
      : !root && !given ? <Empty icon={FolderOpen} title="Where is the module?" text="A folder with ModuleInfo.json and the files of the source, or a folder that holds several of them. A .zip from GitHub can be dropped on the window as it is."><Button size="sm" data-choose-cpp onClick={() => void choose()}><FolderOpen />Choose the folder…</Button></Empty>
      : <><SyatiNews className="shrink-0" after={() => { done.current.clear(); setNow(null); setReady(null); void haveHeaders().then(setReady); }} /><div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-h-0 w-[250px] shrink-0 flex-col gap-2">
          <Button size="sm" variant="secondary" className="h-8 shrink-0" title={root} onClick={() => void choose()}><FolderOpen />{given ? "Choose a folder…" : "Another folder…"}</Button>
          <nav aria-label="Modules" className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto rounded-md border p-1">{!list ? <Loader2 className="m-3 size-4 animate-spin text-muted-foreground" /> : !list.length ? <p className="m-0 p-2 text-xs text-muted-foreground">{error || "No module here: its folder has a file named ModuleInfo.json."}</p>
            : <>{list.length > 1 && <div className={cn("mb-1 flex items-center gap-2 rounded border-b px-2 py-1.5 text-xs", at === ALL && "bg-accent")}><Checkbox checked={on.size === list.length ? true : on.size ? "indeterminate" : false} onCheckedChange={(x) => tick(list.map((m) => m.folder), x === true)} aria-label="All modules" data-cpp-all /><button type="button" disabled={!on.size} onClick={() => setAt(ALL)} className="min-w-0 flex-1 cursor-pointer truncate text-left disabled:cursor-default" data-cpp-chosen={on.size}>{on.size ? `${on.size} of ${list.length} chosen` : <span className="text-muted-foreground">Choose several</span>}</button></div>}
              {list.map((m) => { const r = done.current.get(m.folder); return <div key={m.folder} className={cn("flex items-center gap-2 rounded px-2 text-xs hover:bg-accent", m.folder === at && "bg-accent")}>{list.length > 1 && <Checkbox checked={on.has(m.folder)} onCheckedChange={(x) => tick([m.folder], x === true)} aria-label={`Choose ${m.name}`} data-cpp-tick={m.folder} />}<button type="button" data-cpp={m.folder} aria-pressed={m.folder === at} onClick={() => setAt(m.folder)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-1.5 text-left"><span className="min-w-0 flex-1 truncate">{m.name}</span>{r?.kept ? <Check aria-label="Kept" className="size-3.5 shrink-0 text-emerald-400" /> : r && bad(r) ? <CircleAlert aria-label="Something to look at" className="size-3.5 shrink-0 text-amber-300" /> : null}</button></div>; })}</>}</nav>
        </div>
        <Grip id="from-cpp" gap={4} min={180} />
        <div className="flex min-h-0 min-w-0 flex-1 flex-col [&>*]:min-h-0 [&>*]:flex-1">{!wanted.length ? <div /> : !sees ? <Waiting text={next ? (wanted.length > 1 ? `Reading ${next.name}, ${read + 1} of ${wanted.length}` : `Reading ${next.name}`) : "Putting the scripts together"} />
          : at === ALL ? <Several key={key} modules={wanted} results={done.current} plan={now!} where={where} get={get} close={close} /> : <One key={key} m={wanted[0]} r={done.current.get(at)} plan={now!} where={where} get={get} again={again} close={close} />}</div>
      </div></>}
  </>;
}
const Waiting = ({ text }: { text: string }) => <div className="flex min-h-0 flex-1 items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="size-4 animate-spin" />{text}</div>;

// ---- Where they go
/** OWN: a pack for each. NEW: one new pack for all of them. "" is no pack, and the others are those that are here. */
const OWN = "+", NEW = "+one";
function Where({ to, set, several }: { to: string; set: (v: string) => void; several?: boolean }) { return <SelectBox value={to} onChange={(e) => set(e.target.value)} className="h-8 w-48 text-xs" aria-label="Pack" data-cpp-to><option value={OWN}>{several ? "A pack for each" : "A pack of its own"}</option>{several && <option value={NEW}>One new pack</option>}<option value="">No pack</option>{ed.game.scripts.packs.map((p: any) => <option key={p.name} value={p.name}>{p.name}</option>)}</SelectBox>; }
const taken = (n: string) => ed.game.scripts.problem(n) as string;
/** Puts the scripts and their files into the mod, as one step. Gives back the names, or null when the person did not want a mod. */
async function bringIn(jobs: Job[], o: { to: string; called?: string; name?: string; files: MetFile[]; on: Set<string>; off: boolean; results: (m: any) => any }) {
  if (!(await ed.ensureMod())) return null; const s = ed.game.scripts; s.flush(); const names: string[] = [], used = new Set<string>(), packs = new Map<string, { name: string; info: any; rows: any[]; modules: any[] }>(), takes = new Set(o.files.filter((f) => o.on.has(f.path) || f.state === "same").map((f) => f.path));
  const pack = (name: string) => { let p = packs.get(name); if (!p) packs.set(name, p = { name, info: null, rows: [], modules: [] }); return p; };
  for (const job of jobs) {
    const there = job.into ? s.get(job.into) : null, title = nameOfJob(job.modules), as = there ? there.name : o.name || nameFor({ name: title }, ((n: string) => taken(n) || (used.has(n.toLowerCase()) ? "taken" : "")) as any); used.add(as.toLowerCase()); names.push(as);
    const p = pack(there ? there.pack : o.to === OWN ? freePack(packNameOf(title), packs) : o.to === NEW ? o.called! : o.to); p.rows.push({ as, text: job.r.text, ...(there ? { file: there } : {}) }); p.modules.push(...job.parts.map((x) => x.m));
  }
  for (const p of packs.values()) if (p.name) { const here = s.pack(p.name), files = [...new Set([...(here?.info.files || []), ...p.modules.flatMap((m) => m.extra.map((x: any) => x.path)).filter((x: string) => takes.has(x))])]; const made = infoOf(p.modules), authors = (s: string) => s.split(", ").filter(Boolean); p.info = here ? { files, author: [...new Set([...authors(here.info.author), ...authors(made.author)])].join(", ") } : { ...made, files }; }
  s.bringPacks([...packs.values()], { label: names.length === 1 ? `From C++: ${names[0]}` : `From C++: ${names.length} scripts`, also: await filesEdit(o.files.filter((f) => o.on.has(f.path) && f.state !== "same" && f.state !== "broken")) });
  jobs.forEach((job, i) => { for (const x of job.parts) o.results(x.m).kept = names[i]; }); if (o.off) for (const m of jobs.flatMap((j) => j.parts.map((x) => x.m)).filter(inUse)) await api.syati.toggle({ modules: syati().modules, folder: m.folder, on: false }).catch(() => {});
  return { names, packs: [...packs.keys()].filter(Boolean) };
}
const freePack = (name: string, also: Map<string, any>) => { let n = freeName(name); for (let i = 2; also.has(n); i++) n = freeName(`${name.slice(0, 36)} ${i}`); return n; };
/** What other modules have to be there, taken from the list of SyatiManager. */
type Get = { run: (modules: any[], missing: any[]) => Promise<void>; busy: boolean };
const namesOf = (missing: any[]) => [...new Set(missing.map((x) => sayMissing(x.needs)))] as string[];
function Missing({ modules, missing, where, get }: { modules: any[]; missing: any[]; where: string; get: Get }) {
  const l = namesOf(missing), one = l.length === 1; if (!l.length) return null;
  return <div className="flex items-center gap-3 text-xs" data-cpp-missing={l.join(",")}><p className="m-0 min-w-0 flex-1 leading-relaxed text-amber-200">{modules.length > 1 ? "Some of these use" : "It uses"} {l.join(", ")}, which {one ? "is" : "are"} not in {where}. Without {one ? "it" : "them"} a part does nothing or stops.</p><Button size="sm" variant="secondary" className="h-7 shrink-0 text-xs" disabled={get.busy} data-get-libraries onClick={() => void get.run(modules, missing)}>{get.busy ? <Loader2 className="animate-spin" /> : <Download />}Get {one ? "it" : "them"}…</Button></div>;
}
/** What is beside the code and stays behind: the folders whose files have no place on the disc. */
const behind = (m: any): string[] => m.rest.filter((d: string) => (/^disc$/i.test(d) ? !m.extra.length : !m.extra.some((x: any) => x.path.toLowerCase().startsWith(`${d.toLowerCase()}/`))));

function One({ m, r, plan: p, where, get, again, close }: { m: any; r: any; plan: Plan; where: string; get: Get; again: () => void; close: (v?: any) => void }) {
  const job = p.jobs[0], out = job?.r || r, into = job?.into, [name, setName] = React.useState(() => nameFor(m, taken as any)), [to, setTo] = React.useState(OWN), [on, setOn] = React.useState(() => usual(p.files)), [off, setOff] = React.useState(true), [busy, setBusy] = React.useState(false), wrong = r.kept || into ? "" : taken(name), used = inUse(m);
  if (r.failed) return <Empty icon={CircleAlert} title={`${m.name} could not be read`} text={r.failed} />;
  const broken = !job && !r.kept ? true : out.errors.length > 0, left = behind(m), others = job?.modules.filter((x) => x !== m).map((x) => x.name) || [];
  const keep = async (open: boolean) => {
    if (wrong || broken || busy || !job) return; setBusy(true); try { const done = await bringIn([job], { to, name, files: p.files, on, off: used && off, results: () => r }); if (!done) return; if (open) { close(done.names[0]); openScript(done.names[0]); } else { toast.success(`${done.names[0]} is among your scripts`); again(); } } catch (e) { ed.fail("The script was not kept", e); } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3" data-converted={m.folder}>
      <div><h3 className="m-0 text-sm font-semibold">{m.name}</h3><p className="m-0 mt-0.5 text-xs text-muted-foreground">{[said(m.info.Author), [many(r.functions, "function"), r.objects.length > 0 && many(r.objects.length, "object"), r.hooks > 0 && many(r.hooks, "change to the game", "changes to the game"), many(r.lines, "line")].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
        {r.objects.length > 0 && <p className="m-0 mt-1 truncate text-xs text-muted-foreground" title={r.objects.join(", ")}>Objects for the galaxies: <span className="text-foreground">{r.objects.join(", ")}</span></p>}{r.with.length > 0 && <p className="m-0 mt-1 text-xs text-muted-foreground">What it takes from {r.with.join(", ")} is written in too.</p>}</div>
      {into && !r.kept && <p className="m-0 text-xs leading-relaxed" data-cpp-into={into}>{job!.again ? `The script ${into} was made from this module before: keeping it writes that one again, and what you changed in it by hand is lost.` : `It goes into the script ${into}, made from ${others.join(", ")}: both have ${job!.shared.join(", ") || "the same library"} in them, and in two scripts only one of them would work.`}</p>}
      {!!job?.against.length && !r.kept && <p className="m-0 text-xs leading-relaxed text-amber-200" data-cpp-against>It cannot be in the game together with {job.against.join(", ")}: they change the same place of its code or make the same object, and only one of them works. If that one is from C++ too and nobody changed it, choose a folder that has both modules, and they become one script.</p>}
      {left.length > 0 && <p className="m-0 text-xs leading-relaxed text-muted-foreground" data-cpp-rest>It also comes with files that have no place of their own on the disc ({left.join(", ")}). They are not taken over: add them under Files or Models, as its page says.</p>}
      <Missing modules={[m]} missing={r.missing} where={where} get={get} />
      {r.errors.length > 0 ? <Notes title="It cannot be used as it is" rows={r.errors.map((e: any) => ({ message: e.message, where: `line ${e.line}` }))} /> : r.problems.length > 0 ? <Notes title={`${many(r.problems.length, "place")} without a translation`} text="When the game gets there the script stops and says why. Look at them after keeping the script, and write that part by hand." rows={r.problems.map((p: any) => ({ message: p.message, where: p.file ? `${p.file}${p.line ? `:${p.line}` : ""}` : "" }))} /> : <p className="m-0 flex items-center gap-1.5 text-xs" data-cpp-clean><Check className="size-3.5 text-emerald-400" />Everything has a translation. How it behaves is seen in the game only.</p>}
      {p.files.length > 0 && !r.kept && <div className="flex shrink-0 flex-col gap-1.5 text-xs"><span className="font-medium">Files for the game</span><FileChoices files={p.files} on={on} set={setOn} /></div>}
      <CodeBox value={out.text} lang="lua" readOnly label={`${into || name}.lua`} className="min-h-0 flex-1 rounded-md border" />
      <div className="flex flex-wrap items-center gap-3 border-t pt-3">
        {r.kept ? <span className="flex-1 text-xs text-muted-foreground">It is among your scripts as {r.kept}.</span> : <>{!into && <><label className="flex items-center gap-2 text-xs">Name<Input value={name} onChange={(e) => setName(e.target.value.replace(/\s+/g, ""))} aria-label="Name of the script" className="h-8 w-44 font-mono text-xs" /></label><label className="flex items-center gap-2 text-xs">In<Where to={to} set={setTo} /></label></>}<span className="min-w-0 flex-1 text-xs">{wrong ? <span className="text-red-300">{wrong}</span> : used && <TurnOff on={off} set={setOff} />}</span></>}
        {r.kept ? <Button size="sm" onClick={() => { close(r.kept); openScript(r.kept); }}>Open the script<ArrowRight /></Button> : <><Button size="sm" variant="outline" disabled={!!wrong || broken || busy} data-keep-more onClick={() => void keep(false)}>Keep and go on</Button><Button size="sm" disabled={!!wrong || broken || busy} data-keep-cpp onClick={() => void keep(true)}><FileCode2 />{into ? `Write it into ${into}` : "Keep the script"}</Button></>}
      </div>
    </div>
  );
}
const TurnOff = ({ on, set, several }: { on: boolean; set: (v: boolean) => void; several?: boolean }) => <label className="flex items-center gap-2 text-muted-foreground"><Switch checked={on} onCheckedChange={set} aria-label={several ? "Turn the C++ modules off" : "Turn the C++ module off"} />{several ? "Turn the C++ modules off, so that they are not there twice" : "Turn the C++ module off, so that it is not there twice"}</label>;

/** What the chosen ones become: one line for each script. */
function Several({ modules, results, plan: p, where, get, close }: { modules: any[]; results: Map<string, any>; plan: Plan; where: string; get: Get; close: (v?: any) => void }) {
  const [to, setTo] = React.useState(OWN), [called, setCalled] = React.useState("Modules"), [on, setOn] = React.useState(() => usual(p.files)), [off, setOff] = React.useState(true), [busy, setBusy] = React.useState(false), good = p.jobs.filter((j) => !j.r.errors.length), used = good.some((j) => j.parts.some((x) => inUse(x.m))), fresh = good.some((j) => !j.into);
  const wrong = to === NEW && fresh ? ed.game.scripts.packProblem(called.trim()) : "", failed = modules.filter((m) => results.get(m.folder).failed), kept = modules.filter((m) => results.get(m.folder).kept);
  const keep = async () => {
    if (!good.length || wrong || busy) return; setBusy(true); try { const done = await bringIn(good, { to, called: called.trim(), files: p.files, on, off: used && off, results: (m) => results.get(m.folder) }); if (!done) return; close(true); if (done.packs.length) openPack(done.packs[0]); else openScript(done.names[0]); toast.success(`${many(done.names.length, "script")} from C++`, { description: "Ctrl+Z takes them back." }); } catch (e) { ed.fail("The scripts were not kept", e); } finally { setBusy(false); }
  };
  const says = (j: Job) => [j.r.errors.length ? `It cannot be used as it is: ${j.r.errors[0].message}` : "", j.into ? (j.again ? `Writes ${j.into} again, which was made from it` : `Goes into the script ${j.into}, which has the same library`) : j.parts.length > 1 ? `One script: they all have ${j.shared.join(", ") || "the same library"} in them` : "", j.r.objects.length ? `${j.r.objects.length === 1 ? "Object" : "Objects"}: ${j.r.objects.join(", ")}` : "", j.r.problems.length ? `${many(j.r.problems.length, "place")} without a translation` : "", j.r.missing.length ? `Uses ${namesOf(j.r.missing).join(", ")}, not in ${where}` : "", j.against.length ? `It cannot be in the game together with ${j.against.join(", ")}, which changes the same place of its code or makes the same object` : ""].filter(Boolean).join(". ") || "Everything has a translation";
  const left = [...new Set(modules.flatMap((m) => (behind(m).length ? [m.name] : [])))];
  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-3" data-cpp-several={p.jobs.length}>
      <div><h3 className="m-0 text-sm font-semibold">{many(modules.length, "module")}, {many(p.jobs.length, "script")}</h3><p className="m-0 mt-0.5 text-xs text-muted-foreground">Click a module on the left to read what becomes of it.</p></div>
      <Missing modules={modules} missing={modules.flatMap((m) => results.get(m.folder).missing || [])} where={where} get={get} />
      <div className="min-h-0 flex-1 overflow-y-auto rounded-md border">{p.jobs.map((j) => { const red = j.r.errors.length > 0, amber = !red && (j.r.problems.length > 0 || j.against.length > 0 || j.r.missing.length > 0); return <div key={j.parts.map((x) => x.m.folder).join("|")} className="flex min-h-11 items-start gap-3 border-b px-3 py-2 text-xs last:border-b-0" data-cpp-job={j.parts.map((x) => x.m.folder).join(",")} data-into={j.into || ""}>{red || amber ? <CircleAlert className={cn("mt-px size-4 shrink-0", red ? "text-red-400" : "text-amber-300")} /> : <Check className="mt-px size-4 shrink-0 text-emerald-400" />}<span className="min-w-0 flex-1"><span className="block font-medium">{j.parts.map((x) => x.m.name).join(", ")}</span><span className="block leading-relaxed text-muted-foreground">{says(j)}.</span></span></div>; })}
        {p.inside.length > 0 && <div className="flex min-h-9 items-center gap-3 border-b px-3 py-1.5 text-xs text-muted-foreground last:border-b-0" data-cpp-inside><ListChecks className="size-4 shrink-0" /><span className="min-w-0 flex-1">{p.inside.map((m) => m.name).join(", ")}: only for other modules, and written into those that use {p.inside.length === 1 ? "it" : "them"}.</span></div>}
        {failed.map((m) => <div key={m.folder} className="flex min-h-9 items-center gap-3 border-b px-3 py-1.5 text-xs last:border-b-0"><CircleAlert className="size-4 shrink-0 text-red-400" /><span className="min-w-0 flex-1">{m.name} could not be read: {results.get(m.folder).failed}</span></div>)}
        {kept.map((m) => <div key={m.folder} className="flex min-h-9 items-center gap-3 border-b px-3 py-1.5 text-xs text-muted-foreground last:border-b-0"><Check className="size-4 shrink-0 text-emerald-400" /><span className="min-w-0 flex-1">{m.name} is among your scripts as {results.get(m.folder).kept}.</span></div>)}</div>
      {p.files.length > 0 && <div className="flex shrink-0 flex-col gap-1.5 text-xs"><span className="font-medium">Files for the game</span><FileChoices files={p.files} on={on} set={setOn} /></div>}
      {left.length > 0 && <p className="m-0 text-xs leading-relaxed text-muted-foreground" data-cpp-rest>{left.join(", ")} {left.length === 1 ? "comes" : "come"} with other files too, which have no place of their own on the disc: look at {left.length === 1 ? "its page" : "their pages"} for what to do with them.</p>}
      <div className="flex flex-wrap items-center gap-3 border-t pt-3">
        {fresh && <label className="flex items-center gap-2 text-xs">Put them in<Where several to={to} set={setTo} /></label>}{fresh && to === NEW && <Input value={called} onChange={(e) => setCalled(e.target.value)} aria-label="Name of the pack" className="h-8 w-44 text-xs" />}<span className="min-w-0 flex-1 text-xs">{wrong ? <span className="text-red-300">{wrong}</span> : used && <TurnOff several on={off} set={setOff} />}</span>
        <Button size="sm" disabled={!good.length || !!wrong || busy} data-keep-several onClick={() => void keep()}><FileCode2 />{good.length ? `Keep ${many(good.length, "script")}` : "Nothing to keep"}</Button>
      </div>
    </div>
  );
}
function Notes({ title, text, rows }: { title: string; text?: string; rows: { message: string; where: string }[] }) {
  return <div className="shrink-0" data-cpp-notes={rows.length}><SectionTitle className="mb-1">{title}</SectionTitle>{text && <p className="m-0 mb-1.5 text-xs text-muted-foreground">{text}</p>}<div className="max-h-32 divide-y overflow-y-auto rounded-md border text-xs">{rows.slice(0, 200).map((x, i) => <div key={i} className="flex gap-3 px-2.5 py-1"><span className="min-w-0 flex-1">{x.message}</span><span className="shrink-0 font-mono text-[11px] text-muted-foreground">{x.where}</span></div>)}</div></div>;
}

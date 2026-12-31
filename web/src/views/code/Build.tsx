// Puts the code of the mod together. Scripts and copied objects need nothing else; C++ modules need the
// tools of Syati and a compiler.
import * as React from "react";
import { Check, ChevronRight, CircleDashed, Download, FolderOpen, Hammer, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { SectionTitle, sizeText, useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { api, disk } from "../../../js/api.js";
import { binPath, brokenScripts, buildCode, canCompile, clashesNow, clashText, codeState, copies, otherModules, setSyati, syati, type Built } from "./make-code";
import { chooseModules, unsavedModules } from "./Modules";
import { syatiNews, updateSyati, useSyatiNews } from "./syati-news";

let last: (Built & { when: Date; game: any }) | null = null;
const STATE = { none: ["No code yet", "There are no scripts and nothing was built."], missing: ["Not built yet", "Starting the game or exporting the mod does it too."], old: ["Changed since the last build", "Starting the game or exporting the mod builds it again."], ready: ["Up to date", "The mod has the code of your scripts."] } as const;

async function chooseSyati() {
  const p = await api.pickFolder("Choose the folder of Syati", syati().folder || "", true); if (!p) return; const at = p.replaceAll("\\", "/");
  // The folder itself, or one that has it inside.
  const options = [at, `${at}/Syati`, `${at}/syati`]; let found = at; for (const o of options) if (await api.exists(`${o}/include`) && await api.exists(`${o}/symbols`)) { found = o; break; }
  const names = (await disk.list(found).catch(() => [])).map((f: any) => f.path), tool = names.find((n: string) => /^SyatiModuleBuildTool\.exe$/i.test(n)), modules = names.find((n: string) => /^Modules$/i.test(n)), s = syati();
  await setSyati({ folder: found, ...(tool && !s.tool ? { tool: `${found}/${tool}` } : {}), ...(modules && !s.modules ? { modules: `${found}/${modules}` } : {}) });
}
export function Build() {
  useEditor(); const s = syati(), [stamp, setStamp] = React.useState(0), again = () => setStamp((n) => n + 1), [busy, setBusy] = React.useState(""), [result, setResult] = React.useState(last?.game === ed.game ? last : null), log = React.useRef<HTMLPreElement>(null);
  const have = useJob<any>(() => api.syati.status(s), [s.folder, s.modules, s.tool, stamp]).value || {}, on = useJob<any[]>(() => otherModules(), [s.modules, stamp]).value || [], [wanted, setWanted] = React.useState<boolean | null>(null), open = wanted ?? on.length > 0, news = useSyatiNews(open && !!s.folder);
  React.useEffect(() => { const f = () => again(); window.addEventListener("focus", f); return () => window.removeEventListener("focus", f); }, []);
  React.useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [result, busy]);
  const smg2 = ed.game?.id === "smg2" && !!ed.game.scripts, scripts: any[] = smg2 ? ed.game.scripts.active : [], off: string[] = smg2 ? ed.game.scripts.packs.filter((p: any) => !p.on && p.scripts.length).map((p: any) => p.name) : [], clash = smg2 ? clashesNow() : [], wrong = smg2 ? brokenScripts() : [], own = smg2 ? copies() : [], state = smg2 ? codeState() : "none", said = ed.inGame && state !== "none" ? ["Needs a mod", "Code is loaded by Riivolution or Dolphin: it cannot go into the game itself. The editor asks for the name of the mod."] : STATE[state], ready = canCompile(have), something = scripts.length > wrong.length || own.length > 0 || state === "old" || (on.length > 0 && ready);
  const get = async () => {
    const folder = s.folder || (await api.pickFolder("Choose an empty folder for Syati", "", true)); if (!folder) return;
    if (!(await dialogs.confirm({ title: "Download the parts?", description: `These free parts are downloaded from the GitHub pages of their authors into\n${folder}\n\n· Syati: the headers of the game\n· Kamek: the linker\n· SyatiModuleBuildTool: builds the modules`, confirmLabel: "Download" }))) return;
    setBusy("Downloading"); try { const r = await api.syati.setup(folder); await setSyati({ folder: r.folder.replaceAll("\\", "/"), tool: r.tool.replaceAll("\\", "/"), modules: s.modules || r.modules.replaceAll("\\", "/") }); toast.success(r.done.length ? `Downloaded ${r.done.join(", ")}` : "Everything was already there"); } catch (e) { ed.fail("The download did not finish", e); } setBusy(""); again();
  };
  const run = async () => {
    ed.game.scripts.flush(); if (on.length && ready && unsavedModules() && !(await dialogs.confirm({ title: "Some module files are not saved", description: "The build uses what is on the disk. Save them first to have the latest changes.", confirmLabel: "Build anyway" }))) return;
    setBusy("Starting"); let r: Built; try { r = await buildCode(setBusy); } catch (e) { r = { ok: false, log: String((e as Error)?.message || e) }; }
    last = { ...r, when: new Date(), game: ed.game }; setResult(last); setBusy(""); again(); if (r.ok) toast.success("The code is ready", { description: "The game loads it as it starts." }); else toast.error("The code was not built", { description: "The last lines of the page say why." });
  };
  const refresh = async () => { try { if (!news && !(await syatiNews(true))) { toast.success("Syati is up to date"); return; } if (await updateSyati()) again(); } catch (e) { ed.fail("Syati was not updated", e); } };
  const parts: [boolean, string, string, React.ReactNode][] = [
    [have.modules, "Modules folder", s.modules || "Where your modules are.", <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void chooseModules()}><FolderOpen />Choose…</Button>],
    [have.headers, "Syati", news ? `The headers of the game. The page of Syati has changes of ${new Date(news.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}${news.clone ? ": its folder is kept with git, run git pull there." : `, in ${news.files.length} ${news.files.length === 1 ? "file" : "files"}.`}` : "The headers of the game.", <>{have.headers && !news?.clone && <Button size="sm" variant={news ? "secondary" : "ghost"} className="h-7 text-xs" data-syati-check onClick={() => void refresh()}><RefreshCw />{news ? "Update…" : "Check for changes"}</Button>}<Button size="sm" variant="ghost" className="h-7 text-xs" data-choose-syati onClick={() => void chooseSyati()}><FolderOpen />{s.folder ? "Change…" : "I have it…"}</Button></>],
    [have.linker, "Kamek", "The linker, in deps/Kamek inside the Syati folder.", null],
    [have.tool, "SyatiModuleBuildTool", "Builds all the modules together.", <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={async () => { const p = await api.openFile([{ name: "SyatiModuleBuildTool", extensions: ["exe"] }], "Choose SyatiModuleBuildTool.exe"); if (p) await setSyati({ tool: p }); }}><FolderOpen />Choose…</Button>],
    [have.compiler && have.assembler, "CodeWarrior", "The compiler Nintendo's tools used. It is commercial software, so the editor cannot give it to you: put your own mwcceppc.exe and mwasmeppc.exe in deps/CodeWarrior inside the Syati folder.", s.folder ? <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={async () => { const d = `${s.folder}/deps/CodeWarrior`; if (!(await api.exists(d))) await disk.write(`${d}/Put mwcceppc.exe and mwasmeppc.exe here.txt`, new Uint8Array()); await api.reveal(d); }}><FolderOpen />Open the folder</Button> : null],
  ];
  const list = [scripts.length && `${scripts.length} ${scripts.length === 1 ? "script" : "scripts"}`, own.length && `${own.length} copied ${own.length === 1 ? "object" : "objects"}`, ready && on.length && `${on.length} C++ ${on.length === 1 ? "module" : "modules"}`].filter(Boolean).join(", ") || "Nothing yet: write a script first";
  return (
    <div className="h-full overflow-y-auto"><div className="mx-auto flex max-w-[860px] flex-col gap-6 p-6 text-[13px]">
      <section>
        <SectionTitle>Build</SectionTitle>
        {!smg2 ? <p className="m-0 text-xs text-muted-foreground">Open Galaxy 2 to build code for it: Galaxy 1 has no scripts.</p> : <div className="rounded-md border">
          <dl className="m-0 grid grid-cols-[130px_1fr] gap-x-3 gap-y-1.5 p-3 text-xs"><dt className="text-muted-foreground">Goes in</dt><dd className="m-0" data-goes-in>{list}{off.length > 0 && <span className="text-muted-foreground">. {off.length === 1 ? "The pack" : "The packs"} {off.join(", ")} {off.length === 1 ? "is" : "are"} off.</span>}</dd><dt className="text-muted-foreground">Becomes</dt><dd className="m-0 font-mono text-[11.5px]">{binPath()}</dd><dt className="text-muted-foreground">Now</dt><dd className="m-0" data-code-state={state}><span className={cn(state === "ready" ? "text-emerald-300" : state !== "none" && "text-amber-200")}>{said[0]}.</span> <span className="text-muted-foreground">{said[1]}</span></dd></dl>
          {wrong.length > 0 && <p className="m-0 border-t px-3 py-2 text-xs leading-relaxed text-amber-200">{wrong.map((f) => f.name).join(", ")} {wrong.length === 1 ? "has" : "have"} mistakes and will be left out of the build.</p>}
          {clash.map((c) => <p key={`${c.a}|${c.b}`} className="m-0 border-t px-3 py-2 text-xs leading-relaxed text-amber-200" data-clash>{clashText(c)}</p>)}
          {on.length > 0 && !ready && <p className="m-0 border-t px-3 py-2 text-xs leading-relaxed text-amber-200">{on.map((m) => m.name).join(", ")} {on.length === 1 ? "is" : "are"} written in C++ and will be left out: something of the list below is missing.</p>}
          <div className="flex items-center gap-2 border-t p-3"><Button size="sm" data-build disabled={!something || !!busy} onClick={() => void run()}>{busy && busy !== "Downloading" ? <Loader2 className="animate-spin" /> : <Hammer />}Build the code</Button><span className="text-xs text-muted-foreground">{busy ? `${busy}…` : "The editor does it by itself, nothing else has to be installed."}</span></div>
        </div>}
      </section>
      {result && <section>
        <SectionTitle>Last build</SectionTitle>
        <div className="mb-2 flex items-center gap-2 text-xs">{result.ok ? <Check className="size-4 text-emerald-400" /> : <X className="size-4 text-red-400" />}{result.ok ? `Built${result.size ? `, ${sizeText(result.size)}` : ""}` : "Not built"} at {result.when.toLocaleTimeString()}</div>
        <pre ref={log} data-build-log className="m-0 max-h-[320px] overflow-auto whitespace-pre-wrap rounded-md border bg-black/25 p-3 font-mono text-[11.5px] leading-relaxed">{result.log.trim() || "Nothing to say."}</pre>
      </section>}
      <section>
        <SectionTitle action={open && (!have.headers || !have.linker || !have.tool) && <Button size="sm" variant="secondary" className="h-7 text-xs" data-get-parts disabled={!!busy} onClick={get}>{busy === "Downloading" ? <Loader2 className="animate-spin" /> : <Download />}Download the free parts</Button>}><button type="button" data-cpp-parts aria-expanded={open} onClick={() => setWanted(!open)} className="flex cursor-pointer items-center gap-1"><ChevronRight className={cn("size-3.5 transition-transform", open && "rotate-90")} />C++ modules</button></SectionTitle>
        <p className="m-0 mb-2 text-xs leading-relaxed text-muted-foreground">Only for modules written in C++, yours or from the library. Scripts and copied objects need none of this.</p>
        {open && <div className="divide-y rounded-md border">{parts.map(([ok, name, text, action]) => <div key={name} data-part={name} data-ok={!!ok} className="flex items-center gap-3 px-3 py-2">{ok ? <Check className="size-4 shrink-0 text-emerald-400" /> : <CircleDashed className="size-4 shrink-0 text-muted-foreground" />}<div className="min-w-0 flex-1"><div className="text-xs font-medium">{name}</div><div className="text-[11.5px] leading-snug text-muted-foreground">{text}</div></div>{action}</div>)}</div>}
      </section>
    </div></div>
  );
}

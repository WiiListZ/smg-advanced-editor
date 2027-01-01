// The tutorials: a list to search in, and one at a time with its steps, what can go wrong and what to
// read next. "Follow it step by step" leaves this window and keeps the steps beside the work.
import * as React from "react";
import { ArrowRight, Check, Copy, FilePlus2, Footprints, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { Grip } from "@/app/grip";
import { ed, useEditor, type Workspace } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { showMovies } from "@/app/movie-place";
import { openHome } from "@/app/windows";
import { openLessons } from "@/views/code/Learn";
import { highlight } from "../../../js/core/highlight.js";
import { findTutorials, isKey, markup, tutorialsFor } from "../../../js/data/tutorials.js";

/** Goes where a tutorial starts. Places inside a galaxy need one open: without it, the list of galaxies. */
export function openPlace(place: string) {
  const code = place === "lessons" || place === "syati", [view, tab] = place.split(":");
  if (place === "lessons") return openLessons(); if (!ed.game && !code) return ed.setWorkspace("home");
  if (place === "import") return void dialogs.open("importModel"); if (place === "movies") return showMovies();
  if ((place === "galaxies" || place === "home") && ed.solo) return void openHome(place);
  if (view === "level") { if (!ed.stage) return ed.setWorkspace("galaxies"); ed.setWorkspace("level"); return ed.setLevelTab(tab); }
  ed.setWorkspace(view as Workspace);
}
export function placeLabel(t: any) { const [label, place] = t.go; return !ed.game && place !== "lessons" && place !== "syati" ? "Go to Home" : place.startsWith("level:") && !ed.stage ? "Choose a galaxy" : label; }
/** The tutorial about what is on the screen now. */
export function tutorialHere(): string | undefined {
  const LEVEL: Record<string, string> = { cameras: "cameras", check: "mistakes", outline: "objects" };
  const VIEW: Record<string, string> = { galaxies: "first", models: "textures", screens: "screens", cutscenes: "cutscenes", text: "dialogue", audio: "music", tables: "tables", files: "files", syati: "script", mod: "changes", worldmap: "worldmap", gle: "gle" };
  return ed.workspace === "level" ? LEVEL[ed.levelTab] : VIEW[ed.workspace];
}

/** A text of the tutorials: names of buttons, keys and code stand out. */
export function Marked({ text }: { text: string }) {
  return <>{markup(text).map((m: any, i: number) => m.kind === "label" ? <b key={i} className="font-semibold text-foreground">{m.text}</b> : m.kind === "key" ? (isKey(m.text) ? <Kbd key={i} className="mx-px h-5 px-1.5 align-baseline text-[11px] text-foreground">{m.text}</Kbd> : <code key={i} className="rounded bg-muted px-1 py-px font-mono text-[0.92em] text-sky-200">{m.text}</code>) : m.text)}</>;
}
/** Lines of a script, to copy or to keep. */
export function Lines({ name, code }: { name: string; code: string }) {
  const html = React.useMemo(() => highlight(code, "lua").join("\n"), [code]);
  const copy = async () => { await navigator.clipboard.writeText(code); toast.success("Copied", { duration: 1500 }); };
  const keep = async () => { if (!(await ed.ensureMod())) return; const scripts = ed.game.scripts, wrong = scripts.problem(name); if (wrong) { toast.error(wrong); return; } scripts.create(name, `${code}\n`); toast.success(`${name} is among your scripts`, { description: "Tools › Code shows it, with the object doing what it says." }); };
  return (
    <div className="mt-1 overflow-hidden rounded-md border bg-[#17181b]" data-lines={name}>
      <div className="flex h-7 items-center gap-1 border-b px-2 text-[11px] text-muted-foreground"><span className="flex-1 truncate font-mono">{name}.lua</span>
        <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={() => void copy()}><Copy className="size-3" />Copy</Button>
        {ed.game?.id === "smg2" && <Button size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" title={`Makes the script ${name} with these lines`} data-keep-lines onClick={() => void keep()}><FilePlus2 className="size-3" />Make this script</Button>}</div>
      <div className="code-box max-h-[420px] overflow-auto px-3 py-2"><pre className="m-0 font-mono text-[12px] leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}
export function Step({ step }: { step: any }) {
  if (step.code) return <Lines name={step.name} code={step.code} />;
  const [what, why] = Array.isArray(step) ? step : [step, ""];
  return <><div><Marked text={what} /></div>{why && <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground"><Marked text={why} /></div>}</>;
}

/** Keeps the steps beside the work, in every window of the editor. */
export function follow(id: string, at = 0) { void ed.saveSettings({ following: { id, at } }); }
const done = () => new Set<string>(ed.settings.tutorialsDone || []);
let last = "", words = "";
export function Tutorials({ initial, close }: { initial?: string; close: () => void }) {
  useEditor(); const all = tutorialsFor(ed.gameId) as any[], [id, setId] = React.useState(() => [initial, last, all[0].id].find((x) => all.some((t) => t.id === x))!), [q, setQ] = React.useState(initial ? "" : words), page = React.useRef<HTMLDivElement>(null), list = React.useRef<HTMLElement>(null);
  const shown = findTutorials(all, q) as any[], t = all.find((x) => x.id === id) || all[0], read = done(); last = id; words = q;
  React.useEffect(() => { page.current?.scrollTo(0, 0); list.current?.querySelector(`[data-pick="${id}"]`)?.scrollIntoView({ block: "nearest" }); }, [id]);
  let group = "";
  return (
    <div className="flex h-full min-h-0 gap-5">
      <div className="flex min-h-0 w-[250px] shrink-0 flex-col gap-2">
        <div className="relative shrink-0"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a tutorial" aria-label="Find a tutorial" className="h-8 pl-8 text-xs" /></div>
        <nav ref={list} aria-label="Tutorials" className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto pr-1">
          {!shown.length && <p className="m-0 px-2 py-3 text-xs text-muted-foreground">Nothing with these words.</p>}
          {shown.map((x) => { const head = !q.trim() && x.group !== group; group = x.group; return <React.Fragment key={x.id}>
            {head && <div className="px-2 pb-1 pt-3 text-[11px] font-medium text-muted-foreground first:pt-0">{x.group}</div>}
            <button type="button" data-pick={x.id} aria-pressed={x.id === t.id} onClick={() => setId(x.id)} className={cn("flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs", x.id === t.id ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}><span className="min-w-0 flex-1">{x.title}</span>{read.has(x.id) && <Check aria-label="Done" className="size-3.5 shrink-0 text-emerald-400" />}</button>
          </React.Fragment>; })}
        </nav>
      </div>
      <Grip id="tutorials" gap={5} min={180} />
      <div ref={page} className="min-h-0 min-w-0 flex-1 overflow-y-auto pr-3" data-tutorial={t.id}>
        <Page t={t} all={all} pick={setId} close={close} />
      </div>
    </div>
  );
}
function Page({ t, all, pick, close }: { t: any; all: any[]; pick: (id: string) => void; close: () => void }) {
  const next = (t.next || []).map((id: string) => all.find((x) => x.id === id)).filter(Boolean), H = "m-0 text-[13px] font-semibold";
  return (
    <article className="flex max-w-[76ch] flex-col gap-5 pb-4">
      <header><h3 className="m-0 text-[15px] font-semibold">{t.title}</h3><p className="m-0 mt-1 text-muted-foreground">{t.summary}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" data-follow title="This window closes, and a small one shows a step at a time while you work" onClick={() => { close(); follow(t.id); openPlace(t.go[1]); }}><Footprints />Follow it step by step</Button><Button size="sm" variant="secondary" data-go onClick={() => { close(); openPlace(t.go[1]); }}>{placeLabel(t)}<ArrowRight /></Button></div></header>
      {t.parts.map((p: any, i: number) => <section key={i} className="flex flex-col gap-2">
        {p.title && <h4 className={H}>{p.title}</h4>}{p.text && <p className="m-0 text-muted-foreground"><Marked text={p.text} /></p>}
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">{p.steps.map((s: any, k: number) => s.code ? <li key={k} className="pl-7"><Step step={s} /></li> : <li key={k} className="grid grid-cols-[28px_1fr]"><span className="tabular-nums text-muted-foreground">{p.steps.slice(0, k + 1).filter((x: any) => !x.code).length}.</span><div className="min-w-0"><Step step={s} /></div></li>)}</ol>
      </section>)}
      {t.tips?.length > 0 && <section className="flex flex-col gap-1.5 border-t pt-4"><h4 className={H}>Good to know</h4><ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-muted-foreground">{t.tips.map((s: string, i: number) => <li key={i}><Marked text={s} /></li>)}</ul></section>}
      {t.problems?.length > 0 && <section className="flex flex-col gap-2 border-t pt-4"><h4 className={H}>If something does not work</h4><dl className="m-0 flex flex-col gap-2">{t.problems.map(([what, why]: string[], i: number) => <div key={i}><dt><Marked text={what} /></dt><dd className="m-0 text-muted-foreground"><Marked text={why} /></dd></div>)}</dl></section>}
      {next.length > 0 && <section className="flex flex-col gap-1.5 border-t pt-4"><h4 className={H}>Read next</h4><div className="flex flex-wrap gap-2">{next.map((x: any) => <Button key={x.id} size="sm" variant="outline" className="h-7 text-xs" data-next={x.id} onClick={() => pick(x.id)}>{x.title}</Button>)}</div></section>}
    </article>
  );
}

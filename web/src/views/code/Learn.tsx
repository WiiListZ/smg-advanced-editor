// Clear, step-by-step tutorials for using Lua on SMG2 inside SMG Advanced Editor,
// paired with a live sandbox and the 3D Try-it simulator.
import * as React from "react";
import { ArrowLeft, ArrowRight, BookOpen, Copy, FileCode2, FilePlus2, FlaskConical, Play, RotateCcw, Search, TriangleAlert } from "lucide-react";
import { WikiButton } from "@/app/wiki";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { CodeBox, type CodeHandle, type Mark } from "@/app/code-box";
import { dialogs } from "@/app/dialogs-store";
import { highlight } from "../../../js/core/highlight.js";
import { compile } from "../../../js/lua/compile.js";
import { isCode, LESSONS } from "../../../js/lua/lessons.js";
import { suggest } from "../../../js/lua/complete.js";
import { Reference } from "./Reference";
import { openScript, Problems } from "./Scripts";
import { TryOut } from "./TryOut";

const memory = { at: 0, want: null as number | null, texts: {} as Record<string, string>, side: "try" as "try" | "help" };
/** Opens the scripting guides, at a specific topic if one is named. */
export const openLessons = (id?: string) => { if (id) memory.want = Math.max(0, LESSONS.findIndex((l) => l.id === id)); ed.codeTab = "learn"; ed.setWorkspace("syati"); };

const KEY_RE = /^(Ctrl\+Space|Ctrl\+[A-Z]|F[1-9]|F1[0-2]|Esc|Enter|Tab|Shift|Alt|[WASDGR])$/;

/** Clean prose with **bold**, `code`, and keyboard shortcuts (<Kbd>) — no noisy pills. */
export function Prose({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return <>{parts.map((p, i) => {
    if (p.startsWith("`") && p.endsWith("`")) {
      const inner = p.slice(1, -1);
      if (KEY_RE.test(inner)) return <Kbd key={i} className="mx-px h-5 px-1.5 align-baseline text-[11px] text-foreground">{inner}</Kbd>;
      return <code key={i} className="font-mono text-[0.92em] text-sky-200">{inner}</code>;
    }
    if (p.startsWith("**") && p.endsWith("**")) return <strong key={i} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>;
    return p;
  })}</>;
}

function Example({ code, caption, onLoad }: { code: string; caption?: string; onLoad?: (code: string) => void }) {
  const html = React.useMemo(() => highlight(code, "lua").join("\n"), [code]);
  const copy = () => { void navigator.clipboard.writeText(code).then(() => toast.success("Copied", { duration: 1200 })); };
  return (
    <div className="overflow-hidden rounded-md border bg-[#17181b]">
      <div className="flex h-7 items-center gap-1 border-b px-2.5 text-[11px] text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">{caption || "Example"}</span>
        {onLoad && <Button type="button" size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={() => onLoad(`${code.trimEnd()}\n`)}><Play className="size-3" />Try in sandbox</Button>}
        <Button type="button" size="sm" variant="ghost" className="h-6 px-1.5 text-[11px]" onClick={copy}><Copy className="size-3" />Copy</Button>
      </div>
      <div className="code-box overflow-x-auto px-3 py-2"><pre className="m-0 font-mono text-[12px] leading-relaxed" dangerouslySetInnerHTML={{ __html: html }} /></div>
    </div>
  );
}

export function Learn() {
  useEditor();
  const all = LESSONS as any[];
  const [at, setAt] = React.useState(Math.min(memory.at, all.length - 1));
  const [query, setQuery] = React.useState("");
  memory.at = at;
  const l = all[at], go = (n: number) => { setAt(n); };
  React.useEffect(() => { if (memory.want === null) return; setAt(memory.want); memory.want = null; }, [ed.version]);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = all.map((x, i) => ({ x, i })).filter(({ x }) => !words.length || words.every((w) => `${x.title} ${x.summary || ""} ${x.chapter || ""}`.toLowerCase().includes(w)));
  let lastChapter = "";
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="lessons" className="size-full">
      <ResizablePanel defaultSize={19} minSize={14} maxSize={28} className="flex h-full min-h-0 flex-col bg-sidebar">
        <nav aria-label="Scripting guides" className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-muted-foreground" />
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a topic" aria-label="Find a topic" className="h-7 pl-7 text-xs" />
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {!filtered.length && <p className="m-0 px-2 py-4 text-center text-xs text-muted-foreground">No topics match.</p>}
            {filtered.map(({ x, i }) => {
              const showChapter = !words.length && x.chapter && x.chapter !== lastChapter;
              if (x.chapter) lastChapter = x.chapter;
              return <React.Fragment key={x.id}>
                {showChapter && <div className="px-2 pb-1 pt-3 text-[11px] font-medium text-muted-foreground first:pt-1">{x.chapter}</div>}
                <button type="button" data-lesson={x.id} aria-current={i === at ? "true" : undefined} onClick={() => go(i)} className={cn("flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-accent/60 hover:text-foreground", i === at ? "bg-accent font-medium text-foreground" : "text-muted-foreground")}>
                  <span className="w-4 shrink-0 text-center text-[11px] tabular-nums opacity-70">{i + 1}</span>
                  <span className="min-w-0 flex-1 leading-snug">{x.title}</span>
                </button>
              </React.Fragment>;
            })}
          </div>
          <div className="shrink-0 border-t p-2">
            <Button size="sm" variant="ghost" className="h-7 w-full justify-start px-2 text-xs text-muted-foreground hover:text-foreground" onClick={() => void dialogs.open("help", { tab: "tutorials", tutorial: "script" })}><BookOpen className="size-3.5" />Step-by-step guides…</Button>
            <WikiButton page="reference" label="Every function (Wiki)" className="h-7 w-full justify-start px-2 text-xs text-muted-foreground hover:text-foreground [&_svg]:size-3.5" />
          </div>
        </nav>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel className="flex h-full min-h-0 flex-col">
        <Guide key={l.id} l={l} n={at + 1} total={all.length} first={memory.texts[l.id] ?? l.start} onText={(t) => { memory.texts[l.id] = t; }} onBack={at ? () => go(at - 1) : undefined} onNext={at < all.length - 1 ? () => go(at + 1) : undefined} />
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

function Text({ l, onLoad }: { l: any; onLoad?: (code: string) => void }) {
  let seenHeading = false;
  return <>{l.text.map((p: any, i: number) => {
    if (typeof p === "string") return <p key={i} className="m-0 text-foreground/90"><Prose text={p} /></p>;
    if (p.heading) {
      const divider = seenHeading;
      seenHeading = true;
      return <h3 key={i} className={cn("m-0 text-[13px] font-semibold text-foreground", divider && "border-t pt-4")}>{p.heading}</h3>;
    }
    if (p.steps) return (
      <ol key={i} className="m-0 flex list-none flex-col gap-3 p-0">
        {p.steps.map(([what, why]: [string, string], k: number) => (
          <li key={k} className="grid grid-cols-[24px_1fr]">
            <span className="tabular-nums text-muted-foreground">{k + 1}.</span>
            <div className="min-w-0">
              <div className="font-medium text-foreground"><Prose text={what} /></div>
              {why && <div className="mt-0.5 text-xs leading-relaxed text-muted-foreground"><Prose text={why} /></div>}
            </div>
          </li>
        ))}
      </ol>
    );
    if (p.code) return <Example key={i} code={p.code} caption={p.caption} onLoad={p.try ? onLoad : undefined} />;
    if (p.list) return (
      <div key={i} className="divide-y rounded-md border text-xs">
        {p.list.map(([term, desc]: [string, string], k: number) => (
          <div key={k} className="grid grid-cols-[minmax(120px,36%)_1fr] gap-3 px-3 py-2">
            {isCode(term) ? <code className="break-words font-mono text-[11.5px] text-sky-200">{term}</code> : <span className="font-medium text-foreground">{term}</span>}
            <span className="leading-relaxed text-muted-foreground"><Prose text={desc} /></span>
          </div>
        ))}
      </div>
    );
    if (p.tips) return (
      <section key={i} className="flex flex-col gap-1.5 border-t pt-4">
        <h3 className="m-0 text-[13px] font-semibold text-foreground">Good to know</h3>
        <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-xs leading-relaxed text-muted-foreground">
          {p.tips.map((t: string, k: number) => <li key={k}><Prose text={t} /></li>)}
        </ul>
      </section>
    );
    if (p.warn) return (
      <div key={i} className="flex gap-2 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-300" />
        <div><Prose text={p.warn} /></div>
      </div>
    );
    return null;
  })}</>;
}

function Guide({ l, n, total, first, onText, onBack, onNext }: { l: any; n: number; total: number; first: string; onText: (t: string) => void; onBack?: () => void; onNext?: () => void }) {
  const code = React.useRef<CodeHandle>(null), scrollRef = React.useRef<HTMLDivElement>(null);
  const [draft, setDraft] = React.useState(first), [text, setText] = React.useState(first), [side, setSide] = React.useState<"try" | "help">(memory.side), timer = React.useRef<any>(0), good = React.useRef<any>(null);
  memory.side = side;
  const result = React.useMemo(() => compile("Sandbox", text), [text]);
  if (result.program) good.current = result;
  const type = (v: string) => { setDraft(v); clearTimeout(timer.current); timer.current = setTimeout(() => { setText(v); onText(v); }, 300); };
  React.useEffect(() => () => clearTimeout(timer.current), []);
  React.useEffect(() => { scrollRef.current?.scrollTo(0, 0); }, [l.id]);
  const put = (v: string) => { clearTimeout(timer.current); setDraft(v); setText(v); onText(v); };
  const marks: Mark[] = draft === text ? [...result.errors.map((e: any) => ({ ...e, level: "error" })), ...result.warnings.map((e: any) => ({ ...e, level: "warning" }))] : [];
  const keep = async () => {
    if (ed.game && ed.game.id !== "smg2") { toast("Scripts are for Galaxy 2", { description: "Open Galaxy 2 to keep this one." }); return; }
    if (!(await ed.ensureMod())) return;
    const v = await dialogs.form({ title: "Keep this script", description: "It becomes one of your scripts, ready to be placed in a galaxy.", confirmLabel: "Keep it", fields: [{ key: "name", label: "Name", type: "text", value: `My${l.id[0].toUpperCase()}${l.id.slice(1)}` }] }), name = String(v?.name || "").trim();
    if (!v) return;
    const wrong = ed.game.scripts.problem(name); if (wrong) { toast.error(wrong); return; }
    ed.game.scripts.create(name, draft); openScript(name);
  };
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="lesson" className="size-full min-h-0 flex-1">
      <ResizablePanel defaultSize={42} minSize={26} className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden" data-lesson-open={l.id}>
          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 text-[13px] leading-relaxed">
            <article className="flex max-w-[68ch] flex-col gap-4 pb-6">
              <header>
                <div className="text-[11px] text-muted-foreground">{l.chapter} · {n} / {total}</div>
                <h2 className="m-0 mt-1 text-base font-semibold text-foreground">{l.title}</h2>
                {l.summary && <p className="m-0 mt-1 text-xs leading-relaxed text-muted-foreground">{l.summary}</p>}
              </header>
              <Text l={l} onLoad={(snippet) => { put(snippet); toast.success("Loaded into sandbox", { duration: 1200 }); }} />
            </article>
          </div>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t px-4 py-2">
            {onBack ? <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft />Previous</Button> : <span />}
            {onNext
              ? <Button size="sm" variant="secondary" data-next onClick={onNext}>Next guide<ArrowRight /></Button>
              : <Button size="sm" variant="secondary" onClick={() => { ed.codeTab = "scripts"; ed.notify(); }}>Go to Scripts<ArrowRight /></Button>}
          </div>
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel defaultSize={34} minSize={24} className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex h-9 shrink-0 items-center gap-1.5 border-b px-2.5 text-xs">
            <FileCode2 className="size-3.5 shrink-0 text-sky-300" />
            <span className="font-medium">Live sandbox</span>
            <div className="ml-auto flex items-center gap-1">
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => put(l.start)}><RotateCcw />Reset</Button>
              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => void keep()}><FilePlus2 />Keep in my mod</Button>
            </div>
          </div>
          <CodeBox ref={code} value={draft} onChange={type} lang="lua" label="Sandbox script" marks={marks} className="min-h-0 flex-1" suggest={(t, at) => suggest(t, at, { args: good.current?.info.args || [], animations: ["Bound", "On", "Wait", "Run", "Hit", "Joy"], models: ["KoopaJrLv2Lift", "YoshiHomeLift", "RailMoveNormalLift", "DrumTrampoline", "Kuribo", "PunchBox", "HipDropSwitch", "WaterFortressDoor", "Kinopio"] }) as any} />
          <Problems result={result} onGo={(line, col) => code.current?.goTo(line, col)} />
        </div>
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel minSize={20} className="flex h-full min-h-0 flex-col">
        <div className="flex min-h-0 flex-1 flex-col">
          <Tabs value={side} onValueChange={(v) => setSide(v as "try" | "help")} className="m-2 mb-1.5 shrink-0">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="try"><FlaskConical className="mr-1.5 size-3.5 text-emerald-300" />Try it</TabsTrigger>
              <TabsTrigger value="help"><BookOpen className="mr-1.5 size-3.5 text-sky-300" />What I can write</TabsTrigger>
            </TabsList>
          </Tabs>
          {side === "try"
            ? <TryOut result={good.current || result} wrong={!result.program} text={text} className="min-h-0 flex-1" />
            : <div className="min-h-0 flex-1"><Reference onInsert={(t, b) => code.current?.insert(t, b)} /></div>}
        </div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

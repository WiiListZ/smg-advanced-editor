// Screens: everything the game draws over the picture (counters, menus, balloons, title cards). The list has
// those of the game with the ones of the open mod over them; the chosen one is edited beside it.
import * as React from "react";
import { AppWindow, Search } from "lucide-react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Input } from "@/components/ui/input";
import { SelectBox } from "@/components/ui/select-box";
import { cn } from "@/lib/utils";
import { Empty, useJob } from "@/app/common";
import { ed, useEditor } from "@/app/editor";
import { VirtualRows } from "@/app/virtual-rows";
import { screenTitle } from "../../js/data/screen-names.js";
import { pathIn, placeOf } from "../../js/editor/layout-languages.js";
import { openLayout } from "../../js/editor/game-layout.js";
import { ScreenEditor } from "./layout/LayoutEditor";
import { base, gameFonts, ofOthers, stem } from "./layout/state";
import { gameWords, textDrawer } from "./layout/words";
import { LanguageBox } from "@/app/language-box";

const memory = { q: "", only: "", language: "" as string | null | undefined, at: new Map<string, { path: string; inner: string | null }>() };
interface One { path: string; inner: string | null; name: string; title: string; where: string; changed: boolean; search: string }
const LAYOUT = /\.brl(yt|an)$/i;
/** Archives that have a layout: those of the game for the language that is set, and every one that was changed. */
function useList(): { list: One[]; ready: boolean; files: any[] | null } {
  const g = ed.game, files = useJob<any[]>(() => g.list("", true), [g, g.modFiles.size, ed.previewStamp]).value, tree = ed.filesOnly ? g.overlay?.tree : null, version = g.history.version;
  // Changed is what is different from the game, not what was touched: after Undo it is as it was.
  const other = useJob<Set<string>>(async () => { const out = new Set<string>(); if (!ed.filesOnly) for (const k of new Set<string>([...g.modFiles, ...[...g.docs].filter(([, d]: any) => d?.dirty && d.files).map(([k]: any) => k)])) if (/(^|\/)layoutdata\/[^/]+\.arc$/.test(k) && (await g.differs(k).catch(() => true))) out.add(k); return out; }, [g, g.modFiles.size, version, ed.previewStamp]).value;
  const list = React.useMemo(() => {
    const out = new Map<string, One>(), add = (path: string, inner: string | null = null) => { const key = path.toLowerCase(); if (out.has(key)) return; const name = stem(path), title = screenTitle(name), lang = path.match(/^(?:LocalizeData\/)?([A-Z][a-z][A-Z][a-z]+)\/LayoutData/)?.[1] || "", changed = !!other?.has(key); out.set(key, { path, inner, name, title, where: lang, changed, search: `${title} ${name} ${lang}`.toLowerCase() }); };
    if (tree) { for (const t of tree) if (t.inner ? LAYOUT.test(t.inner) : /(^|\/)LayoutData\/.+\.arc$/i.test(t.to)) add(t.to, t.inner && /\.brlyt$/i.test(t.inner) ? t.inner : null); }
    else for (const f of files || []) if (!f.dir && /(^|\/)LayoutData\/[^/]+\.arc$/i.test(f.path) && !/^Font\.arc$/i.test(base(f.path))) { const lang = f.path.match(/^(?:LocalizeData\/)?([A-Z][a-z][A-Z][a-z]+)\//)?.[1]; if (other?.has(f.path.toLowerCase()) || (lang ? lang === ed.language : !ed.language || pathIn(g, files, f.path, ed.language) === f.path)) add(f.path); }
    for (const d of g.docs.values() as any) if (d?.files?.some((f: any) => /\.brlyt$/i.test(f.path)) && !out.has(d.path.toLowerCase())) add(d.path); // one that lies elsewhere and was opened from Files
    return [...out.values()].sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));
  }, [files, tree, version, ed.language, other]);
  return { list, ready: (!!files && !!other) || !!tree, files };
}

// Small pictures, made one after the other for the rows in sight.
const drawn = new Map<string, string>(); let queue: Promise<unknown> = Promise.resolve();
async function pictureOf(path: string): Promise<string> {
  const a = await ed.game.peek(path), gl = a && openLayout(a), c = document.createElement("canvas"); c.width = 112; c.height = 84; if (!gl) return ""; const [fonts, words] = await Promise.all([gameFonts(), gameWords()]), L = gl.layout, hidden = ofOthers(L), g = c.getContext("2d")!;
  // Only what there is to see, so that a small counter is not lost in the corner.
  const b = gl.bounds(null, hidden, true), w = L.width / 2, h = L.height / 2; let l = Math.max(-w, b.left), r = Math.min(w, b.right), t = Math.min(h, b.top), u = Math.max(-h, b.bottom); if (!(r - l > 4 && t - u > 4)) { l = -w; r = w; t = h; u = -h; } const k = Math.min(104 / (r - l), 76 / (t - u), 1.6);
  gl.draw(g, new DOMMatrix([k, 0, 0, -k, 56 - k * (l + r) / 2, 42 + k * (t + u) / 2]), { hidden, text: textDrawer(g, fonts, L, stem(path), words) } as any);
  return c.toDataURL();
}
function Small({ o }: { o: One }) {
  const d = ed.game.docs.get(o.path.toLowerCase()), key = `${ed.game.root}|${ed.modName}|${o.path}|${d?.revision ?? ""}|${ed.language}`, [url, setUrl] = React.useState(drawn.get(key) || "");
  React.useEffect(() => { let on = true; const have = drawn.get(key); if (have !== undefined) { setUrl(have); return; } const wait = setTimeout(() => { queue = queue.then(async () => { if (!on) return; let u = ""; try { u = await pictureOf(o.path); } catch { /* without a picture */ } if (drawn.size > 500) drawn.clear(); drawn.set(key, u); if (on) setUrl(u); await new Promise((r) => setTimeout(r, 0)); }); }, 150); return () => { on = false; clearTimeout(wait); }; }, [key]);
  return <span className="flex h-[42px] w-14 shrink-0 items-center justify-center overflow-hidden rounded bg-[#565c67]">{url && <img src={url} alt="" draggable={false} className="size-full object-contain" />}</span>;
}

export function ScreensView() {
  useEditor(); const { list, ready, files } = useList(), [q, setQ] = React.useState(memory.q), [only, setOnly] = React.useState(memory.only), id = `${ed.game.id}|${ed.modName || ""}`, [at, setAt] = React.useState(memory.at.get(id) || null); memory.q = q; memory.only = only;
  const choose = (path: string, inner: string | null = null) => { const x = { path, inner }; memory.at.set(id, x); setAt(x); };
  React.useEffect(() => { const t = ed.screenTarget; if (t) { ed.screenTarget = null; choose(t.path, t.inner); } else if (!at && ready && list.length) { const first = list.find((o) => o.changed) || list.find((o) => o.name === "StarPieceCounter") || list[0]; choose(first.path, first.inner); } });
  // A screen that a language has of its own: the one of the language that is chosen now.
  React.useEffect(() => { const was = memory.language; if (was === ed.language || !files) return; memory.language = ed.language; if (!was) return; if (!at || !placeOf(at.path)) return; const to = pathIn(ed.game, files, at.path, ed.language); if (to !== at.path) choose(to); }, [ed.language, files]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), found = list.filter((o) => (only !== "changed" || ed.filesOnly || o.changed) && words.every((w) => o.search.includes(w))), now = at && list.find((o) => o.path.toLowerCase() === at.path.toLowerCase());
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="screens">
      <ResizablePanel defaultSize={16} minSize={11} maxSize={32}><div className="flex h-full flex-col" data-screens={list.length}>
        <div className="flex flex-col gap-2 p-2 pb-1"><div className="relative"><Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a screen" className="h-8 pl-8 text-xs" aria-label="Find a screen" /></div>
          {!ed.filesOnly && <SelectBox value={only} onChange={(e) => setOnly(e.target.value)} className="h-7 w-full text-xs" aria-label="Which screens"><option value="">Every screen</option><option value="changed">{ed.modName ? "Changed by this mod" : "Changed by you"}</option></SelectBox>}
          {ed.languages.length > 0 && <LanguageBox value={ed.language || ""} onChange={(l) => void ed.setLanguage(l)} className="h-7 w-full text-xs" />}</div>
        <VirtualRows items={found} rowHeight={50} resetKey={`${q}|${only}`} show={found.findIndex((o) => o === now)} row={(o) => <button key={o.path} type="button" data-one-screen={o.name} onClick={() => choose(o.path, o.inner)} title={o.path} className={cn("flex h-[50px] w-full cursor-pointer items-center gap-2 rounded px-1.5 text-left hover:bg-accent", o === now && "bg-accent")}><Small o={o} /><span className="min-w-0 flex-1"><span className="block truncate text-xs">{o.title}{o.changed && <span className="ml-1.5 text-[10px] text-sky-300">changed</span>}</span><span className="block truncate font-mono text-[10.5px] text-muted-foreground">{o.name}{o.where && ` · ${o.where}`}</span></span></button>} />
        <div className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">{found.length} {found.length === 1 ? "screen" : "screens"}</div>
      </div></ResizablePanel>
      <ResizableHandle />
      <ResizablePanel>{at ? <ScreenEditor key={`${at.path}|${at.inner}`} path={at.path} inner={at.inner} title={now?.title || screenTitle(stem(at.path))} /> : ready && <Empty icon={AppWindow} title="No screens here" text="What is open has no screens. Open the folder of the game, or a mod together with its game." />}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

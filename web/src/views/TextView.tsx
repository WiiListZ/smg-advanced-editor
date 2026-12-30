// Everything the game says: a list of every text, the text being written with its picture, and the
// conversation it belongs to.
import * as React from "react";
import { ChevronDown, ChevronRight, FileDown, FileUp, Languages, MessageSquarePlus, MessageSquareText, MoreVertical, Pencil, Search, Trash2, Waypoints } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { canAddLanguage, LanguageBox, languageName } from "@/app/language-box";
import { canRemove, isAdded, readTexts, removeLanguage, saveTexts, sourceOf } from "@/app/languages";
import { cn } from "@/lib/utils";
import { ed, useEditor } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Empty, Hint, useJob } from "@/app/common";
import { Choice, FieldRow, ScrubNumber } from "@/app/fields";
import { VirtualRows } from "@/app/virtual-rows";
import { isSpoken, addMessage, beginFlow, change, changeMessage, component, createTextFile, editFlow, flowOf, languagesOf, openLanguages, readMessages, readSetting, removeMessage, renameMessage, startOf, textFiles } from "../../js/core/messages.js";
import { CONDITIONS, EVENTS } from "../../js/formats/flow.js";
import { EngineStep, isEngineStep } from "./text/engine-words";
import { readable } from "../../js/formats/tags.js";
import { zoneTitle } from "../../js/core/names.js";
import { hasWords } from "../../js/core/languages.js";
import { Balloon } from "./text/balloon";
import { deleteNode, FlowGraph } from "./text/graph";
import { MessageSettings, messageAt, WordsEditor, writeText } from "./text/words";
import { useAnswers } from "./text/talk";

type Item = { path: string; inner: string; index: number; name: string; kind: string; text: string; section: string };
const SYSTEM: Record<string, string> = { SystemMessage: "Names of galaxies and stars, answers", LayoutMessage: "Menus", SceneCommonMessage: "Characters found everywhere", DebugMessage: "Left by the developers", Common: "Characters found everywhere", GalaxyName: "Names of galaxies", GalaxyNameShort: "Short names of galaxies", ScenarioName: "Names of stars", Layout: "Menus", Select: "Answers to questions", System: "Messages of the console", PictureBook: "Rosalina's storybook", PauseMenu: "Pause menu", NAND: "Memory messages" };
const sectionTitle = (s: string) => SYSTEM[s] || (/(Galaxy|Zone)$/.test(s) ? ed.galaxyTitle(s) : zoneTitle(s));
const cache = new WeakMap<object, { version: string; items: Item[] }>();
/** Every text of the language. Archives that did not change are not read again. */
async function readAll(language = ed.language): Promise<Item[]> {
  const g = ed.game, out: Item[] = [], files = await textFiles(g, language), read = async (f: any) => {
    const doc = await g.archive(f.path).catch(() => null); if (!doc) return []; const have = cache.get(doc), version = String(doc.revision); if (have?.version === version) return have.items;
    const items = readMessages(doc).map((m: any) => ({ path: f.path, inner: m.inner, index: m.index, name: m.name, kind: m.kind, text: readable(m.message.text, m.kind), section: f.section || (m.name.includes("_") ? m.name.split("_")[0] : "Others") })); cache.set(doc, { version, items }); return items;
  };
  for (let i = 0; i < files.length; i += 12) for (const l of await Promise.all(files.slice(i, i + 12).map(read))) out.push(...l); return out;
}
/** The words an added language is translated from: file and name → text. null for the languages of the disc. */
export type Source = { from: string; words: Map<string, string> } | null;
const keyOf = (i: Item) => `${i.path.split("/").pop()}|${i.inner.toLowerCase()}|${i.name}`;
/** Still as in the language it is translated from. */
const leftToDo = (i: Item, s: Source) => !!s && hasWords(i.text) && s.words.get(keyOf(i)) === i.text;
type Line = { key: string; head?: string; count?: number; open?: boolean; item?: Item };
function TextList({ items, now, source, onPick }: { items: Item[]; now: Item | null; source: Source; onPick: (i: Item) => void }) {
  const [only, setOnly] = React.useState(false), left = React.useMemo(() => (source ? items.filter((i) => leftToDo(i, source)) : []), [items, source]), all = React.useMemo(() => (source ? items.filter((i) => hasWords(i.text)).length : 0), [items, source]), shown = only && source ? left : items;
  const [q, setQ] = React.useState(""), [open, setOpen] = React.useState<Set<string>>(new Set()), text = q.trim().toLowerCase(), words = text.split(/\s+/);
  const here = React.useMemo(() => new Set<string>(ed.stage ? [...ed.stage.zones.keys()] : []), [ed.stage]);
  const sections = React.useMemo(() => { const m = new Map<string, Item[]>(); for (const i of shown) { if (text && !words.every((w) => `${i.name} ${i.text}`.toLowerCase().includes(w))) continue; (m.get(i.section) || m.set(i.section, []).get(i.section)!).push(i); } const rank = (s: string) => (here.has(s) ? 0 : s in SYSTEM ? 2 : 1); return [...m].sort((a, b) => rank(a[0]) - rank(b[0]) || sectionTitle(a[0]).localeCompare(sectionTitle(b[0]))); }, [shown, text, here, ed.names]);
  React.useEffect(() => { if (now) setOpen((o) => (o.has(now.section) ? o : new Set([...o, now.section]))); }, [now?.section]);
  const lines: Line[] = sections.flatMap(([s, list]) => { const on = open.has(s) || !!text; return [{ key: s, head: s, count: list.length, open: on }, ...(on ? list.map((item) => ({ key: `${item.path}|${item.inner}|${item.index}`, item })) : [])]; });
  return <aside className="flex h-full flex-col">
    <div className="flex shrink-0 flex-col gap-2 border-b p-2">
      <div className="relative"><Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find words, or a character" aria-label="Find a text" className="h-8 pl-8 text-xs" /></div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><Languages className="size-3.5" /><LanguageBox className="h-7 min-w-0 flex-1" value={ed.language || ""} onChange={(l) => void ed.setLanguage(l)} /><Hint title="New text" text="Adds a text to the open galaxy, or to the place of the chosen one."><Button size="icon" variant="ghost" className="size-7" aria-label="New text" onClick={() => void newText(now)}><MessageSquarePlus /></Button></Hint><TextsMenu /></div>
      {source && <label className="flex cursor-pointer items-center gap-2 px-0.5 text-xs text-muted-foreground" data-left={left.length} title={`Texts whose words are the same as in ${languageName(source.from)}`}><Checkbox checked={only} onCheckedChange={(v) => setOnly(v === true)} /><span className="flex-1">Only what is still in {languageName(source.from)}</span><span className="tabular-nums">{left.length.toLocaleString("en")} of {all.toLocaleString("en")}</span></label>}
    </div>
    <VirtualRows items={lines} rowHeight={30} resetKey={text} row={(l) => l.head !== undefined
      ? <button key={l.key} type="button" onClick={() => setOpen((o) => { const n = new Set(o); if (n.has(l.head!)) n.delete(l.head!); else n.add(l.head!); return n; })} className="flex h-[30px] w-full cursor-pointer items-center gap-1.5 rounded px-1.5 text-left text-xs font-semibold hover:bg-accent/70">{l.open ? <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}<span className="min-w-0 flex-1 truncate" title={l.head}>{sectionTitle(l.head)}</span>{here.has(l.head) && <span className="text-[10.5px] font-normal text-muted-foreground">open now</span>}<span className="text-[10.5px] font-normal tabular-nums text-muted-foreground">{l.count}</span></button>
      : <div key={l.key} className="flex h-[30px] pl-3"><div className="flex h-full min-w-0 flex-1 items-center border-l border-border/70 pl-2.5"><button type="button" data-text={l.item!.name} title={l.item!.name} onClick={() => onPick(l.item!)} className={cn("flex h-[26px] w-full cursor-pointer items-center gap-2 rounded pl-2.5 pr-2 text-left text-xs hover:bg-accent/70", now && l.item!.path === now.path && l.item!.inner === now.inner && l.item!.index === now.index && "bg-accent")}><span className="min-w-0 flex-1 truncate">{l.item!.text || <span className="text-muted-foreground">(empty)</span>}</span><span className="max-w-[42%] shrink-0 truncate font-mono text-[10px] text-muted-foreground">{l.item!.name.replace(`${l.item!.section}_`, "")}</span></button></div></div>} />
  </aside>;
}
/** All the texts of the language at once: to a spreadsheet and back, and languages the disc does not have. */
function TextsMenu() {
  const l = ed.language!;
  return <DropdownMenu><DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label="More for all the texts" data-texts-menu><MoreVertical /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="w-64">
    <DropdownMenuItem onSelect={() => void saveTexts()}><FileDown />Save all the texts as a table…</DropdownMenuItem><DropdownMenuItem onSelect={() => void readTexts()}><FileUp />Read the texts from a table…</DropdownMenuItem>
    {(canAddLanguage() || canRemove(l)) && <DropdownMenuSeparator />}{canAddLanguage() && <DropdownMenuItem onSelect={() => void dialogs.open("addLanguage")}><Languages />Add a language…</DropdownMenuItem>}{canRemove(l) && <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => void removeLanguage(l)}><Trash2 />Remove {languageName(l)}…</DropdownMenuItem>}
  </DropdownMenuContent></DropdownMenu>;
}
async function newText(near: Item | null) {
  const g = ed.game, v2 = g.id === "smg2", zone = ed.stage?.name || near?.section || "", v = await dialogs.form({ title: "New text", description: "A character says the text named after it and its message number, like Kinopio000. It is easier to select the character in the galaxy and write there.", confirmLabel: "Add", fields: [{ key: "zone", label: "Galaxy or zone", type: "text", value: near && /(Galaxy|Zone)$/.test(near.section) ? near.section : zone }, { key: "name", label: "Name", type: "text", value: "Kinopio000" }] }); if (!v?.name.trim()) return;
  try {
    let doc = await ed.textOf(v.zone); if (!doc && v2) { if (!ed.stages.galaxies.concat(ed.stages.zones).some((s: any) => s.name === v.zone)) throw new Error(`There is no zone called ${v.zone}`); await createTextFile(g, ed.language, v.zone); doc = await ed.textOf(v.zone); }
    await openLanguages(g, ed.language, doc); const inner = doc.files.find((f: any) => (v2 ? new RegExp(`^${v.zone}\\.msbt$`, "i") : /\.bmg$/i).test(f.path))?.path, name = v2 ? v.name.trim() : `${v.zone}_${v.name.trim()}`; addMessage(g, doc, inner, name, "…"); ed.openText(doc.path, name);
  } catch (e) { ed.fail("The text could not be added", e); }
}

/** Settings of a question, a condition or an action. */
function NodeSettings({ doc, inner, node, answers }: { doc: any; inner: string; node: number; answers: any[] }) {
  const n = (flowOf(doc, inner) as any).nodes[node], set = (values: any, key?: string) => editFlow(ed.game, doc, inner, "Change a step", (f: any) => { Object.assign(f.nodes[node], values); }, key);
  const list = (n.type === "branch" ? CONDITIONS : EVENTS) as any[], key = n.type === "branch" ? "condition" : "event", about = list[n[key]];
  const shared = answers[n.arg], edit = (which: "yes" | "no") => { const m = shared?.[which]; return m && <WordsEditor small key={`${n.arg}${which}`} kind={m.kind} text={m.message.text} onText={(t, k) => changeMessage(ed.game, m.doc, m.inner, m.index, "Edit an answer", (x: any) => { x.text = t; }, k, true)} />; };
  return <div className="flex max-w-[560px] flex-col gap-4">
    <FieldRow label={n.type === "branch" ? "Which way" : "What happens"} help={about?.[1]}><Choice name={key} number value={n[key]} options={list.map((x, i) => [i, x[0]] as [number, string]).filter(([i]) => !(ed.game.id === "smg2" && n.type === "branch" && i === 13))} onValue={(v) => set({ [key]: v, arg: 0 })} /></FieldRow>
    {about?.[2] === "question" && <FieldRow label="Answers" help="The game has a fixed list of answer pairs. A question that uses a pair changes with it everywhere."><Choice name="answers" number value={n.arg} options={answers.map((a, i) => [i, a.yes && a.no ? `${readable(a.yes.message.text, a.yes.kind)} / ${readable(a.no.message.text, a.no.kind)}  (${a.name})` : a.name])} onValue={(v) => set({ arg: v })} /></FieldRow>}
    {about?.[2] === "question" && shared && <div className="grid grid-cols-2 gap-3"><FieldRow label="First answer">{edit("yes")}</FieldRow><FieldRow label="Second answer">{edit("no")}</FieldRow></div>}
    {isEngineStep(n) ? <EngineStep node={n} set={set} /> : about?.[2] === "number" && <FieldRow label="Number"><ScrubNumber name="arg" int min={0} value={n.arg} onValue={(v, k) => set({ arg: v }, k)} /></FieldRow>}
  </div>;
}

export function TextView() {
  useEditor(); const g = ed.game, [items, setItems] = React.useState<Item[] | null>(null), answers = useAnswers(), [step, setStep] = React.useState(-1);
  React.useEffect(() => { let live = true; void readAll().then((l) => { if (live) setItems(l); }, (e) => ed.fail("The texts could not be read", e)); return () => { live = false; }; }, [g, ed.language, g.history.version]);
  const from = isAdded(ed.language) ? sourceOf(ed.language) : null, { value: source } = useJob<Source>(async () => (from ? { from, words: new Map((await readAll(from)).map((i) => [keyOf(i), i.text])) } : null), [g, from, g.history.version]);
  // What is open is remembered by name: numbers and language may change under it.
  const target = ed.textTarget, now = React.useMemo(() => { if (!items || !target) return null; const file = target.doc.split("/").pop(), mine = items.filter((i) => i.path.split("/").pop() === file); return mine.find((i) => i.name === target.name) || (target.name ? mine.find((i) => i.name.startsWith(`${target.name}_`)) : null) || (target.name && g.id === "smg2" ? null : mine[0]) || null; }, [items, target?.doc, target?.name]);
  const { value: doc } = useJob(async () => (now ? openLanguages(g, ed.language, await g.archive(now.path)) : null), [now?.path]), ready = doc && now && doc.path === now.path && messageAt({ doc, inner: now.inner, index: now.index }) ? doc : null;
  const flow = ready && (flowOf(doc, now!.inner) as any), talk = now ? now.name.replace(/_Flow\d+$/, "") : "";
  // Where the conversation shows this text, and where that conversation begins.
  const showing = flow ? flow.nodes.findIndex((n: any) => n.type === "message" && n.message === now!.index) : -1, node = flow && step >= 0 && flow.nodes[step] && (flow.nodes[step].type !== "message" || flow.nodes[step].message === now!.index) ? step : showing, start = ready && flow ? startOf(doc, now!.inner, talk) : -1, root = start >= 0 ? start : node;
  const nameRef = React.useRef<HTMLInputElement>(null);
  const [nameDraft, setNameDraft] = React.useState<string | null>(null);
  React.useEffect(() => { setStep(-1); }, [now?.path, now?.inner]);
  React.useEffect(() => { setNameDraft(null); }, [now?.path, now?.inner, now?.name]);
  const pick = (i: Item) => { ed.textTarget = { doc: i.path, name: i.name }; setStep(-1); ed.notify(); };
  const selectNode = (n: number) => { setStep(n); const x = (flowOf(doc, now!.inner) as any)?.nodes[n]; if (x?.type === "message") { const m = readMessages(doc).find((r: any) => r.inner === now!.inner && r.index === x.message); if (m) { ed.textTarget = { doc: now!.path, name: m.name }; } } ed.notify(); };
  const deleteCard = (targetNode: number, deleteMsg = true) => {
    if (!doc || !now) return;
    const f = flowOf(doc, now.inner) as any, n = f?.nodes?.[targetNode];
    if (!n || n.type === "entry") return;
    const all = readMessages(doc).filter((m: any) => m.inner === now.inner);
    const hasMsg = n.type === "message" && all.some((m: any) => m.index === n.message);
    if (hasMsg && deleteMsg) {
      if (n.message === now.index) {
        const group = root >= 0 ? component(f, [root]) : [];
        const prefer = n.next >= 0 && f.nodes[n.next]?.type === "message" && f.nodes[n.next].message !== now.index ? f.nodes[n.next].message : group.map((k: number) => f.nodes[k]).find((x: any) => x?.type === "message" && x.message !== now.index)?.message;
        const fallback = prefer !== undefined ? all.find((m: any) => m.index === prefer)?.name : null;
        removeMessage(g, doc, now.inner, n.message);
        ed.textTarget = fallback ? { doc: now.path, name: fallback } : null;
        setStep(-1);
        ed.notify();
        return;
      }
      const sameAtStep = step >= 0 && f.nodes[step]?.type === "message" && f.nodes[step]?.message === n.message;
      const before = step >= 0 ? f.nodes.slice(0, step).filter((x: any) => x.type === "message" && x.message === n.message).length : 0;
      removeMessage(g, doc, now.inner, n.message);
      setStep(sameAtStep ? -1 : step >= 0 ? step - before : -1);
      ed.notify();
      return;
    }
    deleteNode(doc, now.inner, targetNode);
    setStep(step === targetNode ? -1 : step > targetNode ? step - 1 : step);
    ed.notify();
  };
  if (!items) return <Empty icon={MessageSquareText} title="Reading what everyone says…" />;
  const at = ready ? messageAt({ doc, inner: now!.inner, index: now!.index })! : null, chosen = node >= 0 ? flow.nodes[node] : null, spot = ready ? { doc, inner: now!.inner, index: now!.index } : null, langs = ready ? languagesOf(doc, now!.inner).length : 1;
  const commitRename = (raw: string) => {
    const next = raw.trim();
    setNameDraft(null);
    if (!next || !now || !doc || next === now.name) return;
    try { renameMessage(g, doc, now.inner, now.index, next); ed.textTarget = { doc: now.path, name: next }; ed.notify(); }
    catch (e) { ed.fail("The text could not be renamed", e); }
  };
  const rename = () => {
    if (!now) return;
    setNameDraft(now.name);
    requestAnimationFrame(() => { nameRef.current?.focus(); nameRef.current?.select(); });
  };
  const same = async () => { if (await dialogs.confirm({ title: "Use this text in every language?", description: `It replaces the translations of this text in ${langs - 1} other ${langs === 2 ? "language" : "languages"}.`, confirmLabel: "Replace" })) { changeMessage(g, doc, now!.inner, now!.index, "Same text in every language", (m: any) => { m.text = at!.message.text; }); toast.success("The text is now the same in every language"); } };
  return (
    <ResizablePanelGroup direction="horizontal" autoSaveId="text-list">
      <ResizablePanel defaultSize={24} minSize={16} maxSize={42}><TextList items={items} now={now} source={from ? source : null} onPick={pick} /></ResizablePanel><ResizableHandle />
      <ResizablePanel>
        {!spot || !at ? <Empty icon={MessageSquareText} title={target?.name ? `There is no text called ${target.name}` : "Choose a text"} text="Every sentence of the game is on the left, by galaxy. In a galaxy, select a character to read and change what it says." /> :
          <ResizablePanelGroup direction="vertical" autoSaveId="text-graph">
            <ResizablePanel defaultSize={58} minSize={25}>
              <div className="flex h-full flex-col">
                <div className="flex h-10 shrink-0 items-center gap-1.5 border-b px-3 text-[13px]"><span className="shrink-0 truncate font-semibold">{sectionTitle(now!.section)}</span>
                  <input ref={nameRef} aria-label="Message name" title="Click to rename this message" data-message-name value={nameDraft ?? now!.name} onFocus={(e) => { if (nameDraft === null) setNameDraft(now!.name); e.currentTarget.select(); }} onChange={(e) => setNameDraft(e.target.value)} onBlur={(e) => { if (nameDraft !== null) commitRename(e.target.value); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setNameDraft(null); e.currentTarget.blur(); } }} className="h-7 min-w-[120px] max-w-[320px] flex-1 rounded-md border border-transparent bg-transparent px-1.5 font-mono text-[11.5px] text-muted-foreground outline-none transition-colors hover:border-border/80 hover:bg-muted/40 hover:text-foreground focus:border-input focus:bg-black/20 focus:text-foreground focus:ring-2 focus:ring-ring" />
                  <div className="ml-auto flex shrink-0 items-center gap-1">{langs > 1 && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void same()}><Languages />Same in every language</Button>}<Button size="sm" variant="ghost" className="h-7 text-xs" onClick={rename}><Pencil />Rename</Button>
                  {chosen && chosen.type !== "entry" && chosen.type !== "message" ? <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" onClick={() => { deleteNode(doc, now!.inner, node); setStep(-1); }}><Trash2 />Delete the step</Button> : <Button size="sm" variant="ghost" className="h-7 text-xs text-destructive hover:text-destructive" onClick={() => { removeMessage(g, doc, now!.inner, now!.index); ed.textTarget = null; setStep(-1); ed.notify(); }}><Trash2 />Delete</Button>}</div>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  {chosen && (chosen.type === "branch" || chosen.type === "event") ? <NodeSettings key={node} doc={doc} inner={now!.inner} node={node} answers={answers} /> :
                    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                      <div className="flex flex-col gap-4"><WordsEditor key={`${now!.inner}|${now!.name}`} text={at.message.text} kind={at.kind} onText={(t, k) => writeText(spot, t, k)} />{from && source?.words.get(keyOf(now!)) && !leftToDo(now!, source) && <p className="m-0 whitespace-pre-line text-xs leading-relaxed text-muted-foreground" data-original><span className="mr-1.5 text-foreground/80">{languageName(from)}:</span>{source!.words.get(keyOf(now!))}</p>}{isSpoken(now!.name) && <MessageSettings spot={spot} />}</div>
                      <Balloon className="pt-1" text={at.message.text} kind={at.kind} balloon={isSpoken(now!.name) ? readSetting(at.message, at.kind, "balloon") : null} talk={readSetting(at.message, at.kind, "talk")} />
                    </div>}
                </div>
              </div>
            </ResizablePanel><ResizableHandle className="h-px w-full after:inset-x-0 after:inset-y-auto after:h-2 after:w-full after:translate-x-0" />
            <ResizablePanel defaultSize={42} minSize={8}>
              <div className="flex h-full flex-col"><div className="flex h-8 shrink-0 items-center gap-2 border-b px-3 text-xs"><Waypoints className="size-3.5 text-muted-foreground" /><span className="font-semibold">Conversation</span>{root >= 0 && <span className="truncate text-muted-foreground">Right-drag to pan · Drag a dot to connect or click to add · Right-click a card to delete</span>}</div>
                {root >= 0 ? <FlowGraph doc={doc} inner={now!.inner} talk={talk} root={root} selected={node} onSelect={selectNode} onDelete={deleteCard} answers={answers} />
                  : <div className="flex-1"><Empty title="Said by itself" text="Nothing comes after this text. Start a conversation to add more texts, questions and actions."><Button size="sm" variant="secondary" data-begin onClick={() => { const n = change(g, doc, now!.inner, "Start a conversation", (w: any) => { const i = beginFlow(w, talk); return w.nameOf(w.flow.nodes[i].message); }) as any; ed.textTarget = { doc: now!.path, name: n }; ed.notify(); }}><Waypoints />Start a conversation</Button></Empty></div>}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

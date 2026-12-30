// A conversation step by step: what is said, asked and done, in the order Mario meets it. Shown in
// the Inspector of the character that says it.
import * as React from "react";
import { GitBranch, MessageCircleQuestion, MessageSquarePlus, MessageSquareText, Trash2, Waypoints, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ed, type Entry } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { useJob } from "@/app/common";
import { addStep, answers, beginFlow, change, flowOf, reach, readMessages, readSetting, removeMessage, startOf } from "../../../js/core/messages.js";
import { giveWords } from "../../../js/core/speakers.js";
import { stepWords } from "./engine-words";
import { readable } from "../../../js/formats/tags.js";
import { knownList } from "../level/browser";
import { Balloon } from "./balloon";
import { MessageBox, MessageSettings } from "./words";

/** The two answers of every question of the game, in the chosen language. */
export function useAnswers(): { name: string; yes: any; no: any }[] { const g = ed.game; return useJob(() => answers(g, ed.language), [g, ed.language, g.history.version]).value || []; }
export const answerText = (list: any[], n: number, which: "yes" | "no") => { const m = list[n]?.[which]; return m ? readable(m.message.text, m.kind) : which === "yes" ? "First answer" : "Second answer"; };
/** What the two ways of a branch mean. */
export function waysOf(node: any, list: any[]): [string, string] { return node.condition === 0 ? [answerText(list, node.arg, "yes"), answerText(list, node.arg, "no")] : ["Yes", "No"]; }

export type Step = { node: number; type: string; index?: number; item?: any };
/** The steps of the conversation called `name`: nodes, or single messages when there is no conversation. */
export function stepsOf(doc: any, inner: string, name: string): Step[] {
  const all = readMessages(doc).filter((m: any) => m.inner === inner), start = startOf(doc, inner, name), flow = flowOf(doc, inner) as any;
  // The first text of many conversations is never shown (talk type 4): it only leads to the rest.
  const hidden = (n: any) => { const m = n.type === "message" && all.find((x: any) => x.index === n.message); return !!m && !m.message.text && readSetting(m.message, m.kind, "talk") === 4; };
  if (start >= 0) return reach(flow, start).filter((i: number) => flow.nodes[i].type !== "entry" && !hidden(flow.nodes[i])).map((i: number) => { const n = flow.nodes[i]; return { node: i, type: n.type, index: n.message, item: n }; });
  return all.filter((m: any) => m.name === name || m.name.startsWith(`${name}_`)).map((m: any) => ({ node: -1, type: "message", index: m.index }));
}
export function TalkSteps({ doc, inner, name }: { doc: any; inner: string; name: string }) {
  const steps = stepsOf(doc, inner, name), list = useAnswers(), [open, setOpen] = React.useState(0), all = readMessages(doc).filter((m: any) => m.inner === inner), flow = flowOf(doc, inner) as any, number = new Map(steps.map((s, i) => [s.node, i + 1]));
  React.useEffect(() => setOpen(0), [doc, name]);
  const where = (n: number) => (n < 0 ? "ends" : number.has(n) ? `goes to ${number.get(n)}` : "goes on"), first = steps.findIndex((s) => s.type === "message"), shown = steps[open]?.type === "message" ? open : first;
  // Only a straight end can simply go on: after a question it is not clear where the text belongs.
  const last = steps.at(-1), canAdd = !last || last.node < 0 || last.type !== "branch" && flow.nodes[last.node].next < 0;
  const add = () => { change(ed.game, doc, inner, "Say something more", (w: any) => { let n = last && last.node >= 0 ? last.node : beginFlow(w, name); addStep(w, name, n, "next", "message", { text: "…" }); }); setOpen(steps.length); };
  return (
    <div className="flex flex-col gap-2" data-talk={name}>
      {steps.map((s, i) => s.type === "message" ? (() => {
        const m = all.find((x: any) => x.index === s.index); if (!m) return null; const on = i === shown;
        return <div key={i} data-step={m.name} className={cn("flex flex-col gap-2 rounded-md border p-2", !on && "cursor-pointer hover:border-foreground/30")} onClick={() => !on && setOpen(i)}>
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><MessageSquareText className="size-3.5 text-[#9be27a]" /><span className="min-w-0 flex-1 truncate font-mono">{steps.length > 1 ? `${i + 1}. ` : ""}{m.name}</span>{on && steps.length > 1 && <button type="button" aria-label="Delete this message" title="Delete this message" className="cursor-pointer rounded p-0.5 hover:text-destructive" onClick={(e) => { e.stopPropagation(); removeMessage(ed.game, doc, inner, m.index); setOpen(0); }}><Trash2 className="size-3.5" /></button>}</div>
          {on ? <><MessageBox small spot={{ doc, inner, index: m.index }} /><details className="text-xs"><summary className="cursor-pointer text-muted-foreground hover:text-foreground">How it is shown</summary><div className="pt-3"><MessageSettings columns={1} spot={{ doc, inner, index: m.index }} /></div></details></> : <Balloon plain text={m.message.text} kind={m.kind} balloon={readSetting(m.message, m.kind, "balloon")} talk={readSetting(m.message, m.kind, "talk")} />}
        </div>;
      })() : s.type === "branch" ? (() => { const [a, b] = waysOf(s.item, list); return <div key={i} className="flex gap-2 rounded-md border px-2 py-1.5 text-xs">{s.item.condition === 0 ? <MessageCircleQuestion className="mt-0.5 size-3.5 shrink-0 text-sky-400" /> : <GitBranch className="mt-0.5 size-3.5 shrink-0 text-sky-400" />}<div className="min-w-0"><div>{i + 1}. {s.item.condition === 0 ? "Question" : stepWords(s.item)}</div><div className="text-muted-foreground">{a}: {where(s.item.yes)}<br />{b}: {where(s.item.no)}</div></div></div>; })()
        : <div key={i} className="flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs"><Zap className="size-3.5 shrink-0 text-amber-400" />{i + 1}. {stepWords(s.item)}</div>)}
      <div className="flex flex-wrap gap-1.5">{canAdd && <Button size="sm" variant="secondary" className="h-7 text-xs" data-say-more onClick={add}><MessageSquarePlus />Say something more</Button>}<Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => ed.openText(doc.path, name)}><Waypoints />Whole conversation</Button></div>
    </div>
  );
}
const TALKERS = /^(Kinopio|Tico(?!Coin)|Rabbit|Penguin|HoneyBee|Luigi|Peach|SignBoard|Moc|Monte|Pichan|Caretaker|Butler|Rosetta|Dreamer|TrickRabbit|Meister|Yoshi|LavaMan|KinopioBank)/;
/** Whether an object can say something: it does, or it is a character. */
export const canTalk = (e: Entry) => e.table.has("MessageId") && (e.row.MessageId >= 0 || e.kind === "object" && (TALKERS.test(e.row.name) || knownList().find((o) => o.name === e.row.name)?.group === "people"));
/** Gives an object a message of its own, in every language, links it, and opens it in Dialogue. */
async function makeTalk(e: Entry) {
  const v = await dialogs.form({ title: "What does it say?", description: "The text is added to the galaxy in every language. It can be changed, and made longer, right after.", fields: [{ key: "text", label: "Text", type: "text", value: "Hello!" }], confirmLabel: "Add" }); if (!v) return; const made = await writeTalk(e, v.text); if (made) ed.openText(made.path, made.name);
}
/** The first words of an object, without leaving where one is. Returns where they are. */
export async function writeTalk(e: Entry, text: string): Promise<{ path: string; name: string } | null> {
  try { return (await giveWords(ed.game, ed.language, [e], text, { label: `${ed.titleOf(e)} speaks` }))[0] || null; } catch (err) { ed.fail("The text could not be added", err); return null; }
}
/** Opens the character's messages in Dialogue, or creates its first message when it has none yet. */
export async function openTalk(e: Entry) {
  const m = await ed.messageOf(e);
  if (m && (m.found[0] || startOf(m.doc, m.inner, m.name) >= 0)) { ed.openText(m.doc.path, m.found[0]?.name || m.name); return; }
  await makeTalk(e);
}
/** What a character says, to read and change. */
export function Talk({ e }: { e: Entry }) {
  const id = e.row.MessageId, g = ed.game, { value: m } = useJob(() => ed.messageOf(e), [e.row, e.row.name, id, ed.language, g.history.version]), found = m?.found[0], none = <Button size="sm" variant="secondary" className="h-7 self-start text-xs" data-make-talk onClick={() => void makeTalk(e)}><MessageSquarePlus />Write what it says</Button>;
  if (id < 0) return <div className="flex flex-col gap-2 text-xs text-muted-foreground"><span>It says nothing.</span>{none}</div>;
  if (!m && id >= 0) return ed.game.id === "smg2" ? <div className="flex flex-col gap-2 text-xs text-muted-foreground"><span>This zone has no text yet.</span>{none}</div> : null;
  if (!found && m && startOf(m.doc, m.inner, m.name) < 0) return <div className="flex flex-col gap-2 text-xs text-muted-foreground"><span>There is no text called {m.name}.</span>{none}</div>;
  return m ? <TalkSteps doc={m.doc} inner={found?.inner || m.inner} name={m.name} /> : null;
}

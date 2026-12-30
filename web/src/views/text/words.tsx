// Writing a message: plain text, with words in brackets for colours, pictures and pauses, and
// buttons that write those words.
import * as React from "react";
import { Clock, FilePlus2, Palette, Plus, Smile, Type, User, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { ed } from "@/app/editor";
import { dialogs } from "@/app/dialogs-store";
import { Hint } from "@/app/common";
import { Choice, FieldRow, newEditKey, ScrubNumber } from "@/app/fields";
import { BALLOONS, CAMERAS, changeMessage, hasSetting, readSetting, TALK_TYPES, withSetting } from "../../../js/core/messages.js";
import { fromWords, ICONS, TEXT_COLORS, toWords } from "../../../js/formats/tags.js";
import { Balloon, TextIcon } from "./balloon";

/** The words in brackets, coloured as they will look. */
function Coloured({ text, kind }: { text: string; kind: string }) {
  let color = "", out: React.ReactNode[] = [], at = 0;
  text.replace(/\[\[|\[([^\][\n]*)\]/g, (m, w, i) => {
    if (i > at) out.push(<span key={at} style={{ color }}>{text.slice(at, i)}</span>); at = i + m.length;
    if (w !== undefined && fromWords(m, kind) !== m) { const c = TEXT_COLORS.find(([n]) => n === w); if (w === "normal" || w === "default") color = ""; else if (c) color = c[1]; out.push(<span key={`w${i}`} className="rounded-[2px] bg-white/10" style={{ color: c ? color : "#8fa3c4" }}>{m}</span>); } else out.push(<span key={`p${i}`} style={{ color }}>{m}</span>);
    return m;
  });
  out.push(<span key="end" style={{ color }}>{text.slice(at)}</span>); return <>{out}{"\n"}</>;
}
const LOOK = "m-0 w-full whitespace-pre-wrap break-words rounded-md border border-transparent px-2.5 py-2 font-sans text-[13px] leading-[1.55] tracking-normal";
export function WordsEditor({ text, kind, onText, small, autoFocus }: { text: string; kind: string; onText: (codes: string, key: string) => void; small?: boolean; autoFocus?: boolean }) {
  const area = React.useRef<HTMLTextAreaElement>(null), key = React.useRef(newEditKey()), [draft, setDraft] = React.useState(() => toWords(text, kind));
  // An undo or another message: what is shown follows the text, but typing half a word does not reset it.
  React.useEffect(() => { if (fromWords(draft, kind) !== text) setDraft(toWords(text, kind)); }, [text, kind]);
  const put = (s: string) => { setDraft(s); const codes = fromWords(s, kind); if (codes !== text) onText(codes, key.current); };
  const insert = (before: string, after = "") => { const t = area.current!; const a = t.selectionStart, b = t.selectionEnd, s = draft.slice(0, a) + before + draft.slice(a, b) + after + draft.slice(b); put(s); requestAnimationFrame(() => { t.focus(); const p = a + before.length + (after ? b - a : 0); t.setSelectionRange(p, p); }); };
  const B = ({ icon: I, label, text: t, onClick }: any) => <Hint title={label} text={t}><Button size="icon" variant="ghost" className="size-7" aria-label={label} onMouseDown={(e) => e.preventDefault()} onClick={onClick}><I /></Button></Hint>;
  const sound = async () => { const v = await dialogs.form({ title: "Play a sound", fields: [{ key: "name", label: "Name of the sound", type: "text", value: "SE_SV_TICOFAT_META", hint: "One of the game's sound names, for example the voice of a character." }], confirmLabel: "Insert" }); if (v?.name) insert(`[sound ${v.name.trim()}]`); };
  return (
    <div className="flex flex-col rounded-md border bg-black/20" onKeyDown={(e) => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-0.5 border-b p-1">
        <Popover><Hint wrap title="Colour" text="Colours the selected words, or what is written next."><PopoverTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label="Colour"><Palette /></Button></PopoverTrigger></Hint><PopoverContent align="start" className="grid w-auto grid-cols-6 gap-1 p-2">{TEXT_COLORS.map(([name, css], i) => <button key={name} type="button" title={name} aria-label={name} onClick={() => insert(i ? `[${name}]` : "[normal]", i ? "[normal]" : "")} className="size-6 cursor-pointer rounded border border-white/20 hover:border-white" style={{ background: css }} />)}</PopoverContent></Popover>
        <Popover><Hint wrap title="Picture" text="Buttons, stars, coins and faces of the game's text."><PopoverTrigger asChild><Button size="icon" variant="ghost" className="size-7" aria-label="Picture" data-pictures><Smile /></Button></PopoverTrigger></Hint><PopoverContent align="start" className="grid max-h-72 w-[330px] grid-cols-8 gap-0.5 overflow-y-auto p-2">{Object.entries(ICONS).map(([n, name]) => <button key={n} type="button" title={(name as string).replace(/-/g, " ")} aria-label={name as string} onClick={() => insert(`[${name}]`)} className="flex h-9 cursor-pointer items-center justify-center rounded hover:bg-accent"><TextIcon value={Number(n)} /></button>)}</PopoverContent></Popover>
        <B icon={FilePlus2} label="New page" text="What follows is shown after Mario presses A." onClick={() => insert("[page]\n")} />
        <B icon={Clock} label="Pause" text="Waits before writing on. 60 is one second." onClick={() => insert("[pause 30]")} />
        <DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="ghost" className="h-7 gap-1 px-1.5 text-xs" aria-label="More"><Plus />{small ? "" : "More"}</Button></DropdownMenuTrigger><DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => insert("[player]")}><User />Name of the player</DropdownMenuItem><DropdownMenuItem onSelect={() => insert("[small]", "[medium]")}><Type />Small letters</DropdownMenuItem><DropdownMenuItem onSelect={() => insert("[big]", "[medium]")}><Type />Big letters</DropdownMenuItem><DropdownMenuItem onSelect={() => insert("[centre]")}><Type />Centred page</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => void sound()}><Volume2 />A sound…</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu>
      </div>
      <div className="relative">
        <pre aria-hidden className={cn(LOOK, "min-h-[84px]")}><Coloured text={draft} kind={kind} /></pre>
        <textarea ref={area} data-words autoFocus={autoFocus} spellCheck={false} value={draft} onChange={(e) => put(e.target.value)} onFocus={() => { key.current = newEditKey(); }} aria-label="Text" className={cn(LOOK, "absolute inset-0 h-full resize-none overflow-hidden bg-transparent text-transparent caret-white outline-none selection:bg-sky-500/40 focus:border-ring")} />
      </div>
    </div>
  );
}
/** The place of a message: its archive, the file inside and its number. */
export type Spot = { doc: any; inner: string; index: number };
export const messageAt = (s: Spot) => { const t = s.doc.text(s.inner); return t?.messages[s.index] ? { kind: t.kind as string, message: t.messages[s.index] } : null; };
export const writeText = (s: Spot, text: string, key?: string) => changeMessage(ed.game, s.doc, s.inner, s.index, "Edit the text", (m: any) => { m.text = text; }, key, true);
const setAttribute = (s: Spot, key: string, value: number, merge?: string) => { const kind = s.doc.text(s.inner).kind; changeMessage(ed.game, s.doc, s.inner, s.index, "Change a message", (m: any) => { m.attributes = withSetting(m, kind, key, value); }, merge); };
/** How a message is shown. */
export function MessageSettings({ spot, columns = 2 }: { spot: Spot; columns?: number }) {
  const at = messageAt(spot); if (!at || !at.message.attributes?.length) return null; const { kind, message } = at, get = (k: string) => readSetting(message, kind, k) as number;
  const talk = (TALK_TYPES as any)[kind] as [number, string, string][], about = talk.find(([v]) => v === get("talk"))?.[2];
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      <FieldRow label="When it opens" help={about}><Choice name="talk" number value={get("talk")} options={talk.map(([v, l]) => [v, l])} onValue={(v) => setAttribute(spot, "talk", v)} /></FieldRow>
      <FieldRow label="Shown in"><Choice name="balloon" number value={get("balloon")} options={(BALLOONS as any)[kind]} onValue={(v) => setAttribute(spot, "balloon", v)} /></FieldRow>
      <FieldRow label="Camera" help="A camera of its own is one of the zone's event cameras, with the number below."><Choice name="camera" number value={get("camera")} options={CAMERAS as any} onValue={(v) => setAttribute(spot, "camera", v)} /></FieldRow>
      <FieldRow label="Talking area" help="Only talks while Mario is in the message area with this number. 255: anywhere near."><ScrubNumber name="area" int min={0} max={255} value={get("area")} onValue={(v, k) => setAttribute(spot, "area", v, k)} /></FieldRow>
      <FieldRow label="Voice" help="Number of the sound made when it opens."><ScrubNumber name="voice" int min={0} max={255} value={get("voice")} onValue={(v, k) => setAttribute(spot, "voice", v, k)} /></FieldRow>
      {hasSetting(kind, "cameraSet") && get("camera") === 2 && <FieldRow label="Camera number"><ScrubNumber name="cameraSet" int min={0} max={65535} value={get("cameraSet")} onValue={(v, k) => setAttribute(spot, "cameraSet", v, k)} /></FieldRow>}
    </div>
  );
}
/** Text and picture of one message. */
export function MessageBox({ spot, small, autoFocus }: { spot: Spot; small?: boolean; autoFocus?: boolean }) {
  const at = messageAt(spot); if (!at) return null; const { kind, message } = at;
  return <div className="flex flex-col gap-2"><WordsEditor key={`${spot.inner}|${spot.index}`} small={small} autoFocus={autoFocus} text={message.text} kind={kind} onText={(t, key) => writeText(spot, t, key)} /><Balloon text={message.text} kind={kind} balloon={readSetting(message, kind, "balloon")} talk={readSetting(message, kind, "talk")} /></div>;
}

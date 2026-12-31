// One recording of the game: its wave, listening, the part that repeats, replacing it and putting the original back.
import * as React from "react";
import { FileAudio, FileDown, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ed } from "@/app/editor";
import { useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { needMod } from "@/app/media";
import { api, disk } from "../../../js/api.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { buildWAV } from "../../../js/formats/wav.js";
import { waveName } from "./sounds";
import { LEAST, PlayButton, RepeatRows, Transport, type Loop } from "./Transport";

const AUDIO = { name: "Audio", extensions: ["wav", "mp3", "ogg", "flac", "m4a", "aac", "opus"] };
/** What an audio file dropped on the window replaces, or null. */
export const dropped: { audio: ((data: Uint8Array) => void) | null } = { audio: null };
export async function saveFile(name: string, ext: string, title: string, data: Uint8Array) { const path = await api.saveFile(`${name}.${ext}`, [{ name: title, extensions: [ext] }], "Save the audio"); if (!path) return; await disk.write(path, data); toast.success("Audio saved"); }
export const fileName = (s: string) => s.replace(/[^\w .-]+/g, " ").trim();

export function Recording({ s, wave, title, open, onOpen }: { s: any; wave: any; title: string; open: boolean; onOpen: () => void }) {
  const w = s.same(wave), id = `wave:${w.file.name}/${w.index}`, version = ed.game.history.version, job = useJob(() => s.sound(wave), [id, version]), a: any = job.value, changed = useJob(() => s.changed(wave).catch(() => false), [id, version]).value;
  const others = [...new Set(w.names.map((e: any) => effectTitle(e.name)))].filter((n) => n !== title) as string[];
  // While an edge is dragged only the picture follows; the file changes when it is let go.
  const [drag, setDrag] = React.useState<{ of: any; loop: Loop } | null>(null), loop: Loop = drag && drag.of === a ? drag.loop : a?.loop || null, audio = a && { id, title, pcm: a.pcm, rate: a.rate, loop };
  const edit = (l: Loop, done?: boolean) => { if (!done) { setDrag({ of: a, loop: l }); return; } if (!needMod()) { setDrag(null); return; } setDrag({ of: a, loop: l }); s.setLoop(`Repeat of ${title}`, wave, l).catch((e: any) => { setDrag(null); ed.fail("The repeat could not be changed", e); }); };
  const take = (props: any) => { if (needMod()) void dialogs.open("audioImport", { ...props, sound: { sounds: s, wave: w, title } }); };
  const replace = async () => { if (!needMod()) return; const path = await api.openFile([AUDIO], "Choose the new sound"); if (path) take({ path }); };
  const restore = async () => { try { await s.restore(`Original sound: ${title}`, wave); toast.success("The original sound is back"); } catch (e) { ed.fail("The original sound could not be put back", e); } };
  React.useEffect(() => { if (open) dropped.audio = (data) => take({ data }); return () => { if (open) dropped.audio = null; }; }, [open, id]);
  return (
    <div className="rounded-md border">
      <div className="flex h-11 items-center gap-2 px-2">
        <PlayButton audio={audio} className="h-7 w-[76px] shrink-0 text-xs" data-listen />
        <button type="button" onClick={onOpen} aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 text-left"><span className="truncate text-xs">{waveName(w)}</span><span className="shrink-0 text-[11px] text-muted-foreground">{(w.samples / w.rate).toFixed(2)} s{loop ? ", repeats" : ""}</span>{changed && <span className="text-[10px] text-sky-300">changed</span>}</button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void replace()}><FileAudio />Replace…</Button><Button size="icon" variant="ghost" className="size-7" aria-label="Save as WAV" title="Save as WAV" disabled={!a} onClick={() => void saveFile(fileName(`${title} ${waveName(w)}`), "wav", "WAV audio", buildWAV({ pcm: a.pcm, rate: a.rate, loop: a.loop }))}><FileDown /></Button><Button size="icon" variant="ghost" className="size-7" aria-label="Original sound" title="Original sound" disabled={!changed} onClick={() => void restore()}><RotateCcw /></Button>
      </div>
      {open && <div className="flex flex-col gap-3 border-t p-3">{job.error ? <p className="m-0 text-xs text-red-400">{job.error}</p> : audio && <><Transport {...audio} onLoop={s.setLoop ? edit : undefined} least={LEAST.sound()} height={84} play={false} />{s.setLoop && <div className="max-w-md"><RepeatRows loop={loop} length={a.pcm[0].length} rate={a.rate} onLoop={edit} least={LEAST.sound()} text="For sounds that go on, like engines and wind: at the end of the blue part it goes back to its start, until the game stops it. Drag the edges of the blue part, or type the seconds." /></div>}</>}<p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{Math.round(w.rate)} Hz. {others.length ? `Also heard in: ${others.slice(0, 10).join(", ")}${others.length > 10 ? ` and ${others.length - 10} more` : ""}.` : w.names.length ? "Only this sound uses it." : "No sound effect leads to it: probably an instrument of the music."}</p></div>}
    </div>
  );
}

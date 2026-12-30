// One recording of the game: its wave, listening, replacing it and putting the original back.
import * as React from "react";
import { FileAudio, FileDown, Headphones, RotateCcw, Square } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ed } from "@/app/editor";
import { useJob } from "@/app/common";
import { dialogs } from "@/app/dialogs-store";
import { needMod } from "@/app/media";
import { player, usePlayer } from "@/app/player";
import { Wave } from "@/views/MediaDialogs";
import { api, disk } from "../../../js/api.js";
import { effectTitle } from "../../../js/formats/sounds.js";
import { buildWAV } from "../../../js/formats/wav.js";
import { waveName } from "./sounds";

const AUDIO = { name: "Audio", extensions: ["wav", "mp3", "ogg", "flac", "m4a", "aac", "opus"] };
/** What an audio file dropped on the window replaces, or null. */
export const dropped: { audio: ((data: Uint8Array) => void) | null } = { audio: null };
export async function saveFile(name: string, ext: string, title: string, data: Uint8Array) { const path = await api.saveFile(`${name}.${ext}`, [{ name: title, extensions: [ext] }], "Save the audio"); if (!path) return; await disk.write(path, data); toast.success("Audio saved"); }
export const fileName = (s: string) => s.replace(/[^\w .-]+/g, " ").trim();

export function Recording({ s, wave, title, open, onOpen }: { s: any; wave: any; title: string; open: boolean; onOpen: () => void }) {
  const p = usePlayer(), w = s.same(wave), id = `wave:${w.file.name}/${w.index}`, mine = p.id === id, version = ed.game.history.version, job = useJob(() => s.sound(wave), [id, version]), a: any = job.value, changed = useJob(() => s.changed(wave).catch(() => false), [id, version]).value;
  const others = [...new Set(w.names.map((e: any) => effectTitle(e.name)))].filter((n) => n !== title) as string[], listen = () => { if (mine && p.playing) { player.stop(); return; } if (!a) return; player.open(id, title, a.pcm, a.rate, a.loop); player.play(); };
  const take = (props: any) => { if (needMod()) void dialogs.open("audioImport", { ...props, sound: { sounds: s, wave: w, title } }); };
  const replace = async () => { if (!needMod()) return; const path = await api.openFile([AUDIO], "Choose the new sound"); if (path) take({ path }); };
  const restore = async () => { try { const o = await s.original(wave); await s.replace(`Original sound: ${title}`, wave, { pcm: o.pcm, rate: o.rate, loop: o.loop }); toast.success("The original sound is back"); } catch (e) { ed.fail("The original sound could not be put back", e); } };
  React.useEffect(() => { if (open) dropped.audio = (data) => take({ data }); return () => { if (open) dropped.audio = null; }; }, [open, id]);
  return (
    <div className="rounded-md border">
      <div className="flex h-11 items-center gap-2 px-2">
        <Button size="icon" variant="outline" className="size-7" data-listen aria-label={mine && p.playing ? "Stop" : "Listen"} disabled={!a} onClick={listen}>{mine && p.playing ? <Square className="!size-3 fill-current" /> : <Headphones />}</Button>
        <button type="button" onClick={onOpen} aria-expanded={open} className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 text-left"><span className="truncate text-xs">{waveName(w)}</span><span className="shrink-0 text-[11px] text-muted-foreground">{(w.samples / w.rate).toFixed(2)} s{w.loop ? ", repeats" : ""}</span>{changed && <span className="text-[10px] text-sky-300">changed</span>}</button>
        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => void replace()}><FileAudio />Replace…</Button><Button size="icon" variant="ghost" className="size-7" aria-label="Save as WAV" title="Save as WAV" disabled={!a} onClick={() => void saveFile(fileName(`${title} ${waveName(w)}`), "wav", "WAV audio", buildWAV({ pcm: a.pcm, rate: a.rate, loop: a.loop }))}><FileDown /></Button><Button size="icon" variant="ghost" className="size-7" aria-label="Original sound" title="Original sound" disabled={!changed} onClick={() => void restore()}><RotateCcw /></Button>
      </div>
      {open && <div className="flex flex-col gap-3 border-t p-3">{job.error ? <p className="m-0 text-xs text-red-400">{job.error}</p> : a && <Wave pcm={a.pcm} rate={a.rate} loop={a.loop} position={mine ? p.position : 0} height={84} onSeek={(t) => { if (!mine) player.open(id, title, a.pcm, a.rate, a.loop); player.seek(t); }} />}<p className="m-0 text-[11px] leading-relaxed text-muted-foreground">{Math.round(w.rate)} Hz. {others.length ? `Also heard in: ${others.slice(0, 10).join(", ")}${others.length > 10 ? ` and ${others.length - 10} more` : ""}.` : w.names.length ? "Only this sound uses it." : "No sound effect leads to it: probably an instrument of the music."}</p></div>}
    </div>
  );
}

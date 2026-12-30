// The beat and the chords of a track: found by listening to it, and kept beside it for the musical effects.
import { toast } from "sonner";
import { listenTo } from "../../js/core/listen.js";
import { trackTitle } from "../../js/core/music.js";
import { keyName, songFrom } from "../../js/core/songs.js";
import { decodeAST } from "../../js/formats/ast.js";
import { dialogs } from "./dialogs-store";
import { ed } from "./editor";
import { needMod, readMedia } from "./media";

/** What a song needs to know of its audio, in seconds. */
export const aboutAudio = (a: { pcm: Int16Array[]; rate: number; loop: [number, number] | null }) => ({ length: (a.loop ? a.loop[1] : a.pcm[0].length) / a.rate, rate: a.rate, loop: a.loop && ([a.loop[0] / a.rate, a.loop[1] / a.rate] as [number, number]) });
/** The song that is heard in some audio, or null when there is none. Layers after the first are not listened to. */
export async function hear(a: { pcm: Int16Array[]; rate: number; loop: [number, number] | null }, onProgress?: (k: number) => void): Promise<any> {
  const about = aboutAudio(a), n = Math.round(about.length * a.rate), pcm = a.pcm.slice(0, 2).map((c) => (c.length > n ? c.subarray(0, n) : c)), heard = await listenTo({ pcm, rate: a.rate, loop: a.loop } as any, onProgress as any); return heard?.chords.length ? songFrom(heard, about) : null;
}
/** "124 beats a minute, D minor, 36 chords" */
export const songText = (s: any) => `${s.steady ? "" : "about "}${Math.round(s.bpm * 10) / 10} beats a minute, ${keyName(s.key)}, ${s.chords.length} chord${s.chords.length === 1 ? "" : "s"}`;
/** The audio of a track, as listening and drawing need it. */
export async function audioOf(id: string) { const m = await readMedia(), f = await m?.file(id); if (!f) return null; const s = decodeAST(f.data); return { pcm: s.pcm.slice(0, 2) as Int16Array[], rate: s.rate as number, loop: s.loop ? ([s.loopStart, s.loopEnd] as [number, number]) : null }; }
/** Listens to a track and keeps what is heard. Returns whether there was something. */
export async function findSong(id: string, onProgress?: (k: number) => void): Promise<boolean> {
  if (!needMod()) return false; const m = await readMedia(); if (!m) return false; await m.beside.load(); const a = await audioOf(id), song = a && (await hear(a, onProgress)); if (!song) { toast("No beat was found in this track", { description: "It can be written by hand." }); return false; }
  m.beside.write(id, song, "Find the beat and the chords"); toast.success(`${trackTitle(id)}: ${songText(song)}`, { description: "Musical effects like the notes of a Launch Star follow them. Save to keep them." }); return true;
}
export const editSong = (id: string) => { if (needMod()) void dialogs.open("song", { id }); };
export const failed = (e: any) => ed.fail("The beat and the chords could not be changed", e);

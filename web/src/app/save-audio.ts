// Saves a piece of audio in a format other programs read. MP3, FLAC, AIFF, WAV and BRSTM are written here; the
// sound of Ogg Opus and M4A files is made by the encoders of the system (WebCodecs).
import { toast } from "sonner";
import { api, disk } from "../../js/api.js";
import { aacConfig, buildAIFF, buildFLAC, buildMP3, mp3Rate, wrapM4A, wrapOgg } from "../../js/formats/audio-files.js";
import { buildBRSTM } from "../../js/formats/brstm.js";
import { buildWAV } from "../../js/formats/wav.js";
import { ed } from "./editor";

export interface Sound { name: string; pcm: Int16Array[]; rate: number; loop: [number, number] | null }
type Step = (done: number) => Promise<void>;
export const FORMATS = [
  { id: "wav", label: "WAV", ext: "wav", kind: "WAV audio", note: "Nothing is lost. Keeps what repeats" },
  { id: "flac", label: "FLAC", ext: "flac", kind: "FLAC audio", note: "Nothing is lost, smaller. Keeps what repeats" },
  { id: "aiff", label: "AIFF", ext: "aiff", kind: "AIFF audio", note: "Nothing is lost. For Mac programs" },
  { id: "mp3", label: "MP3", ext: "mp3", kind: "MP3 audio", note: "Small, plays everywhere" },
  { id: "m4a", label: "M4A", ext: "m4a", kind: "M4A audio (AAC)", note: "Small, for phones and video programs" },
  { id: "ogg", label: "OGG", ext: "ogg", kind: "Ogg Opus audio", note: "The smallest. Keeps what repeats" },
  { id: "brstm", label: "BRSTM", ext: "brstm", kind: "BRSTM music", note: "For other Wii games. Keeps what repeats" },
] as const;
export type Format = (typeof FORMATS)[number]["id"];

const clamp = (x: number) => (x > 32767 ? 32767 : x < -32768 ? -32768 : Math.round(x)), copy = (b: any) => { const out = new Uint8Array(b.byteLength); if (b.copyTo) b.copyTo(out); else out.set(b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); return out; };
async function atRate(pcm: Int16Array[], from: number, to: number): Promise<Float32Array[]> {
  const speed = Math.max(3000, Math.min(192000, Math.round(from))), n = pcm[0].length, c = new OfflineAudioContext(pcm.length, Math.max(1, Math.round(n * to / speed)), to), b = c.createBuffer(pcm.length, n, speed), s = c.createBufferSource(); pcm.forEach((p, i) => { const f = b.getChannelData(i); for (let k = 0; k < n; k++) f[k] = p[k] / 32768; }); s.buffer = b; s.connect(c.destination); s.start(); const out = await c.startRendering(); return pcm.map((_, i) => out.getChannelData(i));
}
/** Encodes with the system: { chunks: [{ data, length }], about: what the decoder has to know }. length: in samples. */
async function encode(codec: string, sound: Float32Array[], rate: number, bitrate: number, step: Step) {
  const { AudioEncoder, AudioData } = globalThis as any, setup = { codec, sampleRate: rate, numberOfChannels: sound.length, bitrate }; if (!AudioEncoder || !(await AudioEncoder.isConfigSupported(setup).catch(() => null))?.supported) throw new Error("This computer cannot make this kind of file. Choose another format.");
  const chunks: { data: Uint8Array; length: number }[] = [], n = sound[0].length, block = rate / 10; let about: Uint8Array | null = null, bad: any = null;
  const e = new AudioEncoder({ output: (k: any, m: any) => { const d = m?.decoderConfig?.description; if (d && !about) about = copy(d); chunks.push({ data: copy(k), length: Math.round((k.duration || 0) * rate / 1e6) }); }, error: (x: any) => { bad = x; } }); e.configure(setup);
  for (let at = 0, k = 0; at < n && !bad; at += block, k++) { const size = Math.min(block, n - at), data = new Float32Array(size * sound.length); sound.forEach((c, i) => data.set(c.subarray(at, at + size), i * size)); const d = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: size, numberOfChannels: sound.length, timestamp: Math.round(at / rate * 1e6), data }); e.encode(d); d.close(); if (k % 50 === 49) await step(at / n); }
  if (!bad) await e.flush(); if (bad) throw bad; e.close(); return { chunks, about: about as Uint8Array | null };
}
/** The file itself. */
export async function audioFile(format: Format, { pcm, rate, loop }: Sound, step: Step = async () => {}): Promise<Uint8Array> {
  if (format === "wav") return buildWAV({ pcm, rate, loop }); if (format === "aiff") return buildAIFF({ pcm, rate }); if (format === "flac") return buildFLAC({ pcm, rate, loop, step } as any); if (format === "brstm") return buildBRSTM({ pcm, rate, loop, step } as any);
  if (format === "mp3") { const to = mp3Rate(rate), same = to === Math.round(rate); return buildMP3({ pcm: same ? pcm : (await atRate(pcm, rate, to)).map((c) => Int16Array.from(c, (x) => clamp(x * 32767))), rate: to, step } as any); }
  const sound = await atRate(pcm, rate, 48000), two = pcm.length > 1, k = 48000 / rate, end = sound[0].length;
  if (format === "ogg") { const { chunks, about } = await encode("opus", sound, 48000, two ? 160000 : 96000, step), skip = about && about.length > 11 ? about[10] | (about[11] << 8) : 312; return wrapOgg({ packets: chunks.map((c) => ({ data: c.data, length: c.length || 960 })), channels: sound.length, samples: end, skip, rate, loop: loop && [Math.round(loop[0] * k), Math.min(end, Math.round(loop[1] * k))] } as any); }
  // The encoder loses the very beginning: it is given some silence first, which the file says to leave out.
  const quiet = 2048, { chunks, about } = await encode("mp4a.40.2", sound.map((c) => { const out = new Float32Array(end + quiet); out.set(c, quiet); return out; }), 48000, two ? 192000 : 128000, step); return wrapM4A({ frames: chunks.map((c) => c.data), channels: sound.length, rate: 48000, config: about || aacConfig(48000, sound.length), bitrate: two ? 192000 : 128000, samples: end, skip: quiet } as any);
}
/** The recordings of a track that play together, as one. Turned down only when they would be too loud. */
export function together(pcm: Int16Array[]): Int16Array[] {
  if (pcm.length < 3) return pcm; const n = pcm[0].length, sides = [0, 1].map((s) => { const out = new Float32Array(n); for (let c = s; c < pcm.length; c += 2) for (let i = 0; i < n; i++) out[i] += pcm[c][i]; return out; }); let peak = 0; for (const s of sides) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(s[i]));
  const k = peak > 32767 ? 32767 / peak : 1; return sides.map((s) => Int16Array.from(s, (x) => clamp(x * k)));
}
export const plainName = (s: string) => s.replace(/[^\w .-]+/g, " ").trim();
/** Asks where, then writes the file. data: the bytes, when they are there already. */
export async function saveSound(format: Format, sound: Sound) {
  const f = FORMATS.find((x) => x.id === format)!, path = await api.saveFile(`${plainName(sound.name)}.${f.ext}`, [{ name: f.kind, extensions: [f.ext] }], "Save the audio"); if (!path) return;
  let last = performance.now(); const breathe = (step: (detail: string, value?: number) => void): Step => async (done) => { if (performance.now() - last < 60) return; step("", done); await new Promise((r) => setTimeout(r)); last = performance.now(); };
  if (await ed.during(`Making the ${f.label} file`, async (step) => { await new Promise((r) => setTimeout(r, 30)); await disk.write(path, await audioFile(format, sound, breathe(step))); return true; }, "The audio could not be saved")) toast.success("Audio saved");
}
export async function saveBytes(name: string, ext: string, kind: string, data: Uint8Array) { const path = await api.saveFile(`${plainName(name)}.${ext}`, [{ name: kind, extensions: [ext] }], "Save the audio"); if (!path) return; await disk.write(path, data); toast.success("Audio saved"); }

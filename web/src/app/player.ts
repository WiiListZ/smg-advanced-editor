// One music player for the whole editor: plays a stream of the game with its loop, layer by layer.
import * as React from "react";
import { decodeAST, isAST } from "../../js/formats/ast.js";
import { isAIFF, readAIFF, taggedLoop } from "../../js/formats/audio-files.js";
import { decodeBRSTM, isBRSTM } from "../../js/formats/brstm.js";
import { buildWAV } from "../../js/formats/wav.js";

let context: AudioContext | null = null;
const listeners = new Set<() => void>(); let version = 0;
const emit = () => { version++; for (const f of [...listeners]) f(); };
class Player {
  id: string | null = null; title = ""; playing = false; length = 0; rate = 32000; loop: [number, number] | null = null; volume = 0.8; layers = 1; layer = 0;
  /** Where Play was told to begin, in seconds: Stop and the end of the piece go back there. */
  start = 0; #held = false;
  #buffer: AudioBuffer | null = null; #source: AudioBufferSourceNode | null = null; #gain: GainNode | null = null; #startedAt = 0; #offset = 0; #pcm: Int16Array[] = [];
  #make(channels: Int16Array[]) { context ??= new AudioContext(); const b = context.createBuffer(Math.min(2, channels.length), Math.max(1, channels[0].length), this.rate); channels.slice(0, 2).forEach((c, i) => { const f = b.getChannelData(i); for (let k = 0; k < c.length; k++) f[k] = c[k] / 32768; }); this.#buffer = b; this.length = b.duration; }
  open(id: string, title: string, pcm: Int16Array[], rate: number, loop: [number, number] | null) { this.stop(); this.id = id; this.title = title; this.rate = rate; this.loop = loop; this.#pcm = pcm; this.layers = Math.max(1, Math.floor(pcm.length / 2)); this.layer = 0; this.#make(pcm); this.#offset = this.start = 0; emit(); }
  openAST(id: string, title: string, data: Uint8Array) { if (!isAST(data)) throw new Error("This is not a music file of the game"); const s = decodeAST(data); this.open(id, title, s.pcm, s.rate, s.loop ? [s.loopStart, s.loopEnd] : null); }
  setLayer(n: number) { const at = this.position, was = this.playing; this.#halt(); this.layer = n; this.#make(this.#pcm.slice(n * 2, n * 2 + 2)); this.#offset = at; if (was) this.play(); emit(); }
  /** While it plays: what is heard goes on, or goes back to the start of the part that repeats when that ends before. */
  setLoop(loop: [number, number] | null) {
    const at = this.position, s = this.#source; this.loop = loop;
    if (s && loop && at >= loop[1] / this.rate) { this.#halt(); this.#offset = loop[0] / this.rate; this.play(); }
    else if (s) { if (loop) { s.loopStart = loop[0] / this.rate; s.loopEnd = Math.min(this.length, loop[1] / this.rate); } s.loop = !!loop && loop[1] > loop[0]; this.#offset = at; this.#startedAt = context!.currentTime; } // it is not cut while an edge is dragged
    emit();
  }
  play(from?: number) {
    if (!this.#buffer) return; this.#halt(); this.#held = false; void context!.resume(); if (from !== undefined) this.#offset = from;
    if (this.#offset >= this.length - Math.min(0.05, this.length / 10)) this.#offset = 0;
    const s = context!.createBufferSource(), g = context!.createGain(); s.buffer = this.#buffer; g.gain.value = this.volume; s.connect(g).connect(context!.destination);
    // From a place after the part that repeats it goes on to the end, so that what is there can be heard.
    if (this.loop && this.loop[1] > this.loop[0] && this.#offset < this.loop[1] / this.rate) { s.loop = true; s.loopStart = this.loop[0] / this.rate; s.loopEnd = Math.min(this.length, this.loop[1] / this.rate); }
    s.onended = () => { if (this.#source === s) { this.playing = false; this.#source = null; this.#offset = this.start; emit(); } };
    this.#source = s; this.#gain = g; this.#startedAt = context!.currentTime; s.start(0, Math.min(this.#offset, this.length)); this.playing = true; emit(); this.#tick();
  }
  #tick = () => { if (!this.playing) return; emit(); setTimeout(() => requestAnimationFrame(this.#tick), 80); };
  #halt() { const s = this.#source; this.#source = null; if (s) { s.onended = null; try { s.stop(); } catch { /* not started */ } } }
  pause() { const at = this.position; this.#halt(); this.playing = this.#held = false; this.#offset = at; emit(); }
  /** Closes the piece. */
  stop() { this.#halt(); this.playing = this.#held = false; this.#offset = this.start = 0; this.id = null; emit(); }
  /** Goes back to where Play was told to begin; from there, to the beginning. */
  back() { if (!this.playing && Math.abs(this.#offset - this.start) < 0.0005) this.start = 0; this.#halt(); this.playing = this.#held = false; this.#offset = this.start; emit(); }
  /** Play begins here from now on. hold: the line is being dragged, so nothing is heard until `release`. */
  from(t: number, hold = false) { t = Math.max(0, Math.min(this.length, t)); this.start = t; if (hold && this.playing && !this.#held) { this.#halt(); this.#held = true; } if (this.#held) { this.#offset = t; emit(); } else this.seek(t); }
  release() { if (this.#held) this.play(); }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  seek(t: number) { this.#offset = Math.max(0, Math.min(this.length, t)); if (this.playing) this.play(); else emit(); }
  setVolume(v: number) { this.volume = v; if (this.#gain) this.#gain.gain.value = v; emit(); }
  get position() {
    if (!this.playing || this.#held || !context) return this.#offset;
    let t = this.#offset + context.currentTime - this.#startedAt; const l = this.loop && [this.loop[0] / this.rate, Math.min(this.length, this.loop[1] / this.rate)];
    if (l && l[1] > l[0] && t > l[1] && this.#offset < l[1]) t = l[0] + ((t - l[0]) % (l[1] - l[0])); return Math.min(t, this.length);
  }
}
export const player = new Player();
/** A short sound over whatever is playing. `after`: seconds to wait. Returns what stops it. */
export function oneShot(pcm: Int16Array[], rate: number, { volume = 1, after = 0, loop = null as [number, number] | null, ended = undefined as (() => void) | undefined } = {}) { context ??= new AudioContext(); void context.resume(); const speed = Math.max(3000, Math.min(192000, rate)), b = context.createBuffer(Math.min(2, pcm.length), Math.max(1, pcm[0].length), speed); pcm.slice(0, 2).forEach((c, i) => { const f = b.getChannelData(i); for (let k = 0; k < c.length; k++) f[k] = c[k] / 32768; }); const s = context.createBufferSource(), g = context.createGain(); s.buffer = b; g.gain.value = player.volume * volume; s.connect(g).connect(context.destination); if (loop && loop[1] > loop[0]) { s.loop = true; s.loopStart = loop[0] / speed; s.loopEnd = loop[1] / speed; } if (ended) s.onended = ended; s.start(context.currentTime + after); return () => { try { s.stop(); } catch { /* over */ } }; }
export function usePlayer() { React.useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => version); return player; }
/** decimals: for the places of a loop, where a second is a long time. */
export const clock = (s: number, decimals = 0) => { const k = 10 ** decimals, n = Math.floor(s * k + 1e-6), sec = Math.floor(n / k); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}${decimals ? `.${String(n % k).padStart(decimals, "0")}` : ""}`; };

/** The seconds of a time as people write it, such as 1:05.5 or 65.5; null when it is not one. */
export function readClock(text: string) { const m = /^\s*(?:(\d+):)?(?:(\d+):)?(\d+(?:[.,]\d*)?|[.,]\d+)\s*s?\s*$/.exec(text); if (!m) return null; const a = Number(m[1] || 0), s = Number(m[3].replace(",", ".")); return m[2] ? a * 3600 + Number(m[2]) * 60 + s : a * 60 + s; }

/** Any audio file the system can read, as 16-bit samples at the rate of the game's streams. */
export async function decodeAudioFile(data: Uint8Array, rate = 32000): Promise<{ pcm: Int16Array[]; rate: number; loop: [number, number] | null }> {
  if (isAST(data)) { const s = decodeAST(data); return { pcm: s.pcm, rate: s.rate, loop: s.loop ? [s.loopStart, s.loopEnd] : null }; }
  if (isBRSTM(data)) return decodeBRSTM(data) as any; if (isAIFF(data)) data = buildWAV(readAIFF(data)); // the browser does not know this one
  const c = new OfflineAudioContext(2, 1, rate); let b: AudioBuffer;
  try { b = await c.decodeAudioData(data.slice().buffer as ArrayBuffer); } catch { throw new Error("This audio file cannot be read. Use WAV, MP3, OGG, FLAC, AIFF or M4A."); }
  const pcm = [0, 1].map((i) => { const f = b.getChannelData(Math.min(i, b.numberOfChannels - 1)), o = new Int16Array(f.length); for (let k = 0; k < f.length; k++) { const x = f[k] * 32767; o[k] = x > 32767 ? 32767 : x < -32768 ? -32768 : Math.round(x); } return o; });
  const tags = taggedLoop(data), k = tags && rate / tags.rate; return { pcm, rate, loop: tags ? [Math.round(tags.start * k!), Math.min(pcm[0].length, Math.round(tags.end * k!))] : wavLoop(data, b.length / b.duration) };
}
// Loop points some programs write in WAV files ("smpl" chunk), in samples of the file.
function wavLoop(d: Uint8Array, rate: number): [number, number] | null {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), is = (o: number, s: string) => [...s].every((c, i) => d[o + i] === c.charCodeAt(0)); if (d.length < 44 || !is(0, "RIFF")) return null;
  let source = 0; for (let o = 12; o + 8 < d.length;) { const n = v.getUint32(o + 4, true); if (is(o, "fmt ")) source = v.getUint32(o + 12, true); if (is(o, "smpl") && v.getUint32(o + 36, true) > 0) { const k = rate / (source || rate); return [Math.round(v.getUint32(o + 52, true) * k), Math.round((v.getUint32(o + 56, true) + 1) * k)]; } o += 8 + n + (n & 1); }
  return null;
}

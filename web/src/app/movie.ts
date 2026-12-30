// The movies of Galaxy 1: what a cut (js/core/movie-cut.js) is made of, how a frame of it looks, and the files that come
// out of it. Frames nobody touched are copied as they are; the others are drawn, encoded as JPEG and stored the way the game reads them.
import { jpegToTHPFrame, parseTHP, soundFrames, thpFrameToJPEG, thpSound, thpSoundData, thpVideoData, writeTHP } from "../../js/formats/thp.js";
import { lengthOf, mix, pictureOf, placed, plain, plainSound } from "../../js/core/movie-cut.js";
import { writeMP4 } from "../../js/formats/mp4.js";
import { decodeAudioFile } from "./player";

export type THP = ReturnType<typeof parseTHP>;
export type Fit = "bars" | "fill" | "stretch";
export interface Clip { id: string; source: string; from: number; frames: number; fit: Fit; volume: number; fadeIn: number; fadeOut: number }
export interface Words { id: string; text: string; at: number; frames: number; size: "small" | "medium" | "large"; place: "top" | "middle" | "bottom"; color: string }
export interface Sound { id: string; source: string; at: number; from: number; frames: number; volume: number; fadeIn: number; fadeOut: number }
export interface Subtitle { id: string; message: string; at: number; frames: number }
/** height: lines of the picture, CINEMA or WHOLE. */
export interface Cut { fps: number; height: number; clips: Clip[]; texts: Words[]; sounds: Sound[]; subtitles: Subtitle[] }
/** W: how wide the pictures of the game's movies are. The game draws them over the whole width of the screen, 832 points for
 *  456 lines, and as high as they are: CINEMA leaves black bars above and below, WHOLE fills the screen (lines come in 16s). A
 *  4:3 television cuts the sides. RATE: samples a second. MOST: the biggest frame of the movies on the disc; more than that has no room in the game's memory. */
export const W = 640, CINEMA = 368, WHOLE = 448, RATE = 32000, MOST = 51808, SMOOTH = 59.939998626708984, HALF = 29.969999313354492;
/** How many times wider than high a movie of so many lines is on the screen. */
export const shapeOf = (height: number) => 832 / height;
/** Close enough to fill the picture without asking. */
export const alike = (a: number, b: number) => Math.abs(a / b - 1) < 0.06;
export const secondsOf = (m: THP) => m.frames.length / m.header.fps;
export const soundOf = (m: THP) => thpSound(m) as Int16Array[] | null;
export async function pictureAt(m: THP, i: number): Promise<ImageBitmap> { return createImageBitmap(new Blob([thpFrameToJPEG(thpVideoData(m, Math.max(0, Math.min(m.frames.length - 1, i)))) as BlobPart], { type: "image/jpeg" })); }

type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** Something a cut takes its pictures and sounds from. frames: how long it is, in frames of the cut; Infinity for a still picture. */
export interface Source { id: string; kind: "movie" | "video" | "picture" | "color" | "sound"; name: string; frames: number; width: number; height: number; movie?: THP; video?: HTMLVideoElement; image?: ImageBitmap; sound(): Promise<Int16Array[] | null>; pcm?: Int16Array[] | null; close(): void }
const once = (s: Omit<Source, "sound">, read: () => Promise<Int16Array[] | null>): Source => { let job: Promise<Int16Array[] | null> | null = null; const all = { ...s, sound: () => (job ??= read().catch(() => null).then((x) => (all.pcm = x))) } as Source; return all; };
const silent = async () => null;
/** A sound at 32000 samples a second, whatever it was before. */
async function atRate(pcm: Int16Array[], rate: number): Promise<Int16Array[]> { if (rate === RATE) return pcm; const c = new OfflineAudioContext(2, Math.max(1, Math.round(pcm[0].length * RATE / rate)), RATE), b = c.createBuffer(2, pcm[0].length, rate); for (const i of [0, 1]) { const from = pcm[Math.min(i, pcm.length - 1)], to = b.getChannelData(i); for (let k = 0; k < to.length; k++) to[k] = from[k] / 32768; } const n = c.createBufferSource(); n.buffer = b; n.connect(c.destination); n.start(); const out = await c.startRendering(); return [0, 1].map((i) => Int16Array.from(out.getChannelData(i), (x) => Math.max(-32768, Math.min(32767, Math.round(x * 32768))))); }

export function movieSource(id: string, name: string, data: Uint8Array, fps: number): Source { const movie = parseTHP(data); return once({ id, kind: "movie", name, movie, frames: Math.round(movie.frames.length * fps / movie.header.fps), width: 832, height: movie.video.height, close: () => {} }, async () => { const s = soundOf(movie); return s && atRate(s, movie.audio!.frequency); }); }
export function pictureSource(id: string, name: string, image: ImageBitmap): Source { return { id, kind: "picture", name, image, frames: Infinity, width: image.width, height: image.height, sound: silent, pcm: null, close: () => image.close() }; }
export const colorSource = (id: string, name: string): Source => ({ id, kind: "color", name, frames: Infinity, width: W, height: CINEMA, sound: silent, pcm: null, close: () => {} });
export async function soundSource(id: string, name: string, data: Uint8Array, fps: number): Promise<Source> { const { pcm, rate } = await decodeAudioFile(data, RATE), at = await atRate(pcm.slice(0, 2), rate); return { id, kind: "sound", name, frames: Math.max(1, Math.round(at[0].length * fps / RATE)), width: 0, height: 0, sound: async () => at, pcm: at, close: () => {} }; }
export async function videoSource(id: string, name: string, data: Uint8Array, fps: number): Promise<Source> {
  const video = document.createElement("video"), url = URL.createObjectURL(new Blob([data as BlobPart])); video.muted = true; video.preload = "auto"; video.src = url;
  await new Promise<void>((ok, no) => { video.onloadeddata = () => ok(); video.onerror = () => no(new Error(`${name} cannot be played by this computer. MP4 with H.264, or WebM, always works.`)); });
  // Files recorded in one go do not say how long they are until their end is looked for.
  if (!Number.isFinite(video.duration)) { video.currentTime = 1e7; await new Promise<void>((ok) => { video.ondurationchange = () => { if (Number.isFinite(video.duration)) ok(); }; setTimeout(ok, 4000); }); }
  const seconds = Number.isFinite(video.duration) ? video.duration : 0; if (!video.videoWidth) { video.removeAttribute("src"); URL.revokeObjectURL(url); throw new Error(`${name} has no picture. Add it as a sound.`); }
  return once({ id, kind: "video", name, video, frames: Math.max(1, Math.floor(seconds * fps)), width: video.videoWidth, height: video.videoHeight, close: () => { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); } }, async () => (await decodeAudioFile(data, RATE)).pcm);
}

async function seek(v: HTMLVideoElement, t: number) { t = Math.max(0, Math.min(v.duration - 0.001, t)); if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2 && !v.seeking) return; await new Promise<void>((ok) => { const end = () => { v.removeEventListener("seeked", end); clearTimeout(late); ok(); }, late = setTimeout(end, 4000); v.addEventListener("seeked", end); v.currentTime = t; }); }
/** iw : ih is the shape of the picture, shape the one of the canvas on the screen, whose points need not be square. */
export function drawFit(g: Pen, image: CanvasImageSource, iw: number, ih: number, w: number, h: number, fit: Fit, shape: number) {
  g.fillStyle = "#000"; g.fillRect(0, 0, w, h); if (fit === "stretch") { g.drawImage(image, 0, 0, w, h); return; }
  const own = iw / ih, k = (fit === "fill" || alike(own, shape) ? Math.max : Math.min)(shape / own, 1), pw = own * k * (w / shape), ph = k * h; g.drawImage(image, (w - pw) / 2, (h - ph) / 2, pw, ph);
}
/** The frame of a movie that is shown at frame `at` of a clip. */
const frameOf = (m: THP, at: number, fps: number) => Math.min(m.frames.length - 1, Math.abs(m.header.fps - fps) < 0.01 ? at : Math.floor((at + 0.5) * m.header.fps / fps));
async function draw(g: Pen, s: Source, at: number, fit: Fit, { fps, height }: Cut, playing: boolean) {
  const { canvas: { width: w, height: h } } = g, shape = shapeOf(height);
  if (s.movie) { const b = await pictureAt(s.movie, frameOf(s.movie, at, fps)); drawFit(g, b, s.width, s.height, w, h, s.height === height ? "stretch" : fit, shape); b.close(); }
  else if (s.video) { const v = s.video, t = (at + 0.5) / fps; if (!playing) { if (!v.paused) v.pause(); await seek(v, t); } else { if (v.paused) { v.currentTime = t; await v.play().catch(() => {}); } else if (Math.abs(v.currentTime - t) > 0.25) v.currentTime = t; } drawFit(g, v, s.width, s.height, w, h, fit, shape); }
  else if (s.image) drawFit(g, s.image, s.width, s.height, w, h, fit, shape); else { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); }
}
const SIZES = { small: 20, medium: 27, large: 42 };
/** Words as they stand in the picture: white or coloured, with a dark edge, where a 4:3 television shows them too. */
export function writeWords(g: Pen, t: Pick<Words, "text" | "size" | "place" | "color">, height: number) {
  const { width, height: h } = g.canvas, w = h * shapeOf(height), k = h / height, px = SIZES[t.size] * k; g.save(); g.scale(width / w, 1); g.font = `600 ${px}px "Segoe UI", "Noto Sans", Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
  const lines = t.text.split("\n").flatMap((l) => { const out: string[] = []; let now = ""; for (const word of l.split(" ")) { const next = now ? `${now} ${word}` : word; if (now && g.measureText(next).width > w * 0.72) { out.push(now); now = word; } else now = next; } return [...out, now]; }), step = px * 1.28, all = step * lines.length, top = t.place === "top" ? h * 0.08 : t.place === "middle" ? (h - all) / 2 : h * 0.92 - all;
  lines.forEach((l, i) => { const y = top + step * (i + 0.5); g.lineWidth = px * 0.2; g.strokeStyle = "rgba(0,0,0,0.85)"; g.strokeText(l, w / 2, y); g.fillStyle = t.color; g.fillText(l, w / 2, y); }); g.restore();
}
/** A frame of the cut. Fades and words are over the picture. */
export async function paint(g: Pen, cut: Cut, sources: Map<string, Source>, f: number, playing = false) {
  const p = pictureOf(cut, f), s = p && sources.get(p.clip.source); if (!p || !s) { g.fillStyle = "#000"; g.fillRect(0, 0, g.canvas.width, g.canvas.height); return; }
  await draw(g, s, p.at, p.clip.fit, cut, playing); if (p.light < 1) { g.fillStyle = `rgba(0,0,0,${1 - p.light})`; g.fillRect(0, 0, g.canvas.width, g.canvas.height); } for (const t of p.texts) writeWords(g, t, cut.height);
}
/** The sound of the whole cut at 32000 samples a second. */
export async function soundOfCut(cut: Cut, sources: Map<string, Source>): Promise<Int16Array[]> { for (const id of new Set([...cut.clips, ...cut.sounds].map((c) => c.source))) await sources.get(id)?.sound(); return mix(cut, RATE, (id: string) => sources.get(id)?.pcm || null); }

export interface Work { onProgress(done: number, all: number): void; stopped(): boolean }
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));
/** The movie file of a cut. Null when it was stopped. */
export async function makeFile(cut: Cut, sources: Map<string, Source>, title: string, { onProgress, stopped }: Work): Promise<Uint8Array | null> {
  const count = lengthOf(cut); if (!count) throw new Error("There is nothing in this movie yet."); const H = cut.height, same = (s?: Source) => !!s?.movie && s.movie.video.width === W && s.movie.video.height === H && Math.abs(s.movie.header.fps - cut.fps) < 0.01;
  const looks = Array.from({ length: count }, (_, f) => pictureOf(cut, f)!), from = looks.map((p) => sources.get(p.clip.source)!), kept = (f: number) => (same(from[f]) && from[f].movie!.audio?.frequency === RATE && plainSound(cut, looks[f], f) ? thpSoundData(from[f].movie!, looks[f].at) : null);
  const pcm = await soundOfCut(cut, sources), sounds: { data: Uint8Array; samples: number }[] = []; for (const [, list] of soundFrames(pcm, RATE, count, cut.fps, kept) as Iterable<[number, any[]]>) { for (const x of list) sounds.push(x); if (stopped()) return null; if (sounds.length % 600 < 60) await breathe(); }
  const canvas = new OffscreenCanvas(W, H), g = canvas.getContext("2d")!, frames: Uint8Array[] = []; g.imageSmoothingQuality = "high"; let quality = 0.9, last = "";
  for (let f = 0; f < count; f++) {
    if (stopped()) return null; const p = looks[f], s = from[f], room = MOST - 16 - sounds[f].data.length - 31, still = !Number.isFinite(s.frames), key = `${p.clip.id}|${still ? "" : p.at}|${p.light}|${p.texts.map((t: Words) => t.id)}`;
    if (key === last && frames.at(-1)!.length <= room) { frames.push(frames.at(-1)!); } else if (same(s) && plain(p) && thpVideoData(s.movie!, p.at).length <= room) frames.push(thpVideoData(s.movie!, p.at));
    else { await paint(g, cut, sources, f); for (quality = Math.min(0.9, quality + 0.02); ; quality = Math.max(0.2, quality - 0.06)) { const blob = await canvas.convertToBlob({ type: "image/jpeg", quality }), x = jpegToTHPFrame(new Uint8Array(await blob.arrayBuffer()), W, H); if (x.length <= room) { frames.push(x); break; } if (quality <= 0.2) throw new Error(`The picture at ${(f / cut.fps).toFixed(1)} seconds has too much detail for the game.`); } }
    last = key; if (f % 10 === 0 || f === count - 1) { onProgress(f + 1, count); if (f % 200 === 0) await breathe(); }
  }
  return writeTHP({ width: W, height: H, fps: cut.fps, rate: RATE, title }, frames.map((video, i) => ({ video, sound: sounds[i] })));
}

/** The size of a picture of the cut with square points. */
export const squareOf = (cut: Cut, width = 1280) => ({ width, height: Math.round(width / shapeOf(cut.height) / 2) * 2 });
/** The cut as a video any player opens (MP4). */
export async function makeVideo(cut: Cut, sources: Map<string, Source>, { onProgress, stopped }: Work): Promise<Uint8Array | null> {
  const count = lengthOf(cut), { width, height } = squareOf(cut), scale = 60000, step = Math.round(scale / cut.fps), pictures: any[] = [], sounds: any[] = []; let failed: any = null, avcC: Uint8Array | null = null, about: Uint8Array | null = null;
  const config = { codec: "avc1.640028", width, height, bitrate: 8_000_000, framerate: Math.round(cut.fps) }; if (!("VideoEncoder" in window) || !(await VideoEncoder.isConfigSupported(config)).supported) throw new Error("This computer cannot write MP4 videos.");
  const bytes = (c: { byteLength: number; copyTo(d: Uint8Array): void }) => { const d = new Uint8Array(c.byteLength); c.copyTo(d); return d; }, copy = (b: AllowSharedBufferSource) => (ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength).slice() : new Uint8Array(b as ArrayBuffer).slice());
  const v = new VideoEncoder({ output: (c, m) => { const d = m?.decoderConfig?.description; if (d && !avcC) avcC = copy(d); pictures.push({ data: bytes(c), length: step, key: c.type === "key", at: c.timestamp }); }, error: (e) => { failed = e; } }); v.configure({ ...config, latencyMode: "realtime", avc: { format: "avc" } } as VideoEncoderConfig);
  const canvas = new OffscreenCanvas(width, height), g = canvas.getContext("2d")!; g.imageSmoothingQuality = "high";
  try {
    for (let f = 0; f < count; f++) {
      if (stopped()) return null; if (failed) throw failed; await paint(g, cut, sources, f); const frame = new VideoFrame(canvas, { timestamp: Math.round(f * 1e6 / cut.fps), duration: Math.round(1e6 / cut.fps) }); v.encode(frame, { keyFrame: f % Math.round(cut.fps * 2) === 0 }); frame.close();
      while (v.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2)); if (f % 10 === 0 || f === count - 1) onProgress(f + 1, count);
    }
    await v.flush(); if (failed) throw failed; if (!avcC) throw new Error("The video could not be written.");
  } finally { if (v.state !== "closed") v.close(); }
  const rate = 48000, pcm = await soundOfCut(cut, sources), c = new OfflineAudioContext(2, Math.max(1, Math.round(pcm[0].length * rate / RATE)), rate), b = c.createBuffer(2, pcm[0].length, RATE); pcm.forEach((x, i) => { const o = b.getChannelData(i); for (let k = 0; k < x.length; k++) o[k] = x[k] / 32768; }); const node = c.createBufferSource(); node.buffer = b; node.connect(c.destination); node.start(); const wave = await c.startRendering();
  const aac = { codec: "mp4a.40.2", sampleRate: rate, numberOfChannels: 2, bitrate: 160000 }, { AudioEncoder, AudioData } = globalThis as any, use = (await AudioEncoder.isConfigSupported(aac).catch(() => null))?.supported ? aac : { ...aac, codec: "opus" }, a = new AudioEncoder({ output: (k: any, m: any) => { const d = m?.decoderConfig?.description; if (d && !about) about = copy(d); sounds.push({ data: bytes(k), length: use === aac ? 1024 : Math.round((k.duration || 20000) * rate / 1e6) }); }, error: (e: any) => { failed = e; } });
  a.configure(use); for (let at = 0; at < wave.length; at += rate) { const n = Math.min(rate, wave.length - at), d = new Float32Array(n * 2); for (const i of [0, 1]) d.set(wave.getChannelData(i).subarray(at, at + n), i * n); const piece = new AudioData({ format: "f32-planar", sampleRate: rate, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(at * 1e6 / rate), data: d }); a.encode(piece); piece.close(); } await a.flush(); a.close(); if (failed) throw failed;
  return writeMP4({ width, height, scale, config: avcC, samples: pictures }, sounds.length ? { kind: use === aac ? "aac" : "opus", rate, config: about || new Uint8Array([0x11, 0x90]), samples: sounds } : null);
}
/** The picture at a frame as a PNG file, as wide as the game shows it. */
export async function makePicture(cut: Cut, sources: Map<string, Source>, f: number): Promise<Uint8Array> { const size = squareOf(cut), c = new OffscreenCanvas(size.width, size.height), g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; await paint(g, cut, sources, f); return new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()); }
/** Where each clip begins. */
export const rowOf = (cut: Cut) => placed(cut) as { clip: Clip; start: number }[];

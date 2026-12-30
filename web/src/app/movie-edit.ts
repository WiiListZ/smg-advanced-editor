// The movie that is open in the movies window: its cut with undo, what is selected, playing it, and what happens when it
// is made: the file, the subtitles of the game and the shakes of the controller, which follow the picture they belong to.
import * as React from "react";
import { toast } from "sonner";
import { api, disk } from "../../js/api.js";
import { addClips, change, lengthOf, momentsOf, moveClip, newClip, newCut, newId, placed, remove, split, trim, twice } from "../../js/core/movie-cut.js";
import { FIRST_MOVIE, GAME_MOVIES, LAST_MOVIE, knownMessages, movieChange, movieFile, movieLines, movieNumber, subtitleLines, subtitlePlaces, subtitlesOf } from "../../js/core/movie-program.js";
import { placesOf } from "../../js/core/program.js";
import { readMessages } from "../../js/core/messages.js";
import { plainText } from "../../js/formats/text.js";
import { parseTHP, thpTitle } from "../../js/formats/thp.js";
import { dialogs } from "./dialogs-store";
import { ed } from "./editor";
import { HALF, SMOOTH, WHOLE, colorSource, makeFile, makePicture, makeVideo, movieSource, pictureSource, soundOfCut, soundSource, videoSource, type Clip, type Cut, type Sound, type Source, type Subtitle, type Words } from "./movie";
import { readMedia } from "./media";
import { player } from "./player";
import { programNow, writeProgram } from "./program-changes";
import { movieTitle } from "@/views/cutscene/words";

export const VIDEOS = ["mp4", "webm", "mov", "m4v", "mkv"], PICTURES = ["png", "jpg", "jpeg", "webp", "bmp", "gif"], SOUNDS = ["wav", "mp3", "ogg", "flac", "m4a", "aac", "opus", "ast"];
const ext = (n: string) => n.split(".").pop()!.toLowerCase(), base = (p: string) => p.split(/[\\/]/).pop()!, ID = "movie-edit", OLD = "base";
export const canAdd = (name: string) => [...VIDEOS, ...PICTURES, ...SOUNDS, "thp"].includes(ext(name));
export type Picked = { kind: "clip" | "text" | "sound" | "subtitle"; id: string } | null;
export interface Listed { path: string; title: string; name: string; own: number; changed: boolean; size: number }

const titles = new Map<string, string>();
/** Movies of the game and those made here. */
export async function listMovies(): Promise<Listed[]> {
  const g = ed.game, files = (await g.list("MovieData")).filter((f: any) => /\.thp$/i.test(f.path)), out: Listed[] = [];
  for (const f of files) { const path = `MovieData/${f.path}`, own = movieNumber(path), key = path.toLowerCase(), open = g.docs.get(key); if (open?.created && !open.data) continue; let title = "";
    if (own) { const abs = g.overlay?.files.get(key)?.abs || `${g.root}/files/${path}`, sign = `${abs}|${f.size}|${f.time}`; title = open?.data ? nameIn(open.data) : titles.get(sign) ?? ""; if (!open?.data && !titles.has(sign)) { title = nameIn(await disk.head(abs, 160).catch(() => null)); titles.set(sign, title); } }
    out.push({ path, own, title: own ? title || `Movie ${own}` : movieTitle(f.path.replace(/\.thp$/i, "")), name: f.path, changed: g.modFiles.has(key) || !!open?.dirty, size: open?.data?.length || f.size }); }
  for (const d of g.docs.values() as any) if (d?.created && d.data && /^MovieData\//i.test(d.path) && !out.some((x) => x.path.toLowerCase() === d.path.toLowerCase())) out.push({ path: d.path, own: movieNumber(d.path), title: nameIn(d.data) || base(d.path), name: base(d.path), changed: true, size: d.data.length });
  return out.sort((a, b) => Number(!!b.own) - Number(!!a.own) || (a.own && b.own ? a.own - b.own : order(a.name) - order(b.name)));
}
const order = (n: string) => ["prologuea", "prologueb", "finalbattle", "epiloguea", "endinga", "endingb"].findIndex((x) => n.toLowerCase().startsWith(x)) * 2 + Number(/luigi/i.test(n));
const nameIn = (d: Uint8Array | null) => { if (!d || d.length < 160) return ""; try { return thpTitle({ data: d, header: { firstFrameOffset: new DataView(d.buffer, d.byteOffset).getUint32(0x28) } }); } catch { return ""; } };

class MovieEdit {
  path: string | null = null; title = ""; /** Of the file that is there, in bytes. */ size = 0; cut: Cut = newCut(SMOOTH) as Cut; sources = new Map<string, Source>(); selected: Picked = null; head = 0; busy = ""; done: [number, number] | null = null; error = "";
  /** What the shakes and the subtitles of the game are called; empty for others. */
  game = ""; luigi = false; canSubtitle = false; words = new Map<string, { text: string; doc: string }>();
  #undo: { cut: Cut; title: string }[] = []; #redo: { cut: Cut; title: string }[] = []; #saved: Cut | null = null; #savedTitle = ""; #merge = ""; #stop = false; #sound: Cut | null = null; /** The person chose how high it is. */ #shaped = false; #fns = new Set<() => void>(); version = 0; #turn = 0;
  subscribe = (f: () => void) => { this.#fns.add(f); return () => { this.#fns.delete(f); }; };
  bump() { this.version++; for (const f of [...this.#fns]) f(); }
  get length() { return lengthOf(this.cut); } get fps() { return this.cut.fps; } get seconds() { return this.length / this.fps; }
  get isOpen() { return !!this.path || this.isNew; } isNew = false; get own() { return this.isNew || !!movieNumber(this.path || ""); }
  get dirty() { return this.isOpen && (this.cut !== this.#saved || this.title !== this.#savedTitle); }
  get canUndo() { return this.#undo.length > 0; } get canRedo() { return this.#redo.length > 0; }
  get playing() { return player.id === ID && player.playing; }
  /** The frame that is shown. */
  get at() { return Math.max(0, Math.min(this.length - 1, this.playing ? Math.floor(player.position * this.fps) : this.head)); }

  /** A new cut. merge: steps with the same word one after the other are one to undo. */
  set(cut: Cut, merge = "") { if (cut === this.cut) return; this.pause(); if (!merge || merge !== this.#merge) { this.#undo.push({ cut: this.cut, title: this.title }); if (this.#undo.length > 200) this.#undo.shift(); } this.#merge = merge; this.#redo = []; this.cut = cut; this.head = Math.max(0, Math.min(this.length, this.head)); if (this.selected && !this.item()) this.selected = null; this.bump(); }
  endMerge() { this.#merge = ""; }
  undo() { this.#step(this.#undo, this.#redo); } redo() { this.#step(this.#redo, this.#undo); }
  #step(from: { cut: Cut; title: string }[], to: { cut: Cut; title: string }[]) { const e = from.pop(); if (!e) return; this.pause(); to.push({ cut: this.cut, title: this.title }); this.cut = e.cut; this.title = e.title; this.#merge = ""; this.head = Math.min(this.head, this.length); if (this.selected && !this.item()) this.selected = null; this.bump(); }
  rename(title: string) { if (title === this.title) return; if (this.#merge !== "title") this.#undo.push({ cut: this.cut, title: this.title }); this.#merge = "title"; this.#redo = []; this.title = title; this.bump(); }

  close() { this.pause(); if (player.id === ID) player.stop(); for (const s of this.sources.values()) s.close(); this.sources.clear(); this.path = null; this.isNew = false; this.size = 0; this.game = ""; this.luigi = false; this.canSubtitle = false; this.#first = null; this.cut = newCut(SMOOTH) as Cut; this.#undo = []; this.#redo = []; this.#saved = null; this.selected = null; this.head = 0; this.error = ""; this.done = null; this.#sound = null; this.#stop = true; this.#turn++; this.bump(); }
  /** True when nothing would be lost, or the person does not mind. */
  async mayClose() { return !this.dirty || dialogs.confirm({ title: `Leave ${this.title || "this movie"} as it was?`, description: "What you changed since you last made the movie is lost.", confirmLabel: "Leave it", destructive: true }); }
  async open(path: string) {
    if (!(await this.mayClose())) return false; this.close(); const turn = this.#turn; this.path = path; this.busy = "Reading the movie…"; this.bump();
    try {
      const doc = await ed.game.loose(path); if (turn !== this.#turn) return false; if (!doc?.data) throw new Error("The file is not there."); const m = parseTHP(doc.data), name = base(path).replace(/\.thp$/i, ""), own = movieNumber(path), s = movieSource(OLD, own ? thpTitle(m) || `Movie ${own}` : movieTitle(name), doc.data, m.header.fps); this.sources.set(OLD, s); this.size = doc.data.length;
      this.luigi = /Luigi$/.test(name); this.game = own || this.luigi ? "" : GAME_MOVIES.includes(name) ? name : ""; this.title = own ? thpTitle(m) || `Movie ${own}` : movieTitle(name); let cut = addClips(newCut(m.header.fps, { height: s.height }), [newClip(OLD, s.frames)]) as Cut;
      if (this.game) { await this.#readWords(); const p = await programNow(), subs = p && (subtitlesOf(p.now) as any)?.[name]; this.canSubtitle = !!subs; if (p) { const known = new Set(knownMessages(p.original, [...this.words.keys()])); for (const n of [...this.words.keys()]) if (!known.has(n)) this.words.delete(n); } if (subs) cut = { ...cut, subtitles: subs.map((x: any) => ({ id: newId(), message: x.message, at: x.from, frames: x.length })) }; } if (this.game) await this.#readShakes();
      if (turn !== this.#turn) return false; this.cut = this.#saved = cut; this.#savedTitle = this.title; this.head = Math.min(this.length - 1, own ? 0 : Math.round(3 * this.fps));
    } catch (e: any) { if (turn === this.#turn) this.error = String(e?.message || e); } finally { if (turn === this.#turn) { this.busy = ""; this.bump(); } } return true;
  }
  async create(title: string, fps = SMOOTH) { if (!(await this.mayClose())) return false; this.close(); this.isNew = true; this.#shaped = false; this.title = title; this.cut = newCut(fps) as Cut; this.#saved = this.cut; this.#savedTitle = title; this.bump(); return true; }
  /** Smooth like the movies of the game, or half of it. Only while nothing is in the movie. */
  setSpeed(smooth: boolean) { if (!this.length) this.set({ ...this.cut, fps: smooth ? SMOOTH : HALF }); }
  /** Black bars above and below, or the whole screen. */
  setHeight(height: number) { this.#shaped = true; this.set({ ...this.cut, height }); }
  openWords(doc: string, message: string) { ed.openText(doc, message); }
  // What the subtitles say, in the language the editor shows.
  async #readWords() { this.words.clear(); const doc = await ed.textOf("Common").catch(() => null); if (doc) for (const m of readMessages(doc) as any[]) if (/^Layout_StoryDemo/.test(m.name)) this.words.set(m.name, { text: plainText(m.message.text).replace(/\s+/g, " ").trim(), doc: doc.path }); }

  select(kind: NonNullable<Picked>["kind"] | null, id = "") { this.selected = kind ? { kind, id } : null; this.#merge = ""; this.bump(); }
  item(p = this.selected): any { if (!p) return null; return (p.kind === "clip" ? this.cut.clips : p.kind === "text" ? this.cut.texts : p.kind === "sound" ? this.cut.sounds : this.cut.subtitles).find((x: any) => x.id === p.id) || null; }
  startOf(id: string) { return placed(this.cut).find((x: any) => x.clip.id === id)?.start ?? 0; }
  change(id: string, values: Partial<Clip & Words & Sound & Subtitle>, merge = "") { this.set(change(this.cut, id, values) as Cut, merge && `${id}|${merge}`); }
  trim(id: string, side: "start" | "end", by: number, merge = "") { const c = this.cut.clips.find((x) => x.id === id), s = c && this.sources.get(c.source); if (s) this.set(trim(this.cut, id, side, by, s.frames) as Cut, merge && `${id}|${merge}`); }
  /** The same, from how it was when the drag began. */
  trimFrom(cut: Cut, id: string, side: "start" | "end", by: number) { const c = cut.clips.find((x) => x.id === id), s = c && this.sources.get(c.source); if (s) this.set(by ? (trim(cut, id, side, by, s.frames) as Cut) : cut, `${id}|${side}`); }
  move(id: string, index: number) { this.set(moveClip(this.cut, id, index) as Cut); }
  split() { const next = split(this.cut, this.at) as Cut; if (next === this.cut) { toast("There is nothing to cut here", { description: "Put the line on the middle of a clip first." }); return; } this.set(next); const c = placed(next).find((x: any) => x.start === this.head); if (c) this.select("clip", c.clip.id); }
  removeSelected() { if (this.selected) { const at = this.selected.kind === "clip" ? this.startOf(this.selected.id) : this.head; this.set(remove(this.cut, this.selected.id) as Cut); this.head = Math.min(at, this.length); this.bump(); } }
  duplicate() { const p = this.selected; if (!p) return; if (p.kind === "clip") { this.set(twice(this.cut, p.id) as Cut); return; } const list = p.kind === "text" ? "texts" : p.kind === "sound" ? "sounds" : null, x = this.item(); if (!list || !x) return; const n = { ...x, id: newId(), at: x.at + x.frames }; this.set({ ...this.cut, [list]: [...(this.cut as any)[list], n] } as Cut); this.select(p.kind, n.id); }

  /** Where new clips go: after the selected one, or after the one under the line. */
  #place() { const list = placed(this.cut) as { clip: Clip; start: number }[], id = this.selected?.kind === "clip" ? this.selected.id : null, i = id ? list.findIndex((x) => x.clip.id === id) : list.findIndex((x) => this.head >= x.start && this.head < x.start + x.clip.frames); return i < 0 ? list.length : i + 1; }
  addSource(s: Source, seconds = 4) { this.sources.set(s.id, s); if (s.kind === "sound") { this.#addSound(s); return; } const c = newClip(s.id, Number.isFinite(s.frames) ? s.frames : Math.round(seconds * this.fps)) as Clip, i = this.#place(), cut = !this.length && this.isNew && !this.#shaped && s.kind !== "color" ? { ...this.cut, height: s.kind === "movie" ? s.height : WHOLE } : this.cut; this.set(addClips(cut, [c], i) as Cut); this.head = this.startOf(c.id); this.select("clip", c.id); }
  #addSound(s: Source) { const at = Math.min(this.head, Math.max(0, this.length - 1)), n: Sound = { id: newId(), source: s.id, at, from: 0, frames: this.length ? Math.min(s.frames, Math.max(1, this.length - at)) : s.frames, volume: 1, fadeIn: 0, fadeOut: 0 }; this.set({ ...this.cut, sounds: [...this.cut.sounds, n] }); this.select("sound", n.id); }
  addText() { const at = Math.min(this.head, Math.max(0, this.length - 1)), n: Words = { id: newId(), text: "Your words", at, frames: Math.round(3 * this.fps), size: "medium", place: "bottom", color: "#ffffff" }; this.set({ ...this.cut, texts: [...this.cut.texts, n] }); this.select("text", n.id); }
  addBlack() { this.addSource(colorSource(newId(), "Black screen"), 3); }
  addSubtitle(message: string) { const n: Subtitle = { id: newId(), message, at: this.head, frames: Math.round(3 * this.fps) }; this.set({ ...this.cut, subtitles: [...this.cut.subtitles, n] }); this.select("subtitle", n.id); }
  async addFiles(files: { name: string; data: Uint8Array }[]) {
    for (const f of files) { const id = newId(), e = ext(f.name), name = base(f.name); this.busy = `Reading ${name}…`; this.bump(); const turn = this.#turn; try { const s = e === "thp" ? movieSource(id, name.replace(/\.thp$/i, ""), f.data, this.fps) : VIDEOS.includes(e) ? await videoSource(id, name, f.data, this.fps) : PICTURES.includes(e) ? pictureSource(id, name, await createImageBitmap(new Blob([f.data as BlobPart]))) : await soundSource(id, name, f.data, this.fps); if (turn !== this.#turn) { s.close(); return; } this.addSource(s); } catch (x) { ed.fail(`${name} could not be added`, x); } finally { this.busy = ""; this.bump(); } }
  }
  async pick(kind: "picture" | "sound") { const paths = await api.openFiles(kind === "sound" ? [{ name: "Sounds", extensions: SOUNDS }] : [{ name: "Videos, pictures and movies", extensions: [...VIDEOS, ...PICTURES, "thp"] }], kind === "sound" ? "Choose music, a voice or a sound" : "Choose videos or pictures"); if (!paths?.length) return; const files = []; for (const p of paths) { const data = await disk.read(p).catch(() => null); if (data) files.push({ name: base(p), data }); } await this.addFiles(files); }
  async addMovie(path: string) { const doc = await ed.game.loose(path); if (doc?.data) this.addSource(movieSource(newId(), movieNumber(path) ? nameIn(doc.data) || base(path) : movieTitle(base(path).replace(/\.thp$/i, "")), doc.data, this.fps)); }

  async addTrack(id: string, title: string) { const m = await readMedia(), f = await m?.file(id).catch(() => null); if (!f?.data) { toast("This track has no audio file", { description: "The game plays it note by note with its own instruments." }); return; } await this.addFiles([{ name: `${title}.ast`, data: f.data }]); }

  async play() {
    if (!this.length || this.busy) return; const turn = this.#turn; if (this.#sound !== this.cut || player.id !== ID) { const cut = this.cut; this.busy = "Getting the sound ready…"; this.bump(); const pcm = await soundOfCut(cut, this.sources).catch(() => null); this.busy = ""; if (turn !== this.#turn || cut !== this.cut) { this.bump(); return; } player.open(ID, this.title || "Movie", pcm || [new Int16Array(Math.max(1, Math.round(this.seconds * 32000)))], 32000, null); this.#sound = cut; }
    if (this.head >= this.length - 2) this.head = 0; player.play(this.head / this.fps); this.bump();
  }
  pause() { if (this.playing) { this.head = this.at; player.pause(); this.bump(); } }
  toggle() { if (this.playing) this.pause(); else void this.play(); }
  seek(f: number) { this.head = Math.max(0, Math.min(this.length, Math.round(f))); if (this.playing) player.seek(this.head / this.fps); this.bump(); }

  stop() { this.#stop = true; }
  async #work<T>(what: string, job: (w: { onProgress: (a: number, b: number) => void; stopped: () => boolean }) => Promise<T>): Promise<T | null> { this.pause(); this.#stop = false; this.busy = what; this.done = [0, 1]; this.bump(); let last = 0; try { return await job({ onProgress: (a, b) => { this.done = [a, b]; const t = performance.now(); if (t - last > 80 || a === b) { last = t; this.bump(); } }, stopped: () => this.#stop }); } finally { this.busy = ""; this.done = null; this.bump(); } }
  /** Makes the movie of the game out of the cut. True when it is there. */
  async make(): Promise<boolean> {
    if (!(await ed.ensureMod())) return false; const cut = this.cut, title = this.title.trim(), g = ed.game;
    try {
      const original = this.own ? (await ed.program())?.original : null, change = original && (movieChange(original) as any); if (this.own && !change) throw new Error("The program of this game is not as expected, so it cannot play new movies. The ones it has can be changed.");
      const data = await this.#work("Making the movie", (w) => makeFile(cut, this.sources, this.own ? title : "", w)); if (!data) return false;
      let path = this.path; if (!path) { const have = new Set((await listMovies()).map((m) => m.own)); let n = FIRST_MOVIE; while (have.has(n)) n++; if (n > LAST_MOVIE) throw new Error("There is no room for more movies."); path = movieFile(n); }
      const doc = this.path ? await g.loose(path) : g.newLoose(path), shakes = this.game ? await this.#shakes() : null; ed.edit(this.path ? `Change the movie ${title || base(path)}` : `New movie: ${title}`, [doc, shakes?.table], () => { doc.data = data; shakes?.write(cut); });
      this.path = path; this.isNew = false; this.#saved = cut; this.#savedTitle = this.title; this.size = data.length;
      if (this.own && !change.on) await writeProgram("Movies of your own", placesOf(movieLines(original!)), movieLines(original!));
      if (this.game && this.canSubtitle) await this.#writeSubtitles(cut); g.listing.clear(); this.bump(); ed.notify();
      toast.success(this.own ? `${title || "The movie"} is ready` : `${title} has your movie`, { description: ed.inGame ? "Press Ctrl+S to save it into the game." : "Press Ctrl+S to save it." }); return true;
    } catch (e) { ed.fail("The movie could not be made", e); return false; }
  }
  async #writeSubtitles(cut: Cut) { const p = await ed.program(), list = [...cut.subtitles].sort((a, b) => a.at - b.at).slice(0, 5).map((s) => ({ message: s.message, from: s.at, length: s.frames })), lines = p && subtitleLines(p.original, this.game, list); if (!p || lines === null) return; const now = await programNow(), have = now && (subtitlesOf(now.now) as any)?.[this.game]; if (JSON.stringify([...(have || [])].sort((a: any, b: any) => a.from - b.from)) === JSON.stringify(list)) return; await writeProgram(`Subtitles of ${this.title}`, subtitlePlaces(p.original, this.game), lines); }
  // The shakes of the controller are a table with a moment for each. They were read when the movie was, so that making it twice moves them once.
  #first: any[] | null = null;
  async #shakesTable() { const arc = await ed.game.archive(`ObjectData/MoviePadRumble${this.game}.arc`).catch(() => null), f = arc?.files.find((x: any) => /PadRumbleData\.bcsv$/i.test(x.path)), table = f && arc.table(f.path); return table?.has("StartFrame") ? table : null; }
  async #readShakes() { this.#first = (await this.#shakesTable())?.rows.map((r: any) => ({ ...r })) || null; }
  async #shakes() { const table = await this.#shakesTable(), first = this.#first; if (!table || !first) return null; return { table, write: (cut: Cut) => { const to = momentsOf(cut, OLD); table.rows.splice(0, table.rows.length, ...first.flatMap((r) => { const f = to(r.StartFrame); return f === null ? [] : [{ ...r, StartFrame: f }]; })); } }; }

  /** Deletes a movie made here, or gives one of the game its original back, with its subtitles and shakes. Can be undone. */
  async takeAway(x: Listed) {
    if (!(await ed.ensureMod())) return; const g = ed.game, doc = await g.loose(x.path); if (!doc) return; if (this.path === x.path) { if (!(await this.mayClose())) return; this.close(); }
    try {
      if (x.own) ed.edit(`Delete the movie ${x.title}`, [doc], () => { doc.created = true; doc.data = null; });
      else {
        const raw = await g.readOriginal(x.path); if (!raw) { toast.error("The game has no original of this movie"); return; } const name = base(x.path).replace(/\.thp$/i, ""), arc = GAME_MOVIES.includes(name) ? await g.archive(`ObjectData/MoviePadRumble${name}.arc`).catch(() => null) : null, f = arc?.files.find((y: any) => /PadRumbleData\.bcsv$/i.test(y.path)), old = f && (await g.originalFiles(`ObjectData/MoviePadRumble${name}.arc`))?.find((y: any) => y.path.toLowerCase() === f.path.toLowerCase());
        ed.edit(`Original of ${x.title}`, [doc, ...(old ? [arc] : [])], () => { doc.data = raw; if (old) arc.setFile(f.path, old.data); });
        const p = GAME_MOVIES.includes(name) ? await ed.program() : null; if (p && JSON.stringify((subtitlesOf((await programNow())!.now) as any)?.[name]) !== JSON.stringify((subtitlesOf(p.original) as any)?.[name])) await writeProgram(`Subtitles of ${x.title}`, subtitlePlaces(p.original, name), "");
      }
      g.listing.clear(); ed.notify(); toast.success(x.own ? `${x.title} is deleted` : `${x.title} is the original again`, { description: "Press Ctrl+S to save it.", action: { label: "Undo", onClick: () => { ed.undo(); g.listing.clear(); ed.notify(); } } });
    } catch (e) { ed.fail("The movie was not changed", e); }
  }

  async saveVideo() { const path = await api.saveFile(`${this.title || "Movie"}.mp4`, [{ name: "Video", extensions: ["mp4"] }], "Save as a video"); if (!path) return; try { const d = await this.#work("Saving the video", (w) => makeVideo(this.cut, this.sources, w)); if (!d) return; await disk.write(path, d); toast.success("Video saved", { action: { label: "Show", onClick: () => void api.reveal(path) } }); } catch (e) { ed.fail("The video could not be saved", e); } }
  async savePicture() { const f = this.at, path = await api.saveFile(`${this.title || "Movie"} ${(f / this.fps).toFixed(1)}s.png`, [{ name: "Picture", extensions: ["png"] }], "Save this picture"); if (!path) return; try { await disk.write(path, await makePicture(this.cut, this.sources, f)); toast.success("Picture saved", { action: { label: "Show", onClick: () => void api.reveal(path) } }); } catch (e) { ed.fail("The picture could not be saved", e); } }
}
export const movies = new MovieEdit();
export function useMovies() { React.useSyncExternalStore(movies.subscribe, () => movies.version); return movies; }
if (typeof window !== "undefined") (globalThis as any).movies = movies;

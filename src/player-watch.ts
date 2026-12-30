// Super Mario Galaxy 2, watched while it is played in Dolphin: for every frame, what the controller said to
// the game and where Mario was. From that come the recordings for Ghost Luigi, Cosmic Spirits and Tip Networks.
import type { Memory } from "./console-memory.ts";
import { PAD_SIZE, packReading, writeSave } from "../web/js/formats/ghost.js";

/** What is noted of Mario each frame: place, turn (degrees), size, frame and speed of the animation, its four tracks. */
export const SEEN = 15;
const MOST = 60 * 60 * 10, KEPT = 8, READINGS = 32, LATE = 120;
interface Look { info: DataView; c: DataView; stage: string; frame: number; count: number; pads: Uint8Array }
export interface Take {
  id: number; stage: string; scenario: number; start: number; zone: number; luigi: boolean; replay: boolean; arrival: boolean; began: number; over: boolean; lost: number;
  save: Uint8Array | null; frames: { count: number; data: Uint8Array }[]; seen: Float32Array[]; anims: string[]; anim: Int32Array[]; marks: number[];
}

/** The places in memory that are not the same in every region, found by the code that uses them. */
export function findPlaces(memory: Memory) {
  const from = 0x80004000, code = new Uint8Array(0x6fc000); if (!memory.read(from, code)) return null;
  const v = new DataView(code.buffer), n = code.length >> 2, w = (i: number) => (i < n ? v.getUint32(i * 4) : 0), low = (x: number) => (x << 16) >> 16; let base = 0, system = 0, shown = 0, playing = 0, flags = { at: 0, count: 0 }, values = 0; const address = (hi: number, lo: number) => (((hi & 0xffff) << 16) + low(lo)) >>> 0;
  for (let i = 0; i < n; i++) {
    const a = w(i), top = a >>> 16;
    if (!base && top === 0x3da0 && w(i + 1) >>> 16 === 0x61ad) base = ((a & 0xffff) * 65536 + (w(i + 1) & 0xffff)) >>> 0;
    // getWPadHolder: the game's own object, then the one with the controllers.
    else if (!system && top === 0x806d && w(i + 1) === 0x80630020 && w(i + 2) === 0x80630024 && w(i + 3) === 0x4e800020) system = low(a);
    // The end of a frame, which notes how many pictures the television has shown so far.
    else if (!shown && top === 0x906d && w(i - 1) === 0x38000001 && w(i + 3) === a && w(i + 1) >>> 16 === 0x980d && w(i - 2) >>> 26 === 18) shown = low(a);
    // startScene: the state that a scene is played in.
    else if (!playing && a === 0x8063012c && w(i + 1) === 0x81830000 && w(i + 2) === 0x818c0010 && w(i + 3) === 0x7d8903a6 && w(i + 5) === 0x7fe3fb78 && w(i + 6) >>> 16 === 0x388d) playing = low(w(i + 6));
    // Two tables of the save data: the flags (getFlag of GameEventFlagTable) and the counters (serialize of GameEventValueChecker).
    else if (!flags.at && a === 0x2c030000 && w(i + 1) === 0x4180000c && w(i + 2) >>> 16 === 0x2c03 && w(i + 3) === 0x4180000c && w(i + 6) >>> 16 === 0x3c80 && w(i + 7) === 0x5460103a && w(i + 8) >>> 16 === 0x3884 && w(i + 9) === 0x7c640214) flags = { at: address(w(i + 6), w(i + 8)), count: w(i + 2) & 0xffff };
    else if (!values && a === 0x7c7df82e && w(i - 5) >>> 16 === 0x3fa0 && w(i - 3) >>> 16 === 0x3bbd && w(i - 2) === 0x3be00000) values = address(w(i - 5), w(i - 3));
  }
  return base && system && shown && playing ? { system: base + system, shown: base + shown, playing: base + playing, flags, values } : null;
}

export class PlayerWatch {
  takes: Take[] = []; now: Take | null = null;
  private step = -1; private shown = 0; private scene = 0; private fits = false;
  private seen = { place: new Float32Array(SEEN), anim: new Int32Array(2) }; private blocks = { actor: new DataView(new ArrayBuffer(0x58)), model: new DataView(new ArrayBuffer(0x1c)), player: new DataView(new ArrayBuffer(0x90)), matrix: new DataView(new ArrayBuffer(0x30)), control: new DataView(new ArrayBuffer(0x14)) };
  private last = new Uint8Array(PAD_SIZE); private held = 0; private next = 1; private names = new Map<number, string>(); private hashes = new Map<number, number>();
  private word = new Uint8Array(4); private four = new DataView(this.word.buffer);
  constructor(private memory: Memory, private places: NonNullable<ReturnType<typeof findPlaces>>) {}

  /** Goes on after the recordings of an earlier start of the game. */
  from(old: Take[]) { this.next = Math.max(0, ...old.map((t) => t.id)) + 1; }

  private u32(at: number) { return at && this.memory.read(at >>> 0, this.word) ? this.four.getUint32(0) : 0; }
  private block(at: number, size: number) { const b = new Uint8Array(size); return at && this.memory.read(at >>> 0, b) ? new DataView(b.buffer) : null; }
  private text(at: number, most = 64) { const b = new Uint8Array(most); if (!at || !this.memory.read(at >>> 0, b)) return ""; const end = b.indexOf(0); return String.fromCharCode(...b.subarray(0, end < 0 ? most : end)); }

  /** To be called about every millisecond. True when a frame was noted.
   *  A frame of the game: the television shows a picture, the controller is read, everything moves (2 ms so far), one
   *  step is counted, and the picture is drawn and handed over (14 ms). In those 14 ms nothing here changes any more,
   *  except Mario, who reaches his place just after the step and stays there until the next one: he is looked at again and again. */
  tick() {
    const system = this.u32(this.places.system), spine = system && this.u32(system + 4), step = spine ? this.u32(spine + 12) : 0; if (!step) return false; const shown = this.u32(this.places.shown);
    if (step === this.step) { if (this.now && this.fits) { this.mario(this.scene); const same = this.u32(this.places.shown) === this.shown; if (this.u32(spine + 12) === step) this.put(this.now, this.now.frames.length - 1, !same); } return false; }
    const look = this.see(system); if (!look || this.u32(this.places.shown) !== shown || this.u32(spine + 12) !== step) return false;
    this.step = step; this.shown = shown; this.scene = look.c.getUint32(0x12c); return (this.fits = this.note(look));
  }
  private see(system: number): Look | null {
    const info = this.block(system, 0x40), c = info && this.block(info.getUint32(0x24), 0x140), s = c && this.block(c.getUint32(0x118), 16); if (!info || !c || !s) return null;
    const name = (o: number) => { let t = ""; for (let i = o; i < o + 0x40 && c.getUint8(i); i++) t += String.fromCharCode(c.getUint8(i)); return t; }, stage = name(0x40), frame = s.getUint32(4) === this.places.playing && !c.getUint32(0x11c) && name(0) === "Game" && stage ? s.getInt32(12) - 1 : -1; if (frame < 0) return { info, c, stage, frame, count: 0, pads: new Uint8Array(0) };
    const list = this.block(this.u32(this.u32(info.getUint32(0x20) + 0x24) + 0x10), 8); if (!list) return null; const count = Math.min(READINGS, list.getUint32(4)), pads = new Uint8Array(count * PAD_SIZE); if (count && !this.memory.read(list.getUint32(0), pads)) return null;
    this.mario(c.getUint32(0x12c)); return { info, c, stage, frame, count, pads };
  }
  private note(l: Look) {
    const { stage, frame, count, pads } = l; if (frame < 0) { this.end(); return false; }
    let t = this.now;
    // On a very busy computer a frame can be seen so late that the next one has begun, and then is seen again.
    if (t && t.stage === stage && frame === t.frames.length - 1) { this.put(t, frame); return true; }
    if (!t || t.stage !== stage || frame < t.frames.length) { this.end(); t = this.begin(l.info.getUint32(0xc), l.c, stage, frame); } if (t.frames.length >= MOST) return false;
    // A frame that went by unseen: as if the hands had not moved. The recording says how many there are.
    while (t.frames.length < frame) { t.lost++; t.frames.push({ count: 0, data: new Uint8Array(0) }); const n = t.frames.length - 1; if (n) { t.seen[n] = t.seen[n - 1].slice(); t.anim[n] = t.anim[n - 1]; } else this.put(t, n); }
    const parts: Uint8Array[] = []; let size = 0; for (let i = 0; i < count; i++) { const r = pads.subarray(i * PAD_SIZE, (i + 1) * PAD_SIZE), p = packReading(this.last, r); this.last.set(r); parts.push(p); size += p.length; }
    const data = new Uint8Array(size); let at = 0; for (const p of parts) { data.set(p, at); at += p.length; } t.frames.push({ count, data }); this.put(t, frame);
    // The game does not use button 2, so it can mark a moment.
    if (count) { const now = (this.last[2] << 8) | this.last[3]; if (now & 0x100 && !(this.held & 0x100)) t.marks.push(frame); this.held = now; }
    return true;
  }

  private begin(director: number, c: DataView, stage: string, frame: number): Take {
    const start = this.block(c.getUint32(0x88), 8), selected = c.getInt32(0x84), result = this.u32(this.u32(this.u32(this.u32(director) + 0x10) + 0x18) + 0x10); let save: Uint8Array | null = null, luigi = false; this.last.fill(0); this.held = 0;
    try { const s = this.saveData(director); save = s?.save || null; luigi = !!s?.luigi; } catch { /* no save data: it can still be used for a .gst */ }
    this.now = { id: this.next++, stage, scenario: selected > 0 ? selected : c.getInt32(0x80), start: start?.getInt32(0) ?? 0, zone: start?.getInt32(4) ?? 0, luigi, replay: !!this.u32(result + 0x84), arrival: !!(this.u32(result + 0x74) >>> 24), began: Date.now(), over: false, lost: 0, save: frame > LATE ? null : save, frames: [], seen: [], anims: [], anim: [], marks: [] };
    this.takes.push(this.now); while (this.takes.length > KEPT) this.takes.shift(); return this.now;
  }
  private end() { if (!this.now) return; this.now.over = true; if (this.now.frames.length < 60) this.takes = this.takes.filter((t) => t !== this.now); this.now = null; }
  /** Dolphin was closed, or another game started. */
  stop() { this.end(); }

  // ---- Mario: the game takes the same for the Cosmic Clones that follow him.
  private mario(scene: number) {
    // Read about seven hundred times a second: always into the same places.
    const { place, anim } = this.seen, m = this.memory, { actor, model, player, matrix, control } = this.blocks, into = (at: number, v: DataView) => !!at && m.read(at >>> 0, new Uint8Array(v.buffer)); place.fill(0); anim.fill(0);
    const holder = this.u32(this.u32(this.u32(scene + 0x10) + 0x15 * 4) + 0x14); if (!into(holder, actor) || !into(actor.getUint32(0x54), model) || !into(model.getUint32(0x18), player) || !into(player.getUint32(0) + 0x24, matrix) || !into(player.getUint32(0x20), control)) return this.seen;
    const x = player, f = (i: number) => matrix.getFloat32(i * 4), deg = 180 / Math.PI, group = x.getUint32(0x60), plain = x.getUint32(0x74) || x.getUint32(0x70) + 0x18;
    place[0] = f(3); place[1] = f(7); place[2] = f(11); place[3] = Math.atan2(f(9), f(10)) * deg; place[4] = Math.asin(Math.max(-1, Math.min(1, -f(8)))) * deg; place[5] = Math.atan2(f(4), f(0)) * deg; for (let i = 0; i < 3; i++) place[6 + i] = actor.getFloat32(0x2c + i * 4);
    const over = x.getUint8(x.getUint8(0x54) * 0x18 + 0x29) & 1; place[9] = over ? control.getInt16(8) : control.getFloat32(0x10); place[10] = control.getFloat32(0xc); for (let i = 0; i < 4; i++) place[11 + i] = x.getFloat32(0x10 + i * 4);
    // An animation of the table has a name of its own; the others go by the name of their file.
    const simple = !!group && group === plain; anim[0] = simple ? x.getUint32(0x58) : this.u32(group); anim[1] = simple ? 1 : 0; return this.seen;
  }
  /** What was seen of Mario goes into the frame. where: only his place, as the animation has gone on already. */
  private put(t: Take, frame: number, where = false) { if (where) { t.seen[frame].set(this.seen.place.subarray(0, 6)); return; } (t.seen[frame] ||= new Float32Array(SEEN)).set(this.seen.place); t.anim[frame] = this.name(t, this.seen.anim); }
  private name(t: Take, anim: Int32Array) { const at = anim[0] >>> 0; if (!at) return new Int32Array([-1, 0]); let s = this.names.get(at); if (s === undefined) { s = this.text(at); this.names.set(at, s); } const key = (anim[1] ? "=" : "#") + s; let i = t.anims.indexOf(key); if (i < 0) i = t.anims.push(key) - 1; return new Int32Array([i, anim[1]]); }

  // ---- The player's save data as it is at this moment, written as the game would write it to the console's
  // memory. The names of flags and values, and the plans of the parts, are read from the game too.
  saveData(director: number) {
    const holder = this.u32(this.u32(this.u32(director + 8) + 0xc)), h = this.block(holder, 0x1c); if (!h) return null; const held = (o: number) => h.getUint32(o), { flags, values } = this.places;
    // The plan of a part: how many things one row has, how long it is, and where each thing is.
    const plan = (at: number) => { const p = this.u32(at + 8), n = this.block(p, 4), b = n && this.block(p, 4 + n.getUint16(0) * 4); return b ? { bytes: new Uint8Array(b.buffer), size: b.getUint16(2) } : null; }, part = (name: string, mark: number, size: number) => { const data = new Uint8Array(size); return { name, mark, data, v: new DataView(data.buffer) }; };
    const play = this.block(held(8), 0x14), playPlan = play && plan(play.getUint32(4)), bits = this.block(this.u32(this.u32(held(0) + 8)), (flags.count >> 3) + 1), flagNames = this.block(flags.at, flags.count * 4), counters = this.block(held(4), 12); if (!play || playPlan?.size !== 8 || !bits || !flagNames || !counters) return null;
    const p = part("PLAY", 0x20, 32), n = playPlan.bytes.length; p.data.set(playPlan.bytes); p.v.setUint8(n, play.getUint8(8)); p.v.setUint16(n + 1, play.getUint16(10)); p.v.setUint16(n + 3, play.getUint16(12)); p.v.setUint16(n + 5, play.getUint16(14)); p.v.setUint8(n + 7, play.getUint8(16));
    const f = part("FLG1", 0x65020442, flags.count * 2); for (let i = 0; i < flags.count; i++) f.v.setUint16(i * 2, (this.hash(flagNames.getUint32(i * 4)) & 0x7fff) | ((bits.getUint8(i >> 3) >> (i & 7)) & 1) << 15);
    const many = counters.getUint32(8), now = many < 200 && this.block(counters.getUint32(4), many * 2), names = now && this.block(values, many * 8); if (!now || !names) return null; const e = part("VLE1", 0x564c4531, many * 4); for (let i = 0; i < many; i++) { e.v.setUint16(i * 4, this.hash(names.getUint32(i * 8)) & 0xffff); e.v.setUint16(i * 4 + 2, now.getUint16(i * 2)); }
    const t = part("STF1", 0x8f32a6a4, 128), o = this.block(held(0x10), 16), fed = o && this.block(o.getUint32(8), 0x60), row = o && this.block(o.getUint32(12), 12); if (fed) { t.data.set(new Uint8Array(fed.buffer)); const k = Math.min(16, row?.getUint32(8) || 0), list = k && this.block(row!.getUint32(0), k * 2); for (let i = 0; list && i < k; i++) t.v.setUint16(0x60 + i * 2, list.getUint16(i * 2)); }
    const w = part("SSWM", 0x12dc670e, 9), map = this.block(held(0x14) + 8, 9); if (map) w.data.set(new Uint8Array(map.buffer));
    const all = this.block(held(0xc), 0x1c), count = all ? all.getUint32(0x10) : 0, one = all && plan(all.getUint32(0x14)), star = all && plan(all.getUint32(0x18)), list = count && count < 500 && this.block(all!.getUint32(8), count * 4); if (one?.size !== 7 || star?.size !== 6 || !list) return null;
    const galaxies: { name: number; of: DataView; stars: DataView | null; n: number }[] = []; let size = 2 + one.bytes.length + star.bytes.length; for (let i = 0; i < count; i++) { const g = this.block(list.getUint32(i * 4), 16), k = g ? g.getUint32(12) : 99, stars = k && k < 20 ? this.block(g!.getUint32(8), k * 12) : null; if (!g || k > 20) return null; galaxies.push({ name: this.hash(g.getUint32(0)) & 0xffff, of: g, stars, n: stars ? k : 0 }); size += 7 + (stars ? k : 0) * 6; }
    const g = part("GALA", 0x20, size); g.v.setUint16(0, count); g.data.set(one.bytes, 2); g.data.set(star.bytes, 2 + one.bytes.length); let at = 2 + one.bytes.length + star.bytes.length;
    for (const x of galaxies) { g.v.setUint16(at, x.name); g.v.setUint16(at + 2, 7 + x.n * 6); for (let k = 0; k < 3; k++) g.v.setUint8(at + 4 + k, x.of.getUint8(4 + k)); at += 7; for (let k = 0; k < x.n; k++, at += 6) { g.v.setUint8(at, x.stars!.getUint8(k * 12)); g.v.setUint32(at + 1, x.stars!.getUint32(k * 12 + 4)); g.v.setUint8(at + 5, x.stars!.getUint8(k * 12 + 8)); } }
    return { save: writeSave([p, f, t, e, g, w]), luigi: !!(play.getUint8(16) & 1) };
  }
  /** The number the game makes of a name. */
  private hash(at: number) { let h = this.hashes.get(at); if (h !== undefined) return h; const b = new Uint8Array(96); h = 0; if (this.memory.read(at, b)) for (const c of b) { if (!c) break; h = (Math.imul(h, 31) + ((c << 24) >> 24)) >>> 0; } this.hashes.set(at, h); return h; }
}

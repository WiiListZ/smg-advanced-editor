// Recorded players. A .gst is what is seen of a player, frame by frame: place, turn, animation (Ghost Luigi,
// the Jibberjays that race, the Cosmic Mario of the first game). A .pad is what the player's hands did: the
// controller of every frame and the save data they began with (Cosmic Spirits and Tip Network screens).
const te = (s) => { const b = []; for (const c of s) b.push(c.charCodeAt(0) & 255); return b; };

// ---- .gst -----------------------------------------------------------------------------------------------
// A packet: number of the frame (one byte), its size, and a flag for each thing that changed since the last one.
const NEAR = 1, TURN = [2, 4, 8], NAME = 0x10, FRAME = 0x20, TRACK = 0x40, SCALE = 0x400, SPEED = 0x800, RATE = 0x1000, HASH = 0x2000, FAR = 0x4000;
const s8 = (v) => Math.max(-128, Math.min(127, Math.trunc(v)));
/** The turn as the file has it: 128 is half a turn. */
const turn8 = (degrees) => { const t = ((degrees + 180) % 360 + 360) % 360 - 180; return s8(t / 180 * 128); };

/** Every frame of a recording: { pos, rot (degrees), scale, name | hash, frame, rate, tracks }, with what did not change carried on.
    game: 1 or 2, as the two games keep the speed of the animation in different places. */
export function readGst(data, game = 2) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), out = []; let p = 0, was = { pos: [0, 0, 0], rot: [0, 0, 0], scale: [1, 1, 1], name: '', hash: 0, frame: 0, rate: 1, tracks: [1, 0, 0, 0] };
  while (p + 4 <= data.length) {
    const size = data[p + 1], flags = v.getUint16(p + 2); if (size < 4 || p + size > data.length || (out.length && data[p] !== ((data[0] + out.length) & 255))) break;
    const now = { ...was, pos: [...was.pos], rot: [...was.rot], scale: [...was.scale], tracks: [...was.tracks] }; let q = p + 4;
    if (flags & FAR && !(flags & NEAR)) { now.pos = [0, 4, 8].map((o) => v.getFloat32(q + o)); q += 12; } else if (flags & NEAR) { now.pos = [0, 2, 4].map((o) => v.getInt16(q + o) * 4); q += 6; }
    if (flags & SPEED) q += 3;
    if (flags & SCALE) { now.scale = [0, 1, 2].map((o) => v.getInt8(q + o) / 8); q += 3; }
    TURN.forEach((f, i) => { if (flags & f) now.rot[i] = v.getInt8(q++) / 128 * 180; });
    if (flags & NAME) { let s = ''; while (data[q]) s += String.fromCharCode(data[q++]); q++; now.name = s; now.hash = 0; }
    if (flags & HASH) { now.hash = v.getUint32(q); now.name = ''; q += 4; }
    if (flags & FRAME) { now.frame = v.getInt16(q) / 32; q += 2; }
    if (game === 2 && flags & RATE) now.rate = v.getInt8(q++) / 8;
    for (let i = 0; i < 4; i++) if (flags & TRACK << i) { const b = v.getInt8(q++); now.tracks[i] = b === -128 ? 1 : b / 128; }
    if (game === 1 && flags & RATE) now.rate = v.getInt8(q++) / 8;
    now.begins = !!(flags & (NAME | HASH)); out.push(now); was = now; p += size;
  }
  return out;
}

/** A recording from frames like those of readGst. An animation is written when it changes, or when it `begins` again. */
export function writeGst(frames, game = 2) {
  const out = []; let was = null;
  frames.forEach((f, n) => {
    const at = f.pos.map((x) => Math.trunc(x / 4)), far = at.some((x) => x < -32768 || x > 32767), now = { at, far, pos: f.pos, rot: f.rot.map(turn8), scale: f.scale.map((x) => s8(x * 8)), anim: f.hash ? `#${f.hash}` : f.name, frame: Math.max(-32768, Math.min(32767, Math.trunc(f.frame * 32))), rate: s8(f.rate * 8), tracks: f.tracks.map((x) => (x >= 1 ? -128 : s8(x * 128))) };
    const body = [], b = new DataView(new ArrayBuffer(4)), same = (k) => was && now[k].every((x, i) => x === was[k][i]); let flags = 0;
    if (far ? !same('pos') : !same('at') || was.far) { if (far) { flags |= FAR; for (const x of f.pos) { b.setFloat32(0, x); for (let i = 0; i < 4; i++) body.push(b.getUint8(i)); } } else { flags |= NEAR; for (const x of at) body.push((x >> 8) & 255, x & 255); } }
    if (!same('scale')) { flags |= SCALE; body.push(...now.scale.map((x) => x & 255)); }
    TURN.forEach((t, i) => { if (!was || now.rot[i] !== was.rot[i]) { flags |= t; body.push(now.rot[i] & 255); } });
    const fresh = !was || now.anim !== was.anim || f.begins; if (fresh && now.anim) { if (f.hash) { flags |= HASH; body.push(f.hash >>> 24, (f.hash >>> 16) & 255, (f.hash >>> 8) & 255, f.hash & 255); } else { flags |= NAME; body.push(...te(f.name), 0); } }
    // The game starts an animation from its first frame at full speed, so both are said again with it.
    if (fresh || now.frame !== was.frame) { flags |= FRAME; body.push((now.frame >> 8) & 255, now.frame & 255); }
    const rate = fresh ? now.rate !== 8 || !was || was.rate !== 8 : now.rate !== was.rate; if (rate && game === 2) { flags |= RATE; body.push(now.rate & 255); }
    for (let i = 0; i < 4; i++) if (!was || now.tracks[i] !== was.tracks[i]) { flags |= TRACK << i; body.push(now.tracks[i] & 255); }
    if (rate && game === 1) { flags |= RATE; body.push(now.rate & 255); }
    out.push(n & 255, body.length + 4, flags >> 8, flags & 255, ...body); was = now;
  });
  // The next packet must not go on with the count: that is how the game knows it is over.
  out.push((frames.length + 128) & 255, 0, 0, 0); while (out.length % 32) out.push(0); return new Uint8Array(out);
}

// ---- .pad -----------------------------------------------------------------------------------------------
/** Bytes that the game keeps of the controller each time it asks it; it does so about three times a frame. */
export const PAD_SIZE = 0xf0;
const MASK = 33;
/** One reading as the file has it: a bit for every byte that is not as in the last one, then those bytes. */
export function packReading(was, now) { const mask = new Uint8Array(MASK), body = []; for (let i = 0; i < PAD_SIZE; i++) if (now[i] !== was[i]) { mask[i >> 3] |= 1 << (i & 7); body.push(now[i]); } const out = new Uint8Array(MASK + body.length); out.set(mask); out.set(body, MASK); return out; }

/** { head, save, frames }: the save data, and the readings of every frame, packed as they are in the file. The head has the day of the recording, which the game does not read. */
export function readPad(data) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength); if (data.length < 72 || v.getUint32(0) !== 64) throw new Error('This is not a recording of the controller (.pad).');
  const size = v.getUint32(64), save = data.slice(68, 68 + size), frames = []; let p = 68 + size, n = 0; if (p > data.length) throw new Error('The recording is cut off.');
  while (p + 4 <= data.length) { const head = v.getUint32(p), length = (head >>> 8) & 0xffff; if ((head & 255) !== (n & 255) || p + 4 + length > data.length) break; if (!(n & 1)) frames.push({ count: head >>> 24, data: data.slice(p + 4, p + 4 + length) }); p += 4 + length; n++; }
  return { head: data.slice(0, 64), save, frames };
}
export function writePad({ head, save, frames }) {
  let size = 68 + save.length + 4; for (const f of frames) size += 8 + f.data.length; const out = new Uint8Array(Math.ceil(size / 32) * 32), v = new DataView(out.buffer); if (head) out.set(head); v.setUint32(0, 64); v.setUint32(64, save.length); out.set(save, 68); let p = 68 + save.length, n = 0;
  // After every frame of the first player comes one of the second, who does nothing.
  for (const f of frames) { v.setUint32(p, ((f.count << 24) | (f.data.length << 8) | (n++ & 255)) >>> 0); out.set(f.data, p + 4); p += 4 + f.data.length; v.setUint32(p, n++ & 255); p += 4; }
  v.setUint32(p, (n + 128) & 255); return out;
}
/** The readings of the controller, one by one and whole: the buttons are in the first four bytes. */
export function* readings(frames) { const now = new Uint8Array(PAD_SIZE); let n = 0; for (const f of frames) { let p = 0; for (let k = 0; k < f.count; k++) { const m = p; p += MASK; for (let i = 0; i < PAD_SIZE; i++) if (f.data[m + (i >> 3)] >> (i & 7) & 1) now[i] = f.data[p++]; yield { frame: n, last: k === f.count - 1, now }; } n++; } }

// ---- Save data ------------------------------------------------------------------------------------------
/** The parts of a player's save data: { name, mark, data } with the bytes of each. */
export function readSave(data) { const v = new DataView(data.buffer, data.byteOffset, data.byteLength), out = []; let p = 4; for (let i = 0; i < data[1]; i++) { const size = v.getUint32(p + 8); if (size < 12 || p + size > data.length) throw new Error('Damaged save data'); out.push({ name: String.fromCharCode(...data.subarray(p, p + 4)), mark: v.getUint32(p + 4), data: data.slice(p + 12, p + size) }); p += size; } return out; }
export function writeSave(parts) { const out = new Uint8Array(4 + parts.reduce((n, p) => n + 12 + p.data.length, 0)), v = new DataView(out.buffer); out[0] = 2; out[1] = parts.length; let p = 4; for (const x of parts) { out.set(te(x.name), p); v.setUint32(p + 4, x.mark); v.setUint32(p + 8, 12 + x.data.length); out.set(x.data, p + 12); p += 12 + x.data.length; } return out; }

// ---- Names of the files ---------------------------------------------------------------------------------
/** What a file in the archive <Galaxy>Ghost.arc is for: { kind, number }, or null. */
export function ghostFile(path) { const name = String(path).split('/').pop(), m = /^GhostAttackGhostData(\d+)\.gst$/i.exec(name) || null; if (m) return { kind: 'luigi', number: +m[1] }; const r = /^PichanRacerRaceData(\d+)\.gst$/i.exec(name); if (r) return { kind: 'jibberjay', number: +r[1] }; const d = /^Dreamer(\d+)\.pad$/i.exec(name); return d ? { kind: 'tips', number: +d[1] } : null; }
export const ghostPath = (kind, number) => (kind === 'luigi' ? `gst/GhostAttackGhostData${String(number).padStart(2, '0')}.gst` : kind === 'jibberjay' ? `gst/PichanRacerRaceData${String(number).padStart(3, '0')}.gst` : `pad/Dreamer${number}.pad`);

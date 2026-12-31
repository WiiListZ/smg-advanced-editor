// The sound table of the game (AudioRes/SMR.szs): the recordings of the sound effects and the
// instruments (kept in AudioRes/Waves/*.aw), the banks that turn a note into a recording, and the
// names of the effects with the notes they play. Names lead to recordings, so a recording can be
// shown as "Mario voice: jump" instead of a number.
import { yaz0Decompress, isYaz0 } from './yaz0.js';
import { decodeADPCM, encodeADPCM } from './ast.js';

const SIZES = { 'bst ': 2, bstn: 2, 'bsc ': 2, 'ws  ': 3, 'bnk ': 2, bfca: 1 };
class Reader {
  constructor(d) { this.d = d; this.v = new DataView(d.buffer, d.byteOffset, d.byteLength); }
  u8(o) { return this.d[o]; } u16(o) { return this.v.getUint16(o); } s16(o) { return this.v.getInt16(o); } u24(o) { return (this.d[o] << 16) | (this.d[o + 1] << 8) | this.d[o + 2]; } u32(o) { return this.v.getUint32(o); } f32(o) { return this.v.getFloat32(o); }
  tag(o) { return String.fromCharCode(...this.d.subarray(o, o + 4)); } text(o) { let s = ''; while (this.d[o]) s += String.fromCharCode(this.d[o++]); return s; }
}
/** The table without its compression. */
export const openTable = (data) => (isYaz0(data) ? yaz0Decompress(data) : data);
/** { files: [{ name, group, waves }], groups, banks, effects: [{ name, category, waves }] } — wave.at is where its values are in the table. */
export function parseSounds(data) {
  const d = openTable(data), r = new Reader(d), parts = {}; if (r.tag(0) !== 'AA_<') throw new Error('The sound table of the game was not found');
  for (let o = 4; o < d.length && r.tag(o) !== '>_AA';) { const t = r.tag(o), n = SIZES[t]; if (n === undefined) throw new Error('The sound table has a part this editor does not know'); (parts[t] ??= []).push(o + 4); o += 4 + n * 4; }
  const files = [], groups = new Map();
  for (const p of parts['ws  '] || []) {
    const b = r.u32(p + 4), group = r.u32(b + 8), info = b + r.u32(b + 16), scenes = b + r.u32(b + 20), byId = new Map(); groups.set(group, byId);
    for (let i = 0; i < r.u32(info + 4); i++) {
      const a = b + r.u32(info + 8 + i * 4), scene = b + r.u32(scenes + 12 + i * 4), ids = b + r.u32(scene + 12), file = { name: r.text(a), group, waves: [] };
      for (let k = 0; k < r.u32(a + 0x70); k++) {
        const at = b + r.u32(a + 0x74 + k * 4), id = r.u16(b + r.u32(ids + 8 + k * 4) + 2);
        const w = { id, group, file, index: k, at, format: r.u8(at + 1), key: r.u8(at + 2), rate: r.f32(at + 4), offset: r.u32(at + 8), size: r.u32(at + 12), loop: r.u32(at + 16) !== 0, loopStart: r.u32(at + 20), loopEnd: r.u32(at + 24), samples: r.u32(at + 28), marks: [r.s16(at + 32), r.s16(at + 34)], names: [] };
        file.waves.push(w); if (!byId.has(id)) byId.set(id, w);
      }
      files.push(file);
    }
  }
  const banks = new Map(); for (const p of parts['bnk '] || []) { const b = r.u32(p + 4); banks.set(r.u32(b + 8), readBank(r, b)); }
  return { files, groups, banks, effects: parts.bstn ? readEffects(r, r.u32(parts['bst '][0]), r.u32(parts.bstn[0]), r.u32(parts['bsc '][0]), banks, groups) : [] };
}
// Programs of a bank: each is a list of { low, high, waves: [[group, id, volume, pitch]] } by note.
function readBank(r, b) {
  const end = b + r.u32(b + 4); let l = b + 0x20; while (l < end && r.tag(l) !== 'LIST') l = (l + 8 + r.u32(l + 4) + 3) & ~3; const out = []; if (l >= end) return out;
  // How long an instrument sounds after its note ends, in seconds: the first envelope of its list says it.
  const chunk = (name) => { for (let o = b + 0x20; o < end; o = (o + 8 + r.u32(o + 4) + 3) & ~3) if (r.tag(o) === name) return o + 8; return 0; }, osc = chunk('OSCT'), env = chunk('ENVT');
  const release = (p) => { if (!osc || !env || !r.u32(p + 4)) return 0.2; const o = osc + 4 + r.u32(p + 8) * 0x1c; if (r.tag(o) !== 'Osci') return 0.2; const rate = r.f32(o + 8) || 1; let t = 0; for (let q = env + r.u32(o + 16), k = 0; k < 8 && r.s16(q) < 13; k++, q += 6) t += r.s16(q + 2); return Math.max(0.02, Math.min(8, t / 600 / rate)); };
  const levels = (q, list) => { const n = r.u32(q); q += 4; for (let i = 0; i < n; i++, q += 16) list.push([r.u16(q + 4), r.u16(q + 6), r.f32(q + 8), r.f32(q + 12)]); return q; };
  for (let i = 0; i < r.u32(l + 8); i++) {
    const e = r.u32(l + 12 + i * 4); if (!e) continue; const p = b + e, notes = [];
    if (r.tag(p) === 'Inst') { let q = p + 4; q += 4 + r.u32(q) * 4; q += 4 + r.u32(q) * 4; const n = r.u32(q); q += 4; for (let k = 0, low = 0; k < n; k++) { const high = r.u8(q), waves = []; q = levels(q + 4, waves); notes.push({ low, high, waves }); low = high + 1; } notes.release = release(p); }
    else if (r.tag(p) === 'Perc') { const n = r.u32(p + 4); for (let k = 0; k < n; k++) { const m = r.u32(p + 8 + k * 4); if (!m) continue; const at = b + m, waves = []; let q = at + 16; q += 4 + r.u32(q) * 4; levels(q, waves); notes.push({ low: k, high: k, drum: true, waves }); } }
    out[i] = notes;
  }
  return out;
}
const CATEGORIES = ['Menus and signals', 'Mario’s voice', 'Mario’s moves', 'Voices of bosses', 'Bosses', 'Objects', 'Surroundings', 'Cutscenes', 'Voices of enemies', 'Enemies', 'Voices of friends', 'Friends', 'Notes of the music game', 'HOME menu'];
// Follows an effect's little program up to the notes it plays. track: which of its parts plays the note; any: one of several, by chance.
function notesOf(r, base, start) {
  const out = [], seen = new Set(), queue = [start]; let track = 0;
  while (queue.length && seen.size < 40) {
    let o = queue.shift(); if (seen.has(o)) continue; seen.add(o); track++; let bank = null, program = 0, any = null, many = 1, steps = 0;
    for (; steps < 200 && o < r.d.length; steps++) {
      const c = r.u8(o);
      if (c === 0xff) break;
      if (c === 0xc1) { queue.push(base + r.u24(o + 2)); o += 5; } else if (c === 0xc3) o += 4; else if (c === 0xc7) break; else if (c === 0xf0) { o++; while (r.u8(o) & 0x80) o++; o++; }
      else if (c === 0xe1) { bank = r.u8(o + 1); program = r.u8(o + 2); o += 3; out.push({ bank, program, key: null, track, any: true }); }
      else if (c === 0xda) { if (r.u8(o + 1) === 8) many = r.u16(o + 3); if (r.u8(o + 1) === 1) any = r.u16(o + 3); o += 5; }
      else if (c === 0x93 && r.u8(o + 2) === 0xb3) { if (bank !== null && any !== null) for (let k = 0; k < Math.max(1, Math.min(32, many)); k++) out.push({ bank, program, key: any + k, track, any: true }); break; }
      else if (c < 0x80) { if (bank !== null) out.push({ bank, program, key: c, track, any: false }); const flag = r.u8(o + 1); o += 3; if (!(flag & 7)) { while (r.u8(o) & 0x80) o++; o++; } }
      else if (c === 0xb9) o += 3; else if (c === 0x91) o += 2; else break;
    }
  }
  // A program whose note is not known counts as a whole; one with known notes only for those.
  return out.filter((n) => n.key !== null || !out.some((m) => m !== n && m.bank === n.bank && m.program === n.program && m.key !== null));
}
function readEffects(r, bst, bstn, bsc, banks, groups) {
  const out = [], sound = bst + r.u32(bst + r.u32(bst + 12) + 4), names = bstn + r.u32(bstn + r.u32(bstn + 12) + 4);
  for (let g = 0; g < r.u32(sound); g++) {
    const G = bst + r.u32(sound + 4 + g * 4), N = bstn + r.u32(names + 8 + g * 4), S = bsc + r.u32(bsc + 8 + g * 4), count = Math.min(r.u32(G), r.u32(S));
    for (let i = 0; i < count; i++) {
      const effect = { name: r.text(bstn + r.u32(N + 8 + i * 4)), id: (g << 16) | i, category: CATEGORIES[g] || r.text(bstn + r.u32(N + 4)), at: bst + (r.u32(G + 8 + i * 4) & 0xffffff), waves: [], plays: [] }; effect.volume = r.u8(effect.at + 1); out.push(effect);
      for (const n of notesOf(r, bsc, bsc + r.u32(S + 4 + i * 4))) for (const z of banks.get(n.bank)?.[n.program] || []) if (n.key === null || (n.key >= z.low && n.key <= z.high)) z.waves.forEach(([gr, id, volume, pitch], k) => { const w = groups.get(gr)?.get(id); if (!w) return; if (!effect.waves.includes(w)) effect.waves.push(w); if (k === z.waves.length - 1) effect.plays.push({ wave: w, track: n.track, any: n.any, volume, speed: pitch * (z.drum || n.key === null ? 1 : 2 ** ((n.key - w.key) / 12)) }); });
      if (effect.waves.length <= 40) for (const w of effect.waves) w.names.push(effect); 
    }
  }
  return out;
}
/** The samples of a recording: { pcm, rate, loop }. */
export function decodeWave(aw, w) {
  const d = aw.subarray(w.offset, w.offset + w.size), pcm = new Int16Array(w.samples), v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (w.format === 0) decodeADPCM(d, 0, d.length, pcm, 0, [0, 0]); else if (w.format === 3) for (let i = 0; i < pcm.length && i * 2 + 2 <= d.length; i++) pcm[i] = v.getInt16(i * 2); else if (w.format === 2) for (let i = 0; i < pcm.length && i < d.length; i++) pcm[i] = v.getInt8(i) << 8; else throw new Error('This recording is packed in a way the editor cannot read');
  return { pcm: [pcm], rate: w.rate, loop: w.loop ? [w.loopStart, w.loopEnd] : null };
}
/** A new recording in place of one: returns the new { table, aw }. Recordings after it move; the table follows. */
export function replaceWave(table, aw, file, w, { pcm, rate, loop }) {
  const block = loop ? loop[0] - (loop[0] % 16) : 0, data = new Uint8Array(Math.ceil(pcm.length / 16) * 9), state = [0, 0], marks = [0, 0];
  if (block) { encodeADPCM(pcm, 0, block, state, data, 0); marks[0] = state[0]; marks[1] = state[1]; } encodeADPCM(pcm, block, pcm.length - block, state, data, (block / 16) * 9);
  return placeWave(table, aw, file, w, data, { format: 0, rate, loop, samples: pcm.length, marks });
}
/** The recording as it was, bit by bit. old: what parseSounds says of it in the first table; oldAw: the first file. */
export const restoreWave = (table, aw, file, w, old, oldAw) => placeWave(table, aw, file, w, oldAw.slice(old.offset, old.offset + old.size), { format: old.format, rate: old.rate, loop: old.loop ? [old.loopStart, old.loopEnd] : null, samples: old.samples, marks: old.marks });
/** Another part of a recording that repeats, or none: the recording itself stays as it is. pcm: its samples. Returns the new table. */
export function setWaveLoop(table, file, w, loop, pcm) {
  const d = openTable(table).slice(), v = new DataView(d.buffer);
  for (const x of file.waves) if (x.offset === w.offset && x.size === w.size && x.loop === w.loop && x.loopStart === w.loopStart && x.loopEnd === w.loopEnd) writeLoop(v, x.at, loop, x.samples, loop ? before(pcm, loop[0]) : x.marks);
  return d;
}
// Packed samples come in blocks of 16, each one counted from the two samples before it: the table keeps those before the block where the repeat begins.
const before = (pcm, start) => { const block = start - (start % 16); return [pcm[block - 1] || 0, pcm[block - 2] || 0]; };
function writeLoop(v, at, loop, samples, marks) { v.setUint32(at + 16, loop ? 0xffffffff : 0); v.setUint32(at + 20, loop ? loop[0] : 0); v.setUint32(at + 24, loop ? loop[1] : samples); v.setInt16(at + 32, marks[0]); v.setInt16(at + 34, marks[1]); }
function placeWave(table, aw, file, w, data, { format, rate, loop, samples, marks }) {
  const d = openTable(table).slice(), v = new DataView(d.buffer), old = w.size, gap = (n) => (n + 31) & ~31, room = Math.min(...file.waves.map((x) => x.offset).filter((o) => o > w.offset), aw.length) - w.offset, size = gap(data.length), out = new Uint8Array(aw.length - room + size);
  out.set(aw.subarray(0, w.offset)); out.set(data, w.offset); out.set(aw.subarray(w.offset + room), w.offset + size);
  for (const x of file.waves) {
    if (x.offset > w.offset) { v.setUint32(x.at + 8, x.offset + size - room); continue; } if (x.offset !== w.offset || x.size !== old) continue;
    d[x.at + 1] = format; v.setFloat32(x.at + 4, rate); v.setUint32(x.at + 12, data.length); v.setUint32(x.at + 28, samples); writeLoop(v, x.at, loop, samples, marks);
  }
  return { table: d, aw: out };
}
const WORDS = { SY: '', PV: '', PM: '', BV: '', BM: '', OJ: '', AT: '', DM: '', EV: '', EM: '', SV: '', SM: '', RS: '', LV: '' };
/** "SE_PV_JUMP_S" → "Jump S". */
export const effectTitle = (name) => { const s = name.replace(/^(SE|HOMESE|CS)_/, '').split('_').filter((w, i) => !(i < 2 && w in WORDS)).join(' ').toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : name; };

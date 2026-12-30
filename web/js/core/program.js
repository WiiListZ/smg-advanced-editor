// The program of the game (sys/main.dol) as numbers, for the small changes the editor makes to it. Places are looked
// for by the shape of the code around them, so it does not matter which region the game is from. A change is a list of
// lines like those of a Riivolution file: where, what, and what was there before.
export const ANY = -1, words = (text) => text.trim().split(/\s+/).map((w) => (w === '*' ? ANY : parseInt(w, 16)));
export const hex = (n) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

export function openProgram(dol) {
  if (!dol || dol.length < 0x100) return null; const v = new DataView(dol.buffer, dol.byteOffset, dol.byteLength), sections = [];
  for (let i = 0; i < 18; i++) { const size = v.getUint32(0x90 + i * 4), off = v.getUint32(i * 4); if (size && off + size <= dol.length) sections.push({ off, at: v.getUint32(0x48 + i * 4), size, code: i < 7 }); }
  const offset = (a) => { for (const s of sections) if (a >= s.at && a + 4 <= s.at + s.size) return s.off + a - s.at; return -1; }, word = (a) => { const o = offset(a); return o < 0 ? 0 : v.getUint32(o); };
  const find = (shape) => { const out = []; for (const s of sections) if (s.code) for (let o = 0; o + shape.length * 4 <= s.size; o += 4) { if (v.getUint32(s.off + o) !== shape[0]) continue; let i = 1; while (i < shape.length && (shape[i] === ANY || shape[i] === v.getUint32(s.off + o + i * 4))) i++; if (i === shape.length) out.push(s.at + o); } return out; };
  /** The function a call goes to; 0 when there is no call. */
  const called = (a) => { const w = word(a); return w >>> 26 === 18 && w & 1 ? (a + (((w & 0x3fffffc) << 6) >> 6)) >>> 0 : 0; };
  /** Where a text (plain letters) stands, whole. */
  const texts = (t) => { const want = [...t].map((c) => c.charCodeAt(0)), out = []; for (const s of sections) for (let o = dol.indexOf(want[0], s.off); o >= 0 && o + want.length < s.off + s.size; o = dol.indexOf(want[0], o + 1)) { let i = 1; while (i < want.length && dol[o + i] === want[i]) i++; if (i === want.length && !dol[o + i] && (o === s.off || !dol[o - 1])) out.push(s.at + o - s.off); } return out; };
  const text = (a) => { let o = offset(a), t = ''; if (o < 0) return ''; while (dol[o] && t.length < 256) t += String.fromCharCode(dol[o++]); return t; };
  /** Every place where a number stands: in the data, or as a call when it is a function. */
  const holds = (n) => { const out = []; for (const s of sections) if (!s.code) for (let o = 0; o + 4 <= s.size; o += 4) if (v.getUint32(s.off + o) === n) out.push(s.at + o); return out; }, calls = (f) => { const out = []; for (const s of sections) if (s.code) for (let a = s.at; a + 4 <= s.at + s.size; a += 4) if (called(a) === f) out.push(a); return out; };
  return { sections, offset, word, find, called, texts, text, holds, calls };
}
/** Is a place entered from anywhere, or is its address kept somewhere? */
export function used(p, at) { for (const s of p.sections) for (let a = s.at; a + 4 <= s.at + s.size; a += 4) { const w = p.word(a); if (s.code ? w >>> 26 === 18 && (a + (((w & 0x3fffffc) << 6) >> 6)) >>> 0 === at : w === at) return true; } return false; }
export const bl = (from, to) => (0x48000001 | ((to - from) & 0x3fffffc)) >>> 0, jump = (from, to) => (0x48000000 | ((to - from) & 0x3fffffc)) >>> 0;
/** The two instructions that put an address into register r. */
export const address = (r, a) => [(0x3c000000 | (r << 21) | (((a + 0x8000) >>> 16) & 0xffff)) >>> 0, (0x38000000 | (r << 21) | (r << 16) | (a & 0xffff)) >>> 0];

// ARCOpen of the system's library: neither game uses it (they open archives with code of their own), so there is room in
// it. The changes for cutscenes and for movies share it: the first 256 bytes are for the one, the rest for the other.
export const ROOM = words('9421ff60 7c0802a6 900100a4 396100a0 * 83830004 7c7a1b78 7c9b2378 7cbd2b78 * 2c030000 *');
export const ROOMS = { scene: [0, 256], movie: [256, 420] };
export const roomOf = (p) => { const room = p.find(ROOM); return room.length === 1 && !used(p, room[0]) ? room[0] : 0; };

/** Writes ([{ at, words }]) as lines of a Riivolution file. */
export const linesOf = (p, writes) => writes.map((w) => `<memory offset="0x${hex(w.at)}" value="${w.words.map(hex).join('')}" original="${w.words.map((_, i) => hex(p.word(w.at + i * 4))).join('')}" />`).join('\n');
const BYTES = /offset="(0x[\dA-F]+)" value="([\dA-F]+)"/gi;
/** Where lines write: [{ at, size }]. */
export const placesOf = (lines) => [...String(lines || '').matchAll(BYTES)].map((m) => ({ at: Number(m[1]), size: m[2].length / 2 }));
/** Memory patches without those that write into these places. */
export const withoutPlaces = (patches, places) => String(patches || '').split('\n').filter((l) => !placesOf(l).some((a) => places.some((m) => a.at < m.at + m.size && m.at < a.at + a.size))).join('\n').trim();
/** The memory patches that write into these places. */
export const inPlaces = (patches, places) => String(patches || '').split('\n').filter((l) => placesOf(l).some((a) => places.some((m) => a.at < m.at + m.size && m.at < a.at + a.size))).join('\n').trim();
/** Writes lines like these into a program; back: puts back what was there. Null when it does not have what they expect. */
export function writeLines(dol, lines, back = false) {
  const p = openProgram(dol), out = Uint8Array.from(dol), v = new DataView(out.buffer); if (!p) return null;
  for (const m of String(lines).matchAll(/offset="0x([\dA-F]+)" value="([\dA-F]+)" original="([\dA-F]+)"/gi)) { const [from, to] = back ? [m[2], m[3]] : [m[3], m[2]]; for (let i = 0; i < to.length; i += 8) { const at = parseInt(m[1], 16) + i / 2, o = p.offset(at); if (o < 0 || hex(p.word(at)) !== from.slice(i, i + 8).toUpperCase()) return null; v.setUint32(o, parseInt(to.slice(i, i + 8), 16)); } }
  return out;
}
/** The program as it is while the game runs with these memory patches: those that write into it, whatever was there. */
export function patched(dol, patches) {
  const p = openProgram(dol), all = [...String(patches || '').matchAll(BYTES)]; if (!p || !all.length) return dol; const out = Uint8Array.from(dol);
  for (const m of all) for (let i = 0; i < m[2].length; i += 2) { const a = Number(m[1]) + i / 2, s = p.sections.find((s) => a >= s.at && a < s.at + s.size); if (s) out[s.off + a - s.at] = parseInt(m[2].slice(i, i + 2), 16); }
  return out;
}
/** Puts back what the original has in these places. */
export function restored(now, original, places) { const p = openProgram(original), out = Uint8Array.from(now); if (!p || now.length !== original.length) return null; for (const { at, size } of places) { const s = p.sections.find((s) => at >= s.at && at + size <= s.at + s.size); if (!s) return null; const o = s.off + at - s.at; out.set(original.subarray(o, o + size), o); } return out; }

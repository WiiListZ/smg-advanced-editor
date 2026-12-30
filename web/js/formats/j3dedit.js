// Changes to a model of the game that keep everything else as it is: textures (also of another size
// or format), colours, joints, hidden parts. Every function takes the file and returns a new one.
import { BinaryWriter } from './binary.js';
import { encodeGX, isIndexed, texturesSize } from './gx.js';
import { j3dSections, parseJ3D } from './j3d.js';
import { syncDisplayLists } from './mdl3.js';

const view = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength);
const section = (d, magic) => j3dSections(d).find((s) => s.magic === magic);
/** Puts another version of a section in the place of the old one. */
export function replaceSection(data, magic, bytes) {
  const s = section(data, magic); if (!s) throw new Error(`The model has no ${magic} section`);
  const out = new Uint8Array(data.length - s.size + bytes.length); out.set(data.subarray(0, s.at)); out.set(bytes, s.at); out.set(data.subarray(s.at + s.size), s.at + bytes.length);
  view(out).setUint32(8, out.length); return out;
}
const PAD = 'This is padding data to alignment.';
const pad = (w, n) => { for (let i = 0; w.pos % n; i++) w.u8(PAD.charCodeAt(i % PAD.length)); };
const finish = (data) => { syncDisplayLists(data); return data; };

/** Levels of detail a picture of this size can have, as many as the game's own textures do. */
export const levelsFor = (w, h) => Math.max(1, Math.min(8, Math.floor(Math.log2(Math.min(w, h))) - 1));

/**
 * New pixels, and optionally another size or format, for texture number `index`.
 * @param {{ rgba: Uint8Array, width: number, height: number, format?: number }} image
 */
export function setTexture(data, index, image) {
  const at = section(data, 'TEX1')?.at, model = parseJ3D(data), T = model.textures, t = T[index]; if (!t) throw new Error('Texture not found');
  const format = image.format ?? (isIndexed(t.format) ? 14 : t.format), levels = t.levels > 1 ? levelsFor(image.width, image.height) : 1;
  const encoded = encodeGX(image.rgba, image.width, image.height, format, levels);
  // Same size and format: the file keeps its layout.
  if (format === t.format && image.width === t.width && image.height === t.height && levels === t.levels) {
    if (T.filter((x) => x.dataAt === t.dataAt).length === 1) { const out = data.slice(); out.set(encoded, t.dataAt); return out; }
  }
  const v = view(data), w = new BinaryWriter(data.length + encoded.length + 64), blocks = new Map(), heads = 0x20;
  w.bytes(data.subarray(at, at + 0x20)); w.bytes(data.subarray(at + 0x20, at + 0x20 + T.length * 0x20));
  const put = (key, bytes) => { if (!blocks.has(key)) { pad(w, 32); blocks.set(key, w.pos); w.bytes(bytes); } return blocks.get(key); };
  const spot = T.map((x, i) => (i === index ? put('new', encoded) : put(`d${x.dataAt}`, data.subarray(x.dataAt, x.dataAt + texturesSize(x.width, x.height, x.format, x.levels)))));
  const pal = T.map((x, i) => (i !== index && isIndexed(x.format) ? put(`p${x.paletteAt}`, data.subarray(x.paletteAt, x.paletteAt + x.paletteCount * 2)) : -1));
  const names = at + v.getUint32(at + 0x10); let end = names; for (let i = 0; i < T.length; i++) { let e = names + v.getUint16(names + 4 + i * 4 + 2); while (data[e]) e++; end = Math.max(end, e + 1); }
  pad(w, 4); const namesAt = w.pos; w.bytes(data.subarray(names, end)); pad(w, 32);
  const out = w.toUint8Array(), o = view(out); o.setUint32(4, out.length); o.setUint32(0x10, namesAt);
  T.forEach((x, i) => { const h = heads + i * 32; o.setUint32(h + 28, spot[i] - h); if (pal[i] >= 0) o.setUint32(h + 12, pal[i] - h); });
  const h = heads + index * 32; out[h] = format; o.setUint16(h + 2, image.width); o.setUint16(h + 4, image.height); out[h + 8] = 0; out[h + 9] = 0; o.setUint16(h + 10, 0); o.setUint32(h + 12, 0);
  out[h + 24] = levels; out[h + 16] = levels > 1 ? 1 : 0; out[h + 20] = levels > 1 ? (t.minFilter >= 2 ? t.minFilter : 5) : Math.min(1, t.minFilter); o.setInt8(h + 23, Math.min(127, (levels - 1) * 8));
  return finish(replaceSection(data, 'TEX1', out));
}
/** How a texture repeats (0 stretched, 1 repeated, 2 mirrored) and whether it is smooth or blocky. */
export function setTextureOptions(data, index, { wrapS, wrapT, smooth }) {
  const t = parseJ3D(data).textures[index], out = data.slice(), h = t.headerAt;
  if (wrapS !== undefined) out[h + 6] = wrapS; if (wrapT !== undefined) out[h + 7] = wrapT;
  if (smooth !== undefined) { out[h + 21] = smooth ? 1 : 0; out[h + 20] = smooth ? (t.levels > 1 ? 5 : 1) : t.levels > 1 ? 2 : 0; }
  return finish(out);
}

// ---- Materials ---------------------------------------------------------------------------------
// Values live in tables that materials share: a value used by others gets an entry of its own.
const SLOT = { mat: { slot: 0x08, count: 2, table: 5, size: 4 }, konst: { slot: 0x94, count: 4, table: 18, size: 4 }, reg: { slot: 0xdc, count: 4, table: 17, size: 8 }, tex: { slot: 0x84, count: 8, table: 15, size: 2 }, texMtx: { slot: 0x48, count: 10, table: 13, size: 0x64 }, alpha: { slot: 0x146, count: 1, table: 24, size: 8 }, blend: { slot: 0x148, count: 1, table: 25, size: 4 } };
function setEntry(data, material, kind, n, bytes) {
  const { slot, count, table, size } = SLOT[kind], b = section(data, 'MAT3').at, v = view(data), P = (i) => v.getUint32(b + 12 + i * 4), mats = v.getUint16(b + 8);
  const entries = P(0), remap = P(1), rows = new Set(Array.from({ length: mats }, (_, i) => v.getUint16(b + remap + i * 2))), own = b + entries + v.getUint16(b + remap + material * 2) * 0x14c + slot + n * 2;
  const now = v.getUint16(own), uses = (index) => { let c = 0; for (const r of rows) for (let k = 0; k < count; k++) if (v.getUint16(b + entries + r * 0x14c + slot + k * 2) === index) c++; return c; };
  let used = -1; for (const r of rows) for (let k = 0; k < count; k++) { const x = v.getUint16(b + entries + r * 0x14c + slot + k * 2); if (x !== 0xffff) used = Math.max(used, x); }
  const out = data.slice(), same = (i) => bytes.every((x, k) => data[b + P(table) + i * size + k] === x);
  if (now !== 0xffff && uses(now) === 1) { out.set(bytes, b + P(table) + now * size); return out; }
  for (let i = 0; i <= used; i++) if (same(i)) { view(out).setUint16(own, i); return out; }
  if (!P(table)) { // no material has a value of this kind: the table is made at the end of the section
    const old = section(data, 'MAT3').size, w = new BinaryWriter(old + 64); w.bytes(out.subarray(b, b + old)); w.bytes(bytes); pad(w, 32);
    const s = w.toUint8Array(), o = view(s); o.setUint32(4, s.length); o.setUint32(12 + table * 4, old); o.setUint16(own - b, 0); return replaceSection(data, 'MAT3', s);
  }
  // A new entry behind the last one; everything after it in the section moves down.
  const where = P(table) + (used + 1) * size, old = section(data, 'MAT3').size, w = new BinaryWriter(old + size + 32), grow = Math.ceil(size / 4) * 4;
  const next = Math.min(old, ...Array.from({ length: 30 }, (_, i) => P(i)).filter((x) => x > P(table))), free = next - where >= size && data.subarray(b + where, b + next).every((x, k) => x === 'This is padding data to alignment.'.charCodeAt(k) || x === 0);
  if (free) { out.set(bytes, b + where); view(out).setUint16(own, used + 1); return out; }
  const cut = Math.min(next, Math.ceil(where / 4) * 4);
  w.bytes(out.subarray(b, b + where)); w.bytes(bytes); for (let i = 0; w.pos < cut + grow; i++) w.u8(PAD.charCodeAt(i)); w.bytes(out.subarray(b + cut, b + old));
  // The section ends on 32 bytes: its old filler is long enough or a little is added.
  pad(w, 32); const s = w.toUint8Array(), o = view(s); o.setUint32(4, s.length); for (let i = 0; i < 30; i++) if (P(i) >= cut) o.setUint32(12 + i * 4, P(i) + grow);
  o.setUint16(own - b, used + 1); return replaceSection(data, 'MAT3', s);
}
/** kind: mat (colour of the material), reg (colour 0-3 of its recipe) or konst (constant 0-3). rgba: 0…1. */
export function setColor(data, material, kind, n, rgba) {
  const b = new Uint8Array(SLOT[kind].size), v = view(b); rgba.forEach((x, i) => (kind === 'reg' ? v.setInt16(i * 2, Math.round(Math.max(-4, Math.min(4, x)) * 255)) : (b[i] = Math.round(Math.max(0, Math.min(1, x)) * 255))));
  return finish(setEntry(data, material, kind, n, [...b]));
}
/** Which texture a material uses in one of its slots. */
export function setMaterialTexture(data, material, slot, texture) { return finish(setEntry(data, material, 'tex', slot, [texture >> 8, texture & 255])); }

// ---- Joints and parts ----------------------------------------------------------------------------
/** rotation in radians. */
export function setJoint(data, index, { scale, rotation, translation }) {
  const b = section(data, 'JNT1').at, out = data.slice(), v = view(out), o = b + v.getUint32(b + 0xc) + v.getUint16(b + v.getUint32(b + 0x10) + index * 2) * 0x40;
  scale?.forEach((x, i) => v.setFloat32(o + 4 + i * 4, x)); translation?.forEach((x, i) => v.setFloat32(o + 24 + i * 4, x));
  rotation?.forEach((x, i) => { let a = Math.round(x * 0x8000 / Math.PI) % 0x10000; if (a > 0x7fff) a -= 0x10000; if (a < -0x8000) a += 0x10000; v.setInt16(o + 16 + i * 2, a); });
  return out;
}
const shapeAt = (d, v, shape) => { const b = section(d, 'SHP1').at; return b + v.getUint32(b + 12) + v.getUint16(b + v.getUint32(b + 16) + shape * 2) * 0x28; };
/** A part without groups is never drawn. `groups`: what it had, to show it again. */
export function setPartGroups(data, shape, groups) { const out = data.slice(), v = view(out); v.setUint16(shapeAt(out, v, shape) + 2, groups); return out; }
export function partGroups(data, shape) { const v = view(data); return v.getUint16(shapeAt(data, v, shape) + 2); }
/** Which sides are drawn: 0 both, 1 only the back, 2 only the front. */
export function setCull(data, material, cull) {
  const b = section(data, 'MAT3').at, v = view(data), P = (i) => v.getUint32(b + 12 + i * 4), at = b + P(0) + v.getUint16(b + P(1) + material * 2) * 0x14c + 1, next = Math.min(...Array.from({ length: 30 }, (_, i) => P(i)).filter((x) => x > P(4))), out = data.slice();
  for (let i = 0; P(4) + i * 4 + 4 <= next; i++) if (v.getUint32(b + P(4) + i * 4) === cull) { out[at] = i; return finish(out); }
  // The list has no such entry yet: a longer copy of it goes to the end of the section.
  const size = section(data, 'MAT3').size, n = (next - P(4)) >> 2, w = new BinaryWriter(size + 64); w.bytes(out.subarray(b, b + size)); w.bytes(data.subarray(b + P(4), b + P(4) + n * 4)); w.u32(cull); pad(w, 32);
  const s = w.toUint8Array(), o = view(s); o.setUint32(4, s.length); o.setUint32(12 + 16, size); s[at - b] = n; return finish(replaceSection(data, 'MAT3', s));
}

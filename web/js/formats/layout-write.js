// Writes the 2D layouts of the game: BRLYT (where the parts of a screen are), BRLAN (how they move)
// and TPL (their pictures). What is not understood is written back as it was read.
import { parseTPL } from './brlyt.js';
import { encodeGX, isIndexed, texturesSize } from './gx.js';

const align = (n, to = 4) => (n + to - 1) & -to;
const ascii = (out, at, s, size) => { for (let i = 0; i < size; i++) out[at + i] = i < s.length ? s.charCodeAt(i) : 0; };
const viewOf = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength);
const byte = (v) => Math.max(0, Math.min(255, Math.round(v))), short = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));
const join = (list) => { const out = new Uint8Array(list.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of list) { out.set(p, at); at += p.length; } return out; };
const section = (magic, size) => { const d = new Uint8Array(size); ascii(d, 0, magic, 4); viewOf(d).setUint32(4, size); return d; };
/** Head of the file and its sections. */
function whole(head, sections) { const d = join([head, ...sections]), v = viewOf(d); v.setUint32(8, d.length); v.setUint16(14, sections.length); return d; }

// ---- BRLYT ---------------------------------------------------------------------------------------
function nameSection(magic, names) {
  const table = names.length * 8, texts = names.reduce((n, s) => n + s.length + 1, 0), d = section(magic, align(12 + table + texts)), v = viewOf(d); v.setUint16(8, names.length); let at = table;
  names.forEach((s, i) => { v.setUint32(12 + i * 8, at); ascii(d, 12 + at, s, s.length); at += s.length + 1; }); return d;
}
/** The places of the pieces of a material that can be changed. */
function placesOf(flags) { const maps = 0x40, srts = maps + (flags & 15) * 4, gens = srts + ((flags >> 4) & 15) * 20, color = gens + ((flags >> 8) & 15) * 4 + ((flags >> 25) & 1 ? 4 : 0); return { maps, srts, color: (flags >> 27) & 1 ? color : 0 }; }
function materialBytes(m) {
  const d = m.raw.slice(), v = viewOf(d), at = placesOf(m.flags); ascii(d, 0, m.name, 20);
  [m.black, m.white, m.color2].forEach((c, k) => c.forEach((x, i) => v.setInt16(0x14 + k * 8 + i * 2, short(x)))); m.konst.forEach((c, k) => c.forEach((x, i) => { d[0x2c + k * 4 + i] = byte(x); }));
  m.textures.forEach((t, i) => { const o = at.maps + i * 4; v.setUint16(o, t.index); d[o + 2] = t.wrapS; d[o + 3] = t.wrapT; }); m.srts.forEach((s, i) => ['tx', 'ty', 'rot', 'sx', 'sy'].forEach((k, j) => v.setFloat32(at.srts + i * 20 + j * 4, s[k])));
  if (at.color) m.matColor.forEach((x, i) => { d[at.color + i] = byte(x); }); if (m.blend && (m.flags >> 24) & 1) { const o = d.length - 4; d[o] = m.blend.type; d[o + 1] = m.blend.src; d[o + 2] = m.blend.dst; d[o + 3] = m.blend.op; } return d;
}
function materialSection(list) {
  const parts = list.map(materialBytes), d = section('mat1', 12 + list.length * 4 + parts.reduce((n, p) => n + p.length, 0)), v = viewOf(d); v.setUint16(8, list.length); let at = 12 + list.length * 4;
  parts.forEach((p, i) => { v.setUint32(12 + i * 4, at); d.set(p, at); at += p.length; }); return d;
}
function quadInto(d, o, q) { const v = viewOf(d); q.colors.forEach((c, i) => c.forEach((x, k) => { d[o + i * 4 + k] = byte(x); })); v.setUint16(o + 16, q.material); d[o + 18] = q.uvs.length; q.uvs.forEach((set, i) => set.forEach((p, k) => { v.setFloat32(o + 20 + i * 32 + k * 8, p[0]); v.setFloat32(o + 24 + i * 32 + k * 8, p[1]); })); }
const textOf = (raw) => { const v = viewOf(raw), at = v.getUint32(0x58); let s = ''; for (let i = 0; i + 1 < v.getUint16(0x4e); i += 2) { const c = v.getUint16(at + i); if (!c) break; s += String.fromCharCode(c); } return s; };
function paneBytes(p) {
  let d = p.raw.slice(); const B = 0x4c;
  if (p.kind === 'txt' && textOf(d) !== p.text) { // the text has the end of the section
    const at = viewOf(d).getUint32(B + 12), bytes = (p.text.length + 1) * 2, room = Math.max(bytes, viewOf(d).getUint16(B)), n = new Uint8Array(align(at + bytes)); n.set(d.subarray(0, at)); d = n; const v = viewOf(d); v.setUint32(4, d.length); v.setUint16(B, room); v.setUint16(B + 2, bytes); for (let i = 0; i < p.text.length; i++) v.setUint16(at + i * 2, p.text.charCodeAt(i));
  }
  const v = viewOf(d); d[8] = (d[8] & ~3) | (p.visible ? 1 : 0) | (p.influencedAlpha ? 2 : 0); d[9] = p.origin; d[10] = byte(p.alpha); ascii(d, 12, p.name, 16);
  [...p.trans, ...p.rot, ...p.scale, ...p.size].forEach((x, i) => v.setFloat32(0x24 + i * 4, x));
  if (p.kind === 'pic') quadInto(d, B, p);
  else if (p.kind === 'txt') { v.setUint16(B + 4, p.material); v.setUint16(B + 6, p.font); d[B + 8] = p.textOrigin; d[B + 9] = p.textAlign; p.topColor.forEach((x, i) => { d[B + 16 + i] = byte(x); }); p.bottomColor.forEach((x, i) => { d[B + 20 + i] = byte(x); }); [...p.fontSize, p.charSpace, p.lineSpace].forEach((x, i) => v.setFloat32(B + 24 + i * 4, x)); }
  else if (p.kind === 'wnd') { [p.inflation.l, p.inflation.r, p.inflation.t, p.inflation.b].forEach((x, i) => v.setFloat32(B + i * 4, x)); quadInto(d, v.getUint32(B + 20), p.content); p.frames.forEach((f, i) => { const o = v.getUint32(v.getUint32(B + 24) + i * 4); v.setUint16(o, f.material); d[o + 2] = f.flip; }); }
  return d;
}
/** The file of a layout read with parseBRLYT, with what was changed in it. */
export function buildBRLYT(layout) {
  const out = [], put = { txl1: () => layout.textures.length && nameSection('txl1', layout.textures), fnl1: () => layout.fonts.length && nameSection('fnl1', layout.fonts), mat1: () => materialSection(layout.materials) };
  const names = new Set(layout.before.map((s) => s.magic)), first = [...layout.before]; if (layout.textures.length && !names.has('txl1')) first.splice(1, 0, { magic: 'txl1' });
  for (const s of first) { const d = s.magic === 'lyt1' ? s.raw.slice() : put[s.magic] ? put[s.magic]() : s.raw; if (!d) continue; if (s.magic === 'lyt1') { const v = viewOf(d); v.setFloat32(12, layout.width); v.setFloat32(16, layout.height); } out.push(d); }
  const go = (p) => { out.push(paneBytes(p), ...p.more); if (!p.children.length) return; out.push(section('pas1', 8)); p.children.forEach(go); out.push(section('pae1', 8)); }; go(layout.root);
  for (const s of layout.after) { if (s.magic !== 'grp1') { out.push(s.raw); continue; } const d = section('grp1', 28 + s.panes.length * 16); ascii(d, 8, s.name, 16); viewOf(d).setUint16(24, s.panes.length); s.panes.forEach((n, i) => ascii(d, 28 + i * 16, n, 16)); out.push(d); }
  return whole(layout.head, out);
}

// ---- BRLAN ---------------------------------------------------------------------------------------
/** The file of an animation read with parseBRLAN, with what was changed in it. */
export function buildBRLAN(anim) {
  const targetBytes = (t) => { const step = t.dataType !== 2, d = new Uint8Array(12 + t.keys.length * (step ? 8 : 12)), v = viewOf(d); d[0] = t.index; d[1] = t.target; d[2] = t.dataType; v.setUint16(4, t.keys.length); v.setUint32(8, 12); t.keys.forEach((k, i) => { const o = 12 + i * (step ? 8 : 12); v.setFloat32(o, k.frame); if (step) v.setUint16(o + 4, k.value); else { v.setFloat32(o + 4, k.value); v.setFloat32(o + 8, k.slope); } }); return d; };
  // Tracks of one kind are together, in the order they come.
  const entryBytes = (e) => {
    const kinds = []; for (const t of e.tags) { let k = kinds.find((x) => x.type === t.type); if (!k) kinds.push((k = { type: t.type, list: [] })); k.list.push(t); }
    const blocks = kinds.map(({ type, list }) => { const parts = list.map(targetBytes), head = new Uint8Array(8 + list.length * 4), v = viewOf(head); ascii(head, 0, type, 4); head[4] = list.length; let at = head.length; parts.forEach((p, i) => { v.setUint32(8 + i * 4, at); at += p.length; }); return join([head, ...parts]); });
    const head = new Uint8Array(24 + blocks.length * 4), v = viewOf(head); ascii(head, 0, e.name, 20); head[20] = blocks.length; head[21] = e.material ? 1 : 0; let at = head.length; blocks.forEach((b, i) => { v.setUint32(24 + i * 4, at); at += b.length; }); return join([head, ...blocks]);
  };
  const names = anim.textures, texts = names.reduce((n, s) => n + s.length + 1, 0), table = align(20 + names.length * 4 + texts), entries = anim.panes.map(entryBytes), d = section('pai1', table + entries.length * 4 + entries.reduce((n, e) => n + e.length, 0)), v = viewOf(d);
  v.setUint16(8, anim.frames); d[10] = anim.loop ? 1 : 0; v.setUint16(12, names.length); v.setUint16(14, entries.length); v.setUint32(16, table);
  let at = names.length * 4; names.forEach((s, i) => { v.setUint32(20 + i * 4, at); ascii(d, 20 + at, s, s.length); at += s.length + 1; });
  at = table + entries.length * 4; entries.forEach((e, i) => { v.setUint32(table + i * 4, at); d.set(e, at); at += e.length; });
  // The note beside the animation has its last frame too.
  const before = anim.before.map((raw) => { if (String.fromCharCode(...raw.subarray(0, 4)) !== 'pat1' || anim.wasFrames === undefined) return raw; const c = raw.slice(), w = viewOf(c); if (w.getInt16(22) >= 0) w.setInt16(22, Math.max(0, w.getInt16(22) + anim.frames - anim.wasFrames)); return c; });
  return whole(anim.head, [...before, d]);
}

// ---- Pictures ------------------------------------------------------------------------------------
/** A file with one picture. */
export function buildTPL(rgba, width, height, format) {
  const pixels = encodeGX(rgba, width, height, format, 1), d = new Uint8Array(64 + pixels.length), v = viewOf(d); v.setUint32(0, 0x0020af30); v.setUint32(4, 1); v.setUint32(8, 12); v.setUint32(12, 20); v.setUint16(20, height); v.setUint16(22, width); v.setUint32(24, format); v.setUint32(28, 64); v.setUint32(40, 1); v.setUint32(44, 1); d.set(pixels, 64); return d;
}
/** The same file with another picture in it, of any size and kind. */
export function setTPL(data, index, rgba, width, height, format) {
  const all = parseTPL(data), t = all[index]?.image; if (!t) throw new Error('There is no such picture in this file'); if (isIndexed(format)) throw new Error('Pictures with a palette cannot be made here');
  const room = texturesSize(t.width, t.height, t.format, 1), pixels = encodeGX(rgba, width, height, format, 1), v0 = viewOf(data), at = v0.getUint32(v0.getUint32(8) + index * 8);
  const last = all.every((x) => x.image.dataOffset <= t.dataOffset) && !all.some((x) => x.palette), own = pixels.length <= room && !(last && pixels.length < room), to = own || last ? t.dataOffset : align(data.length, 32);
  const d = new Uint8Array(own ? data.length : to + pixels.length); d.set(data.subarray(0, Math.min(data.length, own ? data.length : to))); d.set(pixels, to); const v = viewOf(d); v.setUint16(at, height); v.setUint16(at + 2, width); v.setUint32(at + 4, format); v.setUint32(at + 8, to); return d;
}
/** The same .bti with another picture in it, of any size and kind. */
export function setBTI(data, rgba, width, height, format) {
  if (isIndexed(format)) throw new Error('Pictures with a palette cannot be made here'); const pixels = encodeGX(rgba, width, height, format, 1), d = new Uint8Array(0x20 + pixels.length), v = viewOf(d); d.set(data.subarray(0, 0x20)); d[0] = format; v.setUint16(2, width); v.setUint16(4, height); d[8] = 0; v.setUint16(10, 0); v.setUint32(12, 0); d[0x18] = 1; v.setUint32(0x1c, 0x20); d.set(pixels, 0x20); return d;
}

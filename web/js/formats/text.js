// Game text. Super Mario Galaxy keeps every message in one BMG (with a table of message names beside
// it); Super Mario Galaxy 2 has one MSBT per stage. Both are UTF-16 with control codes, which are
// shown in the text as {hex} and written back byte for byte.
import { BinaryWriter } from './binary.js';

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (h) => (h.match(/../g) || []).map((x) => parseInt(x, 16));
const align = (n, a) => (n + a - 1) & ~(a - 1);
const magic = (d, o, n) => String.fromCharCode(...d.subarray(o, o + n));
export const plainText = (t) => t.replace(/\{[0-9a-f/]+\}/gi, ' ').replace(/\s+/g, ' ').trim();

export const isBMG = (d) => d?.length > 0x20 && magic(d, 0, 8) === 'MESGbmg1';
export function parseBMG(d) {
  if (!isBMG(d)) throw new Error('Not a BMG message file');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), sections = [];
  if (d[0x10] !== 2) throw new Error('Only UTF-16 BMG files are supported');
  for (let o = 0x20, i = 0; i < v.getUint32(12) && o + 8 <= d.length; i++) { const size = v.getUint32(o + 4); if (!size) break; sections.push({ magic: magic(d, o, 4), at: o, size, bytes: d.slice(o, o + size) }); o += size; }
  const inf = sections.find((s) => s.magic === 'INF1'), dat = sections.find((s) => s.magic === 'DAT1');
  if (!inf || !dat) throw new Error('BMG without messages');
  const count = v.getUint16(inf.at + 8), entry = v.getUint16(inf.at + 10), messages = [];
  for (let i = 0; i < count; i++) {
    const e = inf.at + 16 + i * entry;
    let p = dat.at + 8 + v.getUint32(e), text = '';
    for (;;) {
      if (p + 2 > d.length) break;
      const c = v.getUint16(p);
      if (!c) break;
      if (c === 0x1a) { const n = Math.max(4, d[p + 2]); text += `{${hex(d.subarray(p + 3, p + n))}}`; p += n; } else { text += String.fromCharCode(c); p += 2; }
    }
    messages.push({ text, attributes: d.slice(e + 4, e + entry) });
  }
  return { kind: 'bmg', header: d.slice(0, 0x20), sections, entry, messages };
}
export function buildBMG(b) {
  const dat = new BinaryWriter(0x10000), offsets = [];
  dat.u16(0);
  for (const m of b.messages) {
    if (!m.text) { offsets.push(0); continue; }
    offsets.push(dat.pos);
    for (const part of m.text.split(/(\{[0-9a-f]+\})/i)) {
      if (/^\{[0-9a-f]+\}$/i.test(part)) { const x = bytes(part.slice(1, -1)); dat.u16(0x1a); dat.u8(x.length + 3); dat.bytes(Uint8Array.from(x)); }
      else for (let i = 0; i < part.length; i++) dat.u16(part.charCodeAt(i));
    }
    dat.u16(0);
  }
  const body = dat.toUint8Array(), out = b.sections.map((s) => {
    if (s.magic === 'INF1') {
      const x = new Uint8Array(align(16 + b.messages.length * b.entry, 32)), v = new DataView(x.buffer);
      x.set(s.bytes.subarray(0, 16)); v.setUint32(4, x.length); v.setUint16(8, b.messages.length);
      b.messages.forEach((m, i) => { v.setUint32(16 + i * b.entry, offsets[i]); x.set(m.attributes, 20 + i * b.entry); });
      return x;
    }
    if (s.magic !== 'DAT1') return s.bytes;
    const x = new Uint8Array(align(8 + body.length, 32)); x.set(s.bytes.subarray(0, 4)); new DataView(x.buffer).setUint32(4, x.length); x.set(body, 8);
    return x;
  });
  const total = 0x20 + out.reduce((n, s) => n + s.length, 0), d = new Uint8Array(total);
  d.set(b.header); new DataView(d.buffer).setUint32(8, total);
  let at = 0x20; for (const s of out) { d.set(s, at); at += s.length; }
  return d;
}

export const isMSBT = (d) => d?.length > 0x20 && magic(d, 0, 8) === 'MsgStdBn';
export function parseMSBT(d) {
  if (!isMSBT(d)) throw new Error('Not an MSBT message file');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), sections = [], count = v.getUint16(0x0e);
  for (let i = 0, o = 0x20; i < count; i++) { const size = v.getUint32(o + 4); sections.push({ magic: magic(d, o, 4), at: o + 16, bytes: d.slice(o + 16, o + 16 + size), head: d.slice(o + 8, o + 16) }); o = align(o + 16 + size, 16); }
  const L = sections.find((s) => s.magic === 'LBL1'), T = sections.find((s) => s.magic === 'TXT2'), A = sections.find((s) => s.magic === 'ATR1'), messages = [];
  if (!T) throw new Error('MSBT without texts');
  const tv = new DataView(T.bytes.buffer), n = tv.getUint32(0);
  for (let i = 0; i < n; i++) {
    let p = tv.getUint32(4 + i * 4), text = '';
    const end = i + 1 < n ? tv.getUint32(8 + i * 4) : T.bytes.length;
    while (p + 2 <= end) {
      const c = tv.getUint16(p); p += 2;
      if (c === 0x0e) { const size = tv.getUint16(p + 4); text += `{${hex(T.bytes.subarray(p, p + 6 + size))}}`; p += 6 + size; }
      else if (c === 0x0f) { text += `{/${hex(T.bytes.subarray(p, p + 4))}}`; p += 4; }
      else if (c === 0) break; else text += String.fromCharCode(c);
    }
    messages.push({ name: '', text });
  }
  if (L) { const lv = new DataView(L.bytes.buffer), groups = lv.getUint32(0); for (let g = 0; g < groups; g++) { let p = lv.getUint32(8 + g * 8); for (let k = 0; k < lv.getUint32(4 + g * 8); k++) { const len = L.bytes[p++], name = magic(L.bytes, p, len); p += len; const i = lv.getUint32(p); p += 4; if (messages[i]) messages[i].name = name; } } messages.groups = groups; }
  if (A) { const av = new DataView(A.bytes.buffer), size = av.getUint32(4); messages.forEach((m, i) => { m.attributes = A.bytes.slice(8 + i * size, 8 + (i + 1) * size); }); }
  return { kind: 'msbt', header: d.slice(0, 0x20), sections, messages, groups: messages.groups ?? 101 };
}
export function buildMSBT(m) {
  const body = {};
  { const w = new BinaryWriter(4096); w.u32(m.messages.length); for (const _ of m.messages) w.u32(0);
    m.messages.forEach((x, i) => { w.patchU32(4 + i * 4, w.pos); for (const part of x.text.split(/(\{\/?[0-9a-f]+\})/i)) { const t = part.match(/^\{(\/?)([0-9a-f]+)\}$/i); if (t) { w.u16(t[1] ? 0x0f : 0x0e); w.bytes(Uint8Array.from(bytes(t[2]))); } else for (let k = 0; k < part.length; k++) w.u16(part.charCodeAt(k)); } w.u16(0); });
    body.TXT2 = w.toUint8Array(); }
  { const G = Array.from({ length: m.groups }, () => []); m.messages.forEach((x, i) => { let h = 0; for (let k = 0; k < x.name.length; k++) h = (Math.imul(h, 0x492) + x.name.charCodeAt(k)) >>> 0; G[h % m.groups].push([x.name, i]); });
    const w = new BinaryWriter(1024); w.u32(m.groups); for (const _ of G) { w.u32(0); w.u32(0); }
    G.forEach((g, i) => { w.patchU32(4 + i * 8, g.length); w.patchU32(8 + i * 8, w.pos); for (const [name, idx] of g) { w.u8(name.length); w.str(name); w.u32(idx); } });
    body.LBL1 = w.toUint8Array(); }
  const w = new BinaryWriter(8192); w.bytes(m.header);
  for (const s of m.sections) {
    let b = body[s.magic] || s.bytes;
    if (s.magic === 'ATR1') { const size = new DataView(s.bytes.buffer).getUint32(4), tail = s.bytes.slice(8 + new DataView(s.bytes.buffer).getUint32(0) * size); b = new Uint8Array(8 + m.messages.length * size + tail.length); const v = new DataView(b.buffer); v.setUint32(0, m.messages.length); v.setUint32(4, size); m.messages.forEach((x, i) => b.set(x.attributes?.length === size ? x.attributes : new Uint8Array(size), 8 + i * size)); b.set(tail, 8 + m.messages.length * size); }
    w.str(s.magic); w.u32(b.length); w.bytes(s.head); w.bytes(b); while (w.pos % 16) w.u8(0xab);
  }
  w.patchU32(0x12, w.size);
  return w.toUint8Array();
}
export const parseText = (d) => (isBMG(d) ? parseBMG(d) : parseMSBT(d));
export const buildText = (t) => (t.kind === 'bmg' ? buildBMG(t) : buildMSBT(t));

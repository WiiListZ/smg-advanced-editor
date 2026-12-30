// BCSV / JMap tables: nearly every setting of the Galaxy games is one of these tables (object
// placement, cameras, scenarios, zone lists, paths, collision codes, lights, sound lists…).
// Columns are stored by a 32-bit hash of their name, never by the name itself: data/bcsv-names.js
// has the names found so far, and columns without a known name show their hash as [XXXXXXXX].

import { FIELD_NAMES } from '../data/bcsv-names.js';

export const T_INT = 0, T_STRING_INLINE = 1, T_FLOAT = 2, T_UINT = 3, T_SHORT = 4, T_BYTE = 5, T_STRING = 6;
export const TYPE_LABEL = { 0: 'Integer', 1: 'Text (32 bytes)', 2: 'Decimal', 3: 'Integer (unsigned)', 4: 'Short', 5: 'Byte', 6: 'Text' };
const TYPE_SIZE = { 0: 4, 1: 32, 2: 4, 3: 4, 4: 2, 5: 1, 6: 4 };
const dec = new TextDecoder('shift_jis');

export function hashName(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) { const c = name.charCodeAt(i) & 0xff; h = (Math.imul(h, 31) + (c > 127 ? c - 256 : c)) | 0; }
  return h >>> 0;
}
const names = new Map(FIELD_NAMES.map((n) => [hashName(n), n]));
// Light tables: every actor kind has two lights, an ambient colour and an alpha.
for (const who of ['Player', 'Strong', 'Weak', 'Planet']) {
  const group = [`${who}Alpha2`];
  for (const c of 'RGBA') group.push(`${who}Ambient${c}`);
  for (const i of [0, 1]) {
    group.push(`${who}Light${i}FollowCamera`);
    for (const c of 'RGBA') group.push(`${who}Light${i}Color${c}`);
    for (const c of 'XYZ') group.push(`${who}Light${i}Pos${c}`);
  }
  for (const n of group) names.set(hashName(n), n);
}
// Scenario tables have one column per zone, named after it: the names come from the zone list.
export function registerNames(list) { for (const n of list) if (n && !names.has(hashName(n))) names.set(hashName(n), n); }
export const hashLabel = (hash) => names.get(hash) || `[${hash.toString(16).toUpperCase().padStart(8, '0')}]`;
export const hashOf = (name) => (/^\[[0-9A-F]{8}\]$/i.test(name) ? parseInt(name.slice(1, 9), 16) : hashName(name));

// Bytes that are not valid Shift-JIS (a few leftovers in the original tables) are kept one by one as
// private-use characters, so that saving a table never changes a text nobody touched.
const RAW = 0xf700;
export function decodeSJIS(bytes) {
  const s = dec.decode(bytes);
  return s.includes('\ufffd') ? String.fromCharCode(...Array.from(bytes, (b) => (b < 0x7f ? b : RAW + b))) : s;
}

// Shift-JIS encoder made from the browser's decoder (there is no built-in one).
let sjis = null;
export function encodeSJIS(text) {
  let ascii = true;
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0x7e) { ascii = false; break; }
  if (ascii) return Uint8Array.from(text, (c) => c.charCodeAt(0));
  if (!sjis) {
    sjis = new Map();
    const b = new Uint8Array(2);
    for (let i = 0xa1; i <= 0xdf; i++) sjis.set(dec.decode(Uint8Array.of(i)), [i]);
    for (let hi = 0x81; hi <= 0xfc; hi++) {
      if (hi > 0x9f && hi < 0xe0) continue;
      for (let lo = 0x40; lo <= 0xfc; lo++) { b[0] = hi; b[1] = lo; const s = dec.decode(b); if (s.length === 1 && s !== '\ufffd' && !sjis.has(s)) sjis.set(s, [hi, lo]); }
    }
  }
  const out = [];
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (c < 0x7f) { out.push(c); continue; }
    if (c >= RAW && c < RAW + 0x100) { out.push(c - RAW); continue; }
    const m = sjis.get(ch);
    if (!m) throw new Error(`The character "${ch}" cannot be used in this table`);
    out.push(...m);
  }
  return Uint8Array.from(out);
}

/** @returns {{ fields: { hash: number, name: string, mask: number, offset: number, shift: number, type: number }[], rows: Record<string, any>[], entrySize: number }} */
export function parseBCSV(data) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 16) throw new Error('Not a BCSV table');
  const count = v.getInt32(0), fieldCount = v.getInt32(4), dataOff = v.getUint32(8), entrySize = v.getUint32(12);
  if (count < 0 || fieldCount < 0 || fieldCount > 1000 || dataOff !== 16 + fieldCount * 12 || dataOff + count * entrySize > data.length) throw new Error('Not a BCSV table');
  const fields = [];
  for (let i = 0; i < fieldCount; i++) {
    const o = 16 + i * 12, hash = v.getUint32(o), type = data[o + 11];
    if (!(type in TYPE_SIZE)) throw new Error('Not a BCSV table');
    fields.push({ hash, name: hashLabel(hash), mask: v.getUint32(o + 4), offset: v.getUint16(o + 8), shift: data[o + 10], type });
  }
  const strOff = dataOff + count * entrySize;
  const str = (o, max = Infinity) => { let e = o; while (e < data.length && data[e] && e - o < max) e++; return decodeSJIS(data.subarray(o, e)); };
  const rows = [];
  for (let i = 0; i < count; i++) {
    const base = dataOff + i * entrySize, row = {};
    for (const f of fields) {
      const o = base + f.offset;
      switch (f.type) {
        case T_INT: row[f.name] = f.mask === 0xffffffff ? v.getInt32(o) : (v.getUint32(o) & f.mask) >>> f.shift; break;
        case T_UINT: row[f.name] = (v.getUint32(o) & f.mask) >>> f.shift; break;
        case T_FLOAT: row[f.name] = v.getFloat32(o); break;
        case T_SHORT: { const x = (v.getUint16(o) & f.mask) >>> f.shift; row[f.name] = (f.mask & 0xffff) === 0xffff && x & 0x8000 ? x - 0x10000 : x; break; }
        case T_BYTE: { const x = (data[o] & f.mask) >>> f.shift; row[f.name] = (f.mask & 0xff) === 0xff && x & 0x80 ? x - 0x100 : x; break; }
        case T_STRING_INLINE: row[f.name] = str(o, 32); break;
        case T_STRING: row[f.name] = str(strOff + v.getUint32(o)); break;
      }
    }
    rows.push(row);
  }
  return { fields, rows, entrySize };
}

export const emptyValue = (type) => (type === T_STRING || type === T_STRING_INLINE ? '' : 0);

export function buildBCSV(table) {
  const { fields, rows } = table;
  const dataOff = 16 + fields.length * 12, strings = [], strAt = new Map();
  let strSize = 0;
  const addString = (s) => {
    if (strAt.has(s)) return strAt.get(s);
    const b = encodeSJIS(s), at = strSize;
    strings.push([at, b]); strAt.set(s, at); strSize += b.length + 1;
    return at;
  };
  const entrySize = table.entrySize;
  const body = new Uint8Array(rows.length * entrySize), bv = new DataView(body.buffer);
  rows.forEach((row, i) => {
    const base = i * entrySize;
    for (const f of fields) {
      const o = base + f.offset, value = row[f.name] ?? emptyValue(f.type);
      switch (f.type) {
        case T_INT: case T_UINT: bv.setUint32(o, (bv.getUint32(o) & ~f.mask) | (((Number(value) | 0) << f.shift) & f.mask)); break;
        case T_FLOAT: bv.setFloat32(o, Number(value)); break;
        case T_SHORT: bv.setUint16(o, (bv.getUint16(o) & ~f.mask) | ((Number(value) << f.shift) & f.mask)); break;
        case T_BYTE: body[o] = (body[o] & ~f.mask) | ((Number(value) << f.shift) & f.mask); break;
        case T_STRING_INLINE: { const b = encodeSJIS(String(value)); if (b.length > 31) throw new Error(`"${value}" is too long (31 characters at most)`); body.set(b, o); break; }
        case T_STRING: bv.setUint32(o, addString(String(value))); break;
      }
    }
  });
  const strOff = dataOff + body.length, total = (strOff + strSize + 31) & ~31;
  // The original tables are filled up to 32 bytes with "@".
  const out = new Uint8Array(total).fill(0x40), v = new DataView(out.buffer);
  v.setUint32(0, rows.length); v.setUint32(4, fields.length); v.setUint32(8, dataOff); v.setUint32(12, entrySize);
  fields.forEach((f, i) => { const o = 16 + i * 12; v.setUint32(o, f.hash); v.setUint32(o + 4, f.mask); v.setUint16(o + 8, f.offset); out[o + 10] = f.shift; out[o + 11] = f.type; });
  out.set(body, dataOff);
  for (const [at, b] of strings) { out.set(b, strOff + at); out[strOff + at + b.length] = 0; }
  return out;
}

const FULL_MASK = { 0: 0xffffffff, 1: 0, 2: 0xffffffff, 3: 0xffffffff, 4: 0xffff, 5: 0xff, 6: 0xffffffff };
// Lays a table's columns out again: decimals and integers first, then shorts and bytes, texts last,
// which is the order the game's own tables use and keeps every value aligned.
export function layoutFields(columns) {
  const rank = { 1: 0, 2: 1, 0: 2, 3: 2, 4: 3, 5: 4, 6: 5 };
  const offsets = new Map();
  let at = 0;
  for (const c of [...columns].sort((a, b) => rank[a.type] - rank[b.type])) {
    const size = TYPE_SIZE[c.type], step = Math.min(size, 4);
    at = Math.ceil(at / step) * step;
    offsets.set(c, at); at += size;
  }
  return { fields: columns.map((c) => ({ hash: hashOf(c.name), name: hashLabel(hashOf(c.name)), mask: FULL_MASK[c.type], offset: offsets.get(c), shift: 0, type: c.type })), entrySize: Math.ceil(at / 4) * 4 };
}
export const createTable = (columns, rows = []) => ({ ...layoutFields(columns.map(([name, type]) => ({ name, type }))), rows });

export function addColumn(table, name, type, value = emptyValue(type)) {
  if (!name) throw new Error('A column needs a name');
  const hash = hashOf(name), label = names.get(hash) || (names.set(hash, name), name);
  if (table.fields.some((f) => f.hash === hash)) throw new Error(`The column ${label} already exists`);
  Object.assign(table, layoutFields([...table.fields.map((f) => ({ name: f.name, type: f.type })), { name: label, type }]));
  for (const r of table.rows) r[label] = value;
}
export function removeColumn(table, name) {
  Object.assign(table, layoutFields(table.fields.filter((f) => f.name !== name).map((f) => ({ name: f.name, type: f.type }))));
  for (const r of table.rows) delete r[name];
}
export const newRow = (table, values = {}) => Object.fromEntries(table.fields.map((f) => [f.name, values[f.name] ?? emptyValue(f.type)]));

// Tables as CSV text, to edit them in a spreadsheet and bring them back. The first line has
// "name:type" for every column.
const TYPE_KEY = { 0: 'int', 1: 'text32', 2: 'float', 3: 'uint', 4: 'short', 5: 'byte', 6: 'text' };
const quote = (s) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export function tableToCSV(table) {
  const number = (f, v) => (f.type === T_FLOAT ? String(Math.fround(v)) : String(v));
  return [table.fields.map((f) => quote(`${f.name}:${TYPE_KEY[f.type]}`)).join(','), ...table.rows.map((r) => table.fields.map((f) => quote(typeof r[f.name] === 'string' ? r[f.name] : number(f, r[f.name]))).join(','))].join('\r\n');
}
export function tableFromCSV(text, base = null) {
  const lines = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; continue; }
    if (c === '"') quoted = true;
    else if (c === ',') { lines.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { lines.at(-1).push(cell); cell = ''; lines.push([]); }
    else if (c !== '\r') cell += c;
  }
  if (cell || lines.at(-1).length) lines.at(-1).push(cell); else lines.pop();
  if (!lines.length) throw new Error('The CSV is empty');
  const columns = lines[0].map((h) => {
    const m = h.trim().match(/^(.*?)(?::(\w+))?$/), type = Object.keys(TYPE_KEY).find((k) => TYPE_KEY[k] === m[2]);
    const known = base?.fields.find((f) => f.name === m[1]);
    if (m[2] && type === undefined) throw new Error(`Unknown column type "${m[2]}" in "${h}"`);
    return { name: m[1], type: type !== undefined ? Number(type) : known ? known.type : T_STRING };
  });
  // The same columns keep the layout (and bit masks) of the table being replaced.
  const same = base && base.fields.length === columns.length && base.fields.every((f, i) => f.hash === hashOf(columns[i].name) && f.type === columns[i].type);
  const layout = same ? { fields: base.fields, entrySize: base.entrySize } : layoutFields(columns);
  const rows = lines.slice(1).filter((l) => l.some((x) => x !== '')).map((l, n) => Object.fromEntries(layout.fields.map((f, i) => {
    const raw = l[i] ?? '';
    if (f.type === T_STRING || f.type === T_STRING_INLINE) return [f.name, raw];
    const num = raw.trim() === '' ? 0 : Number(raw);
    if (!Number.isFinite(num)) throw new Error(`Line ${n + 2}, ${f.name}: "${raw}" is not a number`);
    return [f.name, num];
  })));
  return { ...layout, rows };
}

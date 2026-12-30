// RARC archives (.arc): the container of every stage, object, layout and message file.
// parseRARC gives a flat list of files with their folder path; buildRARC writes the archive again,
// in the layout Nintendo's tool uses (directory nodes, entries, string table, file data).

import { isYaz0, yaz0Decompress, yaz0Compress } from './yaz0.js';

const dec = new TextDecoder('shift_jis');
const FILE = 0x01, FOLDER = 0x02;

export const isRARC = (d) => d?.length >= 0x40 && d[0] === 0x52 && d[1] === 0x41 && d[2] === 0x52 && d[3] === 0x43;

const nameHash = (bytes) => { let h = 0; for (const c of bytes) h = (h * 3 + c) & 0xffff; return h; };

/** @returns {{ root: string, compressed: boolean, keepSync: boolean, files: { path: string, data: Uint8Array, flags: number, id: number }[], folders: string[] }} */
export function parseRARC(input) {
  const compressed = isYaz0(input);
  const data = compressed ? yaz0Decompress(input) : input;
  if (!isRARC(data)) throw new Error('Not a RARC archive');
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const headerSize = v.getUint32(8), dataStart = v.getUint32(12) + headerSize;
  const nodeCount = v.getUint32(headerSize), nodeOff = headerSize + v.getUint32(headerSize + 4);
  const entryOff = headerSize + v.getUint32(headerSize + 12), strOff = headerSize + v.getUint32(headerSize + 20);
  const keepSync = data[headerSize + 0x1a] !== 0;
  const str = (o) => { let e = strOff + o; const s = e; while (data[e]) e++; return dec.decode(data.subarray(s, e)); };
  const files = [], folders = [];
  // `order` keeps each folder's children in the order of the file, for a faithful rebuild.
  const walk = (index, path) => {
    const n = nodeOff + index * 16;
    const count = v.getUint16(n + 10), first = v.getUint32(n + 12);
    for (let i = 0; i < count; i++) {
      const e = entryOff + (first + i) * 20;
      const id = v.getUint16(e), flags = data[e + 4], name = str(v.getUint32(e + 4) & 0xffffff);
      if (flags & FOLDER) {
        if (name === '.' || name === '..') continue;
        const p = path ? `${path}/${name}` : name;
        folders.push(p);
        walk(v.getUint32(e + 8), p);
      } else {
        const at = dataStart + v.getUint32(e + 8), size = v.getUint32(e + 12);
        files.push({ path: path ? `${path}/${name}` : name, data: data.slice(at, at + size), flags, id });
      }
    }
  };
  if (nodeCount) walk(0, '');
  return { root: nodeCount ? str(v.getUint32(nodeOff + 4)) : 'root', compressed, keepSync, files, folders };
}

const encode = (s) => {
  // Names in the archives are ASCII; anything else is refused instead of being written wrongly.
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 0x7e || c < 0x20) throw new Error(`"${s}": only plain letters, digits and symbols can be used in archive names`); out[i] = c; }
  return out;
};
const align = (n, a) => (n + a - 1) & ~(a - 1);

/** The number of each file of an archive that numbers its files on their own: those that have one keep it, because
 *  the game may ask for files by number (sequences of music), and new ones come after the highest. */
export function idsOf(files) { const ids = new Map(), used = new Set(); for (const f of files) if (Number.isInteger(f.id) && !used.has(f.id)) { used.add(f.id); ids.set(f, f.id); } let next = files.reduce((n, f) => Math.max(n, (ids.get(f) ?? -1) + 1), 0); for (const f of files) if (!ids.has(f)) ids.set(f, next++); return ids; }
/** The number each file has in an archive without folders, as the game counts them: Map(file → number). */
export const numbersOf = (arc) => (arc.keepSync === false ? idsOf(arc.files) : new Map(arc.files.map((f, i) => [f, i])));
export function byNumber(arc, n) { for (const [f, id] of numbersOf(arc)) if (id === n) return f; return null; }
/** Writes { root, files, folders?, compressed? } back to an archive. */
export function buildRARC(arc, { compress = arc.compressed ?? true, level } = {}) {
  const makeDir = (name, parent) => ({ name, parent, children: new Map(), node: 0 });
  const rootDir = makeDir(arc.root || 'root', null);
  const dirOf = (path) => {
    let d = rootDir;
    for (const part of path) {
      let next = d.children.get(part.toLowerCase());
      if (!next) { next = makeDir(part, d); d.children.set(part.toLowerCase(), next); }
      d = next;
    }
    return d;
  };
  for (const f of arc.folders || []) dirOf(f.split('/'));
  for (const f of arc.files) {
    const parts = f.path.split('/'), name = parts.pop();
    dirOf(parts).children.set(name.toLowerCase(), { name, file: f });
  }
  // Nodes breadth of a depth-first walk, as the original tool numbers them.
  const nodes = [];
  const number = (d) => { d.node = nodes.length; nodes.push(d); for (const c of d.children.values()) if (!c.file) number(c); };
  number(rootDir);

  // Two kinds of archive exist. With "synced" IDs (objects, messages) a file's ID is its entry number
  // and equal names share one string; without (stages), files are numbered on their own and every
  // name is written again, folder by folder.
  const synced = arc.keepSync !== false;
  const strings = [], strAt = new Map(), nameOf = new Map();
  let strSize = 0;
  const addString = (s) => {
    if (synced && strAt.has(s)) return strAt.get(s);
    const b = encode(s), at = strSize;
    strings.push([at, b]); strAt.set(s, at); strSize += b.length + 1;
    return at;
  };
  const dot = addString('.'), dotdot = addString('..');
  if (!synced) {
    const nameDir = (d) => { nameOf.set(d, addString(d.name)); for (const c of d.children.values()) if (c.file) nameOf.set(c, addString(c.name)); else nameDir(c); };
    nameDir(rootDir);
  }
  const entries = [], blobs = [], ids = synced ? null : idsOf(nodes.flatMap((d) => [...d.children.values()].filter((c) => c.file).map((c) => c.file)));
  let dataSize = 0;
  const rows = nodes.map((d) => {
    const first = entries.length, nameAt = nameOf.get(d) ?? addString(d.name);
    // Files first, then folders, then the "." and ".." links: the order of the original archives.
    for (const c of d.children.values()) if (c.file) {
      const at = dataSize;
      blobs.push([at, c.file.data]);
      dataSize = align(dataSize + c.file.data.length, 32);
      // 0x11: a file loaded in main memory. Files that carried other bits (ARAM, DVD) keep them.
      entries.push({ id: synced ? entries.length : ids.get(c.file), name: c.name, nameAt: nameOf.get(c), flags: c.file.flags ?? 0x11, a: at, b: c.file.data.length });
    }
    for (const c of d.children.values()) if (!c.file) entries.push({ id: 0xffff, name: c.name, nameAt: nameOf.get(c), flags: FOLDER, a: c.node, b: 0x10 });
    entries.push({ id: 0xffff, name: '.', nameAt: dot, flags: FOLDER, a: d.node, b: 0x10 });
    entries.push({ id: 0xffff, name: '..', nameAt: dotdot, flags: FOLDER, a: d.parent ? d.parent.node : 0xffffffff, b: 0x10 });
    return { d, first, count: entries.length - first, nameAt };
  });
  for (const e of entries) e.nameAt ??= addString(e.name);

  const infoSize = 0x20, nodeOff = infoSize, entryOff = align(nodeOff + rows.length * 16, 32), strOff = align(entryOff + entries.length * 20, 32);
  const strLen = align(strSize, 32), dataOff = strOff + strLen;
  const out = new Uint8Array(0x20 + dataOff + dataSize), v = new DataView(out.buffer);
  out.set([0x52, 0x41, 0x52, 0x43]);
  v.setUint32(4, out.length); v.setUint32(8, 0x20); v.setUint32(12, dataOff); v.setUint32(16, dataSize); v.setUint32(20, dataSize);
  const base = 0x20;
  v.setUint32(base, rows.length); v.setUint32(base + 4, nodeOff); v.setUint32(base + 8, entries.length); v.setUint32(base + 12, entryOff);
  v.setUint32(base + 16, strLen); v.setUint32(base + 20, strOff); v.setUint16(base + 24, synced ? entries.length : Math.max(-1, ...ids.values()) + 1); out[base + 26] = synced ? 1 : 0;
  rows.forEach((r, i) => {
    const o = base + nodeOff + i * 16, tag = i === 0 ? 'ROOT' : r.d.name.toUpperCase().slice(0, 4).padEnd(4, ' ');
    for (let k = 0; k < 4; k++) out[o + k] = tag.charCodeAt(k);
    v.setUint32(o + 4, r.nameAt); v.setUint16(o + 8, nameHash(encode(r.d.name))); v.setUint16(o + 10, r.count); v.setUint32(o + 12, r.first);
  });
  entries.forEach((e, i) => {
    const o = base + entryOff + i * 20;
    v.setUint16(o, e.id); v.setUint16(o + 2, nameHash(encode(e.name)));
    v.setUint32(o + 4, ((e.flags << 24) | e.nameAt) >>> 0); v.setUint32(o + 8, e.a); v.setUint32(o + 12, e.b);
  });
  for (const [at, b] of strings) out.set(b, base + strOff + at);
  for (const [at, b] of blobs) out.set(b, base + dataOff + at);
  return compress ? yaz0Compress(out, level) : out;
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase();
export const arcFile = (arc, path) => arc.files.find((f) => same(f.path, path)) || null;
// A file by its name alone, wherever it is in the archive.
export const arcFind = (arc, name) => arc.files.find((f) => same(f.path.split('/').pop(), name)) || null;
export const arcByExt = (arc, ext) => arc.files.filter((f) => f.path.toLowerCase().endsWith('.' + ext));
export function setArcFile(arc, path, data) {
  const f = arcFile(arc, path);
  if (f) f.data = data; else arc.files.push({ path, data, flags: 0x11, id: 0 });
}

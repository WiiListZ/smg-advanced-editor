// The music in the sound table of the game (AudioRes/SMR.szs): which audio file each name plays, how loud,
// which sequence with which chords goes beside it, and tracks added to those of the disc. The game finds a sound
// by its place in a group, and the tables of the galaxies by its name; it counts the names by itself, so new ones
// can come after its own.
import { openTable } from './sounds.js';

const SIZES = { 'bst ': 2, bstn: 2, 'bsc ': 2, 'ws  ': 3, 'bnk ': 2, bfca: 1 }, MARK = 'OWN1', HEAD = 32, STREAM = 0x70, MULTI = 0x60, IS_OWN = /^(?:MBGM|STM)_OWN_(\w+)$/, IS_SONG = /^BGM_OWN_(\w+)$/;
const view = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength), up = (n) => (n + 31) & ~31, tag = (d, o) => String.fromCharCode(...d.subarray(o, o + 4)), text = (d, o) => { let s = ''; while (d[o]) s += String.fromCharCode(d[o++]); return s; };
const letters = (s) => Uint8Array.from(`${s}\0`, (c) => c.charCodeAt(0));
/** The parts of the table: [{ tag, at: where the header says so, values }]. */
function partsOf(d, v) { const out = []; for (let o = 4; o < d.length && tag(d, o) !== '>_AA';) { const t = tag(d, o), n = SIZES[t]; if (n === undefined) throw new Error('The sound table has a part this editor does not know'); out.push({ tag: t, at: o, values: Array.from({ length: n }, (_, i) => v.getUint32(o + 4 + i * 4)) }); o += 4 + n * 4; } return out; }
/** Groups of sounds with their names, from the second section on (the first one is the effects): { S, N: where the
 *  places of the group are written, G, GN: the group itself, names, items }. */
function groupsOf(d, v, bst, bstn) {
  const out = [], root = bst + v.getUint32(bst + 12), rootN = bstn + v.getUint32(bstn + 12);
  for (let s = 1; s < v.getUint32(root); s++) {
    const at = bst + v.getUint32(root + 4 + s * 4), atN = bstn + v.getUint32(rootN + 4 + s * 4);
    for (let g = 0; g < v.getUint32(at); g++) { const S = at + 4 + g * 4, N = atN + 8 + g * 4, G = bst + v.getUint32(S), GN = bstn + v.getUint32(N), n = v.getUint32(G); out.push({ S, N, G, GN, items: Array.from({ length: n }, (_, i) => v.getUint32(G + 8 + i * 4)), names: Array.from({ length: n }, (_, i) => text(d, bstn + v.getUint32(GN + 8 + i * 4))), nameAt: v.getUint32(GN + 4), nameAts: Array.from({ length: n }, (_, i) => v.getUint32(GN + 8 + i * 4)) }); }
  }
  return out;
}
function open(data) {
  const d = openTable(data); if (tag(d, 0) !== 'AA_<') throw new Error('The sound table of the game was not found');
  const v = view(d), parts = partsOf(d, v), a = parts.find((p) => p.tag === 'bst '), b = parts.find((p) => p.tag === 'bstn'); if (!a || !b) throw new Error('The sound table of the game was not found');
  return { d, v, parts, bst: a.values[0], bstEnd: a.values[1], bstn: b.values[0], bstnEnd: b.values[1], groups: groupsOf(d, v, a.values[0], b.values[0]) };
}
/** Names, files and volumes of every stream: Map('STM_…' → { name, file, volume, at }), what goes beside a track, by the
 *  numbers of the files in their archives: Map('BGM_…' → { sequence, chords: 65535 for none, follow: do the effects follow
 *  it?, at }), the numbers of the chords alone, and the names of all tracks. */
export function parseSoundTable(data) {
  const t = open(data), streams = new Map(), songs = new Map(), chords = new Map(), tracks = [];
  for (const g of t.groups) g.items.forEach((item, i) => { const name = g.names[i], o = t.bst + (item & 0xffffff); tracks.push(name); if (/^BGM_/.test(name)) { songs.set(name, { sequence: t.v.getUint16(o + 2), chords: t.v.getUint16(o + 4), follow: t.v.getUint16(o + 6), at: o }); chords.set(name, t.v.getUint16(o + 4)); } if (item >>> 24 === STREAM) streams.set(name, { name, at: o + 1, volume: t.d[o + 1], file: text(t.d, t.bst + t.v.getUint32(o + 4)).replace(/^\//, '') }); });
  return { streams, songs, chords, tracks };
}
/** The tracks an editor added: [{ name, file, volume }], in their order. */
export const addedTracks = (data) => [...parseSoundTable(data).streams.values()].filter((s) => IS_OWN.test(s.name)).map((s) => ({ name: s.name.match(IS_OWN)[1], file: s.file, volume: s.volume }));
/** The songs an editor added for them: [{ name, sequence, chords }], in their order. */
export const addedSongs = (data) => [...parseSoundTable(data).songs].filter(([n]) => IS_SONG.test(n)).map(([n, x]) => ({ name: n.match(IS_SONG)[1], sequence: x.sequence, chords: x.chords }));
export const trackIds = (name) => ({ track: `MBGM_OWN_${name}`, stream: `STM_OWN_${name}` });
export const songId = (name) => `BGM_OWN_${name}`;
/** The table with another sequence and other chords for a name it has already. */
export function withSong(data, name, { sequence, chords, follow }) { const d = openTable(data).slice(), x = parseSoundTable(d).songs.get(name); if (!x) throw new Error(`The game has no ${name}`); const v = view(d); v.setUint16(x.at + 2, sequence); v.setUint16(x.at + 4, chords); v.setUint16(x.at + 6, follow); return d; }

// By name: the plain sequences (BGM_…) are of the same kind as the tracks (MBGM_…), and only the group tells the game which is which.
const find = (t, start, kind) => t.groups.find((g) => g.items.length && g.names[0].startsWith(start) && g.items.every((x) => x >>> 24 === kind)), groupsIn = (t) => [find(t, 'MBGM_', MULTI), find(t, 'STM_', STREAM), find(t, 'BGM_', MULTI)];
// The table as it was: the groups made longer stand in a block of their own after the others, which says where the old
// ones are; 0 for one that is as on the disc.
function without(d) {
  const t = open(d), all = groupsIn(t), [multi] = all, head = multi && multi.G - HEAD; if (!multi || !all[1]) throw new Error('The music was not found in the sound table');
  if (head < t.bst || tag(d, head) !== MARK) return d; const n = d.slice(), v = view(n), headN = multi.GN - HEAD;
  all.forEach((g, i) => { const was = v.getUint32(head + 4 + i * 4), wasN = v.getUint32(headN + 4 + i * 4); if (was) { v.setUint32(g.S, was); v.setUint32(g.N, wasN); } });
  // The names first: they stand after the sounds, whose places do not move with them.
  return cut(cut(n, 'bstn', headN), 'bst ', head);
}
/** The table with these tracks and songs after those of the disc, in place of those added before.
 *  tracks: [{ name, file, volume }], songs: [{ name, sequence, chords }]. */
export function withOwn(data, { tracks = [], songs = [] }) {
  const d = without(openTable(data)); if (!tracks.length && !songs.length) return d; const t = open(d), all = groupsIn(t); if (songs.length && !all[2]) throw new Error('The music was not found in the sound table'); const ids = tracks.map((x) => trackIds(x.name)), size = (g) => 8 + 4 * (g.of.items.length + g.names.length);
  const groups = [{ of: all[0], kind: MULTI, names: ids.map((x) => x.track) }, { of: all[1], kind: STREAM, names: ids.map((x) => x.stream) }, ...(songs.length ? [{ of: all[2], kind: MULTI, names: songs.map((x) => songId(x.name)) }] : [])], base = t.bstEnd - t.bst, baseN = t.bstnEnd - t.bstn, tables = groups.reduce((n, g) => n + size(g), HEAD);
  const joined = (parts) => { const out = new Uint8Array(up(parts.reduce((n, p) => n + p.length, 0))); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; }, head = (places) => { const b = new Uint8Array(HEAD), v = view(b); b.set([...MARK].map((c) => c.charCodeAt(0))); places.forEach((x, i) => v.setUint32(4 + i * 4, x)); return b; };
  const table = (first, values) => { const b = new Uint8Array(8 + 4 * values.length), v = view(b); v.setUint32(0, values.length); v.setUint32(4, first); values.forEach((x, i) => v.setUint32(8 + i * 4, x)); return b; };
  // Sounds: the groups, then what the new ones say (8 bytes each), then the paths of the files.
  let at = base + tables, path = at + 8 * (2 * tracks.length + songs.length); const paths = tracks.map((x) => { const p = path; path += x.file.length + 2; return p; }), item = (...b) => { const x = new Uint8Array(8); x.set(b); return x; };
  const says = [...tracks.map(() => item(0x70, 0x78, 0, 0, 0xff, 0xff)), ...tracks.map((x, i) => { const b = item(0x80, x.volume ?? 80, 0, 0x0e); view(b).setUint32(4, paths[i]); return b; }), ...songs.map((x) => { const b = item(0x70, 0x55); view(b).setUint16(2, x.sequence); view(b).setUint16(4, x.chords); view(b).setUint16(6, 1); return b; })];
  const sounds = joined([head(groups.map((g) => g.of.G - t.bst)), ...groups.map((g) => table(0, [...g.of.items, ...g.names.map(() => { const x = (g.kind << 24 | at) >>> 0; at += 8; return x; })])), ...says, ...tracks.map((x) => letters(`/${x.file}`))]);
  // Names, in the same order.
  let atN = baseN + tables; const names = joined([head(groups.map((g) => g.of.GN - t.bstn)), ...groups.map((g) => table(g.of.nameAt, [...g.of.nameAts, ...g.names.map((s) => { const x = atN; atN += s.length + 1; return x; })])), ...groups.flatMap((g) => g.names.map(letters))]);
  const n = d.slice(), v = view(n); let o = HEAD; for (const g of groups) { v.setUint32(g.of.S, base + o); v.setUint32(g.of.N, baseN + o); o += size(g); } return grow(grow(n, 'bstn', names), 'bst ', sounds);
}
/** The table with these tracks in place of those added before; the songs stay. */
export const withTracks = (data, tracks) => withOwn(data, { tracks, songs: addedSongs(data) });
/** The same for the songs. */
export const withSongs = (data, songs) => withOwn(data, { tracks: addedTracks(data), songs });
/** Puts a block after the last byte of a part, which becomes longer. */
function grow(d, name, block) {
  const p = partsOf(d, view(d)).find((x) => x.tag === name), at = p.values[1], n = new Uint8Array(d.length + block.length); n.set(d.subarray(0, at)); n.set(block, at); n.set(d.subarray(at), at + block.length); const v = view(n);
  for (const q of partsOf(d, view(d))) q.values.forEach((x, i) => { if (!isPlace(q.tag, i)) return; if (x > at || (x === at && (q !== p || i === 1))) v.setUint32(q.at + 4 + i * 4, x + block.length); }); return n;
}
/** Takes away the end of a part, from a place on. */
function cut(d, name, at) {
  const p = partsOf(d, view(d)).find((x) => x.tag === name), end = p.values[1], n = new Uint8Array(d.length - (end - at)); n.set(d.subarray(0, at)); n.set(d.subarray(end), at); const v = view(n);
  for (const q of partsOf(d, view(d))) q.values.forEach((x, i) => { if (isPlace(q.tag, i) && x >= end) v.setUint32(q.at + 4 + i * 4, x - (end - at)); }); return n;
}
const isPlace = (t, i) => (t === 'ws  ' || t === 'bnk ' ? i === 1 : t !== 'bfca' || i === 0);

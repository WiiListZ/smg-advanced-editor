// Making a mod of this editor out of loose files: what differs from the game is kept, and the changes to
// the code are read from the disc's main.dol or from the .ini Dolphin applies its patches from.
const slashes = (p) => p.replace(/\\/g, '/'), low = (s) => s.toLowerCase(), hex = (n, w = 8) => (n >>> 0).toString(16).toUpperCase().padStart(w, '0');
const JUNK = /(^|\/)(thumbs\.db|desktop\.ini|\.ds_store|\._[^/]*|.*\.(bak|tmp))$/i;

/** <memory> lines out of [{ at, bytes }], one for every run of bytes that follow each other. */
export function memoryLines(writes) {
  const all = new Map(); for (const w of writes) w.bytes.forEach((b, i) => all.set(w.at + i, b)); const at = [...all.keys()].sort((a, b) => a - b), out = [];
  for (let i = 0; i < at.length;) { let n = i + 1; while (n < at.length && at[n] === at[n - 1] + 1) n++; out.push(`<memory offset="0x${hex(at[i])}" value="${at.slice(i, n).map((a) => hex(all.get(a), 2)).join('')}"/>`); i = n; }
  return out;
}
/** The patches a Dolphin game file turns on ([OnFrame]). codes: it also has Gecko or Action Replay codes, which are not read. */
export function iniPatches(text) {
  const blocks = new Map(), on = new Set(); let section = '', name = '', codes = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue; const s = /^\[(.+)\]$/.exec(line); if (s) { section = low(s[1]); name = ''; continue; }
    if (section === 'onframe') { if (line.startsWith('$')) { name = line.slice(1).trim(); if (!blocks.has(name)) blocks.set(name, []); continue; } const m = /^0x([\da-f]+):(byte|word|dword):0x([\da-f]+)/i.exec(line); if (m && blocks.has(name)) { const size = { byte: 1, word: 2, dword: 4 }[low(m[2])], v = parseInt(m[3], 16); blocks.get(name).push({ at: parseInt(m[1], 16), bytes: Array.from({ length: size }, (_, i) => (v >>> (8 * (size - 1 - i))) & 255) }); } }
    else if (section === 'onframe_enabled') { if (line.startsWith('$')) on.add(line.slice(1).trim()); } else if ((section === 'gecko' || section === 'actionreplay') && line.startsWith('$')) codes = true;
  }
  // A file that turns nothing on was made to be ticked by hand: all of it counts.
  const used = on.size ? [...blocks].filter(([n]) => on.has(n)) : [...blocks]; return { lines: memoryLines(used.flatMap(([, w]) => w)), names: used.map(([n]) => n), codes };
}
function sections(dol) { const v = new DataView(dol.buffer, dol.byteOffset, dol.byteLength), out = []; for (let i = 0; i < 18; i++) { const from = v.getUint32(i * 4), at = v.getUint32(0x48 + i * 4), size = v.getUint32(0x90 + i * 4); if (size && from + size <= dol.length) out.push({ at, data: dol.subarray(from, from + size) }); } return out; }
/** What a changed main.dol writes elsewhere than the game's own. Null: it is another program altogether. */
export function dolPatches(base, mod) {
  if (!base || !mod || base.length < 0x100 || mod.length < 0x100) return null; const old = sections(base), writes = []; let bytes = 0;
  for (const s of sections(mod)) for (let i = 0; i < s.data.length; i += 4) {
    const at = s.at + i, o = old.find((x) => at >= x.at && at < x.at + x.data.length), n = Math.min(4, s.data.length - i); let other = false; for (let k = 0; k < n && !other; k++) other = s.data[i + k] !== (o?.data[at - o.at + k] ?? 0);
    if (other) { writes.push({ at, bytes: [...s.data.subarray(i, i + n)] }); bytes += n; if (bytes > 1 << 20) return null; }
  }
  return memoryLines(writes);
}
/** The files of \`dir\` that are not the same in the game: [{ from, path, size }], with the names the disc writes.
 *  same(pairs) says for each [a, b] whether two files have the same bytes. */
export async function changedFiles(disk, dir, base, same, onStep = null) {
  const own = new Map(), tops = new Map(); for (const f of await disk.list(base, true)) if (!f.dir) own.set(low(f.path), f); for (const f of await disk.list(base)) tops.set(low(f.path), f.path);
  const out = [], ask = []; for (const f of await disk.list(dir, true)) {
    if (f.dir || JUNK.test(f.path)) continue; const path = slashes(f.path), o = own.get(low(path)), [top, ...rest] = path.split('/'), it = { from: `${dir}/${path}`, path: o?.path || [tops.get(low(top)) || top, ...rest].join('/'), size: f.size };
    if (o && o.size === f.size) ask.push([it, `${base}/${o.path}`]); else out.push(it);
  }
  for (let i = 0; i < ask.length; i += 48) { const part = ask.slice(i, i + 48); onStep?.(part[0][0].path, i / ask.length); const r = await same(part.map(([it, o]) => [it.from, o])); part.forEach(([it], k) => { if (!r[k]) out.push(it); }); }
  return out.sort((a, b) => (a.path < b.path ? -1 : 1));
}

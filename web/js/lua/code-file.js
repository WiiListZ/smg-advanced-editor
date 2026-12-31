// What can still be told of code that is compiled already: the file a mod makes the game load, in the form
// Kamek writes it (ours too, see link.js). Its source is not in there, but the names of the objects it
// makes are, and so are the places of the game's code it changes.
const ADDR32 = 1, POINTER = new Set([1, 4, 5, 6, 10, 64, 65]), ONE = new Set([32, 33, 34]), TWO = new Set([35, 36, 37, 38]), ELSEWHERE = 0xfffffe, MOST = 0x80000000;
const has = (data, text) => { const b = new TextEncoder().encode(text); for (let i = data.indexOf(b[0]); i >= 0; i = data.indexOf(b[0], i + 1)) { let n = 1; while (n < b.length && data[i + n] === b[n]) n++; if (n === b.length) return true; } return false; };

/** → { size, memory: bytes it takes in the game, names: objects and areas it makes, changes: addresses in the game it writes to, ours: made of scripts of this editor }, or null when it is no such file */
export function readCodeFile(data) {
  if (!data || data.length < 32 || String.fromCharCode(...data.subarray(0, 6)) !== 'Kamek\0') return null;
  const d = new DataView(data.buffer, data.byteOffset, data.length), head = d.getUint16(6) > 1 ? 32 : 16, empty = d.getUint32(8), code = d.getUint32(12), end = head + code; if (end > data.length) return null;
  const to = new Map(), changes = new Set(), u32 = (at) => (at + 4 <= data.length ? d.getUint32(at) : 0);
  for (let at = end; at + 4 <= data.length;) {
    const word = u32(at), how = word >>> 24; let place = word & 0xffffff; at += 4; const far = place === ELSEWHERE; if (far) { place = u32(at); at += 4; }
    if (how === ADDR32 && !far) to.set(place, u32(at)); if (far && place >= MOST) changes.add(place);
    const n = POINTER.has(how) || ONE.has(how) ? 1 : TWO.has(how) ? 2 : -1; if (n < 0) break; at += n * 4;
  }
  const name = (at) => { if (at === undefined || at >= code) return ''; let s = '', i = head + at; while (i < end && data[i] > 32 && data[i] < 127 && s.length < 64) s += String.fromCharCode(data[i++]); return data[i] === 0 && /^[A-Za-z_]\w+$/.test(s) ? s : ''; };
  // Where a function begins: it makes room on the stack (1), or it is one of the short ones of creatorOf() in link.js (2).
  const starts = (at) => { if (at === undefined || at & 3 || at + 12 > code) return 0; const w = u32(head + at); return w >>> 16 === 0x9421 || w === 0x7c0802a6 ? 1 : w >>> 16 === 0x3c80 && u32(head + at + 4) >>> 16 === 0x3884 && u32(head + at + 8) >>> 26 === 18 ? 2 : 0; };
  // Factories look objects up in lists of a name and the function that makes it. So does Lua with its own functions, but those lists have more texts in each row.
  const ours = has(data.subarray(head, end), 'LuaWorld'), found = [null, new Set(), new Set()]; for (const [at, text] of to) { const n = name(text), how = n && starts(to.get(at + 4)); if (how && !(ours && how === 1 && to.has(at + 8) && to.has(at + 12) && !starts(to.get(at + 12)))) found[how].add(n); }
  const names = found[2].size ? found[2] : found[1]; return { size: data.length, memory: code + empty, names: [...names].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })), changes: [...changes].sort((a, b) => a - b), ours };
}
/** The functions of the game those places are in. symbols: Map of names and addresses. → [{ name, places }] */
export function functionsAt(changes, symbols) {
  const all = [...symbols].filter(([, a]) => a >= MOST).sort((a, b) => a[1] - b[1]), out = new Map(); if (!all.length) return [];
  for (const at of changes) { let lo = 0, hi = all.length - 1; if (all[0][1] > at) continue; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m][1] <= at) lo = m; else hi = m - 1; } if (at - all[lo][1] > 0x4000) continue; const n = all[lo][0]; out.set(n, (out.get(n) || 0) + 1); }
  return [...out].map(([name, places]) => ({ name, places }));
}

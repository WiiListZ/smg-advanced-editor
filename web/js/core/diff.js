// What a file of the mod changes, compared with the one of the game.
import { isYaz0, yaz0Decompress } from '../formats/yaz0.js';
import { isRARC, parseRARC } from '../formats/rarc.js';
import { parseBCSV } from '../formats/bcsv.js';
import { parseText } from '../formats/text.js';
import { kindOfFile } from '../data/file-kinds.js';

export const sameBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`, words = (list) => list.filter(Boolean).join(', ');
/** Rows have no name of their own: those equal on both sides are paired first, the rest by l_id, name or place. */
export function compareRows(a, b, idOf = null) {
  const left = new Map(), key = (r) => JSON.stringify(r); for (const r of a) left.set(key(r), (left.get(key(r)) || 0) + 1);
  const added = b.filter((r) => { const k = key(r), n = left.get(k); if (!n) return true; left.set(k, n - 1); return false; }), gone = []; for (const r of a) { const k = key(r), n = left.get(k); if (n) { left.set(k, n - 1); gone.push(r); } }
  let changed = 0; if (idOf) { const ids = new Map(); for (const r of gone) ids.set(idOf(r), (ids.get(idOf(r)) || 0) + 1); for (const r of added) { const n = ids.get(idOf(r)); if (n) { ids.set(idOf(r), n - 1); changed++; } } } else changed = Math.min(added.length, gone.length);
  return { added: added.length - changed, removed: gone.length - changed, changed };
}
function noteOf(path, a, b) {
  const kind = kindOfFile(path).id;
  try {
    if (kind === 'table' || kind === 'surfaces') {
      const x = parseBCSV(a), y = parseBCSV(b), has = (n) => x.fields.some((f) => f.name === n), id = has('l_id') ? (r) => r.l_id : has('id') ? (r) => r.id : null, r = compareRows(x.rows, y.rows, id), text = words([r.changed && `${count(r.changed, 'row')} changed`, r.added && `${r.added} added`, r.removed && `${r.removed} removed`]);
      return text || (x.fields.length !== y.fields.length ? 'Other columns' : 'Same rows');
    }
    if (kind === 'text') { const x = parseText(a).messages, y = parseText(b).messages, old = new Map(x.map((m, i) => [m.name || i, m.text])); let changed = 0, added = 0; y.forEach((m, i) => { const k = m.name || i; if (!old.has(k)) added++; else { if (old.get(k) !== m.text) changed++; old.delete(k); } }); return words([changed && `${count(changed, 'text')} changed`, added && `${added} added`, old.size && `${old.size} removed`]) || 'Settings of the texts'; }
  } catch { /* the size says enough */ }
  const d = b.length - a.length; return d ? `${d > 0 ? '+' : ''}${(d / 1024).toFixed(1)} KB` : 'Changed';
}
/** [{ path, state: 'new'|'gone'|'changed', note }] for an archive; null when the file is no archive. Without an original every file is new. */
export function compareArchives(old, now) {
  const open = (d) => { if (!d) return null; const x = isYaz0(d) ? yaz0Decompress(d) : d; return isRARC(x) ? parseRARC(x).files : null; }, b = open(now); if (!b) return null; const a = open(old) || [], was = new Map(a.map((f) => [f.path.toLowerCase(), f])), out = [];
  for (const f of b) { const o = was.get(f.path.toLowerCase()); was.delete(f.path.toLowerCase()); if (!o) out.push({ path: f.path, state: 'new', note: 'New' }); else if (!sameBytes(o.data, f.data)) out.push({ path: f.path, state: 'changed', note: noteOf(f.path, o.data, f.data) }); }
  for (const f of was.values()) out.push({ path: f.path, state: 'gone', note: 'Removed' }); return out;
}

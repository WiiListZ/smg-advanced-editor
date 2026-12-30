// What the person wrote about objects: a name, a description, a category and what the options mean.
// It goes before everything else that is known (the community database, data/object-notes.js).
//   { [object]: { title, notes, group, options: { Obj_arg0: { name, text, values: [[number, label]] } } } }
// Two sets: the ones of the open mod, about the objects it adds, travel with it (mod.json); the
// person's own, about the objects of the games, stay in the settings folder.
let mine = {}, mod = {}, engine = {}, count = 0;
export function setObjectDocs(own, ofMod) { mine = own || {}; mod = ofMod || {}; count++; }
/** What an engine used by the mod says about the objects it adds or changes: used where nobody wrote anything. */
export function setEngineDocs(docs) { engine = docs || {}; count++; }
/** Changes when anything is written. */
export const docsVersion = () => count;
export const docOf = (name) => (mod[name] || mine[name] ? { ...mine[name], ...mod[name] } : null);
/** The same, or what the engine of the mod says. */
export const infoOf = (name) => (mod[name] || mine[name] || engine[name] ? { ...engine[name], ...mine[name], ...mod[name], options: { ...engine[name]?.options, ...mine[name]?.options, ...mod[name]?.options } } : null);
export const allDocs = () => ({ ...mine, ...mod });
/** What option `i` means, as in data/fields.js: [name, explanation, [[value, label]]]. */
export function docArg(name, i) { const o = infoOf(name)?.options?.[`Obj_arg${i}`]; return o?.name ? [o.name, o.text || '', o.values?.length ? [...(o.values.some(([v]) => v === -1) ? [] : [[-1, 'Normal']]), ...o.values] : undefined] : null; }

/** Categories the person made: their id is "=" and the name. */
export const ownGroup = (name) => `=${name.trim().slice(0, 40)}`;
export const ownGroups = () => [...new Set(Object.values(allDocs()).map((d) => d.group).filter((g) => g?.[0] === '='))].sort();

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : undefined);
/** One entry with only what is understood, or null when nothing is left. */
export function cleanDoc(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null; const out = {};
  for (const [k, max] of [['title', 120], ['notes', 8000], ['group', 41]]) { const v = str(d[k], max); if (v?.trim()) out[k] = v; }
  const options = {}; for (const [k, o] of Object.entries(d.options || {})) {
    if (!/^Obj_arg[0-7]$/.test(k) || !o || typeof o !== 'object') continue; const name = str(o.name, 120); if (!name?.trim()) continue; const values = (Array.isArray(o.values) ? o.values : []).filter((x) => Array.isArray(x) && Number.isInteger(x[0]) && typeof x[1] === 'string').map(([v, l]) => [v, l.slice(0, 200)]);
    options[k] = { name, ...(str(o.text, 4000) ? { text: str(o.text, 4000) } : {}), ...(values.length ? { values } : {}) };
  }
  if (Object.keys(options).length) out.options = options; return Object.keys(out).length ? out : null;
}
const FORMAT = 'smg-object-descriptions';
export const exportDocs = (docs = allDocs()) => JSON.stringify({ format: FORMAT, version: 1, objects: Object.fromEntries(Object.entries(docs).sort(([a], [b]) => a.localeCompare(b))) }, null, 2);
/** The entries of a file made by exportDocs. */
export function importDocs(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('This is not a JSON file'); }
  if (j?.format !== FORMAT || !j.objects || typeof j.objects !== 'object') throw new Error('This file does not hold descriptions of objects');
  const out = {}; for (const [n, d] of Object.entries(j.objects)) { const c = /^[\w-]{1,80}$/.test(n) && cleanDoc(d); if (c) out[n] = c; } return out;
}

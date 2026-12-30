// The names players know: galaxies, stars and zones, read from the game's own text, and object
// names from the community database (when downloaded) or made readable from the internal name.
import { plainText } from '../formats/text.js';
import { OBJECT_NOTES } from '../data/object-notes.js';
import { OWN } from '../data/own-objects.js';
import { infoOf } from '../data/object-docs.js';

/** Folders with one language of text each, e.g. "UsEnglish". */
export async function listLanguages(game) {
  const re = /^(Us|Eu|Jp|Kr|As|Tw|Cn)[A-Z]\w+$/, dir = game.id === 'smg2' ? 'LocalizeData' : '';
  return (await game.list(dir)).filter((f) => f.dir && re.test(f.path)).map((f) => f.path);
}
export const pickLanguage = (list, wanted) => (list.includes(wanted) ? wanted : list.find((l) => /English$/.test(l)) || list[0] || null);
export const messageFolder = (game, lang) => (game.id === 'smg2' ? `LocalizeData/${lang}/MessageData` : `${lang}/MessageData`);

/** Every message of a message archive with its name: [{ file, index, name, message }]. */
export function messagesOf(doc) {
  const out = [], ids = doc.files.find((f) => /messageid\.tbl$/i.test(f.path)), names = new Map();
  if (ids) for (const r of doc.table(ids.path).rows) names.set(r.Index, r.MessageId);
  for (const f of doc.files) if (/\.(bmg|msbt)$/i.test(f.path)) { const t = doc.text(f.path); t.messages.forEach((m, i) => out.push({ file: f.path, text: t, index: i, name: m.name ?? names.get(i) ?? `#${i}`, message: m })); }
  return out;
}
export async function loadNames(game, lang) {
  const names = { galaxies: new Map(), stars: new Map() };
  if (!lang) return names;
  const doc = await game.archive(`${messageFolder(game, lang)}/${game.id === 'smg2' ? 'SystemMessage' : 'Message'}.arc`).catch(() => null);
  if (!doc) return names;
  for (const { name, message } of messagesOf(doc)) {
    const m = name.match(/^(GalaxyName|ScenarioName)_(.+)$/); if (!m) continue;
    (m[1] === 'GalaxyName' ? names.galaxies : names.stars).set(m[2], plainText(message.text));
  }
  return names;
}
export const spaced = (s) => s.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2').replace(/([A-Za-z])(\d+)/g, '$1 $2').replace(/\b([23]) D\b/g, '$1D');
export const zoneTitle = (name) => spaced(name.replace(/(Zone|Galaxy)$/, ''));

let db = null;
export function setObjectDatabase(data) {
  db = data && Array.isArray(data.Objects) ? { objects: new Map(data.Objects.map((o) => [o.InternalName, o])), classes: new Map((data.Classes || []).map((c) => [c.InternalName, c])), categories: new Map((data.Categories || []).map((c) => [c.Key, c.Description])) } : null;
}
export const hasDatabase = () => !!db;
/** What is known about an object: { title, notes, category, group, className, fields }. What the person wrote comes first. */
export function objectInfo(name, game = 'smg2') { const i = known(name, game), d = infoOf(name); return d ? { ...i, title: d.title || i.title, notes: d.notes || i.notes, own: d.group } : i; }
/** The same without what the person wrote. from: where it was found (community, editor, mod or nothing). */
export const known = (name, game = 'smg2') => { const i = found(name, game); return { ...i, from: OWN.has(name) ? 'mod' : db?.objects.has(name) ? 'community' : OBJECT_NOTES[name] ? 'editor' : '' }; };
function found(name, game) {
  const script = OWN.get(name); if (script) return { title: script.title, notes: script.notes || 'Made with one of your scripts.', category: '', group: 'scripts', className: 'Lua script', fields: null };
  // A unique copy (new-model.js) is known by what it was made from.
  const from = /^(.+?)Own(Sky)?(\d*)$/.exec(name || ''); if (from && !db?.objects.has(name)) { const i = objectInfo(from[1] + (from[2] || ''), game); return { ...i, title: `${i.title} (unique${from[3] ? ` ${from[3]}` : ''})` }; }
  const o = db?.objects.get(name), cls = o && db.classes.get(game === 'smg2' ? o.ClassNameSMG2 : o.ClassNameSMG1), own = OBJECT_NOTES[name];
  return { title: o?.Name || own?.[0] || spaced(name), notes: o?.Notes || own?.[1] || cls?.Notes || '', category: o ? db.categories.get(o.Category) || o.Category : '', group: o?.Category || '', className: (o && (game === 'smg2' ? o.ClassNameSMG2 : o.ClassNameSMG1)) || '', fields: cls?.Parameters || cls?.Properties || null, games: o?.Games };
}
/** Objects the community database knows for a game: [{ name, group, list }]. */
export function databaseObjects(game) { const bit = game === 'smg2' ? 2 : 1; return db ? [...db.objects.values()].filter((o) => o.Games & bit).map((o) => ({ name: o.InternalName, group: o.Category, list: String(game === 'smg2' ? o.ListSMG2 : o.ListSMG1) })) : []; }

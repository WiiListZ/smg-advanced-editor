// How Galaxy 2 shares out its memory while a galaxy is played: a part for the files of its objects (FileCacheSize) and the
// rest for what goes on. Some galaxies do not fit in the usual shares and have a row of their own in HeapSizeExcept: under
// another name they would run out of memory while they load, so a copy takes the row along. Galaxy Level Engine starts
// with an empty table, and it does not keep the common objects in memory for good any more: that leaves about 9 MB more to
// share out, and every galaxy has to load those objects for itself. There each galaxy gets a bigger part for its files.
import { parseRARC } from '../formats/rarc.js';
import { newRow } from '../formats/bcsv.js';
import { Archive } from './game.js';
import { weightProblems } from './galaxy-weight.js';

const PATH = 'ObjectData/SystemDataTable.arc', USUAL = 0xB80000 /* 11.5 MB */, MORE = 0x800000 /* 8 MB */;
const low = (s) => String(s).toLowerCase(), rowOf = (t, name) => t?.rows.find((r) => low(r.GalaxyName) === low(name)), listing = (names) => (names.length < 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`);
const tableIn = (doc) => (doc?.files.some((f) => /^HeapSizeExcept\.bcsv$/i.test(f.path)) ? doc.table('HeapSizeExcept.bcsv') : null);
const first = new WeakMap(); // game → the table of the disc
async function originalOf(game) { if (!first.has(game)) { const raw = await game.readOriginal(PATH).catch(() => null); if (!raw) return null; first.set(game, tableIn(new Archive(game, PATH, parseRARC(raw)))); } return first.get(game); }
const scenarioOnDisc = async (game, name) => { const raw = await game.readOriginal(`StageData/${name}/${name}Scenario.arc`).catch(() => null); return raw ? new Archive(game, '', parseRARC(raw)) : null; };
const zonesIn = (sc, name) => { const f = sc?.files.find((x) => /zonelist\.bcsv$/i.test(x.path)); return f ? sc.table(f.path).rows.map((r) => low(r.ZoneName)).filter((z) => z !== low(name)) : []; };
/** With the engine: what a galaxy had in the original, and the room for the common objects. */
const roomier = (t, row) => ({ ...Object.fromEntries(t.fields.filter((f) => f.name !== 'GalaxyName').map((f) => [f.name, -1])), ...row, FileCacheSize: (row?.FileCacheSize > 0 ? row.FileCacheSize : USUAL) + MORE });
/** The shares of galaxies: pairs of [galaxy, the one it is like]. '' is for a new one that is like no other, null for what the disc has under its own name. least: a share that is larger already stays. One undo step. */
export async function shareMemory(game, pairs, { engine = false, least = false } = {}) {
  if (game.id !== 'smg2') return; const t = tableIn(await game.archive(PATH).catch(() => null)), old = await originalOf(game); if (!t) return; const next = [];
  for (const [name, like] of pairs) {
    const of = like ?? name; let from = (like && low(like) !== low(name) && rowOf(t, like)) || null; if (!from) { from = rowOf(old, of) || null; if (engine) from = like !== null || (await scenarioOnDisc(game, name)) ? roomier(t, from) : null; }
    const now = rowOf(t, name); if (least && from && now?.FileCacheSize > from.FileCacheSize) from = { ...from, FileCacheSize: now.FileCacheSize }; if (from ? !now || t.fields.some((f) => f.name !== 'GalaxyName' && now[f.name] !== from[f.name]) : now) next.push([name, from && { ...from }]);
  }
  if (next.length) game.edit(next.length === 1 ? `Memory of ${next[0][0]}` : 'Memory of the galaxies', [t], () => { for (const [name, from] of next) { t.rows = t.rows.filter((r) => low(r.GalaxyName) !== low(name)); if (from) t.rows.push(newRow(t, { ...from, GalaxyName: name })); } });
}
const parts = new WeakMap(); // game → Map(galaxy of the disc → its zones)
/** The zones of a galaxy, in lower case. */
const zonesNow = async (game, n) => new Set(zonesIn(await game.peek(`StageData/${n}/${n}Scenario.arc`).catch(() => null), n));
/** Another galaxy may stand under the name of an original one: it is still that one only with the zones it had. */
const isStill = async (game, n) => { const z = zonesIn(await scenarioOnDisc(game, n), n), now = await zonesNow(game, n); return z.length > 0 && z.every((x) => now.has(x)); };
/** The galaxy of the disc that this one is, or was copied from: a copy has all of its zones. null: none. */
async function comesFrom(game, name, old, all) {
  let known = parts.get(game); if (!known) parts.set(game, (known = new Map())); const disc = (all ? await game.list('StageData', false).catch(() => []) : []).filter((f) => f.dir && /galaxy$/i.test(f.path)).map((f) => f.path);
  for (const n of new Set([...old.rows.map((r) => r.GalaxyName), ...disc])) if (!known.has(n)) known.set(n, zonesIn(await scenarioOnDisc(game, n), n));
  const zones = await zonesNow(game, name), from = new Set([...old.rows.map((r) => r.GalaxyName), ...disc]); return [...known].filter(([n, z]) => from.has(n) && z.length && z.every((x) => zones.has(x))).sort((a, b) => b[1].length - a[1].length)[0]?.[0] || null;
}
/** Galaxies of the mod that need a row and have none. galaxies: those that can be played. */
export async function memoryProblems(game, { galaxies, titleOf, engine = false }) {
  if (game.id !== 'smg2') return []; const old = await originalOf(game), t = old && tableIn(await game.peek(PATH).catch(() => null)); if (!t) return [];
  const without = galaxies.filter((n) => !rowOf(t, n) && game.modFiles.has(`stagedata/${low(n)}/${low(n)}scenario.arc`)), lost = [], copies = [];
  for (const n of without) { if (engine ? rowOf(old, n) || (await scenarioOnDisc(game, n)) : rowOf(old, n) && (await isStill(game, n))) lost.push([n, null]); else copies.push(n); }
  // A copy made elsewhere, or before the editor knew.
  for (const n of copies) { const like = await comesFrom(game, n, old, engine); if (like) lost.push([n, like]); }
  if (!lost.length) return []; const names = lost.map(([n]) => titleOf(n)), one = names.length === 1;
  return [{ level: 'error', stops: true, title: one ? `${names[0]} does not have the memory it needs` : `${names.length} galaxies do not have the memory they need`, text: `${one ? '' : `${listing(names)}. `}${engine ? `Galaxy Level Engine shares out the memory in another way than the original. Without a share of ${one ? 'its' : 'their'} own` : `The original game gives ${one ? 'this galaxy' : 'these galaxies'} other shares of the memory than the rest. Without them`} it can run out while the galaxy loads.`, items: [], fix: { label: 'Give the memory', run: () => shareMemory(game, lost, { engine, least: true }) }, where: 'galaxies' }];
}
/** Whether the models of a galaxy fit in its share. name: how to call it when it is not the open one. */
export async function roomProblems(game, stage, { titleOf, objectTitle, engine = false, name = '' }) {
  if (game.id !== 'smg2') return []; const id = stage.name, old = await originalOf(game), t = old && tableIn(await game.peek(PATH).catch(() => null)); if (!t) return []; const row = rowOf(t, id), size = (r) => (r?.FileCacheSize > 0 ? r.FileCacheSize : USUAL);
  const like = (await scenarioOnDisc(game, id)) && ((await isStill(game, id)) || !(await zonesNow(game, id)).size) ? id : await comesFrom(game, id, old, true);
  const give = async (kb) => { const table = tableIn(await game.archive(PATH)); game.edit(`Memory of ${titleOf(id)}`, [table], () => { const r = rowOf(table, id); if (r) r.FileCacheSize = kb * 1024; else table.rows.push(newRow(table, { ...Object.fromEntries(table.fields.map((f) => [f.name, -1])), GalaxyName: id, FileCacheSize: kb * 1024 })); }); };
  return weightProblems(game, stage, { like, share: size(like && rowOf(old, like)) / 1024, have: Math.floor((row ? size(row) : size(like && rowOf(old, like)) + (engine ? MORE : 0)) / 1024), give, extra: engine ? MORE / 1024 : 0, name, title: name || titleOf(id), titleOf: objectTitle });
}
/** Changes with the files of the objects: what was found in a galaxy holds only as long as they stay as they are. */
export const roomSign = (game) => [...(game.overlay?.files || [])].filter(([k]) => k.startsWith('objectdata/')).map(([k, f]) => `${k}|${f.size}|${f.time}`).join() + [...game.docs].filter(([k, d]) => k.startsWith('objectdata/') && (d?.dirty || d?.created)).map(([k, d]) => `${k}|${d.revision}`).join();

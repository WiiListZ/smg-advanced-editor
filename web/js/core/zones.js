// The zones of a galaxy: a new one, a copy of one, one the game already has, one made this galaxy's own, and taking
// one out. A zone is its archives, a name in the galaxy's list, a column of the star table and the place where it stands.
import { addColumn, buildBCSV, hashName, hashOf, newRow, parseBCSV, registerNames, removeColumn, T_INT } from '../formats/bcsv.js';
import { emptyMap } from './make-galaxy.js';
import { change, component, openLanguages } from './messages.js';
import { listLanguages, messageFolder } from './names.js';
import { layerBit, listStages, Zone } from './stage.js';

const PARTS = ['Map', 'Design', 'Sound', 'Light', 'Demo', 'Ghost', 'UseResource', 'ZoneInfo'], low = (s) => String(s).toLowerCase(), nameOf = (p) => p.split('/').pop();
const pathsOf = (game, zone) => (game.id === 'smg1' ? [`StageData/${zone}.arc`] : PARTS.map((p) => `StageData/${zone}/${zone}${p}.arc`));
/** The game has room for the names of 24 zones, the galaxy itself among them, and for 24 places where they stand. */
export const MOST_ZONES = 24;
/** A name for the files, from what the person writes: "Snowy hill" → SnowyHillZone. */
export const zoneNameFor = (title) => { const s = title.normalize('NFD').replace(/[^\w\s]/g, '').replace(/zone\s*$/i, '').split(/[\s_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('').replace(/^\d+/, ''); return s ? `${s}Zone` : ''; };
/** What is wrong with the name of a new zone, or null. */
export async function zoneProblem(game, name) { if (!/^[A-Za-z]\w*Zone$/.test(name)) return 'Write a name with letters and digits.'; if (name.length > 33) return 'The name is too long.'; const all = await listStages(game), same = (z) => low(z.name) === low(name); return all.galaxies.some(same) || all.zones.some(same) || (await game.exists(pathsOf(game, name)[0])) ? 'There is already a zone with this name.' : null; }
/** A free name like this one: PearZone → Pear2Zone. */
export async function freeZoneName(game, name) { const base = name.replace(/Zone$/i, '').replace(/\d+$/, (d) => (d.length > 2 ? d : '')); for (let i = 2; ; i++) { const n = `${base.slice(0, 27)}${i}Zone`; if (!(await zoneProblem(game, n))) return n; } }
/** Which galaxies use each zone: Map(zone in lower case → [{ galaxy, mask }]), mask being the layers it shows in the first star. */
export async function zoneUsers(game) {
  const out = new Map(); for (const { name } of (await listStages(game)).galaxies) {
    const sc = await game.peek(`StageData/${name}/${name}Scenario.arc`).catch(() => null), list = sc?.files.find((f) => /zonelist\.bcsv$/i.test(f.path)), stars = sc?.files.find((f) => /scenariodata\.bcsv$/i.test(f.path)); if (!list || !stars) continue;
    const first = sc.table(stars.path).rows[0]; for (const { ZoneName: z } of sc.table(list.path).rows) if (low(z) !== low(name)) out.set(low(z), [...(out.get(low(z)) || []), { galaxy: name, mask: first?.[z] ?? 0 }]);
  }
  return out;
}

// ---- Files. Each of these prepares what has to be read first and returns what does the change, for one step to undo.
const renamed = (s, from, to) => s.replace(new RegExp(from, 'gi'), to);
async function copyFiles(game, from, to) {
  const copies = []; for (const [i, path] of pathsOf(game, from).entries()) { const doc = await game.archive(path).catch(() => null); if (doc?.files.length) copies.push([doc, game.newArchive(pathsOf(game, to)[i])]); }
  if (!copies.length) throw new Error(`${from} has no files to copy`);
  return () => game.edit('Copy a zone', copies.map(([, d]) => d), () => {
    for (const [doc, copy] of copies) {
      doc.flush(); Object.assign(copy.arc, { root: doc.arc.root, compressed: doc.arc.compressed, keepSync: doc.arc.keepSync }); copy.arc.folders = doc.arc.folders.map((f) => (typeof f === 'string' ? renamed(f, from, to) : { ...f })); copy.arc.files = doc.files.map((f) => ({ ...f, path: renamed(f.path, from, to), data: f.data.slice() })); copy.tables.clear();
      if (/UseResource\.arc$/i.test(copy.path)) for (const f of copy.files) { const t = copy.table(f.path); if (t.has('ResourceName')) for (const r of t.rows) { const n = renamed(String(r.ResourceName), from, to); if (n !== r.ResourceName) { r.ResourceName = n; t.changed = true; } } }
    }
  });
}
/** What its characters say goes along. Galaxy 2 has a text archive for each zone; Galaxy 1 one for everything, with the name of the zone in that of every message. */
async function copyTexts(game, from, to) {
  const langs = await listLanguages(game), jobs = [];
  if (game.id === 'smg2') { const docs = []; for (const l of langs) { const doc = await game.archive(`${messageFolder(game, l)}/${from}.arc`).catch(() => null); if (doc?.files.length) docs.push([doc, game.newArchive(`${messageFolder(game, l)}/${to}.arc`)]); }
    if (docs.length) jobs.push(() => game.edit('Copy the words of a zone', docs.map(([, d]) => d), () => { for (const [doc, copy] of docs) { doc.flush(); Object.assign(copy.arc, { root: renamed(String(doc.arc.root), from, to), compressed: doc.arc.compressed, keepSync: doc.arc.keepSync }); copy.arc.folders = doc.arc.folders.slice(); copy.arc.files = doc.files.map((f) => ({ ...f, path: renamed(f.path, from, to), data: f.data.slice() })); copy.tables.clear(); copy.texts.clear(); } })); }
  else if (langs.length) { const doc = await game.archive(`${messageFolder(game, langs[0])}/Message.arc`).catch(() => null), inner = doc?.files.find((f) => /\.bmg$/i.test(f.path))?.path; if (inner) { await openLanguages(game, langs[0], doc); const own = new RegExp(`^${from}_`, 'i'); jobs.push(() => change(game, doc, inner, 'Copy the words of a zone', (w) => {
    const of = new Map(); for (let i = 0, n = w.messages.length; i < n; i++) { const name = w.nameOf(i); if (own.test(name) && w.find(name.replace(own, `${to}_`)) < 0) of.set(i, w.add(name.replace(own, `${to}_`), w.messages[i].text, w.messages[i])); } if (!of.size || !w.flow) return;
    // The conversations those messages are in, with the steps between them.
    const f = w.flow, nodes = component(f, f.nodes.flatMap((n, i) => (n.type === 'message' && of.has(n.message) ? [i] : []))), at = new Map(nodes.map((n, i) => [n, f.nodes.length + i])), go = (t) => (t >= 0 ? at.get(t) ?? t : t); if (!nodes.length) return;
    for (const i of nodes) { const n = { ...f.nodes[i] }; if (n.type === 'message') n.message = of.get(n.message) ?? n.message; for (const k of ['next', 'yes', 'no']) if (k in n) n[k] = go(n[k]); if (n.more) n.more = n.more.map(go); f.nodes.push(n); } w.flowChanged = true;
  })); } }
  return jobs;
}
/** Galaxy 1 keeps the light numbers of every zone in one archive. */
async function copyLight(game, from, to) {
  if (game.id !== 'smg1') return []; const doc = await game.archive('ObjectData/LightData.arc').catch(() => null), f = doc?.files.find((x) => low(x.path).endsWith(`light${low(from)}.bcsv`)); if (!f) return [];
  return [() => game.edit('Copy the lights of a zone', [doc], () => { doc.flush(); doc.setFile(f.path.replace(/[^/]+$/, (n) => (n === low(n) ? `light${low(to)}.bcsv` : `Light${to}.bcsv`)), doc.file(f.path).data.slice()); })];
}
/** Only the tables, empty, as the main zone of this galaxy has them; planet: one to stand on, with its gravity. */
function blankFiles(game, stage, name, { planet = null, radius = 1000 } = {}) {
  const like = stage.main.archives.Map, doc = game.newArchive(pathsOf(game, name)[0]);
  return () => game.edit('New zone', [doc], () => {
    like.flush(); const arc = { files: like.files.filter((f) => /^jmp\/|cameraparam\.bcam$/i.test(f.path)).map((f) => ({ ...f, data: f.data.slice() })) }; emptyMap(arc, { planet, radius }, 0, true);
    const info = arc.files.find((f) => /^jmp\/List\/StageInfo$/i.test(f.path)); if (info) { const t = parseBCSV(info.data); if (t.fields.some((f) => f.name === 'StageType')) t.rows = [newRow(t, { StageType: 'Normal', Material: 'Normal' })]; info.data = buildBCSV(t); }
    const dirs = new Set(arc.files.map((f) => low(f.path.split('/').slice(0, -1).join('/')))), folder = (f) => low(typeof f === 'string' ? f : f.path);
    Object.assign(doc.arc, { root: like.arc.root, compressed: like.arc.compressed, keepSync: like.arc.keepSync, files: arc.files, folders: like.arc.folders.filter((f) => [...dirs].some((d) => d === folder(f) || d.startsWith(`${folder(f)}/`))) }); doc.tables.clear();
  });
}

// ---- In the galaxy --------------------------------------------------------------------------------------
async function known(stage, name) {
  const docs = pathsOf(stage.game, name), zone = new Zone(stage, name); for (const [i, path] of docs.entries()) { const doc = stage.game.docs.get(low(path)) || (stage.files.has(low(path)) ? await stage.game.archive(path) : null); if (doc?.files) zone.archives[stage.game.id === 'smg1' ? 'Map' : PARTS[i]] = doc; }
  zone.scan(); return zone;
}
function enlist(game, stage, name, mask) {
  const t = stage.scenarios, list = stage.zoneList; registerNames([name]);
  game.edit(`Add ${name} to the list`, [list, t], () => {
    if (!list.rows.some((r) => low(r.ZoneName) === low(name))) list.rows.push(newRow(list, { ZoneName: name }));
    const old = t.fields.find((f) => hashOf(f.name) === hashName(name)); if (old) removeColumn(t, old.name); addColumn(t, name, T_INT, 0); for (const r of t.rows) r[name] = mask(r) | 0;
  });
}
/** Gets ready to add a zone: name alone is one the game has; like: a copy of that one; fresh: an empty one, { planet, radius }.
 *  Returns { zone, run }: run() does it, and belongs in a history.join with the row that places the zone. */
export async function prepareZone(game, stage, { name, like = null, fresh = null, users = null }) {
  if (!stage.zoneList || !stage.scenarios) throw new Error('Only a galaxy has a list of zones');
  if (stage.zoneList.rows.some((r) => low(r.ZoneName) === low(name))) throw new Error('This galaxy already has the zone'); if (stage.zoneList.rows.length >= MOST_ZONES) throw new Error(`A galaxy can have ${MOST_ZONES} zones at most, itself included`);
  const files = fresh ? [blankFiles(game, stage, name, fresh)] : like ? [await copyFiles(game, like, name), ...(await copyTexts(game, like, name)), ...(await copyLight(game, like, name))] : [], from = like || name;
  const zone = await known(stage, name), source = like ? stage.known.get(like) || (await known(stage, like)) : zone, here = like && stage.zones.has(like) && stage.scenarios.has(like);
  // Which layers it shows: as where it comes from, or the first one that holds something.
  const used = (users || (fresh ? new Map() : await zoneUsers(game))).get(low(from))?.[0]?.mask, first = source.layers.find((l) => l !== 'Common' && source.items().some((i) => i.layer === l)), mask = fresh ? 0 : used ?? (first ? 1 << layerBit(first) : 0);
  return { zone, source, run() { for (const f of files) f(); enlist(game, stage, name, here ? (r) => r[like] : () => mask); stage.known.set(name, zone); for (const p of pathsOf(game, name)) if (game.docs.get(low(p))?.files?.length) stage.files.add(low(p)); } };
}
/** Zones that stand in more than one place of the same star. The game tells by its files which zone a thing is in, so everything lands in the first of those places. Returns [{ name, places, stars }]. */
export function twiceInStar(stage) {
  const by = new Map(); for (const i of stage.main.items('zone')) by.set(i.row.name, [...(by.get(i.row.name) || []), i]);
  return [...by].flatMap(([name, all]) => { let places = new Set(); const stars = (stage.scenarios?.rows || []).filter((r) => { const on = all.filter((i) => stage.layerOn(stage.name, i.layer, r.ScenarioNo)); if (on.length > 1) places = new Set([...places, ...on]); return on.length > 1; }).map((r) => r.ScenarioNo); return stars.length ? [{ name, places: [...places], stars }] : []; });
}
const placesOf = (stage, name) => stage.items('zone').filter((i) => low(i.row.name) === low(name));
/** Takes a zone out of the galaxy (one step). Its files stay in the game. */
export function takeZoneOut(game, stage, name, label) {
  const places = placesOf(stage, name), t = stage.scenarios, list = stage.zoneList;
  game.edit(label, [...new Set(places.map((i) => i.table)), list, t], () => { for (const { table, row } of places) table.rows.splice(table.rows.indexOf(row), 1); list.rows = list.rows.filter((r) => low(r.ZoneName) !== low(name)); const col = t.fields.find((f) => low(f.name) === low(name)); if (col) removeColumn(t, col.name); });
}
/** A copy of the zone takes its place in this galaxy: the others keep the one they had (one step). */
export async function makeZoneOwn(game, stage, name, to, label) {
  const files = [await copyFiles(game, name, to), ...(await copyTexts(game, name, to)), ...(await copyLight(game, name, to))], zone = await known(stage, to), places = placesOf(stage, name), t = stage.scenarios, list = stage.zoneList; registerNames([to]);
  game.history.join(() => {
    for (const f of files) f(); stage.known.set(to, zone); for (const p of pathsOf(game, to)) if (game.docs.get(low(p))?.files?.length) stage.files.add(low(p));
    game.edit(label, [...new Set(places.map((i) => i.table)), list, t], () => {
      for (const { row } of places) row.name = to; for (const r of list.rows) if (low(r.ZoneName) === low(name)) r.ZoneName = to;
      t.fields = t.fields.map((f) => { if (low(f.name) !== low(name)) return f; for (const r of t.rows) { r[to] = r[f.name]; delete r[f.name]; } return { ...f, name: to, hash: hashName(to) }; });
    });
  });
  return zone;
}

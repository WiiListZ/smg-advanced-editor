// Galaxy Level Engine in a mod of Galaxy 2: putting it in, galaxies made for it, and its tables.
// The engine itself is not here: its release is downloaded when asked for (src/gle.ts).
import { parseRARC, buildRARC, arcFile, setArcFile } from '../formats/rarc.js';
import { parseBCSV, buildBCSV, createTable, addColumn, newRow, registerNames, T_INT, T_SHORT, T_STRING } from '../formats/bcsv.js';
import { parseText, buildText } from '../formats/text.js';
import { CHANGED_OBJECTS, COLUMNS, GAME_FLAGS, GAME_RULES, NEW_OBJECTS, ONLY_3, QUEEN_FIX, QUIET_GIVERS, VALUES } from '../data/gle.js';
import { known, listLanguages } from './names.js';
import { createGalaxy, deleteGalaxy, sceneOf } from './make-galaxy.js';
import { hasRoom, limitsOf, mostStars, plainLimits } from './limits.js';
import { nameProblems } from './repairs.js';
import { engineFits, prepareStage } from './engine-objects.js';

export const SYSTEM = 'ObjectData/SystemDataTable.arc', PICTURES = 'ObjectData/GalaxyInfoTexture.arc';
const low = (s) => String(s).toLowerCase(), same = (a, b) => a === b || (a?.length === b?.length && !!a && a.every((x, i) => x === b[i]));
const nameOf = (path) => path.split('/').pop();

/** Is the engine in this mod? Seen from its own tables, so mods made with other tools count too. */
export async function hasGle(game) {
  if (game?.id !== 'smg2' || !game.modFiles.has(low(SYSTEM))) return false; const doc = await game.archive(SYSTEM).catch(() => null); return !!doc && ['SavePointList.bcsv', 'GameSettings.bcsv', 'GalaxyOrderList.bcsv'].every((n) => doc.file(n));
}

const has = (version) => (n) => version > 2 || !ONLY_3.objects.includes(n);
/** The objects this version of the engine adds, for known-objects.js. */
export const engineObjects = (version = 3) => Object.fromEntries(Object.entries(NEW_OBJECTS).filter(([n]) => has(version)(n)));
/** What it says about objects, for object-docs.js. */
export function engineDocs(version = 3) {
  const out = {}; for (const [n, [, d]] of Object.entries(engineObjects(version))) out[n] = d;
  for (const [n, { extra, ...d }] of Object.entries(CHANGED_OBJECTS)) if (has(version)(n)) out[n] = extra ? { ...d, notes: [known(n).notes, extra].filter(Boolean).join('\n') } : d; return out;
}
/** Is the code of the engine among the memory patches of the mod? The tables alone do nothing. */
export const hasEngineCode = (game, info) => engineCode(game, info) > 0;
// Places in the code that only one version of the engine changes, the same in every region.
const MARKS = [[3, 0x8001b9e0], [1, 0x80023974], [2, 0x804c8dd4]];
/** The places in memory the mod writes to. */
export const codePlaces = (game, info) => new Set(game?.overlay?.patches ? game.overlay.patches.flatMap((p) => p.items).filter((x) => x.tag === 'memory').map((x) => Number(x.attrs.offset)) : [...`${info?.gle?.patches || ''}\n${info?.patches || ''}`.matchAll(/offset=["'](0x[\da-f]+)["']/gi)].map((m) => Number(m[1])));
/** Which version of the engine the memory patches of the mod are: 3, 2, 1, or 0 when it has none. */
export function engineCode(game, info) { const at = codePlaces(game, info); return MARKS.find(([, a]) => at.has(a))?.[0] || 0; }
/** Memory lines that put a mistake of the engine right, when the mod has it. places: see codePlaces. */
export const mendLines = (places) => (places.has(QUEEN_FIX.mark) && !places.has(QUEEN_FIX.done) ? QUEEN_FIX.lines.map(([at, value]) => `<memory offset="0x${at.toString(16).toUpperCase()}" value="${value}" />`) : []);
/** The version a mod was made with, from its code or, without it, from its tables. 0: it does not use the engine. */
export async function engineVersion(game, info) {
  if (game?.id !== 'smg2' || !game.modFiles.has(low(SYSTEM))) return 0; const doc = await game.archive(SYSTEM).catch(() => null); if (!doc?.file('GalaxyOrderList.bcsv')) return 0;
  return engineCode(game, info) || (!doc.file('SavePointList.bcsv') ? 1 : game.modFiles.has('objectdata/ticofatstarpiece.arc') ? 3 : 2);
}

// ---- Putting it into a mod -----------------------------------------------------------------------
// Texts: those of the engine, with the words the mod had changed and the messages it had added.
function mergeText(theirs, mine, old) {
  const t = parseText(theirs), m = parseText(mine), before = new Map((old ? parseText(old).messages : []).map((x) => [x.name, x.text])), at = new Map(t.messages.map((x) => [x.name, x])); let n = 0;
  for (const x of m.messages) { if (before.get(x.name) === x.text) continue; const y = at.get(x.name); if (y) { if (y.text !== x.text) { y.text = x.text; n++; } } else if (!before.has(x.name)) { t.messages.push({ ...x }); n++; } }
  return n ? buildText(t) : theirs;
}
/** One archive of the engine over the same one of the mod. Returns { data, lost: files of the mod that could not be kept }. */
export function mergeArchive(path, theirs, mine, old) {
  if (!mine) return { data: theirs, lost: [] };
  const a = parseRARC(theirs), b = parseRARC(mine), c = old ? parseRARC(old) : null, pictures = low(path) === low(PICTURES), lost = [];
  for (const f of b.files) {
    const was = c && arcFile(c, f.path), now = arcFile(a, f.path), touched = !was || !same(was.data, f.data);
    if (pictures) { if (!now) a.files.push(f); else if (touched) now.data = f.data; continue; } // the engine's own file only has the pictures of locked galaxies
    if (!touched) continue;
    if (!now) { if (!was) setArcFile(a, f.path, f.data); else lost.push(f.path); }
    else if (was && same(now.data, was.data)) now.data = f.data;
    else if (/\.msbt$/i.test(f.path)) now.data = mergeText(now.data, f.data, was?.data);
    else if (!same(now.data, f.data)) lost.push(f.path);
  }
  // A locked galaxy's picture is found by the start of its name: it must come after the galaxy's own.
  if (pictures) { const locked = (f) => /^1?unknowngalaxy/i.test(nameOf(f.path)); a.files = [...a.files.filter((f) => !locked(f)), ...a.files.filter(locked)]; }
  return { data: buildRARC(a), lost };
}
/** release: { files: [path], read(path) → bytes, keep(path, bytes) for the mod's own files that change }. Writes into the mod; returns { files, lost: [text] }. */
export async function installGle(game, release, onStep = null) {
  const have = await listLanguages(game), lost = [], done = [];
  for (const path of release.files) {
    const lang = path.match(/^LocalizeData\/([^/]+)\//i)?.[1]; if (lang && have.length && !have.some((l) => low(l) === low(lang))) continue;
    onStep?.(path, done.length / release.files.length); const theirs = await release.read(path); if (!theirs) throw new Error(`${path} is missing from the release`);
    const isSystem = low(path) === low(SYSTEM), old = /\.arc$/i.test(path) ? await game.readOriginal(path) : null, mine = old || game.modFiles.has(low(path)) ? await game.read(path) : null;
    const own = release.keep && game.modFiles.has(low(path)) ? await game.read(path) : null; if (own) await release.keep(path, own);
    if (!/\.arc$/i.test(path) || isSystem) { await game.put(path, theirs); done.push(path); continue; }
    const r = mergeArchive(path, theirs, mine, old); lost.push(...r.lost.map((f) => `${path}/${f}`)); await game.put(path, r.data); done.push(path);
  }
  return { files: done, lost };
}

// ---- Galaxies the game knows ----------------------------------------------------------------------
const FOLDER = 'ScenarioData', PLACES = /^(FileSelect)$/i;
/** Names in the ScenarioData folder: only these galaxies exist for the engine. */
export async function registered(game) {
  const out = new Map(); for (const f of await game.list(FOLDER)) if (!f.dir && /\.reg$/i.test(f.path)) out.set(low(f.path.slice(0, -4)), f.path.slice(0, -4)); return [...out.values()].filter((n) => !PLACES.test(n));
}
const hasFileSelect = async (game) => (await game.list(FOLDER)).some((f) => low(f.path) === 'fileselect.reg');
export async function register(game, galaxy, on = true) { if (on) { if (!(await registered(game)).some((n) => low(n) === low(galaxy))) await game.put(`${FOLDER}/${galaxy}.reg`, new Uint8Array(0)); } else await game.removeOwn([`${FOLDER}/${galaxy}.reg`]); }

const tableOf = (doc, name) => { const f = doc?.files.find((x) => low(nameOf(x.path)) === low(name) || low(nameOf(x.path)) === `${low(name)}.bcsv`); return f ? doc.table(f.path) : null; };
/** The start points of a galaxy: [{ zone, no }], those of the galaxy itself first (zone ''). */
export async function startsOf(game, galaxy) {
  const sc = await game.peek(`StageData/${galaxy}/${galaxy}Scenario.arc`).catch(() => null), list = sc?.files.find((f) => /zonelist\.bcsv$/i.test(f.path)), zones = [galaxy, ...(list ? sc.table(list.path).rows.map((r) => r.ZoneName) : [])], out = [];
  for (const z of [...new Set(zones)]) { const map = await game.peek(`StageData/${z}/${z}Map.arc`).catch(() => null); for (const f of map?.files || []) if (/^jmp\/Start\/[^/]+\/StartInfo$/i.test(f.path)) for (const r of map.table(f.path).rows) { const zone = z === galaxy ? '' : z; if (!out.some((s) => s.zone === zone && s.no === (r.MarioNo ?? 0))) out.push({ zone, no: r.MarioNo ?? 0 }); } }
  return out.sort((a, b) => (a.zone > b.zone ? 1 : a.zone < b.zone ? -1 : 0) || a.no - b.no);
}
/** Is the galaxy in the form the engine reads? */
export const isGleGalaxy = (stage) => !!stage?.galaxyInfo?.has('Type') && !!tableOf(stage.main?.archives.Map, 'ScenarioSettings');
const defaultsOf = { StageInfo: () => ['OnExit', 'OnDeath', 'OnGameOver', 'OnStarGet'].map((Type) => ({ Type, ScenarioNo: -1, Param00Int: -1 })) };
const make = (name, rows = defaultsOf[name]?.() || []) => createTable(COLUMNS[name], rows);
/** The rows of GalaxyInfo a new galaxy starts with. */
export const infoRows = ({ stars = 1, mode = 0, page = 1, medal = false } = {}) => {
  const row = (Type, Param00Int, more = {}) => ({ Type, Param00Int, Param00Str: '', PowerStarNum: 0, FlagName1: '', RequireScenarioName1: '', ...more });
  return [...Array.from({ length: Math.max(stars, 1) }, (_, i) => row('Unlock', i + 1)), row('TopNo', stars > 4 ? Math.ceil(stars / 2) : Math.max(stars, 1)), row('Mode', mode), row('NoTicoCoin', medal ? 0 : 1), row('PageNumber', page)];
};
const LISTS = ['ChangeSceneListInfo', 'ScenarioSettings', 'StageInfo'];
/** Puts the three lists of the engine into the Map archive of a zone, in place of the game's own. */
function putLists(arc, rules = null) {
  arc.files = arc.files.filter((f) => !/^jmp\/List\//i.test(f.path)); for (const n of LISTS) arc.files.push({ path: `jmp/List/${n}`, data: (n === 'ScenarioSettings' && rules) || buildBCSV(make(n)), flags: 0x11, id: 0 });
}
function convertScenarios(arc, { stars = null, mode = 0 } = {}) {
  const sd = arc.files.find((f) => /scenariodata\.bcsv$/i.test(f.path)), t = parseBCSV(sd.data), hasMedal = t.rows.some((r) => r.Comet);
  if (!t.fields.some((f) => f.name === 'PowerStarColor')) addColumn(t, 'PowerStarColor', T_INT, 0);
  for (const r of t.rows) { if (r.PowerStarType === 'Green') { r.PowerStarType = 'Seeker'; r.PowerStarColor = 2; } }
  sd.data = buildBCSV(t); const gi = arc.files.find((f) => /galaxyinfo\.bcsv$/i.test(f.path)), rows = infoRows({ stars: stars ?? Math.max(...t.rows.map((r) => r.ScenarioNo), 1), mode, medal: hasMedal });
  // The green stars came when everything else was done: they wait for the other stars of the galaxy.
  const normal = t.rows.filter((r) => r.PowerStarType !== 'Seeker').length; if (normal && normal < t.rows.length) rows.find((r) => r.Type === 'TopNo').Param00Int = Math.min(4, normal);
  const data = buildBCSV(createTable(COLUMNS.GalaxyInfo, rows)); if (gi) gi.data = data; else arc.files.push({ path: 'GalaxyInfo.bcsv', data, flags: 0x11, id: 0 }); return t;
}
/** The rows of ScenarioSettings a galaxy of the game needs to go on as it was. rows: its stars. The engine takes only one row for a star, so the ones of a single star also have what goes for all. */
export function rulesOf(name, rows = []) {
  const own = GAME_RULES[Object.keys(GAME_RULES).find((n) => low(n) === low(name))] || {}, all = own[-1], out = []; if (all) out.push({ ScenarioNo: -1, ...all });
  for (const no of [...new Set([...Object.keys(own).map(Number), ...rows.filter((r) => QUIET_GIVERS.includes(r.AppearPowerStarObj)).map((r) => r.ScenarioNo)])].sort((a, b) => a - b)) if (no > 0) out.push({ ScenarioNo: no, ...all, ...own[no], ...(rows.some((r) => r.ScenarioNo === no && QUIET_GIVERS.includes(r.AppearPowerStarObj)) ? { NoStarChance: 1 } : {}) });
  return out;
}
const ruleTable = (name, rows) => { const t = make('ScenarioSettings'); t.rows = rulesOf(name, rows).map((v) => newRow(t, v)); return buildBCSV(t); };
/** Turns an open galaxy of the game into one of the engine (one undo step). */
export function convertStage(game, stage) {
  const zones = [...stage.zones.values()].map((z) => z.archives.Map).filter((d) => d && !tableOf(d, 'ScenarioSettings')), docs = [...new Set([stage.scenarioDoc, ...zones])];
  game.edit(`Prepare ${stage.name} for Galaxy Level Engine`, docs, () => {
    if (!stage.galaxyInfo?.has('Type')) { stage.scenarioDoc.flush(); convertScenarios(stage.scenarioDoc.arc); stage.scenarioDoc.tables.clear(); }
    for (const d of zones) { d.flush(); putLists(d.arc, d === stage.main.archives.Map ? ruleTable(stage.name, stage.scenarios?.rows) : null); for (const k of [...d.tables.keys()]) if (k.startsWith('jmp/list/')) d.tables.delete(k); }
  });
}

// ---- New galaxies ------------------------------------------------------------------------------------
/** A galaxy in the form the engine reads, known to the game (see createGalaxy). */
export const createGleGalaxy = async (game, name, v) => { const old = v.empty ? null : await game.peek(`StageData/${v.like}/${v.like}Scenario.arc`), stars = old?.files.find((f) => /scenariodata\.bcsv$/i.test(f.path)), rules = old ? ruleTable(v.like, stars ? old.table(stars.path).rows : []) : null, files = await createGalaxy(game, name, { ...v, starless: !!v.mode, engine: { scenarios: (arc, empty) => { if (empty || !parseBCSV(arc.files.find((f) => /galaxyinfo\.bcsv$/i.test(f.path)).data).fields.some((f) => f.name === 'Type')) convertScenarios(arc, { stars: empty ? Math.max(v.stars || 1, 1) : null, mode: v.mode || 0 }); }, map: (arc) => { if (!arc.files.some((f) => /^jmp\/List\/ScenarioSettings$/i.test(f.path))) putLists(arc, rules); } } }); await register(game, name); return files; };
export async function deleteGleGalaxy(game, name) { await deleteGalaxy(game, name); await register(game, name, false); }
/** Takes galaxies out of the star list: the game stops when it opens a page with one that it does not know. */
export async function unlist(game, names) { const t = (await openSystem(game)).GalaxyOrderList, gone = new Set(names.map(low)), out = t?.rows.filter((r) => gone.has(low(r.GalaxyName))) || []; if (out.length) game.edit('Take out of the star list', [t], () => { t.rows = t.rows.filter((r) => !out.includes(r)); }); return out.length; }

// ---- Tables -----------------------------------------------------------------------------------------------
/** The tables of the whole game, each { table, doc }: openSystem(game).GalaxyOrderList … */
export async function openSystem(game) {
  const doc = await game.archive(SYSTEM), out = { doc }; for (const n of ['GalaxyOrderList', 'GameEventValueTable', 'GameSettings', 'HeapSizeExcept', 'HubworldEventDataTable', 'HubworldStarReturnDataTable', 'SavePointList']) out[n] = tableOf(doc, n);
  const bgm = await game.archive('AudioRes/Info/BgmParam.arc').catch(() => null); out.TrackControl = tableOf(bgm, 'TrackControl'); return out;
}
/** A list of a zone (ChangeSceneListInfo, StageInfo, ScenarioSettings in Map; the others in ZoneInfo), or null. */
/** Lists in the ZoneInfo archive (ScenarioSwitch, SetFlagSwitch, NPCAnimeFunc) are always those of the galaxy itself, also for what is placed in its zones. */
export const zoneTable = (zone, name) => tableOf(LISTS.includes(name) ? zone?.archives.Map : zone?.archives.ZoneInfo, name);
/** Makes the list when the zone does not have it. Returns the table. */
export async function needZoneTable(game, stage, zone, name) {
  const have = zoneTable(zone, name); if (have) return have; let doc = zone.archives[LISTS.includes(name) ? 'Map' : 'ZoneInfo'];
  if (!doc) { const path = `StageData/${zone.name}/${zone.name}ZoneInfo.arc`; doc = await game.archive(path) || game.createArchive(path, { root: 'Stage', compressed: true, keepSync: true, files: [], folders: [] }); doc.created = !doc.files.length; zone.archives.ZoneInfo = doc; }
  const path = LISTS.includes(name) ? `jmp/List/${name}` : `csv/${name}.bcsv`; game.edit(`New list ${name}`, [doc], () => doc.setFile(path, buildBCSV(make(name)))); return doc.table(path);
}
/** Adds a column when the table does not have it. For use inside an edit. */
export const needColumn = (table, name) => { if (!table.has?.(name) && !table.fields.some((f) => f.name === name)) addColumn(table, name, /^(FlagName|RequireScenarioName|EventValueName|ReturnStageName|PauseStarSource|Param00Str|TicoCoinTarget)/.test(name) ? T_STRING : /^(ResultPathId|EntryPathId)$/.test(name) ? T_SHORT : T_INT, /^ReturnScenario/.test(name) ? -1 : undefined); };
/** Sets values of a row, adding the columns it needs (one undo step). */
export function setRow(game, table, row, values, label = 'Change a setting', merge) { game.edit(label, [table], () => { for (const [k, v] of Object.entries(values)) { needColumn(table, k); row[k] = v; } }, merge); }
export function addRow(game, table, values, label = 'New entry', at = table.rows.length) { let row; game.edit(label, [table], () => { for (const k of Object.keys(values)) needColumn(table, k); row = newRow(table, values); table.rows.splice(at, 0, row); }); return row; }
export const removeRow = (game, table, row, label = 'Delete an entry') => game.edit(label, [table], () => { table.rows = table.rows.filter((r) => r !== row); });

// ---- Conditions: what the engine calls progress checks --------------------------------------------------
/** Reads the conditions of a row: { stars, medals, invert, flags: [], needs: [[galaxy, star]], values: [[name, least]] }. */
export function readChecks(row) {
  const many = (base) => { const out = []; for (let i = 1; `${base}${i}` in row; i++) out.push(row[`${base}${i}`]); return out; };
  return { stars: row.PowerStarNum || 0, medals: row.TicoCoinNum || 0, invert: row.Invert === 1, flags: many('FlagName').filter(Boolean), needs: many('RequireScenarioName').filter(Boolean).map((s) => { const [g, n] = s.trim().split(/\s+/); return [g, Number(n) || 1]; }), values: many('EventValueName').map((n, i) => [n, row[`EventValue${i + 1}`] ?? 0]).filter(([n]) => n) };
}
/** The columns that hold these conditions. Those no longer used are emptied. */
export function writeChecks(row, c) {
  const out = {}; if (c.stars || 'PowerStarNum' in row) out.PowerStarNum = c.stars || 0; if (c.medals || 'TicoCoinNum' in row) out.TicoCoinNum = c.medals || 0; if (c.invert || 'Invert' in row) out.Invert = c.invert ? 1 : 0;
  const many = (base, list) => { for (let i = 1; i <= list.length || `${base}${i}` in row; i++) out[`${base}${i}`] = list[i - 1] ?? (base === 'EventValue' ? 0 : ''); };
  many('FlagName', c.flags); many('RequireScenarioName', c.needs.map(([g, n]) => `${g} ${n}`)); many('EventValueName', c.values.map((v) => v[0])); many('EventValue', c.values.map((v) => v[1])); return out;
}
export const flagTitle = (name) => GAME_FLAGS.find(([n]) => n === name)?.[1] || name;
/** What a saved value is: { id, title, text, galaxy, no, index }. */
export function readValue(name) {
  for (const [id, title, text, re] of VALUES) { const m = re.exec(name); if (!m) continue; const alone = m.length === 2; return { id, title, text, galaxy: alone ? null : m[1] ?? null, no: Number(alone ? m[1] : m[2]) || 0, index: m[3] === undefined ? null : Number(m[3]) }; }
  return { id: 'own', title: name, text: 'A value of this mod.', galaxy: null, no: 0, index: null };
}
export const valueName = (id, { galaxy = '', no = 0, index = 0 } = {}) => VALUES.find((v) => v[0] === id)[4].replace('{g}', galaxy).replace('{n}', no).replace('{i}', index);
/** The conditions in words: ['5 stars', 'Star 2 of …']. */
export function checkWords(c, titles) {
  const out = []; if (c.stars > 0) out.push(`${c.stars} ${c.stars === 1 ? 'star' : 'stars'}`); if (c.medals > 0) out.push(`${c.medals} Comet ${c.medals === 1 ? 'Medal' : 'Medals'}`);
  for (const [g, n] of c.needs) out.push(titles.star(g, n)); for (const f of c.flags) out.push(flagTitle(f)); for (const [n, v] of c.values) { const x = readValue(n); out.push(x.id === 'event' ? `cutscene ${x.no} seen` : `${titles.value(x)} is ${v} or more`); } return out;
}

// ---- What is wrong ----------------------------------------------------------------------------------------------
/** Which of these places in memory the engine writes too. places: [{ at, size, … }], patches: the <memory> lines of the engine. */
export function sharedPlaces(patches, places) {
  const taken = [...String(patches || '').matchAll(/offset=["'](0x[\da-f]+)["'][^>]*?value=["']([\da-f\s]*)["']/gi)].map((m) => { const from = Number(m[1]); return [from, from + m[2].replace(/\s/g, '').length / 2]; });
  return places.filter((p) => taken.some(([a, b]) => p.at < b && p.at + (p.size || 4) > a));
}
/** Problems of the whole game: { level, title, text, fix, where }. galaxies: every galaxy there is. info: of the open mod. makeRoom: writes the memory lines for longer tables into it. */
export async function checkGle(game, { galaxies, titleOf, info = null, region = 'E', makeRoom = null }) {
  const out = [], add = (level, title, text, fix = null, where = null) => out.push({ level, title, text, fix, where }), s = await openSystem(game), known = await registered(game), knows = (n) => known.some((k) => low(k) === low(n)), exists = (n) => galaxies.some((g) => low(g) === low(n));
  if (!(await hasFileSelect(game))) add('error', 'The screen where a file is chosen is missing', 'The game would stop after the title.', { label: 'Put it back', run: () => game.put(`${FOLDER}/FileSelect.reg`, new Uint8Array(0)) }, 'galaxies');
  const saves = s.SavePointList?.rows || [];
  if (!saves.some((r) => r.id === 0)) add('error', 'The game does not know where to begin', 'The place with the number 0 is where a new file starts. Without it, choosing a file goes back to the title.', null, 'saves');
  for (const r of saves) { if (!exists(r.GalaxyName)) add('error', `A place to save is in a galaxy that is not there`, r.GalaxyName || 'It has no galaxy.', null, 'saves'); if (r.ScenarioNo < 1) add('warning', `Saving in ${titleOf(r.GalaxyName)} needs a star number`, 'It cannot be "any star": the game would open the star menu.', null, 'saves'); }
  const ids = saves.map((r) => r.id); if (new Set(ids).size < ids.length) add('error', 'Two places to save have the same number', 'The save file only remembers the number.', null, 'saves');
  for (const n of known) if (!exists(n)) add('error', `${n} is registered but has no files`, 'The game would stop when it looks for them.', { label: 'Take it out', run: () => register(game, n, false) }, 'galaxies');
  const used = new Set([...saves.map((r) => r.GalaxyName), ...(s.GalaxyOrderList?.rows || []).map((r) => r.GalaxyName)].filter(Boolean)); for (const n of used) if (exists(n) && !knows(n)) add('error', `${titleOf(n)} is not registered`, 'The game only knows the galaxies that are.', { label: 'Register it', run: () => register(game, n) }, 'galaxies');
  const idle = galaxies.filter((n) => !knows(n) && !used.has(n) && !PLACES.test(n) && [...game.modFiles].some((k) => k.startsWith(`stagedata/${low(n)}/`))); if (idle.length) add('info', idle.length === 1 ? `${titleOf(idle[0])} is not part of your game` : `${idle.length} galaxies are not part of your game`, `${idle.length === 1 ? 'It was' : `${idle.map(titleOf).join(', ')}. They were`} changed in this mod, but the new game only opens the galaxies it was given: what you changed there cannot be played.`, null, 'galaxies');
  const most = limitsOf('smg2', true), plain = plainLimits(true), music = await Promise.all(['Multi', 'Stage'].map((n) => game.peek(`AudioRes/Info/${n}BgmInfo.arc`).then((a) => a?.table(`${n}BgmInfo.bcsv`)?.rows.length || 0).catch(() => 0)));
  if (known.length > most.galaxies) add('error', `${known.length} galaxies are registered`, `The program of the game knows ${most.galaxies} at most, beside the screen where a file is chosen.`, null, 'galaxies');
  // The tables of the original are made for less than this: lines of memory make them longer.
  const over = [known.length > plain.galaxies && `${known.length} galaxies (without them the game has room for ${plain.galaxies})`, music[0] > plain.tracks && `${music[0]} tracks (room for ${plain.tracks})`, music[1] > plain.music && `${music[1]} galaxies with music (room for ${plain.music})`].filter(Boolean);
  if (over.length && engineCode(game, info) && !hasRoom(codePlaces(game, info), region)) add('error', 'The lists of the game are too short for this mod', `It has ${over.join(', ')}. A few more memory patches make them longer.`, makeRoom && { label: 'Make room', run: makeRoom }, 'galaxies');
  if (makeRoom && mendLines(codePlaces(game, info)).length) out.push({ level: 'error', stops: true, title: 'The Queen Bee stops the game', text: 'This version of Galaxy Level Engine has a mistake: every galaxy she is in stops as it loads. A few memory patches put it right.', fix: { label: 'Mend the engine', run: makeRoom }, where: 'galaxies' });
  const scenes = await Promise.all(known.filter(exists).map(async (n) => { const name = galaxies.find((g) => low(g) === low(n)), a = await game.peek(`StageData/${name}/${name}Scenario.arc`).catch(() => null), rows = (re) => { const f = a?.files.find((x) => re.test(x.path)); return f ? a.table(f.path).rows : []; }; return sceneOf(game, name, rows(/scenariodata\.bcsv$/i), rows(/galaxyinfo\.bcsv$/i), true); })), stars = scenes.reduce((n, s) => n + s.stars.length, 0), fit = mostStars(known.length + 1, s.GameEventValueTable?.rows.length || 0);
  if (stars > fit) add('error', `All the galaxies together have ${stars} stars`, `The file of a player has room for ${fit}, with this many galaxies and saved values: the game could not save.`, null, 'galaxies');
  out.push(...(await nameProblems(game, scenes.filter((x) => low(x.name) !== 'fileselect' && x.stars.length), titleOf)));
  const values = new Set((s.GameEventValueTable?.rows || []).map((r) => r.ValueName)), missing = [];
  for (const r of s.HubworldEventDataTable?.rows || []) { const n = valueName('event', { no: r.EventNo }); if (!values.has(n) && !missing.includes(n)) missing.push(n); }
  if (missing.length) add('error', `${missing.length === 1 ? 'A cutscene of the hub has' : `${missing.length} cutscenes of the hub have`} no saved value`, 'Without it the cutscene cannot play, and the game cannot remember that it was seen.', { label: 'Add what is missing', run: () => addValues(game, s.GameEventValueTable, missing) }, 'events');
  const list = s.GalaxyOrderList?.rows || [], pages = s.GameSettings?.rows.find((r) => r.Type === 'MaxPages')?.Param00Int ?? 1, last = Math.max(0, ...list.map((r) => r.PageNumber));
  if (last > pages) add('warning', `Page ${last} of the star list is never shown`, `The settings say there ${pages === 1 ? 'is 1 page' : `are ${pages} pages`}.`, { label: `Use ${last} pages`, run: () => setRow(game, s.GameSettings, s.GameSettings.rows.find((r) => r.Type === 'MaxPages'), { Param00Int: last }) }, 'list');
  const gone = list.map((r) => r.GalaxyName).filter((n) => n && !exists(n)); if (gone.length) out.push({ level: 'error', stops: true, title: gone.length === 1 ? 'The star list has a galaxy that is not there' : `The star list has ${gone.length} galaxies that are not there`, text: `${gone.join(', ')}. The game stops when that page of the list is opened.`, fix: { label: 'Take out of the list', run: () => unlist(game, gone) }, where: 'list' });
  const spots = new Map(); for (const r of list) { if (!(r.PageNumber > 0)) continue; const k = `${r.PageNumber}|${r.GalaxyPane}`; if (spots.has(k)) add('warning', `Two galaxies are on the same line of page ${r.PageNumber}`, `${titleOf(spots.get(k))}, ${titleOf(r.GalaxyName)}`, null, 'list'); else spots.set(k, r.GalaxyName); }
  return out;
}
export function addValues(game, table, names, value = 0) { game.edit('Add saved values', [table], () => { for (const n of names) if (!table.rows.some((r) => r.ValueName === n)) table.rows.push(newRow(table, { ValueName: n, Value: value })); }); }
/** The saved values the open galaxy needs and the game does not have. */
export function missingValues(stage, table) {
  const have = new Set(table?.rows.map((r) => r.ValueName) || []), want = [], g = stage.name;
  for (const r of zoneTable(stage.main, 'ScenarioSettings')?.rows || []) { if (r.PlayAttackMan) for (const s of r.ScenarioNo > 0 ? [r.ScenarioNo] : (stage.scenarios?.rows || []).map((x) => x.ScenarioNo)) want.push(valueName('chimpLow', { galaxy: g, no: s }), valueName('chimpHigh', { galaxy: g, no: s })); if (r.RaceId > 0) want.push(valueName('raceTime', { no: r.RaceId }), valueName('raceBest', { no: r.RaceId })); }
  for (const i of stage.items('object')) { if (i.row.name === 'TicoFatCoin' && i.row.Obj_arg0 >= 0 && i.row.Obj_arg2 !== 0) want.push(valueName('lumaCoins', { galaxy: g, no: i.row.Obj_arg0 })); if (i.row.name === 'TicoFatStarPiece' && i.row.Obj_arg0 >= 0) want.push(valueName('lumaBits', { galaxy: g, no: i.row.Obj_arg0 })); }
  return [...new Set(want)].filter((n) => !have.has(n));
}
/** Problems of the open galaxy, in the form of checks.js. */
export async function gleProblems(game, stage, titleOf, version = 3) {
  const out = [], add = (level, title, text, items = [], fix = null) => out.push({ level, title, text, items, fix, gle: true }); if (!stage.scenarios) return out;
  if (!isGleGalaxy(stage)) { add('error', 'This galaxy is not ready for Galaxy Level Engine', 'It has the lists of the original game: the engine cannot open it.', [], { label: 'Prepare it', run: () => prepareStage(game, stage, { version }) }); return out; }
  const known = await registered(game), knows = (n) => low(n || '') === 'fileselect' || known.some((k) => low(k) === low(n)); if (!knows(stage.name)) add('error', 'This galaxy is not registered', 'The game only knows the galaxies that are.', [], { label: 'Register it', run: () => register(game, stage.name) });
  const info = stage.galaxyInfo.rows, open = new Set(info.filter((r) => r.Type === 'Unlock').map((r) => r.Param00Int)), mode = info.find((r) => r.Type === 'Mode')?.Param00Int ?? 0;
  const shut = mode ? [] : stage.scenarios.rows.filter((r) => !open.has(r.ScenarioNo)); if (shut.length) add('error', `${shut.length === 1 ? `Star ${shut[0].ScenarioNo} can` : `Stars ${shut.map((r) => r.ScenarioNo).join(', ')} can`} never be chosen`, 'Every star needs a line that says when it opens.', [], { label: 'Open from the start', run: () => game.edit('Open the stars', [stage.galaxyInfo], () => { for (const r of shut) stage.galaxyInfo.rows.push(newRow(stage.galaxyInfo, { Type: 'Unlock', Param00Int: r.ScenarioNo })); }) });
  if (stage.scenarios.rows.length > 8) add('error', 'There are more than 8 stars', 'The star menu has room for 8.');
  const masks = new Set(info.filter((r) => r.Type === 'Mask').map((r) => r.Param00Int)); if (mode && stage.items('object').some((i) => /^(PowerStar|GrandStar)$/.test(i.row.name)) && !masks.size) add('warning', 'A star here belongs to no galaxy', mode === 2 ? 'A star in a hub has to count as one of another galaxy.' : 'A star in this kind of scene has to count as one of another galaxy.', stage.items('object').filter((i) => /^(PowerStar|GrandStar)$/.test(i.row.name)));
  for (const z of stage.zones.values()) {
    const list = zoneTable(z, 'ChangeSceneListInfo')?.rows || [], bad = z.items('area').filter((i) => i.row.name.startsWith('SceneChangeArea') && !(i.row.Obj_arg0 >= 0 && i.row.Obj_arg0 < list.length)); if (bad.length) add('error', 'A warp leads nowhere', `Its option 0 must be the number of a warp in the list of ${titleOf(z.name)}.`, bad);
    list.forEach((r, i) => { if (!knows(r.GalaxyName)) add('error', `Warp ${i} of ${titleOf(z.name)} goes to a galaxy the game does not know`, r.GalaxyName || 'It has no galaxy yet.', [], r.GalaxyName ? { label: 'Register it', run: () => register(game, r.GalaxyName) } : null); });
    const spots = new Set(z.items('pos').map((i) => i.row.PosName)), lost = z.items('area').filter((i) => i.row.name.startsWith('QuickWarpArea') && !spots.has(`QuickWarpPos${i.row.Obj_arg0}`) && !(i.row.Obj_arg7 > i.row.Obj_arg0)); if (lost.length) add('warning', 'A warp inside the galaxy has no position', 'Mario would be moved to the centre of the galaxy. Add a named position called QuickWarpPos and its number.', lost);
  }
  for (const n of ['ScenarioSwitch', 'SetFlagSwitch']) { const rows = zoneTable(stage.main, n)?.rows.length || 0, lost = stage.items('object').filter((i) => i.row.name === n && !(i.row.Obj_arg0 >= 0 && i.row.Obj_arg0 < rows)); if (lost.length) add('error', n === 'ScenarioSwitch' ? 'A progress switch has nothing to check' : 'A switch that saves has nothing to write', `Select it and say ${n === 'ScenarioSwitch' ? 'what it waits for: until then it counts as not passed' : 'what it writes'}.`, lost); }
  const areas = stage.items('area').filter((i) => /^(SceneChangeArea|QuickWarpArea)/.test(i.row.name)); if (areas.length > 64) add('error', `There are ${areas.length} warps`, 'The engine has room for 64 in a level.', areas);
  const { GameEventValueTable: values } = await openSystem(game), miss = values ? missingValues(stage, values) : []; if (miss.length) add('warning', `${miss.length} saved ${miss.length === 1 ? 'value is' : 'values are'} missing`, `${[...new Set(miss.map((n) => readValue(n).title))].join(', ')}: without them it is not remembered.`, [], { label: 'Add what is missing', run: () => addValues(game, values, miss) });
  const { GONE_OBJECTS } = await import('../data/gle.js'), gone = stage.items('object').filter((i) => GONE_OBJECTS.includes(i.row.name)); if (gone.length) add('error', 'Something here is not in the engine', 'Galaxy Level Engine has taken this object out of the game.', gone, { label: 'Delete', run: () => game.edit('Delete what is not in the engine', [...new Set(gone.map((i) => i.table))], () => { for (const i of gone) i.table.rows = i.table.rows.filter((r) => r !== i.row); }) });
  return [...out, ...(await engineFits(game, stage, { version }))];
}

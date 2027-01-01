// Making a galaxy: from nothing (a planet, a sky, a start and the stars) or like another one, under a name
// of its own or in the place of a galaxy of the game; and its place on the world maps of Galaxy 2.
import { parseRARC, buildRARC } from '../formats/rarc.js';
import { Archive } from './game.js';
import { parseBCSV, buildBCSV, createTable, newRow, registerNames, T_INT } from '../formats/bcsv.js';
import { listLanguages, messageFolder, messagesOf } from './names.js';
import { change } from './messages.js';
import { GRAND, WORLDS, openWorldMap } from './world-map.js';

const low = (s) => String(s).toLowerCase(), nameOf = (path) => path.split('/').pop(), fileOf = (arc, re) => arc?.files.find((f) => re.test(f.path));
export const galaxyProblem = (name, taken) => (!/^[A-Za-z]\w*Galaxy$/.test(name) ? 'Letters and digits, ending in "Galaxy".' : name.length > 40 ? 'The name is too long.' : taken.some((n) => low(n) === low(name)) ? 'There is already one with this name.' : null);
/** A name for the files, from the title: "Windy Garden Galaxy" → WindyGardenGalaxy. */
export const nameFor = (title) => { const s = title.normalize('NFD').replace(/[^\w\s]/g, '').replace(/galaxy\s*$/i, '').split(/[\s_]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('').replace(/^\d+/, ''); return s ? `${s}Galaxy` : ''; };

// ---- Files ----------------------------------------------------------------------------------------------
const PARTS_2 = ['Map', 'Design', 'Sound', 'Light', 'Demo', 'Ghost', 'UseResource', 'ZoneInfo', 'Scenario'], BARE = ['Map', 'Light', 'Ghost', 'UseResource', 'ZoneInfo', 'Scenario'];
// Galaxy 1 keeps a whole galaxy in one archive, beside the one of its stars.
const partsOf = (game) => (game.id === 'smg1' ? ['Map', 'Scenario'] : PARTS_2), pathOf = (game, name, part) => (game.id === 'smg1' && part === 'Map' ? `StageData/${name}.arc` : `StageData/${name}/${name}${part}.arc`);
const scenarioOf = (game, name) => game.peek(pathOf(game, name, 'Scenario')).catch(() => null);
/** The stars of a galaxy, by number. */
export async function starsOf(game, galaxy) { const sc = await scenarioOf(game, galaxy), f = fileOf(sc, /scenariodata\.bcsv$/i); return f ? sc.table(f.path).rows.map((r) => r.ScenarioNo).sort((a, b) => a - b) : []; }
/** Writes a new galaxy: a copy of `like`, or (empty) only its bare bones, with a place to stand on. Returns the files written.
 *  A name the game already has is written over: the parts that the new one does not need are emptied.
 *  ground: { planet, sky, radius } for the empty one. world: the world map it belongs to (Galaxy 2).
 *  starless: its one mission has no star to find, as in a hub.
 *  engine: { scenarios(arc, empty), map(arc) }, what Galaxy Level Engine needs changed in the archives. */
export async function createGalaxy(game, name, { like, empty = false, stars = 1, starless = false, ground = null, engine = null, world = null }) {
  const own = await scenarioOf(game, like), zoneList = fileOf(own, /zonelist\.bcsv$/i); registerNames([name, like, ...(zoneList ? own.table(zoneList.path).rows.map((r) => r.ZoneName) : [])]);
  const count = Math.max(stars, 1), renamed = (s) => s.replace(new RegExp(like, 'gi'), name), files = []; // read before anything is written: a galaxy can take its own place
  for (const part of partsOf(game)) {
    const path = pathOf(game, name, part), raw = empty && !BARE.includes(part) ? null : await game.read(pathOf(game, like, part));
    if (!raw) { const old = await game.read(path); if (old) { const arc = parseRARC(old); arc.files = []; files.push([path, buildRARC(arc)]); } continue; }
    const arc = parseRARC(raw);
    if (part === 'Scenario') { arc.root = game.id === 'smg1' ? `${low(name)}scenario` : `${name}Scenario`; scenarios(arc, { name, like, empty, count, world, starless }); engine?.scenarios(arc, empty); }
    else {
      for (const f of arc.files) f.path = renamed(f.path);
      if (part === 'Light') { const f = fileOf(arc, /light\.bcsv$/i); if (f && empty) { const t = parseBCSV(f.data); t.rows = t.rows.filter((r) => r.LightID === -1).slice(0, 1); f.data = buildBCSV(t); } }
      if (part === 'UseResource') for (const f of arc.files) { const t = parseBCSV(f.data), col = t.fields[0]?.name; if (empty) t.rows = []; else for (const r of t.rows) if (col === 'ResourceName') r[col] = renamed(r[col]); f.data = buildBCSV(t); }
      if (part === 'Ghost' && empty) arc.files = [];
      if (part === 'ZoneInfo' && empty) arc.files = arc.files.filter((f) => /ShadowControllerParam/i.test(f.path));
      if (part === 'Map') { if (empty) emptyMap(arc, ground || {}, starless ? 0 : count); engine?.map(arc); }
    }
    files.push([path, buildRARC(arc)]);
  }
  for (const [path, data] of files) await game.put(path, data); return files.map(([path]) => path);
}
function scenarios(arc, { name, like, empty, count, world, starless }) {
  const zones = fileOf(arc, /zonelist\.bcsv$/i), z = parseBCSV(zones.data), sd = fileOf(arc, /scenariodata\.bcsv$/i), t = parseBCSV(sd.data), inside = z.rows.map((r) => r.ZoneName).filter((n) => n !== like);
  if (empty) z.rows = z.rows.filter((r) => r.ZoneName === like); for (const r of z.rows) if (r.ZoneName === like) r.ZoneName = name; zones.data = buildBCSV(z);
  // Every zone has a column with the layers it shows in each star: the one of the galaxy itself gets the new name.
  const u = createTable([...t.fields.filter((f) => !(empty && inside.includes(f.name)) && f.name !== like).map((f) => [f.name, f.type]), [name, T_INT]]);
  u.rows = empty ? Array.from({ length: count }, (_, i) => newRow(u, { ScenarioNo: i + 1, ScenarioName: `Star ${i + 1}`, PowerStarId: starless ? 0 : 1 << i, ...(t.fields.some((f) => f.name === 'PowerStarType') ? { PowerStarType: 'Normal' } : {}), [name]: count > 1 ? 1 << i : 0 })) : t.rows.map((r) => newRow(u, { ...r, [name]: r[like] ?? 0 }));
  sd.data = buildBCSV(u); const info = world !== null && fileOf(arc, /galaxyinfo\.bcsv$/i); if (!info) return; const g = parseBCSV(info.data); if (!g.fields.some((f) => f.name === 'WorldNo')) return; if (!g.rows.length) g.rows.push(newRow(g)); g.rows[0].WorldNo = world; info.data = buildBCSV(g);
}
const UNUSED = /^(Obj_arg\d|SW_\w+|CameraSetId|MessageId|CastId|ViewGroupId|ShapeModelNo|CommonPath_ID|ClippingGroupId|GroupId|DemoGroupId|MapParts_ID|Obj_ID|GeneratorID|FollowId|Camera_id|Priority)$/;
/** Only what is always there stays, all tables empty; then a planet with its gravity, a sky, a start and the stars:
 *  with more than one, each is on a layer of its own that only its own mission shows. zone: it goes into a galaxy, where Mario starts somewhere else. */
export function emptyMap(arc, { planet = null, sky = null, radius = 1000 }, count, zone = false) {
  const row = (t, v) => { const r = newRow(t); for (const f of t.fields) { if (UNUSED.test(f.name)) r[f.name] = -1; if (/^scale_/.test(f.name) || f.name === 'ParamScale') r[f.name] = 1; } return Object.assign(r, v); };
  arc.files = arc.files.filter((f) => !/^jmp\//i.test(f.path) || (/\/Common\//i.test(f.path) || /^jmp\/(Path\/CommonPath(Point)?Info|List\/(ChangeSceneListInfo|StageInfo))$/i.test(f.path))).filter((f) => !/\.canm$/i.test(f.path)); const up = radius + 0.001;
  // A layer has all the tables that the common one has, also when they are empty.
  const common = arc.files.filter((f) => /^jmp\/\w+\/Common\//i.test(f.path)); if (count > 1) for (let i = 0; i < count; i++) arc.files.push(...common.map((f) => ({ ...f, path: f.path.replace(/\/(C|c)ommon\//, (_, c) => (c === 'C' ? `/Layer${'ABCDEFGHIJKLMNOP'[i]}/` : `/layer${'abcdefghijklmnop'[i]}/`)) })));
  for (const f of arc.files) {
    const letter = f.path.match(/\/layer(\w)\//i)?.[1], onLayer = letter ? low(letter).charCodeAt(0) - 97 : -1;
    const list = low(nameOf(f.path)); if (!/^jmp\//i.test(f.path) && !/cameraparam\.bcam$/.test(list)) continue; const t = parseBCSV(f.data);
    if (/cameraparam/.test(list)) t.rows = t.rows.filter((r) => /^(o|s|g):/i.test(r.id) && !/^s:000[1-9a-f]/i.test(r.id)); else t.rows = [];
    if (letter && list !== 'objinfo') { f.data = buildBCSV(t); continue; }
    if (list === 'objinfo') { if (sky && !letter) t.rows.push(row(t, { name: sky, l_id: 1 })); if (planet && !letter) t.rows.push(row(t, { name: planet, l_id: 2 })); for (let i = 0; i < count; i++) if (count === 1 || i === onLayer) { const a = (3 + i) * Math.PI / 12; /* the first one is in sight from the start */ t.rows.push(row(t, { name: 'PowerStar', l_id: 10 + i, Obj_arg0: i + 1, pos_x: Math.sin(a) * (radius + 200), pos_y: Math.cos(a) * (radius + 200), dir_z: -a * 180 / Math.PI })); } }
    if (list === 'planetobjinfo' && (planet || !zone)) t.rows.push(row(t, { name: 'GlobalPointGravity', l_id: 1, Range: radius * 3 + 3000, Distant: 0, Priority: 0, Inverse: 0, Power: 'Normal', Gravity_type: 'Normal' }));
    if (list === 'startinfo' && !zone) t.rows.push(row(t, { name: 'Mario', MarioNo: 0, pos_y: up + 20 }));
    f.data = buildBCSV(t);
  }
}
/** Takes away the files of a galaxy that is not one of the game's. */
export async function deleteGalaxy(game, name) { const from = `stagedata/${low(name)}/`; await game.removeOwn([...game.modFiles].filter((p) => p.startsWith(from))); }

// ---- Names ----------------------------------------------------------------------------------------------
/** Names of a galaxy and its stars, in every language. stars: the names of star 1, 2, …, or a Map(number → name).
 *  Every star needs one, also the only one of a hub: the game reads it as soon as the galaxy opens, for the pause menu, and stops without it. */
export async function nameGalaxy(game, lang, galaxy, title, stars = []) {
  const two = game.id === 'smg2', path = (l) => `${messageFolder(game, l)}/${two ? 'SystemMessage' : 'Message'}.arc`, first = await game.archive(path(lang)); if (!first) return false;
  // One by one: not every language has the same list of names.
  const docs = [first]; for (const l of await listLanguages(game)) if (l !== lang) { const d = await game.archive(path(l)).catch(() => null); if (d) docs.push(d); }
  const items = { GalaxyName: [[`GalaxyName_${galaxy}`, title]], GalaxyNameShort: [[`GalaxyNameShort_${galaxy}`, title]], ScenarioName: (stars instanceof Map ? [...stars] : stars.map((t, i) => [i + 1, t])).map(([no, t]) => [`ScenarioName_${galaxy}${no}`, t]) };
  // Galaxy 1 has all its messages in one file, Galaxy 2 a file for each kind.
  const jobs = two ? Object.entries(items) : [[null, Object.values(items).flat()]]; game.history.join(() => { for (const doc of docs) for (const [file, list] of jobs) {
    const inner = doc.files.find((f) => (file ? low(nameOf(f.path)) === `${low(file)}.msbt` : /\.bmg$/i.test(f.path)))?.path; if (!inner || !list.length) continue;
    change(game, doc, inner, `Names of ${title}`, (w) => { for (const [n, text] of list) { const i = w.find(n); if (i < 0) { if (two || !/^GalaxyNameShort_/.test(n)) w.add(n, text, w.messages[0]); } else w.messages[i].text = text; } });
  } });
  return true;
}

/** What the game reads as the name of each star: { name, hub, stars: [{ no, key, green }] }. rows: ScenarioData; info: GalaxyInfo. green: the how-many-th green star it is, or 0.
 *  The game itself has names in common for the green stars, by their place after half of all the stars; Galaxy Level Engine asks each star for its own. */
export function sceneOf(game, name, rows, info = [], engine = false) {
  const half = rows.filter((r) => r.PowerStarId).length >> 1, isGreen = (r) => r.PowerStarType === 'Green' || (r.PowerStarType === 'Seeker' && r.PowerStarColor === 2), sorted = [...rows].sort((a, b) => a.ScenarioNo - b.ScenarioNo), greens = sorted.filter(isGreen);
  return { name, hub: engine && !!info.find((r) => r.Type === 'Mode')?.Param00Int, stars: sorted.map((r) => ({ no: r.ScenarioNo, key: game.id === 'smg2' && !engine && r.PowerStarType === 'Green' ? `ScenarioName_GreenStar${r.ScenarioNo - half}` : `ScenarioName_${name}${r.ScenarioNo}`, green: greens.indexOf(r) + 1 })) };
}
export async function readScene(game, name, engine = false) { const sc = await scenarioOf(game, name), rows = (re) => { const f = fileOf(sc, re); return f ? sc.table(f.path).rows : []; }; return sceneOf(game, name, rows(/scenariodata\.bcsv$/i), rows(/galaxyinfo\.bcsv$/i), engine); }
/** Names that are missing in some language: Map(galaxy → { title: true when it has none, stars: [those without] }). scenes: see sceneOf. */
export async function lostNames(game, scenes) {
  const out = new Map(); if (scenes.length) for (const lang of await listLanguages(game)) {
    const doc = await game.archive(`${messageFolder(game, lang)}/${game.id === 'smg2' ? 'SystemMessage' : 'Message'}.arc`).catch(() => null); if (!doc) continue; const have = new Set(messagesOf(doc).map((m) => m.name));
    for (const { name: g, stars } of scenes) { const lost = stars.filter((s) => !have.has(s.key)), none = !have.has(`GalaxyName_${g}`); if (!lost.length && !none) continue; const o = out.get(g) || { title: false, stars: [] }; o.title ||= none; o.stars = stars.filter((s) => o.stars.includes(s) || lost.includes(s)); out.set(g, o); }
  }
  return out;
}
/** Writes those names where they are missing (one undo step). title(galaxy): what it says. hubs: scenes whose star nobody sees. also: more to edit in the same step. */
export async function giveNames(game, lost, { title, hubs = [], also = null }) {
  const two = game.id === 'smg2', jobs = []; for (const lang of await listLanguages(game)) {
    const doc = await game.archive(`${messageFolder(game, lang)}/${two ? 'SystemMessage' : 'Message'}.arc`).catch(() => null); if (!doc) continue;
    const titles = [...lost].filter(([, o]) => o.title).map(([g]) => [`GalaxyName_${g}`, title(g)]), stars = [...lost].flatMap(([g, o]) => o.stars.map((s) => [s.key, hubs.includes(g) ? '' : `Star ${s.no}`, s.green])), lists = two ? { GalaxyName: titles, GalaxyNameShort: titles.map(([n, t]) => [n.replace('GalaxyName_', 'GalaxyNameShort_'), t]), ScenarioName: stars } : { '': [...titles, ...stars] };
    for (const [file, list] of Object.entries(lists)) { const inner = doc.files.find((f) => (file ? low(nameOf(f.path)) === `${low(file)}.msbt` : /\.bmg$/i.test(f.path)))?.path; if (inner && list.length) jobs.push(() => change(game, doc, inner, 'Names that were missing', (w) => { const green = w.messages[w.find('ScenarioName_GreenStar1')]?.text || 'Green Star 1'; for (const [n, text, g] of list) if (w.find(n) < 0) w.add(n, g ? green.replace(/1(?!.*1)/, g) : text, w.messages[0]); })); }
  }
  game.history.join(() => { for (const j of jobs) j(); also?.(); });
}

/** The names of a galaxy and its stars as they are on the disc, in every language. */
export async function restoreNames(game, galaxy) {
  const of = new RegExp(`^(GalaxyName|GalaxyNameShort|ScenarioName)_${galaxy}\\d*$`);
  for (const lang of await listLanguages(game)) {
    const path = `${messageFolder(game, lang)}/${game.id === 'smg2' ? 'SystemMessage' : 'Message'}.arc`, raw = game.modFiles.has(low(path)) || game.docs.has(low(path)) ? await game.readOriginal(path) : null, doc = raw && (await game.archive(path)); if (!doc) continue;
    const old = new Map(messagesOf(new Archive(game, path, parseRARC(raw))).filter((m) => of.test(m.name)).map((m) => [m.name, m.message.text])), items = messagesOf(doc).filter((m) => old.has(m.name)); if (!items.length) continue;
    game.edit(`Original names of ${galaxy}`, [...new Set(items.map((m) => m.text))], () => { for (const m of items) m.text.messages[m.index].text = old.get(m.name); });
  }
}

// ---- World maps -----------------------------------------------------------------------------------------
/** Every world map with galaxies: Map(no → WorldMap). */
export async function worldMaps(game) { const out = new Map(); if (game.id === 'smg2') for (const no of WORLDS) { const m = no !== GRAND && (await openWorldMap(game, no).catch(() => null)); if (m) out.set(no, m); } return out; }
/** Where the galaxy is: [{ no, map, row }]. */
export const placesOf = (maps, stage) => [...maps].flatMap(([no, map]) => map.galaxies.filter((g) => low(g.StageName) === low(stage)).map((row) => ({ no, map, row })));
/** Puts a galaxy on a new point beside another one. after: the star of the galaxy there that opens the way (0: any, -1: open from the start). */
export function placeGalaxy(map, stage, miniature, { beside = 0, after = -1 } = {}) {
  const from = map.point(beside) || map.points[0], before = map.galaxyAt(from.Index), [x, z] = map.besides(from), p = map.addPoint(x, z, from);
  if (after >= 0 && before) { const l = map.linkBetween(from.Index, p.Index); map.set(l, { CloseStageName: before.StageName, CloseStageScenarioNo: after }, 'When the way opens'); }
  map.addGalaxy(p, stage, miniature); return p.Index;
}
const SECOND_HOME = 'YosshiHomeGalaxy';
/** Starts a world over: only its first point, its portals to the other worlds and the new galaxy stay on it, in a line.
 *  The first world keeps the galaxy that Lubba points at. Returns the galaxies that are on no map any more. */
export function startWorldOver(map, stage, miniature) {
  const gone = map.galaxies.map((g) => g.StageName).filter((n) => n !== SECOND_HOME || map.no !== 1), first = map.point(0) || map.points[0], home = map.no === 1 && map.galaxies.find((g) => g.StageName === SECOND_HOME), portals = map.parts.filter((p) => p.PartsTypeName === 'WorldWarpPoint'), back = portals.find((p) => p.Param00 < map.no), on = portals.filter((p) => p !== back);
  const keep = new Set([first.Index, ...(home ? [home.PointPosIndex] : []), ...portals.map((p) => p.PointIndex)]), STEP = 10000;
  map.edit(`Start world ${map.no} over`, () => {
    map.pointTable.rows = map.points.filter((p) => keep.has(p.Index)); map.linkTable.rows = []; map.galaxyTable.rows = map.galaxies.filter((g) => g === home); map.partTable.rows = portals;
    let x = first.PointPosX; const z = first.PointPosZ, link = (a, b, more = {}) => map.linkTable.rows.push(newRow(map.linkTable, { PointIndexA: a, PointIndexB: b, CloseStageName: '', CloseStageScenarioNo: -1, CloseGameFlag: '', IsSubRoute: 'x', IsColorChange: 'x', ...more })), to = (p) => { p.PointPosX = x += STEP; p.PointPosZ = z; p.Valid = 'o'; return p.Index; };
    if (back) { const p = map.point(back.PointIndex); p.PointPosX = x - STEP; p.PointPosZ = z; link(first.Index, p.Index); }
    let last = first.Index; if (home) { const i = to(map.point(home.PointPosIndex)); link(last, i); last = i; }
    let free = 0; while (map.points.some((p) => p.Index === free)) free++;
    const p = newRow(map.pointTable, { ...first, Index: free }); map.pointTable.rows.push(p); to(p); link(last, free);
    map.galaxyTable.rows.push(newRow(map.galaxyTable, { StageName: stage, MiniatureName: miniature, PointPosIndex: free, StageType: 'Galaxy', ScaleMin: 1.3, ScaleMax: 1.55, PosOffsetY: 2500, NamePlatePosY: 1500 }));
    for (const w of on) link(free, to(map.point(w.PointIndex)), { CloseStageName: stage, CloseStageScenarioNo: 1 });
  });
  return gone;
}
/** Takes a galaxy off every map; the points stay. Ways that waited for it open from the start. */
export function takeOffMaps(maps, stage) { let n = 0; for (const { map, row } of placesOf(maps, stage)) { map.remove(row, 'Take galaxy off the map'); n++; } for (const map of maps.values()) for (const l of map.links) if (low(l.CloseStageName) === low(stage)) map.set(l, { CloseStageName: '', CloseStageScenarioNo: -1 }, 'Open the way'); return n; }

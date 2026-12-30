// The whole game made with Galaxy Level Engine as one picture: its galaxies, and the ways Mario can
// go from one to another. Read from the lists of every galaxy; ways are made and taken away here too.
import { EXITS, ROUND_PLANETS } from '../data/gle.js';
import { parseMSBF } from '../formats/flow.js';
import { addRow, needZoneTable, registered, setRow, zoneTable } from './gle.js';

const low = (s) => String(s || '').toLowerCase(), nameOf = (p) => p.split('/').pop();
const stamps = new WeakMap();
/** What was read from an archive, kept until the archive changes. */
async function digest(game, path, read) {
  const memo = stamps.get(game) || stamps.set(game, new Map()).get(game), key = low(path), open = game.docs.get(key), own = game.overlay?.files.get(key), stamp = open ? `${open.revision}` : own ? `${own.size}|${own.time}` : '-', have = memo.get(key);
  if (have && have.stamp === stamp && have.doc === (open || null)) return have.value; const doc = await game.peek(path).catch(() => null), value = doc ? read(doc) : null; memo.set(key, { stamp, doc: open || null, value }); return value;
}
const table = (doc, re) => { const f = doc.files.find((x) => re.test(x.path)); return f ? doc.table(f.path) : null; };
const readScenario = (doc) => {
  const info = table(doc, /galaxyinfo\.bcsv$/i), zones = table(doc, /zonelist\.bcsv$/i), stars = table(doc, /scenariodata\.bcsv$/i);
  return { ready: !!info?.has('Type'), mode: info?.rows.find((r) => r.Type === 'Mode')?.Param00Int ?? 0, zones: zones ? zones.rows.map((r) => r.ZoneName) : [], stars: stars ? stars.rows.map((r) => r.ScenarioNo).sort((a, b) => a - b) : [] };
};
const readMap = (doc) => {
  const list = table(doc, /list\/changescenelistinfo$/i), exits = table(doc, /list\/stageinfo$/i), areas = [];
  for (const f of doc.files) if (/placement\/[^/]+\/areaobjinfo$/i.test(f.path)) for (const r of doc.table(f.path).rows) if (/^SceneChangeArea/.test(r.name)) areas.push(r.Obj_arg0);
  return { warps: list?.has('GalaxyName') ? list.rows.map((r) => ({ to: r.GalaxyName, star: r.ScenarioNo, zone: r.ZoneName || '', start: r.MarioNo ?? 0 })) : [], exits: exits?.has('Type') ? exits.rows.map((r) => ({ type: r.Type, star: r.ScenarioNo, at: r.Param00Int })) : [], areas };
};
// The numbers of the warps conversations use (their action "Go somewhere").
const readTalks = (doc) => { const out = []; for (const f of doc.files) if (/\.msbf$/i.test(f.path)) { try { for (const n of parseMSBF(f.data).nodes) if (n.type === 'event' && n.event < 2 && n.arg >> 12 === 5) out.push(n.arg & 0xfff); } catch { /* not a conversation */ } } return out; };
/** texts: the folder of the messages in one language, to see the ways conversations take too.
 *  { galaxies: [{ name, mode, ready, stars }], ways: [{ from, zone, index, to, star, start, areas, exits: [type], talks, used }] } */
export async function gameMap(game, texts = null) {
  const names = await registered(game), galaxies = [], ways = [], real = new Map(names.map((n) => [low(n), n]));
  await Promise.all(names.map(async (name) => {
    const s = await digest(game, `StageData/${name}/${name}Scenario.arc`, readScenario); if (!s) return; galaxies.push({ name, mode: s.mode, ready: s.ready, stars: s.stars }); if (!s.ready) return;
    const zones = [...new Set([name, ...s.zones])], said = texts ? (await Promise.all(zones.map((z) => digest(game, `${texts}/${z}.arc`, readTalks)))).flat() : [];
    for (const zone of zones) {
      const m = await digest(game, `StageData/${zone}/${zone}Map.arc`, readMap); if (!m) continue; const main = zone === name;
      m.warps.forEach((w, index) => { const areas = m.areas.filter((a) => a === index).length, exits = main ? [...new Set(m.exits.filter((x) => x.at === index).map((x) => x.type))] : [], talks = main ? said.filter((n) => n === index).length : 0; ways.push({ from: name, zone, index, to: real.get(low(w.to)) || w.to, star: w.star, startZone: w.zone, start: w.start, areas, exits, talks, used: areas > 0 || exits.length > 0 || talks > 0 }); });
    }
  }));
  galaxies.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name)); ways.sort((a, b) => names.indexOf(a.from) - names.indexOf(b.from) || a.index - b.index); return { galaxies, ways };
}
/** The ways drawn as lines: one for each pair of galaxies. [{ a, b, there, back, walk }]; there and back: is there a way in that direction. */
export function linesOf(map) {
  const out = new Map(), has = new Set(map.galaxies.map((g) => g.name)); for (const w of map.ways) {
    // Where every galaxy goes at game over would hide the rest.
    if (!has.has(w.to) || w.from === w.to || (!w.areas && w.exits.length && w.exits.every((x) => x === 'OnGameOver' || x === 'OnDeath'))) continue;
    const turned = out.has(`${w.to}|${w.from}`), key = turned ? `${w.to}|${w.from}` : `${w.from}|${w.to}`, l = out.get(key) || out.set(key, { a: w.from, b: w.to, there: false, back: false, walk: false, used: false }).get(key);
    l[turned ? 'back' : 'there'] = true; if (w.areas || w.talks) l.walk = true; if (w.used) l.used = true;
  }
  return [...out.values()];
}
/** The galaxies Mario can get to from the beginning, by any way there is. */
export function reached(map, start) { const seen = new Set(start ? [start] : []); for (const n of seen) for (const w of map.ways) if (w.from === n && map.galaxies.some((g) => g.name === w.to)) seen.add(w.to); return seen; }
/** A place for every card, in columns from the beginning of the game: name → { col, row }. Those nothing leads to are below. */
export function arrange(map, start, most = 7) {
  const at = new Map(), names = map.galaxies.map((g) => g.name), first = names.includes(start) ? start : map.galaxies.find((g) => g.mode === 2)?.name || names[0]; if (!first) return at;
  const next = (n) => [...new Set(map.ways.flatMap((w) => (w.from === n ? [w.to] : [])))].filter((x) => names.includes(x)); let level = [first], col = 0, low_ = 0; const seen = new Set(level);
  while (level.length) {
    const rows = Math.min(most, level.length), cols = Math.ceil(level.length / most); level.forEach((n, i) => { const c = Math.floor(i / most), inCol = Math.min(most, level.length - c * most); at.set(n, { col: col + c, row: (i % most) + (most - inCol) / 2 }); }); low_ = Math.max(low_, rows); col += cols;
    const after = []; for (const n of level) for (const x of next(n)) if (!seen.has(x)) { seen.add(x); after.push(x); } level = after;
  }
  // Everything moves up by the empty space above it.
  const top = Math.min(...[...at.values()].map((p) => p.row)); for (const p of at.values()) p.row -= top; const bottom = Math.max(...[...at.values()].map((p) => p.row)) + 1.6; names.filter((n) => !at.has(n)).forEach((n, i) => at.set(n, { col: i % 5, row: bottom + Math.floor(i / 5) })); return at;
}
/** The place in the list of a zone that leads there: the same one when it is already there. Returns its number. */
export async function wayTo(game, stage, zone, { galaxy, star = -1, startZone = '', start = 0 }) {
  const t = await needZoneTable(game, stage, zone, 'ChangeSceneListInfo'), have = t.rows.findIndex((r) => low(r.GalaxyName) === low(galaxy) && r.ScenarioNo === star && low(r.ZoneName) === low(startZone) && (r.MarioNo ?? 0) === start); if (have >= 0) return have;
  addRow(game, t, { GalaxyName: galaxy, ScenarioNo: star, ZoneName: startZone, MarioNo: start, Player: -1, ResultPathId: -1, EntryPathId: -1 }, 'New warp'); return t.rows.length - 1;
}
/** What Mario sees of a way: a pipe that stands this high above the ground, and on its top the area that takes him away. */
export const PIPE = 'EarthenPipePictureBook', PIPE_UP = 150, pipeItems = (index) => [{ kind: 'object', values: { name: PIPE } }, { kind: 'area', values: { name: 'SceneChangeArea', Obj_arg0: index, Obj_arg1: -1, scale_x: 0.25, scale_y: 0.2, scale_z: 0.25 } }];
/** The round planet that a galaxy made with the editor begins with: around the middle, with the start on its top. */
export const homePlanet = (stage) => { const near = (r, ...k) => k.every((a) => Math.abs(r[`pos_${a}`]) < 1), start = stage.main.items('start').find((i) => (i.row.MarioNo ?? 0) === 0)?.row; return start && near(start, 'x', 'z') && start.pos_y > 0 ? stage.main.items('object').find((i) => ROUND_PLANETS.includes(i.row.name) && near(i.row, 'x', 'y', 'z'))?.row.name || null : null; };
/** Where another pipe can stand on that planet, away from what is there. The camera begins in front of Mario, so behind him is what
 *  the player sees first. radius: of the planet. */
export function pipeSpot(stage, radius) {
  const taken = stage.main.items().filter((i) => ['object', 'area', 'mappart', 'start'].includes(i.kind) && Math.hypot(i.row.pos_x, i.row.pos_y, i.row.pos_z) > radius * 0.7).map((i) => [i.row.pos_x, i.row.pos_y, i.row.pos_z]), r = radius + PIPE_UP;
  for (const far of [500, 850, 1200]) for (const turn of [180, 130, -130, 80, -80, 30, -30]) { const a = Math.min(far / radius, 1.9), t = turn * Math.PI / 180, at = [Math.sin(a) * Math.sin(t) * r, Math.cos(a) * r, Math.sin(a) * Math.cos(t) * r]; if (taken.every((p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) > 330)) return { pos_x: at[0], pos_y: at[1], pos_z: at[2], dir_x: a * 180 / Math.PI, dir_y: turn, dir_z: 0 }; }
  return null;
}
/** What happens in a galaxy (after a star, when leaving…) leads to this number of its list. */
export async function setExit(game, stage, type, index, star = -1) {
  const t = await needZoneTable(game, stage, stage.main, 'StageInfo'), row = t.rows.find((r) => r.Type === type && r.ScenarioNo === star), label = EXITS.find(([x]) => x === type)?.[1] || 'Change where the game goes'; if (row) setRow(game, t, row, { Param00Int: index }, label); else addRow(game, t, { Type: type, ScenarioNo: star, Param00Int: index }, label);
}
/** Everything that names an entry of a list by its number: [{ table, row, field }]. */
export function usersOf(stage, zone, name) {
  if (name === 'ChangeSceneListInfo') return [...zone.items('area').filter((i) => /^SceneChangeArea/.test(i.row.name)).map((i) => ({ table: i.table, row: i.row, field: 'Obj_arg0', item: i })), ...(zone === stage.main ? (zoneTable(zone, 'StageInfo')?.rows || []).map((row) => ({ table: zoneTable(zone, 'StageInfo'), row, field: 'Param00Int' })) : [])];
  if (name === 'ScenarioSwitch' || name === 'SetFlagSwitch') return stage.items('object').filter((i) => i.row.name === name).map((i) => ({ table: i.table, row: i.row, field: 'Obj_arg0', item: i })); return [];
}
/** Takes an entry out of a list that is used by number: those after it move up, and so does what uses them. What used the entry itself uses nothing. */
export function removeEntry(game, stage, zone, name, row, label = 'Delete an entry', items = []) { // items: taken out in the same step
  const t = zoneTable(zone, name), at = t.rows.indexOf(row); if (at < 0) return; const users = usersOf(stage, zone, name).filter((u) => u.row[u.field] >= at);
  game.edit(label, [t, ...users.map((u) => u.table), ...items.map((i) => i.table)], () => { for (const i of items) i.table.rows = i.table.rows.filter((r) => r !== i.row); t.rows = t.rows.filter((r) => r !== row); for (const u of users) u.row[u.field] = u.row[u.field] === at ? -1 : u.row[u.field] - 1; });
}

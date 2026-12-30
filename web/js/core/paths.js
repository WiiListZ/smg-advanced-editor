// New paths, and the objects that cannot be without one. Those take the path they are linked to without asking whether
// there is any: with none, they read its points from nowhere while the galaxy loads, and the game stops.
import { Euler, Matrix4, Vector3 } from 'three';
import { buildBCSV, createTable, T_FLOAT, T_INT, T_SHORT, T_STRING } from '../formats/bcsv.js';
import { defaultRow, nextFree } from './stage.js';
import { isLauncher } from './flight.js';

// ---- Making one -----------------------------------------------------------------------------------------
const many = (name, type) => Array.from({ length: 8 }, (_, i) => [`${name}${i}`, type]), COUNT = '[88C159FD]', isCount = (n) => /^(num_pnt|\[?88C159FD\]?)$/i.test(n);
const INFO = [['name', T_STRING], ['type', T_STRING], ['closed', T_STRING], [COUNT, T_INT], ['l_id', T_INT], ...many('path_arg', T_INT), ['usage', T_STRING], ['no', T_SHORT], ['Path_ID', T_SHORT]];
const POINT = [...many('point_arg', T_INT), ...[0, 1, 2].flatMap((n) => ['x', 'y', 'z'].map((a) => [`pnt${n}_${a}`, T_FLOAT])), ['id', T_SHORT]];
const listOf = (zone) => zone.list('path', 'Common', 'Map') || zone.list('path', 'Common');
/** What adding a path to a zone changes, for the history. */
export const pathTargets = (zone) => { const l = listOf(zone); return [l?.table.doc || zone.archives.Map, l?.table]; };
/** Adds a path to a zone, inside an edit of its pathTargets. points: rows of points, or [x, y, z]. Returns its row. */
export function addPath(zone, points, values = {}) {
  let list = listOf(zone); const doc = list?.table.doc || zone.archives.Map, small = zone.stage.game.id === 'smg1', spell = (s) => (small ? s.toLowerCase() : s);
  if (!list) { const dir = spell('jmp/Path'), inner = `${dir}/${spell('CommonPathInfo')}`; if (!doc.arc.folders.some((f) => String(f.path || f).toLowerCase() === dir.toLowerCase())) doc.arc.folders.push(typeof doc.arc.folders[0] === 'object' ? { path: dir } : dir); doc.setFile(inner, buildBCSV(createTable(INFO))); zone.scan(); list = listOf(zone); }
  const t = list.table, row = defaultRow(t, 'path', values), base = t.inner.replace(/commonpathinfo$/i, (m) => (m === m.toLowerCase() ? 'commonpathpointinfo' : 'CommonPathPointInfo'));
  if (values.l_id === undefined || t.rows.some((r) => r.l_id === row.l_id)) row.l_id = nextFree(t.rows.map((r) => r.l_id));
  row.no = nextFree(t.rows.map((r) => r.no)); if (t.has('name') && !row.name) row.name = `Path ${row.no}`; row.type ||= 'Bezier'; row.closed ||= 'OPEN'; row.usage ||= 'General'; if (t.has('Path_ID') && values.Path_ID === undefined) row.Path_ID = -1;
  const like = doc.files.find((f) => /commonpathpointinfo\.\d+$/i.test(f.path)), inner = `${base}.${row.no}`; doc.setFile(inner, like ? like.data.slice() : buildBCSV(createTable(POINT)));
  const p = doc.table(inner); p.rows = points.map((v, i) => { const r = defaultRow(p, 'point', Array.isArray(v) ? pointAt(v) : v); r.id = i; return r; }); p.touch(); for (const f of t.fields) if (isCount(f.name)) row[f.name] = points.length; t.rows.push(row); t.touch(); return row;
}
const pointAt = (v) => Object.fromEntries([0, 1, 2].flatMap((n) => ['x', 'y', 'z'].map((a, i) => [`pnt${n}_${a}`, Math.round(v[i])])));

// ---- Who needs one --------------------------------------------------------------------------------------
const BOTH = 'SuperSpinDriver SuperSpinDriverPink TicoRail ScenarioStarter RockCreator WanwanRolling WanwanRollingMini WanwanRollingGold NokonokoLand ElectricRail ElectricRailMoving MechanicKoopaMini RailCoin PurpleRailCoin NoteFairy FishGroupA FishGroupB FishGroupC FluffWind LavaProminence Dodoryu Hanachan TwisterSanSlim MeteorStrike Mogucchi Creeper BossStinkBug Plant KirairaRail Snakehead SnakeheadSmall Pukupuku SeaGullGroup RaceRail Kabokuri BombBird BallRail JumpHole SphereRailDash GlobalWireGravity';
const NEEDS = { smg1: new Set(`${BOTH} SuperSpinDriverGreen FishGroupD FishGroupE FishGroupF LavaProminenceWithoutShadow SunakazeKun TwisterSan MeteorStrikeEnvironment MeteorCannon Syati NPCSupportRail KoopaJrShip WaterRoad OceanRing OceanRingAndFlag ClipAreaDropLaser OceanSmallTurtle SkeletalFishBossRail`.split(' ')), smg2: new Set(BOTH.split(' ')) };
// The game never places these without a path either; what they do without one was not tried.
const USUAL = { smg1: new Set(), smg2: new Set('Patakuri PatakuriBig TereboGroup Terebo RailObj BakuBaku Garigari GarigariMini DrillBullet DanceFlower Buzz PlantSlider Chorobon HammerBros BoomerangBros Tongari Tongari2D Bussun Jugem RailPlacementPoleObstacle PukupukuWaterSurface HanachanBig NokonokoLandBig RepeatBlock'.split(' ')) };
const KINDS = ['object', 'child', 'gravity'];
export const mustFollow = (gameId, name) => !!NEEDS[gameId]?.has(name);
export const alwaysFollows = (gameId, name) => mustFollow(gameId, name) || !!USUAL[gameId]?.has(name);
const without = (items, test) => items.filter((i) => KINDS.includes(i.kind) && i.table.has('CommonPath_ID') && !(i.row.CommonPath_ID >= 0) && test(i.row.name));

const UPWARD = /^(Plant|PlantSlider|Creeper|FluffWind)$/, ROUND = /^OceanRing/, AIR = /Coin$|^NoteFairy$/;
/** The first path of a thing, [x, y, z] in its zone: from where it stands to where it looks. Stars throw Mario in an arc, vines grow. */
export function firstPath(row) {
  const turn = new Matrix4().makeRotationFromEuler(new Euler(...['x', 'y', 'z'].map((a) => (row[`dir_${a}`] || 0) * Math.PI / 180), 'ZYX')), side = new Vector3(), up = new Vector3(), ahead = new Vector3(); turn.extractBasis(side, up, ahead);
  const at = (s, u, f) => new Vector3(row.pos_x || 0, row.pos_y || 0, row.pos_z || 0).addScaledVector(side, s).addScaledVector(up, u).addScaledVector(ahead, f).toArray(), high = AIR.test(row.name) ? 120 : 0;
  if (isLauncher(row.name)) return [at(0, 1500, 3000), at(0, 0, 3000)]; if (UPWARD.test(row.name)) return [at(0, 0, 0), at(0, 1000, 0)]; if (ROUND.test(row.name)) return [at(-1500, 0, -1500), at(1500, 0, -1500), at(1500, 0, 1500), at(-1500, 0, 1500)];
  return [at(0, high, 0), at(0, high, 1000)];
}
/** Gives things of a galaxy ({ zone, table, row }) a path each, as one step to undo. Returns the paths. */
export function givePaths(game, items, label = items.length === 1 ? 'Give it a path' : 'Give them paths') {
  if (!items.length) return []; return game.edit(label, [...new Set(items.flatMap((i) => [...pathTargets(i.zone), i.table]))], () => items.map((i) => { const p = addPath(i.zone, firstPath(i.row), ROUND.test(i.row.name) ? { closed: 'CLOSE' } : {}); i.row.CommonPath_ID = p.l_id; return p; }));
}
/** New things that are given a path as they are added. */
export const pathless = (gameId, items) => without(items, (n) => alwaysFollows(gameId, n));

/** The things without the path they need, as problems that can be mended (see checks.js). name: of the galaxy, when it is not the open one. */
export function pathProblems(game, stage, { name = '', titleOf = (n) => n, open = async () => stage, all = false } = {}) {
  const make = (list, test, stops) => { if (!list.length) return []; const names = [...new Set(list.map((i) => titleOf(i.row.name)))], one = list.length === 1;
    return [{ level: stops ? 'error' : 'warning', stops, title: `${name ? `${name}: ` : ''}${one ? `${names[0]} has no path` : `${list.length} things have no path`}`, text: `${one ? '' : `${names.slice(0, 5).join(', ')}${names.length > 5 ? ' and others' : ''}. `}${stops ? `The game looks for the path of ${one ? 'this' : 'these'} as the galaxy loads, and stops when there is none.` : `Wherever the game places ${one ? 'this' : 'these'}, there is a path to follow.`}`, items: name ? [] : list, where: 'galaxies',
      fix: { label: one ? 'Give it a path' : 'Give each a path', run: async () => givePaths(game, without((await open()).items(), test)) } }]; };
  const must = (n) => mustFollow(game.id, n), usual = (n) => alwaysFollows(game.id, n) && !must(n), items = stage.items(); return [...make(without(items, must), must, true), ...(all ? make(without(items, usual), usual, false) : [])];
}

// The world maps of Super Mario Galaxy 2 (ObjectData/WorldMap0X.arc): points on a plane, the ways
// between them, the galaxies on them and what else a point can hold. Everything is changed in the
// game's own tables, through the history, so undo works as everywhere else.
import { newRow, T_FLOAT } from '../formats/bcsv.js';

export const GRAND = 8;
export const WORLDS = [1, 2, 3, 4, 5, 6, 7, GRAND];
export const worldTitle = (no) => (no === GRAND ? 'Grand world map' : no === 7 ? 'World S' : `World ${no}`);
/** What a point can hold besides a galaxy: [name in the table, title, text, model, height over the point]. */
export const PARTS = {
  StarCheckPoint: ['Star gate', 'Closes the way until the player has enough Power Stars.', 'MiniStarCheckPoint', [0, 0, 0]],
  TicoRouteCreator: ['Hungry Luma', 'Eats Star Bits, then builds the way to another point.', 'MiniTicoMaster', [0, 0, 0]],
  EarthenPipe: ['Pipe', 'Takes the ship to the pipe on another point of this map.', 'MiniEarthenPipe', [0, 0, 0]],
  WorldWarpPoint: ['World portal', 'Leads to a point of another world.', 'MiniWorldWarpPoint', [0, 300, 300]],
  StarPieceMine: ['Star Bit cluster', 'Gives Star Bits when the ship reaches it.', 'MiniStarPieceMine', [0, 0, 0]],
  StarRoadWarpPoint: ['World', 'A world on the grand world map: it leads to a point of that world.', 'MiniWorld01', [0, 0, 0]],
};
export const partTitle = (type) => PARTS[type]?.[0] || type;
/** How a galaxy is shown: [name in the table, title, text]. */
export const GALAXY_TYPES = [
  ['Galaxy', 'Normal', 'Always seen on the map.'], ['HideGalaxy', 'Hidden', 'Not seen until the way to it opens.'], ['MiniGalaxy', 'Hungry Luma galaxy', 'Not seen until the Hungry Luma has built the way to it.'],
  ['BossGalaxyLv1', 'Bowser Jr.', 'Has the flag of Bowser Jr. on its miniature.'], ['BossGalaxyLv2', 'Bowser', 'Has the flag of Bowser on its miniature.'], ['BossGalaxyLv3', 'Last fight', 'Its miniature does not turn.'],
];
/** The flags of the save file that the game's own maps wait for. */
export const FLAGS = { 最終ギャラクシー出現: 'The last galaxy has appeared' };
export const modelOfPart = (row) => (row.PartsTypeName === 'StarRoadWarpPoint' ? `MiniWorld${String(row.Param00).padStart(2, '0')}` : PARTS[row.PartsTypeName]?.[2] || null);
export const mapPath = (no) => `ObjectData/WorldMap${String(no).padStart(2, '0')}.arc`;
export const isWorldMap = (path) => /^objectdata\/worldmap0[1-8]\.arc$/i.test(path);

export class WorldMap {
  constructor(game, no, doc) {
    this.game = game; this.no = no; this.doc = doc; const table = (name) => { const f = doc.files.find((x) => x.path.split('/').pop().toLowerCase() === `${name.toLowerCase()}.bcsv`); return f ? doc.table(f.path) : null; };
    this.pointTable = table('PointPos'); this.linkTable = table('PointLink'); this.galaxyTable = table('Galaxy'); this.partTable = table('PointParts');
    if (!this.pointTable || !this.linkTable || !this.galaxyTable || !this.partTable) throw new Error('This archive is not a world map');
  }
  get points() { return this.pointTable.rows; }
  get links() { return this.linkTable.rows; }
  get galaxies() { return this.galaxyTable.rows; }
  get parts() { return this.partTable.rows; }
  get tables() { return [this.pointTable, this.linkTable, this.galaxyTable, this.partTable]; }
  /** Maps can have galaxies, except the grand one (its table has other columns). */
  get hasGalaxies() { return this.galaxyTable.has('ScaleMin'); }
  point(index) { return this.points.find((p) => p.Index === index) || null; }
  galaxyAt(index) { return this.galaxies.find((g) => g.PointPosIndex === index) || null; }
  partsAt(index) { return this.parts.filter((p) => p.PointIndex === index); }
  linksOf(index) { return this.links.filter((l) => l.PointIndexA === index || l.PointIndexB === index); }
  linkBetween(a, b) { return this.links.find((l) => (l.PointIndexA === a && l.PointIndexB === b) || (l.PointIndexA === b && l.PointIndexB === a)) || null; }
  /** pointer to the colour column of a row: points and links name it differently, and the grand map has none for points. */
  colorField(table) { return ['ColorChange', 'IsColorChange'].find((n) => table.has(n)) || null; }
  edit(label, fn, merge) { return this.game.edit(label, this.tables, fn, merge); }

  // ---- Changes. Those that make something give its row back.
  #free() { let n = 0; const used = new Set(this.points.map((p) => p.Index)); while (used.has(n)) n++; return n; }
  #row(table, values) { const r = newRow(table, values); table.rows.push(r); return r; }
  #newPoint(x, z, values = {}) { const near = this.points[0]; return this.#row(this.pointTable, { Index: this.#free(), Valid: 'o', SubPoint: 'x', ColorChange: 'x', LayerP1: near?.LayerP1 ?? 0, PointPosX: Math.round(x), PointPosY: 0, PointPosZ: Math.round(z), ...values }); }
  #newLink(a, b, values = {}) { return this.#row(this.linkTable, { PointIndexA: a, PointIndexB: b, CloseStageName: '', CloseStageScenarioNo: -1, CloseGameFlag: '', IsSubRoute: 'x', IsColorChange: 'x', ...values }); }
  /** A point, joined to another one when `from` is given. */
  addPoint(x, z, from = null) { let p; this.edit('Add point', () => { p = this.#newPoint(x, z); if (from) this.#newLink(from.Index, p.Index); }); return p; }
  /** A place for a point beside this one where there is none yet. */
  besides(p, step = 7000) {
    const taken = (x, z, room) => this.points.some((q) => Math.hypot(q.PointPosX - x, q.PointPosZ - z) < step * room);
    for (const room of [0.95, 0.6]) for (const [x, z] of [[1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 0], [-1, 1], [-1, -1], [2, 0], [0, 2]]) if (!taken(p.PointPosX + x * step, p.PointPosZ + z * step, room)) return [p.PointPosX + x * step, p.PointPosZ + z * step];
    return [p.PointPosX + step * 2, p.PointPosZ + step];
  }
  connect(a, b) { const old = this.linkBetween(a.Index, b.Index); if (old || a === b) return old; let l; this.edit('Connect points', () => { l = this.#newLink(a.Index, b.Index); }); return l; }
  /** Puts a point in the middle of a way. */
  insertPoint(link) {
    const a = this.point(link.PointIndexA), b = this.point(link.PointIndexB); if (!a || !b) return null; let p;
    this.edit('Add point on the way', () => { const color = this.colorField(this.linkTable); p = this.#newPoint((a.PointPosX + b.PointPosX) / 2, (a.PointPosZ + b.PointPosZ) / 2, { ColorChange: link[color] || 'x', LayerP1: a.LayerP1 }); const end = link.PointIndexB; link.PointIndexB = p.Index; this.#newLink(p.Index, end, { IsSubRoute: link.IsSubRoute, [color]: link[color] }); });
    return p;
  }
  /** Takes points away, with the ways to them and what stands on them. */
  removePoints(list) { const gone = new Set(list.map((p) => p.Index)); this.edit(list.length > 1 ? `Delete ${list.length} points` : 'Delete point', () => { this.pointTable.rows = this.points.filter((p) => !gone.has(p.Index)); this.linkTable.rows = this.links.filter((l) => !gone.has(l.PointIndexA) && !gone.has(l.PointIndexB)); this.galaxyTable.rows = this.galaxies.filter((g) => !gone.has(g.PointPosIndex)); this.partTable.rows = this.parts.filter((p) => !gone.has(p.PointIndex)); }); }
  remove(row, label) { this.edit(label, () => { for (const t of this.tables) if (t.rows.includes(row)) t.rows = t.rows.filter((r) => r !== row); }); }
  /** Gives a point another number, also where the rest of this map names it. */
  renumber(point, to) {
    const from = point.Index; if (from === to || this.point(to)) return false;
    this.edit('Change the number of a point', () => {
      point.Index = to; for (const l of this.links) { if (l.PointIndexA === from) l.PointIndexA = to; if (l.PointIndexB === from) l.PointIndexB = to; } for (const g of this.galaxies) if (g.PointPosIndex === from) g.PointPosIndex = to;
      for (const p of this.parts) { if (p.PointIndex === from) p.PointIndex = to; if (p.PartsTypeName === 'EarthenPipe' && p.Param00 === from) p.Param00 = to; if (p.PartsTypeName === 'TicoRouteCreator' && p.Param01 === from) p.Param01 = to; }
    }); return true;
  }
  /** Moves points: [[row, x, z]]. */
  move(list, merge) { this.edit(list.length > 1 ? `Move ${list.length} points` : 'Move point', () => { for (const [p, x, z] of list) { p.PointPosX = x; p.PointPosZ = z; } }, merge); }
  addGalaxy(point, stage, miniature, type = 'Galaxy') {
    let g; const boss = /^Boss/.test(type); this.edit('Add galaxy', () => { g = this.#row(this.galaxyTable, { StageName: stage, MiniatureName: miniature, PointPosIndex: point.Index, StageType: type, ScaleMin: boss ? 1 : 1.3, ScaleMax: boss ? 1.2 : 1.55, PosOffsetY: 2500, NamePlatePosY: 1500 }); }); return g;
  }
  /** Puts something on a point. A pipe brings the one at the other end, a Hungry Luma the galaxy it opens the way to. */
  addPart(point, type, { world = this.no === 1 ? 2 : this.no - 1, galaxy = null } = {}) {
    let row; this.edit(`Add ${partTitle(type).toLowerCase()}`, () => {
      const add = (at, values) => this.#row(this.partTable, { PartsTypeName: type, PointIndex: at, PartsIndex: 0, Param00: -1, Param01: -1, Param02: -1, ...values }), others = this.parts.filter((p) => p.PartsTypeName === type);
      if (type === 'StarCheckPoint') { let n = 0; while (others.some((p) => p.PartsIndex === n)) n++; row = add(point.Index, { PartsIndex: n, Param00: Math.max(1, ...others.map((p) => p.Param00 + 5)), Param01: 0 }); }
      else if (type === 'EarthenPipe') { const [x, z] = this.besides(point, 12000), end = this.#newPoint(x, z); row = add(point.Index, { Param00: end.Index }); add(end.Index, { Param00: point.Index }); }
      else if (type === 'TicoRouteCreator') { const [x, z] = this.besides(point), end = this.#newPoint(x, z, { ColorChange: 'o' }); this.#newLink(point.Index, end.Index, { IsSubRoute: 'o', IsColorChange: 'o' }); row = add(point.Index, { Param00: 500, Param01: end.Index }); if (galaxy && this.hasGalaxies) this.#row(this.galaxyTable, { StageName: galaxy.stage, MiniatureName: galaxy.miniature, PointPosIndex: end.Index, StageType: 'MiniGalaxy', ScaleMin: 1.3, ScaleMax: 1.55, PosOffsetY: 2500, NamePlatePosY: 1500 }); }
      else if (type === 'WorldWarpPoint' || type === 'StarRoadWarpPoint') row = add(point.Index, { Param00: world, Param01: 0 });
      else row = add(point.Index, {});
    }); return row;
  }
  /** Values of a row, with undo. */
  set(row, values, label, merge) { this.edit(label, () => { Object.assign(row, values); }, merge); }
  /** Does the row keep decimals in this column? */
  isDecimal(table, field) { return table.field(field)?.type === T_FLOAT; }

  /** Points that can be reached from the first one, over the ways, the pipes and what Hungry Lumas build. */
  reached() {
    const start = this.point(0) ? 0 : this.points[0]?.Index, seen = new Set(), todo = start === undefined ? [] : [start];
    while (todo.length) { const i = todo.pop(); if (seen.has(i) || !this.point(i)) continue; seen.add(i); for (const l of this.linksOf(i)) todo.push(l.PointIndexA === i ? l.PointIndexB : l.PointIndexA); for (const p of this.partsAt(i)) { if (p.PartsTypeName === 'EarthenPipe') todo.push(p.Param00); if (p.PartsTypeName === 'TicoRouteCreator') todo.push(p.Param01); } }
    // Portals from other worlds arrive on points of their own.
    return seen;
  }
}
/** The world map with this number, or null when the game has none. */
export async function openWorldMap(game, no) { const doc = await game.archive(mapPath(no)); return doc ? new WorldMap(game, no, doc) : null; }

/** What would crash the game or leave something out of reach. others: Map(no → WorldMap) of the worlds portals lead to. */
export async function checkWorldMap(map, { galaxies = [], worldOf = () => 0, others = new Map(), titleOf = (n) => n } = {}) {
  const out = [], add = (level, title, text, row = null, fix = null) => out.push({ level, title, text, row, fix }), at = (i) => `point ${i}`, seen = new Set(), exists = (n) => map.game.exists(`ObjectData/${n}.arc`), stages = new Set(galaxies);
  for (const p of map.points) { if (seen.has(p.Index)) add('error', `Two points have the number ${p.Index}`, 'Ways and galaxies find their point by its number.', p); seen.add(p.Index); }
  if (!map.point(0)) add('error', 'There is no point 0', 'The ship starts there the first time a world opens.');
  const ways = new Set(); for (const l of map.links) {
    const lost = [l.PointIndexA, l.PointIndexB].filter((i) => !map.point(i)); if (lost.length) add('error', `A way leads to ${at(lost[0])}, which does not exist`, 'The game crashes when it reads this way.', l, { label: 'Delete the way', run: () => map.remove(l, 'Delete way') });
    const key = [l.PointIndexA, l.PointIndexB].sort((a, b) => a - b).join('-'); if (ways.has(key)) add('warning', `Points ${key.replace('-', ' and ')} are connected twice`, 'One way is enough.', l, { label: 'Delete one', run: () => map.remove(l, 'Delete way') }); ways.add(key);
    if (l.PointIndexA === l.PointIndexB) add('warning', `A way of ${at(l.PointIndexA)} leads back to itself`, 'It cannot be used.', l, { label: 'Delete the way', run: () => map.remove(l, 'Delete way') });
    if (l.CloseStageName && !stages.has(l.CloseStageName)) add('warning', 'A way waits for a galaxy that does not exist', `${l.CloseStageName} is not in the game: this way never opens.`, l);
  }
  const reached = map.reached(), arrivals = new Set([...others.values()].flatMap((m) => m.parts.filter((p) => /WarpPoint$/.test(p.PartsTypeName) && p.Param00 === map.no).map((p) => p.Param01)));
  for (const p of map.points) if (p.Valid === 'o' && !reached.has(p.Index) && !arrivals.has(p.Index)) add('warning', `Nothing leads to point ${p.Index}`, 'Connect it to another point, or the player cannot go there.', p);
  const placed = new Map(); for (const g of map.galaxies) {
    if (!map.point(g.PointPosIndex)) add('error', `${titleOf(g.StageName)} is on ${at(g.PointPosIndex)}, which does not exist`, 'The game crashes when the map opens.', g);
    if (!stages.has(g.StageName)) add('error', `${g.StageName} does not exist`, 'The game crashes when the ship goes there.', g); else if (map.no !== GRAND && worldOf(g.StageName) !== map.no) add('warning', `${titleOf(g.StageName)} belongs to ${worldOf(g.StageName) ? worldTitle(worldOf(g.StageName)) : 'no world'}`, `Its own archive says so, and the game counts its stars there. On this map it should be ${worldTitle(map.no)}.`, g, { label: `Move it to ${worldTitle(map.no)}`, galaxy: g.StageName });
    if (!(await exists(g.MiniatureName))) add('error', `The miniature ${g.MiniatureName} does not exist`, 'The game crashes when the map opens.', g);
    if (placed.has(g.PointPosIndex)) add('warning', `Two galaxies are on ${at(g.PointPosIndex)}`, 'Only one of them can be entered.', g); placed.set(g.PointPosIndex, g);
  }
  if (map.no === 1 && !map.galaxies.some((g) => g.StageName === 'YosshiHomeGalaxy')) add('error', 'World 1 needs a galaxy called YosshiHomeGalaxy', 'Lubba points at it the first time the map opens, and the game crashes when it is not there. The galaxy itself can be another one with that name.');
  const gates = new Map(); for (const p of map.parts) {
    const what = partTitle(p.PartsTypeName); if (!map.point(p.PointIndex)) add('error', `${what} on ${at(p.PointIndex)}, which does not exist`, 'The game crashes when the map opens.', p, { label: 'Delete it', run: () => map.remove(p, `Delete ${what.toLowerCase()}`) });
    if (p.PartsTypeName === 'StarCheckPoint') { if (gates.has(p.PartsIndex)) add('error', `Two star gates have the number ${p.PartsIndex}`, 'The game remembers by this number which gates are open: opening one would open the other.', p, { label: 'Give it a free number', run: () => { let n = 0; while (gates.has(n)) n++; map.set(p, { PartsIndex: n }, 'Change star gate'); } }); gates.set(p.PartsIndex, p); if (p.Param00 > 120) add('info', `A star gate asks for ${p.Param00} stars`, 'More than the 120 of the normal game.', p); }
    if (p.PartsTypeName === 'EarthenPipe') { const end = map.point(p.Param00); if (!end) add('error', `The pipe on ${at(p.PointIndex)} leads to ${at(p.Param00)}, which does not exist`, 'Choose where it comes out.', p); else if (!map.partsAt(p.Param00).some((q) => q.PartsTypeName === 'EarthenPipe')) add('warning', `The pipe on ${at(p.PointIndex)} has no other end`, `There is no pipe on ${at(p.Param00)}.`, p, { label: 'Add the other end', run: () => map.edit('Add pipe', () => { map.partTable.rows.push(newRow(map.partTable, { PartsTypeName: 'EarthenPipe', PointIndex: p.Param00, Param00: p.PointIndex, Param01: -1, Param02: -1 })); }) }); if (map.linksOf(p.PointIndex).length > 1) add('info', `The pipe on ${at(p.PointIndex)} has more than one way`, 'When the player points past it, the ship can go in and out of the pipe more than once.', p); }
    if (p.PartsTypeName === 'TicoRouteCreator') { if (!map.point(p.Param01)) add('error', `The Hungry Luma on ${at(p.PointIndex)} builds a way to ${at(p.Param01)}, which does not exist`, 'Choose the point it leads to.', p); else if (!map.linkBetween(p.PointIndex, p.Param01)) add('warning', `The Hungry Luma on ${at(p.PointIndex)} has no way to open`, `Points ${p.PointIndex} and ${p.Param01} are not connected.`, p, { label: 'Connect them', run: () => map.edit('Connect points', () => { map.linkTable.rows.push(newRow(map.linkTable, { PointIndexA: p.PointIndex, PointIndexB: p.Param01, CloseStageScenarioNo: -1, IsSubRoute: 'o', IsColorChange: 'o' })); }) }); if (p.Param00 < 100) add('warning', 'A Hungry Luma asks for less than 100 Star Bits', 'Below 100 it cannot be fed: the Star Bits fly through it.', p, { label: 'Ask for 100', run: () => map.set(p, { Param00: 100 }, 'Change Hungry Luma') }); }
    if (/WarpPoint$/.test(p.PartsTypeName)) { const m = others.get(p.Param00); if (!m) add('error', `${what === 'World' ? 'A world' : 'A portal'} leads to world ${p.Param00}, which does not exist`, 'Choose a world.', p); else if (!m.point(p.Param01)) add('error', `${what === 'World' ? 'A world' : 'A portal'} leads to ${at(p.Param01)} of ${worldTitle(p.Param00)}, which does not exist`, 'Choose a point of that world.', p); }
  }
  const order = { error: 0, warning: 1, info: 2 }; return out.sort((a, b) => order[a.level] - order[b.level]);
}
/** Writes in a galaxy's own archive which world it belongs to. */
export async function setWorldOf(game, stage, no) {
  const doc = await game.archive(`StageData/${stage}/${stage}Scenario.arc`), f = doc?.files.find((x) => /galaxyinfo/i.test(x.path)); if (!f) throw new Error(`${stage} has no GalaxyInfo`);
  const t = doc.table(f.path); if (!t.rows.length) t.rows.push(newRow(t)); game.edit(`Move ${stage} to ${worldTitle(no)}`, [t], () => { t.rows[0].WorldNo = no; });
}

// A galaxy as the editor sees it: the main zone, the zones placed inside it, their layers, and the
// stars (scenarios) that switch layers on and off. Every list row becomes an item of one kind.
import { registerNames, newRow } from '../formats/bcsv.js';
import { columnsOf } from './camera-columns.js';
import { KIND_COLORS } from '../data/colors.js';
import { playedIn, starColor } from './star-look.js';

const T = (s, one, many, color, text) => ({ list: s, one, many, color, text });
export const KINDS = {
  object: T('objinfo', 'Object', 'Objects', KIND_COLORS.object, 'Planets, enemies, items, characters, stars: everything with a model or a behaviour.'),
  mappart: T('mappartsinfo', 'Moving part', 'Moving parts', KIND_COLORS.mappart, 'Pieces of ground that move, spin or slide by themselves.'),
  child: T('childobjinfo', 'Attached object', 'Attached objects', KIND_COLORS.child, 'Objects that ride on a moving part.'),
  gravity: T('planetobjinfo', 'Gravity', 'Gravity', KIND_COLORS.gravity, 'Fields that decide which way is down.'),
  area: T('areaobjinfo', 'Area', 'Areas', KIND_COLORS.area, 'Invisible volumes: water, death, lights, music, limits.'),
  camarea: T('cameracubeinfo', 'Camera area', 'Camera areas', KIND_COLORS.camarea, 'Volumes that change the camera while Mario is inside.'),
  start: T('startinfo', 'Start point', 'Start points', KIND_COLORS.start, 'Where Mario appears.'),
  path: T('commonpathinfo', 'Path', 'Paths', KIND_COLORS.path, 'Lines followed by objects, cameras and wire gravity.'),
  pos: T('generalposinfo', 'Named position', 'Named positions', KIND_COLORS.pos, 'Points other objects and cutscenes look up by name.'),
  demo: T('demoobjinfo', 'Cutscene', 'Cutscenes', KIND_COLORS.demo, 'Cutscenes that can play in this zone.'),
  sound: T('soundinfo', 'Sound', 'Sounds', KIND_COLORS.sound, 'Sounds that play from a point.'),
  zone: T('stageobjinfo', 'Zone', 'Zones', KIND_COLORS.zone, 'Other zones placed inside this one.'),
  debug: T('debugmoveinfo', 'Debug position', 'Debug positions', KIND_COLORS.debug, 'Leftover positions used by the developers.'),
  change: T('changeobjinfo', 'Changed object', 'Changed objects', KIND_COLORS.change, 'Objects changed between scenes.'),
};
const KIND_OF_LIST = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [v.list, k]));
export const LAYERS = ['Common', ...'ABCDEFGHIJKLMNOP'].map((x) => (x === 'Common' ? x : `Layer${x}`));
export const layerLabel = (l) => (l === 'Common' ? 'Always' : `Layer ${l.slice(-1)}`);
export const layerBit = (l) => (l === 'Common' ? -1 : l.toUpperCase().charCodeAt(5) - 65);

let nextId = 1;
const ids = new WeakMap();
export const rowId = (row) => { let i = ids.get(row); if (!i) ids.set(row, (i = nextId++)); return i; };

export class Zone {
  constructor(stage, name) { this.stage = stage; this.name = name; this.archives = {}; this.pathPoints = new Map(); this.instances = []; }
  async load() {
    const g = this.stage.game;
    if (g.id === 'smg1') { const a = await g.archive(`StageData/${this.name}.arc`); if (a) this.archives.Map = a; }
    else {
      const parts = ['Map', 'Design', 'Sound', 'Light', 'Demo', 'Ghost', 'UseResource', 'ZoneInfo'].filter((part) => this.stage.files.has(`stagedata/${this.name}/${this.name}${part}.arc`.toLowerCase()));
      const docs = await Promise.all(parts.map((part) => g.archive(`StageData/${this.name}/${this.name}${part}.arc`))); parts.forEach((part, i) => { if (docs[i]) this.archives[part] = docs[i]; });
    }
    this.scan();
    return this;
  }
  get missing() { return !this.archives.Map; }
  #lists = []; #seen = [];
  /** The tables of the things in it. Undoing takes files away or brings them back: then they are looked for again. */
  get lists() { const now = Object.values(this.archives).flatMap((d) => [d.files, d.files.length]); if (now.length !== this.#seen.length || now.some((x, i) => x !== this.#seen[i])) this.scan(); return this.#lists; }
  // Finds the tables again (after a table or an archive changed as a whole).
  scan() {
    this.#lists = []; this.#seen = Object.values(this.archives).flatMap((d) => [d.files, d.files.length]);
    for (const [part, doc] of Object.entries(this.archives)) for (const f of doc.files) {
      const p = f.path.split('/'), file = p.at(-1).toLowerCase(), kind = KIND_OF_LIST[file];
      if (!kind || p[0].toLowerCase() !== 'jmp') continue;
      const layer = kind === 'path' ? 'Common' : p.at(-2);
      let table; try { table = doc.table(f.path); } catch { continue; }
      this.#lists.push({ part, kind, table, layer: layer.toLowerCase() === 'common' ? 'Common' : `Layer${layer.slice(-1).toUpperCase()}` });
    }
  }
  list(kind, layer, part = null) { return this.lists.find((l) => l.kind === kind && l.layer === layer && (!part || l.part === part)) || null; }
  get layers() { return LAYERS.filter((l) => this.lists.some((x) => x.layer === l)); }
  items(kind = null) {
    const out = [];
    for (const l of this.lists) if (!kind || l.kind === kind) for (const row of l.table.rows) out.push({ id: rowId(row), zone: this, kind: l.kind, layer: l.layer, part: l.part, table: l.table, row });
    return out;
  }
  // The points of a path live in their own table, named by the path's number.
  pointsOf(row) {
    const list = this.list('path', 'Common', this.lists.find((l) => l.kind === 'path' && l.table.rows.includes(row))?.part);
    if (!list) return null;
    return list.table.doc.table(list.table.inner.replace(/commonpathinfo$/i, (m) => (m === m.toLowerCase() ? 'commonpathpointinfo' : 'CommonPathPointInfo') + `.${row.no}`));
  }
  get cameras() { const doc = this.archives.Map, f = doc?.files.find((x) => /cameraparam\.bcam$/i.test(x.path)); return f ? doc.table(f.path) : null; }
  get lights() { const doc = this.archives.Light, f = doc?.files.find((x) => /light\.bcsv$/i.test(x.path)); return f ? doc.table(f.path) : null; }
  has(kind, layer) { return !!this.list(kind, layer); }
}

export class Stage {
  constructor(game, name) { this.game = game; this.name = name; this.zones = new Map(); /** Every zone that was read, also those taken out since: undoing brings them back. */ this.known = new Map(); this.files = new Set(); this.scenario = null; }
  get main() { return this.zones.get(this.name); }
  // Always asked of the archive: preparing a galaxy for the engine, or taking that back, puts other tables in it.
  scenarioTable(re) { const f = this.scenarioDoc?.files.find((x) => re.test(x.path)); return f ? this.scenarioDoc.table(f.path) : null; }
  get zoneList() { return this.scenarioTable(/zonelist\.bcsv$/i); }
  get scenarios() { return this.scenarioTable(/scenariodata\.bcsv$/i); }
  get galaxyInfo() { return this.scenarioTable(/galaxyinfo\.bcsv$/i); }
  async load(onProgress = null) {
    const g = this.game;
    this.files = new Set((await g.list('StageData', true)).filter((f) => !f.dir).map((f) => `stagedata/${f.path.toLowerCase()}`));
    for (const [k, d] of g.docs || []) if (d?.created && d.files.length) this.files.add(k); // zones made here and not saved yet
    const sc = `StageData/${this.name}/${this.name}Scenario.arc`;
    if (this.files.has(sc.toLowerCase())) {
      this.scenarioDoc = await g.archive(sc);
      registerNames([this.name, ...(this.zoneList?.rows.map((r) => r.ZoneName) || [])]);
    }
    const names = [...new Set([this.name, ...(this.zoneList?.rows.map((r) => r.ZoneName) || [])])];
    let done = 0;
    const zones = await Promise.all(names.map(async (n) => { const z = await new Zone(this, n).load(); onProgress?.(n, ++done, names.length); return z; }));
    names.forEach((n, i) => { if (!zones[i].missing || n === this.name) { this.zones.set(n, zones[i]); this.known.set(n, zones[i]); } });
    if (this.main.missing && !this.scenarioDoc) throw new Error(`${this.name} was not found in this game`);
    this.link();
    return this;
  }
  // Where every zone is: a zone can be placed more than once, and zones can hold other zones.
  link() {
    const names = [...new Set([this.name, ...(this.zoneList?.rows.map((r) => r.ZoneName) || [])])].filter((n) => this.known.has(n)); // zones added, taken out, or undone
    if (names.join() !== [...this.zones.keys()].join()) { this.zones.clear(); for (const n of names) this.zones.set(n, this.known.get(n)); }
    for (const z of this.zones.values()) z.instances = [];
    const visit = (zone, chain, layers, depth) => {
      const inst = { zone, chain, layers, key: chain.map((r) => rowId(r)).join('.') || 'main' };
      zone.instances.push(inst);
      if (depth < 4) for (const it of zone.items('zone')) { const z = this.zones.get(it.row.name); if (z && z !== zone && !chain.includes(it.row)) visit(z, [...chain, it.row], [...layers, [zone.name, it.layer]], depth + 1); }
    };
    visit(this.main, [], [], 0);
    // Zones of the list that nothing places are still shown, at the origin.
    for (const z of this.zones.values()) if (!z.instances.length) z.instances.push({ zone: z, chain: [], layers: [], key: `loose:${z.name}`, loose: true });
  }
  scenarioRow(no) { return this.scenarios?.rows.find((r) => r.ScenarioNo === no) || null; }
  /** Is a layer of a zone on in a star? Common is always on. */
  layerOn(zoneName, layer, no) {
    if (layer === 'Common' || !no) return true;
    const row = this.scenarioRow(no); if (!row) return true;
    return !!((row[zoneName] ?? 0) >> layerBit(layer) & 1);
  }
  /** The colour of a star of this galaxy (see star-look.js), and the star whose layers it is played with. */
  starColor(no) { return starColor(this.game.id, this.name, this.scenarios?.rows || [], no, !!this.game.engine); }
  playedIn(no) { return this.scenarios && this.game.id === 'smg2' ? playedIn(this.scenarios.rows, no, !!this.game.engine) : no; }
  /** Is a zone placed in a star? One that nothing places is shown in all of them. */
  zoneIn(zoneName, no) { return !!this.zones.get(zoneName)?.instances.some((i) => i.layers.every(([z, l]) => this.layerOn(z, l, no))); }
  setLayer(zoneName, layer, no, on) {
    const row = this.scenarioRow(no), bit = 1 << layerBit(layer);
    if (!row || !this.scenarios.has(zoneName)) return;
    this.game.edit(`${on ? 'Show' : 'Hide'} ${layerLabel(layer)}`, [this.scenarios], () => { row[zoneName] = on ? row[zoneName] | bit : row[zoneName] & ~bit; });
  }
  items(kind) { return [...this.zones.values()].flatMap((z) => z.items(kind)); }
}
export async function openStage(game, name, onProgress) { return new Stage(game, name).load(onProgress); }

/** Galaxies of a game: folders of StageData with a scenario archive. Zones: every other stage. */
export async function listStages(game) {
  const all = (await game.list('StageData', true)).filter((f) => !f.dir).map((f) => ({ path: f.path, mod: f.mod }));
  const galaxies = [], zones = [];
  for (const f of all) {
    let m = f.path.match(/^([^/]+)\/\1Scenario\.arc$/i);
    if (m) { galaxies.push({ name: m[1], mod: f.mod || all.some((x) => x.mod && x.path.toLowerCase().startsWith(m[1].toLowerCase())) }); continue; }
    m = game.id === 'smg1' ? f.path.match(/^([^/]+)\.arc$/i) : f.path.match(/^([^/]+)\/\1Map\.arc$/i);
    if (m && !/^objnametable$/i.test(m[1])) zones.push({ name: m[1], mod: f.mod });
  }
  const g = new Set(galaxies.map((x) => x.name.toLowerCase()));
  return { galaxies, zones: zones.filter((z) => !g.has(z.name.toLowerCase())) };
}

export const nextFree = (used, from = 0) => { const s = new Set(used); let i = from; while (s.has(i)) i++; return i; };
// Values a new row of each kind starts from: -1 is "not used" for switches, groups and options.
export function defaultRow(table, kind, values = {}) {
  const row = newRow(table);
  for (const f of table.fields) {
    if (typeof row[f.name] === 'string') continue;
    if (/^(Obj_arg\d|point_arg\d|path_arg\d|SW_\w+|CameraSetId|MessageId|CastId|ViewGroupId|ShapeModelNo|CommonPath_ID|ClippingGroupId|GroupId|DemoGroupId|MapParts_ID|Obj_ID|GeneratorID|FollowId|Camera_id|ParentID|ParentId|ChildObjId|Priority)$/i.test(f.name)) row[f.name] = -1;
    if (/^scale_/.test(f.name) || f.name === 'ParamScale') row[f.name] = 1;
  }
  if (kind === 'gravity') Object.assign(row, { Range: -1, Distant: 0, Priority: 0, Inverse: 0, Power: 'Normal', Gravity_type: 'Normal' });
  if (kind === 'mappart') Object.assign(row, { MoveConditionType: 0, RotateSpeed: 0, RotateAngle: 0, RotateAxis: 0, RotateAccelType: 0, RotateStopTime: 0, RotateType: 0, ShadowType: 0, SignMotionType: 0, PressType: -1, FarClip: -1 });
  if (kind === 'area' && table.has('Priority')) row.Priority = -1;
  const more = columnsOf(table.inner); // made when they are needed: see camera-columns.js
  for (const [k, v] of Object.entries(values)) if (table.has(k) || (more?.[k] && v !== undefined && v !== more[k][1])) row[k] = v;
  return row;
}

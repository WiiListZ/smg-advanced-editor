// Galaxy 2 looks for the object of every star that a mission gives as soon as the galaxy opens: a star object with
// that number, in the layers the mission shows. When there is none it reads from nowhere and stops.
import { defaultRow, LAYERS, layerBit, openStage } from './stage.js';
import { isInside, isSeeker, STAR_OBJECT } from './star-look.js';

const low = (s) => String(s).toLowerCase();
/** Is it a star that the game can give? A PowerStarAppearPoint only says where one comes down. */
export const isStar = (row) => STAR_OBJECT.test(row?.name) && row.name !== 'PowerStarAppearPoint';
/** Is an item there while a star is played? The layers of the zones it is in count too. */
export const isShown = (stage, item, no) => stage.layerOn(item.zone.name, item.layer, no) && item.zone.instances.some((i) => !i.loose && i.layers.every(([zone, layer]) => stage.layerOn(zone, layer, no)));
const modeOf = (stage) => stage.galaxyInfo?.rows?.find((r) => r.Type === 'Mode')?.Param00Int || 0;
/** The missions that give a star nobody placed: [{ scene, no }]. */
export function lostStars(stage, game = stage.game) {
  if (game.id !== 'smg2' || !stage.scenarios) return []; const rows = stage.scenarios.rows, engine = !!game.engine, stars = stage.items('object').filter((i) => isStar(i.row)), out = []; if (engine && !stage.galaxyInfo?.has('Type')) return []; // still as it was in the original: the engine does not open it
  for (const r of rows) if (!isInside(r, engine)) for (let no = 1; no <= rows.length; no++) if (r.PowerStarId >> (no - 1) & 1 && !stars.some((i) => i.row.Obj_arg0 === no && isShown(stage, i, r.ScenarioNo))) out.push({ scene: r.ScenarioNo, no });
  return out;
}
/** A layer of the galaxy itself for one star only; the one that is always on when there is nothing better. */
function layerFor(stage, scene) {
  const { main, scenarios } = stage, others = scenarios.rows.filter((r) => r.ScenarioNo !== scene && !isInside(r, !!stage.game.engine)); if (!others.length || !scenarios.has(stage.name)) return 'Common';
  const on = (r, l) => (r[stage.name] ?? 0) >> layerBit(l) & 1, row = stage.scenarioRow(scene); return LAYERS.slice(1).find((l) => main.list('object', l) && on(row, l) && !others.some((r) => on(r, l))) || 'Common';
}
/** Copies the objects of one star for another one, a little beside them. For use inside an edit; their tables: `starTables`. */
export function copyStar(stage, from, to) {
  const side = 150; for (const i of stage.items('object').filter((x) => isStar(x.row) && x.row.Obj_arg0 === from)) { const a = (i.row.dir_y || 0) * Math.PI / 180, row = { ...i.row, Obj_arg0: to, pos_x: i.row.pos_x + Math.cos(a) * side, pos_z: i.row.pos_z - Math.sin(a) * side }; if ('l_id' in row) row.l_id = Math.max(0, ...i.zone.items('object').map((x) => x.row.l_id || 0)) + 1; i.table.rows.push(row); }
}
export const starTables = (stage, no) => [...new Set(stage.items('object').filter((i) => isStar(i.row) && i.row.Obj_arg0 === no).map((i) => i.table))];
/** Puts the missing stars where they can be seen: one without a number gets it, otherwise a new one stands near the start. In a hub the mission gives no star instead. One undo step. */
export function placeStars(game, stage, list = lostStars(stage)) {
  if (!list.length) return; const { main, scenarios } = stage; if (modeOf(stage) && !stage.items('object').some((i) => isStar(i.row))) { game.edit('The hub gives no star', [scenarios], () => { for (const { scene, no } of list) stage.scenarioRow(scene).PowerStarId &= ~(1 << (no - 1)); }); return; }
  const start = main.items('start').find((i) => (i.row.MarioNo ?? 0) === 0)?.row || { pos_x: 0, pos_y: 0, pos_z: 0, dir_y: 0 }, bare = stage.items('object').filter((i) => isStar(i.row) && !(i.row.Obj_arg0 > 0)), done = new Set();
  game.edit(list.length === 1 ? `Power Star of star ${list[0].no}` : 'Power Stars that were missing', [...new Set([main.archives.Map, ...bare.map((i) => i.table), ...LAYERS.map((l) => main.list('object', l)?.table)])].filter(Boolean), () => {
    for (const { scene, no } of list) {
      if (stage.items('object').some((i) => isStar(i.row) && i.row.Obj_arg0 === no && isShown(stage, i, scene))) continue; // one put for another mission is there in this one too
      const own = bare.find((i) => !done.has(i) && isShown(stage, i, scene)); if (own) { done.add(own); own.row.Obj_arg0 = no; continue; }
      // In front of Mario and above him, by the way he looks as he starts.
      const list = main.list('object', layerFor(stage, scene)) || main.list('object', 'Common'), a = (start.dir_y || 0) * Math.PI / 180, side = (done.size % 5 - 2) * 200; done.add(no);
      list.table.rows.push(defaultRow(list.table, 'object', { name: isSeeker(stage.scenarioRow(no), !!game.engine) ? 'GreenStar' : 'PowerStar', l_id: Math.max(0, ...stage.main.items('object').map((i) => i.row.l_id || 0)) + 1, Obj_arg0: no, pos_x: start.pos_x + Math.sin(a) * 500 + Math.cos(a) * side, pos_y: start.pos_y + 150, pos_z: start.pos_z + Math.cos(a) * 500 - Math.sin(a) * side }));
    }
  });
}
const listing = (l) => (l.length === 1 ? `star ${l[0]}` : `stars ${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
function problem(title, lost, hub, fix) {
  const numbers = [...new Set(lost.map((l) => l.no))].sort((a, b) => a - b), one = numbers.length === 1;
  return { level: 'error', stops: true, title: `${title ? `${title}: ` : ''}${hub ? (title ? 'its mission gives a star that is not there' : 'The mission of this scene gives a star that is not there') : `${title ? 'no' : 'No'} Power Star for ${listing(numbers)}`}`, text: `${hub ? 'A hub has no star of its own. ' : ''}As the galaxy opens, the game looks for the object of each star the mission gives, and stops when it is not there.`, items: [], fix: { label: hub ? 'Give no star' : one ? 'Add the Power Star' : 'Add the Power Stars', run: fix }, where: 'galaxies' };
}
const isHub = (stage) => !!modeOf(stage) && !stage.items('object').some((i) => isStar(i.row));
/** For the open galaxy. */
export function starProblems(game, stage) { const lost = lostStars(stage, game); return lost.length ? [problem('', lost, isHub(stage), () => placeStars(game, stage))] : []; }

const seen = new WeakMap(); // game → Map(galaxy → { sign, zones, lost, hub })
/** For all the galaxies that have something of their own here. more: what else to look for in each of them, { sign, look(stage, title, open) } (see engine-objects.js). */
export async function allStarProblems(game, { galaxies, titleOf, more = null }) {
  if (game.id !== 'smg2') return []; let cache = seen.get(game); if (!cache) seen.set(game, (cache = new Map())); const own = new Map(), out = [];
  for (const [key, f] of game.overlay?.files || []) { const m = /^stagedata\/([^/]+)\//.exec(key); if (m) own.set(m[1], `${own.get(m[1]) || ''}${key}|${f.size}|${f.time};`); }
  const open = (zone) => [...game.docs].some(([k, d]) => d?.dirty && k.startsWith(`stagedata/${zone}/`)); for (const [k, d] of game.docs) { const m = /^stagedata\/([^/]+)\//.exec(k); if (m && d?.dirty && !own.has(m[1])) own.set(m[1], ''); }
  // A look only: what is not being edited is not kept in memory.
  const look = { id: game.id, engine: game.engine, list: (...a) => game.list(...a), archive: (p) => game.peek(p) };
  if (own.size) for (const name of galaxies) {
    const zones = own.has(low(name)) || !cache.has(name) ? await zonesOf(game, name) : cache.get(name).zones, sign = zones.some(open) ? null : zones.map((z) => own.get(z) || '').join() + (more?.sign || ''); if (!zones.some((z) => own.has(z))) { cache.set(name, { zones }); continue; }
    let was = cache.get(name); if (!was || sign === null || was.sign !== sign) { const stage = await openStage(look, name).catch(() => null); was = { sign, zones, lost: stage ? lostStars(stage) : [], hub: !!stage && isHub(stage), more: stage && more ? await more.look(stage, titleOf(name), () => openStage(game, name)) : [] }; cache.set(name, was); }
    if (was.lost.length) out.push({ ...problem(titleOf(name), was.lost, was.hub, async () => placeStars(game, await openStage(game, name))), galaxy: name }); out.push(...was.more.map((p) => ({ ...p, galaxy: name })));
  }
  return out;
}
async function zonesOf(game, name) { const sc = await game.peek(`StageData/${name}/${name}Scenario.arc`).catch(() => null), f = sc?.files.find((x) => /zonelist\.bcsv$/i.test(x.path)); return [...new Set([low(name), ...(f ? sc.table(f.path).rows.map((r) => low(r.ZoneName)) : [])])]; }

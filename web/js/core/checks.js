// Mistakes that make a galaxy crash, look wrong or impossible to finish, with a way to fix them.
// Each problem: { level: 'error'|'warning'|'info', title, text, items, fix: { label, run() } | null }.
import { layerLabel, nextFree } from './stage.js';
import { limitsOf } from './limits.js';
import { hostFor, isInside, isSeeker } from './star-look.js';
import { Music } from './music.js';
import { FIRST_MOVIE, GAME_MOVIES, SKIPS, movieFile } from './movie-program.js';
import { messageFolder, messagesOf, zoneTitle } from './names.js';
import { MOST_ZONES, twiceInStar } from './zones.js';

const SWITCHES = ['SW_APPEAR', 'SW_DEAD', 'SW_A', 'SW_B', 'SW_SLEEP', 'SW_AWAKE', 'SW_PARAM'];
/** Every use of a switch: { id, scope, role: 'sets'|'waits'|'both', field, item }. From 1000 up a switch is shared by the whole galaxy. */
export function switchUses(stage) {
  const out = [];
  for (const it of stage.items()) for (const f of SWITCHES) {
    const id = it.row[f]; if (!(id >= 0)) continue;
    const area = it.kind === 'area' && /^Switch/.test(it.row.name);
    out.push({ id, scope: id >= 1000 ? '*' : it.zone.name, role: f === 'SW_DEAD' || (area && f === 'SW_A') ? 'sets' : /^SW_[AB]$/.test(f) && !(it.kind === 'gravity' || it.kind === 'area' || it.kind === 'camarea') ? 'both' : 'waits', field: f, item: it });
  }
  return out;
}
export function switchGroups(stage) {
  const groups = new Map();
  for (const u of switchUses(stage)) { const k = `${u.scope}|${u.id}`; if (!groups.has(k)) groups.set(k, { key: k, id: u.id, scope: u.scope, uses: [] }); groups.get(k).uses.push(u); }
  return [...groups.values()].sort((a, b) => (a.scope === b.scope ? a.id - b.id : a.scope < b.scope ? -1 : 1));
}
/** A number no switch of the zone (or, shared, of the galaxy) uses yet. */
/** The game keeps 128 switches for each zone, numbered from 0, and 128 for the whole galaxy, numbered from 1000. */
export const SWITCHES_EACH = 128;
export const isSwitch = (id) => id >= 0 && id % 1000 < SWITCHES_EACH && id < 2000;
/** What it takes to make a switch one of the whole galaxy, or one of its zone, with everything in `zones` that uses it:
 *  its new number (the matching one when it is free; null: none is), those uses, and the ones elsewhere that keep the old number. */
export function moveSwitch(stage, zones, id, shared) {
  const all = switchUses(stage), names = new Set(zones.map((z) => z.name)), uses = all.filter((u) => u.id === id && names.has(u.item.zone.name)), left = id >= 1000 ? all.filter((u) => u.id === id && !names.has(u.item.zone.name)) : [];
  const from = shared ? 1000 : 0, taken = new Set(all.filter((u) => (shared ? u.id >= 1000 : names.has(u.scope))).map((u) => u.id)), like = from + id % 1000, next = isSwitch(like) && !taken.has(like) ? like : nextFree(taken, from); return { id: isSwitch(next) ? next : null, uses, left };
}
export const freeSwitch = (stage, zone, shared = false) => nextFree(switchUses(stage).filter((u) => (shared ? u.id >= 1000 : u.scope === zone.name)).map((u) => u.id), shared ? 1000 : 0);

/** engine: the game has Galaxy Level Engine, which finds galaxies and music its own way. */
export async function findProblems(game, stage, { exists = null, engine = false } = {}) {
  const hasMovie = async (v) => { const n = v >= FIRST_MOVIE ? v % SKIPS : v, path = n >= FIRST_MOVIE ? movieFile(n) : GAME_MOVIES[n] && `MovieData/${GAME_MOVIES[n]}.thp`; return !!path && (await game.exists(path)); };
  const out = [], add = (level, title, text, items = [], fix = null) => out.push({ level, title, text, items, fix });
  const zones = [...stage.zones.values()], galaxy = !!stage.scenarios, main = stage.main;
  const placed = new Set([stage.name, ...stage.items('zone').map((i) => i.row.name)]);
  // ---- Zones
  if (galaxy && stage.zoneList) {
    const listed = new Set(stage.zoneList.rows.map((r) => r.ZoneName));
    for (const n of placed) if (n !== stage.name && !listed.has(n)) {
      const items = stage.items('zone').filter((i) => i.row.name === n);
      add('error', `${zoneTitle(n)} is not in the zone list`, 'The game loads only the zones of the galaxy\'s list: this one would crash it.', items, { label: 'Add it to the list', run: () => game.edit(`Add ${n} to the zone list`, [stage.zoneList], () => stage.zoneList.rows.push({ ...stage.zoneList.rows[0], ZoneName: n })) });
    }
    if (listed.size > MOST_ZONES || stage.items('zone').length > MOST_ZONES) add('error', listed.size > MOST_ZONES ? `There are ${listed.size} zones` : `Zones stand in ${stage.items('zone').length} places`, `The game has room for ${MOST_ZONES}: it writes the rest over something else. Take some out.`, stage.items('zone').slice(MOST_ZONES));
    for (const { name, places } of twiceInStar(stage)) add('error', `${zoneTitle(name)} stands in ${places.length} places of the same star`, 'The game shows a zone only once in a star: everything in it lands in the first place. Delete the others, or add a copy of the zone for each.', places);
    const inside = stage.items('zone').filter((i) => i.zone !== main); if (inside.length) add('warning', 'A zone is placed inside another zone', 'The game only puts in place the zones of the main one: these do not appear.', inside);
    for (const n of listed) if (!stage.zones.has(n)) add('error', `The files of ${zoneTitle(n)} are missing`, `The zone list names ${n}, but the game has no archive for it.`, stage.items('zone').filter((i) => i.row.name === n));
  }
  // ---- What the game itself can hold (Galaxy 2)
  if (galaxy && game.id === 'smg2' && !engine) {
    const count = (await game.list('StageData', true)).filter((f) => !f.dir && /^([^/]+)[/]\1Scenario\.arc$/i.test(f.path)).length;
    const { galaxies: most } = limitsOf(game.id); if (count > most) add('error', `There are ${count} galaxies`, `Galaxy 2 stops while it starts when it finds more than ${most}. Delete one of the new ones, or take Galaxy Level Engine, which has room for more.`);
    const music = (await game.archive('AudioRes/Info/StageBgmInfo.arc').catch(() => null)), rows = music?.table('ScenarioBgmInfo.bcsv')?.rows, table = music?.table('StageBgmInfo.bcsv'), lost = rows && table ? [...new Set(rows.map((r) => r.StageName))].filter((n) => n && !table.rows.some((r) => r.StageName === n)) : [];
    if (lost.length) add('error', `The music of ${lost.map((n) => zoneTitle(n)).join(', ')} is only in one table`, 'A galaxy in ScenarioBgmInfo needs a row in StageBgmInfo too: without it a console stops while the game starts.', [], { label: 'Add the row', run: () => new Music(game).complete(music, lost) });
  }
  // ---- Start points
  const starts = main?.items('start') || [];
  if (galaxy && !stage.items('start').some((i) => (i.row.MarioNo ?? 0) === 0)) add('error', 'There is no start point 0', 'Mario starts a star at start point 0. Without it the galaxy cannot begin.', starts);
  // ---- Zone by zone
  for (const z of zones) {
    const items = z.items(), paths = z.items('path'), pathIds = new Set(paths.map((p) => p.row.l_id));
    const lost = items.filter((i) => i.row.CommonPath_ID >= 0 && !pathIds.has(i.row.CommonPath_ID));
    if (lost.length) add('error', 'A path is missing', `${lost.length === 1 ? 'This follows' : 'These follow'} a path that ${zoneTitle(z.name)} does not have.`, lost, { label: 'Use no path', run: () => game.edit('Clear missing paths', lost.map((i) => i.table), () => { for (const i of lost) i.row.CommonPath_ID = -1; }) });
    for (const p of paths) {
      const pts = z.pointsOf(p.row), count = p.table.fields.find((f) => /^\[?88C159FD\]?$|^num_pnt$/i.test(f.name))?.name;
      if (!pts) add('error', 'A path has no points', 'The table with its points is missing from the zone.', [p]);
      else if (count && p.row[count] !== pts.rows.length) add('warning', 'A path counts its points wrong', `It says ${p.row[count]} points and has ${pts.rows.length}.`, [p], { label: 'Correct the number', run: () => game.edit('Correct the point count', [p.table], () => { p.row[count] = pts.rows.length; }) });
    }
    const twins = new Map(); for (const p of paths) twins.set(p.row.l_id, [...(twins.get(p.row.l_id) || []), p]);
    for (const [id, list] of twins) if (list.length > 1) add('error', `Two paths have the ID ${id}`, 'Whatever follows this path gets only the first one.', list, { label: 'Give the second a free ID', run: () => game.edit('Free path ID', list.map((p) => p.table), () => { for (const p of list.slice(1)) p.row.l_id = nextFree(z.items('path').map((x) => x.row.l_id)); }) });
    const flat = items.filter((i) => ['scale_x', 'scale_y', 'scale_z'].some((f) => i.row[f] === 0) && !['start', 'pos', 'debug'].includes(i.kind));
    if (flat.length) add('warning', 'Something has size 0', 'With a scale of 0 it cannot be seen or touched.', flat, { label: 'Set it to 1', run: () => game.edit('Fix the scale', flat.map((i) => i.table), () => { for (const i of flat) for (const f of ['scale_x', 'scale_y', 'scale_z']) if (i.row[f] === 0) i.row[f] = 1; }) });
    // Cameras named by areas and start points
    const cams = new Set((z.cameras?.rows || []).map((r) => String(r.id).toLowerCase()));
    const blind = z.cameras ? z.items('camarea').filter((i) => i.row.Obj_arg0 >= 0 && !cams.has(`c:${i.row.Obj_arg0.toString(16).padStart(4, '0')}`)) : [];
    if (blind.length) add('warning', 'A camera area has no camera', 'The camera with its number does not exist in the zone, so nothing changes inside it. The Cameras tab can make it.', blind);
    const restart = z.items('area').filter((i) => /^Restart/.test(i.row.name) && i.row.Obj_arg0 >= 0 && !stage.items('start').some((s) => (s.row.MarioNo ?? 0) === i.row.Obj_arg0));
    if (restart.length) add('error', 'A restart area leads nowhere', 'No start point has the number in its option 0.', restart);
    const parts = new Set([...z.items('mappart'), ...z.items('object')].map((i) => i.row.l_id));
    const loose = z.items('child').filter((i) => { const id = i.row.ParentID ?? i.row.ParentId; return id >= 0 && !parts.has(id); });
    if (loose.length) add('warning', 'An attached object lost its moving part', 'No moving part of the zone has the ID it is attached to.', loose);
  }
  // ---- Switches nothing turns on
  for (const g of switchGroups(stage)) {
    if (!isSwitch(g.id)) { const whole = g.scope === '*', to = moveSwitch(stage, whole ? zones : [stage.zones.get(g.scope)], g.id, whole); add('error', `There is no switch ${g.id}`, `The game has the switches 0 to 127 for each zone and 1000 to 1127 for the whole galaxy. With another number it writes over something else.`, g.uses.map((u) => u.item), to.id === null ? null : { label: `Change it to ${to.id}`, run: () => game.edit(`Switch ${g.id} becomes ${to.id}`, [...new Set(g.uses.map((u) => u.item.table))], () => { for (const u of g.uses) u.item.row[u.field] = to.id; }) }); }
    if (g.uses.some((u) => u.role !== 'waits')) continue;
    const waits = g.uses.filter((u) => u.field === 'SW_APPEAR'); if (!waits.length) continue;
    add('warning', `Nothing turns on switch ${g.id}`, `${waits.length === 1 ? 'This waits' : 'These wait'} for it to appear, so ${waits.length === 1 ? 'it stays' : 'they stay'} hidden.`, waits.map((u) => u.item), { label: 'Show without the switch', run: () => game.edit(`Clear switch ${g.id}`, waits.map((u) => u.item.table), () => { for (const u of waits) u.item.row.SW_APPEAR = -1; }) });
  }
  // ---- Stars
  if (galaxy) {
    const objects = stage.items().filter((i) => i.row.name);
    for (const s of stage.scenarios.rows) {
      const zonesLost = zones.filter((z) => z !== main && stage.zoneList?.rows.some((r) => r.ZoneName === z.name) && !stage.scenarios.has(z.name));
      if (zonesLost.length && s === stage.scenarios.rows[0]) add('error', 'The star table does not know a zone', `${zonesLost.map((z) => zoneTitle(z.name)).join(', ')}: the layers it shows are missing from the star table.`, [], null);
      // A green or hidden star is found inside a normal one, which has to give it.
      const inside = game.id === 'smg2' && isInside(s, engine), green = inside && isSeeker(s, engine), giver = inside && hostFor(stage.scenarios.rows, s.ScenarioNo, engine);
      if (giver) add('warning', `No star gives ${green ? 'green' : 'hidden'} star ${s.ScenarioNo}`, `Mario finds a ${green ? 'green' : 'hidden'} star inside one of the normal ones, and none of them gives this one.`, [], { label: `Give it in star ${giver}`, run: () => game.edit(`Give star ${s.ScenarioNo} in star ${giver}`, [stage.scenarios], () => { stage.scenarioRow(giver).PowerStarId |= 1 << (s.ScenarioNo - 1); }) });
      // Galaxy 2 stops without the object of a star (star-places.js); in Galaxy 1 the hidden ones do without.
      if (game.id === 'smg1' && s.PowerStarId && !objects.some((i) => /^(PowerStar|GrandStar|.*PowerStar)$/.test(i.row.name) && stage.layerOn(i.zone.name, i.layer, s.ScenarioNo)) && !/Boss|Koopa/.test(stage.name)) add('info', `Star ${s.ScenarioNo} shows no Power Star`, 'No Power Star is placed in the layers of this star. That is fine when a boss, a character or a switch gives it.', []);
    }
    if (main && !stage.items('gravity').length) add('error', 'There is no gravity', 'Mario floats away from every surface. Add a gravity field around each planet.', []);
  }
  // ---- Movies
  if (game.id === 'smg1') {
    const starters = stage.items('object').filter((i) => i.row.name === 'MovieStarter'), lost = []; for (const i of starters) if (!(await hasMovie(i.row.Obj_arg0))) lost.push(i);
    if (lost.length) add('error', 'A movie is missing', `${lost.length === 1 ? 'This starts a movie' : 'These start movies'} the game does not have: it stops when it looks for the file. Choose another one in the Inspector.`, lost);
    const never = starters.filter((i) => !(i.row.SW_APPEAR >= 0)); if (never.length) add('warning', 'A movie never starts', 'It waits for the switch it appears with, and has none.', never);
  }
  // ---- Models
  if (exists) {
    const seen = new Map(); for (const i of [...stage.items('object'), ...stage.items('mappart')]) seen.set(i.row.name, [...(seen.get(i.row.name) || []), i]);
    for (const [name, items] of seen) if (await exists(name) === false) add('error', `The model of ${name} is missing`, `The game's list of objects says it has a model, but ObjectData/${name}.arc does not exist: the galaxy would crash.`, items);
  }
  const order = { error: 0, warning: 1, info: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]).map((p, i) => ({ ...p, id: `${i}|${p.title}` }));
}
export { SWITCHES, layerLabel, messageFolder, messagesOf };

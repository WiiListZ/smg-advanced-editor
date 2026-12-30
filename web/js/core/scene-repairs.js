// Cutscenes the game would stop at: it gets the camera of a scene from the first one who takes part in it, so a scene
// with shots and nobody in it reads from nowhere. An object nobody sees takes part for them. It is the same with
// somebody who is told to talk and is not one of the few who may.
import { TALKS, actionKind } from '../data/cutscene-words.js';
import { HELPER, KEEPER, sceneRole } from '../data/scene-members.js';
import { Cutscene, isOfTheGame } from './cutscenes.js';
import { defaultRow } from './stage.js';

const ACTS = ['object', 'mappart', 'child'];
const sheetsOf = (game, zone) => (game.id === 'smg1' ? 'ObjectData/DemoSheet.arc' : `StageData/${zone}/${zone}Demo.arc`);
/** Those linked to a scene: demo is its entry in a zone. */
export const linkedTo = (demo) => demo.zone.items().filter((i) => ACTS.includes(i.kind) && i.row.DemoGroupId === demo.row.l_id);
/** Does somebody of a scene take part for sure ('yes'), or could an object that is not of the game ('maybe')? changed: with the change to the program. */
export function takesPart(game, items, changed = false) { let maybe = false; for (const i of items) { const r = sceneRole(game.id, i.row.name, changed); if (r.acts) return 'yes'; if (!r.known) maybe = true; } return maybe ? 'maybe' : 'no'; }
/** What the helper is like: at the entry of the scene, too small to be touched. */
export const helperValues = (demo) => ({ name: HELPER, pos_x: demo.row.pos_x, pos_y: demo.row.pos_y, pos_z: demo.row.pos_z, scale_x: 0.01, scale_y: 0.01, scale_z: 0.01, DemoGroupId: demo.row.l_id });
/** The helper that also keeps the way of moving cameras. */
export const keeperValues = (demo) => ({ ...helperValues(demo), name: KEEPER });
/** The scenes made here: { demo, cut }. For its own ones the game brings somebody in by name. */
async function scenesOf(game, stage) {
  const out = []; for (const zone of stage.zones.values()) {
    if (zone.missing) continue; const demos = zone.items('demo').filter((d) => d.row.name === 'DemoGroup' && d.row.TimeSheetName && !isOfTheGame(game, d.row.TimeSheetName, zone.name)); if (!demos.length) continue;
    const path = sheetsOf(game, zone.name), doc = await game.peek(path).catch(() => null); if (doc) for (const demo of demos) out.push({ demo, cut: new Cutscene(game, { id: demo.row.TimeSheetName, sheet: demo.row.TimeSheetName, path }, doc) });
  } return out;
}
/** Has a scene shots, and nobody who takes part for sure or perhaps? */
const lonely = (game, { demo, cut }, changed) => cut.rows('camera').some((r) => r.PartName) && takesPart(game, linkedTo(demo), changed) === 'no';
/** Those who are told to talk in a scene and cannot, by the names of the game. */
export const mutes = (game, cut, { changed = false, nameOf }) => [...new Set(cut.rows('action').filter((r) => TALKS.has(actionKind(game.id, r.ActionType))).map((r) => nameOf(r.CastName)).filter((n) => { const r = sceneRole(game.id, n, changed); return r.known && !r.talks; }))];
/** Puts the helper into these scenes. */
export function putHelpers(game, demos) {
  const jobs = demos.map((d) => ({ d, list: d.zone.list('object', d.layer || 'Common') || d.zone.list('object', 'Common') })).filter((j) => j.list?.table); if (!jobs.length) return 0;
  game.edit('Put a helper into cutscenes', [...new Set(jobs.map((j) => j.list.table))], () => { for (const { d, list } of jobs) { const row = defaultRow(list.table, 'object', helperValues(d)), used = new Set(d.zone.items('object').map((i) => i.row.l_id)); let n = 0; while (used.has(n)) n++; row.l_id = n; list.table.rows.push(row); } }); return jobs.length;
}
const named = (list) => list.map((d) => `“${d.row.DemoName || d.row.TimeSheetName}”`).join(', ');
/** What stops the game in the cutscenes of a galaxy. rules: { changed: every character takes part, nameOf(name in the tables): the object, change: lets every character take part, when that can be done }. */
async function problems(game, stage, { changed = false, nameOf = null, change = null }, name = '', open = async () => stage) {
  const all = await scenesOf(game, stage), alone = all.filter((x) => lonely(game, x, changed)).map((x) => x.demo), mute = nameOf ? all.filter((x) => mutes(game, x.cut, { changed, nameOf }).length) : [], out = [], start = name ? `${name}: a` : 'A';
  if (alone.length) out.push({ level: 'error', stops: true, title: `${start} cutscene has shots, but nobody takes part in it`, text: `${named(alone)}. The game gets the camera of a scene from the first one who takes part, and stops without. A small object that nobody sees can do it.`, items: name ? [] : alone, fix: { label: 'Add the helper', run: async () => { const s = await open(); putHelpers(game, (await scenesOf(game, s)).filter((x) => lonely(game, x, changed)).map((x) => x.demo)); } } });
  if (mute.length) out.push({ level: 'error', stops: true, title: `${start} cutscene lets somebody talk who may not`, text: `${named(mute.map((x) => x.demo))}. In a scene this game only lets a few characters talk, and stops when another one is told to.${change ? ' A small change to its program lets everybody.' : ' Give the words to another one.'}`, items: name ? [] : mute.map((x) => x.demo), ...(change ? { fix: { label: 'Let everybody talk', run: change } } : {}) });
  return out;
}
/** For the repairs of the whole game (see allStarProblems) and of the open galaxy. */
export const sceneFits = (game, rules) => ({ sign: ((f) => (f ? `${f.size}|${f.time}` : ''))(game.overlay?.files.get('objectdata/demosheet.arc')) + !!rules.changed + !!rules.change, look: (stage, name, open) => problems(game, stage, rules, name, open) });
export const sceneProblems = (game, stage, rules) => problems(game, stage, rules);
/** Two things to look for in every galaxy, as one. */
export const both = (a, b) => ({ sign: `${a.sign}&${b.sign}`, look: async (...x) => [...(await a.look(...x)), ...(await b.look(...x))] });

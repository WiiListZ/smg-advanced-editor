// What goes wrong in the game though nothing looks wrong in the editor: names that the game reads and does not
// find, stars that are not placed, and objects that still look for the files of the one they were copied from. Everything here can be put
// right by itself. Problems have the form of checks.js; stops: the game cannot go on with it.
import { gameArchives } from '../data/archives.js';
import { stoppingFits } from './engine-objects.js';
import { giveNames, lostNames, readScene, sceneOf } from './make-galaxy.js';
import { memoryProblems, roomProblems, roomSign } from './memory.js';
import { ownZones } from './own-zones.js';
import { both, sceneFits, sceneProblems } from './scene-repairs.js';
import { speakerProblems } from './speakers.js';
import { pathProblems } from './paths.js';
import { openStage } from './stage.js';
import { mendTables, strayTables } from './new-model.js';
import { allStarProblems, starProblems } from './star-places.js';

const low = (s) => String(s).toLowerCase(), listing = (names) => (names.length < 4 ? names.join(', ') : `${names.slice(0, 3).join(', ')} and ${names.length - 3} more`);

// ---- Names ----------------------------------------------------------------------------------------------
const hubsOf = (scenes) => scenes.filter((s) => s.hub).map((s) => s.name);
/** Gives a galaxy the names it lacks. rows: its stars, when they are not on the disk yet; also: more to edit in the same step. */
export async function fillNames(game, name, { titleOf, engine = false, rows = null, also = null }) { const scene = rows ? sceneOf(game, name, rows, [], engine) : await readScene(game, name, engine); await giveNames(game, await lostNames(game, [scene]), { title: titleOf, hubs: hubsOf([scene]), also }); }
/** Scenes that the pause menu cannot name. scenes: see sceneOf */
export async function nameProblems(game, scenes, titleOf) {
  const lost = await lostNames(game, scenes); if (!lost.size) return []; const names = [...lost.keys()], one = names.length === 1, o = lost.get(names[0]);
  return [{ level: 'error', stops: true, title: one ? `${titleOf(names[0])} has ${o.title ? 'names missing' : o.stars.length === 1 ? `no name for star ${o.stars[0].no}` : `no names for stars ${o.stars.map((s) => s.no).join(', ')}`}` : `${names.length} galaxies have names missing`, text: `${one ? '' : `${listing(names.map(titleOf))}. `}The game reads the names of a galaxy and of its star as it loads, for the pause menu, and stops when one is not there in the language of the console.`, items: [], fix: { label: 'Add the names', run: () => giveNames(game, lost, { title: titleOf, hubs: hubsOf(scenes) }) }, where: 'galaxies' }];
}
/** Without the engine, the scenes that have no names on the disc either (the ship, the world maps) do without. */
async function named(game, scenes) { const lost = await lostNames(game, scenes), out = []; for (const s of scenes) { const o = lost.get(s.name); if (o && (o.stars.length < s.stars.length || !(await game.readOriginal(`StageData/${s.name}/${s.name}Scenario.arc`)))) out.push(s); } return out; }
/** The galaxies that were changed or added. */
async function changedScenes(game, galaxies) { const out = []; for (const name of galaxies) if (game.modFiles.has(`stagedata/${low(name)}/${low(name)}scenario.arc`)) out.push(await readScene(game, name)); return named(game, out); }

// ---- The storybook ---------------------------------------------------------------------------------------
// Without Galaxy Level Engine the game goes by the name of the galaxy: only in these does it load the pages of the storybook.
const STORIES = ['peachcastlegalaxy', 'mariofaceshipgalaxy', 'staffrollgalaxy'], PAGES = /^(StoryBookAreaText|OpeningDemoObj)$/;
const pagesOf = (stage) => (stage.game?.id !== 'smg2' || STORIES.includes(low(stage.name)) ? [] : stage.items().filter((i) => PAGES.test(i.row.name)));
/** Takes out what turns the pages of the storybook. The original keeps it: a galaxy that shares its zones gets copies of them. Returns how many there were. */
export async function closeBook(game, stage) { if ((await ownZones(game, stage, [...new Set(pagesOf(stage).map((i) => i.zone.name))])).size) stage = await openStage(game, stage.name); const items = pagesOf(stage), gone = new Set(items.map((i) => i.row)); if (items.length) game.edit('Take out the storybook', [...new Set(items.map((i) => i.table))], () => { for (const t of new Set(items.map((i) => i.table))) t.rows = t.rows.filter((r) => !gone.has(r)); }); return items.length; }
function storyProblems(game, stage, { name = '', open = async () => stage } = {}) {
  const items = pagesOf(stage); if (!items.length) return [];
  return [{ level: 'error', stops: true, title: `${name ? `${name}: the` : 'The'} storybook is not there in this galaxy`, text: 'The game loads the pages of the storybook only in the galaxy of the prologue, by its name. In any other one, what turns the pages stops the game.', items: name ? [] : items, fix: { label: 'Take it out', run: async () => closeBook(game, await open()), reopens: true }, where: 'galaxies' }];
}
const stories = (game) => ({ sign: '', look: async (stage, name, open) => storyProblems(game, stage, { name, open }) });

// ---- Objects --------------------------------------------------------------------------------------------
const seen = new WeakMap(); // game → Map(file as it is on the disk → what was found in it)
/** Objects added here whose tables name the files of another object. only: a Set of names, in lower case. */
export async function objectProblems(game, { only = null, titleOf = (n) => n } = {}) {
  if (game.id !== 'smg2') return []; const known = gameArchives(game.id), born = await game.originalObjects(), found = []; let cache = seen.get(game); if (!cache) seen.set(game, (cache = new Map()));
  for (const key of new Set([...game.modFiles, ...[...game.docs].filter(([, d]) => d?.created && d.files.length).map(([k]) => k)])) {
    const id = /^objectdata\/([^/]+)\.arc$/.exec(key)?.[1]; if (!id || known.has(id) || born.has(key) || (only && !only.has(id))) continue;
    const f = game.overlay?.files.get(key), open = game.docs.get(key), name = (f?.path || open?.path || key).split('/').pop().replace(/\.arc$/i, ''), sign = open?.dirty || !f ? null : `${key}|${f.size}|${f.time}`; let bad = sign ? cache.get(sign) : undefined;
    if (bad === undefined) { const doc = await game.peek(`ObjectData/${name}.arc`).catch(() => null); if (open?.dirty) open.flush(); bad = doc ? strayTables(doc.files, name) : null; if (sign) cache.set(sign, bad); } if (bad) found.push({ name, ...bad });
  }
  const mend = (list) => async () => { const docs = []; for (const o of list) docs.push([await game.archive(`ObjectData/${o.name}.arc`), o.name]); game.edit('Mend copies of objects', docs.map(([d]) => d), () => { for (const [d, n] of docs) mendTables(d, n); }); }, solid = found.filter((o) => o.solid), look = found.filter((o) => !o.solid), out = [];
  if (solid.length) out.push({ level: 'error', stops: true, title: solid.length === 1 ? `${titleOf(solid[0].name)} looks for a collision that is not there` : `${solid.length} objects look for a collision that is not there`, text: `${solid.length === 1 ? 'It still asks' : `${listing(solid.map((o) => titleOf(o.name)))}. They still ask`} for the files of the object ${solid.length === 1 ? 'it was' : 'they were'} copied from: the game stops as the galaxy loads.`, objects: solid.map((o) => o.name), items: [], fix: { label: 'Mend', run: mend(solid) } });
  if (look.length) out.push({ level: 'error', title: look.length === 1 ? `${titleOf(look[0].name)} shows the model of another object` : `${look.length} objects show the model of another one`, text: `${look.length === 1 ? 'In the game it looks like the object it was' : `${listing(look.map((o) => titleOf(o.name)))}. In the game they look like the objects they were`} copied from, without what you changed.`, objects: look.map((o) => o.name), items: [], fix: { label: 'Mend', run: mend(look) } });
  return out;
}
// Words and paths that the game takes for granted.
const takenForGranted = (game, titleOf) => ({ sign: '', look: async (stage, name, open) => [...speakerProblems(game, stage, { name, titleOf, open }), ...pathProblems(game, stage, { name, titleOf, open })] });
/** Models that do not fit in the memory of a galaxy. */
const room = (game, options) => ({ sign: roomSign(game), look: async (stage, name) => roomProblems(game, stage, { ...options, name }) });
/** All of it, for the whole game. stage: the open galaxy, for Galaxy 1, whose other galaxies are not looked at. engine: Galaxy Level Engine names its galaxies in checkGle; version: which one it is; scenes: who may act in cutscenes (see scene-repairs.js). */
export const findRepairs = async (game, { galaxies, titleOf, objectTitle, engine = false, version = 3, scenes = {}, stage = null }) => [...(stage && game.id === 'smg1' ? [...speakerProblems(game, stage, { titleOf: objectTitle }), ...pathProblems(game, stage, { titleOf: objectTitle })] : []), ...(engine ? [] : await nameProblems(game, await changedScenes(game, galaxies), titleOf)), ...(await allStarProblems(game, { galaxies, titleOf, more: both(both(engine ? stoppingFits(game, version) : stories(game), sceneFits(game, scenes)), both(takenForGranted(game, objectTitle), room(game, { titleOf, objectTitle, engine }))) })), ...(await memoryProblems(game, { galaxies, titleOf, engine })), ...(await objectProblems(game, { titleOf: objectTitle }))];
/** What concerns the open galaxy. */
export async function stageRepairs(game, stage, { titleOf, objectTitle, engine = false, scenes = {} }) {
  const items = [...stage.items('object'), ...stage.items('mappart')], objects = await objectProblems(game, { only: new Set(items.map((i) => low(i.row.name))), titleOf: objectTitle }); for (const p of objects) { const names = new Set(p.objects.map(low)); p.items = items.filter((i) => names.has(low(i.row.name))); }
  const rows = stage.scenarios?.rows || [], here = rows.length ? [sceneOf(game, stage.name, rows, stage.galaxyInfo?.rows, engine)] : [];
  return [...(await nameProblems(game, engine ? here : await named(game, here), titleOf)), ...starProblems(game, stage), ...(engine ? [] : storyProblems(game, stage)), ...(await sceneProblems(game, stage, scenes)), ...speakerProblems(game, stage, { titleOf: objectTitle }), ...pathProblems(game, stage, { titleOf: objectTitle, all: true }), ...(await memoryProblems(game, { galaxies: [stage.name], titleOf, engine })), ...(await roomProblems(game, stage, { titleOf, objectTitle, engine })), ...objects];
}

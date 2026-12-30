// Objects of the game that Galaxy Level Engine reads in another way than the original: options that were fixed in
// the program have to be written down, and some files are looked for under another name. What a galaxy of the game
// has placed is given what the engine wants, so that it goes on as it was. Problems have the form of checks.js.
import { buildBCSV, createTable, newRow, parseBCSV, registerNames, addColumn, T_INT } from '../formats/bcsv.js';
import { DEADLY_OBJECTS, GONE_OBJECTS, LISTED_OBJECTS, MOST_TALKERS, ONLY_3, SHIP_PLANET, TALKERS } from '../data/gle.js';
import { freeSwitch } from './checks.js';
import { ghostArchive } from './ghosts.js';
import { ghostFile } from '../formats/ghost.js';
import { addValues, convertStage, missingValues, needZoneTable, openSystem, zoneTable } from './gle.js';
import { copyObject } from './new-model.js';
import { isShown, isStar } from './star-places.js';

// Columns that only the engine has: without their names they are not found again in a file that is read later.
registerNames(['Time', 'Pattern1', 'Pattern2', 'Pattern3', 'Pattern4']);
const unset = (v) => !(v >= 0), SKATING = /^MameMuimuiScorer(Lv2)?$/, skatingPath = (n) => `ObjectData/MameMuimuiScorerLv${n}.arc`;
const scenesOf = (stage, item) => (stage.scenarios?.rows || []).map((r) => r.ScenarioNo).filter((no) => isShown(stage, item, no));
/** The numbers of the stars that lie in the same zone: those a game can be played for, also when they are hidden in the scene of another star. */
const starsBeside = (stage, item) => [...new Set(stage.items('object').filter((i) => i.zone === item.zone && isStar(i.row) && i.row.Obj_arg0 > 0).sort((a, b) => (b.layer === item.layer) - (a.layer === item.layer)).map((i) => i.row.Obj_arg0))];
const ruleOf = (rows, no) => rows.find((r) => r.ScenarioNo === no) || rows.find((r) => r.ScenarioNo === -1);

/** What is placed and does not suit the engine: [{ kind, item, set }], with the values it needs; set is null when it has to go. ghosts: numbers of the runs the galaxy has recorded. */
export function unfitObjects(stage, { version = 3, ghosts = [] } = {}) {
  if (version < 2 || !stage.scenarios) return []; const out = [], rules = zoneTable(stage.main, 'ScenarioSettings')?.rows || [], items = stage.items('object'), have = (n) => version > 2 || !ONLY_3.objects.includes(n);
  const ids = new Set(items.filter((i) => i.row.name === 'TicoFatCoin').map((i) => i.row.Obj_arg0)), nextId = () => { let n = 0; while (ids.has(n)) n++; ids.add(n); return n; }, starOf = (item) => { const near = starsBeside(stage, item), games = rules.filter((r) => r.ScenarioNo > 0 && r.PlayAttackMan).map((r) => r.ScenarioNo); return near.find((n) => games.includes(n)) ?? games[0] ?? near[0] ?? scenesOf(stage, item)[0] ?? 1; };
  const casts = new Map(), castOf = (i) => (TALKERS.includes(i.row.name) && i.row.DemoGroupId >= 0 ? `${i.zone.name}|${i.row.DemoGroupId}` : null); for (const i of items) { const k = castOf(i); if (k) casts.set(k, (casts.get(k) || 0) + 1); }
  for (const item of items) {
    const { row } = item, set = {}, put = (kind) => { if (Object.keys(set).length) out.push({ kind, item, set }); };
    if (DEADLY_OBJECTS.includes(row.name)) out.push({ kind: 'deadly', item, set: null });
    else if (row.name === SHIP_PLANET[0]) { set.name = SHIP_PLANET[1]; put('ship'); }
    // -2 is how the game writes that someone has nothing to say.
    else if (row.MessageId === -1 && casts.get(castOf(item)) > MOST_TALKERS) { set.MessageId = -2; put('cast'); }
    else if (SKATING.test(row.name)) { if (row.name.endsWith('Lv2')) { set.name = 'MameMuimuiScorer'; set.Obj_arg2 = 2; if (unset(row.Obj_arg0)) set.Obj_arg0 = 600; } else if (unset(row.Obj_arg2)) set.Obj_arg2 = 1; if (!(row.Obj_arg7 > 0)) set.Obj_arg7 = starOf(item); put('skating'); }
    else if (row.name === 'TogepinScorer') { if (!(row.Obj_arg7 > 0)) set.Obj_arg7 = starOf(item); put('bowling'); }
    // The original asks the map which world Mario is in; with the engine there is no map.
    else if (row.name === 'WorldMapSyncSky') { set.name = 'WorldMap01Sky'; put('sky'); }
    else if (row.name === 'TicoFatCoin' && have(row.name)) { if (unset(row.Obj_arg0) && row.Obj_arg2 !== 0) set.Obj_arg0 = nextId(); put('luma'); }
    else if (row.name === 'StaffRollDemoObj' && have(row.name)) { if (unset(row.SW_APPEAR)) set.SW_APPEAR = null; put('credits'); }
    // The original plays the recording with the number of the star.
    else if (row.name === 'GhostAttackGhost' && have(row.name)) { if (unset(row.Obj_arg7)) { const no = scenesOf(stage, item).find((n) => ghosts.includes(n)); if (no) set.Obj_arg7 = no; } if (row.SW_APPEAR >= 0 && unset(row.SW_AWAKE)) { set.SW_AWAKE = row.SW_APPEAR; set.SW_APPEAR = -1; } put('ghost'); }
  }
  return out;
}
/** The files with the enemies of the skating games that are played here, by number. */
export const skatingFiles = (stage, unfit = []) => [...new Set(stage.items('object').filter((i) => SKATING.test(i.row.name)).map((i) => ({ ...i.row, ...unfit.find((u) => u.item.row === i.row)?.set }).Obj_arg2))].filter((n) => n >= 0);

const sequence = (files) => files.find((f) => /(^|\/)Sequence\.bcsv$/i.test(f.path)), places = (files) => files.find((f) => /(^|\/)PositionList\.bcsv$/i.test(f.path)), shuffles = (files) => files.find((f) => /(^|\/)RemapList\.bcsv$/i.test(f.path));
const suits = (doc) => { const s = doc && sequence(doc.files); return !!s && !!shuffles(doc.files) && parseBCSV(s.data).fields.some((f) => f.name === 'Time'); };
export const lostSkating = async (game, numbers) => { const out = []; for (const n of numbers) if (!suits(await game.peek(skatingPath(n)).catch(() => null))) out.push(n); return out; };
/** How long each group of enemies stays, in frames, as in the original; after the last one the groups go on from the fourteenth. */
const stays = (i, count) => (i === count - 1 ? (count > 14 ? 13 : 0) : i < 5 ? 180 : i < 9 ? 150 : i < 13 ? 120 : 60);
/** The enemies come at places that are shuffled: turned by a quarter on the square of the original, otherwise back to front. */
function shuffleTable(count) {
  const at = [...Array(count).keys()], side = Math.sqrt(count), ways = [at]; if (side % 1 === 0) for (let k = 1; k < 4; k++) { const last = ways[k - 1]; ways.push(at.map((i) => last[(side - 1 - i % side) * side + Math.floor(i / side)])); } else ways.push([...at].reverse());
  return createTable(ways.map((_, k) => [`Pattern${k + 1}`, T_INT]), at.map((i) => Object.fromEntries(ways.map((w, k) => [`Pattern${k + 1}`, w[i]]))));
}
/** Gives the engine the enemies of a skating game, made from those of the original. For use inside an edit. */
function writeSkating(doc, from) {
  if (doc.created && !doc.files.length) doc.arc.files = from.files.map((f) => ({ ...f, data: f.data.slice() }));
  const s = sequence(doc.files), t = parseBCSV(s.data); if (!t.fields.some((f) => f.name === 'Time')) { addColumn(t, 'Time', T_INT, 0); t.rows.forEach((r, i) => { r.Time = stays(i, t.rows.length); }); doc.setFile(s.path, buildBCSV(t)); }
  if (!shuffles(doc.files)) doc.setFile(s.path.replace(/[^/]+$/, 'RemapList.bcsv'), buildBCSV(shuffleTable(parseBCSV(places(doc.files).data).rows.length)));
}
const PRODUCTS = 'ObjectData/ProductMapObjDataTable.arc', productsOf = (doc) => doc?.table(doc.files.find((f) => /\.bcsv$/i.test(f.path)).path);
/** Objects placed here that the engine only finds in the list of objects, and that are not in it. */
async function unlisted(game, stage) { const used = LISTED_OBJECTS.filter(([n]) => stage.items('object').some((i) => i.row.name === n)); if (!used.length) return []; const rows = productsOf(await game.peek(PRODUCTS))?.rows || []; return used.filter(([n]) => !rows.some((r) => r.ModelName === n)); }
const recorded = async (game, stage) => ((await game.peek(ghostArchive(stage.name)).catch(() => null))?.files || []).map((f) => ghostFile(f.path)).filter((g) => g?.kind === 'luigi').map((g) => g.number);
const lookAt = async (game, stage, version) => (stage.items('object').length ? unfitObjects(stage, { version, ghosts: await recorded(game, stage) }) : []);
/** Gives everything that is placed in the galaxy what the engine wants from it. */
export async function fitObjects(game, stage, { version = 3 } = {}) {
  const list = await lookAt(game, stage, version), docs = []; for (const n of await lostSkating(game, skatingFiles(stage, list))) { const from = await game.peek(n === 2 ? skatingPath(2) : 'ObjectData/MameMuimuiScorer.arc') || await game.peek('ObjectData/MameMuimuiScorer.arc'); if (from) docs.push([await game.archive(skatingPath(n)) || game.newArchive(skatingPath(n)), from]); }
  const missing = await unlisted(game, stage), products = missing.length ? productsOf(await game.archive(PRODUCTS)) : null; if (!list.length && !docs.length && !products) return 0; if (list.some((u) => u.kind === 'ship') && !(await game.exists(`ObjectData/${SHIP_PLANET[1]}.arc`))) await copyObject(game, ...SHIP_PLANET); const credits = list.filter((u) => u.kind === 'credits'), checks = credits.length ? await needZoneTable(game, stage, stage.main, 'ScenarioSwitch') : null;
  game.edit('Suit the objects to the engine', [...new Set([...list.map((u) => u.item.table), ...docs.map(([d]) => d), checks, products])].filter(Boolean), () => {
    for (const [doc, from] of docs) writeSkating(doc, from);
    // The credits wait for a switch: one that looks at the progress and finds nothing to wait for turns it on.
    for (const { item, set } of credits) { set.SW_APPEAR = freeSwitch(stage, item.zone); const row = { ...item.row, name: 'ScenarioSwitch', SW_A: set.SW_APPEAR }; for (const k of Object.keys(row)) if (/^Obj_arg\d$|^SW_(?!A$)/.test(k)) row[k] = -1; row.Obj_arg0 = checks.rows.length; checks.rows.push(newRow(checks, {})); if ('l_id' in row) row.l_id = Math.max(0, ...item.zone.items('object').map((i) => i.row.l_id || 0)) + 1; item.table.rows.push(row); }
    for (const { item, set } of list) if (set) Object.assign(item.row, set); else item.table.rows = item.table.rows.filter((r) => r !== item.row);
    if (products) for (const [ModelName, ClassName] of missing) products.rows.push(newRow(products, { ModelName, ClassName }));
  });
  const { GameEventValueTable: values } = await openSystem(game), lost = values ? missingValues(stage, values) : []; if (lost.length) addValues(game, values, lost); return list.length + docs.length + missing.length;
}

/** Turns an open galaxy of the game into one of the engine, with what is placed in it. */
export async function prepareStage(game, stage, { version = 3 } = {}) {
  convertStage(game, stage); const gone = stage.items('object').filter((i) => GONE_OBJECTS.includes(i.row.name)); if (gone.length) game.edit('Take out what is not in the engine', [...new Set(gone.map((i) => i.table))], () => { for (const i of gone) i.table.rows = i.table.rows.filter((r) => r !== i.row); });
  await fitObjects(game, stage, { version });
}

const TEXTS = {
  skating: ['The skating game has no enemies', 'Galaxy Level Engine wants to know which file has them, and the star it belongs to: as it is, the galaxy never finishes loading.', true],
  deadly: ['Something here stops the game', 'It belongs to the ship of the original game. Galaxy Level Engine has put code of its own in its place: the game stops as the galaxy loads.', true],
  ship: ['The planet of the ship stops the game', 'Galaxy Level Engine has put code of its own in its place. A copy of it under another name works like any other planet.', true],
  cast: ['Too many people are in one cutscene', `Galaxy Level Engine gives the words of everybody to the cutscene, and it has room for ${MOST_TALKERS}: those who say nothing have to say so, or the game reads and writes in the wrong places.`, true],
  listed: ['Something here is not in the list of objects', 'Galaxy Level Engine only finds it there: in the game it would be missing.'],
  sky: ['The sky is the one of a world map', 'With Galaxy Level Engine there are no worlds: the game looks for a sky that does not exist and stops.', true],
  bowling: ['The bowling game does not know its star', 'Its high score would not be kept.'],
  luma: ['A hungry Luma is not remembered', 'It has no number: once fed, it would be hungry again the next time.'],
  credits: ['The credits never begin', 'With Galaxy Level Engine they wait for a switch, and they have none.'],
  ghost: ['A ghost has no recording', 'Galaxy Level Engine does not choose it by the star: its number has to be written down.'],
};
/** What the engine would not understand in a galaxy, one problem for each kind of object. open: gives the galaxy to change, when stage is only for looking. */
export async function objectFits(game, stage, { version = 3, open = async () => stage, name = '' } = {}) {
  const list = await lookAt(game, stage, version), lost = await lostSkating(game, skatingFiles(stage, list)), kinds = new Set(list.map((u) => u.kind)); if (lost.length) kinds.add('skating'); const missing = (await unlisted(game, stage)).map(([n]) => n); if (missing.length) kinds.add('listed');
  const fix = { label: 'Put right', run: async () => fitObjects(game, await open(), { version }) };
  return [...kinds].map((k) => { const [title, text, stops = false] = TEXTS[k], items = list.filter((u) => u.kind === k).map((u) => u.item); return { level: stops ? 'error' : 'warning', stops, title: name ? `${name}: ${title[0].toLowerCase()}${title.slice(1)}` : title, text, items: items.length ? items : stage.items('object').filter((i) => (k === 'skating' ? SKATING.test(i.row.name) : missing.includes(i.row.name))), fix, gle: true }; });
}

// ---- Rules that go with an object --------------------------------------------------------------------------
const NEEDS = [
  [/^(StoryBook|OpeningDemoObj$)/, 'StoryLayout', 'The storybook is not allowed here', 'What is placed belongs to the storybook of the prologue, and the star has the rule "Storybook" off: the game stops.', true],
  [/^(ScoreAttackMan|ScoreAttackCounter|TogepinScorer)$/, 'ScoreAttack', 'This is not a score mission', 'There is something here that counts a score, and the star has the rule "Score mission" off.'],
  [/^(ScoreAttackMan|TogepinAttackMan|MameMuimuiAttackMan|MameMuimuiScorer)$/, 'PlayAttackMan', 'The high score is not kept', 'There is a game with a high score here, and the star has the rule "High score of the Chimp" off.'],
];
/** Rules a star needs because of what is placed in it (ScenarioSettings). */
export function ruleFits(game, stage, { open = async () => stage, name = '' } = {}) {
  const table = zoneTable(stage.main, 'ScenarioSettings'), out = []; if (!table || !stage.scenarios) return out;
  for (const [re, rule, title, text, stops = false] of NEEDS) {
    // One star with the rule is enough for a game: it may well be there in other stars too. The storybook stops the game wherever it is shown.
    const items = stage.items('object').filter((i) => re.test(i.row.name)), shown = [...new Set(items.flatMap((i) => scenesOf(stage, i)))].sort((a, b) => a - b), lacks = shown.filter((no) => !ruleOf(table.rows, no)?.[rule]), own = [...new Set(items.flatMap((i) => (i.row.Obj_arg7 > 0 ? [i.row.Obj_arg7] : starsBeside(stage, i).slice(0, 1))))]; if (!lacks.length || (!stops && table.rows.some((r) => r[rule]))) continue; const scenes = !stops && own.length ? own : lacks;
    out.push({ level: stops ? 'error' : 'warning', stops, title: name ? `${name}: ${title[0].toLowerCase()}${title.slice(1)}` : title, text: `${text} ${scenes.length > 1 ? `Stars ${scenes.join(', ')}` : `Star ${scenes[0]}`}.`, items, gle: true, fix: { label: 'Turn it on', run: async () => { const t = zoneTable((await open()).main, 'ScenarioSettings'); game.edit('Rules that go with an object', [t], () => { for (const no of scenes) { let row = t.rows.find((r) => r.ScenarioNo === no); if (!row) { row = newRow(t, { ...t.rows.find((r) => r.ScenarioNo === -1), ScenarioNo: no }); t.rows.push(row); } row[rule] = 1; } }); } } });
  }
  return out;
}
/** Everything of the two above. */
export const engineFits = async (game, stage, options = {}) => [...(await objectFits(game, stage, options)), ...ruleFits(game, stage, options)];
/** The part of it that stops the game, for the check of the whole mod (see allStarProblems). sign: changes with the files it depends on besides those of the galaxy. */
export const stoppingFits = (game, version = 3) => ({
  sign: [...(game.overlay?.files || [])].filter(([k]) => /^objectdata\/mamemuimuiscorer/.test(k)).map(([k, f]) => `${k}|${f.size}|${f.time}`).join(),
  look: async (stage, name, open) => (stage.galaxyInfo?.has('Type') && zoneTable(stage.main, 'ScenarioSettings') ? (await engineFits(game, stage, { version, open, name })).filter((p) => p.stops).map((p) => ({ ...p, items: [] })) : []),
});

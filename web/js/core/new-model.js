// New objects made from a model: the archive the game loads, and the row of the game's own list that
// says which code runs it. Galaxy 1 has one list (planets); Galaxy 2 also has one for moving pieces.
import * as THREE from 'three';
import { buildBCSV, newRow, parseBCSV } from '../formats/bcsv.js';
import { isSky } from '../data/object-models.js';
import { gameArchives } from '../data/archives.js';
import { soundsOf } from './object-sounds.js';
import { jointMatrices, parseJ3D } from '../formats/j3d.js';
import { animHead, parseAnim } from '../formats/j3danim.js';
import { buildBCK, copyAnim, muteAnim, newBCK } from '../formats/j3danim-write.js';
import { addJoints } from '../formats/j3dwrite.js';

const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
/** What a new object can be. `games`: where it works. */
export const OBJECT_KINDS = [
  { id: 'planet', label: 'Planet or ground', text: 'Stays where you place it, big or small, and is seen from far away. Add a gravity field so that Mario stays on it.', games: ['smg1', 'smg2'] },
  { id: 'RailMoveObj', label: 'Platform that moves', text: 'Moves along a path linked to it. Without a path it stands still.', games: ['smg2'] },
  { id: 'RotateMoveObj', label: 'Platform that turns', text: 'Turns by itself; its options set the axis and the speed.', games: ['smg2'] },
  { id: 'SimpleMapObj', label: 'Simple piece', text: 'A small thing that stays where you place it.', games: ['smg2'] },
  { id: 'ProjectionMapSky', label: 'Sky', text: 'Follows the camera and is drawn behind everything. No collision.', games: ['smg2'] },
];
export const kindsFor = (game) => OBJECT_KINDS.filter((k) => k.games.includes(game));
export const validName = (n) => /^[A-Za-z][A-Za-z0-9_]{1,30}$/.test(n);
const inner = (game, name) => (game.id === 'smg1' ? name.toLowerCase() : name);
const tableOf = async (game, name) => { const a = await game.archive(`ObjectData/${name}.arc`); return a?.table(a.files.find((f) => /\.bcsv$/i.test(f.path)).path) || null; };
const add = (table, values) => { const r = newRow(table, values); table.rows.push(r); return r; };

/** Makes an object called `name`. files: [[name inside, bytes], …]; %s in a name becomes the object's name.
 *  also: { targets, fn(archive) }, more to change in the same undo step. */
export async function makeObject(game, { name, kind, files, label = `New object ${name}`, planetRow = null, className = null, also = null }) {
  if (!validName(name)) throw new Error('A name is made of letters, digits and _, starts with a letter and has at most 31 characters');
  const path = `ObjectData/${name}.arc`; if (await game.exists(path)) throw new Error(`The game already has something called ${name}`);
  const doc = game.newArchive(path), planets = await tableOf(game, 'PlanetMapDataTable'), products = game.id === 'smg2' ? await tableOf(game, 'ProductMapObjDataTable') : null, planet = kind === 'planet' || !products;
  const table = planet ? planets : products; if (!table) throw new Error('The game\'s list of objects was not found');
  game.edit(label, [doc, table, ...(also?.targets || [])], () => {
    doc.arc.files = files.map(([n, data]) => ({ path: n.replace('%s', inner(game, name)), data, flags: 0x11, id: 0 }));
    if (planet) { if (!table.rows.some((r) => r.PlanetName === name)) add(table, { ...planetRow, PlanetName: name }); }
    else if (!table.rows.some((r) => r.ModelName === name)) add(table, { ModelName: name, ClassName: className || kind });
    also?.fn(doc);
  });
  return doc;
}
/** moves: [[name, bytes], …], its animations; %s in the name of the one that plays by itself: the game looks for the name of the object. */
export const modelFiles = (game, { bmd, kcl = null, pa = null, moves = [] }) => [['%s.bmd', bmd], ...moves.map(([n, d]) => [`${game.id === 'smg1' ? n.toLowerCase() : n}.bck`, d]), ...(kcl ? [['%s.kcl', kcl], ['%s.pa', pa], [game.id === 'smg1' ? 'collisionversion' : 'CollisionVersion', text('1.0.1\r\n')]] : [])];

const isModel = (f) => /\.b[dm][ld]$/i.test(f.path), mainModel = (files, name) => files.find((f) => new RegExp(`(^|/)${name}\\.b[dm][ld]$`, 'i').test(f.path)) || files.find(isModel);
/**
 * What has to be known before the model of an object is replaced. far: the models the game shows in its place when it is far away,
 * [{ name, doc }]; they have its name and one of these words. first: the model it has in the game as it was sold, or null.
 */
export async function aroundModel(game, name) {
  const far = []; for (const word of ['Middle', 'Low']) { const n = name + word, doc = (await game.exists(`ObjectData/${n}.arc`)) ? await game.archive(`ObjectData/${n}.arc`) : null; if (doc?.files.some(isModel)) far.push({ name: n, doc }); }
  let first = null; try { first = parseJ3D(mainModel(await game.originalFiles(`ObjectData/${name}.arc`), name).data); } catch { /* made in the mod */ } return { far, first };
}
/** The joints of the old model that the new one lacks, where they were. The code of the object finds some by name: where it is touched, what it holds, where its words are. */
export function missingJoints(old, model) {
  const has = new Set(model.joints.map((j) => j.name.toLowerCase())), M = (m) => new THREE.Matrix4().set(...m, 0, 0, 0, 1), back = M(jointMatrices(model)[0]).invert(), at = jointMatrices(old), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler();
  return old.joints.flatMap((j, i) => { const key = j.name.toLowerCase(); if (has.has(key)) return []; has.add(key); M(at[i]).premultiply(back).decompose(t, q, s); e.setFromQuaternion(q, 'ZYX'); return [{ name: j.name, scale: s.toArray(), rotation: [e.x, e.y, e.z], translation: t.toArray() }]; });
}
/**
 * Gives an object another model. solid: { kcl, pa }, a new collision. The code of the object goes on starting its animations by
 * name, so none may be missing, and neither may its joints. same: the joints are still the old ones, whose movements fit. looks: so are the
 * materials. moves: { path: bytes }, new movements. Any other movement becomes one in which it stands still for as long; those of colours
 * and textures find nothing to change. far, first: what aroundModel found. The models for far away become this one too (small: with
 * smaller textures): the game moves them with the joints of this one, and stops when their materials are not its own.
 */
export function replaceModel(game, doc, name, bmd, solid = null, label = `New model for ${name}`, { same = false, looks = false, moves = {}, far = [], first = null, small = bmd } = {}) {
  let old = first; if (!old) try { old = parseJ3D(mainModel(doc.files, name).data); } catch { /* it had no model */ } const extra = old ? missingJoints(old, parseJ3D(bmd)) : [];
  if (extra.length) { const own = parseJ3D(bmd).joints.length, more = newBCK(extra).joints; moves = Object.fromEntries(Object.entries(moves).map(([p, d]) => { const a = copyAnim(parseAnim(d)); return a.joints.length === own ? [p, buildBCK({ ...a, joints: [...a.joints, ...more] })] : [p, d]; })); }
  bmd = addJoints(bmd, extra); small = addJoints(small, extra);
  game.edit(label, [doc, ...far.map((f) => f.doc)], () => { putModel(game, doc, name, bmd, solid, { same, looks, moves }); for (const f of far) putModel(game, f.doc, f.name, small, null, { same, looks }); });
}
function putModel(game, doc, name, bmd, solid, { same, looks, moves = {} }) {
  const joints = parseJ3D(bmd).joints, still = (f) => { const { loop, duration } = animHead(f.data); return buildBCK({ ...newBCK(joints, Math.max(1, duration)), loop }); }, own = new Map(Object.entries(moves).map(([p, d]) => [p.toLowerCase(), [p, d]]));
  const old = doc.files.filter((f) => /\.b(d[ml]|md|ca|va)$/i.test(f.path)).map((f) => f.path), main = mainModel(doc.files, name)?.path, base = (main || `${name}.bmd`).replace(/\.\w+$/, '');
  for (const f of doc.files) { const kind = /\.b(ck|tk|rk|pk|tp)$/i.exec(f.path)?.[1].toLowerCase(), mine = own.get(f.path.toLowerCase()); if (mine) { f.data = mine[1]; own.delete(f.path.toLowerCase()); } else if (kind === 'ck' ? !same : kind && !looks) f.data = kind === 'ck' ? still(f) : muteAnim(f.data); } for (const [p, d] of own.values()) doc.setFile(p, d);
  for (const p of old) if (/\.b[dm][ld]$/i.test(p) ? p === main : true) doc.removeFile(p); doc.setFile(`${base}.${bmd[5] === 0x64 ? 'bdl' : 'bmd'}`, bmd); if (!solid) return;
  const k = doc.files.find((f) => /\.kcl$/i.test(f.path) && f.path.toLowerCase().includes(name.toLowerCase()))?.path || `${base}.kcl`; doc.setFile(k, solid.kcl); doc.setFile(k.replace(/\.kcl$/i, '.pa'), solid.pa); if (!doc.files.some((f) => /collisionversion/i.test(f.path))) doc.setFile(game.id === 'smg1' ? 'collisionversion' : 'CollisionVersion', text('1.0.1\r\n'));
}
// ---- Miniatures: the small galaxies on the world maps of Galaxy 2 and in the domes of Galaxy 1
/** How wide the miniatures of the game are, about. */
export const MINIATURE_SIZE = 3000;
/** A miniature of one's own for a galaxy of Galaxy 2, whose map names it: an archive with nothing but the model. Returns its name. */
export async function makeMiniature(game, galaxy, bmd) {
  const base = galaxy.replace(/Galaxy$/, ''); let name = `Mini${galaxy}`; for (let i = 1; await game.exists(`ObjectData/${name}.arc`); i++) name = `Mini${base}Own${i > 1 ? i : ''}Galaxy`;
  const doc = game.newArchive(`ObjectData/${name}.arc`); game.edit(`Miniature for ${galaxy}`, [doc], () => { doc.arc.files = [{ path: `${name}.bmd`, data: bmd, flags: 0x11, id: 0 }]; }); return name;
}

/** How an existing object is run, as far as the game's lists say: { kind, planetRow } or { kind, className }, or null for objects with code of their own. */
export async function classOf(game, name) { return (await listed(game, name)) || (game.id === 'smg2' && isSky(name) ? { kind: 'ProjectionMapSky', className: 'ProjectionMapSky' } : null); }
async function listed(game, name) {
  const p = (await tableOf(game, 'PlanetMapDataTable'))?.rows.find((r) => r.PlanetName === name); if (p) return { kind: 'planet', planetRow: { ...p } };
  if (game.id === 'smg2') { const r = (await tableOf(game, 'ProductMapObjDataTable'))?.rows.find((x) => x.ModelName === name); if (r) return { kind: r.ClassName, className: r.ClassName }; }
  return null;
}
/** Where a file of an object is in its copy: files named after the object take the new name. */
export const nameInCopy = (path, from, to) => { const cut = path.lastIndexOf('/') + 1, file = path.slice(cut), dot = file.indexOf('.'); return dot > 0 && file.slice(0, dot).toLowerCase() === from.toLowerCase() ? `${path.slice(0, cut)}${to}${file.slice(dot)}` : path; };
// The tables inside an object name its own files: the model the game loads, the collision, the animations. In a
// copy, whose files have another name, they have to say that one: with the first name the game shows the model of
// the first object, and stops when it looks for a collision that is not there.
const NAMES_A_FILE = /^(CollisionName|ActorAnimName|ActionName|B(ck|ca|tk|rk|tp|pk|va)Name(1st|2nd|3rd)?)$/, MODEL = /\.b[dm][ld]$/i, ANIMATION = /\.(b(ck|ca|tk|rk|pk|tp|va)|bas)$/i, TABLE = /\.bcsv$/i;
const low = (s) => String(s).toLowerCase(), stem = (path) => low(path.split('/').pop().split('.')[0]), has = (files, name, kind) => files.some((f) => kind.test(f.path) && stem(f.path) === low(name));
/** What changes in the tables of an object when its files are called `to` and no longer `from`: [[path, data], …]. sound: its sounds have the new name too. */
export function renamedTables(files, from, to, { sound = false } = {}) {
  const out = []; for (const f of files) {
    if (!TABLE.test(f.path)) continue; let t; try { t = parseBCSV(f.data); } catch { continue; } let n = 0;
    const cols = t.fields.map((x) => x.name).filter((c) => NAMES_A_FILE.test(c)), set = (r, c) => { if (typeof r[c] === 'string' && low(r[c]) === low(from)) { r[c] = to; n++; } };
    for (const r of t.rows) { for (const c of cols) set(r, c); if (r.InitFunction === 'Model' || (sound && r.InitFunction === 'Sound')) set(r, 'Data'); } if (n) out.push([f.path, buildBCSV(t)]);
  }
  return out;
}
/** Tables that ask for a collision the object does not have (any more), without those rows; null: nothing is left of the table. */
export function withoutLostCollision(files) {
  const out = []; for (const f of files) { if (!/InitCollision\w*\.bcsv$/i.test(f.path)) continue; const t = parseBCSV(f.data), rows = t.rows.filter((r) => !r.CollisionName || has(files, r.CollisionName, /\.kcl$/i)); if (rows.length < t.rows.length) out.push([f.path, rows.length ? buildBCSV({ ...t, rows }) : null]); }
  return out;
}
const putFiles = (doc, list) => { for (const [path, data] of list) if (data) doc.setFile(path, data); else doc.removeFile(path); };
/** Takes out of an object what looks for a collision that is not there. For use inside an edit. */
export const forgetCollision = (doc) => { doc.flush(); putFiles(doc, withoutLostCollision(doc.files)); };
/** What an object added by a mod looks for under the name of another: { solid, model: the object whose model is shown }, or null when all is well. */
export function strayTables(files, name) {
  let solid = false, model = null; for (const f of files) {
    if (!/Init(Actor|Collision)\w*\.bcsv$/i.test(f.path)) continue; let t; try { t = parseBCSV(f.data); } catch { continue; }
    for (const r of t.rows) { if (r.CollisionName && !has(files, r.CollisionName, /\.kcl$/i)) solid = true; if (r.InitFunction === 'Model' && r.Data && low(r.Data) !== low(name) && has(files, name, MODEL) && !has(files, r.Data, MODEL)) model = r.Data; }
  }
  return solid || model ? { solid, model } : null;
}
/** Makes an object look for its own files. For use inside an edit. */
export function mendTables(doc, name) {
  doc.flush(); const from = new Set(); for (const f of doc.files) if (/Init(Actor|Collision)\w*\.bcsv$/i.test(f.path)) for (const r of parseBCSV(f.data).rows) { const n = r.CollisionName || (r.InitFunction === 'Model' && r.Data); if (n && low(n) !== low(name) && !has(doc.files, n, r.CollisionName ? /\.kcl$/i : MODEL)) from.add(n); }
  for (const n of from) putFiles(doc, renamedTables(doc.files, n, name)); putFiles(doc, withoutLostCollision(doc.files));
}
/** A copy of an object under another name, that can be changed without touching the first. */
export async function copyObject(game, from, name, { kind = null, also = null, label = `Copy ${from} as ${name}` } = {}) {
  const doc = await game.archive(`ObjectData/${from}.arc`); if (!doc) throw new Error(`${from} has no files`); doc.flush();
  const own = await classOf(game, from), heard = await soundsOf(game), rows = heard?.copyFor(from, name) || null;
  if (rows?.targets.length) { const more = also; also = { targets: [...(more?.targets || []), ...rows.targets], fn: (d) => { more?.fn(d); rows.fn(); } }; }
  const files = doc.files.map((f) => ({ path: f.path, data: f.data.slice() })); for (const [path, data] of renamedTables(files, from, name, { sound: !!rows?.targets.length })) files.find((f) => f.path === path).data = data;
  // Code written for one object starts its animations by the name of that object: a copy that keeps the code needs them under it too.
  const moves = game.id === 'smg2' && !own ? files.filter((f) => ANIMATION.test(f.path) && stem(f.path) === low(from)).map((f) => [f.path, f.data.slice()]) : [];
  const made = await makeObject(game, { name, ...(own && !kind ? own : { kind: kind || 'planet' }), planetRow: own?.planetRow ? { ...own.planetRow, LowFlag: 0, MiddleFlag: 0, BloomFlag: 0, WaterFlag: 0, IndirectFlag: 0 } : null, files: [...files.map((f) => [nameInCopy(f.path, from, '%s'), f.data]), ...moves], label, also });
  return made;
}
/** A name nobody uses yet for a copy of an object. */
export async function freeName(game, from) {
  // A sky keeps the end of its name, which is how it is told from other objects.
  const sky = isSky(from) && from.endsWith('Sky') ? 'Sky' : '', base = from.replace(/Own(Sky)?\d*$/, '$1').slice(0, 26); for (let i = 1; ; i++) { const n = `${sky ? base.replace(/Sky$/, '') : base}Own${sky}${i === 1 ? '' : i}`; if (!(await game.exists(`ObjectData/${n}.arc`)) && !(await listed(game, n))) return n; }
}
/** True when the object is one the mod added: changing it cannot touch anything of the game. */
export async function isOwn(game, name) { return !gameArchives(game.id).has(name.toLowerCase()) && !(await game.readOriginal(`ObjectData/${name}.arc`).catch(() => null)); }

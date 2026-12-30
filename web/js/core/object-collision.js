// Gives any object a collision, or takes it away.
import { parseKCL, buildKCL } from '../formats/kcl.js';
import { buildPA, newPA } from '../formats/pa.js';
import { nothing, isNothing } from '../editor/collision-shapes.js';
import { invisibleModel } from '../editor/solid.js';
import { classOf, copyObject, forgetCollision, makeObject, modelFiles, nameInCopy } from './new-model.js';

const text = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const base = (p) => p.replace(/\.[^./]+$/, '');
/** The collision file of an archive, the one named after it first. */
export const kclOf = (files, name) => files.find((f) => /\.kcl$/i.test(f.path) && base(f.path).split('/').pop().toLowerCase() === name.toLowerCase()) || files.find((f) => /\.kcl$/i.test(f.path)) || null;
/** Does this archive have something that can be touched? */
export function hasCollision(files, name) { const f = kclOf(files, name); if (!f) return false; try { return !isNothing(parseKCL(f.data)); } catch { return false; } }
/** Files of a collision made of these triangles, all with one surface. tris: [[a, b, c], …] */
export function collisionFiles(tris, codes = {}) { return { kcl: buildKCL(new Float32Array(tris.flat(2)), new Uint16Array(tris.length)), pa: buildPA(newPA([codes])) }; }

function put(doc, name, files) {
  const old = kclOf(doc.files, name), model = doc.files.find((f) => /\.b[dm][ld]$/i.test(f.path) && base(f.path).split('/').pop().toLowerCase() === name.toLowerCase()) || doc.files.find((f) => /\.b[dm][ld]$/i.test(f.path)), at = old ? base(old.path) : model ? base(model.path).replace(/[^/]+$/, (n) => (n.toLowerCase() === name.toLowerCase() ? n : name)) : name;
  const pa = doc.files.find((f) => f.path.toLowerCase() === `${at}.pa`.toLowerCase())?.path || `${at}.pa`; doc.setFile(`${at}.kcl`, files.kcl); doc.setFile(pa, files.pa);
  if (!doc.files.some((f) => /collisionversion$/i.test(f.path))) doc.setFile(`${at.replace(/[^/]+$/, '')}${doc.game.id === 'smg1' ? 'collisionversion' : 'CollisionVersion'}`, text('1.0.1\r\n'));
}
// An object of the game that comes with a collision may count on the file being there: it keeps one
// triangle too small to touch. Where the file was added by a mod, it goes.
async function take(game, archive, doc) {
  const f = kclOf(doc.files, archive); if (!f) return () => {}; const born = await game.originalFiles(`ObjectData/${archive}.arc`).catch(() => null), keep = born ? !!kclOf(born, archive) : !game.root;
  return (d) => { const g = kclOf(d.files, archive); if (!g) return; if (keep) { const n = nothing(); d.setFile(g.path, buildKCL(n.verts, n.flags)); } else { for (const x of d.files.filter((y) => base(y.path) === base(g.path) && /\.(kcl|pa)$/i.test(y.path))) d.removeFile(x.path); forgetCollision(d); } };
}
/**
 * Changes the collision of an object. files: { kcl, pa }, or null to take it away.
 * to: name of a copy to make, so that the others keep theirs; also: { targets, fn } in the same undo step.
 */
export async function setObjectCollision(game, archive, files, { to = null, label, also = null } = {}) {
  const doc = await game.archive(`ObjectData/${archive}.arc`); if (!doc) throw new Error(`${archive} has no files of its own`); const change = files ? (d) => put(d, d === doc ? archive : to, files) : await take(game, archive, doc);
  if (to) { await copyObject(game, archive, to, { label, also: { targets: also?.targets || [], fn: (made) => { if (files) change(made); else { const g = kclOf(made.files, to); if (g) for (const x of made.files.filter((y) => base(y.path) === base(g.path) && /\.(kcl|pa)$/i.test(y.path))) made.removeFile(x.path); forgetCollision(made); } also?.fn(); } } }); return; }
  game.edit(label, [doc, ...(also?.targets || [])], () => { change(doc); also?.fn(); });
}
/** One collision of an archive as it was on the disc: { kcl, pa }, or null. A copy made to be unique has that of the object it comes from. */
export async function originalCollision(game, archive, path) {
  const read = (n) => game.originalFiles(`ObjectData/${n}.arc`).catch(() => null); let files = await read(archive), at = path; if (!files) { const from = archive.replace(/Own(Sky)?\d*$/, '$1'); if (from === archive) return null; files = await read(from); at = nameInCopy(path, archive, from); } if (!files) return null;
  const find = (p) => files.find((f) => f.path.toLowerCase() === p.toLowerCase()), kcl = find(at); if (!kcl) return null; return { kcl: kcl.data, pa: (find(`${base(at)}.pa`) || files.find((f) => /\.pa$/i.test(f.path)))?.data || null };
}
/** Does the game look for a collision in the files of this object? Objects with code of their own do only when they come with one. */
export async function takesCollision(game, name, files) { return !!(await classOf(game, name)) || !!kclOf(files, name); }

/** A new object that is not seen and can be touched. */
export async function makeSolid(game, name, tris, codes, options) { const files = collisionFiles(tris, codes); return makeObject(game, { name, kind: 'planet', files: modelFiles(game, { bmd: invisibleModel(new Float32Array(tris.flat(2))), ...files }), ...options }); }
export async function freeSolid(game) { for (let i = 1; ; i++) { const n = `InvisibleSolid${i}`; if (!(await game.exists(`ObjectData/${n}.arc`))) return n; } }

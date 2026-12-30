// The bones and movements of a 3D file, made into joints and animations of the game. Whatever moves becomes a joint:
// bones with a weight, and whole parts that an animation moves. What stands still between two of them is worked into the
// next one, so the game has no more joints than it needs.
import * as THREE from 'three';
import { fitTrack, nearAngles } from '../formats/j3danim-fit.js';
import { buildBCK } from '../formats/j3danim-write.js';
import { bckLocal } from '../formats/j3danim.js';
import { jointMatrices, mul34 } from '../formats/j3d.js';

const RATE = 60, LONGEST = 32000, NUMBERS = 10, NONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
// Weights are rounded to steps, so that corners share mixtures: the game works out each of them for every picture. The
// finest steps that stay under this many are taken: it is what the largest models of the game have.
const STEPS = [32, 16, 8], MANY = 520;
const PARTS = { position: 3, quaternion: 4, scale: 3 };
/** The joint a collision goes with, in both games. */
export const CARRIER = 'Move';
const even = (s) => { const m = Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)); return Math.abs(s.x - s.y) <= m * 1e-4 && Math.abs(s.x - s.z) <= m * 1e-4 && m > 0; };
const plain = (name) => String(name || '').normalize('NFKD').replace(/[^\w-]/g, '_').replace(/^_+(?=\w)/, '').slice(0, 40);
export const sameName = (a, b) => plain(a).toLowerCase() === plain(b).toLowerCase();
const row = (m) => { const e = m.elements; return [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]; }, matrix = (r) => new THREE.Matrix4().set(...r, 0, 0, 0, 1);
/** The weights of a corner of a mesh in so many steps, those of less than half a step left out. */
function weightsOf(mesh, x, steps) {
  const I = mesh.geometry.attributes.skinIndex, W = mesh.geometry.attributes.skinWeight, sum = new Map(); let all = 0; for (let k = 0; k < 4; k++) { const w = W.getComponent(x, k); if (w > 0) { const b = I.getComponent(x, k); sum.set(b, (sum.get(b) || 0) + w); all += w; } }
  if (!all) return [[I.getComponent(x, 0), 1]]; const list = [...sum].map(([b, w]) => [b, Math.round(w / all * steps)]).filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1] || a[0] - b[0]); if (!list.length) return [[[...sum][0][0], 1]];
  list[0][1] += steps - list.reduce((n, e) => n + e[1], 0); return list.map(([b, w]) => [b, w / steps]);
}
const isSkin = (m) => !!(m.isSkinnedMesh && m.skeleton && m.geometry.attributes.skinWeight && m.geometry.attributes.skinIndex), whole = (meshes) => [...new Set(meshes.map((m) => m.from.mesh))];
/** Mixtures of joints a file needs with weights in so many steps. */
function mixtures(meshes, steps) { const all = new Set(); for (const m of whole(meshes)) if (isSkin(m)) for (let x = 0; x < m.geometry.attributes.skinWeight.count; x++) { const l = weightsOf(m, x, steps); if (l.length > 1) all.add(l.map(([b, w]) => `${m.skeleton.bones[b]?.uuid} ${w}`).sort().join()); } return all.size; }
/** Which parts of the file an animation really moves: tracks that hold what is there anyway do not count. */
function moving(object, clip) {
  const nodes = new Map(), tracks = []; let shapes = false; for (const t of clip.tracks) {
    let p; try { p = THREE.PropertyBinding.parseTrackName(t.name); } catch { continue; } if (/^morph/.test(p.propertyName)) { shapes = true; continue; } const node = PARTS[p.propertyName] && THREE.PropertyBinding.findNode(object, p.nodeName); if (!node?.isObject3D) continue; tracks.push(t);
    const now = node[p.propertyName].toArray(), n = PARTS[p.propertyName], v = t.values; let far = 0; for (let i = 0; i < v.length; i += n) { let same = 0, turned = 0; for (let k = 0; k < n; k++) { same = Math.max(same, Math.abs(v[i + k] - now[k])); turned = Math.max(turned, Math.abs(v[i + k] + now[k])); } far = Math.max(far, n === 4 ? Math.min(same, turned) : same / Math.max(1e-3, n === 3 && p.propertyName === 'scale' ? 1 : Math.hypot(...now))); } if (far > 1e-4) nodes.set(node, true);
  }
  return { nodes, tracks, shapes };
}
/**
 * The joints a file needs, or null when nothing in it moves. meshes: what gather() found, each with `from`: the mesh of the file.
 * alone: only the movements are wanted, also of bones without a mesh.
 * { joints: [{ name, parent, node, pre, rest }], clips: [{ name, frames, loop, take }], bones, steps, mixes, shapes }
 */
export function readRig(object, animations, meshes, { alone = false } = {}) {
  const clips = animations.map((c) => ({ clip: c, ...moving(object, c) })), movers = new Set(clips.flatMap((c) => [...c.nodes.keys()])), shapes = clips.some((c) => c.shapes), used = new Set(), carriers = new Set(); let steps, mixes; for (steps of STEPS) if ((mixes = mixtures(meshes, steps)) <= MANY) break;
  for (const mesh of whole(meshes)) { if (!isSkin(mesh)) { carriers.add(mesh); continue; } for (let x = 0; x < mesh.geometry.attributes.skinWeight.count; x++) for (const [b] of weightsOf(mesh, x, steps)) if (mesh.skeleton.bones[b]) used.add(mesh.skeleton.bones[b]); }
  if (!movers.size && used.size < 2) return null; const up = (n) => (n === object ? null : n.parent), chain = (n) => { const out = []; for (let x = n; x; x = up(x)) out.push(x); return out; };
  const matter = new Set([...used, ...carriers, ...(alone ? movers : [])].flatMap(chain)), kept = new Set([...matter].filter((n) => used.has(n) || movers.has(n))); if (!kept.size) return null; for (const n of [...kept]) for (const x of chain(n)) if (!even(x.scale)) kept.add(x);
  const order = []; object.traverse((n) => { if (kept.has(n)) order.push(n); }); const at = new Map(order.map((n, i) => [n, i])), names = new Set();
  const joints = order.map((node) => {
    const pre = { t: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }, between = chain(node).slice(1), stop = between.findIndex((x) => kept.has(x)); let parent = -1; if (stop >= 0) { parent = at.get(between[stop]); between.length = stop; }
    for (const x of between) { pre.t.multiplyScalar(x.scale.x).applyQuaternion(x.quaternion).add(x.position); pre.q.premultiply(x.quaternion); pre.s *= x.scale.x; }
    const base = plain(node.name) || 'joint'; let name = base; for (let i = 2; names.has(name.toLowerCase()); i++) name = `${base}_${i}`; names.add(name.toLowerCase()); return { name, parent, node, pre, moves: movers.has(node), rest: { t: node.position.clone(), q: node.quaternion.clone(), s: node.scale.clone() } };
  });
  const list = clips.filter((c) => c.nodes.size).map((c) => {
    const frames = Math.max(1, Math.min(LONGEST, Math.round(c.clip.duration * RATE))); let kept = null;
    /** Where every joint is at every frame, seen from the one it hangs from: 10 numbers each (place, turn, size). */
    const take = () => { if (kept) return kept; const out = new Float64Array((frames + 1) * joints.length * NUMBERS), mixer = new THREE.AnimationMixer(object), action = mixer.clipAction(new THREE.AnimationClip(c.clip.name, c.clip.duration, c.tracks)); action.setLoop(THREE.LoopOnce, 1); action.clampWhenFinished = true; action.play(); let k = 0; for (let f = 0; f <= frames; f++) { mixer.setTime(f / frames * c.clip.duration); for (const j of joints) { out.set(j.node.position.toArray(), k); out.set(j.node.quaternion.toArray(), k + 3); out.set(j.node.scale.toArray(), k + 7); k += NUMBERS; } } mixer.stopAllAction(); mixer.uncacheRoot(object); for (const j of joints) { j.node.position.copy(j.rest.t); j.node.quaternion.copy(j.rest.q); j.node.scale.copy(j.rest.s); } return (kept = out); };
    return { name: c.clip.name || 'Animation', frames, take, forget: () => { kept = null; }, get loop() { const v = take(), n = joints.length * NUMBERS, end = frames * n; for (let i = 0; i < n; i += NUMBERS) { const gap = Math.hypot(v[i] - v[end + i], v[i + 1] - v[end + i + 1], v[i + 2] - v[end + i + 2]), dot = Math.abs(v[i + 3] * v[end + i + 3] + v[i + 4] * v[end + i + 4] + v[i + 5] * v[end + i + 5] + v[i + 6] * v[end + i + 6]); if (dot < 0.9995 || gap > 0.02 * Math.max(1e-6, Math.hypot(v[i], v[i + 1], v[i + 2]))) return false; } return true; } };
  });
  const seen = new Map(); for (const c of list) { const base = c.name.split('|').pop().trim() || c.name, n = seen.get(base.toLowerCase()) || 0; seen.set(base.toLowerCase(), n + 1); c.name = n ? `${base} ${n + 1}` : base; }
  return { joints, clips: list, bones: used.size, steps, mixes, shapes, object };
}

const similarity = ({ t, q, s }) => new THREE.Matrix4().compose(t, q, new THREE.Vector3(s, s, s));
/**
 * The rig at its place and size in the game. all: { t, q, s }, how the model is moved, turned and made bigger.
 * like: a model of the game (parseJ3D) whose joints it takes over, found by their names: its animations then fit.
 * follow: the number of the joint the collision goes with, or -1.
 * { joints, matrices, inverse, meshes, bck(clip, loop), pose(clip, frame), box(clips) }
 */
export function placeRig(rig, meshes, all, { like = null, follow = -1, name = 'Root' } = {}) {
  const G = similarity(all), v = new THREE.Vector3(), q = new THREE.Quaternion(), J = rig.joints;
  // Every joint is written so that it has size 1 at rest: `unit` is how much bigger its own space is made for that.
  const unit = [], grow = J.map((j) => j.pre.s * (j.parent < 0 ? all.s : 1)); J.forEach((j, i) => { const size = Math.cbrt(Math.abs(j.rest.s.x * j.rest.s.y * j.rest.s.z)) * Math.abs(grow[i]), before = j.parent < 0 ? 1 : unit[j.parent]; unit[i] = before / (size > 1e-6 ? size : Math.abs(grow[i])); });
  /** Place, turn and size of a joint of the file, from its 10 numbers. */
  const local = (i, a, o) => { const j = J[i], before = j.parent < 0 ? 1 : unit[j.parent]; v.set(a[o], a[o + 1], a[o + 2]).multiplyScalar(j.pre.s).applyQuaternion(j.pre.q).add(j.pre.t); q.set(a[o + 3], a[o + 4], a[o + 5], a[o + 6]).normalize().premultiply(j.pre.q); if (j.parent < 0) { v.multiplyScalar(all.s).applyQuaternion(all.q).add(all.t); q.premultiply(all.q); } const k = grow[i] * unit[i] / before; return { t: [v.x / before, v.y / before, v.z / before], q: q.clone(), s: [a[o + 7] * k, a[o + 8] * k, a[o + 9] * k].map((x) => (Math.abs(x - 1) < 1e-4 ? 1 : x)) }; };
  const still = J.map((j) => [...j.rest.t.toArray(), ...j.rest.q.toArray(), ...j.rest.s.toArray()]), angles = (x) => { const e = new THREE.Euler().setFromQuaternion(x, 'ZYX'); return [e.x, e.y, e.z]; };
  const own = J.map((j, i) => { const l = local(i, still[i], 0); return { name: j.name, parent: j.parent + 1, scale: l.s, rotation: angles(l.q), translation: l.t }; }), first = { name: plain(name) || 'Root', parent: -1, scale: [1, 1, 1], rotation: [0, 0, 0], translation: [0, 0, 0] };
  const taken = new Set([first.name.toLowerCase()]); own.forEach((j, i) => { let n = i === follow ? CARRIER : j.name === CARRIER ? `${CARRIER}_` : j.name; while (taken.has(n.toLowerCase())) n += '_'; if (i === follow) n = CARRIER; taken.add(n.toLowerCase()); j.name = n; });
  const mine = [first, ...own], rest = jointMatrices({ joints: mine }), match = like && matchJoints(rig, like), joints = match ? like.joints : mine, there = match ? jointMatrices(like) : rest, inverse = match ? there.map((m) => row(matrix(m).invert())) : mine.map(() => null);

  // What every corner follows, and where it is as seen from there.
  const matrices = [], keys = new Map(), number = (key, make) => { let i = keys.get(key); if (i === undefined) { i = matrices.length; keys.set(key, i); matrices.push(make()); } return i; }, nearest = (node) => { const between = []; for (let x = node; x; x = x === rig.object ? null : x.parent) { const i = J.findIndex((j) => j.node === x); if (i >= 0) return [i, between]; between.push(x); } return [-1, between]; };
  const alias = (i) => { mine.push({ name: `${mine[i].name}_${mine.length}`, parent: i, scale: [1, 1, 1], rotation: [0, 0, 0], translation: [0, 0, 0] }); inverse.push(null); return mine.length - 1; }, others = new Map(), differ = (a, b) => a.some((x, k) => Math.abs(x - b[k]) > (k % 4 === 3 ? 0.05 + Math.abs(x) * 1e-3 : 2e-3));
  const made = new Map(), cornersOf = (mesh) => {
    if (made.has(mesh)) return made.get(mesh); const g = mesh.geometry, P = g.attributes.position, N = g.attributes.normal, out = new Map(), n3 = new THREE.Matrix3(); let of;
    const seen = (m, x, joint) => { v.fromBufferAttribute(P, x).applyMatrix4(m); const p = v.toArray(); if (!N) return { p, n: [0, 1, 0], joint }; v.fromBufferAttribute(N, x).applyMatrix3(n3.getNormalMatrix(m)).normalize(); return { p, n: v.toArray(), joint }; };
    if (!isSkin(mesh)) {
      const [i, between] = nearest(mesh), m = new THREE.Matrix4(); for (const x of between) m.premultiply(x.matrix.compose(x.position, x.quaternion, x.scale)); if (i < 0) m.premultiply(G); else m.premultiply(new THREE.Matrix4().makeScale(1 / unit[i], 1 / unit[i], 1 / unit[i]));
      let to = i + 1; if (match) { to = i < 0 ? 0 : match[i]; m.premultiply(matrix(rest[i + 1])).premultiply(matrix(inverse[to])); } const f = number(`j${to}`, () => ({ joint: to })); of = (x) => ({ ...seen(m, x), follow: f });
    } else {
      const { bones, boneInverses } = mesh.skeleton, into = bones.map((b, k) => { const [i] = nearest(b); if (i < 0) return null; const m = new THREE.Matrix4().multiplyMatrices(boneInverses[k], mesh.bindMatrix); return { i, m: m.premultiply(new THREE.Matrix4().makeScale(1 / unit[i], 1 / unit[i], 1 / unit[i])) }; }), good = (x) => { const l = weightsOf(mesh, x, rig.steps).filter(([b]) => into[b]); return l.length ? l : [[into.findIndex(Boolean), 1]]; };
      // Where the mesh stood when the bones were put into it, in the model: worked out from one of them.
      let k0 = good(g.index ? g.index.getX(0) : 0)[0][0]; if (!match) for (let x = 0; x < P.count; x++) { const b = good(x).find(([b]) => inverse[into[b].i + 1]); if (b) { k0 = b[0]; break; } }
      const a = into[k0], bind = new THREE.Matrix4().multiplyMatrices(!match && inverse[a.i + 1] ? matrix(inverse[a.i + 1]).invert() : matrix(rest[a.i + 1]), a.m), back = bind.clone().invert(), spot = new Map();
      /** The joint a bone of this mesh is. The game knows one place at rest for each: a bone that was somewhere else for another mesh is there twice. */
      const jointOf = (b) => { if (spot.has(b)) return spot.get(b); const { i, m } = into[b]; let to = i + 1; if (match) to = match[i]; else { const want = row(new THREE.Matrix4().multiplyMatrices(m, back)); if (!inverse[to]) inverse[to] = want; else if (differ(want, inverse[to])) { const known = (others.get(to) || []).find((t) => !differ(want, inverse[t])); if (known) to = known; else { const t = alias(to); inverse[t] = want; others.set(to, [...(others.get(to) || []), t]); to = t; } } } spot.set(b, to); return to; };
      of = (x) => { const l = good(x), sum = new Map(); if (l.length === 1) { const b = l[0][0], to = match ? match[into[b].i] : into[b].i + 1, m = match ? (into[b].there ||= matrix(inverse[to]).multiply(bind)) : into[b].m; return { ...seen(m, x), follow: number(`j${to}`, () => ({ joint: to })) }; } for (const [b, w] of l) { const j = jointOf(b); sum.set(j, (sum.get(j) || 0) + w); } const mix = [...sum].sort((x, y) => x[0] - y[0]); return { ...seen(bind, x), follow: number(`m${mix.join(';')}`, () => ({ mix })) }; };
    }
    const get = (x) => { let c = out.get(x); if (!c) out.set(x, c = of(x)); return c; }; made.set(mesh, get); return get;
  };
  const shown = meshes.map((m) => { const get = cornersOf(m.from.mesh), n = m.from.index.length, positions = new Array(n * 3), normals = new Array(n * 3), follow = new Array(n); m.from.index.forEach((x, i) => { const c = get(x); for (let k = 0; k < 3; k++) { positions[i * 3 + k] = c.p[k]; normals[i * 3 + k] = c.n[k]; } follow[i] = c.follow; }); const { from: _f, ...others } = m; return { ...others, positions, normals, follow }; });
  const bind = joints.map((_, i) => inverse[i] || NONE);

  // ---- Movements
  const fixed = match ? J.map((_, i) => matrix(rest[i + 1]).invert().multiply(matrix(there[match[i]]))) : null, byGame = match && new Map(match.map((g, i) => [g, i]).reverse());
  /** Joints of the file at a frame, seen from the one before: as parseAnim's bckLocal gives them. */
  const mineAt = (values, f) => (i) => { if (!i || i > J.length) return mine[i]; const l = values ? local(i - 1, values, (f * J.length + i - 1) * NUMBERS) : local(i - 1, still[i - 1], 0); return { scale: l.s, rotation: angles(l.q), translation: l.t, q: l.q }; };
  /** The same for the joints of the game's own model: each goes where the bone of the same name goes. */
  const gameAt = (values, f) => { const W = jointMatrices({ joints: mine }, mineAt(values, f)), world = [], out = []; like.joints.forEach((j, g) => { const parent = j.parent >= 0 && j.parent !== g ? world[j.parent] : null, i = byGame.get(g); if (i === undefined) { out[g] = { scale: j.scale, rotation: j.rotation, translation: j.translation, q: null }; world[g] = matrix(jointMatrices({ joints: [{ ...j, parent: -1 }] })[0]); if (parent) world[g].premultiply(parent); return; } world[g] = matrix(W[i + 1]).multiply(fixed[i]); const m = parent ? parent.clone().invert().multiply(world[g]) : world[g].clone(), s = new THREE.Vector3(), t = new THREE.Vector3(), r = new THREE.Quaternion(); if (j.ignoreParentScale && parent) { const p = out[j.parent].scale, e = m.elements; for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) e[c * 4 + k] *= p[k]; } m.decompose(t, r, s); out[g] = { scale: s.toArray().map((x) => (Math.abs(x - 1) < 1e-3 ? 1 : x)), rotation: angles(r), translation: t.toArray(), q: r }; }); return Object.assign((i) => out[i], { world }); };
  const at = (values, f) => (match ? gameAt(values, f) : mineAt(values, f)), size = Math.max(...bounds(shown, matrices, jointMatrices({ joints }), bind).map((x) => Math.abs(x)).filter(Number.isFinite), 1);
  const bck = (clip, loop = clip.loop) => {
    const values = clip.take(), n = clip.frames, list = joints, rows = list.map(() => ({ s: [[], [], []], r: [[], [], []], t: [[], [], []], last: null }));
    for (let f = 0; f <= n; f++) { const get = at(values, f); rows.forEach((r, i) => { const l = get(i), e = nearAngles(l.rotation, r.last); r.last = e; for (let c = 0; c < 3; c++) { r.s[c].push(l.scale[c]); r.r[c].push(e[c]); r.t[c].push(l.translation[c]); } }); }
    for (let rough = 1; ; rough *= 4) { const joints = rows.map((r) => ({ s: r.s.map((x) => fitTrack(x, 5e-4 * rough, { loop })), r: r.r.map((x) => fitTrack(x, 6e-4 * rough, { loop, angle: true })), t: r.t.map((x) => fitTrack(x, Math.max(0.01, size * 2e-4) * rough, { loop })) })); try { return buildBCK({ type: 'bck', loop: loop ? 2 : 0, duration: n, joints }); } catch (e) { if (rough > 300) throw e; } }
  };
  /** Every joint in the model at a frame of an animation, or as the file has it: 12 numbers each. */
  const pose = (clip = null, f = 0) => jointMatrices({ joints }, clip ? at(clip.take(), f) : match ? null : at(null, 0));
  /** How far it reaches in all of these animations, and in those of the game (parseAnim) when it has the joints for them: { min, max }. */
  const box = (clips, others = []) => { let b = bounds(shown, matrices, pose(), bind); const look = (frames, at) => { for (let k = 0, n = Math.min(24, frames); k <= n; k++) { const x = bounds(shown, matrices, at(Math.round(k / n * frames)), bind); b = b.map((v, i) => (i < 3 ? Math.min(v, x[i]) : Math.max(v, x[i]))); } }; for (const c of clips) look(c.frames, (f) => pose(c, f)); for (const a of others) look(Math.max(1, a.duration), (f) => jointMatrices({ joints }, bckLocal(a, f))); return { min: b.slice(0, 3), max: b.slice(3) }; };
  /** Where a movement of the file takes the joints of the game's model, before it is written down as turns and sizes. */
  const where = (clip, f) => gameAt(clip.take(), f).world.map(row);
  return { joints, matrices, inverse: bind, meshes: shown, bck, pose, box, where, matched: !!match, carrier: follow >= 0 && !match ? follow + 1 : -1 };
}
const mixOf = (m, world, inverse) => { if (!m.mix) return world[m.joint]; const o = new Array(12).fill(0); for (const [j, w] of m.mix) { const x = mul34(world[j], inverse[j]); for (let k = 0; k < 12; k++) o[k] += x[k] * w; } return o; };
/** The corners of all triangles as the pose has them: 9 numbers for each. from: seen from this joint instead of from the model. */
export function posedCorners(built, world, from = -1) {
  const M = built.matrices.map((m) => mixOf(m, world, built.inverse)), back = from >= 0 ? row(matrix(world[from]).invert()) : null, to = back ? M.map((m) => mul34(back, m)) : M, out = new Float32Array(built.meshes.reduce((n, m) => n + m.positions.length, 0)); let k = 0;
  for (const m of built.meshes) for (let i = 0; i < m.follow.length; i++) { const a = to[m.follow[i]], x = m.positions[i * 3], y = m.positions[i * 3 + 1], z = m.positions[i * 3 + 2]; out[k++] = a[0] * x + a[1] * y + a[2] * z + a[3]; out[k++] = a[4] * x + a[5] * y + a[6] * z + a[7]; out[k++] = a[8] * x + a[9] * y + a[10] * z + a[11]; } return out;
}
// What a pose reaches: from the box each matrix has around its own corners, which is quick and never too small.
const boxes = new WeakMap();
function bounds(meshes, matrices, world, inverse) {
  let list = boxes.get(meshes); if (!list) { list = matrices.map(() => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]); for (const m of meshes) m.follow.forEach((f, i) => { const b = list[f]; for (let k = 0; k < 3; k++) { const x = m.positions[i * 3 + k]; if (x < b[k]) b[k] = x; if (x > b[k + 3]) b[k + 3] = x; } }); boxes.set(meshes, list); }
  const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; matrices.forEach((m, i) => { const b = list[i], a = mixOf(m, world, inverse); if (b[0] > b[3]) return; for (let r = 0; r < 3; r++) { let c = a[r * 4 + 3], h = 0; for (let k = 0; k < 3; k++) { c += a[r * 4 + k] * (b[k] + b[k + 3]) / 2; h += Math.abs(a[r * 4 + k]) * (b[k + 3] - b[k]) / 2; } out[r] = Math.min(out[r], c - h); out[r + 3] = Math.max(out[r + 3], c + h); } }); return out;
}
/** For every joint of a file the joint of a model of the game with the same name, or with that of the bone it hangs from; null: these are other bones. */
export function matchJoints(rig, model) {
  const byName = new Map(model.joints.map((j, i) => [plain(j.name).toLowerCase(), i])), own = rig.joints.map((j) => byName.get(plain(j.node.name).toLowerCase()) ?? byName.get(plain(j.node.name).toLowerCase().replace(/_\d+$/, '')) ?? -1), found = own.filter((i) => i >= 0).length; if (model.joints.length < 2 || !found || found < rig.joints.length * 0.6) return null;
  return rig.joints.map((j, i) => { for (let x = i; x >= 0; x = rig.joints[x].parent) if (own[x] >= 0) return own[x]; return 0; });
}
/** How many times bigger the bones of a file have to be made to be as big as those of a model of the game with the same names; null: other bones. */
export function scaleOfJoints(rig, model) {
  const match = matchJoints(rig, model); if (!match) return null; const G = { t: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1 }, mine = placeRig(rig, [], G).pose(), game = jointMatrices(model), a = [], b = [], done = new Set();
  match.forEach((g, i) => { if (done.has(g)) return; done.add(g); const m = mine[i + 1], n = game[g]; a.push([m[3], m[7], m[11]]); b.push([n[3], n[7], n[11]]); }); const spread = (l) => { const c = [0, 1, 2].map((k) => l.reduce((n, p) => n + p[k], 0) / l.length); return l.reduce((n, p) => n + Math.hypot(...p.map((v, k) => v - c[k])), 0); }, x = spread(a), y = spread(b); return x > 1e-9 && y > 1e-9 ? y / x : null;
}
/** The joint that carries all of the model and moves, if there is one: what stands on it goes with it. */
export function carrierOf(rig, meshes) {
  const up = (i) => { const out = []; for (; i >= 0; i = rig.joints[i].parent) out.push(i); return out; }, on = new Set(); for (const mesh of whole(meshes)) { if (isSkin(mesh)) { for (let x = 0; x < mesh.geometry.attributes.skinIndex.count; x++) for (const [b] of weightsOf(mesh, x, rig.steps)) on.add(rig.joints.findIndex((j) => j.node === mesh.skeleton.bones[b])); } else { let i = -1; for (let n = mesh; n && i < 0; n = n === rig.object ? null : n.parent) i = rig.joints.findIndex((j) => j.node === n); on.add(i); } }
  let all = null; for (const i of on) { if (i < 0) return -1; const u = up(i); all = all ? all.filter((x) => u.includes(x)) : u; } return all?.find((i) => rig.joints[i].moves) ?? -1;
}

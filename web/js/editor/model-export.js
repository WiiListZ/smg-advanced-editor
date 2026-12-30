// Saves a model of the game as a .glb file for Blender and other 3D programs: shape, bones, weights,
// textures and, if wanted, its animations.
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { jointMatrices, poseMatrices, poseVertices, textureRGBA } from '../formats/j3d.js';
import { bckLocal, parseAnim } from '../formats/j3danim.js';

const euler = ([x, y, z]) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'ZYX'));
/** Turn and size of a joint as other programs understand them: many joints of the game do not take part in the size of the one before, which those programs do not know. of(i): the joint now. */
function plainOf(model, i, of) {
  const j = model.joints[i], l = of(i, j), p = j.ignoreParentScale && j.parent >= 0 && j.parent !== i ? of(j.parent, model.joints[j.parent]).scale : null; if (!p || p.every((x) => Math.abs(x - 1) < 1e-5)) return { q: euler(l.rotation), s: l.scale };
  const m = new THREE.Matrix4().compose(new THREE.Vector3(), euler(l.rotation), new THREE.Vector3(...l.scale)).premultiply(new THREE.Matrix4().makeScale(...p.map((x) => (x ? 1 / x : 1)))), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(new THREE.Vector3(), q, s); return { q, s: s.toArray() };
}
/** Where every joint is at a frame of an animation in the file that exportGLB writes: 12 numbers each. */
export function exportedPose(model, anim, frame) {
  const of = bckLocal(anim, frame), world = []; model.joints.forEach((j, i) => { const { q, s } = plainOf(model, i, of); world[i] = new THREE.Matrix4().compose(new THREE.Vector3(...of(i, j).translation), q, new THREE.Vector3(...s)); if (j.parent >= 0 && j.parent !== i) world[i].premultiply(world[j.parent]); }); return world.map(({ elements: e }) => [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]]);
}
const canvasOf = (t) => { const c = document.createElement('canvas'); c.width = t.width; c.height = t.height; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(textureRGBA(t)), t.width, t.height), 0, 0); return c; };
const WRAP = [THREE.ClampToEdgeWrapping, THREE.RepeatWrapping, THREE.MirroredRepeatWrapping];

/** animations: [{ name, data }] of .bck files. scale: size of one game unit (0.01: metres). */
export async function exportGLB(asset, { animations = [], scale = 0.01 } = {}) {
  asset.lastTime = null; asset.update(0); // eyes open, not in the middle of a blink
  const { model } = asset, world = jointMatrices(model), draw = poseMatrices(model, world), root = new THREE.Group(); root.name = asset.name; root.scale.setScalar(scale);
  const names = new Map(), bones = model.joints.map((j, i) => { const b = new THREE.Bone(); let n = j.name.replace(/[^\w-]/g, '_') || `joint${i}`; while (names.has(n)) n += '_'; names.set(n, i); b.name = n; const r = plainOf(model, i, (_, x) => x); b.position.set(...j.translation); b.quaternion.copy(r.q); b.scale.set(...r.s); return b; });
  model.joints.forEach((j, i) => (j.parent >= 0 && j.parent !== i ? bones[j.parent] : root).add(bones[i])); root.updateMatrixWorld(true);
  // The meshes hang from the unscaled root, so the bones' rest matrices are the game's own.
  const inverse = world.map(([a, b, c, d, e, f, g, h, i, j, k, l]) => new THREE.Matrix4().set(a, b, c, d, e, f, g, h, i, j, k, l, 0, 0, 0, 1).invert()), skeleton = new THREE.Skeleton(bones, inverse);
  const weights = model.drawMatrices.map((m) => { const list = m.weighted ? [...model.envelopes[m.index]].sort((x, y) => y[1] - x[1]).slice(0, 4) : [[m.index, 1]], sum = list.reduce((n, x) => n + x[1], 0) || 1; while (list.length < 4) list.push([0, 0]); return [list.map((x) => x[0]), list.map((x) => x[1] / sum)]; });
  const textures = new Map(), textureOf = (no) => { const t = model.textures[no]; if (!t) return null; if (!textures.has(no)) { const x = new THREE.CanvasTexture(canvasOf(t)); x.name = t.name; x.flipY = false; x.wrapS = WRAP[t.wrapS]; x.wrapT = WRAP[t.wrapT]; x.colorSpace = THREE.SRGBColorSpace; textures.set(no, x); } return textures.get(no); };
  const shownIn = (no, map) => { const t = asset.draws.find((x) => x.mat === model.materials[no])?.material.uniforms[`uTex${map}`]?.value, i = t ? asset.textures.indexOf(t) : -1; return i < 0 ? null : i; };
  const materials = new Map(), materialOf = (no, colors) => {
    if (materials.has(no)) return materials.get(no); const m = model.materials[no], first = m.orders.find((o) => o && o.map < 8 && o.coord < 8), map = first ? textureOf(shownIn(no, first.map) ?? m.texNo[first.map]) : null, blend = m.blend?.type === 1 && !m.z?.write;
    const x = new THREE.MeshStandardMaterial({ name: m.name, map, roughness: 1, metalness: 0, vertexColors: colors, side: m.cull === 0 ? THREE.DoubleSide : THREE.FrontSide, transparent: blend, alphaTest: !blend && m.alphaTest && m.alphaTest.comp0 !== 7 ? Math.max(0.01, m.alphaTest.ref0) : 0 });
    if (!map) { const c = m.konst?.[0] || m.matColor?.[0] || [1, 1, 1, 1]; x.color.setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace); } materials.set(no, x); return x;
  };
  const meshes = [];
  for (const d of model.draws) {
    const s = model.shapes[d.shape], m = model.materials[d.material]; if (!s?.count || !m) continue;
    const pos = new Float32Array(s.count * 3), nrm = s.normal ? new Float32Array(s.count * 3) : null; poseVertices(s, draw, pos, nrm);
    const first = m.orders.find((o) => o && o.map < 8 && o.coord < 8), gen = first && m.texGens[first.coord], uv = gen && gen.src >= 4 && gen.src < 12 ? s.uvs[gen.src - 4] : s.uvs.find(Boolean), color = s.colors[0], flip = (a, n) => { if (!a) return null; const o = new a.constructor(a.length); for (let i = 0; i < s.count; i += 3) for (const [x, y] of [[0, 0], [1, 2], [2, 1]]) for (let k = 0; k < n; k++) o[(i + x) * n + k] = a[(i + y) * n + k]; return o; };
    const g = new THREE.BufferGeometry(), si = new Uint16Array(s.count * 4), sw = new Float32Array(s.count * 4); g.setAttribute('position', new THREE.BufferAttribute(flip(pos, 3), 3)); if (nrm) g.setAttribute('normal', new THREE.BufferAttribute(flip(nrm, 3), 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(flip(uv, 2), 2)); if (color) { const c = Float32Array.from(flip(color, 4)); for (let i = 0; i < c.length; i++) if (i % 4 < 3) c[i] = c[i] <= 0.04045 ? c[i] / 12.92 : ((c[i] + 0.055) / 1.055) ** 2.4; g.setAttribute('color', new THREE.BufferAttribute(c, 4)); }
    for (let i = 0; i < s.count; i++) { const [a, w] = weights[s.mtx[i]] || [[0, 0, 0, 0], [1, 0, 0, 0]]; si.set(a, i * 4); sw.set(w, i * 4); }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(flip(si, 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(flip(sw, 4), 4));
    const mesh = model.joints.length > 1 ? new THREE.SkinnedMesh(g, materialOf(d.material, !!color)) : new THREE.Mesh(g, materialOf(d.material, !!color)); mesh.name = `${m.name}_${d.shape}`; if (mesh.isSkinnedMesh) mesh.bind(skeleton, new THREE.Matrix4()); root.add(mesh); meshes.push(mesh);
  }
  const clips = [];
  for (const { name, data } of animations) {
    const a = parseAnim(data); if (a.type !== 'bck') continue; const n = Math.max(1, a.duration), times = Float32Array.from({ length: n + 1 }, (_, i) => i / 60), tracks = [], local = Array.from({ length: n + 1 }, (_, f) => bckLocal(a, f));
    model.joints.forEach((j, i) => {
      if (!a.joints[i]) return; const values = local.map((l) => ({ translation: l(i, j).translation, ...plainOf(model, i, l) })), put = (key, size, of) => { const v = new Float32Array((n + 1) * size); values.forEach((x, f) => v.set(of(x), f * size)); let moves = false; for (let k = size; k < v.length && !moves; k++) moves = Math.abs(v[k] - v[k % size]) > 1e-5; const T = size === 4 ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack; tracks.push(moves ? new T(`${bones[i].name}.${key}`, times, v) : new T(`${bones[i].name}.${key}`, [0], v.slice(0, size))); };
      put('position', 3, (x) => x.translation); put('scale', 3, (x) => x.s); let last = null; put('quaternion', 4, (x) => { const q = x.q.clone(); if (last && last.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last = q; return q.toArray(); });
    });
    clips.push(new THREE.AnimationClip(name, n / 60, tracks));
  }
  const scene = new THREE.Scene(); scene.add(root); scene.updateMatrixWorld(true);
  const out = await new GLTFExporter().parseAsync(scene, { binary: true, trs: true, animations: clips, onlyVisible: false });
  for (const m of meshes) m.geometry.dispose(); materials.forEach((m) => m.dispose()); textures.forEach((t) => t.dispose());
  return new Uint8Array(out);
}
/** A texture as a PNG file. */
export async function texturePNG(t) { const c = canvasOf(t), blob = await new Promise((r) => c.toBlob(r, 'image/png')); return new Uint8Array(await blob.arrayBuffer()); }

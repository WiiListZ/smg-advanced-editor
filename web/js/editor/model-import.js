// Reads a 3D file made by the person (.glb, .gltf, .obj, .fbx, .dae, .stl) and turns it into a model
// of the game and its collision.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { writeBMD } from '../formats/j3dwrite.js';
import { buildKCL } from '../formats/kcl.js';
import { buildPA, newPA, paRow } from '../formats/pa.js';
import { carrierOf, matchJoints, placeRig, posedCorners, readRig, scaleOfJoints } from './model-rig.js';

/** The movements of a 3D file for a model of the game that has the same bones: { clips, bck(clip, loop) }. Throws when it does not fit. */
export async function readMoves(name, data, beside, model) {
  const { rig } = await readModelFile(name, data, beside, { moves: true }); if (!rig?.clips.length) throw new Error('There are no animations in this file'); if (!matchJoints(rig, model)) throw new Error('The bones in this file have other names than the joints of this model. Save the model for Blender from here, animate that one, and the names fit');
  const placed = placeRig(rig, [], { t: new THREE.Vector3(), q: new THREE.Quaternion(), s: scaleOfJoints(rig, model) || 100 }, { like: model }); return { clips: rig.clips, bck: placed.bck };
}
export const MODEL_FILES = ['glb', 'gltf', 'obj', 'fbx', 'dae', 'stl'];
const ext = (n) => n.split('.').pop().toLowerCase();
/**
 * @param {string} name file name
 * @param {Uint8Array} data
 * @param {(name: string) => Promise<Uint8Array|null>} beside reads a file next to it (materials, textures)
 * moves: only its animations are wanted; then it needs no surfaces.
 */
export async function readModelFile(name, data, beside = async () => null, { moves = false } = {}) {
  const manager = new THREE.LoadingManager(), urls = [], text = () => new TextDecoder().decode(data), kind = ext(name), buffer = data.slice().buffer;
  // Files next to the model are read first, so that the loaders find them under their own names.
  const near = new Map(), want = async (n) => { const key = decodeURIComponent(n).split(/[\\/]/).pop(); if (!key || near.has(key.toLowerCase())) return; const d = await beside(key); if (!d) return; const u = URL.createObjectURL(new Blob([d])); urls.push(u); near.set(key.toLowerCase(), u); };
  manager.setURLModifier((u) => (/^(blob|data):/.test(u) && !/\.(png|jpe?g|bmp|tga|webp|bin)$/i.test(u) ? u : near.get(decodeURIComponent(u).split(/[\\/]/).pop().toLowerCase()) || (/^(blob|data):/.test(u) ? u : 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=')));
  const loaded = new Promise((r) => { manager.onLoad = r; }); let object, animations = [], waits = false; manager.onStart = () => { waits = true; };
  if (kind === 'gltf') { const j = JSON.parse(text()); for (const x of [...(j.buffers || []), ...(j.images || [])]) if (x.uri && !x.uri.startsWith('data:')) await want(x.uri); }
  if (kind === 'glb' || kind === 'gltf') { const g = await new GLTFLoader(manager).parseAsync(kind === 'gltf' ? text() : buffer, ''); object = g.scene; animations = g.animations; }
  else if (kind === 'obj') {
    const loader = new OBJLoader(manager), src = text(), lib = /^mtllib\s+(.+)$/m.exec(src)?.[1].trim(), mtl = lib && (await beside(lib.split(/[\\/]/).pop()));
    if (mtl) { const t = new TextDecoder().decode(mtl); for (const m of t.matchAll(/^\s*map_\w+\s+(.+)$/gm)) await want(m[1].trim().split(/\s+/).pop()); const set = new MTLLoader(manager).parse(t, ''); set.preload(); loader.setMaterials(set); }
    object = loader.parse(src);
  } else if (kind === 'fbx') { for (const m of new TextDecoder('latin1').decode(data).matchAll(/([\w\- ().]+\.(?:png|jpe?g|bmp|webp))/gi)) await want(m[1].trim()); object = new FBXLoader(manager).parse(buffer, ''); animations = object.animations; }
  else if (kind === 'dae') { const src = text(); for (const m of src.matchAll(/<init_from>(?:\s*<ref>)?([^<]+)</g)) await want(m[1].trim()); const c = new ColladaLoader(manager).parse(src, ''); object = c.scene; animations = object.animations?.length ? object.animations : c.animations || []; }
  else if (kind === 'stl') object = new THREE.Mesh(new STLLoader(manager).parse(buffer), new THREE.MeshStandardMaterial({ name: 'Material' }));
  else throw new Error(`.${kind} files cannot be opened: use .glb, .obj, .fbx, .dae or .stl`);
  if (waits) await Promise.race([loaded, new Promise((r) => setTimeout(r, 8000))]);
  object.updateMatrixWorld(true);
  const out = modelOf(object, animations, moves); urls.forEach((u) => URL.revokeObjectURL(u));
  // glTF, FBX and Collada files say how big a unit is: metres become the game's units (100 to a metre).
  out.scale = kind === 'fbx' ? 1 : kind === 'glb' || kind === 'gltf' || kind === 'dae' ? 100 : guess(out); if (out.scale > 1 && out.rig?.bones && Math.max(...out.size) > 20) out.scale = 1; // somebody 20 metres tall was drawn in centimetres
  return out;
}
/** Everything the import needs of a loaded file. rig: its bones and animations, null when nothing in it can move. */
export function modelOf(object, animations, moves = false) {
  const out = gather(object); if (!out.meshes.length && !moves) throw new Error('This file has no surfaces: only objects made of faces can be used');
  out.rig = readRig(object, animations || [], out.meshes, { alone: moves }); if (out.rig) out.rig.carrier = carrierOf(out.rig, out.meshes); return out;
}
const guess = (m) => { const s = Math.max(...m.size); return s < 50 ? 100 : 1; };
function gather(object) {
  const meshes = [], materials = [], textures = [], matOf = new Map(), texOf = new Map(), box = new THREE.Box3(), v = new THREE.Vector3(), n3 = new THREE.Matrix3(); let triangles = 0;
  const texture = (map) => { const img = map?.image; if (!img || !(img.width || img.videoWidth)) return -1; const key = map.source?.uuid || map.uuid; if (!texOf.has(key)) { texOf.set(key, textures.length); textures.push({ name: clean(map.name || img.name || `texture${textures.length}`, textures), image: img, wrapS: wrap(map.wrapS), wrapT: wrap(map.wrapT), width: img.width, height: img.height }); } return texOf.get(key); };
  const material = (m) => {
    if (!m) m = new THREE.MeshStandardMaterial({ name: 'Material' }); if (matOf.has(m.uuid)) return matOf.get(m.uuid);
    const c = m.color ? m.color.clone().convertLinearToSRGB() : new THREE.Color(1, 1, 1), map = m.map || m.emissiveMap, alpha = m.transparent && !m.alphaTest ? 'blend' : m.alphaTest > 0 ? 'cutout' : 'opaque';
    matOf.set(m.uuid, materials.length); materials.push({ name: clean(m.name || `material${materials.length}`, materials), texture: texture(map), color: [c.r, c.g, c.b, m.opacity ?? 1], alpha, doubleSided: m.side === THREE.DoubleSide, unlit: !!m.isMeshBasicMaterial, flipV: map ? map.flipY !== false : true }); return matOf.get(m.uuid);
  };
  object.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return; let g = o.geometry, count = (g.index || g.attributes.position).count; if (!g.attributes.normal) { g = o.geometry = g.clone(); g.computeVertexNormals(); }
    const groups = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }], P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, mirrored = o.matrixWorld.determinant() < 0; n3.getNormalMatrix(o.matrixWorld);
    for (const gr of groups) {
      const mat = material(Array.isArray(o.material) ? o.material[gr.materialIndex] : o.material), flip = materials[mat].flipV, m = { material: mat, name: o.name, positions: [], normals: [], uvs: U ? [] : undefined, colors: C ? [] : undefined, from: { mesh: o, index: [] } }, end = Math.min(gr.start + gr.count, count);
      for (let i = gr.start; i + 2 < end; i += 3) {
        for (const k of mirrored ? [0, 2, 1] : [0, 1, 2]) {
          const x = g.index ? g.index.getX(i + k) : i + k; m.from.index.push(x); if (o.isSkinnedMesh) { o.getVertexPosition(x, v); } else v.fromBufferAttribute(P, x); v.applyMatrix4(o.matrixWorld); box.expandByPoint(v); m.positions.push(v.x, v.y, v.z);
          v.fromBufferAttribute(N, x).applyMatrix3(n3).normalize(); m.normals.push(v.x, v.y, v.z); if (U) m.uvs.push(U.getX(x), flip ? 1 - U.getY(x) : U.getY(x)); if (C) m.colors.push(screen(C.getX(x)), screen(C.getY(x)), screen(C.getZ(x)), C.itemSize > 3 ? C.getW(x) : 1);
        }
        triangles++;
      }
      if (m.positions.length) meshes.push(m);
    }
  });
  return { meshes, materials, textures, triangles, min: box.min.toArray(), max: box.max.toArray(), size: box.isEmpty() ? [0, 0, 0] : box.getSize(new THREE.Vector3()).toArray() };
}
/** Loaders give light amounts; the game stores colours as the screen shows them. */
const screen = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const wrap = (w) => (w === THREE.ClampToEdgeWrapping ? 0 : w === THREE.MirroredRepeatWrapping ? 2 : 1);
const clean = (n, list) => { let x = n.replace(/\.(png|jpe?g|bmp|webp|tga)$/i, '').replace(/[^\w]/g, '_').slice(0, 40) || 'x'; const base = x; for (let i = 2; list.some((l) => l.name === x); i++) x = `${base}${i}`; return x; };
export const powerOf2 = (n, max = 1024) => Math.max(8, Math.min(max, 2 ** Math.round(Math.log2(Math.max(1, n)))));
/** Pixels of a picture at another size. */
export function pixelsOf(image, width, height) { const c = document.createElement('canvas'); c.width = width; c.height = height; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(image, 0, 0, width, height); return new Uint8Array(x.getImageData(0, 0, width, height).data.buffer); }
/** Does a picture have see-through pixels, and are they all-or-nothing? */
export function alphaOf(rgba) { let some = 0, soft = 0; for (let i = 3; i < rgba.length; i += 4) { if (rgba[i] < 250) { some++; if (rgba[i] > 8) soft++; } } return !some ? 'opaque' : soft > some * 0.2 ? 'blend' : 'cutout'; }

/** How many times bigger a file has to be made for its longest side to measure this much. */
export function scaleFor(source, across) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const m of source.meshes) for (let i = 0; i < m.positions.length; i++) { const v = m.positions[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } const side = Math.max(...hi.map((v, k) => v - lo[k])); return side > 0 && Number.isFinite(side) ? across / side : 1; }
/**
 * The model at its place and size in the game: { bmd, verts, touch, of } (verts: 9 numbers a triangle; touch: the same for the collision, seen from the part it goes with; of: the material of each).
 * options: scale, turn [x,y,z] in degrees, ground (put its lowest point at 0), centre, maxTexture
 * bones: the joints and animations of the file too. Then there is also `rig` (see placeRig), and the size and the collision are those
 * of the start of `clip`. carried: the collision goes with the part that carries everything. like: a model of the game whose joints it takes; others: the
 * animations of that one that go on being used.
 */
export function toGameModel(source, name, { scale = source.scale, turn = [0, 0, 0], place = 'keep', maxTexture = 512, quality = 'small', bones = false, clip = null, clips = clip ? [clip] : [], carried = false, like = null, others = [] } = {}) {
  const M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn.map((a) => a * Math.PI / 180))), N = new THREE.Matrix3().setFromMatrix4(M), v = new THREE.Vector3(), box = new THREE.Box3(); M.premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));
  const meshes = source.meshes.map((m) => { const positions = new Array(m.positions.length), normals = new Array(m.normals.length); for (let i = 0; i < positions.length; i += 3) { v.set(m.positions[i], m.positions[i + 1], m.positions[i + 2]).applyMatrix4(M); box.expandByPoint(v); positions[i] = v.x; positions[i + 1] = v.y; positions[i + 2] = v.z; v.set(m.normals[i], m.normals[i + 1], m.normals[i + 2]).applyMatrix3(N); normals[i] = v.x; normals[i + 1] = v.y; normals[i + 2] = v.z; } return { ...m, positions, normals }; });
  const d = [0, 0, 0]; if (place !== 'keep') { const c = box.getCenter(new THREE.Vector3()); d.splice(0, 3, c.x, place === 'ground' ? box.min.y : c.y, c.z); for (const m of meshes) for (let i = 0; i < m.positions.length; i++) m.positions[i] -= d[i % 3]; box.translate(v.set(-d[0], -d[1], -d[2])); }
  const textures = source.textures.map((t) => { const width = powerOf2(t.width, maxTexture), height = powerOf2(t.height, maxTexture), rgba = pixelsOf(t.image, width, height), alpha = alphaOf(rgba); return { name: t.name, width, height, rgba, alpha, wrapS: t.wrapS, wrapT: t.wrapT, format: quality === 'best' ? 6 : alpha === 'blend' ? 5 : 14 }; });
  const materials = source.materials.map((m) => ({ ...m, texture: m.texture >= 0 ? m.texture : undefined, alpha: m.alpha === 'opaque' ? 'opaque' : m.texture >= 0 && textures[m.texture].alpha === 'opaque' && m.color[3] >= 0.99 ? 'opaque' : m.alpha === 'blend' && m.texture >= 0 && textures[m.texture].alpha === 'cutout' && m.color[3] >= 0.99 ? 'cutout' : m.alpha }));
  const count = meshes.reduce((n, m) => n + m.positions.length, 0), of = new Uint16Array(count / 9); let at = 0; for (const m of meshes) { of.fill(m.material, at, at + m.positions.length / 9); at += m.positions.length / 9; }
  if (bones && source.rig) {
    const rig = placeRig(source.rig, source.meshes, { t: new THREE.Vector3(-d[0], -d[1], -d[2]), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(M)), s: scale }, { like, follow: carried ? source.rig.carrier : -1, name }), start = rig.pose(clip, 0), reach = rig.box(clips, rig.matched ? others : []), now = posedCorners(rig, start), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; now.forEach((v, i) => { const k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; });
    return { bmd: writeBMD({ name, meshes: rig.meshes, materials, textures, joints: rig.joints, matrices: rig.matrices, inverse: rig.inverse, box: reach }), verts: now, touch: rig.carrier >= 0 ? posedCorners(rig, start, rig.carrier) : now, of, rig, size: hi.map((v, k) => v - lo[k]), min: lo, max: hi };
  }
  const verts = new Float32Array(count); at = 0; for (const m of meshes) { verts.set(m.positions, at); at += m.positions.length; }
  return { bmd: writeBMD({ name, meshes, materials, textures }), verts, touch: verts, of, meshes, size: box.getSize(new THREE.Vector3()).toArray(), min: box.min.toArray(), max: box.max.toArray() };
}
/**
 * The triangles that can be touched, and what each one is: { verts, flags, table }. surfaces: the codes
 * of every material (of[triangle] says which), or one for all; null where a material is not solid.
 */
export function solidParts(verts, surfaces = {}, of = null) {
  const list = Array.isArray(surfaces) ? surfaces : [surfaces], table = newPA([]), rows = list.map((c) => (c ? paRow(table, { camera_id: 0xff, ...c }) : -1)), good = [], flags = [];
  for (let i = 0; i < verts.length; i += 9) {
    const row = rows[of ? of[i / 9] : 0] ?? -1; if (row < 0) continue; const a = [verts[i + 3] - verts[i], verts[i + 4] - verts[i + 1], verts[i + 5] - verts[i + 2]], b = [verts[i + 6] - verts[i], verts[i + 7] - verts[i + 1], verts[i + 8] - verts[i + 2]];
    if (Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) > 0.01) { good.push(i); flags.push(row); }
  }
  const v = new Float32Array(good.length * 9); good.forEach((i, k) => v.set(verts.subarray(i, i + 9), k * 9)); return { verts: v, flags: Uint16Array.from(flags), table };
}
/** The two files of a collision made from a model (see solidParts), or null when nothing of it can be touched. */
export function makeCollision(verts, surfaces = {}, of = null) {
  const s = solidParts(verts, surfaces, of); if (!s.flags.length) return null;
  if (s.flags.length > 0xffff) throw new Error(`Too many triangles for collision: ${s.flags.length} (at most 65,535). Make the model simpler, or take away "Mario can touch it" from the materials that do not need it`);
  return { kcl: buildKCL(s.verts, s.flags), pa: buildPA(s.table) };
}

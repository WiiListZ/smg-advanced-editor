// Collision without a look: objects nobody sees that can be stood on, and archives of the game that
// hold only a collision (invisible walls). In the 3D view they are drawn as pale glass.
import { writeBMD } from '../formats/j3dwrite.js';
import { parseKCL } from '../formats/kcl.js';
import { isNothing } from './collision-shapes.js';

const MARK = 'InvisibleSolid';
/** The model of an invisible object: two triangles without a surface, at the ends of the box it fills. */
export function invisibleModel(verts) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < verts.length; i++) { const a = i % 3; min[a] = Math.min(min[a], verts[i]); max[a] = Math.max(max[a], verts[i]); }
  return writeBMD({ name: MARK, meshes: [{ material: 0, positions: [...min, ...min, ...min, ...max, ...max, ...max], normals: Array(6).fill([0, 1, 0]).flat() }], materials: [{ name: MARK, color: [1, 1, 1, 1], alpha: 'opaque' }], textures: [] });
}
export function isInvisibleModel(data) { if (data.length > 4096) return false; let s = ''; for (const b of data) s += String.fromCharCode(b); return s.includes(MARK); }
/** What stands for an invisible object in the 3D view: the shape of its collision. null when it has none. */
export function glassModel(kclData) {
  const k = parseKCL(kclData); if (isNothing(k)) return null; const positions = [], normals = [];
  for (let t = 0; t < k.count; t++) {
    if (!k.valid[t]) continue; const v = k.verts.subarray(t * 9, t * 9 + 9), a = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], b = [v[6] - v[0], v[7] - v[1], v[8] - v[2]], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    positions.push(...v); normals.push(...n, ...n, ...n);
  }
  return positions.length ? writeBMD({ name: MARK, meshes: [{ material: 0, positions, normals }], materials: [{ name: 'Glass', color: [0.62, 0.8, 1, 0.32], alpha: 'blend', doubleSided: true }], textures: [] }) : null;
}

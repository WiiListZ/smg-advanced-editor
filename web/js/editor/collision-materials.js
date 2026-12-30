// Which material of the model each triangle of its collision lies on. The files do not say it: the two
// shapes are separate, so it is found by looking at what the model has in the same place.
import * as THREE from 'three';

const SAMPLES = [[1 / 3, 1 / 3, 1 / 3], [0.66, 0.17, 0.17], [0.17, 0.66, 0.17], [0.17, 0.17, 0.66]];
const LAYER = 8; // parts closer than this are layers of one surface: grass over earth, a shadow over the floor

/**
 * { list: [{ index, mat, tris }], of }. list: the materials with something solid on them, the one with
 * most triangles first; a triangle under two layers is in both. of: the material of each triangle, -1
 * where the model has nothing (invisible walls).
 */
export function materialsUnder(asset, k) {
  if (asset.kclMats?.verts === k.verts) return asset.kclMats;
  const of = new Int32Array(k.count).fill(-1), by = new Map(), { index, attributes } = asset.rest, out = { verts: k.verts, of, list: [] }; asset.kclMats = out;
  if (!index?.count || asset.glass) return out;
  // The search tree reorders the index: the first corner of a face still tells which triangle it was.
  const tree = asset.bvh().boundsTree, pos = attributes.position, x = asset.rest.index, drawOf = new Int32Array(pos.count / 3); asset.pickDraw.forEach(([from], i) => drawOf.fill(i, from, asset.pickDraw[i + 1]?.[0] ?? drawOf.length));
  const mats = asset.model.materials, matOf = asset.pickDraw.map(([, d]) => mats.indexOf(d.mat)), limit = 100 + asset.rest.boundingSphere.radius * 0.02;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), m = new THREE.Vector3(), at = (v, i) => v.set(k.verts[i], k.verts[i + 1], k.verts[i + 2]);
  // The nearest distance to every material around a point, among the faces turned the same way.
  const around = (facing) => {
    const near = new Map(); let best = limit;
    tree.shapecast({
      boundsTraverseOrder: (box) => box.distanceToPoint(p), intersectsBounds: (_b, _l, score) => score <= best + LAYER,
      intersectsTriangle: (tri, face) => { tri.closestPointToPoint(p, q); const d = q.distanceTo(p); if (d > best + LAYER) return false; if (facing && tri.getNormal(m).dot(n) < 0.3) return false; const mat = matOf[drawOf[Math.floor(x.getX(face * 3) / 3)]]; if (!(near.get(mat) <= d)) near.set(mat, d); if (d < best) best = d; return false; },
    });
    for (const [mat, d] of near) if (d > best + LAYER) near.delete(mat); return near;
  };
  for (let t = 0; t < k.count; t++) {
    if (k.valid && !k.valid[t]) continue; at(a, t * 9); at(b, t * 9 + 3); at(c, t * 9 + 6); n.subVectors(b, a).cross(m.subVectors(c, a)).normalize(); const votes = new Map();
    for (const [u, v, w] of SAMPLES) { p.set(0, 0, 0).addScaledVector(a, u).addScaledVector(b, v).addScaledVector(c, w); let near = around(true); if (!near.size) near = around(false); for (const mat of near.keys()) votes.set(mat, (votes.get(mat) || 0) + 1); }
    const most = Math.max(0, ...votes.values()); if (!most) continue;
    for (const [mat, v] of votes) if (v === most) { if (of[t] < 0) of[t] = mat; if (!by.has(mat)) by.set(mat, []); by.get(mat).push(t); }
  }
  out.list = [...by].map(([i, tris]) => ({ index: i, mat: mats[i], tris })).sort((x, y) => y.tris.length - x.tris.length); return out;
}

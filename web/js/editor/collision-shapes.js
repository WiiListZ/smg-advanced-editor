// The triangles of a collision as something to edit: adding shapes, taking pieces away, turning
// them round, and making a simpler or box version of a model. Shared with the MKWii editor.
import { ShapeUtils, Vector2 } from 'three';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const triNormal = ([a, b, c]) => cross(sub(b, a), sub(c, a));

/** Triangle lists in the file are 16-bit numbers, with 0 as their end. */
export const MAX_TRIANGLES = 0xfffe;
/** The triangles of a parsed collision without the broken ones: { verts, flags, count, index } (index: old number → new). */
export function sound(k) {
  const keep = []; for (let t = 0; t < k.count; t++) { const v = k.verts.subarray(t * 9, t * 9 + 9), tri = [[...v.subarray(0, 3)], [...v.subarray(3, 6)], [...v.subarray(6, 9)]]; if ((!k.valid || k.valid[t]) && len(triNormal(tri)) > 2e-4) keep.push(t); }
  const verts = new Float32Array(keep.length * 9), flags = new Uint16Array(keep.length), index = new Map(); keep.forEach((t, i) => { verts.set(k.verts.subarray(t * 9, t * 9 + 9), i * 9); flags[i] = k.flags[t]; index.set(t, i); });
  return { verts, flags, count: keep.length, index };
}
/** More triangles, [[a, b, c], …], all of one kind (or a flag for each). */
export function appendTriangles(k, tris, flag) {
  if (k.count + tris.length > MAX_TRIANGLES) throw new Error(`A collision holds ${MAX_TRIANGLES.toLocaleString('en')} triangles: this one has ${k.count.toLocaleString('en')}, and ${tris.length.toLocaleString('en')} more do not fit`);
  const verts = new Float32Array((k.count + tris.length) * 9), flags = new Uint16Array(k.count + tris.length); verts.set(k.verts); flags.set(k.flags); tris.forEach((t, i) => { verts.set(t.flat(), (k.count + i) * 9); flags[k.count + i] = Array.isArray(flag) ? flag[i] : flag; });
  return { verts, flags, count: k.count + tris.length };
}
export function deleteTriangles(k, tris) {
  const gone = new Set(tris), keep = []; for (let t = 0; t < k.count; t++) if (!gone.has(t)) keep.push(t);
  const verts = new Float32Array(keep.length * 9), flags = new Uint16Array(keep.length); keep.forEach((t, i) => { verts.set(k.verts.subarray(t * 9, t * 9 + 9), i * 9); flags[i] = k.flags[t]; }); return { verts, flags, count: keep.length };
}
/** Turns the solid side of triangles the other way. */
export function flipTriangles(k, tris) { const verts = k.verts.slice(); for (const t of tris) for (let a = 0; a < 3; a++) { const i = t * 9 + 3 + a, j = t * 9 + 6 + a; [verts[i], verts[j]] = [verts[j], verts[i]]; } return { ...k, verts }; }
/** The box around triangles. */
export function boxOf(tris) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (const t of tris) for (const p of t) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
  return buildCollisionShape('box', [min, [Math.max(min[0] + 1, max[0]), min[1], Math.max(min[2] + 1, max[2])]], { height: Math.max(1, max[1] - min[1]) });
}
// "No collision" for an object of the game: its code may count on the file being there, so the file
// stays, with one triangle too small to be touched.
export const nothing = () => ({ verts: new Float32Array([0, 0, 0, 0.5, 0, 0, 0, 0, 0.5]), flags: new Uint16Array(1), count: 1 });
export const isNothing = (k) => k.count <= 1 && [...k.verts].every((v) => Math.abs(v) <= 1);

// Fewer, larger triangles with the same outline (vertex clustering): corners closer than one grid
// cell merge into their average, and triangles that collapse or repeat are dropped. The grid grows
// until the result fits in `target` triangles.
export function simplify(tris, target) {
  if (tris.length <= target) return tris;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const tri of tris) for (const p of tri) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p[a]); max[a] = Math.max(max[a], p[a]); }
  const extent = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1);
  const cluster = (cell) => {
    // Cells per axis stay under 2^17 (cell >= extent / 4096), so one number identifies a cell.
    const id = (p) => (Math.floor((p[0] - min[0]) / cell) * 131072 + Math.floor((p[1] - min[1]) / cell)) * 131072 + Math.floor((p[2] - min[2]) / cell);
    const sums = new Map();
    for (const tri of tris) for (const p of tri) {
      const k = id(p), s = sums.get(k);
      if (s) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; } else sums.set(k, [p[0], p[1], p[2], 1]);
    }
    const at = (k) => { const s = sums.get(k); return [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; };
    const out = [], seen = new Set();
    for (const tri of tris) {
      const ks = tri.map(id);
      if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue;
      // Same corners in the same turning order is the same face; the opposite order is its back.
      const r = ks.indexOf(Math.min(...ks)), key = `${ks[r]}|${ks[(r + 1) % 3]}|${ks[(r + 2) % 3]}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const next = ks.map(at);
      if (len(triNormal(next)) >= 1e-3) out.push(next);
    }
    return out;
  };
  // Search the cell size between "nothing merges" and "the whole model is one cell".
  let lo = extent / 4096, hi = extent, best = null;
  for (let i = 0; i < 18; i++) {
    const cell = Math.sqrt(lo * hi), out = cluster(cell);
    if (out.length <= target) { best = out; hi = cell; } else lo = cell;
    if (best && hi / lo < 1.05) break;
  }
  return best && best.length ? best : boxOf(tris);
}

// ---- Shapes ---------------------------------------------------------------------------------
// Shapes drawn with clicks in the 3D view, turned into collision triangles. `points` are the clicks.
export const COLLISION_SHAPES = {
  triangle: { label: 'Triangle', points: 3, help: 'Three corners.' },
  rectangle: { label: 'Rectangle', points: 3, help: 'Two corners of one side, then a point for the width (works on slopes: ramps, floors).' },
  wall: { label: 'Wall', points: 2, help: 'Two points on the ground; it rises by the height.' },
  box: { label: 'Box', points: 2, help: 'Two opposite corners on the ground; it rises by the height.' },
  cylinder: { label: 'Cylinder', points: 2, help: 'Centre, then a point on the edge; it rises by the height.' },
  sphere: { label: 'Sphere', points: 2, help: 'Centre, then a point on the surface.' },
  polygon: { label: 'Polygon', points: Infinity, help: 'Any number of corners. Enter, or a click on the first point, closes it.' },
};

// Triangles of a shape. Open surfaces face the camera (`eye`), closed solids face outwards.
export function buildCollisionShape(kind, points, { height = 1000, segments = 16, eye = null } = {}) {
  const up = [0, height, 0];
  let tris = [], closed = false, center = null;
  const quad = (a, b, c, d) => { tris.push([a, b, c], [a, c, d]); };
  if (kind === 'triangle') {
    tris = [points.slice(0, 3)];
  } else if (kind === 'rectangle') {
    const [a, b, c] = points;
    const e = sub(b, a), el = dot(e, e);
    if (el < 1e-6) throw new Error('The first two corners are in the same place');
    const ac = sub(c, a);
    const d = sub(ac, scale(e, dot(ac, e) / el)); // part of the third click across the first side
    quad(a, b, add(b, d), add(a, d));
  } else if (kind === 'wall') {
    const [a, b] = points;
    quad(a, b, add(b, up), add(a, up));
  } else if (kind === 'box') {
    const [a, c] = points;
    const y0 = Math.min(a[1], c[1]), y1 = y0 + height;
    const [x0, x1] = [Math.min(a[0], c[0]), Math.max(a[0], c[0])], [z0, z1] = [Math.min(a[2], c[2]), Math.max(a[2], c[2])];
    if (x1 - x0 < 1e-3 || z1 - z0 < 1e-3) throw new Error('The box needs a width and a depth');
    const p = (x, y, z) => [x, y, z];
    const b = [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1)], t = b.map(([x, , z]) => p(x, y1, z));
    quad(b[0], b[1], b[2], b[3]);
    quad(t[0], t[1], t[2], t[3]);
    for (let i = 0; i < 4; i++) quad(b[i], b[(i + 1) % 4], t[(i + 1) % 4], t[i]);
    closed = true;
    center = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  } else if (kind === 'cylinder') {
    const [c, edge] = points;
    const r = Math.hypot(edge[0] - c[0], edge[2] - c[2]);
    if (r < 1e-3) throw new Error('The cylinder needs a radius');
    const n = Math.max(3, Math.round(segments));
    const ring = (y) => Array.from({ length: n }, (_, i) => [c[0] + Math.cos(i / n * Math.PI * 2) * r, y, c[2] + Math.sin(i / n * Math.PI * 2) * r]);
    const bottom = ring(c[1]), top = ring(c[1] + height), cb = c, ct = add(c, up);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      quad(bottom[i], bottom[j], top[j], top[i]);
      tris.push([cb, bottom[j], bottom[i]], [ct, top[i], top[j]]);
    }
    closed = true;
    center = add(c, scale(up, 0.5));
  } else if (kind === 'sphere') {
    const [c, edge] = points;
    const r = len(sub(edge, c));
    if (r < 1e-3) throw new Error('The sphere needs a radius');
    const lon = Math.max(4, Math.round(segments)), lat = Math.max(2, Math.round(segments / 2));
    const at = (i, j) => {
      const theta = (j / lat) * Math.PI, phi = (i / lon) * Math.PI * 2;
      return [c[0] + r * Math.sin(theta) * Math.cos(phi), c[1] + r * Math.cos(theta), c[2] + r * Math.sin(theta) * Math.sin(phi)];
    };
    for (let j = 0; j < lat; j++) for (let i = 0; i < lon; i++) {
      const a = at(i, j), b = at(i + 1, j), d = at(i, j + 1), e = at(i + 1, j + 1);
      if (j > 0) tris.push([a, b, e]);
      if (j < lat - 1) tris.push([a, e, d]);
    }
    closed = true;
    center = c;
  } else if (kind === 'polygon') {
    if (points.length < 3) throw new Error('A polygon needs at least three corners');
    // Newell normal of the outline, then triangulate it flattened on that plane.
    let normal = [0, 0, 0];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length];
      normal = add(normal, [(p[1] - q[1]) * (p[2] + q[2]), (p[2] - q[2]) * (p[0] + q[0]), (p[0] - q[0]) * (p[1] + q[1])]);
    });
    if (len(normal) < 1e-6) throw new Error('The polygon corners are all on one line');
    normal = scale(normal, 1 / len(normal));
    const helper = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = cross(helper, normal), v = cross(normal, u);
    const flat = points.map((p) => new Vector2(dot(p, u), dot(p, v)));
    const faces = ShapeUtils.triangulateShape(flat, []);
    if (!faces.length) throw new Error('This polygon could not be split into triangles');
    tris = faces.map(([a, b, c]) => [points[a], points[b], points[c]]);
  } else throw new Error(`Unknown shape ${kind}`);

  // Drop degenerate triangles (zero radius rows, repeated clicks), then orient every face.
  tris = tris.filter((t) => len(triNormal(t)) > 1e-4);
  if (!tris.length) throw new Error('The points must not all be in the same place or on one line');
  const centroid = (t) => scale(add(add(t[0], t[1]), t[2]), 1 / 3);
  return tris.map((t) => {
    const n = triNormal(t);
    const toward = closed ? sub(centroid(t), center) : eye ? sub(eye, centroid(t)) : [0, 1, 0];
    return dot(n, toward) < 0 ? [t[0], t[2], t[1]] : t;
  });
}

// The pieces of a set of triangles: those joined by a corner (within `snap` units) are one piece.
// Each piece: { tris, centre: [x, y, z], normal: [x, y, z] (the sum of its faces' normals, by area) },
// the largest first.
export function collisionPieces(kcl, tris, snap = 1) {
  const parent = new Map(), owner = new Map();
  const find = (a) => { while (parent.get(a) !== a) { parent.set(a, parent.get(parent.get(a))); a = parent.get(a); } return a; };
  const v = kcl.verts;
  for (const t of tris) {
    parent.set(t, t);
    for (let k = 0; k < 3; k++) {
      const key = `${Math.round(v[t * 9 + k * 3] / snap)},${Math.round(v[t * 9 + k * 3 + 1] / snap)},${Math.round(v[t * 9 + k * 3 + 2] / snap)}`;
      const other = owner.get(key);
      if (other === undefined) owner.set(key, t);
      else { const a = find(t), b = find(other); if (a !== b) parent.set(a, b); }
    }
  }
  const pieces = new Map();
  for (const t of tris) {
    const root = find(t);
    let piece = pieces.get(root);
    if (!piece) pieces.set(root, piece = { tris: [], centre: [0, 0, 0], normal: [0, 0, 0] });
    piece.tris.push(t);
    const a = [v[t * 9], v[t * 9 + 1], v[t * 9 + 2]];
    const u = [v[t * 9 + 3] - a[0], v[t * 9 + 4] - a[1], v[t * 9 + 5] - a[2]], w = [v[t * 9 + 6] - a[0], v[t * 9 + 7] - a[1], v[t * 9 + 8] - a[2]];
    piece.normal[0] += u[1] * w[2] - u[2] * w[1];
    piece.normal[1] += u[2] * w[0] - u[0] * w[2];
    piece.normal[2] += u[0] * w[1] - u[1] * w[0];
    for (let c = 0; c < 3; c++) piece.centre[c] += (v[t * 9 + c] + v[t * 9 + 3 + c] + v[t * 9 + 6 + c]) / 3;
  }
  const out = [...pieces.values()];
  for (const piece of out) piece.centre = piece.centre.map((x) => x / piece.tris.length);
  return out.sort((a, b) => b.tris.length - a.tris.length);
}

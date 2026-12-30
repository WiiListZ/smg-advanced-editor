// Line drawings of the invisible things of a level: areas, gravity fields and cameras.
// Points are in the space of the object before its own scale is applied to the size.
import { holeReach } from '../core/black-hole.js';
const TAU = Math.PI * 2;
class Lines {
  constructor() { this.p = []; }
  line(a, b) { this.p.push(...a, ...b); return this; }
  poly(points, closed = true) { for (let i = closed ? 0 : 1; i < points.length; i++) this.line(points[(i + points.length - 1) % points.length], points[i]); return this; }
  box(x, y0, y1, z) { const c = (y) => [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]], a = c(y0), b = c(y1); this.poly(a).poly(b); for (let i = 0; i < 4; i++) this.line(a[i], b[i]); return this; }
  ring(r, at = (c, s) => [c * r, 0, s * r], n = 48, from = 0, to = TAU) { const pts = Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n; return at(Math.cos(a), Math.sin(a)); }); return this.poly(pts, false); }
  arrow(a, b, size) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, u = d.map((x) => x / l), s = Math.abs(u[1]) < 0.9 ? [u[2], 0, -u[0]] : [1, 0, 0], h = size || l * 0.25; this.line(a, b); for (const k of [1, -1]) this.line(b, b.map((x, i) => x - u[i] * h + s[i] * h * 0.5 * k)); return this; }
}
const CENTRE = new Set(['CubeCameraBox', 'BindEndCube', 'BloomCube', 'SimpleBloomCube', 'ScreenBlurCube', 'DepthOfFieldCube', 'BigBubbleCameraBox', 'OnimasuCube', 'CollisionArea']);
export const AREA_SHAPES = [['Box standing on its position', 'cube'], ['Box around its position', 'centre'], ['Sphere', 'sphere'], ['Cylinder', 'cylinder'], ['Half sphere', 'bowl']];
export function areaShape(row) {
  if (row.AreaShapeNo !== undefined) return AREA_SHAPES[row.AreaShapeNo]?.[1] || 'cube';
  if (CENTRE.has(row.name)) return 'centre';
  return /Sphere$/.test(row.name) || row.name === 'BgmProhibitArea' ? 'sphere' : /Cylinder$/.test(row.name) ? 'cylinder' : /Bowl$/.test(row.name) ? 'bowl' : 'cube';
}
export function areaLines(row) {
  const L = new Lines(), sx = Math.abs(row.scale_x) * 500, sy = Math.abs(row.scale_y) * 500, sz = Math.abs(row.scale_z) * 500;
  switch (areaShape(row)) {
    case 'sphere': L.ring(sx).ring(sx, (c, s) => [c * sx, s * sx, 0]).ring(sx, (c, s) => [0, c * sx, s * sx]); break;
    case 'cylinder': { const h = sy * 2; L.ring(sx).ring(sx, (c, s) => [c * sx, h, s * sx]); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; L.line([Math.cos(a) * sx, 0, Math.sin(a) * sx], [Math.cos(a) * sx, h, Math.sin(a) * sx]); } break; }
    case 'bowl': L.ring(sx).ring(sx, (c, s) => [c * sx, -s * sx, 0], 24, 0, Math.PI).ring(sx, (c, s) => [0, -s * sx, c * sx], 24, 0, Math.PI); break;
    case 'centre': L.box(sx, -sy, sy, sz); break;
    default: L.box(sx, 0, sy * 2, sz);
  }
  return L.p;
}

/** Shape kind and unrotated scale [sx, sy, sz] for filling a highlighted area, camera area, or gravity volume. */
export function volumeSpec(kind, row) {
  const nz = (v) => Math.max(1e-3, Math.abs(v || 0));
  const sx = nz((row.scale_x ?? 1) * 500), sy = nz((row.scale_y ?? 1) * 500), sz = nz((row.scale_z ?? 1) * 500);
  if (kind === 'area' || kind === 'camarea') {
    const shape = areaShape(row);
    if (shape === 'sphere' || shape === 'bowl') return { shape, scale: [sx, sx, sx] };
    if (shape === 'cylinder') return { shape, scale: [sx, sy, sx] };
    return { shape, scale: [sx, sy, sz] };
  }
  if (kind === 'gravity') {
    const name = row.name || '', range = row.Range;
    if (/InBox$|^ZeroGravityBox/.test(name)) return { shape: 'cube', scale: [sx, sy, sz] };
    if (/InCylinder$|^ZeroGravityCylinder|Barrel/.test(name)) return { shape: 'cylinder', scale: [sx, sy * 0.5, sx] };
    if (/Cube/.test(name)) return { shape: 'centre', scale: [sx, sy, sz] };
    if (/Cone/.test(name)) { const r = Math.max(sx, sz); return { shape: 'cone', scale: [r, sy, r] }; }
    if (/Plane|Disk|Segment|Wire/.test(name)) return null;
    const r = nz(range > 0 ? range + Math.abs(row.scale_x ?? 1) * 500 : (row.scale_x ?? 1) * 500);
    return { shape: 'sphere', scale: [r, r, r] };
  }
  return null;
}

/** Where a black hole swallows what comes in, with arrows that point at its middle. */
export function holeLines(row) {
  const L = new Lines(), { radius: r, half } = holeReach(row);
  if (half) L.box(half[0], -half[1], half[1], half[2]); else L.ring(r).ring(r, (c, s) => [c * r, s * r, 0]).ring(r, (c, s) => [0, c * r, s * r]);
  for (let a = 0; a < 3; a++) for (const k of [1, -1]) { const from = half ? half[a] : r, long = Math.min(from * 0.35, 1500), p = [0, 0, 0], q = [0, 0, 0]; p[a] = k * from; q[a] = k * (from - long); L.arrow(p, q, long * 0.3); }
  return L.p;
}

/** Is a point (in the area's own space, unscaled) inside it? */
export function insideArea(row, p) {
  const x = p.x / (Math.abs(row.scale_x) * 500 || 1), y = p.y / (Math.abs(row.scale_y) * 500 || 1), z = p.z / (Math.abs(row.scale_z) * 500 || 1), box = Math.abs(x) <= 1 && Math.abs(z) <= 1;
  switch (areaShape(row)) {
    case 'sphere': return p.length() <= Math.abs(row.scale_x) * 500;
    case 'cylinder': return y >= 0 && y <= 2 && Math.hypot(p.x, p.z) <= Math.abs(row.scale_x) * 500;
    case 'bowl': return p.y <= 0 && p.length() <= Math.abs(row.scale_x) * 500;
    case 'centre': return box && Math.abs(y) <= 1;
    default: return box && y >= 0 && y <= 2;
  }
}

// What each field of a gravity means is in data/gravity.js; here only its reach is drawn. Arrows
// point where things fall; an inverted field has them the other way round. `arrows` false leaves them out.
export function gravityLines(row, pathPoints = null, arrows = true) {
  const L = new Lines(), s = [row.scale_x, row.scale_y, row.scale_z].map(Math.abs), max = Math.max(...s), range = row.Range, arg = (i) => row[`Obj_arg${i}`] ?? -1, inv = row.Inverse > 0;
  const go = (a, b, h) => (!arrows ? L : inv ? L.arrow(b, a, h) : L.arrow(a, b, h));
  const name = row.name;
  if (/InBox$|^ZeroGravityBox/.test(name)) {
    const x = s[0] * 500, h = s[1] * 1000, z = s[2] * 500; L.box(x, 0, h, z);
    if (!/^Zero/.test(name)) for (const u of [-0.5, 0, 0.5]) for (const w of [-0.5, 0, 0.5]) go([u * x, Math.min(h * 0.6, 900), w * z], [u * x, 0, w * z], 60);
  } else if (/InCylinder$|^ZeroGravityCylinder|Barrel/.test(name)) {
    const r = s[0] * 500, h = s[1] * 500; L.ring(r).ring(r, (c, q) => [c * r, h, q * r]);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), q = Math.sin(a); L.line([c * r, 0, q * r], [c * r, h, q * r]); if (/Barrel/.test(name)) go([c * r * 0.6, h / 2, q * r * 0.6], [c * r, h / 2, q * r], 60); else if (!/^Zero/.test(name)) go([c * r * 0.5, Math.min(h * 0.6, 900), q * r * 0.5], [c * r * 0.5, 0, q * r * 0.5], 60); }
  } else if (/Plane/.test(name)) {
    const e = 1500; L.poly([[-e, 0, -e], [e, 0, -e], [e, 0, e], [-e, 0, e]]); for (const u of [-0.5, 0.5]) for (const w of [-0.5, 0.5]) go([u * e, 700, w * e], [u * e, 0, w * e], 100);
  } else if (/DiskTorus/.test(name)) {
    const r = max * 500, k = Math.max(0, r - Math.max(0, arg(2))); L.ring(r); if (k > 1) L.ring(k); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = Math.cos(a), q = Math.sin(a), m = (r + k) / 2; go([c * m, 500, q * m], [c * m, 0, q * m], 70); if (arg(0) !== 0) go([c * m, -500, q * m], [c * m, 0, q * m], 70); }
  } else if (/Disk/.test(name)) {
    const r = max * 500, half = arg(2) > 0 ? arg(2) * Math.PI / 360 : Math.PI, at = (R) => (c, q) => [q * R, 0, c * R];
    L.ring(r, at(r), 48, -half, half); if (half < Math.PI) for (const a of [-half, half]) L.line([0, 0, 0], [Math.sin(a) * r, 0, Math.cos(a) * r]);
    for (let i = 0; i < 6; i++) { const a = half < Math.PI ? -half + (i + 0.5) / 6 * half * 2 : i / 6 * TAU, m = r * 0.6, x = Math.sin(a) * m, z = Math.cos(a) * m; go([x, 500, z], [x, 0, z], 70); if (arg(0) !== 0) go([x, -500, z], [x, 0, z], 70); }
  } else if (/Cone/.test(name)) {
    const r = Math.max(s[0], s[2]) * 500, h = s[1] * 500; L.ring(r); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = Math.cos(a), q = Math.sin(a); L.line([c * r, 0, q * r], [0, h, 0]); if (i % 2) go([c * (r * 0.5 + 400), h * 0.5 + 200, q * (r * 0.5 + 400)], [c * r * 0.5, h * 0.5, q * r * 0.5], 70); }
  } else if (/Segment/.test(name)) {
    const h = s[1] * 1000, r = range > 0 ? range : 700; L.line([0, 0, 0], [0, h, 0]);
    for (const y of [0, h]) L.ring(r, (c, q) => [c * r, y, q * r]); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU, c = Math.cos(a), q = Math.sin(a), k = Math.min(r, 700); L.line([c * r, 0, q * r], [c * r, h, q * r]); go([c * k, h / 2, q * k], [c * k * 0.3, h / 2, q * k * 0.3], 60); }
  } else if (/Cube/.test(name)) {
    const x = s[0] * 500, y = s[1] * 500, z = s[2] * 500; L.box(x, -y, y, z);
    // Which faces attract: two bits per axis (1 the positive side, 2 the negative one).
    [[0, x], [1, y], [2, z]].forEach(([axis, half]) => { const bits = arg(axis) < 0 ? 3 : arg(axis); for (const [bit, sign] of [[1, 1], [2, -1]]) if (bits & bit) { const a = [0, 0, 0], b = [0, 0, 0]; a[axis] = sign * (half + 600); b[axis] = sign * half; go(a, b, 90); } });
  } else if (/Wire/.test(name)) {
    if (pathPoints) for (let i = 1; i < pathPoints.length; i++) L.line(pathPoints[i - 1], pathPoints[i]);
    // Pairs of arrows towards the wire, one on each side, at a few places along it.
    if (pathPoints?.length > 1) for (const at of [0.125, 0.375, 0.625, 0.875]) {
      const i = Math.min(pathPoints.length - 2, Math.floor(at * (pathPoints.length - 1))), p = pathPoints[i], q = pathPoints[i + 1], d = [0, 1, 2].map((k) => q[k] - p[k]), l = Math.hypot(...d) || 1, u = d.map((v) => v / l), side = Math.abs(u[1]) < 0.9 ? [u[2], 0, -u[0]] : [1, 0, 0], n = Math.hypot(...side) || 1, far = Math.min(range > 0 ? range : 700, 700);
      for (const k of [1, -1]) go(p.map((v, a) => v + side[a] / n * k * far), p.map((v, a) => v + side[a] / n * k * far * 0.25), 70);
    }
  } else {
    const r = range > 0 ? range + s[0] * 500 : s[0] * 500; L.ring(s[0] * 500); if (range > 0) L.ring(r).ring(r, (c, q) => [c * r, q * r, 0]).ring(r, (c, q) => [0, c * r, q * r]); else L.ring(r, (c, q) => [c * r, q * r, 0]).ring(r, (c, q) => [0, c * r, q * r]);
    for (const d of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const o = Math.max(r * 0.9, 300); go(d.map((x) => x * o), d.map((x) => x * o * 0.55), o * 0.1); }
  }
  return L.p;
}

/** Points along a path row, from its point table: straight or curved (each point has two handles). */
export function pathCurve(row, points, steps = 16) {
  const ordered = points.some((p) => typeof p.id === 'number') ? [...points].sort((a, b) => (a.id ?? 0) - (b.id ?? 0)) : points;
  const P = ordered.map((p) => [[p.pnt0_x, p.pnt0_y, p.pnt0_z], [p.pnt1_x, p.pnt1_y, p.pnt1_z], [p.pnt2_x, p.pnt2_y, p.pnt2_z]]), out = [];
  if (!P.length) return out;
  const closed = row.closed === 'CLOSE', n = closed ? P.length : P.length - 1, linear = /linear/i.test(row.type);
  out.push(P[0][0]);
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    const straight = linear || (dist(a[0], a[2]) < 1 && dist(b[0], b[1]) < 1);
    for (let k = straight ? steps : 1; k <= steps; k++) { const t = k / steps, u = 1 - t; out.push(straight ? b[0] : [0, 1, 2].map((c) => u * u * u * a[0][c] + 3 * u * u * t * a[2][c] + 3 * u * t * t * b[1][c] + t * t * t * b[0][c])); }
  }
  return out;
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const curveLength = (pts) => pts.reduce((n, p, i) => (i ? n + dist(p, pts[i - 1]) : 0), 0);

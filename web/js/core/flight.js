// Launch stars and sling stars: how the game flies Mario along their path, and a path made from a flight.
// With two points the path is not a curve: Mario is thrown in an arc from the star, as high as the first
// point, down to the second. From three points on he follows the curve, at the same speed all the way.
import { pathCurve } from '../editor/shapes.js';

const LAUNCHER = /^(Super)?SpinDriver(Green|Pink|Empty)?$/;
/** Throws Mario along a path when he spins. */
export const isLauncher = (name) => LAUNCHER.test(name || '');
export const isSling = (name) => /^SpinDriver/.test(name || '');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = len(a); return l > 1e-6 ? mul(a, 1 / l) : [0, 0, 0]; }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const kill = (v, axis) => sub(v, mul(axis, dot(v, axis)));
const orderPoints = (points) => (points.some((p) => typeof p.id === 'number') ? [...points].sort((a, b) => (a.id ?? 0) - (b.id ?? 0)) : points);

// Exact MR::calcParabolicFunctionParam: finds (a, b) for y(t) = t * (b + a * t) with peak `max` and y(1) = `end`.
function parabolicParam(max, end) {
  const discrim = max * (max - end);
  if (discrim <= 0) return [-max, end + max];
  if (Math.abs(end) < 1e-4) return [-4 * max, 4 * max];
  const root = Math.sqrt(discrim), t1 = (max + root) / end, t2 = (max - root) / end;
  const t = t1 >= 0 && t1 <= 1 ? t1 : t2 >= 0 && t2 <= 1 ? t2 : 1;
  const a = -max / (t * t);
  return [a, -2 * t * a];
}

/** Frames from the launch to the landing. */
export const flightFrames = (row) => (row.Obj_arg0 > 0 ? row.Obj_arg0 : 300);
/** The flight of a star at `from` along these points: { at(0…1), length, arc, offset }, or null without a path. */
export function flightOf(from, path, points) {
  if (!points?.length) return null;
  const ordered = orderPoints(points), P = ordered.map((p) => [p.pnt0_x, p.pnt0_y, p.pnt0_z]);
  if (P.length <= 2) {
    // ParabolicPath: up is the way from the end to the first point; along it he rises to the height of that point.
    const end = P.at(-1), up = unit(sub(P[0], end)), high = dot(up, sub(P[0], from)), drop = dot(up, sub(end, from)), over = sub(sub(end, from), mul(up, drop)), far = len(over), ahead = unit(over);
    const [a, b] = parabolicParam(high, drop);
    return line((t) => add(add(from, up, t * (b + a * t)), ahead, far * t), true, 0);
  }
  const curve = pathCurve(path, ordered, 32), run = [0]; for (let i = 1; i < curve.length; i++) run.push(run[i - 1] + len(sub(curve[i], curve[i - 1])));
  const all = run.at(-1) || 1, off = sub(from, curve[0]);
  // A path that does not begin at the star is reached little by little, in the first half of the flight.
  return line((t) => { const want = Math.min(1, Math.max(0, t)) * all; let i = 1; while (i < run.length - 1 && run[i] < want) i++; const k = (want - run[i - 1]) / Math.max(1e-6, run[i] - run[i - 1]), left = 1 - Math.min(1, t * 2); return add(mix(curve[i - 1], curve[i], Math.min(1, Math.max(0, k))), off, 1 - Math.sin((1 - left) * Math.PI / 2)); }, false, len(off));
}
function line(at, arc, offset) { let length = 0, was = at(0); for (let i = 1; i <= 64; i++) { const p = at(i / 64); length += len(sub(p, was)); was = p; } return { at, length, arc, offset }; }

/** Exact orientation of a Launch Star or Sling Star in the game (SpinDriverShootPath::calcInitPose + MR::makeMtxUpFrontPos):
 *  local +Y points along the initial launch direction, +Z faces the landing (rotated by Obj_arg5 degrees), +X = Y × Z.
 *  Returns { x, y, z } unit basis vectors in the same space as `from` and `points`, or null without a usable path. */
export function launcherPose(from, path, points, landRot = 0, { z = [0, 0, 1], x = [1, 0, 0] } = {}) {
  const f = flightOf(from, path, points);
  if (!f) return null;
  const pos0 = f.at(0), pos1 = f.at(1), dir = sub(f.at(0.01), pos0);
  if (len(dir) <= 1e-6) return null;
  const up = unit(dir);
  let front = kill(sub(pos1, pos0), up);
  if (len(front) <= 1e-4) {
    // MR::makeAxisVerticalZX fallback when launch is collinear with start→end.
    front = kill(z, up);
    if (len(front) <= 1e-4) front = kill(x, up);
  }
  front = unit(front);
  if (len(front) <= 1e-6) return null;
  if (landRot) {
    const rad = landRot * Math.PI / 180;
    front = unit(add(mul(front, Math.cos(rad)), cross(up, front), Math.sin(rad)));
  }
  const axisX = unit(cross(up, front));
  if (len(axisX) <= 1e-6) return null;
  const axisZ = cross(axisX, up);
  return { x: axisX, y: up, z: axisZ };
}

/** How long the game's own stars take for a way this long, in frames. */
export function usualFrames(name, length) { const sling = isSling(name), n = length / (sling ? 45 : 120); return Math.round(Math.min(sling ? 300 : 600, Math.max(sling ? 60 : 120, n)) / 10) * 10; }

// ---- A path from a flight -------------------------------------------------------------------------------
/** Points at equal distances along a line. */
export function resample(line, step) {
  const out = [line[0]]; let left = step;
  for (let i = 1; i < line.length; i++) { let a = line[i - 1]; const b = line[i]; let d = len(sub(b, a)); while (d >= left && d > 1e-6) { a = mix(a, b, left / d); out.push(a); d -= left; left = step; } left -= d; }
  const end = line.at(-1); if (len(sub(out.at(-1), end)) > step * 0.35 || out.length < 2) out.push(end); else out[out.length - 1] = end; return out;
}
/** Takes the trembling of a hand out of a line; its ends stay where they are. */
export function smooth(line, times) { let l = line; for (let n = 0; n < times; n++) l = l.map((p, i) => (i && i < l.length - 1 ? mix(p, mix(l[i - 1], l[i + 1], 0.5), 0.5) : p)); return l; }

// Schneider's way of fitting cubic curves: the best one for all points, and where it is too far from
// them two, joined without a corner.
const B = (t) => { const u = 1 - t; return [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; }, on = (c, t) => { const b = B(t); return [0, 1, 2].map((k) => b[0] * c[0][k] + b[1] * c[1][k] + b[2] * c[2][k] + b[3] * c[3][k]); };
function best(d, u, t1, t2) {
  const p0 = d[0], p3 = d.at(-1), far = len(sub(p3, p0)); let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
  d.forEach((p, i) => { const b = B(u[i]), a1 = mul(t1, b[1]), a2 = mul(t2, b[2]), r = sub(p, add(mul(p0, b[0] + b[1]), p3, b[2] + b[3])); c00 += dot(a1, a1); c01 += dot(a1, a2); c11 += dot(a2, a2); x0 += dot(a1, r); x1 += dot(a2, r); });
  const det = c00 * c11 - c01 * c01; let l = Math.abs(det) > 1e-9 ? (x0 * c11 - x1 * c01) / det : 0, r = Math.abs(det) > 1e-9 ? (c00 * x1 - c01 * x0) / det : 0;
  const most = u.length > 2 ? d.reduce((n, p, i) => (i ? n + len(sub(p, d[i - 1])) : 0), 0) : far; if (l < far * 1e-3 || r < far * 1e-3 || l > most || r > most) l = r = far / 3;
  return [p0, add(p0, t1, l), add(p3, t2, r), p3];
}
function fit(d, t1, t2, close, out) {
  if (d.length === 2) { const l = len(sub(d[1], d[0])) / 3; out.push([d[0], add(d[0], t1, l), add(d[1], t2, l), d[1]]); return; }
  let u = [0]; for (let i = 1; i < d.length; i++) u.push(u[i - 1] + len(sub(d[i], d[i - 1]))); const all = u.at(-1) || 1; u = u.map((x) => x / all);
  let c, worst = 0, at = 0; const measure = () => { worst = 0; at = d.length >> 1; for (let i = 1; i < d.length - 1; i++) { const e = len(sub(on(c, u[i]), d[i])); if (e > worst) { worst = e; at = i; } } };
  c = best(d, u, t1, t2); measure();
  for (let n = 0; n < 12 && worst > close && worst < close * 12; n++) {
    u = u.map((t, i) => { const p = sub(on(c, t), d[i]), v = 1 - t, q1 = [0, 1, 2].map((k) => 3 * (v * v * (c[1][k] - c[0][k]) + 2 * v * t * (c[2][k] - c[1][k]) + t * t * (c[3][k] - c[2][k]))), q2 = [0, 1, 2].map((k) => 6 * (v * (c[2][k] - 2 * c[1][k] + c[0][k]) + t * (c[3][k] - 2 * c[2][k] + c[1][k]))), below = dot(q1, q1) + dot(p, q2); return Math.abs(below) < 1e-9 ? t : Math.min(1, Math.max(0, t - dot(p, q1) / below)); });
    c = best(d, u, t1, t2); measure();
  }
  if (worst <= close || d.length < 5) { out.push(c); return; }
  at = Math.min(d.length - 3, Math.max(2, at)); const mid = unit(sub(d[Math.max(0, at - 2)], d[Math.min(d.length - 1, at + 2)]));
  fit(d.slice(0, at + 1), t1, mid, close, out); fit(d.slice(at), mul(mid, -1), t2, close, out);
}
const halves = ([a, b, c, d]) => { const ab = mix(a, b, 0.5), bc = mix(b, c, 0.5), cd = mix(c, d, 0.5), x = mix(ab, bc, 0.5), y = mix(bc, cd, 0.5), m = mix(x, y, 0.5); return [[a, ab, x, m], [m, y, cd, d]]; };
/** The points of a path that goes the way of a flight, with as few of them as it takes: values for a point table.
 *  Never fewer than three, or the game would throw Mario in an arc. */
export function pathFromFlight(flown, { close = 0 } = {}) {
  let length = 0; for (let i = 1; i < flown.length; i++) length += len(sub(flown[i], flown[i - 1])); if (length < 1) return null;
  const step = Math.min(200, Math.max(20, length / 160)), d = smooth(resample(flown, step), 12), near = close || Math.min(260, Math.max(40, length * 0.008)), k = Math.min(4, d.length - 1), curves = [];
  fit(d, unit(sub(d[k], d[0])), unit(sub(d[d.length - 1 - k], d.at(-1))), near, curves);
  const list = curves.length === 1 ? halves(curves[0]) : curves, points = list.map((c, i) => [i ? list[i - 1][2] : c[0], c[0], c[1]]); points.push([list.at(-1)[2], list.at(-1)[3], list.at(-1)[3]]);
  return points.map(([before, p, after]) => Object.fromEntries([p, before, after].flatMap((q, n) => ['x', 'y', 'z'].map((a, i) => [`pnt${n}_${a}`, Math.round(q[i] * 100) / 100]))));
}

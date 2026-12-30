// What a camera of the game looks at when Mario stands somewhere: the same maths the game does for
// the types used most, so that a camera can be looked through without starting the game.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), vec = (r, n) => V(r[`${n}.X`] || 0, r[`${n}.Y`] || 0, r[`${n}.Z`] || 0);
const polar = (length, x, y) => V(length * Math.cos(x) * Math.sin(y), length * Math.sin(x), length * Math.cos(x) * Math.cos(y));
const turn = (v, m) => v.transformDirection(m), unit = (v) => (v.lengthSq() > 1e-9 ? v.normalize() : v);

/** The "up" of a camera rolled by an angle, the way the game turns its picture; and the other way round. */
export function rolledUp(look, up, roll) { const side = V().crossVectors(look, up).normalize(), flat = V().crossVectors(side, look).normalize(); return flat.applyAxisAngle(look, -roll); }
export function rollOf(look, up, rolled) { const flat = rolledUp(look, up, 0), side = V().crossVectors(look, flat); return -Math.atan2(rolled.dot(side), rolled.dot(flat)); }

const Y_AXIS = new THREE.Vector3(0, 1, 0), DEG_TO_RAD = Math.PI / 180;
const tidyNum = (n, k = 100) => Math.round(n * k) / k;
/** Eight numbers of a .canm keyframe [px,py,pz,tx,ty,tz,roll,fov] as a camera view { eye, target, up, fov }. */
export function viewOf(p) {
  const eye = V(p[0], p[1], p[2]), target = V(p[3], p[4], p[5]);
  if (eye.distanceTo(target) < 1) target.z += 1;
  const look = target.clone().sub(eye).normalize(), up = Math.abs(look.y) > 0.9999 ? V(0, 0, 1) : Y_AXIS;
  return { eye, target, up: rolledUp(look, up, p[6] * DEG_TO_RAD), fov: p[7] };
}
/** A camera view { eye, target, up, fov } packed back into eight .canm keyframe numbers. */
export function poseOf(v) {
  const look = v.target.clone().sub(v.eye).normalize(), up = Math.abs(look.y) > 0.9999 ? V(0, 0, 1) : Y_AXIS, roll = rollOf(look, up, v.up) / DEG_TO_RAD;
  return [...v.eye.toArray().map((n) => tidyNum(n)), ...v.target.toArray().map((n) => tidyNum(n)), Math.abs(roll) < 0.05 ? 0 : tidyNum(roll), tidyNum(v.fov)];
}
/** Transforms a .canm keyframe pose from actor-local space to 3D world space using an anchor matrix (or leaves it as-is when m is null). */
export function localToWorldView(p, m) {
  const v = viewOf(p);
  if (!m) return v;
  return { eye: v.eye.clone().applyMatrix4(m), target: v.target.clone().applyMatrix4(m), up: v.up.clone().transformDirection(m).normalize(), fov: v.fov };
}
/** Transforms a 3D world-space camera view back into actor-local .canm keyframe numbers (or world space when inv is null). */
export function worldToLocalPose(v, inv) {
  if (!inv) return poseOf(v);
  return poseOf({ eye: v.eye.clone().applyMatrix4(inv), target: v.target.clone().applyMatrix4(inv), up: v.up.clone().transformDirection(inv).normalize(), fov: v.fov });
}

/** Fields each type really uses, with what they mean there: { field: [label, explanation] }. */
const PITCH = ['Height angle', 'Degrees above Mario. 0 is level, 90 straight down.'], SIDE = ['Side angle', 'Degrees around Mario.'], DIST = ['Distance', 'Units between the camera and Mario.'], PLACE = ['Place', 'Where the camera stands.'], AXIS = ['Axis', 'Direction of the axis. 0, 1, 0 is straight up.'];
export const CAMERA_USES = {
  CAM_TYPE_XZ_PARA: { angleA: SIDE, angleB: PITCH, dist: DIST }, CAM_TYPE_OBJ_PARALLEL: { angleA: PITCH, angleB: ['Side angle', 'Degrees around the object.'], dist: DIST }, CAM_TYPE_MTXREG_PARALLEL: { angleA: PITCH, angleB: SIDE, dist: DIST, string: ['Object', 'Name of the thing it is tied to.'] },
  CAM_TYPE_FOLLOW: { 'axis.X': ['Farthest', 'Longest distance from Mario.'], 'axis.Y': ['Nearest', 'Shortest distance from Mario.'], angleA: ['Lowest angle', 'Degrees above Mario it never goes below.'], angleB: ['Angle range', 'Degrees it may rise above the lowest angle.'], dist: ['Turning speed', 'How fast it goes round behind Mario.'], num1: ['Keeps off walls', '1: looks for walls behind it.'] },
  CAM_TYPE_TOWER: { wpoint: ['Centre of the tower', 'A point of the axis it turns around.'], axis: AXIS, angleB: PITCH, dist: DIST, angleA: ['Freedom', 'How far Mario can go before it turns. 0: a lot, 1: none.'] },
  CAM_TYPE_POINT_FIX: { wpoint: ['Looks at', 'The point it always looks at.'], 'axis.X': PITCH, 'axis.Y': SIDE, dist: ['Distance', 'Units from that point.'], up: ['Up', 'What is up in the picture.'] }, CAM_TYPE_EYEPOS_FIX: { wpoint: PLACE, num1: ['Up is', '0: up in the zone. 1: turns with it. 2: up for Mario.'] }, CAM_TYPE_EYEPOS_FIX_THERE: {},
  CAM_TYPE_WONDER_PLANET: { 'axis.X': ['Nearest', 'Shortest distance from Mario.'], 'axis.Y': ['Farthest', 'Longest distance from Mario.'], angleA: ['Lowest angle', 'Degrees above Mario it never goes below.'] }, CAM_TYPE_TRUNDLE: { wpoint: ['Point of the axis', ''], axis: AXIS, angleA: PITCH, angleB: SIDE, dist: DIST }, CAM_TYPE_CUBE_PLANET: { angleA: PITCH, angleB: SIDE, dist: DIST },
  CAM_TYPE_2D_SLIDE: { wpoint: ['Point of the line', 'A point of the line it slides along.'], axis: ['Slides along', 'Direction of the line.'], up: ['Up', 'What is up in the picture.'], angleA: ['Slope', 'Degrees.'], dist: ['Distance', 'Units from the line.'] }, CAM_TYPE_SLIDER: { axis: ['Slides along', ''], wpoint: ['Point of the line', ''], dist: DIST },
  CAM_TYPE_CHARMED_FIX: { axis: ['Turns around', 'The point it keeps behind Mario\'s back or in front of him.'], up: ['Up', ''], wpoint: ['Offset', 'Where it stands, seen from Mario: side, up, front.'] }, CAM_TYPE_SPIRAL_DEMO: { 'wpoint.X': ['Side angle at the start', 'Degrees around what it looks at. 0 is in front of it.'], 'axis.X': ['Side angle at the end', 'More than 360 goes all the way round.'], 'wpoint.Y': ['Height at the start', 'Units above what it looks at.'], 'axis.Y': ['Height at the end', ''], 'wpoint.Z': ['Distance at the start', 'Units to the side of what it looks at.'], 'axis.Z': ['Distance at the end', ''], num2: ['Speed', '0: always the same. 1: starts and stops slowly.'] },
  CAM_TYPE_RAIL_FOLLOW: { num1: ['Path', 'Number of the camera path.'], dist: DIST, wpoint: ['Settings', ''] }, CAM_TYPE_RAIL_WATCH: { num1: ['Path', 'Number of the camera path.'], angleA: ['Setting 1', ''], 'axis.X': ['Setting 2', ''], dist: DIST }, CAM_TYPE_RAIL_DEMO: { num1: ['Path', 'Number of the camera path.'], dist: ['Speed', ''] },
};
export const ANGLES = (type, field) => /^angle[AB]$/.test(field) ? type !== 'CAM_TYPE_TOWER' || field === 'angleB' : type === 'CAM_TYPE_POINT_FIX' ? /^axis\.[XY]$/.test(field) : type === 'CAM_TYPE_SPIRAL_DEMO' && /^(axis|wpoint)\.X$/.test(field);
/** The spiral keeps the frame it stops at and the one it starts at in one number. */
export const spiralTime = (row) => ({ start: row.num1 & 0xffff, end: (row.num1 >>> 16) & 0xffff }), spiralNumber = (start, end) => ((Math.max(0, Math.min(0x7fff, end)) << 16) | Math.max(0, Math.min(0x7fff, start)));
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
/**
 * The camera of a row with Mario at `mario` (world units). zone: matrix of the zone. time: frames since it was
 * switched on, for the types that move by themselves (none: where they end). before: the camera until then.
 * Null when the type depends on things only the game knows.
 */
export function cameraPose(row, { zone, mario, up, front, time = Infinity, before = null }) {
  const type = row.camtype, dist = Math.max(100, row.dist || 1200), a = row.angleA || 0, b = row.angleB || 0;
  const side = V().crossVectors(up, front).normalize(), watch = mario.clone().add(turn(vec(row, 'woffset').normalize(), zone).multiplyScalar(vec(row, 'woffset').length())).addScaledVector(up, row.loffsetv || 0).addScaledVector(front, row.loffset || 0);
  const zoneUp = turn(V(0, 1, 0), zone), around = (elev, turnY, length) => watch.clone().add(polar(length, elev, turnY).applyMatrix4(new THREE.Matrix4().makeBasis(side, up, front)));
  let eye = null, target = watch, cameraUp = zoneUp;
  if (type === 'CAM_TYPE_XZ_PARA') eye = watch.clone().add(turn(polar(1, b, a - Math.PI / 2), zone).multiplyScalar(Math.max(300, dist)));
  else if (type === 'CAM_TYPE_OBJ_PARALLEL' || type === 'CAM_TYPE_CUBE_PLANET') { eye = around(type === 'CAM_TYPE_OBJ_PARALLEL' ? -a : a, b, dist); cameraUp = up; }
  else if (type === 'CAM_TYPE_TOWER' || type === 'CAM_TYPE_TRUNDLE') {
    const inv = zone.clone().invert(), w = watch.clone().applyMatrix4(inv), axis = unit(vec(row, 'axis')); if (axis.lengthSq() < 0.5) axis.set(0, 1, 0);
    const out = w.clone().sub(vec(row, 'wpoint')); out.addScaledVector(axis, -axis.dot(out)); if (out.lengthSq() < 1) out.set(0, 0, 1); out.normalize(); const s = V().crossVectors(out, axis); if (s.lengthSq() > 1e-6) out.applyAxisAngle(s.normalize(), type === 'CAM_TYPE_TOWER' ? b : a);
    eye = w.addScaledVector(out, dist).applyMatrix4(zone); cameraUp = turn(axis, zone);
  } else if (type === 'CAM_TYPE_POINT_FIX') { target = vec(row, 'wpoint').applyMatrix4(zone).add(turn(vec(row, 'woffset').normalize(), zone).multiplyScalar(vec(row, 'woffset').length())); eye = vec(row, 'wpoint').applyMatrix4(zone).add(turn(polar(1, row['axis.X'] || 0, row['axis.Y'] || 0), zone).multiplyScalar(dist)); cameraUp = vec(row, 'up').lengthSq() ? turn(vec(row, 'up'), zone) : zoneUp; }
  else if (type === 'CAM_TYPE_EYEPOS_FIX') { eye = vec(row, 'wpoint').applyMatrix4(zone); if (row.num1 === 2) cameraUp = up; }
  else if (type === 'CAM_TYPE_FOLLOW') { eye = watch.clone().add(polar(1, a, 0).applyMatrix4(new THREE.Matrix4().makeBasis(side, up, front.clone().negate()))  .multiplyScalar(((row['axis.X'] || 1200) + (row['axis.Y'] || 300)) / 2)); cameraUp = up; }
  else if (type === 'CAM_TYPE_WONDER_PLANET') { eye = watch.clone().add(polar(1, Math.max(a, 0.35), 0).applyMatrix4(new THREE.Matrix4().makeBasis(side, up, front.clone().negate())).multiplyScalar(((row['axis.X'] || 1000) + (row['axis.Y'] || 2000)) / 2)); cameraUp = up; }
  else if (type === 'CAM_TYPE_2D_SLIDE') {
    const axis = vec(row, 'axis').lengthSq() ? unit(vec(row, 'axis')) : V(1, 0, 0), u = vec(row, 'up').lengthSq() ? unit(vec(row, 'up')) : V(0, 1, 0), f = unit(V().crossVectors(axis, u)); if (f.lengthSq() < 0.5) return null;
    const cu = V().crossVectors(f, axis).normalize(), dir = turn(axis.clone().applyAxisAngle(f, a * Math.PI / 180), zone), point = vec(row, 'wpoint').applyMatrix4(zone); target = point.clone().addScaledVector(dir, dir.dot(mario.clone().sub(point))).add(watch).sub(mario); eye = target.clone().addScaledVector(turn(f, zone), dist); cameraUp = turn(cu, zone);
  } else if (type === 'CAM_TYPE_CHARMED_FIX') {
    const f = mario.clone().sub(vec(row, 'axis').applyMatrix4(zone)); if (f.lengthSq() < 1) return null; f.normalize(); const u = vec(row, 'up').lengthSq() ? turn(unit(vec(row, 'up')), zone) : zoneUp.clone(), s = V().crossVectors(u, f); if (s.lengthSq() < 1e-6) return null; s.normalize(); u.crossVectors(f, s);
    const w = vec(row, 'wpoint'); eye = mario.clone().addScaledVector(s, w.x).addScaledVector(u, w.y).addScaledVector(f, w.z); target = eye.clone().addScaledVector(f, -(w.z || 1)); cameraUp = u;
  } else if (type === 'CAM_TYPE_SPIRAL_DEMO') {
    const { start, end } = spiralTime(row), at = Math.min(time, end), k = at < start || end === start ? (at < start ? 0 : 1) : (at - start) / (end - start), t = row.num2 === 1 ? smooth(k) : k, mix = (a) => (row[`wpoint.${a}`] || 0) * (1 - t) + (row[`axis.${a}`] || 0) * t, turned = mix('X'), away = mix('Z');
    eye = watch.clone().addScaledVector(side, Math.sin(turned) * away).addScaledVector(up, mix('Y')).addScaledVector(front, Math.cos(turned) * away); cameraUp = up;
  } else if (type === 'CAM_TYPE_EYEPOS_FIX_THERE' && before) { eye = before.eye.clone(); cameraUp = before.up; if (row.num2 !== 1) return { eye, target, up: cameraUp, fov: before.fov }; }
  if (!eye || ![...eye.toArray(), ...target.toArray()].every(Number.isFinite) || eye.distanceTo(target) < 1) return null;
  const look = target.clone().sub(eye).normalize(); if (Math.abs(look.dot(cameraUp)) > 0.995) cameraUp = V(cameraUp.y, cameraUp.z, cameraUp.x); if (row.roll) cameraUp = rolledUp(look, cameraUp, row.roll);
  return { eye, target, up: cameraUp, fov: fovOf(row) };
}
/** The field of view of a camera. The flag is misnamed in the game: only with it the camera uses its own, all the others have 45 degrees. */
export const fovOf = (row) => (row['flag.nofovy'] && row.fovy ? row.fovy : 45);

// ---- Setting a camera by moving it -------------------------------------------------------------------------
// The values of each type that say where it stands. '~' stands for the nearest and farthest distance together.
const FREE = {
  CAM_TYPE_XZ_PARA: ['angleA', 'angleB', 'dist'], CAM_TYPE_OBJ_PARALLEL: ['angleA', 'angleB', 'dist'], CAM_TYPE_CUBE_PLANET: ['angleA', 'angleB', 'dist'], CAM_TYPE_TOWER: ['angleB', 'dist'], CAM_TYPE_TRUNDLE: ['angleA', 'dist'], CAM_TYPE_POINT_FIX: ['axis.X', 'axis.Y', 'dist'],
  CAM_TYPE_EYEPOS_FIX: ['wpoint.X', 'wpoint.Y', 'wpoint.Z'], CAM_TYPE_FOLLOW: ['angleA', '~'], CAM_TYPE_WONDER_PLANET: ['angleA', '~'], CAM_TYPE_2D_SLIDE: ['dist'], CAM_TYPE_CHARMED_FIX: ['wpoint.X', 'wpoint.Y', 'wpoint.Z'],
};
export const MOVES_ALONE = new Set(['CAM_TYPE_SPIRAL_DEMO']);
export const canMove = (type) => !!FREE[type];
const isAngle = (type, f) => ANGLES(type, f);
const put = (row, f, v) => { if (f === '~') { const m = ((row['axis.X'] || 1200) + (row['axis.Y'] || 800)) / 2 || 1, k = Math.max(0.05, v / m); row['axis.X'] = (row['axis.X'] || 1200) * k; row['axis.Y'] = (row['axis.Y'] || 800) * k; } else row[f] = v; };
const take = (row, f) => (f === '~' ? ((row['axis.X'] || 1200) + (row['axis.Y'] || 800)) / 2 : row[f] || 0);
/** The values that bring a camera as near as its type can to a place in the world: { field: value }, or null. */
export function fitCamera(row, stand, eye) {
  const type = row.camtype, free = FREE[type]; if (!free || !cameraPose(row, stand)) return null;
  const scale = Math.max(100, eye.distanceTo(stand.mario)), step = (f) => (isAngle(type, f) ? 0.002 : Math.max(1, scale * 0.002)), miss = (r) => { const p = cameraPose(r, stand); return p ? p.eye.clone().sub(eye).divideScalar(scale).toArray() : [9, 9, 9]; }, size = (e) => e.reduce((s, v) => s + v * v, 0);
  const search = (r) => {
    let e = miss(r), cost = size(e), damp = 1e-3;
    for (let n = 0; n < 60 && cost > 1e-10; n++) {
      const J = free.map((f) => { const q = { ...r }, h = step(f); put(q, f, take(r, f) + h); const d = miss(q); return d.map((v, i) => (v - e[i]) / h); }), N = free.length, A = J.map((a, i) => J.map((b, j) => a.reduce((s, v, k) => s + v * b[k], 0) * (i === j ? 1 + damp : 1))), B = J.map((a) => -a.reduce((s, v, k) => s + v * e[k], 0));
      for (let i = 0; i < N; i++) { const d = A[i][i] || 1e-12; for (let j = i + 1; j < N; j++) { const m = A[j][i] / d; for (let k = i; k < N; k++) A[j][k] -= m * A[i][k]; B[j] -= m * B[i]; } } const x = new Array(N).fill(0); for (let i = N - 1; i >= 0; i--) { let v = B[i]; for (let k = i + 1; k < N; k++) v -= A[i][k] * x[k]; x[i] = v / (A[i][i] || 1e-12); }
      const next = { ...r }; free.forEach((f, i) => put(next, f, take(r, f) + (isAngle(type, f) ? Math.max(-0.6, Math.min(0.6, x[i])) : x[i]))); if (free.includes('dist')) next.dist = Math.max(type === 'CAM_TYPE_XZ_PARA' ? 310 : 110, next.dist); // below that the game does not go nearer
      const e2 = miss(next), c2 = size(e2);
      if (c2 < cost) { if (cost - c2 < 1e-12) { r = next; cost = c2; break; } r = next; e = e2; cost = c2; damp = Math.max(1e-7, damp / 4); } else { damp *= 6; if (damp > 1e6) break; }
    }
    return { r, cost };
  };
  let best = search({ ...row }); const turning = free.find((f) => isAngle(type, f) && (type !== 'CAM_TYPE_OBJ_PARALLEL' && type !== 'CAM_TYPE_CUBE_PLANET' ? f !== 'angleB' || type === 'CAM_TYPE_TOWER' : f === 'angleB')) || free[0];
  if (best.cost > 1e-6 && isAngle(type, turning)) for (const a of [0, 1.57, 3.1, -1.57]) for (const b of free.filter((f) => isAngle(type, f) && f !== turning).slice(0, 1).concat(free.some((f) => isAngle(type, f) && f !== turning) ? [] : [null])) { const q = { ...row }; q[turning] = a; if (b) q[b] = 0.3; const s = search(q); if (s.cost < best.cost - 1e-9) best = s; }
  const out = {}; for (const f of free.flatMap((x) => (x === '~' ? ['axis.X', 'axis.Y'] : [x]))) { let v = best.r[f]; if (isAngle(type, f)) { while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; v = Math.round(v * 1e4) / 1e4; } else v = Math.round(v); out[f] = v; }
  return out;
}
// Types that look at Mario, or at a point beside him that goes along with him.
const WATCHES = new Set(['CAM_TYPE_XZ_PARA', 'CAM_TYPE_OBJ_PARALLEL', 'CAM_TYPE_CUBE_PLANET', 'CAM_TYPE_TOWER', 'CAM_TYPE_TRUNDLE', 'CAM_TYPE_EYEPOS_FIX', 'CAM_TYPE_FOLLOW', 'CAM_TYPE_WONDER_PLANET', 'CAM_TYPE_2D_SLIDE']);
/**
 * The values that make a camera show a view { eye, target } as nearly as its type can: { field: value }, or null.
 * One that stands still shows exactly that. One that follows Mario goes on following him: it goes round him, and
 * what it looks at moves away from him by as much as the view did.
 */
export function aimCamera(row, stand, view) {
  const now = cameraPose(row, stand), type = row.camtype; if (!now || !FREE[type]) return null;
  const inv = stand.zone.clone().invert(), by = view.target.clone().sub(now.target), far = by.length(), out = {}, write = (n, v) => ['X', 'Y', 'Z'].forEach((a, i) => { out[`${n}.${a}`] = Math.round(v.toArray()[i]); });
  if (type === 'CAM_TYPE_POINT_FIX') write('wpoint', vec(row, 'wpoint').applyMatrix4(stand.zone).add(by).applyMatrix4(inv));
  else if (far > 0.5 && WATCHES.has(type)) write('woffset', vec(row, 'woffset').add(turn(by.normalize(), inv).multiplyScalar(far)));
  return { ...out, ...fitCamera({ ...row, ...out }, stand, view.eye) };
}
/** Which field turns the camera round Mario and which lifts it, for the dials: angle on the dial = value * sign + from. */
export const TURN = { CAM_TYPE_XZ_PARA: { side: ['angleA', 1, -Math.PI / 2], rise: ['angleB', 1] }, CAM_TYPE_OBJ_PARALLEL: { side: ['angleB', 1, 0], rise: ['angleA', -1], faces: true }, CAM_TYPE_CUBE_PLANET: { side: ['angleB', 1, 0], rise: ['angleA', 1], faces: true }, CAM_TYPE_POINT_FIX: { side: ['axis.Y', 1, 0], rise: ['axis.X', 1], point: true }, CAM_TYPE_FOLLOW: { rise: ['angleA', 1], faces: true }, CAM_TYPE_WONDER_PLANET: { rise: ['angleA', 1], faces: true }, CAM_TYPE_TOWER: { rise: ['angleB', 1] }, CAM_TYPE_TRUNDLE: { rise: ['angleA', 1] } };
/** Types whose "wpoint" is a point of the world one can pull: what it is. */
export const POINTS = { CAM_TYPE_POINT_FIX: 'what it looks at', CAM_TYPE_TOWER: 'the middle of the tower', CAM_TYPE_TRUNDLE: 'a point of the axis', CAM_TYPE_2D_SLIDE: 'a point of the line' };
/** The types used in nearly every galaxy, with values like the game's own. */
export const COMMON_TYPES = {
  CAM_TYPE_XZ_PARA: { angleA: 1.5708, angleB: 0.3, dist: 1200, 'woffset.Y': 100 }, CAM_TYPE_FOLLOW: { angleA: 0.17, angleB: 0.35, dist: 0.15, 'axis.X': 1500, 'axis.Y': 1000, 'woffset.Y': 170, loffset: 100, num1: 1 }, CAM_TYPE_EYEPOS_FIX: { 'woffset.Y': 100 }, CAM_TYPE_POINT_FIX: { 'axis.X': 0.25, dist: 1700, 'up.Y': 1, 'woffset.Y': 0 },
  CAM_TYPE_TOWER: { angleA: 0.9, angleB: 0.32, dist: 1500, 'axis.X': 0, 'axis.Y': 1, 'axis.Z': 0, 'woffset.Y': 100 }, CAM_TYPE_WONDER_PLANET: { angleA: 0.8, 'axis.X': 1200, 'axis.Y': 2000, 'woffset.Y': 100 }, CAM_TYPE_2D_SLIDE: { dist: 6500, 'axis.X': 1, 'axis.Y': 0, 'axis.Z': 0, 'up.X': 0, 'up.Y': 1, 'up.Z': 0, fovy: 26, 'flag.nofovy': 1, 'woffset.Y': 0 }, CAM_TYPE_CUBE_PLANET: { angleA: 0.52, angleB: 0.35, dist: 1500, 'woffset.Y': 0 },
};
const OWN = ['angleA', 'angleB', 'dist', 'axis.X', 'axis.Y', 'axis.Z', 'wpoint.X', 'wpoint.Y', 'wpoint.Z', 'up.X', 'up.Y', 'up.Z', 'num1', 'num2', 'loffset'];
/** The values that turn a camera into another type, seen from the same place when that type allows it. */
export function retype(row, type, stand, eye = null, centre = null) {
  const next = { ...row, camtype: type }; for (const f of OWN) if (f in next || f === 'num1') next[f] = 0; Object.assign(next, COMMON_TYPES[type]);
  if (stand && (type in POINTS)) { const p = (centre || stand.mario).clone().applyMatrix4(stand.zone.clone().invert()); ['X', 'Y', 'Z'].forEach((a, i) => { next[`wpoint.${a}`] = Math.round(p.toArray()[i]); }); }
  if (stand && type === 'CAM_TYPE_TOWER' && !centre) next['wpoint.X'] += 1; // Mario in the middle of the tower has no side to be seen from
  if (stand && eye) Object.assign(next, fitCamera(next, stand, eye) || {});
  return next;
}

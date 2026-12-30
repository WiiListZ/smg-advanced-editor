// Showing people in a cutscene: where a camera stands to frame somebody, how the pointer moves it in the
// picture, and the camera of a zone that keeps such a view.
import * as THREE from 'three';
import { newRow } from '../formats/bcsv.js';
import { retype } from './cameras.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DEG = Math.PI / 180, WIDE = 16 / 9;
/** How much of somebody is seen: [name, how high the camera looks, how much fits in the picture], both in heights of the one it shows. */
export const SIZES = { close: ['Face', 0.8, 0.62], half: ['Half body', 0.66, 1.05], whole: ['Whole body', 0.5, 1.6], far: ['From far away', 0.5, 4.5] };
/** From which side: [name, degrees around, degrees above]. */
export const SIDES = { front: ['In front', 14, 7], left: ['Front left', 45, 9], right: ['Front right', -45, 9], side: ['Side', 90, 7], behind: ['Behind', 168, 14], above: ['From above', 20, 58], below: ['From below', 20, -16] };

/**
 * The view that shows somebody. of: { feet, height, width, up, front }, in the world.
 * reach(target, direction, distance): how far a camera can go that way before something hides the view. turn: degrees more around them.
 */
export function frameOf(of, size = 'half', side = 'front', { fov = 45, reach = null, turn = 0 } = {}) {
  const [, look, fits] = SIZES[size], [, round, above] = SIDES[side], up = of.up.clone().normalize(), front = of.front.clone().addScaledVector(up, -of.front.dot(up)); if (front.lengthSq() < 1e-9) front.set(up.y, up.z, up.x); front.normalize();
  const target = of.feet.clone().addScaledVector(up, of.height * look), way = front.applyAxisAngle(up, (round + turn) * DEG), axis = V().crossVectors(way, up).normalize(); way.applyAxisAngle(axis, above * DEG);
  // Wide ones have to fit too, except when only the face is asked for.
  const tall = Math.max(of.height, size === 'close' ? 0 : (of.width || 0) * 0.62), want = Math.max(130, tall * fits / 2 / Math.tan(fov * DEG / 2) + (of.depth || 0) / 2), dist = reach ? Math.max(Math.min(want, 130), Math.min(want, reach(target, way, want))) : want;
  return { eye: target.clone().addScaledVector(way, dist), target, up, fov, room: dist / want };
}
/** The view that shows two at once, from the side, with the first one on the left. */
export function frameBoth(a, b, { fov = 45, reach = null, turn = 0 } = {}) {
  const up = a.up.clone().add(b.up); if (up.lengthSq() < 1e-6) up.copy(a.up); up.normalize(); const A = a.feet.clone().addScaledVector(a.up, a.height * 0.6), B = b.feet.clone().addScaledVector(b.up, b.height * 0.6), between = V().subVectors(B, A), target = A.clone().add(B).multiplyScalar(0.5), flat = between.clone().addScaledVector(up, -between.dot(up));
  if (flat.length() < 40) return frameOf(a, 'whole', 'front', { fov, reach, turn }); const way = V().crossVectors(up, flat).negate().normalize().applyAxisAngle(up, turn * DEG), axis = V().crossVectors(way, up).normalize(); way.applyAxisAngle(axis, 8 * DEG);
  // One of them can float, or stand higher: from the lowest foot to the highest head.
  const heights = [a, b].flatMap((x) => [x.feet.dot(up), x.feet.clone().addScaledVector(x.up, x.height).dot(up)]), tall = Math.max(...heights) - Math.min(...heights);
  const across = flat.length() + Math.max(a.width || a.height, b.width || b.height) * 1.3, want = Math.max(200, across / 2 / (Math.tan(fov * DEG / 2) * WIDE), Math.max(Math.max(a.height, b.height) * 0.75, tall * 0.64) / Math.tan(fov * DEG / 2)), dist = reach ? Math.max(200, Math.min(want, reach(target, way, want))) : want;
  return { eye: target.clone().addScaledVector(way, dist), target, up, fov, room: dist / want };
}
/** The first view nothing stands in the way of, or the best there is. make(turn): the view so many degrees further round; hidden(view): how much of those it shows is hidden. */
export function clearest(make, hidden, turns) {
  let best = null, least = Infinity; for (const turn of turns) { const v = make(turn); if (!v) continue; const cost = hidden(v) * 10 + (1 / Math.max(0.1, v.room ?? 1) - 1) * 6 + Math.abs(turn) / 90; if (cost < least) { least = cost; best = v; } if (least < 0.01) break; } return best;
}

// ---- The pointer in the picture
const axes = (v) => { const look = V().subVectors(v.target, v.eye).normalize(), side = V().crossVectors(look, v.up).normalize(); return { look, side, up: V().crossVectors(side, look) }; };
/** The ray under a point of the picture; x and y go from 0 to 1, from the top left corner. */
export function rayOf(view, x, y, aspect = WIDE) { const a = axes(view), t = Math.tan(view.fov * DEG / 2); return { origin: view.eye.clone(), direction: a.look.clone().addScaledVector(a.side, (2 * x - 1) * t * aspect).addScaledVector(a.up, (1 - 2 * y) * t).normalize() }; }
/** Where a place of the world is in the picture: { x, y, far }, or null behind the camera. */
export function inPicture(view, p, aspect = WIDE) { const a = axes(view), d = V().subVectors(p, view.eye), far = d.dot(a.look), t = Math.tan(view.fov * DEG / 2); return far < 1 ? null : { x: (d.dot(a.side) / far / t / aspect + 1) / 2, y: (1 - d.dot(a.up) / far / t) / 2, far }; }
/** The camera goes round what it looks at; dx and dy in widths of the picture. */
export function orbit(view, dx, dy, up = view.up) {
  const u = up.clone().normalize(), out = V().subVectors(view.eye, view.target), high = Math.asin(Math.max(-1, Math.min(1, out.clone().normalize().dot(u)))), side = V().crossVectors(u, out); if (side.lengthSq() < 1e-9) side.copy(axes(view).side); side.normalize();
  const rise = Math.max(-1.45, Math.min(1.45, high + dy * 2.4)) - high; out.applyAxisAngle(side, -rise).applyAxisAngle(u, -dx * 4); return { ...view, eye: view.target.clone().add(out), up: u };
}
/** The camera slides without turning. */
export function slide(view, dx, dy, aspect = WIDE) { const a = axes(view), t = 2 * Math.tan(view.fov * DEG / 2) * view.eye.distanceTo(view.target), by = a.side.multiplyScalar(-dx * t * aspect).addScaledVector(a.up, dy * t * aspect); return { ...view, eye: view.eye.clone().add(by), target: view.target.clone().add(by) }; }
/** Nearer (k below 1) or farther. */
export function closer(view, k) { const out = V().subVectors(view.eye, view.target), d = Math.max(110, Math.min(200000, out.length() * k)); return { ...view, eye: view.target.clone().addScaledVector(out.normalize(), d) }; }

const round = (v, turn, rise = 0, steps = 4) => Array.from({ length: steps + 1 }, (_, i) => orbit(v, turn * i / steps, rise * i / steps));
/** Ready ways for the camera to move during a shot: [name, the views it goes through, evenly spread]. It begins at the view it has. */
export const MOVES = {
  closer: ['Goes closer', (v) => [v, closer(v, 0.55)]], away: ['Goes away', (v) => [v, closer(v, 1.8)]],
  left: ['Goes round to the left', (v) => round(v, 0.26)], right: ['Goes round to the right', (v) => round(v, -0.26)],
  rise: ['Rises', (v) => round(v, 0, 0.24)], across: ['Slides past', (v) => [slide(v, 0.18, 0), slide(v, -0.18, 0)]],
};

/** What a new camera of a scene starts from: it cuts, nothing else of the game comes before it, and after it the game's camera comes back in a second. */
export const SHOT = { version: 196631, fovy: 45, camint: 0, 'eflag.enableErpFrame': 1, camendint: 60, 'eflag.enableEndErpFrame': 1, evpriority: 1, 'vpanaxis.Y': 1 };
/** A new camera for a table; it may have values that the table has no column for yet, which are made when the change is done. */
export const newShot = (table) => ({ ...newRow(table), ...SHOT, version: table.rows[0]?.version ?? SHOT.version });
// ---- From one shot to the next: the game's camera glides there, unless it is told to be there at once
/** How many frames a camera takes to come in when nothing says it. */
export const GLIDE = 60;
/** The frames a shot takes to come in; row: its event, cam: its camera in the zone. 0: a cut. */
export const glideIn = (row, cam) => row.AnimCameraName ? (row.AnimCameraStartFrame >= 0 ? row.AnimCameraStartFrame : GLIDE) : cam?.['eflag.enableErpFrame'] > 0 ? Math.max(0, cam.camint ?? 120) : GLIDE;
/** The frames the game's camera takes to come back after a shot. */
export const glideOut = (row, cam) => row.AnimCameraName ? (row.AnimCameraEndFrame >= 0 ? row.AnimCameraEndFrame : GLIDE) : cam?.['eflag.enableEndErpFrame'] > 0 ? Math.max(0, cam.camendint ?? 120) : glideIn(row, cam);
/** What says so in the tables: { row, cam } to be written into the event and its camera. The way in also counts for the way back while that has no value of its own, so that one is written down. */
export const setGlideIn = (row, frames, cam) => row.AnimCameraName ? { row: { AnimCameraStartFrame: frames } } : { cam: { 'eflag.enableErpFrame': 1, camint: frames, 'eflag.enableEndErpFrame': 1, camendint: glideOut(row, cam) } };
export const setGlideOut = (row, frames) => row.AnimCameraName ? { row: { AnimCameraEndFrame: frames } } : { cam: { 'eflag.enableEndErpFrame': 1, camendint: frames } };
const turnOf = (v) => { const z = V().subVectors(v.eye, v.target).normalize(), x = V().crossVectors(v.up, z); if (x.lengthSq() < 1e-9) x.set(z.y, z.z, z.x).cross(z); x.normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z)); };
/** One frame on the way from a view to another, as the game goes it: every frame a part of what is left, more and more of it. n: frames since it began. */
export function glideStep(now, to, n, frames) {
  const k = n < frames ? (n / frames) ** 2 : 1; if (k >= 1) return to; if (k <= 0) return now;
  const turn = turnOf(now).slerp(turnOf(to), k), target = now.target.clone().lerp(to.target, k), a = now.eye.distanceTo(now.target), b = to.eye.distanceTo(to.target);
  return { eye: target.clone().addScaledVector(V(0, 0, 1).applyQuaternion(turn), a + (b - a) * k), target, up: V(0, 1, 0).applyQuaternion(turn), fov: now.fov + (to.fov - now.fov) * k };
}

/** The values of a zone's camera that stands still and shows a view. row: the camera as it is; zone: the matrix of the zone. */
export function stillCamera(row, view, zone) {
  const up = view.up.clone().normalize(), stand = { mario: view.target.clone(), up, front: V().subVectors(view.eye, view.target).normalize(), zone }, next = retype(row, 'CAM_TYPE_POINT_FIX', stand, view.eye, view.target), u = up.transformDirection(zone.clone().invert());
  for (const [i, a] of ['X', 'Y', 'Z'].entries()) next[`up.${a}`] = Math.round(u.toArray()[i] * 1e4) / 1e4 + 0; next.fovy = Math.round(view.fov * 100) / 100; next['flag.nofovy'] = Math.abs(view.fov - 45) > 0.05 ? 1 : 0; next.roll = 0; next['flag.collisionoff'] = 1; return next;
}

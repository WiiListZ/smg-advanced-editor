// The intro of a star (or the camera of a cutscene) as shots with keyframes.
//
// The file keeps eight separate tracks, each with keys at its own times. Here a keyframe is the whole
// view at one moment: where the camera is, what it looks at, roll and zoom. Between keyframes the values
// follow the same curves the game uses, so reading a file and writing it back plays the same flight.
//
//   flight = { frames, end, shots: [{ from, keys: [{ t, pose, a, b }] }] }
//
// pose, a and b hold eight numbers in the order of TRACKS: the values, how fast they change arriving
// at the keyframe, and leaving it (per frame). A shot starts with a cut and lasts until the next one.
import { TRACKS, buildCANM, valueAt } from '../formats/canm.js';

const ZERO = () => new Array(8).fill(0), clone = (k) => ({ t: k.t, pose: [...k.pose], a: [...k.a], b: [...k.b] });
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), farAim = (p, q) => Math.hypot(p[3] - q[3], p[4] - q[4], p[5] - q[5]);
export const range = (f, i) => [f.shots[i].from, (f.shots[i + 1]?.from ?? f.frames) - 1];
export const shotAt = (f, t) => { let i = f.shots.length - 1; while (i > 0 && f.shots[i].from > t) i--; return i; };
/** Every keyframe in order: { t, key, shot, n } with n its place among all of them. */
export const keyList = (f) => f.shots.flatMap((s, shot) => s.keys.map((key) => ({ t: key.t, key, shot }))).map((k, n) => ({ ...k, n }));

// ---- From the file and back -----------------------------------------------------------------------------
function slopeAt(keys, t, side) {
  if (keys.length === 1) return 0;
  const i = side < 0 ? keys.findIndex((k) => k.t >= t) - 1 : keys.findLastIndex((k) => k.t <= t), p = keys[i], q = keys[i + 1]; if (!p || !q) return 0;
  const n = q.t - p.t, x = (t - p.t) / n; if (!(n > 0)) return 0;
  return (6 * x * x - 6 * x) / n * (p.v - q.v) + p.b * (3 * x * x - 4 * x + 1) + q.a * (3 * x * x - 2 * x);
}
/** Reads an animation. simplify: leaves out keys that change nothing one could see. */
export function readFlight(anim, { simplify = true } = {}) {
  const last = Math.max(0, anim.frames - 1), times = new Set([0, last]), sample = (t) => TRACKS.map((n) => valueAt(anim.tracks[n], t));
  for (const n of TRACKS) if (anim.tracks[n].length > 1) for (const k of anim.tracks[n]) if (k.t > 0 && k.t < last) times.add(k.t);
  const keys = [...times].sort((p, q) => p - q).map((t) => ({ t, pose: sample(t), a: TRACKS.map((n) => slopeAt(anim.tracks[n], t, -1)), b: TRACKS.map((n) => slopeAt(anim.tracks[n], t, 1)) }));
  // A cut: from one frame to the next the camera is suddenly somewhere else.
  const shots = []; let shot = null;
  keys.forEach((k, i) => {
    const p = keys[i - 1]; let cut = !p;
    if (p && k.t - p.t <= 1.001) { const jump = far(p.pose, k.pose), aim = farAim(p.pose, k.pose), size = Math.max(200, far(p.pose, [p.pose[3], p.pose[4], p.pose[5]])), o = keys[i - 2], n = keys[i + 1], speed = Math.max(o ? far(o.pose, p.pose) / (p.t - o.t) : 0, n ? far(k.pose, n.pose) / (n.t - k.t) : 0, 1); cut = (jump > speed * 6 && jump > size * 0.03) || (aim > size * 0.25 && aim > 6 * Math.max(1, o ? farAim(o.pose, p.pose) / (p.t - o.t) : 0)); }
    if (cut) { if (shot) shot.keys.at(-1).b = ZERO(); shot = { from: Math.ceil(k.t), keys: [] }; shots.push(shot); k.a = ZERO(); }
    shot.keys.push(k);
  });
  shots[0].from = 0; shot.keys.at(-1).b = ZERO();
  const flight = { frames: anim.frames, end: anim.end, shots };
  if (simplify) for (const s of shots) thin(s.keys);
  // A shot of an animation that holds still needs one keyframe only.
  for (const s of shots) while (s.keys.length > 1 && still(s.keys.at(-2), s.keys.at(-1))) s.keys.pop();
  return flight;
}
const still = (p, q) => far(p.pose, q.pose) < 0.5 && farAim(p.pose, q.pose) < 0.5 && Math.abs(p.pose[6] - q.pose[6]) < 0.02 && Math.abs(p.pose[7] - q.pose[7]) < 0.02 && [...p.b, ...q.a].every((v) => Math.abs(v) < 0.02);
const between = (p, q, t, i) => { const n = q.t - p.t, x = (t - p.t) / n, x2 = x * x, x3 = x2 * x; return p.pose[i] * (2 * x3 - 3 * x2 + 1) + q.pose[i] * (3 * x2 - 2 * x3) + p.b[i] * n * (x3 - 2 * x2 + x) + q.a[i] * n * (x3 - x2); };
// Drops the keys the curve does not need, the least important first.
function thin(keys) { const a = keys.map(clone), b = keys.map(clone); reduce(a, true); reduce(b, false); keys.splice(0, keys.length, ...(a.length <= b.length || tight(b) ? a : b)); }
const tight = (keys) => keys.some((k, i) => i && k.t - keys[i - 1].t <= 3);
function reduce(keys, join) {
  const truth = new Map(); for (let i = 0; i < keys.length - 1; i++) for (let t = Math.ceil(keys[i].t); t <= keys[i + 1].t; t++) truth.set(t, TRACKS.map((_, n) => between(keys[i], keys[i + 1], t, n)));
  const cost = (p, q) => { let worst = 0; for (let t = Math.ceil(p.t); t <= q.t; t++) { const is = truth.get(t), get = (n) => between(p, q, t, n), size = Math.max(100, Math.hypot(is[0] - is[3], is[1] - is[4], is[2] - is[5])), eye = Math.hypot(get(0) - is[0], get(1) - is[1], get(2) - is[2]), aim = Math.hypot(get(3) - is[3], get(4) - is[4], get(5) - is[5]); worst = Math.max(worst, eye / size / 0.004, aim / size / 0.004, Math.abs(get(6) - is[6]) / 0.15, Math.abs(get(7) - is[7]) / 0.1); if (worst > 4) return worst; } return worst; };
  // The files help their curves along with several keys a few frames apart: they become one.
  if (join) for (let i = 0; i < keys.length - 1; i++) {
    const p = keys[i], q = keys[i + 1]; if (q.t - p.t > 8 || keys.length < 3) continue; const o = keys[i - 1], n = keys[i + 2];
    const one = (at) => ({ t: at.t, pose: at.pose, a: o ? p.a : ZERO(), b: n ? q.b : ZERO() }), tries = (!o ? [p] : !n ? [q] : [p, q]).map(one).map((k) => ({ k, c: Math.max(o ? cost(o, k) : 0, n ? cost(k, n) : 0) })).sort((x, y) => x.c - y.c);
    if (tries[0].c < 4) { keys.splice(i, 2, tries[0].k); i = Math.max(-1, i - 2); }
  }
  for (;;) { let best = 1, at = -1; for (let i = 1; i < keys.length - 1; i++) { const c = cost(keys[i - 1], keys[i + 1]); if (c < best) { best = c; at = i; } } if (at < 0) return; keys.splice(at, 1); }
}
/** The animation the game reads, every track with a key at every keyframe that matters to it. */
export function writeFlight(f) {
  const all = [];
  f.shots.forEach((s, i) => {
    const [from, to] = range(f, i), keys = s.keys.map(clone).sort((p, q) => p.t - q.t); keys[0].a = ZERO(); keys.at(-1).b = ZERO();
    if (keys[0].t > from) keys.unshift({ ...clone(keys[0]), t: from, a: ZERO(), b: ZERO() }); if (keys.at(-1).t < to) keys.push({ ...clone(keys.at(-1)), t: to, a: ZERO(), b: ZERO() });
    all.push(...keys);
  });
  // The game looks one key past the last frame it shows.
  all.push({ ...clone(all.at(-1)), t: f.frames, a: ZERO(), b: ZERO() });
  const tracks = {};
  TRACKS.forEach((name, i) => {
    const keys = all.map((k) => ({ t: k.t, v: k.pose[i], a: k.a[i], b: k.b[i] }));
    tracks[name] = keys.every((k) => Math.abs(k.v - keys[0].v) < 1e-4 && Math.abs(k.a) < 1e-5 && Math.abs(k.b) < 1e-5) ? [{ t: 0, v: keys[0].v, a: 0, b: 0 }] : keys;
  });
  return { frames: f.frames, baked: false, end: f.end, tracks };
}
export const flightFile = (f) => buildCANM(writeFlight(f));

/** What the camera shows at a frame. */
export function poseAt(f, frame) {
  const t = Math.min(Math.max(0, frame), f.frames - 1), s = f.shots[shotAt(f, t)], k = s.keys; if (t <= k[0].t) return [...k[0].pose]; if (t >= k.at(-1).t) return [...k.at(-1).pose];
  const i = k.findLastIndex((x) => x.t <= t); return TRACKS.map((_, n) => between(k[i], k[i + 1], t, n));
}
const slopes = (f, frame) => { const s = f.shots[shotAt(f, frame)], k = s.keys, i = k.findLastIndex((x) => x.t <= frame), h = 1e-3; if (i < 0 || i >= k.length - 1) return ZERO(); return TRACKS.map((_, n) => { const u = Math.max(k[i].t, frame - h), v = Math.min(k[i + 1].t, frame + h); return (between(k[i], k[i + 1], v, n) - between(k[i], k[i + 1], u, n)) / (v - u); }); };

// ---- How the camera passes a keyframe -----------------------------------------------------------------------
const secant = (p, q, i) => (q.pose[i] - p.pose[i]) / (q.t - p.t);
const NATURAL = {
  smooth: (p, k, q) => { const s = TRACKS.map((_, i) => { if (!p || !q) return 0; const m = secant(p, k, i), n = secant(k, q, i), u = k.t - p.t, v = q.t - k.t, free = (m * v + n * u) / (u + v), most = 3 * Math.min(Math.abs(m), Math.abs(n)); if (i >= 6) return m * n <= 0 ? 0 : Math.sign(free) * Math.min(Math.abs(free), most); return free; }); if (p && q) for (const g of [0, 3]) if (hold(p, k, g) || hold(k, q, g)) s[g] = s[g + 1] = s[g + 2] = 0; return [s, s]; },
  stop: () => [ZERO(), ZERO()],
  even: (p, k, q) => { const a = p ? TRACKS.map((_, i) => secant(p, k, i)) : ZERO(), b = q ? TRACKS.map((_, i) => secant(k, q, i)) : ZERO(); return [a, b]; },
};
// Waiting in one place: the camera must not drift away and back.
const hold = (p, q, g) => Math.hypot(p.pose[g] - q.pose[g], p.pose[g + 1] - q.pose[g + 1], p.pose[g + 2] - q.pose[g + 2]) < 1;
const near = (a, b, pose) => { const size = Math.max(100, Math.hypot(pose[0] - pose[3], pose[1] - pose[4], pose[2] - pose[5])); return a.every((v, i) => Math.abs(v - b[i]) < (i < 6 ? size * 2e-5 + 0.01 : 2e-3)); };
/** 'smooth' (passes without stopping), 'stop' (stands still a moment), 'even' (same speed all the way) or 'own' (the game's own curve). */
export function styleOf(f, shot, key) {
  const keys = f.shots[shot].keys, i = keys.indexOf(key), p = keys[i - 1], q = keys[i + 1];
  for (const s of ['stop', 'smooth', 'even']) { const [a, b] = NATURAL[s](p, key, q); if ((!p || near(a, key.a, key.pose)) && (!q || near(b, key.b, key.pose))) return s; }
  return 'own';
}
function apply(keys, i, style) { const k = keys[i]; if (!k || style === 'own') return; [k.a, k.b] = NATURAL[style](keys[i - 1], k, keys[i + 1]).map((v) => [...v]); }
/** Runs a change of a shot's keys; keyframes with a named way of passing keep it. */
function reshape(f, shot, fn) {
  const s = f.shots[shot], was = new Map(s.keys.map((k) => [k, styleOf(f, shot, k)])), spans = new Map(s.keys.map((k, i) => [k, Math.min(k.t - (s.keys[i - 1]?.t ?? -1e9), (s.keys[i + 1]?.t ?? 1e9) - k.t)]));
  const fresh = fn(s.keys) || []; s.keys.sort((p, q) => p.t - q.t);
  s.keys.forEach((k, i) => {
    const style = fresh.includes(k) ? 'smooth' : was.get(k); if (style !== 'own' && style) { apply(s.keys, i, style); return; }
    // The game's own curve, squeezed into less time: slower, so that it does not swing out.
    const now = Math.min(k.t - (s.keys[i - 1]?.t ?? -1e9), (s.keys[i + 1]?.t ?? 1e9) - k.t), r = Math.min(1, now / (spans.get(k) || now)); if (r < 0.98) { k.a = k.a.map((v) => v * r); k.b = k.b.map((v) => v * r); }
  });
}

// ---- Changes -------------------------------------------------------------------------------------------------
/** The keyframe within a few frames of a moment. */
export function keyNear(f, t, reach = 2) { const s = shotAt(f, t); let best = null; for (const key of f.shots[s].keys) { const d = Math.abs(key.t - t); if (d <= reach && (!best || d < best.d)) best = { key, shot: s, t: key.t, d }; } return best; }
/** The roll closest to the one before, so that the camera does not spin round. */
const unwind = (pose, like) => { if (like) { while (pose[6] - like[6] > 180) pose[6] -= 360; while (pose[6] - like[6] < -180) pose[6] += 360; } return pose; };
/** Sets the keyframe at a moment, or adds one. Returns its time. */
export function setKey(f, t, pose, reach = 2) {
  t = Math.round(Math.min(Math.max(0, t), f.frames - 1)); const at = keyNear(f, t, reach), shot = shotAt(f, t);
  if (at) { reshape(f, shot, () => { at.key.pose = unwind([...pose], at.key.pose); return styleOf(f, shot, at.key) === 'own' ? [at.key] : []; }); return at.key.t; }
  reshape(f, shot, (keys) => { const k = { t, pose: unwind([...pose], keys.findLast((x) => x.t < t)?.pose || keys[0].pose), a: ZERO(), b: ZERO() }; keys.push(k); return [k]; }); return t;
}
/** Adds a keyframe that changes nothing: the flight stays the same. */
export function splitKey(f, t) { const pose = poseAt(f, t), s = slopes(f, t), keys = f.shots[shotAt(f, t)].keys; keys.push({ t, pose, a: [...s], b: [...s] }); keys.sort((p, q) => p.t - q.t); }
export function moveKey(f, shot, key, t) {
  const keys = f.shots[shot].keys, i = keys.indexOf(key), [from, to] = range(f, shot), lo = i ? Math.floor(keys[i - 1].t) + 1 : from, hi = keys[i + 1] ? Math.ceil(keys[i + 1].t) - 1 : to;
  const to2 = Math.max(lo, Math.min(hi, Math.round(t))); if (to2 !== key.t) reshape(f, shot, () => { key.t = to2; }); return key.t;
}
export function removeKey(f, shot, key) {
  const s = f.shots[shot]; if (s.keys.length === 1) { if (f.shots.length === 1) return false; removeShot(f, shot); return true; }
  reshape(f, shot, (keys) => { keys.splice(keys.indexOf(key), 1); }); return true;
}
export function setStyle(f, shot, key, style) { const keys = f.shots[shot].keys; apply(keys, keys.indexOf(key), style); }
/** Starts a new shot at a frame. Nothing moves until its keyframes change. */
export function addCut(f, t) {
  t = Math.round(t); const i = shotAt(f, t), [from, to] = range(f, i); if (t <= from + 1 || t > to) return false;
  if (!f.shots[i].keys.some((k) => k.t === t - 1)) splitKey(f, t - 1); if (!f.shots[i].keys.some((k) => k.t === t)) splitKey(f, t);
  const keys = f.shots[i].keys, right = keys.filter((k) => k.t >= t); f.shots[i].keys = keys.filter((k) => k.t < t); f.shots[i].keys.at(-1).b = ZERO(); right[0].a = ZERO(); f.shots.splice(i + 1, 0, { from: t, keys: right }); return true;
}
/** Joins a shot with the one before: the camera flies across instead of cutting. */
export function removeCut(f, shot) {
  const left = f.shots[shot - 1], right = f.shots[shot], end = left.keys.at(-1); f.shots.splice(shot, 1);
  reshape(f, shot - 1, (keys) => { if (keys.length > 1 && right.keys[0].t - end.t < 3) keys.pop(); const all = [...keys, ...right.keys], seam = [keys.at(-1), right.keys[0]]; keys.splice(0, keys.length, ...all); return seam; });
}
/** Moves the cut before a shot. Keyframes that stand right at the cut go with it. */
export function moveCut(f, shot, t) {
  const left = f.shots[shot - 1].keys, right = f.shots[shot].keys, at = f.shots[shot].from, [, to] = range(f, shot), sticky = left.length > 1 && left.at(-1).t >= at - 2, stickyR = right[0].t <= at + 1;
  const lo = Math.max(f.shots[shot - 1].from + 2, Math.floor((sticky ? left.at(-2) : left.at(-1)).t) + 2), hi = Math.min(to - 1, stickyR ? (right[1] ? Math.ceil(right[1].t) - 1 : to - 1) : Math.floor(right[0].t)); t = Math.max(lo, Math.min(hi, Math.round(t)));
  f.shots[shot].from = t; if (sticky) reshape(f, shot - 1, (k) => { k.at(-1).t = t - 1; }); if (stickyR) reshape(f, shot, (k) => { k[0].t = t; }); return t;
}
export function removeShot(f, shot) {
  if (f.shots.length === 1) return; const [from, to] = range(f, shot), n = to - from + 1; f.shots.splice(shot, 1);
  for (const s of f.shots.slice(shot)) { s.from -= n; for (const k of s.keys) k.t -= n; } f.shots[0].from = 0; f.frames -= n;
}
/** Makes the whole flight longer or shorter. stretch: everything slower or faster; else only the last shot changes. */
export function setLength(f, frames, stretch) {
  frames = Math.max(f.shots.length * 4, Math.round(frames)); const r = (frames - 1) / Math.max(1, f.frames - 1);
  if (stretch) { for (const s of f.shots) { s.from = Math.round(s.from * r); for (const k of s.keys) { k.t = Math.round(k.t * r); k.a = k.a.map((v) => v / r); k.b = k.b.map((v) => v / r); } s.keys = s.keys.filter((k, i, all) => !i || k.t > all[i - 1].t); } f.frames = frames; f.shots.forEach((s, i) => { const [from, to] = range(f, i); for (const k of s.keys) k.t = Math.max(from, Math.min(to, k.t)); }); return; }
  const last = f.shots.at(-1), was = f.frames - 1; frames = Math.max(frames, last.from + 4); const end = last.keys.at(-1), sticks = last.keys.length > 1 && end.t >= was - 2; f.frames = frames;
  reshape(f, f.shots.length - 1, (keys) => { while (keys.length > 1 && keys.at(sticks ? -2 : -1).t >= frames - 1) keys.splice(sticks ? -2 : -1, 1); if (sticks) keys.at(-1).t = frames - 1; else for (const k of keys) k.t = Math.min(k.t, frames - 1); });
}
export const newFlight = (poses, frames = 480) => { const f = { frames, shots: [{ from: 0, keys: poses.map((pose, i) => ({ t: poses.length > 1 ? Math.round(i / (poses.length - 1) * (frames - 1)) : 0, pose: [...pose], a: ZERO(), b: ZERO() })) }] }; f.shots[0].keys.forEach((_, i, k) => { k[i].pose = unwind(k[i].pose, k[i - 1]?.pose); }); f.shots[0].keys.forEach((_, i, k) => apply(k, i, 'smooth')); return f; };

// ---- The end, which the game covers ------------------------------------------------------------------------
const last = (f) => f.shots.at(-1).keys;
/** The last keyframe when the camera only waits there: it shows the same as the one before. */
export function waiting(f) { const k = last(f), q = k.at(-1), p = k.at(-2); return p && q.t >= f.frames - 2 && hold(p, q, 0) && hold(p, q, 3) && Math.abs(p.pose[6] - q.pose[6]) < 0.1 && Math.abs(p.pose[7] - q.pose[7]) < 0.1 ? q : null; }
/** The last view the camera flies to. */
export const lastView = (f) => (waiting(f) ? last(f).at(-2) : last(f).at(-1));
/** Makes the camera wait at its last view for some frames, when the flight ends sooner. */
export function wait(f, frames) {
  const q = waiting(f), view = lastView(f), end = Math.max(f.frames, Math.ceil(view.t) + 1 + frames); if (end === f.frames && q) return;
  reshape(f, f.shots.length - 1, (keys) => { f.frames = end; if (q) q.t = end - 1; else if (view.t < end - 1) keys.push({ t: end - 1, pose: [...view.pose], a: ZERO(), b: ZERO() }); });
}
/** After a change: where the camera was waiting at the end (q, with the view it had) it goes on waiting, at the last view of now. */
export function keepWaiting(f, q, pose) {
  const k = last(f), p = k.at(-2); if (!p || k.at(-1) !== q || q.pose.some((v, i) => v !== pose[i]) || waiting(f)) return;
  reshape(f, f.shots.length - 1, () => { q.pose = [...p.pose]; });
}
/** Adds a view at a moment, also after the end. When it is the last one, the camera waits there for some frames. */
export function addView(f, t, pose, after) {
  const q = waiting(f), k = last(f), final = t > lastView(f).t; if (final && q) k.splice(k.indexOf(q), 1); if (t > f.frames - 1) f.frames = t + 1; t = setKey(f, t, pose, 1); if (final) wait(f, after); return t;
}
/** Does the camera still move in the last frames? */
export function movesAtEnd(f, frames) { const p = poseAt(f, f.frames - frames), q = poseAt(f, f.frames - 1), size = Math.max(200, far(q, [q[3], q[4], q[5]])); return far(p, q) > size * 0.01 || farAim(p, q) > size * 0.01 || Math.abs(p[7] - q[7]) > 0.5; }
/** Points along the flight of a shot, to draw it. */
export function trail(f, shot, step = 4) { const [from, to] = range(f, shot), out = []; for (let t = from; t < to; t += step) out.push(poseAt(f, t)); out.push(poseAt(f, to)); return out; }
export const copyFlight = (f) => ({ frames: f.frames, end: f.end, shots: f.shots.map((s) => ({ from: s.from, keys: s.keys.map(clone) })) });

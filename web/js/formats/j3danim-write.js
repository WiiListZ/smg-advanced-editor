// Writes joint animations (.bck) and changes their keys. An animation is what parseAnim returns: for
// every joint three tracks (x, y, z) of scale, rotation and movement, each { const } or { keys:
// [frame, value, slope in, slope out][] }.
import { BinaryWriter } from './binary.js';
import { evalTrack } from './j3danim.js';

const PAD = 'This is padding data to alignment.';
const pad = (w, n) => { for (let i = 0; w.pos % n; i++) w.u8(PAD.charCodeAt(i % PAD.length)); };
const sameKeys = (pool, list) => { outer: for (let i = 0; i + list.length <= pool.length; i++) { for (let k = 0; k < list.length; k++) if (pool[i + k] !== list[k]) continue outer; return i; } return -1; };

export function buildBCK(a) {
  // Rotations are 16-bit: angles over half a turn need a coarser step.
  let top = 0; for (const j of a.joints) for (const t of j.r) for (const k of t?.keys || [[0, t?.const || 0, 0, 0]]) for (const x of [k[1], k[2], k[3]]) top = Math.max(top, x < 0 ? -x * 0x7fff / 0x8000 : x);
  let shift = 0; while (top / (Math.PI / 0x8000 * 2 ** shift) > 0x7fff + 0.5 && shift < 8) shift++;
  const unit = Math.PI / 0x8000 * 2 ** shift, S = [], R = [], T = [], w = new BinaryWriter(4096), f32 = (x) => Math.fround(x), s16 = (x) => Math.max(-0x8000, Math.min(0x7fff, Math.round(x / unit)));
  const seen = new Map(), put = (pool, list) => { const key = `${pool === S ? 's' : pool === R ? 'r' : 't'}${list.join()}`; if (seen.has(key)) return seen.get(key); let i = list.length < 200 && pool.length < 4000 ? sameKeys(pool, list) : -1; if (i < 0) { i = pool.length; pool.push(...list); if (pool.length > 0xffff) throw new Error('This animation has too many keys'); } seen.set(key, i); return i; };
  const track = (t, pool, rest, conv) => {
    if (!t) return [1, put(pool, [conv(rest)]), 0]; if (!t.keys || t.keys.length === 1) return [1, put(pool, [conv(t.keys ? t.keys[0][1] : t.const)]), 0];
    const both = t.keys.some((k) => conv(k[2]) !== conv(k[3])), list = t.keys.flatMap((k) => { const time = pool === R ? Math.round(k[0]) : f32(k[0]); return both ? [time, conv(k[1]), conv(k[2]), conv(k[3])] : [time, conv(k[1]), conv(k[2])]; }); return [t.keys.length, put(pool, list), both ? 1 : 0];
  };
  const table = a.joints.flatMap((j) => [0, 1, 2].flatMap((c) => [track(j.s[c], S, 1, f32), track(j.r[c], R, 0, s16), track(j.t[c], T, 0, f32)]));
  w.str('J3D1bck1'); w.u32(0); w.u32(1); w.u32(0xffffffff); w.u32(0xffffffff); w.u32(0xffffffff); w.u32(0xffffffff);
  w.str('ANK1'); w.u32(0); w.u8(a.loop); w.u8(shift); w.s16(a.duration); w.u16(a.joints.length); w.u16(S.length); w.u16(R.length); w.u16(T.length); const at = w.pos; for (let i = 0; i < 4; i++) w.u32(0);
  const mark = (i, align) => { pad(w, align); w.patchU32(at + i * 4, w.pos - 0x20); };
  mark(0, 32); for (const x of table) for (const v of x) w.u16(v);
  mark(1, 32); for (const v of S) w.f32(v); mark(2, 32); for (const v of R) w.s16(v); mark(3, 32); for (const v of T) w.f32(v); pad(w, 32);
  w.patchU32(8, w.size); w.patchU32(0x24, w.size - 0x20); return w.toUint8Array();
}

// ---- Keys --------------------------------------------------------------------------------------------
const copy = (t) => (t ? (t.keys ? { keys: t.keys.map((k) => [...k]) } : { const: t.const }) : null);
export const copyAnim = (a) => ({ ...a, joints: a.joints.map((j) => ({ s: j.s.map(copy), r: j.r.map(copy), t: j.t.map(copy) })) });
/** Every frame where a joint has a key, in order. */
export const keyFrames = (j) => [...new Set([...j.s, ...j.r, ...j.t].flatMap((t) => (t?.keys && t.keys.length > 1 ? t.keys.map((k) => k[0]) : [])))].sort((a, b) => a - b);
// Smooth: the slope at a key follows its neighbours, flat at the ends and at turning points.
function smooth(keys, loop, length) {
  const n = keys.length; keys.forEach((k, i) => {
    let a = keys[i - 1], b = keys[i + 1]; if (loop && n > 2 && keys[0][0] === 0 && keys[n - 1][0] === length && Math.abs(keys[0][1] - keys[n - 1][1]) < 1e-4) { if (i === 0) a = [keys[n - 2][0] - length, keys[n - 2][1]]; if (i === n - 1) b = [keys[1][0] + length, keys[1][1]]; }
    const s = a && b && (k[1] - a[1]) * (b[1] - k[1]) > 0 ? (b[1] - a[1]) / (b[0] - a[0]) : 0; k[2] = k[3] = s;
  });
}
/** Sets a value of a joint at a frame. kind: s, r or t; axis: 0-2. */
export function setKey(a, joint, kind, axis, frame, value) {
  const j = a.joints[joint], t = j[kind][axis], rest = kind === 's' ? 1 : 0; frame = Math.round(frame);
  if (!t?.keys || t.keys.length < 2) { const v = t ? (t.keys ? t.keys[0][1] : t.const) : rest; if (v === value) return; if (a.duration < 1) { j[kind][axis] = { const: value }; return; } const keys = [[0, v, 0, 0], [a.duration, v, 0, 0]]; const at = keys.findIndex((k) => k[0] === frame); if (at >= 0) keys[at][1] = value; else keys.splice(1, 0, [frame, value, 0, 0]); if (frame === 0 || frame === a.duration) if (a.loop === 2) keys[0][1] = keys[1][1] = value; smooth(keys, a.loop === 2, a.duration); j[kind][axis] = keys.every((k) => k[1] === value) ? { const: value } : { keys }; return; }
  const at = t.keys.findIndex((k) => Math.abs(k[0] - frame) < 0.5), first = t.keys[0], last = t.keys.at(-1), joined = a.loop === 2 && first[0] === 0 && last[0] === a.duration && Math.abs(first[1] - last[1]) < 1e-4;
  if (at >= 0) { t.keys[at][1] = value; if (joined && (at === 0 || at === t.keys.length - 1)) first[1] = last[1] = value; /* a loop stays closed */ } else { const i = t.keys.findIndex((k) => k[0] > frame); t.keys.splice(i < 0 ? t.keys.length : i, 0, [frame, value, 0, 0]); }
  // Only the slopes around the new value change.
  const i = t.keys.findIndex((k) => Math.abs(k[0] - frame) < 0.5), near = t.keys.map((k) => [...k]); smooth(near, a.loop === 2, a.duration); for (const k of [i - 1, i, i + 1]) if (near[k]) t.keys[k] = near[k];
}
export function removeKeys(a, joint, frame) { const j = a.joints[joint]; for (const kind of ['s', 'r', 't']) j[kind].forEach((t, c) => { if (!t?.keys) return; const keys = t.keys.filter((k) => Math.abs(k[0] - frame) >= 0.5); if (keys.length === t.keys.length) return; j[kind][c] = keys.length > 1 ? { keys } : { const: keys[0]?.[1] ?? t.keys[0][1] }; }); }
export function moveKeys(a, joint, from, to) { to = Math.max(0, Math.min(a.duration, Math.round(to))); const j = a.joints[joint]; for (const kind of ['s', 'r', 't']) for (const t of j[kind]) { const k = t?.keys?.find((x) => Math.abs(x[0] - from) < 0.5); if (!k || t.keys.some((x) => x !== k && Math.abs(x[0] - to) < 0.5)) continue; k[0] = to; t.keys.sort((x, y) => x[0] - y[0]); smooth(t.keys, a.loop === 2, a.duration); } }
/** Longer or shorter, everything slower or faster with it. */
export function retime(a, duration) { const f = duration / Math.max(1, a.duration); a.duration = Math.round(duration); for (const j of a.joints) for (const kind of ['s', 'r', 't']) for (const t of j[kind]) t?.keys?.forEach((k) => { k[0] = kind === 'r' ? Math.round(k[0] * f) : k[0] * f; k[2] /= f; k[3] /= f; }); }
/** A copy of a colour or texture animation that finds nothing to change: its materials get names no model has. For a model that was replaced: the game still starts it, and must find it. */
export function muteAnim(data) {
  const out = data.slice(), v = new DataView(out.buffer, out.byteOffset, out.byteLength), b = 0x20, text = (o) => { let e = o; while (e < out.length && out[e]) e++; return e; };
  for (let at = b + 0x10, first = out.length; at + 4 <= Math.min(first, b + 0x60); at += 4) {
    const t = b + v.getUint32(at); if (t <= b || t + 4 > out.length) continue; first = Math.min(first, t); const n = v.getUint16(t); if (v.getUint16(t + 2) !== 0xffff || !n || n > 500 || t + 4 + n * 4 > out.length || v.getUint16(t + 6) !== 4 + n * 4) continue;
    for (let i = 0; i < n; i++) { const o = t + v.getUint16(t + 4 + i * 4 + 2), end = text(o); if (o >= out.length || out[o] === 0x7e) continue; out[o] = 0x7e; let h = 0; for (let k = o; k < end; k++) h = (h * 3 + (out[k] << 24 >> 24)) & 0xffff; v.setUint16(t + 4 + i * 4, h); }
  }
  return out;
}
/** An animation in which nothing moves yet. */
export const newBCK = (joints, duration = 120) => ({ type: 'bck', loop: 2, duration, joints: joints.map((j) => ({ s: j.scale.map((x) => ({ const: x })), r: j.rotation.map((x) => ({ const: x })), t: j.translation.map((x) => ({ const: x })) })) });
export const valueAt = (a, joint, kind, axis, frame, rest) => evalTrack(a.joints[joint]?.[kind][axis], frame, rest);

// J3D animations: BCK (joints), BTK (texture movement), BRK (TEV colours), BTP (texture changes), BVA (parts shown or hidden).
const dec = new TextDecoder('shift_jis');
export const LOOP = { 0: 'Once', 1: 'Once, back to the start', 2: 'Loop', 3: 'Back and forth once', 4: 'Back and forth' };

/** Only the kind, the length and how it repeats: { type, loop, duration }. */
export function animHead(d) { if (String.fromCharCode(...d.subarray(0, 4)) !== 'J3D1') throw new Error('Not a J3D animation'); return { type: String.fromCharCode(...d.subarray(4, 7)), loop: d[0x28], duration: new DataView(d.buffer, d.byteOffset, d.byteLength).getInt16(0x2a) }; }
export function parseAnim(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), magic = String.fromCharCode(...d.subarray(0, 8)), b = 0x20;
  if (!magic.startsWith('J3D1')) throw new Error('Not a J3D animation');
  const u16 = (o) => v.getUint16(o), s16 = (o) => v.getInt16(o), u32 = (o) => v.getUint32(o), f32 = (o) => v.getFloat32(o);
  const names = (at) => { const out = []; for (let i = 0, n = u16(at); i < n; i++) { const o = at + u16(at + 4 + i * 4 + 2); let e = o; while (d[e]) e++; out.push(dec.decode(d.subarray(o, e))); } return out; };
  const head = { type: magic.slice(4, 7), loop: d[b + 8], duration: s16(b + 10), loopAt: b + 8 };
  // A track: { const } or { keys: [frame, value, tangentIn, tangentOut][] }
  const track = (o, read) => {
    const n = u16(o), first = u16(o + 2), both = u16(o + 4);
    if (n === 0) return null;
    if (n === 1) return { const: read(first) };
    const stride = both ? 4 : 3, keys = [];
    for (let i = 0; i < n; i++) { const k = first + i * stride; keys.push([read(k, true), read(k + 1), read(k + 2, false, true), read(k + (both ? 3 : 2), false, true)]); }
    return { keys };
  };
  const reader = { f32: (base) => (i) => f32(base + i * 4), s16: (base, scale) => (i, time) => s16(base + i * 2) * (time ? 1 : scale) };
  if (head.type === 'bck') {
    const k = Math.PI / 0x8000 * 2 ** d[b + 9], n = u16(b + 12), J = b + u32(b + 0x14), S = reader.f32(b + u32(b + 0x18)), R = reader.s16(b + u32(b + 0x1c), k), T = reader.f32(b + u32(b + 0x20));
    head.joints = Array.from({ length: n }, (_, i) => { const o = J + i * 0x36; return { s: [0, 1, 2].map((c) => track(o + c * 18, S)), r: [0, 1, 2].map((c) => track(o + c * 18 + 6, R)), t: [0, 1, 2].map((c) => track(o + c * 18 + 12, T)) }; });
  } else if (head.type === 'btk') {
    const k = Math.PI / 0x8000 * 2 ** d[b + 9], n = u16(b + 12) / 3, A = b + u32(b + 0x14), N = names(b + u32(b + 0x1c)), S = reader.f32(b + u32(b + 0x28)), R = reader.s16(b + u32(b + 0x2c), k), T = reader.f32(b + u32(b + 0x30));
    head.entries = Array.from({ length: n }, (_, i) => { const o = A + i * 0x36, c = (x) => ({ s: track(o + x * 18, S), r: track(o + x * 18 + 6, R), t: track(o + x * 18 + 12, T) }); const X = c(0), Y = c(1), Z = c(2); return { material: N[i], slot: d[b + u32(b + 0x20) + i], center: [f32(b + u32(b + 0x24) + i * 12), f32(b + u32(b + 0x24) + i * 12 + 4)], scale: [X.s, Y.s], rotation: Z.r, translation: [X.t, Y.t] }; });
  } else if (head.type === 'brk') {
    const list = (count, entries, nameAt, values) => { if (!count) return []; const N = names(b + u32(nameAt)), R = [0, 1, 2, 3].map((c) => reader.s16(b + u32(values + c * 4), 1 / 255)); return Array.from({ length: count }, (_, i) => { const o = b + u32(entries) + i * 0x1c; return { material: N[i], index: d[o + 0x18], c: [0, 1, 2, 3].map((x) => track(o + x * 6, R[x])) }; }); };
    head.regs = list(u16(b + 12), b + 0x20, b + 0x30, b + 0x38); head.konst = list(u16(b + 14), b + 0x24, b + 0x34, b + 0x48);
  } else if (head.type === 'btp') {
    const n = u16(b + 12), E = b + u32(b + 0x10), I = b + u32(b + 0x14), N = names(b + u32(b + 0x1c));
    head.entries = Array.from({ length: n }, (_, i) => { const o = E + i * 8; return { material: N[i], slot: d[o + 4], frames: Array.from({ length: u16(o) }, (_, f) => u16(I + (u16(o + 2) + f) * 2)) }; });
  } else if (head.type === 'bva') {
    const n = u16(b + 12), E = b + u32(b + 0x10), I = b + u32(b + 0x14);
    head.shapes = Array.from({ length: n }, (_, i) => Array.from({ length: u16(E + i * 4) }, (_, f) => d[I + u16(E + i * 4 + 2) + f] !== 0));
  }
  return head;
}
export function evalTrack(t, frame, fallback) {
  if (!t) return fallback;
  if (!t.keys) return t.const;
  const K = t.keys;
  if (frame <= K[0][0]) return K[0][1];
  if (frame >= K.at(-1)[0]) return K.at(-1)[1];
  let i = 1; while (K[i][0] < frame) i++;
  const a = K[i - 1], b = K[i], len = b[0] - a[0], x = (frame - a[0]) / len, x2 = x * x, x3 = x2 * x;
  return (2 * x3 - 3 * x2 + 1) * a[1] + (x3 - 2 * x2 + x) * len * a[3] + (-2 * x3 + 3 * x2) * b[1] + (x3 - x2) * len * b[2];
}
// Frame shown after `time` frames, following the animation's own repeat mode.
export function animFrame(a, time) {
  const n = Math.max(1, a.duration);
  if (a.loop === 2) return time % n;
  if (a.loop === 4) { const x = time % (n * 2); return x < n ? x : n * 2 - x; }
  if (a.loop === 3) return time < n ? time : Math.max(0, n * 2 - time);
  return Math.min(time, n);
}
export const bckLocal = (bck, frame) => (i, joint) => {
  const j = bck.joints[i];
  if (!j) return joint;
  const at = (l, d) => l.map((t, c) => evalTrack(t, frame, d[c]));
  return { scale: at(j.s, joint.scale), rotation: at(j.r, joint.rotation), translation: at(j.t, joint.translation) };
};

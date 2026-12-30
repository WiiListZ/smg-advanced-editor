// Camera animations (.canm): the intro of every star and the cameras of cutscenes.
//
// Eight tracks (where the camera is, the point it looks at, roll in degrees, field of view in degrees),
// each with its own keys. A key is { t, v, a, b }: time in frames (60 a second), value, and how fast the
// value changes there per frame, arriving (a) and leaving (b). Files of the type "CANM" hold one value for
// every frame instead of keys; they are read as keys joined by straight lines.

export const TRACKS = ['px', 'py', 'pz', 'tx', 'ty', 'tz', 'roll', 'fov'];
const RATE = 30; // the file writes slopes for 30 frames
const END = [0x3dcccccd, 0x49742400]; // two values that close the list of every file; the game does not read them

export const isCANM = (d) => d?.length > 0x20 && String.fromCharCode(...d.subarray(0, 4)) === 'ANDO' && /^C(KAN|ANM)$/.test(String.fromCharCode(...d.subarray(4, 8)));

/** { frames, baked, end, tracks: { px: [{ t, v, a, b }], … } } */
export function parseCANM(data) {
  if (!isCANM(data)) throw new Error('This is not a camera animation');
  const d = new DataView(data.buffer, data.byteOffset, data.byteLength), keyed = data[5] === 0x4b, frames = d.getUint32(0x18), base = 0x20 + d.getUint32(0x1c) + 4, f = (i) => d.getFloat32(base + i * 4), tracks = {};
  TRACKS.forEach((name, n) => {
    const at = 0x20 + n * (keyed ? 12 : 8), count = d.getUint32(at), first = d.getUint32(at + 4), split = keyed && d.getUint32(at + 8) !== 0, keys = [];
    if (!keyed) for (let i = 0; i < count; i++) { const v = f(first + i), a = i ? v - f(first + i - 1) : 0, b = i < count - 1 ? f(first + i + 1) - v : 0; keys.push({ t: i, v, a, b }); }
    else if (count === 1) keys.push({ t: 0, v: f(first), a: 0, b: 0 });
    else for (let i = 0; i < count; i++) { const k = first + i * (split ? 4 : 3), a = f(k + 2) / RATE; keys.push({ t: f(k), v: f(k + 1), a, b: split ? f(k + 3) / RATE : a }); }
    tracks[name] = keys;
  });
  const size = d.getUint32(base - 4), end = keyed && size >= 8 && base + size <= data.byteLength ? [d.getUint32(base + size - 8), d.getUint32(base + size - 4)] : END;
  return { frames, baked: !keyed, end, tracks };
}

export function buildCANM(anim) {
  const values = [], heads = [], seen = new Map();
  for (const name of TRACKS) {
    const keys = anim.tracks[name], split = keys.length > 1 && keys.some((k) => Math.fround(k.a * RATE) !== Math.fround(k.b * RATE));
    const list = keys.length === 1 ? [keys[0].v] : keys.flatMap((k) => (split ? [k.t, k.v, k.a * RATE, k.b * RATE] : [k.t, k.v, k.a * RATE])), id = `${keys.length}|${list.map(Math.fround)}`;
    if (!seen.has(id)) { seen.set(id, values.length); values.push(...list); }
    heads.push([keys.length, seen.get(id), split ? 1 : 0]);
  }
  const size = (values.length + 2) * 4, out = new Uint8Array(0x20 + 96 + 4 + size + 4), d = new DataView(out.buffer);
  out.set([...'ANDOCKAN'].map((c) => c.charCodeAt(0))); [1, 0, 1, 4, anim.frames, 96].forEach((v, i) => d.setUint32(8 + i * 4, v));
  heads.forEach((h, n) => h.forEach((v, i) => d.setUint32(0x20 + n * 12 + i * 4, v)));
  d.setUint32(0x80, size); values.forEach((v, i) => d.setFloat32(0x84 + i * 4, v));
  (anim.end || END).forEach((v, i) => d.setUint32(0x84 + (values.length + i) * 4, v)); d.setUint32(out.length - 4, 0xffffffff);
  return out;
}

/** The value of one track at a frame, as the game works it out. */
export function valueAt(keys, frame) {
  if (keys.length === 1 || frame <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1]; if (frame >= last.t) return last.v;
  let lo = 0, hi = keys.length; while (lo < hi) { const m = (lo + hi) >> 1; if (keys[m].t <= frame) lo = m + 1; else hi = m; }
  const p = keys[lo - 1], q = keys[lo], n = q.t - p.t, x = (frame - p.t) / n, x2 = x * x, x3 = x2 * x;
  return p.v * (2 * x3 - 3 * x2 + 1) + q.v * (3 * x2 - 2 * x3) + p.b * n * (x3 - 2 * x2 + x) + q.a * n * (x3 - x2);
}

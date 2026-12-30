// Sounds that go with an animation (.bas): kept beside the movement (.bck) with the same name, and
// played together with it. Each one says which effect, from which frame, how loud and how high.
export const GOES_ON = 0x40, STOPS_AT_END = 0x10, STOPS_WITH = 4, STOPS_STILL = 0x20, NOT_FORWARD = 2, NOT_BACKWARD = 1, ONE_LOOP = 8, SOME_LOOPS = 0x80;
const SIZE = 32;
/** [{ id, start, end, pitch, flags, volume, pitchBySpeed, loop, pan, volumeBySpeed, loops, rest }], frames of the animation. id: group and place of the effect. */
export function parseBAS(data) {
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength), n = data.length >= 8 ? v.getUint16(0) : 0; if (8 + n * SIZE > data.length) throw new Error('Not a list of sounds of an animation');
  return Array.from({ length: n }, (_, i) => { const o = 8 + i * SIZE; return { id: v.getUint32(o), start: v.getFloat32(o + 4), end: v.getFloat32(o + 8), pitch: v.getFloat32(o + 12), flags: v.getUint32(o + 16), volume: data[o + 20], pitchBySpeed: v.getInt8(o + 21), loop: data[o + 22], pan: data[o + 23], volumeBySpeed: v.getInt8(o + 24), loops: data[o + 25], rest: data.slice(o + 26, o + SIZE) }; });
}
export function buildBAS(list) {
  // The game looks for the first one to play from the start: they stand in the order they are heard.
  const s = list.map((x, i) => [x, i]).sort((a, b) => a[0].start - b[0].start || a[1] - b[1]).map(([x]) => x), out = new Uint8Array(8 + s.length * SIZE), v = new DataView(out.buffer); v.setUint16(0, s.length);
  s.forEach((x, i) => { const o = 8 + i * SIZE; v.setUint32(o, x.id); v.setFloat32(o + 4, x.start); v.setFloat32(o + 8, x.end); v.setFloat32(o + 12, x.pitch); v.setUint32(o + 16, x.flags); out[o + 20] = x.volume; v.setInt8(o + 21, x.pitchBySpeed); out[o + 22] = x.loop; out[o + 23] = x.pan; v.setInt8(o + 24, x.volumeBySpeed); out[o + 25] = x.loops; if (x.rest) out.set(x.rest, o + 26); });
  return out;
}
export const newBasSound = (id, start = 0, goesOn = false, end = start) => ({ id, start, end: goesOn ? end : start, pitch: 1, flags: goesOn ? GOES_ON | STOPS_STILL : 0, volume: 127, pitchBySpeed: 0, loop: 0, pan: 64, volumeBySpeed: 0, loops: 0, rest: null });

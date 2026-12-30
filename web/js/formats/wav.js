// Plain WAV files (16-bit), with the repeating part kept in the "smpl" chunk many programs read.
export function buildWAV({ pcm, rate, loop = null }) {
  const n = pcm[0].length, c = pcm.length, bytes = n * c * 2, out = new Uint8Array(44 + bytes + (loop ? 68 : 0)), v = new DataView(out.buffer), tag = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  tag(0, 'RIFF'); v.setUint32(4, out.length - 8, true); tag(8, 'WAVE'); tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, Math.round(rate), true); v.setUint32(28, Math.round(rate) * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, bytes, true);
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2) v.setInt16(o, pcm[k][i], true);
  if (loop) { const o = 44 + bytes; tag(o, 'smpl'); v.setUint32(o + 4, 60, true); v.setUint32(o + 16, Math.round(1e9 / rate), true); v.setUint32(o + 20, 60, true); v.setUint32(o + 36, 1, true); v.setUint32(o + 52, loop[0], true); v.setUint32(o + 56, Math.max(loop[0], loop[1] - 1), true); }
  return out;
}

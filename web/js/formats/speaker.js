// Sounds of the small speaker of the Wii Remote (AudioRes/SpkRes/SpkRes.arc): a table with their names and
// volumes (spktable.bct) and the recordings (spkwave.csw), plain samples at 6000 a second.
export const SPEAKER_RATE = 6000;
const view = (d) => new DataView(d.buffer, d.byteOffset, d.byteLength), up = (n) => (n + 31) & ~31, text = (d, o) => { let s = ''; while (d[o]) s += String.fromCharCode(d[o++]); return s; };
/** [{ index, name, at, wave, volume }]: at is where its row is in the table. */
export function parseSpeakerTable(d) {
  const v = view(d), n = v.getUint32(0), rows = v.getUint32(4), names = v.getUint32(8);
  return Array.from({ length: n }, (_, i) => { const at = rows + i * 8; return { index: i, at, wave: v.getUint16(at), volume: d[at + 2], name: text(d, v.getUint32(names + i * 4)) }; });
}
/** [{ pcm, loop: [from, to] | null }] */
export function parseSpeakerWaves(d) {
  const v = view(d), n = v.getUint32(4);
  return Array.from({ length: n }, (_, i) => { const o = v.getUint32(8 + i * 4), bytes = v.getUint32(o), a = v.getInt32(o + 4), b = v.getInt32(o + 8), pcm = new Int16Array(bytes >> 1); for (let k = 0; k < pcm.length; k++) pcm[k] = v.getInt16(o + 12 + k * 2); return { pcm, loop: a >= 0 && b > a ? [a, b] : null, marks: [a, b] }; });
}
export function buildSpeakerWaves(waves) {
  const head = up(8 + waves.length * 4), at = []; let end = head; for (const w of waves) { at.push(end); end += up(12 + w.pcm.length * 2); }
  const d = new Uint8Array(end), v = view(d); v.setUint32(0, end); v.setUint32(4, waves.length);
  waves.forEach((w, i) => { const o = at[i], [a, b] = w.marks || w.loop || [-1, -1]; v.setUint32(8 + i * 4, o); v.setUint32(o, w.pcm.length * 2); v.setInt32(o + 4, a); v.setInt32(o + 8, b); w.pcm.forEach((x, k) => v.setInt16(o + 12 + k * 2, x)); });
  return d;
}
/** Samples of any rate as the speaker plays them: one channel, 6000 a second. */
export function forSpeaker(pcm, rate) {
  const n = Math.max(1, Math.floor(pcm[0].length * SPEAKER_RATE / rate)), out = new Int16Array(n), step = rate / SPEAKER_RATE;
  for (let i = 0; i < n; i++) { const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(pcm[0].length, Math.floor((i + 1) * step))); let s = 0; for (const c of pcm) for (let k = a; k < b; k++) s += c[k] || 0; out[i] = Math.round(s / ((b - a) * pcm.length)); }
  return out;
}

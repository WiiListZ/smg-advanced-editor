// A song made audible: a click at each beat and the notes of each chord, over the music it belongs to.
import { Harmony } from '../formats/chords.js';
import { beatsOf, timeAt } from './songs.js';

/** pcm: the music, at `rate`. beats, chords: what to add. Gives two channels of the same length. */
export function guideOver(pcm, rate, song, { beats = true, chords = true } = {}) {
  const n = pcm[0].length, sum = new Float32Array(n), times = beatsOf(song), end = Math.min(n, Math.round((song.loop ? song.loop[1] : song.length) * rate)), under = chords ? 0.62 : beats ? 0.8 : 1;
  // A sine that turns by itself: one multiplication for each sample.
  const tone = (from, to, hz, loud, fall) => { const w = 2 * Math.PI * hz / rate, k = 2 * Math.cos(w), rise = Math.round(rate * 0.008), stop = Math.min(to, n), out = Math.round(rate * 0.03), drop = Math.exp(-1 / (fall * rate)); let a = 0, b = -Math.sin(w), v = loud; for (let i = Math.max(0, from), j = 0; i < stop; i++, j++) { const x = k * a - b; b = a; a = x; sum[i] += x * v * (j < rise ? j / rise : 1) * (stop - i < out ? (stop - i) / out : 1); v *= drop; } };
  if (chords) song.chords.forEach((c, i) => {
    const h = new Harmony(c.chord, { up: [], down: [] }), from = i ? timeAt(song, c.at) : 0, to = song.chords[i + 1] ? timeAt(song, song.chords[i + 1].at) : end / rate, notes = [48 + h.bass, ...h.tones.map((x) => 60 + x)], bars = [from, ...times.filter((t, k) => ((k - song.down) % 4 + 4) % 4 === 0 && t > from + 0.2 && t < to - 0.2)];
    bars.forEach((t, k) => { for (const key of notes) { const hz = 440 * 2 ** ((key - 69) / 12), a = Math.round(t * rate), b = Math.round((bars[k + 1] ?? to) * rate); tone(a, Math.min(b, end), hz, key < 60 ? 2600 : 1700, 1.1); tone(a, Math.min(b, end), hz * 2, key < 60 ? 1100 : 380, 0.6); } });
  });
  if (beats) times.forEach((t, i) => { const bar = ((i - song.down) % 4 + 4) % 4 === 0, from = Math.round(t * rate); tone(from, Math.min(end, from + Math.round(rate * 0.05)), bar ? 2200 : 1500, bar ? 12000 : 7500, 0.012); });
  return [0, 1].map((c) => { const x = pcm[Math.min(c, pcm.length - 1)], out = new Int16Array(n); for (let i = 0; i < n; i++) { const v = x[i] * under + sum[i]; out[i] = v > 32767 ? 32767 : v < -32768 ? -32768 : v; } return out; });
}

// Listening to a piece of music: where its beats fall and which chords it has, so that the effects of the game
// can follow music that nobody wrote notes for. Everything is measured on the sound itself: the beat from where
// notes begin, the chords from which of the twelve notes sound during each beat.
const mod = (n, m = 12) => ((n % m) + m) % m;

// ---- Spectra
/** Magnitudes of the first half of the spectrum of n values (a power of two). */
function spectrum(n) {
  const re = new Float32Array(n), im = new Float32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2), order = new Uint32Array(n), win = new Float32Array(n), bits = Math.log2(n);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); } for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); order[i] = r; win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); }
  return (x, at, out) => {
    for (let i = 0; i < n; i++) { re[order[i]] = (x[at + i] || 0) * win[i]; im[i] = 0; }
    for (let size = 2; size <= n; size *= 2) { const half = size / 2, step = n / size; for (let i = 0; i < n; i += size) for (let k = 0, t = 0; k < half; k++, t += step) { const a = i + k, b = a + half, r = re[b] * cos[t] - im[b] * sin[t], m = re[b] * sin[t] + im[b] * cos[t]; re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m; } }
    for (let i = 0; i < n / 2; i++) out[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]); return out;
  };
}
/** One value in every `by`, after taking away what is too high for that. */
function thin(x, by) {
  const half = by * 8, taps = Array.from({ length: half * 2 + 1 }, (_, i) => { const t = i - half; return (t ? Math.sin(Math.PI * t / by * 0.9) / (Math.PI * t) : 0.9 / by) * (0.5 + 0.5 * Math.cos(Math.PI * t / (half + 1))); }), out = new Float32Array(Math.floor(x.length / by));
  for (let i = 0; i < out.length; i++) { let s = 0; const at = i * by - half; for (let k = 0; k < taps.length; k++) s += (x[at + k] || 0) * taps[k]; out[i] = s; } return out;
}

// ---- The beat
const FPS = 100;
/** How much begins at each hundredth of a second. */
function onsets(x, rate) {
  const n = 1024, fft = spectrum(n), mags = new Float32Array(n / 2), count = Math.max(1, Math.floor(x.length / rate * FPS)), edges = Array.from({ length: 33 }, (_, i) => Math.round(2 + (n / 2 - 3) * (Math.exp(i / 32 * 3.4) - 1) / (Math.exp(3.4) - 1))), hist = [], out = new Float32Array(count), low = new Float32Array(count);
  for (let f = 0; f < count; f++) {
    fft(x, Math.round(f * rate / FPS) - n / 2, mags); const bands = new Float32Array(32); for (let b = 0; b < 32; b++) { let s = 0; const a = edges[b], z = Math.max(a + 1, edges[b + 1]); for (let i = a; i < z; i++) s += mags[i]; bands[b] = Math.log1p(20 * s / (z - a)); }
    hist.push(bands); if (f > 2) { const old = hist[f - 3]; let s = 0, l = 0; for (let b = 0; b < 32; b++) { const d = bands[b] - Math.max(old[b], 0); if (d > 0) { s += d; if (b < 5) l += d; } } out[f] = s; low[f] = l; } if (f > 8) hist[f - 8] = null;
  }
  // What stands out of the second around it.
  const flat = (v) => { const r = new Float32Array(count), w = FPS / 2; let s = 0; for (let i = -w; i < count; i++) { if (i + w < count) s += v[i + w]; if (i - w - 1 >= 0) s -= v[i - w - 1]; if (i >= 0) r[i] = Math.max(0, v[i] - s / (2 * w + 1)); } let sum = 0; for (const y of r) sum += y * y; const k = 1 / (Math.sqrt(sum / count) || 1); return r.map((y) => y * k); };
  const a = flat(out), b = flat(low); return { env: a.map((v, i) => v + 0.5 * b[i]), low: b };
}
const at = (v, t) => { const i = Math.floor(t), k = t - i; return i < 0 || i + 1 >= v.length ? 0 : v[i] * (1 - k) + v[i + 1] * k; };
/** The even grid of beats that falls best on the onsets, with a period near this one: { period, first, score } in frames. */
function fitGrid(env, period, spread = 0.015) {
  let best = { period, first: 0, score: -1 }; const beats = env.length / period, search = (centre, wide, step, phases, around = null) => {
    for (let p = centre - wide; p <= centre + wide + 1e-9; p += step) for (let k = 0; k < phases; k++) { const f = around === null ? k * p / phases : around + (k - phases / 2) * 0.25; let s = 0, n = 0; for (let t = f; t < env.length; t += p) { s += at(env, t); n++; } s /= n || 1; if (s > best.score) best = { period: p, first: f, score: s }; }
  };
  const step = Math.max(0.002, 1.2 / beats); search(period, period * spread, step, Math.max(12, Math.round(period / 1.5))); const b = best; search(b.period, step, step / 6, 24, b.first); best.first = mod(best.first, best.period); return best;
}
/** Beats a minute between which a beat is looked for, and the one that is likeliest when nothing else tells. */
const SLOW = 52, FAST = 225, USUAL = 129;
// How much a piece is like itself after so many beats: at the right tempo most after one, two and four.
const REPEATS = [[0.25, -0.2], [1, 0.55], [1.5, 0.24], [2, 0.53], [3, 0.2], [4, 0.59]];
function again(v) { const n = v.length, most = Math.min(n >> 1, Math.ceil(FPS * 60 / SLOW * 4.2)), out = new Float32Array(most); let zero = 0; for (const x of v) zero += x * x; for (let l = 1; l < most; l++) { let s = 0; for (let i = l; i < n; i++) s += v[i] * v[i - l]; out[l] = s / (n - l) * n / (zero || 1); } return out; }
function tempoOf(env, low) {
  const acf = again(env), deep = again(low);
  const found = []; for (let bpm = SLOW; bpm <= FAST; bpm *= 1.004) { const p = FPS * 60 / bpm; let s = 0; for (const [k, w] of REPEATS) s += w * peak(acf, p * k, Math.max(1, p * k * 0.004)); found.push({ bpm, score: s + 0.19 * peak(deep, p * 4, Math.max(1, p * 0.016)) - 0.64 * Math.log2(bpm / USUAL) ** 2 }); }
  const tops = found.filter((x, i) => x.score >= (found[i - 1]?.score ?? -1) && x.score > (found[i + 1]?.score ?? -1)).sort((a, b) => b.score - a.score); return tops.slice(0, 5);
}
const peak = (v, t, w) => { let m = 0; for (let k = -w; k <= w; k += Math.max(0.5, w / 3)) m = Math.max(m, at(v, t + k)); return m; };
/** The beats one by one, for music that does not keep an even time. */
function follow(env, period) {
  const n = env.length, score = new Float32Array(n), from = new Int32Array(n).fill(-1), a = Math.round(period * 0.7), b = Math.round(period * 1.4), cost = Float32Array.from({ length: b + 1 }, (_, d) => (d < a ? 0 : -9 * Math.log2(d / period) ** 2 * 10));
  for (let i = 0; i < n; i++) { let m = 0, w = -1; for (let d = a; d <= b && d <= i; d++) { const s = score[i - d] + cost[d]; if (s > m) { m = s; w = i - d; } } score[i] = env[i] + m; from[i] = w; }
  let i = n - 1; for (let k = Math.max(0, n - b); k < n; k++) if (score[k] > score[i]) i = k; const out = []; for (; i >= 0; i = from[i]) out.unshift(i); return out;
}

// ---- Chords
const LOW = 28, NOTES = 72; // from the E of a bass guitar, six octaves
/** How strongly each note sounds in each beat, without the overtones of the lower ones: [Float32Array(NOTES)]. */
function notesOf(x, rate, beats, step) {
  const n = 8192, half = 4096, big = spectrum(n), small = spectrum(half), mb = new Float32Array(n / 2), ms = new Float32Array(half / 2), length = x.length / rate, freq = (k) => 440 * 2 ** ((k - 69) / 12);
  // How far the instruments are from the usual pitch, from where the peaks stand between two notes.
  let re = 0, im = 0; for (let t = 0; t < length; t += Math.max(0.25, length / 200)) { big(x, Math.round(t * rate) - n / 2, mb); for (let i = 60; i < n / 2 - 1; i++) if (mb[i] > mb[i - 1] && mb[i] > mb[i + 1]) { const f = i + 0.5 * (mb[i - 1] - mb[i + 1]) / (mb[i - 1] - 2 * mb[i] + mb[i + 1]), key = 69 + 12 * Math.log2(f * rate / n / 440); if (key > 50 && key < 90) { re += mb[i] * Math.cos(2 * Math.PI * key); im += mb[i] * Math.sin(2 * Math.PI * key); } } } const tune = Math.atan2(im, re) / (2 * Math.PI);
  const range = (k, size) => { const c = freq(k + tune) * size / rate, w = Math.max(1, c * 0.026); return [c, w]; }, rows = [], pull = (mags, size, k) => { const [c, w] = range(k, size); let s = 0; for (let i = Math.max(1, Math.ceil(c - w)); i <= c + w && i < size / 2; i++) s = Math.max(s, mags[i]); return s; };
  const all = NOTES + 24, dict = Array.from({ length: NOTES }, (_, k) => { const v = new Float32Array(all); for (let h = 1; h <= 12; h++) { const j = k + Math.round(12 * Math.log2(h)); if (j < all) v[j] += 0.72 ** (h - 1); } let s = 0; for (const y of v) s += y * y; return v.map((y) => y / Math.sqrt(s)); }), gram = dict.map((a) => dict.map((b) => { let s = 0; for (let i = 0; i < all; i++) s += a[i] * b[i]; return s; }));
  const frames = new Map(), frame = (f) => { if (!frames.has(f)) { const c = Math.round(f * step * rate); big(x, c - n / 2, mb); small(x, c - half / 2, ms); const v = new Float32Array(all); for (let k = 0; k < all; k++) v[k] = k < 24 ? pull(mb, n, LOW + k) * 0.5 : pull(ms, half, LOW + k); frames.set(f, v); if (frames.size > 64) frames.delete(frames.keys().next().value); } return frames.get(f); };
  for (let b = 0; b + 1 < beats.length; b++) {
    const v = new Float32Array(all), f0 = Math.round((beats[b] + 0.04) / step), f1 = Math.max(f0 + 1, Math.round(beats[b + 1] / step)); for (let f = f0; f < f1; f++) { const y = frame(f); for (let k = 0; k < all; k++) v[k] += Math.sqrt(y[k]); }
    // Only what stands out of the notes around: a drum sounds everywhere.
    const w = v.map((y, k) => { let s = 0, c = 0; for (let j = Math.max(0, k - 6); j <= Math.min(all - 1, k + 6); j++) { s += v[j]; c++; } return Math.max(0, y - s / c); });
    const to = dict.map((d) => { let s = 0; for (let i = 0; i < all; i++) s += d[i] * w[i]; return s; }), g = new Float32Array(NOTES).fill(0.1); for (let r = 0; r < 25; r++) { const next = new Float32Array(NOTES); for (let k = 0; k < NOTES; k++) { let s = 1e-6; const row = gram[k]; for (let j = 0; j < NOTES; j++) s += row[j] * g[j]; next[k] = g[k] * to[k] / s; } g.set(next); } rows.push(g);
  }
  return rows;
}
/** The kinds of chord that are looked for: [notes above the root, how likely the kind is]. The numbers of this part were measured on the tracks of both games, whose chords are known. */
const LOOKED = [[[0, 4, 7], 0], [[0, 3, 7], 0], [[0, 4, 7, 10], 0.01], [[0, 3, 7, 10], -0.015], [[0, 4, 7, 11], -0.08], [[0, 5, 7], -0.04], [[0, 2, 7], -0.12], [[0, 3, 6], -0.015], [[0, 3, 6, 9], -0.02], [[0, 4, 8], -0.15], [[0, 3, 6, 10], -0.14], [[0, 4, 7, 9], -0.12]];
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
/** The key that twelve strengths fit best: { root, minor }. */
export function keyOf(chroma) {
  const like = (p, r) => { const c = [...chroma], ma = c.reduce((s, v) => s + v, 0) / 12, mp = p.reduce((s, v) => s + v, 0) / 12; let x = 0, y = 0, z = 0; for (let i = 0; i < 12; i++) { const u = c[mod(i + r)] - ma, v = p[i] - mp; x += u * v; y += u * u; z += v * v; } return x / (Math.sqrt(y * z) || 1); };
  let best = null; for (let r = 0; r < 12; r++) for (const minor of [false, true]) { const s = like(minor ? MINOR : MAJOR, r); if (!best || s > best.s) best = { root: r, minor, s }; } return { root: best.root, minor: best.minor };
}
const even = (v) => { let s = 0; for (const y of v) s += y * y; const k = 1 / (Math.sqrt(s) || 1); return v.map((y) => y * k); };
/** The likeliest row of chords, one for each beat. rows: the notes of each beat; hard: how hard a change is at a beat. */
function chordsOf(rows, hard, key = null) {
  const inKey = key && new Set(SCALES[key.minor ? 'minor' : 'major'].map((n) => mod(n + key.root))), states = []; for (let r = 0; r < 12; r++) for (const [above, likely] of LOOKED) { const notes = above.map((n) => mod(n + r)); states.push({ root: r, notes, extra: likely - (inKey ? 0.038 * notes.filter((n) => !inKey.has(n)).length : 0) }); }
  const seen = rows.map((g) => { const c = new Float32Array(12), b = new Float32Array(12); let loud = 0; g.forEach((v, k) => { const n = mod(LOW + k); c[n] += v ** 0.68 * (k < 12 ? 0.57 : k > 54 ? 0.32 : 1); if (k < 26) b[n] += v * (1 - k / 40); loud += v; }); return { c: even(c), b: even(b), loud }; }), typical = seen.map((s) => s.loud).sort((x, y) => x - y)[seen.length >> 1] || 1;
  const fit = ({ c, b, loud }) => { let all = 0; for (const v of c) all += v; const heard = Math.min(1, loud / typical * 1.5); return Float32Array.from(states, (x) => { let s = 0; for (const n of x.notes) s += c[n]; return heard * (s / Math.sqrt(x.notes.length) - 0.0042 * (all - s) + 0.13 * (b[x.root] + 0.34 * b[x.notes[2]] + 0.25 * b[x.notes[1]]) + x.extra); }); };
  const n = rows.length, S = states.length, back = [null]; let score = fit(seen[0]);
  for (let i = 1; i < n; i++) { const now = fit(seen[i]); let top = 0; for (let k = 1; k < S; k++) if (score[k] > score[top]) top = k; const go = score[top] - 0.317 * hard(i), from = new Int16Array(S), next = new Float32Array(S); for (let k = 0; k < S; k++) { from[k] = score[k] >= go ? k : top; next[k] = Math.max(score[k], go) + now[k]; } back.push(from); score = next; }
  let k = 0; for (let i = 1; i < S; i++) if (score[i] > score[k]) k = i; const path = Array(n); for (let i = n - 1; i >= 0; i--) { path[i] = states[k]; if (back[i]) k = back[i][k]; } return { path, seen };
}
/** How much the notes change from one half beat to the next ones, at every second of them from this one on. */
const newness = (halves, from) => { const c = halves.map((g) => { const o = new Float32Array(12); g.forEach((v, k) => { o[mod(LOW + k)] += v; }); return even(o); }); let s = 0, n = 0; for (let i = 2 + from; i + 1 < c.length; i += 2) { let d = 0; for (let j = 0; j < 12; j++) d += (c[i][j] + c[i + 1][j] - c[i - 1][j] - c[i - 2][j]) ** 2; s += d; n++; } return n ? s / n : 0; };

/** What is heard in a piece of music. pcm: the samples of each channel; loop: [from, to] in samples, or null.
 *  Gives { bpm, beats: [seconds], steady, down: the first beat that begins a bar of four, key: { root, minor },
 *  chords: [{ beat, root, notes }] }, or null when there is nothing to hear. bpm: the tempo, when it is known. */
export async function listenTo({ pcm, rate, loop = null, bpm = 0 }, onProgress = null) {
  const step = async (k) => { onProgress?.(k); await new Promise((r) => setTimeout(r, 0)); }, n = pcm[0].length, two = pcm.length > 1, mono = new Float32Array(n); for (let i = 0; i < n; i++) mono[i] = (two ? pcm[0][i] + pcm[1][i] : 2 * pcm[0][i]) / 65536; await step(0.03);
  const by = Math.max(1, Math.round(rate / 16000)), wide = by > 1 ? thin(mono, by) : mono, wr = rate / by, length = n / rate; await step(0.15); const { env, low } = onsets(wide, wr); await step(0.35); if (env.length < FPS * 4 || !env.some((v) => v > 0)) return null;
  const tops = bpm ? [{ bpm }] : tempoOf(env, low); if (!tops.length) return null; await step(0.42); const grid = fitGrid(env, FPS * 60 / tops[0].bpm); await step(0.5);
  let period = grid.period / FPS, first = grid.first / FPS;
  // A piece that repeats is as long as a whole number of beats: with that the grid is still right after an hour.
  if (loop) { const l = (loop[1] - loop[0]) / rate, k = Math.round(l / period), p = l / k; if (k > 3 && Math.abs(p - period) * length / period < 0.06) { period = p; first = fitPhase(env, p * FPS) / FPS; } }
  else { const whole = 60 / Math.round(60 / period); if (Math.abs(whole - period) * length / period < 0.04) { period = whole; first = fitPhase(env, whole * FPS) / FPS; } }
  // Music that people play does not keep an even time: then every beat is looked for by itself.
  const loudAt = (list) => list.reduce((s, t) => s + peak(env, t * FPS, 2), 0) / (list.length || 1), all = (from, p) => { const out = []; for (let t = from; t < length; t += p) out.push(t); return out; }, free = follow(env, period * FPS).map((f) => f / FPS), steady = free.length < 8 || loudAt(free) < 1.35 * loudAt(all(first, period)); await step(0.55);
  let halves = steady ? all(mod(first, period / 2), period / 2) : free.flatMap((t, i) => (i + 1 < free.length ? [t, (t + free[i + 1]) / 2] : [t])); if (halves.length < 6) return null;
  const narrow = thin(wide, 2); await step(0.6); const notes = notesOf(narrow, wr / 2, [...halves, halves.at(-1) + period / 2], 0.064); await step(0.85);
  // Beats and off beats sound alike: on the beat more begins, and the harmony changes there.
  const good = [0, 1].map((k) => Math.log(loudAt(halves.filter((_, i) => i % 2 === k)) + 1e-6) + 3 * Math.log(newness(notes, k) + 1e-6)), odd = good[1] > good[0] ? 1 : 0; halves = halves.slice(odd); notes.splice(0, odd); const beats = halves.filter((_, i) => i % 2 === 0), rows = beats.map((_, i) => notes[i * 2].map((v, k) => v + (notes[i * 2 + 1]?.[k] || 0)));
  const sum = new Float32Array(12); for (const g of rows) g.forEach((v, k) => { sum[mod(LOW + k)] += v; }); const key = keyOf(sum), rough = chordsOf(rows, () => 1, key).path, votes = [0, 0, 0, 0]; rough.forEach((x, i) => { if (i && x !== rough[i - 1]) votes[i % 4]++; }); const down = votes.indexOf(Math.max(...votes));
  const { path } = chordsOf(rows, (i) => [0.5, 1.2, 1.13, 1.2][mod(i - down, 4)], key), chords = path.map((x, i) => ({ beat: i, root: x.root, notes: x.notes })).filter((x, i) => !i || path[i] !== path[i - 1]); await step(1);
  return { bpm: steady ? 60 / period : 60 * (free.length - 1) / (free.at(-1) - free[0]), beats, steady, down, key, chords };
}
/** Where a grid with this period falls best on the onsets, in frames. */
function fitPhase(env, period) { let best = [0, -1]; for (let k = 0; k < period * 4; k++) { const f = k / 4; let s = 0; for (let t = f; t < env.length; t += period) s += at(env, t); if (s > best[1]) best = [f, s]; } return best[0]; }

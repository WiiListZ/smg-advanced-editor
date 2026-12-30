// DSP-ADPCM, the console's own sound compression: used by the sound of the movies.
const clamp16 = (v) => (v < -32768 ? -32768 : v > 32767 ? 32767 : v);

// ---- DSP-ADPCM ----------------------------------------------------------------------------------
// 8-byte frames of 14 samples: header (predictor << 4 | scale exponent), then 14 signed nibbles.
// Each sample = (nibble * 2^scale * 2048 + 1024 + c1 * hist1 + c2 * hist2) >> 11.
export function decodeDSP(data, offset, samples, coefs, state = { h1: 0, h2: 0 }, out = new Int16Array(samples), outOffset = 0) {
  let { h1, h2 } = state;
  for (let i = 0; i < samples; i++) {
    const frame = Math.floor(i / 14), at = i % 14;
    const p = offset + frame * 8;
    const ps = data[p];
    const c1 = coefs[(ps >> 4) * 2], c2 = coefs[(ps >> 4) * 2 + 1], scale = 1 << (ps & 15);
    const byte = data[p + 1 + (at >> 1)];
    let n = at & 1 ? byte & 15 : byte >> 4;
    if (n >= 8) n -= 16;
    const s = clamp16(((n * scale) << 11) + 1024 + c1 * h1 + c2 * h2 >> 11);
    out[outOffset + i] = s;
    h2 = h1; h1 = s;
  }
  state.h1 = h1; state.h2 = h2;
  return out;
}

// Eight predictor coefficient pairs for a channel, in 11-bit fixed point. Frames are grouped by the
// pair that predicts them best and each pair is refitted by least squares over its frames (Lloyd
// iterations); each frame's statistics are normalised by its energy, since the ADPCM scale adapts
// to loudness anyway.
export function dspCoefficients(pcm) {
  const stats = [];
  for (let f = 0; f * 14 < pcm.length; f++) {
    let r00 = 0, r11 = 0, r22 = 0, r12 = 0, r01 = 0, r02 = 0;
    for (let i = f * 14; i < Math.min(pcm.length, f * 14 + 14); i++) {
      const x = pcm[i], a = i > 0 ? pcm[i - 1] : 0, b = i > 1 ? pcm[i - 2] : 0;
      r00 += x * x; r11 += a * a; r22 += b * b; r12 += a * b; r01 += x * a; r02 += x * b;
    }
    if (r00 < 16) continue;
    const n = 1 / (r00 + r11 + 1);
    stats.push([r00 * n, r11 * n, r22 * n, r12 * n, r01 * n, r02 * n]);
  }
  const fit = (list) => {
    const t = [0, 0, 0, 0, 0, 0];
    for (const st of list) for (let k = 0; k < 6; k++) t[k] += st[k];
    const [, r11, r22, r12, r01, r02] = t;
    const det = r11 * r22 - r12 * r12;
    if (Math.abs(det) < 1e-12) return r11 > 1e-12 ? [Math.max(-15.9, Math.min(15.9, r01 / r11)), 0] : [0, 0];
    const a = (r01 * r22 - r02 * r12) / det, b = (r02 * r11 - r01 * r12) / det;
    return [Math.max(-15.9, Math.min(15.9, a)), Math.max(-15.9, Math.min(15.9, b))];
  };
  const err = ([a, b], st) => st[0] - 2 * a * st[4] - 2 * b * st[5] + a * a * st[1] + 2 * a * b * st[3] + b * b * st[2];
  let centers = [fit(stats)];
  // Split until 8 pairs, refining after each split.
  while (centers.length < 8) {
    centers = centers.flatMap(([a, b]) => [[a * 1.01 + 0.01, b * 1.01 - 0.01], [a * 0.99 - 0.01, b * 0.99 + 0.01]]).slice(0, 8);
    for (let round = 0; round < 10; round++) {
      const groups = centers.map(() => []);
      for (const st of stats) {
        let best = 0, bestE = Infinity;
        centers.forEach((c, k) => { const e = err(c, st); if (e < bestE) { bestE = e; best = k; } });
        groups[best].push(st);
      }
      centers = centers.map((c, k) => (groups[k].length ? fit(groups[k]) : c));
    }
  }
  const coefs = new Int16Array(16);
  centers.forEach(([a, b], k) => { coefs[k * 2] = clamp16(Math.round(a * 2048)); coefs[k * 2 + 1] = clamp16(Math.round(b * 2048)); });
  return coefs;
}

// Encodes PCM to DSP-ADPCM frames: every frame tries the 8 predictors and the scales that fit,
// keeping the one with the smallest error (the decoder's own history is used, so errors don't drift).
export function encodeDSP(pcm, coefs, state = { h1: 0, h2: 0 }) {
  const frames = Math.ceil(pcm.length / 14);
  const out = new Uint8Array(frames * 8);
  let { h1, h2 } = state;
  const nib = new Int8Array(14), best = new Int8Array(14);
  for (let f = 0; f < frames; f++) {
    let bestErr = Infinity, bestPs = 0, bestH1 = 0, bestH2 = 0;
    for (let p = 0; p < 8; p++) {
      const c1 = coefs[p * 2], c2 = coefs[p * 2 + 1];
      // Smallest scale that fits the largest prediction error of the frame.
      let maxErr = 0, a = h1, b = h2;
      for (let i = 0; i < 14; i++) {
        const x = pcm[f * 14 + i] ?? 0;
        const pred = (c1 * a + c2 * b + 1024) >> 11;
        maxErr = Math.max(maxErr, Math.abs(x - pred));
        b = a; a = x;
      }
      let scale = 0;
      while (scale < 12 && (maxErr >> scale) > 7) scale++;
      for (let s = Math.max(0, scale - 1); s <= Math.min(11, scale + 1); s++) {
        let err = 0, y1 = h1, y2 = h2;
        for (let i = 0; i < 14; i++) {
          const x = pcm[f * 14 + i] ?? 0;
          const pred = c1 * y1 + c2 * y2 + 1024;
          let n = Math.round((x * 2048 - pred) / (2048 << s));
          n = n < -8 ? -8 : n > 7 ? 7 : n;
          const y = clamp16(((n << s) << 11) + pred >> 11);
          nib[i] = n;
          err += (x - y) ** 2;
          y2 = y1; y1 = y;
          if (err >= bestErr) break;
        }
        if (err < bestErr) { bestErr = err; bestPs = (p << 4) | s; best.set(nib); bestH1 = y1; bestH2 = y2; }
      }
    }
    out[f * 8] = bestPs;
    for (let i = 0; i < 14; i += 2) out[f * 8 + 1 + i / 2] = ((best[i] & 15) << 4) | (best[i + 1] & 15);
    h1 = bestH1; h2 = bestH2;
  }
  state.h1 = h1; state.h2 = h2;
  return out;
}

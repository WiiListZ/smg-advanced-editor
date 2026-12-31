// BRSTM streams: the music of many other games of the console. ADPCM in blocks, one channel after the other, with
// what repeats up to the end of the file. Several stereo pairs are tracks that play together.
import { decodeDSP, dspCoefficients, encodeDSP } from './dsp.js';

const BLOCK = 0x2000, PER = 0x3800, up = (n, a) => Math.ceil(n / a) * a;
export const isBRSTM = (d) => d?.length > 0x40 && d[0] === 0x52 && d[1] === 0x53 && d[2] === 0x54 && d[3] === 0x4d;

/** { pcm, rate, loop: [from, to] or null } */
export function decodeBRSTM(d) {
  if (!isBRSTM(d)) throw new Error('Not a BRSTM stream');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), base = v.getUint32(0x10) + 8, at = (o) => base + v.getUint32(o + 4), info = at(base), list = at(base + 16);
  const codec = d[info], channels = d[info + 2], samples = v.getUint32(info + 12), blocks = v.getUint32(info + 20), size = v.getUint32(info + 24), per = v.getUint32(info + 28), last = v.getUint32(info + 40), pcm = Array.from({ length: channels }, () => new Int16Array(samples));
  for (let c = 0; c < channels; c++) {
    const coefs = new Int16Array(16), k = codec === 2 ? at(at(list + 4 + c * 8)) : 0, state = { h1: 0, h2: 0 }; if (k) for (let i = 0; i < 16; i++) coefs[i] = v.getInt16(k + i * 2);
    for (let b = 0; b < blocks; b++) {
      const end = b === blocks - 1, from = v.getUint32(info + 16) + b * size * channels + c * (end ? last : size), n = end ? samples - b * per : per;
      if (codec === 2) decodeDSP(d, from, n, coefs, state, pcm[c], b * per); else for (let i = 0; i < n; i++) pcm[c][b * per + i] = codec === 1 ? v.getInt16(from + i * 2) : (d[from + i] << 24) >> 16;
    }
  }
  return { pcm, rate: v.getUint16(info + 4), loop: d[info + 1] ? [v.getUint32(info + 8), samples] : null };
}

/** step: called after each channel with how much is done; what it returns is waited for. */
export async function buildBRSTM({ pcm, rate, loop = null, step }) {
  // The file ends where the repeat does: it always goes back from its last sample.
  const count = pcm.length, all = pcm.map((c) => (loop ? c.subarray(0, loop[1]) : c)), samples = all[0].length, from = loop ? loop[0] : 0, blocks = Math.max(1, Math.ceil(samples / PER)), left = samples - (blocks - 1) * PER, size = Math.ceil(left / 14) * 8, padded = up(size, 32), sound = [];
  for (const c of all) { const coefs = dspCoefficients(c), data = encodeDSP(c, coefs), heard = decodeDSP(data, 0, samples, coefs), past = (i) => (i > 0 ? heard[i - 1] : 0); sound.push({ coefs, data, past }); await step?.(sound.length / count); }
  const pairs = Array.from({ length: Math.ceil(count / 2) }, (_, i) => [i * 2, i * 2 + 1].filter((c) => c < count));
  const INFO = 0x18, TRACKS = INFO + 0x34, LIST = TRACKS + 4 + pairs.length * 20, head = up(8 + LIST + 4 + count * (8 + 8 + 0x30), 32), seek = up(8 + blocks * count * 4, 32), start = 0x40 + head + seek, body = up(32 + ((blocks - 1) * BLOCK + padded) * count, 32);
  const out = new Uint8Array(start + body), v = new DataView(out.buffer), tag = (o, s) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); }, u32 = (o, ...l) => l.forEach((x, i) => v.setUint32(o + i * 4, x)), base = 0x48, ref = (o, to, kind = 0) => u32(base + o, 0x01000000 | (kind << 8), to);
  tag(0, 'RSTM'); u32(4, 0xfeff0100, out.length, 0x400002, 0x40, head, 0x40 + head, seek, start, body);
  tag(0x40, 'HEAD'); u32(0x44, head); ref(0, INFO); ref(8, TRACKS); ref(16, LIST);
  const p = base + INFO; out[p] = 2; out[p + 1] = loop ? 1 : 0; out[p + 2] = count; v.setUint16(p + 4, Math.round(rate)); u32(p + 8, from, samples, start + 32, blocks, BLOCK, PER, size, left, padded, PER, 4);
  out[base + TRACKS] = pairs.length; out[base + TRACKS + 1] = 1; pairs.forEach((l, i) => { const o = TRACKS + 4 + pairs.length * 8 + i * 12; ref(TRACKS + 4 + i * 8, o, 1); out.set([127, 64], base + o); out.set([l.length, ...l], base + o + 8); });
  out[base + LIST] = count; sound.forEach(({ coefs, data, past }, c) => { const o = LIST + 4 + count * 8 + c * 0x38, k = base + o + 8; ref(LIST + 4 + c * 8, o); ref(o, o + 8); coefs.forEach((x, i) => v.setInt16(k + i * 2, x)); v.setUint16(k + 0x22, data[0]); v.setUint16(k + 0x28, data[Math.floor(from / 14) * 8] ?? 0); v.setInt16(k + 0x2a, past(from)); v.setInt16(k + 0x2c, past(from - 1)); });
  const a = 0x40 + head; tag(a, 'ADPC'); u32(a + 4, seek); tag(start, 'DATA'); u32(start + 4, body, 0x18);
  for (let b = 0, at = start + 32; b < blocks; b++) sound.forEach(({ data, past }, c) => { const o = a + 8 + (b * count + c) * 4; v.setInt16(o, past(b * PER)); v.setInt16(o + 2, past(b * PER - 1)); out.set(data.subarray(b * BLOCK, (b + 1) * BLOCK), at); at += b === blocks - 1 ? padded : BLOCK; });
  return out;
}

// AST streams (AudioRes/Stream/*.ast): the music. Blocks of ADPCM or 16-bit PCM, all channels one
// after the other in every block; "multi" files hold several stereo layers the game mixes.
import { BinaryWriter } from './binary.js';

const COEF = [[0, 0], [2048, 0], [0, 2048], [1024, 1024], [4096, -2048], [3584, -1536], [3072, -1024], [4608, -2560], [4200, -2248], [4800, -2300], [5120, -3072], [2048, -2048], [1024, -1024], [-1024, 1024], [-1024, 0], [-2048, 0]];
export const isAST = (d) => d?.length > 0x40 && d[0] === 0x53 && d[1] === 0x54 && d[2] === 0x52 && d[3] === 0x4d;

export function parseAST(d) {
  if (!isAST(d)) throw new Error('Not an AST stream');
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  return { data: d, format: v.getUint16(8), channels: v.getUint16(12), loop: v.getUint16(14) !== 0, rate: v.getUint32(16), samples: v.getUint32(20), loopStart: v.getUint32(24), loopEnd: v.getUint32(28) };
}
/** 9 bytes hold 16 samples: a scale, a way to guess, and 16 corrections. past: the last two samples, kept up to date. */
export function decodeADPCM(d, from, size, out, at, past) {
  let [a, b] = past;
  for (let f = 0, i = at; f + 9 <= size && from + f + 9 <= d.length; f += 9) {
    const head = d[from + f], step = 1 << (head >> 4), [k1, k2] = COEF[head & 15];
    for (let x = 0; x < 16; x++, i++) {
      const byte = d[from + f + 1 + (x >> 1)]; let nib = x & 1 ? byte & 15 : byte >> 4; if (nib > 7) nib -= 16;
      let y = (nib * step * 2048 + k1 * a + k2 * b) >> 11; y = y > 32767 ? 32767 : y < -32768 ? -32768 : y; b = a; a = y; if (i < out.length) out[i] = y;
    }
  }
  past[0] = a; past[1] = b;
}
export function decodeAST(d) {
  const s = parseAST(d), v = new DataView(d.buffer, d.byteOffset, d.byteLength);
  const out = Array.from({ length: s.channels }, () => new Int16Array(s.samples)), past = Array.from({ length: s.channels }, () => [0, 0]);
  let at = 0x40, done = 0;
  while (at + 0x20 <= d.length && done < s.samples) {
    if (v.getUint32(at) !== 0x424c434b) break;
    const size = v.getUint32(at + 4);
    let n = 0;
    for (let c = 0; c < s.channels; c++) {
      const base = at + 0x20 + c * size, o = out[c];
      if (s.format === 1) { n = size / 2; for (let i = 0; i < n && done + i < s.samples && base + i * 2 + 2 <= d.length; i++) o[done + i] = v.getInt16(base + i * 2); }
      else {
        n = Math.floor(size / 9) * 16; decodeADPCM(d, base, size, o, done, past[c]);
      }
    }
    done += n; at += 0x20 + size * s.channels;
  }
  return { ...s, pcm: out };
}
// Best header (scale, predictor) of every 16 samples, tried against the decoder's own rounding.
export function encodeADPCM(pcm, from, count, state, out, at) {
  for (let f = 0; f < count; f += 16) {
    let best = null;
    for (let p = 0; p < 16; p++) {
      const [k1, k2] = COEF[p];
      let a = state[0], b = state[1], peak = 0;
      for (let i = 0; i < 16; i++) { const x = pcm[from + f + i] || 0; peak = Math.max(peak, Math.abs(x - ((k1 * a + k2 * b) >> 11))); b = a; a = x; }
      let sh = 0; while (sh < 12 && peak > 7 << sh) sh++;
      for (let s = Math.max(0, sh - 1); s <= Math.min(12, sh + 1); s++) {
        let A = state[0], B = state[1], err = 0; const nibs = [];
        for (let i = 0; i < 16; i++) {
          const x = pcm[from + f + i] || 0, pred = k1 * A + k2 * B;
          let n = Math.round((x * 2048 - pred) / (2048 * (1 << s))); n = n > 7 ? 7 : n < -8 ? -8 : n;
          let y = (n * (1 << s) * 2048 + pred) >> 11; y = y > 32767 ? 32767 : y < -32768 ? -32768 : y;
          err += (x - y) ** 2; nibs.push(n & 15); B = A; A = y;
          if (best && err >= best.err) break;
        }
        if (!best || err < best.err) best = { err, head: (s << 4) | p, nibs, A, B };
      }
    }
    state[0] = best.A; state[1] = best.B;
    out[at++] = best.head;
    for (let i = 0; i < 16; i += 2) out[at++] = (best.nibs[i] << 4) | best.nibs[i + 1];
  }
}
export function buildAST({ pcm, rate, loop = true, loopStart = 0, loopEnd = pcm[0].length, format = 1, onProgress }) {
  const channels = pcm.length, samples = loop ? Math.min(pcm[0].length, loopEnd) : pcm[0].length, BLOCK = 0x2760, per = format === 1 ? BLOCK / 2 : BLOCK / 9 * 16;
  const w = new BinaryWriter(0x40 + samples * channels), state = pcm.map(() => [0, 0]);
  w.str('STRM'); w.u32(0); w.u16(format); w.u16(16); w.u16(channels); w.u16(loop ? 0xffff : 0); w.u32(rate); w.u32(samples); w.u32(loop ? loopStart : 0); w.u32(samples); w.u32(0); w.u32(0); w.u32(0x7f000000); w.seek(0x40);
  for (let at = 0; at < samples; at += per) {
    const n = Math.min(per, samples - at), size = Math.ceil((format === 1 ? n * 2 : Math.ceil(n / 16) * 9) / 32) * 32;
    if (at === 0) w.patchU32(0x20, size);
    w.str('BLCK'); w.u32(size); for (let i = 0; i < 6; i++) w.u32(0);
    for (let c = 0; c < channels; c++) {
      const b = new Uint8Array(size);
      if (format === 1) { const bv = new DataView(b.buffer); for (let i = 0; i < n; i++) bv.setInt16(i * 2, pcm[c][at + i]); } else encodeADPCM(pcm[c], at, n, state[c], b, 0);
      w.bytes(b);
    }
    onProgress?.(Math.min(1, (at + per) / samples));
  }
  w.patchU32(4, w.size - 0x40);
  return w.toUint8Array();
}
/** The file without what comes after the end of its loop: the game crashes when a file goes on after it, and none of the disc does. */
export function endAtLoop(d) {
  if (!isAST(d)) return d; const s = parseAST(d), v = new DataView(d.buffer, d.byteOffset, d.byteLength); if (!s.loop || !s.loopEnd || s.loopEnd >= s.samples) return d;
  const parts = []; let at = 0x40, done = 0, size = 0x40;
  while (at + 0x20 <= d.length && done < s.loopEnd && v.getUint32(at) === 0x424c434b) {
    const one = v.getUint32(at + 4), n = s.format === 1 ? one / 2 : Math.floor(one / 9) * 16, left = Math.min(n, s.loopEnd - done), now = left === n ? one : Math.min(one, Math.ceil((s.format === 1 ? left * 2 : Math.ceil(left / 16) * 9) / 32) * 32), head = d.slice(at, at + 0x20); new DataView(head.buffer).setUint32(4, now);
    parts.push(head); for (let c = 0; c < s.channels; c++) parts.push(d.subarray(at + 0x20 + c * one, at + 0x20 + c * one + now)); size += 0x20 + now * s.channels; done += n; at += 0x20 + one * s.channels;
  }
  const out = new Uint8Array(size), w = new DataView(out.buffer); out.set(d.subarray(0, 0x40)); let o = 0x40; for (const p of parts) { out.set(p, o); o += p.length; } w.setUint32(4, size - 0x40); w.setUint32(20, s.loopEnd); return out;
}
// Loop points alone, without encoding the music again.
export function setLoop(d, loop, start, end) {
  const out = d.slice(), v = new DataView(out.buffer);
  v.setUint16(14, loop ? 0xffff : 0); v.setUint32(24, loop ? start : 0); v.setUint32(28, loop ? end : v.getUint32(20));
  return out;
}

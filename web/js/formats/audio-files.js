// Audio files other programs read, from 16-bit samples: MP3 (LAME, through lamejs), FLAC, AIFF, and the wrappers
// of Ogg Opus and M4A, whose sound the system encodes. WAV is in wav.js, the streams of the consoles in ast.js and
// brstm.js. step: called now and then with how much is done (0 to 1); what it returns is waited for.
import { Mp3Encoder } from '@breezystack/lamejs';

const flat = (parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const text = (s) => new TextEncoder().encode(s), little = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255], big = (n) => little(n).reverse();
/** Names and values, as FLAC and Ogg files keep them. Many programs and games read where a song repeats from these two. */
const comments = (loop) => { const list = loop ? [`LOOPSTART=${loop[0]}`, `LOOPLENGTH=${loop[1] - loop[0]}`] : [], one = (s) => { const b = text(s); return [...little(b.length), ...b]; }; return [...one('SMG Advanced Editor'), ...little(list.length), ...list.flatMap(one)]; };
/** What repeats in a FLAC or Ogg file, as the two values above say it: { start, end, rate }, or null. */
export function taggedLoop(d) {
  const s = new TextDecoder('latin1').decode(d.subarray(0, 65536)), v = new DataView(d.buffer, d.byteOffset, d.byteLength), num = (k) => { const m = new RegExp(`${k}=(\\d+)`, 'i').exec(s); return m ? Number(m[1]) : null; }, start = num('LOOPSTART'), length = num('LOOPLENGTH'), end = length !== null ? start + length : num('LOOPEND'); if (start === null || !end || end <= start) return null;
  const vorbis = s.indexOf('\x01vorbis'), rate = s.startsWith('fLaC') ? (v.getUint32(18) >>> 12) : s.includes('OpusHead') ? 48000 : s.startsWith('OggS') && vorbis > 0 ? v.getUint32(vorbis + 12, true) : 0; return rate ? { start, end, rate } : null;
}

// ---- MP3
const MP3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
/** The rate an MP3 can have for this one: the same or the next. */
export const mp3Rate = (rate) => MP3_RATES.find((r) => r >= Math.round(rate)) || 48000;
export async function buildMP3({ pcm, rate, kbps = pcm.length > 1 ? 192 : 128, step }) {
  if (!MP3_RATES.includes(rate)) throw new RangeError(`An MP3 cannot have ${rate} Hz`);
  const e = new Mp3Encoder(Math.min(2, pcm.length), rate, kbps), n = pcm[0].length, block = 1152 * 40, parts = [];
  for (let at = 0; at < n; at += block) { const b = e.encodeBuffer(...pcm.slice(0, 2).map((c) => c.subarray(at, at + block))); if (b.length) parts.push(Uint8Array.from(b)); await step?.(Math.min(1, (at + block) / n)); }
  parts.push(Uint8Array.from(e.flush())); return flat(parts);
}

// ---- AIFF
export function buildAIFF({ pcm, rate }) {
  const c = pcm.length, n = pcm[0].length, bytes = n * c * 2, out = new Uint8Array(54 + bytes), v = new DataView(out.buffer), tag = (o, s) => out.set(text(s), o), r = Math.round(rate), e = Math.floor(Math.log2(r));
  tag(0, 'FORM'); v.setUint32(4, 46 + bytes); tag(8, 'AIFFCOMM'); v.setUint32(16, 18); v.setUint16(20, c); v.setUint32(22, n); v.setUint16(26, 16);
  v.setUint16(28, 16383 + e); v.setBigUint64(30, BigInt(r) << BigInt(63 - e)); // the rate is a number of 80 bits
  tag(38, 'SSND'); v.setUint32(42, 8 + bytes); for (let i = 0, o = 54; i < n; i++) for (let k = 0; k < c; k++, o += 2) v.setInt16(o, pcm[k][i]); return out;
}

export const isAIFF = (d) => d?.length > 54 && [0x46, 0x4f, 0x52, 0x4d].every((x, i) => d[i] === x) && [0x41, 0x49, 0x46, 0x46].every((x, i) => d[i + 8] === x);
/** The 16-bit samples of an AIFF file of 8, 16, 24 or 32 bits: { pcm, rate }. */
export function readAIFF(d) {
  const v = new DataView(d.buffer, d.byteOffset, d.byteLength), name = (o) => String.fromCharCode(...d.subarray(o, o + 4)); let about = null, from = 0; for (let o = 12; o + 8 <= d.length;) { const n = v.getUint32(o + 4), k = name(o); if (k === 'COMM') about = o + 8; if (k === 'SSND') from = o + 16 + v.getUint32(o + 8); o += 8 + n + (n & 1); }
  if (!about || !from) throw new Error('This AIFF file has no sound'); const c = v.getUint16(about), size = Math.ceil(v.getUint16(about + 6) / 8), n = Math.min(v.getUint32(about + 2), Math.floor((d.length - from) / (c * size))), rate = v.getUint32(about + 10) * 2 ** (v.getUint16(about + 8) - 16383 - 31);
  return { rate, pcm: Array.from({ length: c }, (_, k) => Int16Array.from({ length: n }, (_, i) => { const o = from + (i * c + k) * size; return size > 1 ? v.getInt16(o) : v.getInt8(o) * 256; })) }; // the first two bytes are the loudest part of the number
}

// ---- FLAC: blocks of 4096 samples, each guessed from the ones before it, with the difference in Rice codes
class Bits {
  constructor(size) { this.b = new Uint8Array(size); this.at = 0; this.free = 8; }
  put(value, n) {
    if (this.at + 8 > this.b.length) { const b = new Uint8Array(this.b.length * 2); b.set(this.b); this.b = b; }
    while (n > 0) { const k = Math.min(n, this.free); this.b[this.at] |= ((value >>> (n - k)) & ((1 << k) - 1)) << (this.free - k); n -= k; this.free -= k; if (!this.free) { this.free = 8; this.at++; } }
  }
  zeros(n) { for (; n > 24; n -= 24) this.put(0, 24); this.put(0, n); }
  align() { if (this.free < 8) { this.free = 8; this.at++; } }
}
const table = (poly, bits) => Array.from({ length: 256 }, (_, i) => { let c = i << (bits - 8); for (let k = 0; k < 8; k++) c = c & (1 << (bits - 1)) ? (c << 1) ^ poly : c << 1; return c & ((1 << bits) - 1); }), CRC8 = table(0x07, 8), CRC16 = table(0x8005, 16), BLOCK = 4096;
/** The best way to guess one channel of a block: { order, rest: the differences, ks: a Rice number for each part, cost in bits }. */
function guess(x, bps) {
  const n = x.length, sums = [0, 0, 0, 0, 0]; let a = 0, b = 0, c = 0, d = 0; // the differences of the differences, up to the fourth
  for (let i = 0; i < n; i++) { const e0 = x[i], e1 = e0 - a, e2 = e1 - b, e3 = e2 - c, e4 = e3 - d; if (i > 3) { sums[0] += Math.abs(e0); sums[1] += Math.abs(e1); sums[2] += Math.abs(e2); sums[3] += Math.abs(e3); sums[4] += Math.abs(e4); } a = e0; b = e1; c = e2; d = e3; }
  let order = 0; for (let k = 1; k < 5 && n > 4; k++) if (sums[k] < sums[order]) order = k;
  let rest = Int32Array.from(x); for (let k = 0; k < order; k++) for (let i = n - 1; i > k; i--) rest[i] -= rest[i - 1];
  const parts = n === BLOCK ? 16 : 1, size = n / parts, ks = []; let cost = 8 + order * bps + 6;
  for (let p = 0; p < parts; p++) { const from = p ? p * size : order, to = (p + 1) * size; let sum = 0; for (let i = from; i < to; i++) sum += rest[i] < 0 ? -2 * rest[i] - 1 : 2 * rest[i]; let best = Infinity, k = 0; for (let q = 0; q < 15; q++) { const bits = (to - from) * (q + 1) + Math.floor(sum / 2 ** q); if (bits < best) { best = bits; k = q; } } ks.push(k); cost += 4 + best; }
  return { x, bps, order, rest, ks, cost };
}
function subframe(w, g) {
  const n = g.x.length, mask = g.bps > 16 ? 0x1ffff : 0xffff; if (g.cost >= n * g.bps) { w.put(1 << 1, 8); for (let i = 0; i < n; i++) w.put(g.x[i] & mask, g.bps); return; }
  w.put((8 + g.order) << 1, 8); for (let i = 0; i < g.order; i++) w.put(g.x[i] & mask, g.bps); w.put(0, 2); w.put(Math.log2(g.ks.length), 4); const size = n / g.ks.length;
  g.ks.forEach((k, p) => { w.put(k, 4); for (let i = p ? p * size : g.order; i < (p + 1) * size; i++) { const r = g.rest[i], u = r < 0 ? -2 * r - 1 : 2 * r; w.zeros(u >>> k); w.put(1, 1); if (k) w.put(u & ((1 << k) - 1), k); } });
}
export async function buildFLAC({ pcm, rate, loop = null, step }) {
  const c = pcm.length, n = pcm[0].length, about = comments(loop), w = new Bits(n * c + 8192), bytes = (l) => { for (const b of l) w.put(b, 8); };
  bytes(text('fLaC')); w.put(0, 8); w.put(34, 24); w.put(BLOCK, 16); w.put(BLOCK, 16); w.put(0, 24); w.put(0, 24); w.put(Math.round(rate), 20); w.put(c - 1, 3); w.put(15, 5); w.put(0, 4); w.put(n, 32); bytes(new Uint8Array(16)); // no checksum of the samples
  w.put(0x84, 8); w.put(about.length, 24); bytes(about);
  for (let f = 0, no = 0; f < n; f += BLOCK, no++) {
    const size = Math.min(BLOCK, n - f), start = w.at, sides = pcm.map((p) => guess(p.subarray(f, f + size), 16)); let how = c - 1, list = sides;
    if (c === 2) { // the two sides, or what they have in common and how they differ
      const [l, r] = sides.map((s) => s.x), m = new Int32Array(size), s = new Int32Array(size); for (let i = 0; i < size; i++) { m[i] = (l[i] + r[i]) >> 1; s[i] = l[i] - r[i]; } const M = guess(m, 16), S = guess(s, 17), ways = [[1, sides], [8, [sides[0], S]], [9, [S, sides[1]]], [10, [M, S]]];
      [how, list] = ways.reduce((a, b) => (b[1][0].cost + b[1][1].cost < a[1][0].cost + a[1][1].cost ? b : a));
    }
    w.put(0xfff8, 16); w.put(size === BLOCK ? 0xc0 : 0x70, 8); w.put((how << 4) | 8, 8); bytes(text(String.fromCodePoint(no))); if (size !== BLOCK) w.put(size - 1, 16); // the number of a block is written like a letter
    let k = 0; for (let i = start; i < w.at; i++) k = CRC8[k ^ w.b[i]]; w.put(k, 8); for (const g of list) subframe(w, g); w.align();
    k = 0; for (let i = start; i < w.at; i++) k = ((k << 8) ^ CRC16[(k >> 8) ^ w.b[i]]) & 0xffff; w.put(k, 16); if (no % 32 === 31) await step?.(f / n);
  }
  return w.b.slice(0, w.at);
}

// ---- Ogg Opus. packets: [{ data, length }], in samples of 48000 Hz, which is the only rate of Opus.
const CRC32 = Uint32Array.from({ length: 256 }, (_, i) => { let c = i << 24; for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1; return c >>> 0; });
export function wrapOgg({ packets, channels, samples, skip = 312, rate = 48000, loop = null }) {
  const pages = [], serial = (samples * 2654435761) >>> 0, page = (list, at, flags) => {
    const sizes = list.flatMap((p) => [...new Array(Math.floor(p.length / 255)).fill(255), p.length % 255]), out = flat([text('OggS'), [0, flags], new Uint8Array(8), little(serial), little(pages.length), [0, 0, 0, 0, sizes.length], sizes, ...list]); new DataView(out.buffer).setBigUint64(6, BigInt(at), true);
    let c = 0; for (const b of out) c = ((c << 8) ^ CRC32[((c >>> 24) ^ b) & 255]) >>> 0; new DataView(out.buffer).setUint32(22, c, true); pages.push(out);
  };
  page([Uint8Array.from([...text('OpusHead'), 1, channels, skip & 255, skip >> 8, ...little(Math.round(rate)), 0, 0, 0])], 0, 2); page([Uint8Array.from([...text('OpusTags'), ...comments(loop)])], 0, 0);
  let list = [], room = 255, at = 0; packets.forEach((p, i) => { const need = Math.floor(p.data.length / 255) + 1; if (need > room) { page(list, at, 0); list = []; room = 255; } list.push(p.data); room -= need; at += p.length; if (i === packets.length - 1) page(list, skip + samples, 4); }); return flat(pages);
}

// ---- M4A: one track of AAC. frames: of 1024 samples each; config: what the encoder says of them (AudioSpecificConfig).
export function wrapM4A({ frames, channels, rate, config, bitrate, samples = frames.length * 1024, skip = 0 }) {
  const u16 = (n) => [(n >> 8) & 255, n & 255], zeros = (n) => new Uint8Array(n), box = (type, ...p) => { const b = flat(p); return flat([big(b.length + 8), text(type), b]); }, full = (type, flags, ...p) => box(type, big(flags), ...p), tag = (t, ...p) => { const b = flat(p); return flat([[t, 0x80, 0x80, 0x80, b.length], b]); };
  const matrix = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(big), all = frames.length * 1024, esds = full('esds', 0, tag(3, [0, 1, 0], tag(4, [0x40, 0x15, 0, 0x18, 0], big(bitrate), big(bitrate), tag(5, config)), tag(6, [2])));
  const moov = (at) => box('moov', full('mvhd', 0, big(0), big(0), big(rate), big(samples), big(0x10000), u16(0x100), zeros(10), matrix, zeros(24), big(2)), box('trak', full('tkhd', 3, big(0), big(0), big(1), big(0), big(samples), zeros(8), u16(0), u16(1), u16(0x100), u16(0), matrix, big(0), big(0)),
    box('edts', full('elst', 0, big(1), big(samples), big(skip), big(0x10000))), // what the encoder puts before the first sample is not played
    box('mdia', full('mdhd', 0, big(0), big(0), big(rate), big(all), u16(0x55c4), u16(0)), full('hdlr', 0, big(0), text('soun'), zeros(12), text('Sound\0')), box('minf', full('smhd', 0, zeros(4)), box('dinf', full('dref', 0, big(1), full('url ', 1))), box('stbl',
      full('stsd', 0, big(1), box('mp4a', zeros(6), u16(1), zeros(8), u16(channels), u16(16), zeros(4), u16(rate), u16(0), esds)), full('stts', 0, big(1), big(frames.length), big(1024)), full('stsc', 0, big(1), big(1), big(frames.length), big(1)), full('stsz', 0, big(0), big(frames.length), flat(frames.map((f) => big(f.length)))), full('stco', 0, big(1), big(at)))))));
  const head = box('ftyp', text('M4A '), big(0), text('M4A isommp42')), data = flat(frames); return flat([head, moov(head.length + moov(0).length + 8), big(data.length + 8), text('mdat'), data]);
}
/** What tells an AAC decoder what comes, when the encoder does not say it. */
export const aacConfig = (rate, channels) => { const i = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(rate); return Uint8Array.of(0x10 | (i >> 1), ((i & 1) << 7) | (channels << 3)); };

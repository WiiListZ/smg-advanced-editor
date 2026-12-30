// A plain MP4 file from frames that are encoded already (WebCodecs): one track of H.264 pictures, one of sound.
const text = (s) => [...s].map((c) => c.charCodeAt(0)), u16 = (n) => [(n >> 8) & 255, n & 255], u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], zeros = (n) => new Array(n).fill(0);
const flat = (parts) => { const n = parts.reduce((s, p) => s + p.length, 0), out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
const box = (type, ...parts) => { const body = flat(parts); return flat([u32(body.length + 8), text(type), body]); }, full = (type, flags, ...parts) => box(type, u32(flags), ...parts);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32), long = (list, of) => { const out = new Uint8Array(4 + list.length * of(list[0] ?? 0, 0).length); out.set(u32(list.length)); let at = 4; list.forEach((x, i) => { const b = of(x, i); out.set(b, at); at += b.length; }); return out; };
// Same numbers one after the other are written once with how many there are.
const runs = (list) => { const out = []; for (const x of list) if (out.at(-1)?.[1] === x) out.at(-1)[0]++; else out.push([1, x]); return out; };
/** The part that tells an AAC decoder what comes (AudioSpecificConfig), in the wrapping MP4 wants. */
const esds = (config) => { const tag = (t, ...p) => { const b = flat(p); return flat([[t, 0x80, 0x80, 0x80, b.length], b]); }; return full('esds', 0, tag(3, u16(2), [0], tag(4, [0x40, 0x15, 0, 0, 0], u32(192000), u32(160000), tag(5, config)), tag(6, [2]))); };
const opus = (rate, skip) => box('dOps', [0, 2], u16(skip), u32(rate), u16(0), [0]);

/** video: { width, height, scale, config (avcC), samples: [{ data, length, key }] }; sound: { kind: 'aac' | 'opus', rate, config, samples: [{ data, length }], skip }, or null.
 *  length: how long a sample lasts, in 1/scale and 1/rate of a second. */
export function writeMP4(video, sound = null) {
  const head = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41')), tracks = [{ ...video, id: 1, time: video.scale }, ...(sound ? [{ ...sound, id: 2, time: sound.rate }] : [])], lasts = (t) => t.samples.reduce((n, s) => n + s.length, 0);
  // Half a second of pictures, half a second of sound, and so on, as players like it.
  const chunks = [], next = tracks.map(() => ({ i: 0, t: 0 })); for (let until = 0.5; next.some((n, k) => n.i < tracks[k].samples.length); until += 0.5) tracks.forEach((t, k) => { const n = next[k], from = n.i; while (n.i < t.samples.length && n.t < until * t.time) n.t += t.samples[n.i++].length; if (n.i > from) chunks.push({ k, from, to: n.i }); });
  const size = chunks.reduce((n, c) => { c.at = n; for (let i = c.from; i < c.to; i++) n += tracks[c.k].samples[i].data.length; return n; }, 0);
  const moov = (start) => box('moov', full('mvhd', 0, u32(0), u32(0), u32(1000), u32(Math.round(Math.max(...tracks.map((t) => lasts(t) / t.time)) * 1000)), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(tracks.length + 1)), ...tracks.map((t, k) => {
    const mine = chunks.filter((c) => c.k === k), entry = t.config && k === 0 ? box('avc1', zeros(6), u16(1), zeros(16), u16(t.width), u16(t.height), u32(0x480000), u32(0x480000), u32(0), u16(1), zeros(32), u16(24), u16(0xffff), box('avcC', t.config)) : box(t.kind === 'aac' ? 'mp4a' : 'Opus', zeros(6), u16(1), zeros(8), u16(2), u16(16), u32(0), u32(t.rate * 65536), t.kind === 'aac' ? esds(t.config) : opus(t.rate, t.skip || 0));
    const table = box('stbl', full('stsd', 0, u32(1), entry), full('stts', 0, long(runs(t.samples.map((s) => s.length)), ([n, d]) => [...u32(n), ...u32(d)])), ...(k === 0 ? [full('stss', 0, long(t.samples.flatMap((s, i) => (s.key ? [i + 1] : [])), u32))] : []),
      full('stsc', 0, long(mine.map((c) => c.to - c.from), (n, i) => [...u32(i + 1), ...u32(n), ...u32(1)])), full('stsz', 0, u32(0), long(t.samples.map((s) => s.data.length), u32)), full('stco', 0, long(mine.map((c) => c.at + start), u32)));
    return box('trak', full('tkhd', 3, u32(0), u32(0), u32(t.id), u32(0), u32(Math.round(lasts(t) / t.time * 1000)), zeros(8), u16(0), u16(0), u16(k === 0 ? 0 : 0x100), u16(0), MATRIX, u32((t.width || 0) * 65536), u32((t.height || 0) * 65536)),
      box('mdia', full('mdhd', 0, u32(0), u32(0), u32(t.time), u32(lasts(t)), u16(0x55c4), u16(0)), full('hdlr', 0, u32(0), text(k === 0 ? 'vide' : 'soun'), zeros(12), text('Track'), [0]), box('minf', k === 0 ? full('vmhd', 1, zeros(8)) : full('smhd', 0, zeros(4)), box('dinf', full('dref', 0, u32(1), full('url ', 1))), table)));
  }));
  const before = head.length + moov(0).length + 8, out = new Uint8Array(before + size); let at = 0; for (const p of [head, moov(before), u32(size + 8), text('mdat')]) { out.set(p, at); at += p.length; }
  for (const c of chunks) for (let i = c.from; i < c.to; i++) { const d = tracks[c.k].samples[i].data; out.set(d, at); at += d.length; } return out;
}

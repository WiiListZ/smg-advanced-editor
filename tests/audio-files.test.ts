// The formats a piece of audio is saved in: what is written can be read back, or stands where readers look for it.
import { expect, test } from "bun:test";
import { aacConfig, buildAIFF, buildFLAC, buildMP3, isAIFF, mp3Rate, readAIFF, taggedLoop, wrapM4A, wrapOgg } from "../web/js/formats/audio-files.js";
import { buildBRSTM, decodeBRSTM, isBRSTM } from "../web/js/formats/brstm.js";

const wave = (n: number, k = 1) => Int16Array.from({ length: n }, (_, i) => Math.round(Math.sin(i * 0.05 * k) * 9000 + Math.sin(i * 0.31) * 3000 + ((i * 7919) % 101) - 50)), view = (d: Uint8Array) => new DataView(d.buffer, d.byteOffset, d.byteLength), word = (d: Uint8Array, at: number, n = 4) => String.fromCharCode(...d.subarray(at, at + n));

/** Reads a FLAC file the way the format describes it: only what the editor writes. */
function readFLAC(d: Uint8Array) {
  let at = 32; const bits = (n: number) => { let v = 0; for (; n; n--, at++) v = v * 2 + ((d[at >> 3] >> (7 - (at & 7))) & 1); return v; }, signed = (n: number) => { const v = bits(n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; };
  const crc = (from: number, to: number, poly: number, w: number) => { let c = 0; for (let i = from; i < to; i++) { c ^= d[i] << (w - 8); for (let k = 0; k < 8; k++) c = c & (1 << (w - 1)) ? ((c << 1) ^ poly) & ((1 << w) - 1) : (c << 1) & ((1 << w) - 1); } return c; };
  let rate = 0, channels = 0, total = 0; for (let last = 0; !last;) { last = bits(1); const type = bits(7), size = bits(24), end = at + size * 8; if (type === 0) { bits(80); rate = bits(20); channels = bits(3) + 1; expect(bits(5)).toBe(15); total = bits(36); } at = end; }
  const out = Array.from({ length: channels }, () => [] as number[]);
  while (out[0].length < total) {
    const start = at >> 3; expect(bits(16)).toBe(0xfff8); const code = bits(4); expect(bits(4)).toBe(0); const how = bits(4); expect(bits(4)).toBe(8); let first = bits(8); for (; first & 0x40 && first & 0x80; first = (first << 1) & 0xff) bits(8); const size = code === 12 ? 4096 : bits(16) + 1; expect(crc(start, at >> 3, 0x07, 8)).toBe(bits(8));
    const list = Array.from({ length: channels }, (_, c) => {
      const bps = (how === 8 && c === 1) || (how === 9 && c === 0) || (how === 10 && c === 1) ? 17 : 16, type = bits(8) >> 1; if (type === 1) return Array.from({ length: size }, () => signed(bps));
      const order = type - 8, x = Array.from({ length: order }, () => signed(bps)); expect(bits(2)).toBe(0); const parts = 2 ** bits(4);
      for (let p = 0; p < parts; p++) { const k = bits(4); for (let i = p ? 0 : order; i < size / parts; i++) { let q = 0; while (!bits(1)) q++; const u = q * 2 ** k + bits(k), r = u & 1 ? -(u + 1) / 2 : u / 2, n = x.length; x.push(r + [0, x[n - 1], 2 * x[n - 1] - x[n - 2], 3 * x[n - 1] - 3 * x[n - 2] + x[n - 3], 4 * x[n - 1] - 6 * x[n - 2] + 4 * x[n - 3] - x[n - 4]][order]); } } return x;
    });
    if (at & 7) at += 8 - (at & 7); expect(crc(start, at >> 3, 0x8005, 16)).toBe(bits(16));
    for (let i = 0; i < size; i++) { let [a, b] = [list[0][i], list[1]?.[i]]; if (how === 8) b = a - b; else if (how === 9) a = a + b; else if (how === 10) { const m = a * 2 + (b & 1); [a, b] = [(m + b) / 2, (m - b) / 2]; } out[0].push(a); if (channels > 1) out[1].push(b); }
  }
  return { rate, pcm: out.map((c) => Int16Array.from(c)) };
}

test("FLAC: every sample comes back, and what repeats is in it", async () => {
  const l = wave(20000), near = l.map((x, i) => x + (i % 5)), other = wave(20000, 3), noise = Int16Array.from({ length: 5000 }, (_, i) => ((i * 48271) % 65536) - 32768), ends = Int16Array.from({ length: 4096 }, (_, i) => (i & 1 ? 32767 : -32768));
  for (const pcm of [[l], [l, near], [l, other], [noise, l.slice(0, 5000)], [ends, ends.map((x) => ~x)], [new Int16Array(3)], [new Int16Array(9000), new Int16Array(9000)]]) { const back = readFLAC(await buildFLAC({ pcm, rate: 32000 } as any)); expect(back.rate).toBe(32000); expect(back.pcm).toEqual(pcm); }
  const d = await buildFLAC({ pcm: [l, near], rate: 32000, loop: [1200, 18000] } as any); expect(d.length).toBeLessThan(20000 * 4 * 0.8); expect(taggedLoop(d)).toEqual({ start: 1200, end: 18000, rate: 32000 }); expect(taggedLoop(await buildFLAC({ pcm: [l], rate: 32000 } as any))).toBeNull();
});

test("BRSTM: close to the original, ends where the repeat does, one track for each pair", async () => {
  const pcm = [wave(40000), wave(40000, 2), wave(40000, 3), wave(40000, 4)], d = await buildBRSTM({ pcm, rate: 32000, loop: [5000, 33333] } as any), v = view(d), base = v.getUint32(0x10) + 8, tracks = base + v.getUint32(base + 12);
  expect(isBRSTM(d)).toBe(true); expect(v.getUint32(8)).toBe(d.length); expect([d[tracks], d[tracks + 1]]).toEqual([2, 1]); const back = decodeBRSTM(d); expect(back.rate).toBe(32000); expect(back.loop).toEqual([5000, 33333]);
  back.pcm.forEach((c, k) => { expect(c.length).toBe(33333); let e = 0, m = 0; c.forEach((x, i) => { e += (x - pcm[k][i]) ** 2; m += pcm[k][i] ** 2; }); expect(m / e).toBeGreaterThan(300); });
  const once = decodeBRSTM(await buildBRSTM({ pcm: [wave(100)], rate: 22050 } as any)); expect(once.loop).toBeNull(); expect(once.pcm[0].length).toBe(100); expect(() => decodeBRSTM(new Uint8Array(100))).toThrow();
});

test("MP3: frames one after the other, at a rate it can have", async () => {
  expect([32000, 22050.3, 9000, 6000, 96000].map(mp3Rate)).toEqual([32000, 22050, 11025, 8000, 48000]); let done = 0;
  const d = await buildMP3({ pcm: [wave(64000), wave(64000, 2)], rate: 32000, kbps: 192, step: (x: number) => { done = x; } } as any); expect(done).toBe(1); let at = 0, n = 0; while (at + 4 <= d.length) { expect(view(d).getUint16(at) & 0xffe0).toBe(0xffe0); at += Math.floor(144 * 192000 / 32000) + ((d[at + 2] >> 1) & 1); n++; } expect(n * 1152).toBeGreaterThanOrEqual(64000);
  expect((await buildMP3({ pcm: [wave(3000)], rate: 16000 } as any)).length).toBeGreaterThan(300); await expect(buildMP3({ pcm: [wave(10)], rate: 31000 } as any)).rejects.toThrow();
});

test("AIFF: its rate is a number of 80 bits, its samples begin with the high byte", () => {
  const d = buildAIFF({ pcm: [Int16Array.of(1, -2), Int16Array.of(3, 4)], rate: 32000 }), v = view(d); expect([word(d, 0), word(d, 8, 8), word(d, 38)]).toEqual(["FORM", "AIFFCOMM", "SSND"]); expect(v.getUint32(4)).toBe(d.length - 8);
  expect([v.getUint16(20), v.getUint32(22), v.getUint16(26), v.getUint16(28), v.getUint32(30)]).toEqual([2, 2, 16, 16383 + 14, 0xfa000000]); expect([54, 56, 58, 60].map((o) => v.getInt16(o))).toEqual([1, 3, -2, 4]);
  expect(readAIFF(d)).toEqual({ rate: 32000, pcm: [Int16Array.of(1, -2), Int16Array.of(3, 4)] }); expect([isAIFF(d), isAIFF(new Uint8Array(100))]).toEqual([true, false]); expect(readAIFF(buildAIFF({ pcm: [wave(77)], rate: 22050 }))).toEqual({ rate: 22050, pcm: [wave(77)] });
});

test("Ogg: pages with their packets, the length and what repeats", () => {
  const packets = [100, 255, 600, 70000, 3].map((n, i) => ({ data: new Uint8Array(n).fill(i + 1), length: 960 })).filter((p) => p.data.length < 60000), d = wrapOgg({ packets, channels: 2, samples: 3000, skip: 312, rate: 32000, loop: [480, 2880] } as any), v = view(d), found: number[][] = []; let at = 0, open: number[] = [], pages = 0, last = 0n;
  while (at < d.length) { expect(word(d, at)).toBe("OggS"); expect(v.getUint32(at + 18, true)).toBe(pages++); last = v.getBigUint64(at + 6, true); const n = d[at + 26]; let o = at + 27 + n; for (let i = 0; i < n; i++) { const s = d[at + 27 + i]; open.push(...d.subarray(o, o + s)); o += s; if (s < 255) { found.push(open); open = []; } } at = o; }
  expect(found.slice(2)).toEqual(packets.map((p) => [...p.data])); expect(String.fromCharCode(...found[0].slice(0, 8))).toBe("OpusHead"); expect(Number(last)).toBe(3312); expect(taggedLoop(d)).toEqual({ start: 480, end: 2880, rate: 48000 });
});

test("M4A: the table says where the sound is", () => {
  const frames = [Uint8Array.of(1, 2, 3), Uint8Array.of(4, 5)], d = wrapM4A({ frames, channels: 1, rate: 48000, config: aacConfig(48000, 1), bitrate: 128000, samples: 2000 }), s = new TextDecoder("latin1").decode(d), at = view(d).getUint32(s.indexOf("stco") + 12); expect([...d.subarray(at, at + 5)]).toEqual([1, 2, 3, 4, 5]); expect(aacConfig(48000, 2)).toEqual(Uint8Array.of(0x11, 0x90));
  let o = 0; const boxes: string[] = []; while (o < d.length) { boxes.push(word(d, o + 4)); o += view(d).getUint32(o); } expect(boxes).toEqual(["ftyp", "moov", "mdat"]); expect(o).toBe(d.length);
});

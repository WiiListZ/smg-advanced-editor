// Reads .7z archives (Copy, LZMA and LZMA2, one coder per folder): what the releases of Galaxy
// Level Engine are packed with. Everything is unpacked in memory; nothing is written here.

class Range {
  range = 0; code = 0; at = 0;
  constructor(readonly d: Uint8Array) {}
  start(at: number) { this.at = at + 1; this.range = 0xffffffff; this.code = 0; for (let i = 0; i < 4; i++) this.code = (this.code << 8 | this.d[this.at++]) >>> 0; }
  norm() { if (this.range < 0x1000000) { this.range = this.range << 8 >>> 0; this.code = (this.code << 8 | this.d[this.at++]) >>> 0; } }
  bit(p: Uint16Array, i: number) {
    this.norm(); const v = p[i], bound = (this.range >>> 11) * v;
    if (this.code < bound) { this.range = bound; p[i] = v + (2048 - v >> 5); return 0; }
    this.range = this.range - bound >>> 0; this.code = this.code - bound >>> 0; p[i] = v - (v >> 5); return 1;
  }
  direct(n: number) { let r = 0; while (n--) { this.norm(); this.range >>>= 1; const t = this.code >= this.range ? 1 : 0; if (t) this.code = this.code - this.range >>> 0; r = (r << 1 | t) >>> 0; } return r; }
  tree(p: Uint16Array, from: number, bits: number) { let m = 1; for (let i = 0; i < bits; i++) m = m << 1 | this.bit(p, from + m); return m - (1 << bits); }
  reverse(p: Uint16Array, from: number, bits: number) { let m = 1, s = 0; for (let i = 0; i < bits; i++) { const b = this.bit(p, from + m); m = m << 1 | b; s |= b << i; } return s; }
}
const probs = (n: number) => new Uint16Array(n).fill(1024);
class Lengths {
  choice = probs(2); low = probs(16 << 3); mid = probs(16 << 3); high = probs(256);
  read(r: Range, pos: number) { return !r.bit(this.choice, 0) ? r.tree(this.low, pos << 3, 3) : !r.bit(this.choice, 1) ? 8 + r.tree(this.mid, pos << 3, 3) : 16 + r.tree(this.high, 0, 8); }
}
class Lzma {
  lc = 0; lp = 0; pb = 0; state = 0; reps = [0, 0, 0, 0]; lit = probs(0); match = probs(0); rep = probs(0); rep0 = probs(0); rep1 = probs(0); rep2 = probs(0); long0 = probs(0); slot = probs(0); near = probs(0); align = probs(0); lens = new Lengths(); repLens = new Lengths(); n = 0;
  constructor(readonly r: Range, readonly out: Uint8Array) {}
  props(b: number) { if (b >= 225) throw new Error("The archive is damaged"); this.lc = b % 9; this.lp = Math.floor(b / 9) % 5; this.pb = Math.floor(b / 45); this.reset(); }
  reset() {
    this.state = 0; this.reps = [0, 0, 0, 0]; this.lit = probs(0x300 << this.lc + this.lp); this.match = probs(192); this.rep = probs(12); this.rep0 = probs(12); this.rep1 = probs(12); this.rep2 = probs(12); this.long0 = probs(192);
    this.slot = probs(256); this.near = probs(128); this.align = probs(16); this.lens = new Lengths(); this.repLens = new Lengths();
  }
  decode(end: number) {
    const { r, out } = this;
    while (this.n < end) {
      const pos = this.n & (1 << this.pb) - 1, s = this.state;
      if (!r.bit(this.match, (s << 4) + pos)) {
        const before = this.n ? out[this.n - 1] : 0, from = 0x300 * (((this.n & (1 << this.lp) - 1) << this.lc) + (before >> 8 - this.lc)); let m = 1;
        if (s >= 7) { let like = out[this.n - this.reps[0] - 1]; do { const b = like >> 7 & 1; like <<= 1; const bit = r.bit(this.lit, from + (1 + b << 8) + m); m = m << 1 | bit; if (b !== bit) break; } while (m < 0x100); }
        while (m < 0x100) m = m << 1 | r.bit(this.lit, from + m);
        out[this.n++] = m & 0xff; this.state = s < 4 ? 0 : s < 10 ? s - 3 : s - 6; continue;
      }
      let len: number;
      if (r.bit(this.rep, s)) {
        if (!r.bit(this.rep0, s)) { if (!r.bit(this.long0, (s << 4) + pos)) { this.state = s < 7 ? 9 : 11; if (this.reps[0] >= this.n) throw new Error("The archive is damaged"); out[this.n] = out[this.n - this.reps[0] - 1]; this.n++; continue; } }
        else { let d: number; const [a, b, c, e] = this.reps; if (!r.bit(this.rep1, s)) { d = b; this.reps = [d, a, c, e]; } else if (!r.bit(this.rep2, s)) { d = c; this.reps = [d, a, b, e]; } else { d = e; this.reps = [d, a, b, c]; } }
        len = this.repLens.read(r, pos); this.state = s < 7 ? 8 : 11;
      } else {
        len = this.lens.read(r, pos); this.state = s < 7 ? 7 : 10; const slot = r.tree(this.slot, Math.min(len, 3) << 6, 6); let d = slot;
        if (slot >= 4) { const bits = (slot >> 1) - 1; d = (2 | slot & 1) << bits >>> 0; if (slot < 14) d += r.reverse(this.near, d - slot, bits); else { d = (d + r.direct(bits - 4) * 16) >>> 0; d = (d + r.reverse(this.align, 0, 4)) >>> 0; } }
        this.reps = [d, this.reps[0], this.reps[1], this.reps[2]]; if (d === 0xffffffff) return;
      }
      len += 2; const d = this.reps[0] + 1; if (d > this.n || this.n + len > end) throw new Error("The archive is damaged"); for (; len--; this.n++) out[this.n] = out[this.n - d];
    }
  }
}
function lzma2(d: Uint8Array, size: number) {
  const out = new Uint8Array(size), r = new Range(d), z = new Lzma(r, out); let at = 0;
  for (;;) {
    const c = d[at++]; if (c === 0 || c === undefined) break;
    if (c < 0x80) { const n = (d[at] << 8 | d[at + 1]) + 1; at += 2; out.set(d.subarray(at, at + n), z.n); z.n += n; at += n; continue; }
    const raw = ((c & 0x1f) << 16 | d[at] << 8 | d[at + 1]) + 1, packed = (d[at + 2] << 8 | d[at + 3]) + 1, how = c >> 5 & 3; at += 4;
    if (how >= 2) z.props(d[at++]); else if (how === 1) z.reset();
    r.start(at); z.decode(z.n + raw); at += packed;
  }
  return out;
}
function lzma(d: Uint8Array, props: Uint8Array, size: number) { const out = new Uint8Array(size), r = new Range(d), z = new Lzma(r, out); z.props(props[0]); r.start(0); z.decode(size); return out; }

type Folder = { method: string; props: Uint8Array; size: number; subs: number[] };
class Reader {
  at = 0;
  constructor(readonly d: Uint8Array) {}
  byte() { if (this.at >= this.d.length) throw new Error("The archive is damaged"); return this.d[this.at++]; }
  bytes(n: number) { const b = this.d.subarray(this.at, this.at + n); this.at += n; return b; }
  number() { const first = this.byte(); let mask = 0x80, v = 0; for (let i = 0; i < 8; i++, mask >>= 1) { if (!(first & mask)) return v + (first & mask - 1) * 2 ** (8 * i); v += this.byte() * 2 ** (8 * i); } return v; }
  bits(n: number) { const out: boolean[] = []; let b = 0; for (let i = 0; i < n; i++) { if (i % 8 === 0) b = this.byte(); out.push(!!(b & 0x80 >> i % 8)); } return out; }
  defined(n: number) { return this.byte() ? Array(n).fill(true) as boolean[] : this.bits(n); }
}
function streams(r: Reader) {
  let pack = 0; const sizes: number[] = [], folders: Folder[] = [];
  for (let id = r.byte(); id; id = r.byte()) {
    if (id === 6) { pack = r.number(); const n = r.number(); for (let t = r.byte(); t; t = r.byte()) { if (t === 9) for (let i = 0; i < n; i++) sizes.push(r.number()); else if (t === 10) r.bytes(4 * r.defined(n).filter(Boolean).length); } }
    else if (id === 7) {
      if (r.byte() !== 11) throw new Error("The archive is damaged"); const n = r.number(); if (r.byte()) throw new Error("This kind of .7z archive is not supported");
      for (let i = 0; i < n; i++) { if (r.number() !== 1) throw new Error("This kind of .7z archive is not supported"); const f = r.byte(), method = [...r.bytes(f & 15)].map((b) => b.toString(16).padStart(2, "0")).join(""); if (f & 0x10) throw new Error("This kind of .7z archive is not supported"); folders.push({ method, props: f & 0x20 ? r.bytes(r.number()) : new Uint8Array(0), size: 0, subs: [] }); }
      if (r.byte() !== 12) throw new Error("The archive is damaged"); for (const f of folders) f.subs = [f.size = r.number()];
      for (let t = r.byte(); t; t = r.byte()) if (t === 10) r.bytes(4 * r.defined(n).filter(Boolean).length);
    } else if (id === 8) {
      let counts = folders.map(() => 1), t = r.byte(); if (t === 13) { counts = folders.map(() => r.number()); t = r.byte(); }
      if (t === 9) { folders.forEach((f, i) => { if (!counts[i]) { f.subs = []; return; } let left = f.size; f.subs = []; for (let k = 1; k < counts[i]; k++) { const s = r.number(); f.subs.push(s); left -= s; } f.subs.push(left); }); t = r.byte(); }
      for (; t; t = r.byte()) if (t === 10) r.bytes(4 * r.defined(folders.reduce((n, f, i) => n + (counts[i] === 1 ? 0 : counts[i]), 0)).filter(Boolean).length);
    } else throw new Error("The archive is damaged");
  }
  return { pack, sizes, folders };
}
function unpack(d: Uint8Array, s: ReturnType<typeof streams>) {
  let at = 32 + s.pack; return s.folders.map((f, i) => { const from = d.subarray(at, at + s.sizes[i]); at += s.sizes[i]; if (f.method === "21") return lzma2(from, f.size); if (f.method === "030101") return lzma(from, f.props, f.size); if (f.method === "00") return from; throw new Error("This kind of .7z archive is not supported"); });
}
export const is7z = (d: Uint8Array) => d.length > 32 && d[0] === 0x37 && d[1] === 0x7a && d[2] === 0xbc && d[3] === 0xaf;
/** The files of a .7z archive: name → bytes. */
export function un7z(d: Uint8Array) {
  if (!is7z(d)) throw new Error("This is not a .7z archive"); const v = new DataView(d.buffer, d.byteOffset, d.length), at = 32 + Number(v.getBigUint64(12, true)); let r = new Reader(d.subarray(at, at + Number(v.getBigUint64(20, true))));
  let id = r.byte(); while (id === 0x17) { r = new Reader(unpack(d, streams(r))[0]); id = r.byte(); } if (id !== 1) throw new Error("The archive is damaged");
  let body: ReturnType<typeof streams> | null = null; const out: Record<string, Uint8Array> = {};
  for (let t = r.byte(); t; t = r.byte()) {
    if (t === 4) { body = streams(r); continue; }
    if (t !== 5) throw new Error("This kind of .7z archive is not supported");
    const n = r.number(); let names: string[] = [], empty: boolean[] = Array(n).fill(false), blank: boolean[] = [];
    for (let p = r.number(); p; p = r.number()) { const size = r.number(), end = r.at + size; if (p === 14) empty = r.bits(n); else if (p === 15) blank = r.bits(empty.filter(Boolean).length); else if (p === 17) { r.byte(); names = new TextDecoder("utf-16le").decode(r.d.subarray(r.at, end)).split("\0").slice(0, n); } r.at = end; }
    const data = body ? unpack(d, body).flatMap((b, i) => { let o = 0; return body!.folders[i].subs.map((s) => b.subarray(o, o += s)); }) : []; let k = 0, e = 0;
    // What has no data is a folder, or a file with nothing in it.
    names.forEach((name, i) => { const path = name.replaceAll("\\", "/"); if (!empty[i]) out[path] = data[k++]; else if (blank[e++]) out[path] = new Uint8Array(0); });
  }
  return out;
}

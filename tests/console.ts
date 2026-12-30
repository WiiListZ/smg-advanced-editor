// A small copy of the console's processor, enough to run the code of the scripts without the game: it reads the
// same instructions, and what the game would answer (memory, texts, mathematics) is answered here. For tests only.
import { REGIONS } from "../web/js/lua/kamek.js";
import { fixed, general } from "../web/js/lua/vm.js";

const BASE = 0x80000000, SIZE = 0x4000000, MASK = SIZE - 1;
/** What an instruction costs when it is not one turn of the processor. */
const DEAR: Record<number, number> = { 7: 3 };

export class Console {
  buffer = new ArrayBuffer(SIZE); w = new Int32Array(this.buffer); b = new Uint8Array(this.buffer); h = new Uint16Array(this.buffer);
  r = new Int32Array(32); fb = new ArrayBuffer(256); f = new Float64Array(this.fb); fi = new Int32Array(this.fb); p1 = new Float64Array(32); cr = new Int32Array(8);
  lr = 0; ctr = 0; ca = 0; pc = 0; count = 0; cycles = 0; from = 0; to = 0; top = 0; gqr = new Int32Array(8); reservation = 0; log: string[] = []; times: number[] = [];
  /** After this many cycles it stops with an error. */
  limit = Infinity;
  stubs = new Map<number, (c: Console) => void>(); names = new Map<number, string>(); profile: Map<number, number> | null = null; trace: ((pc: number) => void) | null = null;

  // ---- Memory: words as this computer keeps them, so bytes and halves are counted the other way inside a word
  u8(a: number) { return this.b[(a & MASK) ^ 3]; } s8(a: number, v: number) { this.b[(a & MASK) ^ 3] = v; }
  u16(a: number) { return a & 1 ? (this.u8(a) << 8) | this.u8(a + 1) : this.h[((a & MASK) ^ 2) >> 1]; } s16(a: number, v: number) { if (a & 1) { this.s8(a, v >> 8); this.s8(a + 1, v); } else this.h[((a & MASK) ^ 2) >> 1] = v; }
  s32(a: number) { this.look(a); return a & 3 ? (this.u16(a) << 16) | this.u16(a + 2) : this.w[(a & MASK) >> 2]; } w32(a: number, v: number) { this.look(a); if (a & 3) { this.s16(a, v >>> 16); this.s16(a + 2, v); } else this.w[(a & MASK) >> 2] = v; }
  look(a: number) { if ((a >>> 0) < BASE + 0x100 || (a >>> 0) >= BASE + SIZE) throw new Error(`Nothing is at ${(a >>> 0).toString(16)} (from ${this.where(this.pc)})`); }
  tf = new Float32Array(1); ti = new Int32Array(this.tf.buffer);
  f32(a: number) { this.ti[0] = this.s32(a); return this.tf[0]; } wf32(a: number, v: number) { this.tf[0] = v; this.w32(a, this.ti[0]); }
  td = new Float64Array(1); tdi = new Int32Array(this.td.buffer);
  f64(a: number) { this.tdi[1] = this.s32(a); this.tdi[0] = this.s32(a + 4); return this.td[0]; } wf64(a: number, v: number) { this.td[0] = v; this.w32(a, this.tdi[1]); this.w32(a + 4, this.tdi[0]); }
  text(a: number) { const out = []; for (let c; (c = this.u8(a++)); ) out.push(c); return new TextDecoder().decode(Uint8Array.from(out)); } putText(a: number, s: string) { const t = new TextEncoder().encode(s); t.forEach((c, i) => this.s8(a + i, c)); this.s8(a + t.length, 0); }
  put(a: number, bytes: Uint8Array) { bytes.forEach((v, i) => this.s8(a + i, v)); }
  take(size: number, align = 32) { this.top = (this.top + align - 1) & -align; const a = this.top; this.top = (this.top + size) | 0; if ((this.top & MASK) > SIZE - 0x100000) throw new Error("The memory is over"); return a; }

  /** machine: openMachine(…). The names the game answers for are looked up in the lists of that region. */
  constructor(machine: any, region = "SB4E") {
    const list = machine.addresses[region]; machine.names.forEach((n: string, i: number) => { if (n && list[i]) this.names.set(list[i] | 0, n); });
    this.top = (BASE + 0x1000000) | 0; for (const [a, n] of this.names) this.stubs.set(a, GAME[n] || (() => { throw new Error(`The game's ${n} is not here`); }));
  }
  region = REGIONS;
  /** Puts code in memory. → where it is */
  load(memory: Uint8Array, size: number) { const at = this.take(size); this.put(at, memory); this.from = at; this.to = at + size; return at; }
  where(a: number) { return this.names.get(a) || `${(a >>> 0).toString(16)} (+${((a - this.from) >>> 0).toString(16)})`; }
  /** Calls a function: numbers in r3 and on, decimals in f1 and on. → r3 */
  call(at: number, args: number[] = [], decimals: number[] = []) {
    const keep = this.lr, back = this.pc; if (!this.r[1]) this.r[1] = this.take(0x20000) + 0x1ff00; const sp = this.r[1]; this.r[1] = (this.r[1] - 64) & ~15; args.forEach((v, i) => (this.r[3 + i] = v)); decimals.forEach((v, i) => (this.f[1 + i] = v)); const HERE = 0x7ffffff0; this.lr = HERE; this.pc = at | 0;
    this.run(HERE); this.r[1] = sp; this.lr = keep; this.pc = back; return this.r[3];
  }
  cond(k: number, a: number, b: number) { this.cr[k] = a < b ? 8 : a > b ? 4 : a === b ? 2 : 1; }
  dot(v: number) { this.cr[0] = v < 0 ? 8 : v > 0 ? 4 : 2; }
  load1(a: number, q: number) { const t = this.gqr[q] >> 16; if (t & 7) throw new Error("This form of numbers is not here"); return this.f32(a); }

  run(end: number) {
    const { r, f, fi, p1, cr, stubs } = this; let pc = this.pc;
    for (;;) {
      if (pc === end) { this.pc = pc; return; } if (this.cycles > this.limit) throw new Error(`It goes on for too long: ${this.where(pc)}`);
      if ((pc >>> 0) < (this.from >>> 0) || (pc >>> 0) >= (this.to >>> 0)) {
        const s = stubs.get(pc); this.pc = pc; if (!s) throw new Error(`It jumped to ${this.where(pc)}, from ${this.where(this.lr)}`); this.cycles += 12; if (this.profile) this.profile.set(pc, (this.profile.get(pc) || 0) + 1); const lr = this.lr; s(this); this.lr = lr; pc = lr; continue;
      }
      this.pc = pc; if (this.trace) this.trace(pc); if (this.profile) this.profile.set(pc, (this.profile.get(pc) || 0) + 1);
      const i = this.w[(pc & MASK) >> 2], op = i >>> 26, D = (i >> 21) & 31, A = (i >> 16) & 31, B = (i >> 11) & 31, C = (i >> 6) & 31, imm = (i << 16) >> 16; let next = (pc + 4) | 0; this.count++; this.cycles++;
      switch (op) {
        case 7: r[D] = Math.imul(r[A], imm); this.cycles += DEAR[7]; break;
        case 8: { const a = r[A]; r[D] = imm - a; this.ca = (imm >>> 0) >= (a >>> 0) ? 1 : 0; break; }
        case 10: { const a = r[A] >>> 0, b = i & 0xffff; cr[D >> 2] = a < b ? 8 : a > b ? 4 : 2; break; }
        case 11: { const a = r[A]; cr[D >> 2] = a < imm ? 8 : a > imm ? 4 : 2; break; }
        case 12: case 13: { const s = (r[A] >>> 0) + (imm >>> 0); this.ca = s > 0xffffffff ? 1 : 0; r[D] = s | 0; if (op === 13) this.dot(r[D]); break; }
        case 14: r[D] = (A ? r[A] : 0) + imm; break;
        case 15: r[D] = (A ? r[A] : 0) + (imm << 16); break;
        case 16: { if (this.branch(D, A)) next = (i & 2 ? 0 : pc) + ((i & 0xfffc) << 16 >> 16); if (i & 1) this.lr = pc + 4; next |= 0; break; }
        case 18: next = ((i & 2 ? 0 : pc) + ((i & 0x3fffffc) << 6 >> 6)) | 0; if (i & 1) this.lr = pc + 4; break;
        case 19: { const x = (i >> 1) & 1023;
          if (x === 16) { const to = this.lr; if (this.branch(D, A)) next = to & ~3; if (i & 1) this.lr = pc + 4; } else if (x === 528) { if (this.branch(D, A)) next = this.ctr & ~3; if (i & 1) this.lr = pc + 4; }
          else if (x === 150) { /* isync */ } else if (x === 0) cr[D >> 2] = cr[A >> 2]; else { const a = this.bit(A), b = this.bit(B), v = x === 257 ? a & b : x === 129 ? a & (b ^ 1) : x === 289 ? 1 ^ a ^ b : x === 225 ? 1 ^ (a & b) : x === 33 ? 1 ^ (a | b) : x === 449 ? a | b : x === 417 ? a | (b ^ 1) : x === 193 ? a ^ b : -1; if (v < 0) this.unknown(i, pc); const m = 8 >> (D & 3); cr[D >> 2] = v ? cr[D >> 2] | m : cr[D >> 2] & ~m; } break; }
        case 20: { const m = mask((i >> 6) & 31, (i >> 1) & 31), v = rot(r[D], B); r[A] = (r[A] & ~m) | (v & m); if (i & 1) this.dot(r[A]); break; }
        case 21: r[A] = rot(r[D], B) & mask((i >> 6) & 31, (i >> 1) & 31); if (i & 1) this.dot(r[A]); break;
        case 23: r[A] = rot(r[D], r[B] & 31) & mask((i >> 6) & 31, (i >> 1) & 31); if (i & 1) this.dot(r[A]); break;
        case 24: r[A] = r[D] | (i & 0xffff); break; case 25: r[A] = r[D] | (i << 16); break; case 26: r[A] = r[D] ^ (i & 0xffff); break; case 27: r[A] = r[D] ^ (i << 16); break;
        case 28: r[A] = r[D] & (i & 0xffff); this.dot(r[A]); break; case 29: r[A] = r[D] & (i << 16); this.dot(r[A]); break;
        case 31: this.wide(i, D, A, B, pc); break;
        case 32: r[D] = this.s32((A ? r[A] : 0) + imm); break; case 33: { const a = (r[A] + imm) | 0; r[D] = this.s32(a); r[A] = a; break; }
        case 34: this.look((A ? r[A] : 0) + imm); r[D] = this.u8((A ? r[A] : 0) + imm); break; case 35: { const a = (r[A] + imm) | 0; r[D] = this.u8(a); r[A] = a; break; }
        case 36: this.w32((A ? r[A] : 0) + imm, r[D]); break; case 37: { const a = (r[A] + imm) | 0; this.w32(a, r[D]); r[A] = a; break; }
        case 38: this.look((A ? r[A] : 0) + imm); this.s8((A ? r[A] : 0) + imm, r[D]); break; case 39: { const a = (r[A] + imm) | 0; this.s8(a, r[D]); r[A] = a; break; }
        case 40: this.look((A ? r[A] : 0) + imm); r[D] = this.u16((A ? r[A] : 0) + imm); break; case 41: { const a = (r[A] + imm) | 0; r[D] = this.u16(a); r[A] = a; break; }
        case 42: r[D] = (this.u16((A ? r[A] : 0) + imm) << 16) >> 16; break; case 43: { const a = (r[A] + imm) | 0; r[D] = (this.u16(a) << 16) >> 16; r[A] = a; break; }
        case 44: this.look((A ? r[A] : 0) + imm); this.s16((A ? r[A] : 0) + imm, r[D]); break; case 45: { const a = (r[A] + imm) | 0; this.s16(a, r[D]); r[A] = a; break; }
        case 46: { let a = (A ? r[A] : 0) + imm; for (let k = D; k < 32; k++, a += 4) r[k] = this.s32(a); this.cycles += 31 - D; break; } case 47: { let a = (A ? r[A] : 0) + imm; for (let k = D; k < 32; k++, a += 4) this.w32(a, r[k]); this.cycles += 31 - D; break; }
        case 48: f[D] = p1[D] = this.f32((A ? r[A] : 0) + imm); break; case 49: { const a = (r[A] + imm) | 0; f[D] = p1[D] = this.f32(a); r[A] = a; break; }
        case 50: case 51: { const a = ((A ? r[A] : 0) + imm) | 0; fi[D * 2 + 1] = this.s32(a); fi[D * 2] = this.s32(a + 4); if (op === 51) r[A] = a; break; }
        case 52: this.wf32((A ? r[A] : 0) + imm, f[D]); break; case 53: { const a = (r[A] + imm) | 0; this.wf32(a, f[D]); r[A] = a; break; }
        case 54: case 55: { const a = ((A ? r[A] : 0) + imm) | 0; this.w32(a, fi[D * 2 + 1]); this.w32(a + 4, fi[D * 2]); if (op === 55) r[A] = a; break; }
        case 56: case 60: { const a = (A ? r[A] : 0) + ((i << 20) >> 20), q = (i >> 12) & 7; if (this.gqr[q]) this.unknown(i, pc); if (op === 56) { f[D] = this.f32(a); p1[D] = i & 0x8000 ? 1 : this.f32(a + 4); } else { this.wf32(a, f[D]); if (!(i & 0x8000)) this.wf32(a + 4, p1[D]); } break; }
        case 4: this.paired(i, D, A, B, C, pc); break;
        case 59: { const x = (i >> 1) & 31, R = Math.fround; switch (x) { case 18: f[D] = R(f[A] / f[B]); this.cycles += 16; break; case 20: f[D] = R(f[A] - f[B]); break; case 21: f[D] = R(f[A] + f[B]); break; case 24: f[D] = R(1 / f[B]); this.cycles += 9; break; case 25: f[D] = R(f[A] * f[C]); break; case 28: f[D] = R(f[A] * f[C] - f[B]); break; case 29: f[D] = R(f[A] * f[C] + f[B]); break; case 30: f[D] = R(-(f[A] * f[C] - f[B])); break; case 31: f[D] = R(-(f[A] * f[C] + f[B])); break; default: this.unknown(i, pc); } p1[D] = f[D]; break; }
        case 63: this.decimal(i, D, A, B, C, pc); break;
        default: this.unknown(i, pc);
      }
      pc = next;
    }
  }
  bit(n: number) { return (this.cr[n >> 2] >> (3 - (n & 3))) & 1; }
  branch(bo: number, bi: number) { let ok = true; if (!(bo & 4)) { this.ctr = (this.ctr - 1) | 0; ok = (this.ctr !== 0) !== !!(bo & 2); } return ok && (!!(bo & 16) || this.bit(bi) === ((bo >> 3) & 1)); }
  unknown(i: number, pc: number): never { throw new Error(`The instruction ${(i >>> 0).toString(16)} at ${this.where(pc)} is not known`); }
  wide(i: number, D: number, A: number, B: number, pc: number) {
    const { r, f } = this, x = (i >> 1) & 1023, rc = i & 1, ea = () => ((A ? r[A] : 0) + r[B]) | 0; let v = 0, to = D;
    switch (x) {
      case 0: { const a = r[A], b = r[B]; this.cr[D >> 2] = a < b ? 8 : a > b ? 4 : 2; return; } case 32: { const a = r[A] >>> 0, b = r[B] >>> 0; this.cr[D >> 2] = a < b ? 8 : a > b ? 4 : 2; return; }
      case 266: v = r[A] + r[B]; break; case 40: v = r[B] - r[A]; break; case 104: v = -r[A]; break; case 235: v = Math.imul(r[A], r[B]); this.cycles += 4; break;
      case 10: { const s = (r[A] >>> 0) + (r[B] >>> 0); this.ca = s > 0xffffffff ? 1 : 0; v = s; break; } case 138: { const s = (r[A] >>> 0) + (r[B] >>> 0) + this.ca; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; }
      case 8: { const s = (~r[A] >>> 0) + (r[B] >>> 0) + 1; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; } case 136: { const s = (~r[A] >>> 0) + (r[B] >>> 0) + this.ca; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; }
      case 202: { const s = (r[A] >>> 0) + this.ca; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; } case 234: { const s = (r[A] >>> 0) + this.ca + 0xffffffff; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; } case 200: { const s = (~r[A] >>> 0) + this.ca; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; } case 232: { const s = (~r[A] >>> 0) + this.ca + 0xffffffff; this.ca = s > 0xffffffff ? 1 : 0; v = s; break; }
      case 75: v = Number((BigInt(r[A]) * BigInt(r[B])) >> 32n); this.cycles += 4; break; case 11: v = Number((BigInt(r[A] >>> 0) * BigInt(r[B] >>> 0)) >> 32n) | 0; this.cycles += 4; break; case 491: v = r[B] ? (r[A] / r[B]) | 0 : 0; this.cycles += 39; break; case 459: v = r[B] ? ((r[A] >>> 0) / (r[B] >>> 0)) >>> 0 : 0; this.cycles += 39; break;
      case 28: v = r[D] & r[B]; to = A; break; case 60: v = r[D] & ~r[B]; to = A; break; case 284: v = ~(r[D] ^ r[B]); to = A; break; case 476: v = ~(r[D] & r[B]); to = A; break; case 124: v = ~(r[D] | r[B]); to = A; break; case 444: v = r[D] | r[B]; to = A; break; case 412: v = r[D] | ~r[B]; to = A; break; case 316: v = r[D] ^ r[B]; to = A; break;
      case 24: v = r[B] & 32 ? 0 : r[D] << (r[B] & 31); to = A; break; case 536: v = r[B] & 32 ? 0 : r[D] >>> (r[B] & 31); to = A; break; case 792: { const n = r[B] & 63, s = r[D]; v = n > 31 ? s >> 31 : s >> n; this.ca = s < 0 && (n > 31 ? s !== 0 : (s & ((1 << n) - 1)) !== 0) ? 1 : 0; to = A; break; } case 824: { const s = r[D]; v = s >> B; this.ca = s < 0 && B && (s & ((1 << B) - 1)) !== 0 ? 1 : 0; to = A; break; }
      case 26: v = Math.clz32(r[D]); to = A; break; case 954: v = (r[D] << 24) >> 24; to = A; break; case 922: v = (r[D] << 16) >> 16; to = A; break;
      case 23: r[D] = this.s32(ea()); return; case 55: { const a = ea(); r[D] = this.s32(a); r[A] = a; return; } case 87: this.look(ea()); r[D] = this.u8(ea()); return; case 119: { const a = ea(); r[D] = this.u8(a); r[A] = a; return; } case 279: this.look(ea()); r[D] = this.u16(ea()); return; case 311: { const a = ea(); r[D] = this.u16(a); r[A] = a; return; } case 343: r[D] = (this.u16(ea()) << 16) >> 16; return;
      case 151: this.w32(ea(), r[D]); return; case 183: { const a = ea(); this.w32(a, r[D]); r[A] = a; return; } case 215: this.look(ea()); this.s8(ea(), r[D]); return; case 247: { const a = ea(); this.s8(a, r[D]); r[A] = a; return; } case 407: this.look(ea()); this.s16(ea(), r[D]); return; case 439: { const a = ea(); this.s16(a, r[D]); r[A] = a; return; }
      case 535: f[D] = this.p1[D] = this.f32(ea()); return; case 567: { const a = ea(); f[D] = this.p1[D] = this.f32(a); r[A] = a; return; } case 599: case 631: { const a = ea(); this.fi[D * 2 + 1] = this.s32(a); this.fi[D * 2] = this.s32(a + 4); if (x === 631) r[A] = a; return; } case 663: this.wf32(ea(), f[D]); return; case 695: { const a = ea(); this.wf32(a, f[D]); r[A] = a; return; } case 727: case 759: { const a = ea(); this.w32(a, this.fi[D * 2 + 1]); this.w32(a + 4, this.fi[D * 2]); if (x === 759) r[A] = a; return; } case 983: this.w32(ea(), this.fi[D * 2]); return;
      case 339: { const s = ((i >> 16) & 31) | (((i >> 11) & 31) << 5); r[D] = s === 8 ? this.lr : s === 9 ? this.ctr : s >= 912 && s < 920 ? this.gqr[s - 912] : s === 1 ? this.ca << 29 : this.unknown(i, pc); return; } case 467: { const s = ((i >> 16) & 31) | (((i >> 11) & 31) << 5); if (s === 8) this.lr = r[D]; else if (s === 9) this.ctr = r[D]; else if (s >= 912 && s < 920) this.gqr[s - 912] = r[D]; else if (s === 1) this.ca = (r[D] >>> 29) & 1; else this.unknown(i, pc); return; }
      case 19: { let n = 0; for (let k = 0; k < 8; k++) n = (n << 4) | this.cr[k]; r[D] = n; return; } case 144: { const m = (i >> 12) & 255; for (let k = 0; k < 8; k++) if (m & (128 >> k)) this.cr[k] = (r[D] >>> (28 - k * 4)) & 15; return; }
      case 83: r[D] = 0x8000; return; case 146: return; case 371: r[D] = Math.floor(this.cycles / 12) | 0; return;
      case 598: case 854: case 86: case 470: case 54: case 278: case 246: case 982: return; case 1014: { const a = ea() & ~31; for (let k = 0; k < 32; k += 4) this.w32(a + k, 0); return; }
      default: this.unknown(i, pc);
    }
    r[to] = v; if (rc) this.dot(r[to]);
  }
  decimal(i: number, D: number, A: number, B: number, C: number, pc: number) {
    const { f, fi } = this, x = (i >> 1) & 31, y = (i >> 1) & 1023;
    switch (x) { case 18: f[D] = f[A] / f[B]; this.cycles += 30; return; case 20: f[D] = f[A] - f[B]; return; case 21: f[D] = f[A] + f[B]; return; case 23: f[D] = f[A] >= 0 ? f[C] : f[B]; return; case 25: f[D] = f[A] * f[C]; return; case 26: f[D] = 1 / Math.sqrt(f[B]); this.cycles += 4; return; case 28: f[D] = f[A] * f[C] - f[B]; return; case 29: f[D] = f[A] * f[C] + f[B]; return; case 30: f[D] = -(f[A] * f[C] - f[B]); return; case 31: f[D] = -(f[A] * f[C] + f[B]); return; }
    switch (y) {
      case 0: case 32: this.cond(D >> 2, f[A], f[B]); return; case 12: f[D] = this.p1[D] = Math.fround(f[B]); return; case 72: { const a = fi[B * 2], b = fi[B * 2 + 1]; fi[D * 2] = a; fi[D * 2 + 1] = b; return; } case 40: case 264: case 136: { const a = fi[B * 2], b = fi[B * 2 + 1]; fi[D * 2] = a; fi[D * 2 + 1] = y === 40 ? b ^ 0x80000000 : y === 264 ? b & 0x7fffffff : b | 0x80000000; return; }
      case 14: case 15: { const v = f[B], n = v !== v ? -0x80000000 : y === 15 ? Math.trunc(v) : roundEven(v); fi[D * 2] = n > 0x7fffffff ? 0x7fffffff : n < -0x80000000 ? -0x80000000 : n; fi[D * 2 + 1] = 0xfff80000; return; }
      case 583: fi[D * 2] = 0; fi[D * 2 + 1] = 0xfff80000; return; case 711: case 70: case 38: case 134: return;
    }
    this.unknown(i, pc);
  }
  paired(i: number, D: number, A: number, B: number, C: number, pc: number) {
    const { f, p1 } = this, R = Math.fround, x = (i >> 1) & 31, y = (i >> 1) & 1023, put = (a: number, b: number) => { f[D] = R(a); p1[D] = R(b); };
    switch (x) { case 18: put(f[A] / f[B], p1[A] / p1[B]); this.cycles += 16; return; case 20: put(f[A] - f[B], p1[A] - p1[B]); return; case 21: put(f[A] + f[B], p1[A] + p1[B]); return; case 25: put(f[A] * f[C], p1[A] * p1[C]); return; case 12: put(f[A] * f[C], p1[A] * f[C]); return; case 13: put(f[A] * p1[C], p1[A] * p1[C]); return; case 28: put(f[A] * f[C] - f[B], p1[A] * p1[C] - p1[B]); return; case 29: put(f[A] * f[C] + f[B], p1[A] * p1[C] + p1[B]); return; case 14: put(f[A] * f[C] + f[B], p1[A] * f[C] + p1[B]); return; case 10: put(f[A] + p1[B], p1[C]); return; case 11: put(f[C], f[A] + p1[B]); return; }
    switch (y) { case 72: put(f[B], p1[B]); return; case 40: put(-f[B], -p1[B]); return; case 528: put(f[A], f[B]); return; case 560: put(f[A], p1[B]); return; case 592: put(p1[A], f[B]); return; case 624: put(p1[A], p1[B]); return; }
    this.unknown(i, pc);
  }
}
const rot = (v: number, n: number) => (n ? (v << n) | (v >>> (32 - n)) : v), mask = (m: number, e: number) => { const a = 0xffffffff >>> m, b = e === 31 ? 0xffffffff : ~(0xffffffff >>> (e + 1)); return m <= e ? a & b : a | b; }, roundEven = (v: number) => { const n = Math.round(v); return Math.abs(v % 1) === 0.5 && n % 2 ? n - 1 : n; };

// ---- What the game has: the same names, answered here
const GAME: Record<string, (c: Console) => void> = {}, give = (names: string, fn: (c: Console) => void) => { for (const n of names.split(" ")) GAME[n] = fn; }, real = (names: string, fn: (...a: number[]) => number) => give(names, (c) => { c.f[1] = fn(c.f[1], c.f[2]); c.cycles += 40; });
give("memcpy __memcpy memmove", (c) => { const [, , , d, s, n] = c.r; c.cycles += 10 + (n >> 2); if (!((d | s | n) & 3) && n > 0) { c.look(d); c.look(s); c.w.copyWithin((d & MASK) >> 2, (s & MASK) >> 2, ((s & MASK) + n) >> 2); } else if (d <= s) for (let i = 0; i < n; i++) c.s8(d + i, c.u8(s + i)); else for (let i = n; i--; ) c.s8(d + i, c.u8(s + i)); });
give("memset", (c) => { const [, , , d, v, n] = c.r; c.cycles += 10 + (n >> 2); for (let i = 0; i < n; i++) c.s8(d + i, v); });
give("memcmp strncmp strcmp", () => {}); GAME.memcmp = (c) => { const [, , , a, b, n] = c.r; for (let i = 0; i < n; i++) { const d = c.u8(a + i) - c.u8(b + i); if (d) { c.r[3] = d; return; } } c.r[3] = 0; };
GAME.strcmp = (c) => { const [, , , a, b] = c.r; for (let i = 0; ; i++) { const x = c.u8(a + i), d = x - c.u8(b + i); c.cycles += 5; if (d || !x) { c.r[3] = d; return; } } }; GAME.strncmp = (c) => { const [, , , a, b, n] = c.r; for (let i = 0; i < n; i++) { const x = c.u8(a + i), d = x - c.u8(b + i); c.cycles += 5; if (d || !x) { c.r[3] = d; return; } } c.r[3] = 0; };
give("strlen", (c) => { let n = 0; while (c.u8(c.r[3] + n)) n++; c.r[3] = n; c.cycles += n * 2; }); give("strchr", (c) => { let a = c.r[3]; const v = c.r[4] & 255; for (;; a++) { const x = c.u8(a); if (x === v) { c.r[3] = a; return; } if (!x) { c.r[3] = 0; return; } } }); give("strcpy", (c) => { let i = 0; for (;; i++) { const v = c.u8(c.r[4] + i); c.s8(c.r[3] + i, v); if (!v) return; } });
real("floor floor__Ff", Math.floor); real("ceil", Math.ceil); real("fmod", (a, b) => a % b); real("pow", Math.pow); real("sin", Math.sin); real("cos", Math.cos); real("tan", Math.tan); real("asin", Math.asin); real("acos", Math.acos); real("atan", Math.atan); real("atan2", Math.atan2); real("sqrt", Math.sqrt); real("exp", Math.exp); real("log", Math.log); real("log10", Math.log10); give("ldexp", (c) => { c.f[1] = c.f[1] * 2 ** c.r[3]; });
const printed = (c: Console, form: string, words: () => number, reals: () => number) => form.replace(/%([-+ #0]*)(\d*)(?:\.(\d+|\*))?(l*h*)([%a-zA-Z])/g, (_all, flags, width, digits, _l, t) => {
  if (digits === "*") digits = String(words());
  if (t === "%") return "%"; let s: string; if (t === "s") s = c.text(words()); else if (t === "d" || t === "i") s = String(words() | 0); else if (t === "u") s = String(words() >>> 0); else if (t === "x" || t === "X") { s = (words() >>> 0).toString(16); if (t === "X") s = s.toUpperCase(); } else if (t === "c") s = String.fromCharCode(words()); else if (t === "p") s = (words() >>> 0).toString(16);
  else if (t === "f") s = fixed(reals(), digits === undefined ? 6 : +digits); else if (t === "e") s = reals().toExponential(digits === undefined ? 6 : +digits).replace(/e([+-])(\d)$/, "e$10$2"); else if (t === "g") { s = general(reals(), digits === undefined ? 6 : +digits || 1); } else throw new Error(`%${t}`);
  if (flags.includes("+") && !s.startsWith("-") && "dfeg".includes(t)) s = `+${s}`; const n = +width || 0; return flags.includes("-") ? s.padEnd(n) : flags.includes("0") && t !== "s" ? (s.startsWith("-") ? `-${s.slice(1).padStart(n - 1, "0")}` : s.padStart(n, "0")) : s.padStart(n);
});
/** Values after the last named one: in registers first, then in memory. */
const rest = (c: Console, first: number) => { let r = first, f = 1, at = c.r[1] + 8; return [() => (r <= 10 ? c.r[r++] : (at += 4, c.s32(at - 4))), () => (f <= 8 ? c.f[f++] : (at = (at + 7) & ~7, at += 8, c.f64(at - 8)))] as const; };
give("OSReport", (c) => { c.times.push(c.cycles); c.log.push(printed(c, c.text(c.r[3]), ...rest(c, 4)).replace(/\n$/, "")); });
give("snprintf", (c) => { const s = printed(c, c.text(c.r[5]), ...rest(c, 6)), n = c.r[4]; if (n) c.putText(c.r[3], s.slice(0, n - 1)); c.r[3] = s.length; c.cycles += 300; }); give("sprintf", (c) => { const s = printed(c, c.text(c.r[4]), ...rest(c, 5)); c.putText(c.r[3], s); c.r[3] = s.length; });
give("getSceneHeapGDDR3__2MRFv getStationedHeapGDDR3__2MRFv getCurrentHeap__2MRFv", (c) => { c.r[3] = BASE + 0x200; }); give("getFreeSize__7JKRHeapFv", (c) => { c.r[3] = 0x1800000 - (c.top & MASK) + 0x1000000; }); give("__nwa__FUlP7JKRHeapi __nw__FUlP7JKRHeapi", (c) => { c.r[3] = c.take(c.r[3], Math.max(4, Math.abs(c.r[5]))); }); give("__nw__FUl __nwa__FUl", (c) => { c.r[3] = c.take(c.r[3]); }); give("__dl__FPv __dla__FPv", () => {});
give("OSDisableInterrupts OSEnableInterrupts OSRestoreInterrupts", (c) => { c.r[3] = 1; }); give("OSGetCurrentThread", (c) => { c.r[3] = BASE + 0x300; }); give("OSGetTime", (c) => { c.r[3] = 0; c.r[4] = 1; });
export const gameHas = give;

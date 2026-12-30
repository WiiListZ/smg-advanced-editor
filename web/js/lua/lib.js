// The standard library of Lua for the try-out. cpp/LuaLib.cpp is the same for the game: the names here
// are the "fn" of api.js. A function receives the machine and the values, and gives back one value or a list.
import { Vec, Table, Func, Thread, Env, Thing, truth, said, typeOf, numberText, general, fixed, power, readNumber } from "./vm.js";
const V = (x, y, z) => new Vec(x, y, z), len = (a) => Math.fround(Math.hypot(a.x, a.y, a.z)), unit = (a) => { const n = len(a); return n > 0.0001 ? V(a.x / n, a.y / n, a.z / n) : V(0, 0, 0); }, dot = (a, b) => Math.fround(a.x * b.x + a.y * b.y + a.z * b.z), cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const MANY = 4000, whole = (x) => Math.trunc(x), rest = (vm, n) => { if (n > MANY) throw vm.fail("too many values at once"); return n; };
/** Lua counts from 1, and from the end with negative numbers. */
const place = (i, n) => (i < 0 ? Math.max(0, n + i + 1) : i);
const at = (o, k) => (o instanceof Table ? o.get(k) : undefined);

// ---- Patterns: the same small language as in Lua
const letter = (c) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122), digit = (c) => c >= 48 && c <= 57, space = (c) => c === 32 || (c >= 9 && c <= 13), graph = (c) => c > 32 && c < 127;
const CLASS = { a: letter, d: digit, l: (c) => c >= 97 && c <= 122, u: (c) => c >= 65 && c <= 90, s: space, w: (c) => letter(c) || digit(c), x: (c) => digit(c) || (c >= 65 && c <= 70) || (c >= 97 && c <= 102), p: (c) => graph(c) && !letter(c) && !digit(c), c: (c) => c < 32 || c === 127, g: graph };
class Match {
  constructor(vm, s, p) { this.vm = vm; this.s = s; this.p = p; this.level = 0; this.caps = []; this.depth = 0; }
  bad(text) { return this.vm.fail(`this pattern is wrong: ${text}`); }
  single(c, cl) { const k = cl.toLowerCase(), f = CLASS[k]; if (!f || !letter(cl.charCodeAt(0))) return String.fromCharCode(c) === cl; const r = f(c); return k === cl ? r : !r; }
  end(i) { const { p } = this; if (i >= p.length) throw this.bad("it ends too soon"); const c = p[i++]; if (c === "%") { if (i >= p.length) throw this.bad("it ends with %"); return i + 1; } if (c === "[") { if (p[i] === "^") i++; do { if (i >= p.length) throw this.bad("a [ is never closed"); const x = p[i++]; if (x === "%") i++; } while (p[i] !== "]" || i >= p.length); return i + 1; } return i; }
  set(c, i, e) { const { p } = this; let yes = true; if (p[i + 1] === "^") { yes = false; i++; } while (++i < e) { if (p[i] === "%") { i++; if (this.single(c, p[i])) return yes; } else if (p[i + 1] === "-" && i + 2 < e) { i += 2; if (p.charCodeAt(i - 2) <= c && c <= p.charCodeAt(i)) return yes; } else if (p.charCodeAt(i) === c) return yes; } return !yes; }
  one(si, i, e) { if (si >= this.s.length) return false; const c = this.s.charCodeAt(si); switch (this.p[i]) { case ".": return true; case "%": return this.single(c, this.p[i + 1]); case "[": return this.set(c, i, e - 1); default: return this.p.charCodeAt(i) === c; } }
  go(si, i) {
    if (++this.depth > 180) throw this.bad("it is too complicated");
    try {
      const { s, p } = this;
      for (;;) {
        if (i >= p.length) return si;
        switch (p[i]) {
          case "(": { const here = p[i + 1] === ")"; this.caps[this.level++] = { at: si, n: here ? -2 : -1 }; if (this.level > 32) throw this.bad("too many ( )"); const r = this.go(si, i + (here ? 2 : 1)); if (r < 0) this.level--; return r; }
          case ")": { let l = this.level - 1; while (l >= 0 && this.caps[l].n !== -1) l--; if (l < 0) throw this.bad("a ) has no ("); this.caps[l].n = si - this.caps[l].at; const r = this.go(si, i + 1); if (r < 0) this.caps[l].n = -1; return r; }
          case "$": if (i + 1 === p.length) return si === s.length ? si : -1; break;
          case "%":
            if (p[i + 1] === "b") { if (i + 3 >= p.length) throw this.bad("%b needs two characters"); if (s[si] !== p[i + 2] || si >= s.length) return -1; let n = 1, k = si + 1; for (; k < s.length; k++) { if (s[k] === p[i + 3]) { if (--n === 0) break; } else if (s[k] === p[i + 2]) n++; } if (k >= s.length) return -1; si = k + 1; i += 4; continue; }
            if (p[i + 1] === "f") { i += 2; if (p[i] !== "[") throw this.bad("%f needs a [ ]"); const e = this.end(i), before = si === 0 ? 0 : s.charCodeAt(si - 1), now = si < s.length ? s.charCodeAt(si) : 0; if (!this.set(before, i, e - 1) && this.set(now, i, e - 1)) { i = e; continue; } return -1; }
            if (p[i + 1] >= "0" && p[i + 1] <= "9") { const l = +p[i + 1] - 1; if (l < 0 || l >= this.level || this.caps[l].n < 0) throw this.bad(`%${l + 1} has no ( ) yet`); const c = s.substr(this.caps[l].at, this.caps[l].n); if (s.startsWith(c, si)) { si += c.length; i += 2; continue; } return -1; }
        }
        const e = this.end(i), c = p[e];
        if (c === "?") { if (this.one(si, i, e)) { const r = this.go(si + 1, e + 1); if (r >= 0) return r; } i = e + 1; continue; }
        if (c === "*" || c === "+") { let n = 0; while (this.one(si + n, i, e)) n++; const least = c === "+" ? 1 : 0; for (; n >= least; n--) { const r = this.go(si + n, e + 1); if (r >= 0) return r; } return -1; }
        if (c === "-") { for (;;) { const r = this.go(si, e + 1); if (r >= 0) return r; if (this.one(si, i, e)) si++; else return -1; } }
        if (!this.one(si, i, e)) return -1; si++; i = e;
      }
    } finally { this.depth--; }
  }
  start(si, i) { this.level = 0; this.depth = 0; return this.go(si, i); }
  cap(l, si, e) { if (l >= this.level) return this.s.slice(si, e); const c = this.caps[l]; if (c.n === -1) throw this.bad("a ( is never closed"); return c.n === -2 ? c.at + 1 : this.s.substr(c.at, c.n); }
  all(si, e, own) { const n = this.level === 0 && own ? 1 : this.level, out = []; for (let i = 0; i < n; i++) out.push(this.cap(i, si, e)); return out; }
}
function search(vm, a, find) {
  const [s, p] = a, from = Math.max(1, place(whole(a[2]), s.length)) - 1; if (from > s.length) return [undefined];
  if (find && (truth(a[3]) || !/[\^$*+?.()[\]%-]/.test(p))) { const i = s.indexOf(p, from); return i < 0 ? [undefined] : [i + 1, i + p.length]; }
  const m = new Match(vm, s, p), tied = p[0] === "^"; let si = from; do { const e = m.start(si, tied ? 1 : 0); if (e >= 0) return find ? [si + 1, e, ...m.all(si, e, false)] : m.all(si, e, true); si++; } while (si <= s.length && !tied); return [undefined];
}
function format(vm, a) {
  const f = a[0]; let out = "", n = 0;
  for (let i = 0; i < f.length; i++) {
    if (f[i] !== "%") { out += f[i]; continue; } if (f[i + 1] === "%") { out += "%"; i++; continue; }
    const m = /^%([-+ #0]*)(\d{0,2})(?:\.(\d{0,2}))?([a-zA-Z])/.exec(f.slice(i)); if (!m || !"diucxXoeEfFgGsq".includes(m[4])) throw vm.fail(`string.format does not know "${f.slice(i, i + (m ? m[0].length : 2))}"`); i += m[0].length - 1; const [, flags, width, , c] = m, digits = m[3] === undefined ? -1 : +m[3], v = a[++n];
    const pad = (s, sign = "") => { const w = +width - s.length - sign.length; return w <= 0 ? sign + s : flags.includes("-") ? sign + s + " ".repeat(w) : flags.includes("0") && c !== "s" && c !== "c" ? sign + "0".repeat(w) + s : " ".repeat(w) + sign + s; }, number = () => { const x = vm.number(v); if (x === undefined) throw vm.fail(`string.format: %${c} needs a number, and this is ${said(v)}`); return x; }, sign = (x) => (x < 0 || Object.is(x, -0) ? "-" : flags.includes("+") ? "+" : flags.includes(" ") ? " " : "");
    if ("diuxXoc".includes(c)) {
      const x = number(); if (c !== "c" && !Number.isInteger(x)) throw vm.fail(`string.format: %${c} needs a whole number`); if (c === "c") { out += pad(String.fromCharCode(x & 255)); continue; }
      if (c === "d" || c === "i") { let s = BigInt(Math.abs(x)).toString(); if (digits > s.length) s = s.padStart(digits, "0"); out += digits >= 0 ? pad(s, sign(x)).replace(/^0+(?=0)/, (z) => z) : pad(s, x < 0 ? "-" : flags.includes("+") ? "+" : flags.includes(" ") ? " " : ""); continue; }
      let s = BigInt.asUintN(64, BigInt(x)).toString(c === "o" ? 8 : c === "u" ? 10 : 16); if (c === "X") s = s.toUpperCase(); if (digits > s.length) s = s.padStart(digits, "0"); out += pad(s, flags.includes("#") && x !== 0 ? { x: "0x", X: "0X", o: "0", u: "" }[c] : ""); continue;
    }
    if ("eEfFgG".includes(c)) { const x = number(), y = Math.abs(x); let s = !Number.isFinite(x) ? numberText(y) : c === "f" || c === "F" ? fixed(y, digits < 0 ? 6 : digits) : c === "e" || c === "E" ? power(y, digits < 0 ? 6 : digits).replace(/e([-+])(\d)$/, "e$10$2") : general(y, digits < 0 ? 6 : digits, flags.includes("#")); if (c === "E" || c === "G") s = s.toUpperCase(); out += pad(s, x !== x ? "" : sign(x)); continue; }
    if (c === "s") { let s = vm.shown(v); if (digits >= 0) s = s.slice(0, digits); out += pad(s); continue; }
    if (typeof v !== "string") { out += vm.text(v); continue; } out += `"${v.replace(/["\\\n\r\0]/g, (x) => ({ '"': '\\"', "\\": "\\\\", "\n": "\\\n", "\r": "\\r", "\0": "\\0" })[x])}"`;
  }
  return out;
}
const utf = (n) => (n < 0x80 ? String.fromCharCode(n) : n < 0x800 ? String.fromCharCode(0xc0 | (n >> 6), 0x80 | (n & 63)) : n < 0x10000 ? String.fromCharCode(0xe0 | (n >> 12), 0x80 | ((n >> 6) & 63), 0x80 | (n & 63)) : String.fromCharCode(0xf0 | (n >> 18), 0x80 | ((n >> 12) & 63), 0x80 | ((n >> 6) & 63), 0x80 | (n & 63)));
const readUtf = (s, i) => { const c = s.charCodeAt(i); if (c < 0x80) return [c, 1]; const n = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : c >= 0xc0 ? 2 : 0; if (!n || i + n > s.length) return null; let v = c & (0x7f >> n); for (let k = 1; k < n; k++) { const x = s.charCodeAt(i + k); if ((x & 0xc0) !== 0x80) return null; v = (v << 6) | (x & 63); } return [v, n]; };

export const LIB = {
  "math.pi": () => Math.PI, "math.huge": () => Infinity, "math.maxinteger": () => 9007199254740991, "math.mininteger": () => -9007199254740991,
  // ---- Numbers
  math_abs: (vm, [x]) => Math.abs(x), math_floor: (vm, [x]) => Math.floor(x), math_ceil: (vm, [x]) => Math.ceil(x) + 0, math_round: (vm, [x]) => Math.floor(x + 0.5), math_sign: (vm, [x]) => (x > 0 ? 1 : x < 0 ? -1 : 0), math_sqrt: (vm, [x]) => Math.sqrt(x),
  math_sin: (vm, [x]) => Math.sin(x), math_cos: (vm, [x]) => Math.cos(x), math_tan: (vm, [x]) => Math.tan(x), math_asin: (vm, [x]) => Math.asin(x), math_acos: (vm, [x]) => Math.acos(x), math_atan: (vm, [y, x]) => Math.atan2(y, x), math_exp: (vm, [x]) => Math.exp(x), math_log: (vm, [x, b]) => (b === undefined ? Math.log(x) : b === 2 ? Math.log2(x) : b === 10 ? Math.log10(x) : Math.log(x) / Math.log(b)),
  math_rad: (vm, [x]) => x * (Math.PI / 180), math_deg: (vm, [x]) => x * (180 / Math.PI), math_fmod: (vm, [a, b]) => a % b, math_modf: (vm, [x]) => [Math.trunc(x) + 0, Number.isFinite(x) ? x - Math.trunc(x) : 0],
  math_min: (vm, a) => some(vm, a, "math.min").reduce((m, x) => (x < m ? x : m)), math_max: (vm, a) => some(vm, a, "math.max").reduce((m, x) => (x > m ? x : m)),
  math_random: (vm, [a, b]) => { const r = vm.random(); if (a === undefined) return r; const [lo, hi] = b === undefined ? [1, Math.floor(a)] : [Math.ceil(a), Math.floor(b)]; if (lo > hi) throw vm.fail("math.random: there is no whole number between these two"); return lo + Math.floor(r * (hi - lo + 1)); },
  math_seed: (vm, [x]) => { vm.seed = (x === undefined ? 1 : Math.trunc(x) % 4294967296) >>> 0; return []; }, math_type: (vm, [x]) => (typeof x !== "number" ? undefined : Number.isInteger(x) ? "integer" : "float"), math_tointeger: (vm, [x]) => { const n = vm.number(x); return Number.isInteger(n) ? n : undefined; }, math_ult: (vm, [a, b]) => BigInt.asUintN(64, BigInt(whole(a))) < BigInt.asUintN(64, BigInt(whole(b))),
  clamp: (vm, [x, a, b]) => (x < a ? a : x > b ? b : x), lerp: (vm, [a, b, t]) => { if (a instanceof Vec && b instanceof Vec) return V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); const x = vm.number(a), y = vm.number(b); if (x === undefined || y === undefined) throw vm.fail(`lerp needs two numbers or two vecs, not ${said(a)} and ${said(b)}`); return x + (y - x) * t; },

  // ---- Places and directions
  vec_make: (vm, [x, y, z]) => V(x, y, z), vec_length: (vm, [a]) => len(a), vec_unit: (vm, [a]) => unit(a), vec_dot: (vm, [a, b]) => dot(a, b), vec_cross: (vm, [a, b]) => cross(a, b), vec_distance: (vm, [a, b]) => len(V(a.x - b.x, a.y - b.y, a.z - b.z)), vec_lerp: (vm, [a, b, t]) => V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t),
  vec_angle: (vm, [a, b]) => { const n = len(a) * len(b); return n > 0.0001 ? Math.acos(Math.max(-1, Math.min(1, dot(a, b) / n))) * 180 / Math.PI : 0; }, vec_turn: (vm, [a, axis, degrees]) => { const k = unit(axis), t = degrees * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), x = cross(k, a), d = dot(k, a) * (1 - c); return V(a.x * c + x.x * s + k.x * d, a.y * c + x.y * s + k.y * d, a.z * c + x.z * s + k.z * d); },

  // ---- Texts
  str_len: (vm, [s]) => s.length, str_sub: (vm, [s, i, j]) => { const a = Math.max(1, place(whole(i), s.length)), b = Math.min(s.length, place(whole(j), s.length)); return a > b ? "" : s.slice(a - 1, b); }, str_upper: (vm, [s]) => s.replace(/[a-z]+/g, (x) => x.toUpperCase()), str_lower: (vm, [s]) => s.replace(/[A-Z]+/g, (x) => x.toLowerCase()), str_reverse: (vm, [s]) => [...s].reverse().join(""),
  str_rep: (vm, [s, n, between = ""]) => { n = whole(n); if (n <= 0) return ""; if ((s.length + between.length) * n > 60000) throw vm.fail("string.rep would make a text that is too long"); return Array(n).fill(s).join(between); }, str_byte: (vm, [s, i, j]) => { const a = Math.max(1, place(whole(i), s.length)), b = Math.min(s.length, place(whole(j ?? i), s.length)); return a > b ? [] : Array.from({ length: rest(vm, b - a + 1) }, (_, k) => s.charCodeAt(a - 1 + k)); },
  str_char: (vm, a) => a.map((x) => { const n = vm.number(x); if (n === undefined || n < 0 || n > 255) throw vm.fail("string.char needs numbers from 0 to 255"); return String.fromCharCode(n); }).join(""), str_find: (vm, a) => search(vm, a, true), str_match: (vm, a) => search(vm, a, false), str_format: format,
  str_gmatch: (vm, [s, p]) => { let si = 0, last = -1; const m = new Match(vm, s, p); return new Func(null, null, null, { title: "gmatch", key: "", x: { r: "..." }, spec: [], skip: 0, call: (vm2) => { m.vm = vm2; while (si <= s.length) { const e = m.start(si, 0); if (e >= 0 && e !== last) { const from = si; si = last = e; return m.all(from, e, true); } si++; } return [undefined]; } }); },
  str_gsub: (vm, [s, p, r, most]) => {
    if (typeof r === "number") r = numberText(r); if (typeof r !== "string" && !(r instanceof Table) && !(r instanceof Func)) throw vm.fail(`string.gsub replaces with a text, a table or a function, not ${said(r)}`);
    const tied = p[0] === "^", m = new Match(vm, s, p), max = most === undefined ? s.length + 1 : whole(most); let si = 0, n = 0, out = "", last = -1;
    while (n < max) {
      const e = m.start(si, tied ? 1 : 0);
      if (e >= 0 && e !== last) {
        n++; const whole_ = s.slice(si, e); let v; if (typeof r === "string") v = r.replace(/%([\s\S]?)/g, (_, c) => { if (c === "%") return "%"; if (c === "0") return whole_; if (c >= "1" && c <= "9") return vm.text(m.level === 0 && c === "1" ? whole_ : m.cap(+c - 1 < m.level ? +c - 1 : bad(vm, c), si, e)); throw vm.fail('in the new text, "%" must be followed by a number or by another "%"'); });
        else { const c = m.all(si, e, true); v = r instanceof Table ? vm.now(r, c[0]) : vm.invoke(r, c)[0]; if (!truth(v)) v = whole_; else if (typeof v !== "string" && typeof v !== "number") throw vm.fail(`string.gsub needs a text to put there, and this is ${said(v)}`); }
        out += vm.text(v); si = last = e;
      } else if (si < s.length) out += s[si++]; else break; if (tied) break;
    }
    return [out + s.slice(si), n];
  },

  // ---- Lists
  tab_insert: (vm, a) => { const l = a[0], n = l.length; if (a.length < 3) { l.set(n + 1, a[1]); return []; } const i = vm.number(a[1]); if (!Number.isInteger(i) || i < 1 || i > n + 1) throw vm.fail(`table.insert: there is no place ${vm.text(a[1])} in a list of ${n}`); for (let k = n; k >= i; k--) l.set(k + 1, l.get(k)); l.set(i, a[2]); return []; },
  tab_remove: (vm, [l, p]) => { const n = l.length, i = p === undefined ? n : whole(p); if (p !== undefined && n + 1 !== i && (i < 1 || i > n + 1) && !(n === 0 && i === 0)) throw vm.fail(`table.remove: there is no place ${i} in a list of ${n}`); const v = l.get(i); for (let k = i; k < n; k++) l.set(k, l.get(k + 1)); if (i <= n && i >= 1) l.set(n, undefined); return [v]; },
  tab_concat: (vm, [l, between = "", i, j]) => { const out = []; for (let k = whole(i); k <= (j === undefined ? l.length : whole(j)); k++) { const v = l.get(k); if (typeof v !== "string" && typeof v !== "number") throw vm.fail(`table.concat joins texts and numbers, and number ${k} is ${said(v)}`); out.push(vm.text(v)); } return out.join(between); },
  tab_unpack: (vm, [l, i, j]) => { const a = whole(i), b = j === undefined ? l.length : whole(j); return a > b ? [] : Array.from({ length: rest(vm, b - a + 1) }, (_, k) => l.get(a + k)); }, tab_pack: (vm, a) => { const t = new Table(); a.forEach((v, i) => { if (v !== undefined) t.set(i + 1, v); }); t.set("n", a.length); return t; },
  tab_move: (vm, [l, f, e, p, to = l]) => { f = whole(f); e = whole(e); p = whole(p); if (p > f && p <= e && to === l) for (let k = e - f; k >= 0; k--) to.set(p + k, l.get(f + k)); else for (let k = 0; k <= e - f; k++) to.set(p + k, l.get(f + k)); return to; },
  tab_sort: (vm, [l, f]) => { // by merging: it keeps equal values in their order, and a wrong function cannot break it
    const n = l.length; let a = Array.from({ length: n }, (_, i) => l.get(i + 1)), b = new Array(n); const before = (x, y) => (f !== undefined ? truth(vm.invoke(f, [x, y])[0]) : vm.less(x, y));
    for (let w = 1; w < n; w *= 2) { for (let i = 0; i < n; i += 2 * w) { const mid = Math.min(i + w, n), end = Math.min(i + 2 * w, n); let x = i, y = mid; for (let k = i; k < end; k++) b[k] = x < mid && (y >= end || !before(a[y], a[x])) ? a[x++] : a[y++]; } [a, b] = [b, a]; } a.forEach((v, i) => l.set(i + 1, v)); return [];
  },

  // ---- Coroutines
  co_create: (vm, [f]) => thread(f), co_wrap: (vm, [f]) => new Func(null, null, null, { title: "coroutine.wrap", key: "", kind: "wrapped", x: { r: "..." }, spec: [], skip: 0 }, thread(f)), co_status: (vm, [c]) => c.status, co_running: (vm, a, t) => [t, !t.parent], co_isyieldable: (vm, a, t) => !!t.parent && !t.hosts,
  co_close: (vm, [c]) => { if (c.status !== "suspended" && c.status !== "dead") throw vm.fail(`a ${c.status} coroutine cannot be closed`); c.status = "dead"; c.frames.length = 0; return true; },

  // ---- Letters
  utf_char: (vm, a) => a.map((x) => { const n = vm.number(x); if (n === undefined || n < 0 || n > 0x10ffff) throw vm.fail("utf8.char needs numbers from 0 to 1114111"); return utf(whole(n)); }).join(""), utf_len: (vm, [s]) => { let n = 0; for (let i = 0; i < s.length; n++) { const r = readUtf(s, i); if (!r) return [undefined, i + 1]; i += r[1]; } return n; },
  utf_codepoint: (vm, [s, i, j]) => { let k = place(whole(i), s.length) - 1; const e = place(whole(j ?? i), s.length), out = []; if (k < 0 || e > s.length) throw vm.fail("utf8.codepoint: this place is outside the text"); while (k < e) { const r = readUtf(s, k); if (!r) throw vm.fail("this text is not UTF-8"); out.push(r[0]); k += r[1]; } return out; },
  utf_offset: (vm, [s, n]) => { const starts = []; for (let i = 0; i < s.length; i++) if ((s.charCodeAt(i) & 0xc0) !== 0x80) starts.push(i + 1); starts.push(s.length + 1); n = whole(n); return n > 0 ? starts[n - 1] : n < 0 ? starts[starts.length - 1 + n] : undefined; },
  utf_codes: (vm, [s]) => [new Func(null, null, null, { title: "utf8.codes", key: "", x: { r: "..." }, spec: [], skip: 0, call: (vm2, [text, i]) => { let k = i; if (k > 0) { k--; const r = readUtf(text, k); k += r ? r[1] : 1; } if (k >= text.length) return [undefined]; const r = readUtf(text, k); if (!r) throw vm2.fail("this text is not UTF-8"); return [k + 1, r[0]]; } }), s, 0],

  // ---- The time of the console
  os_difftime: (vm, [a, b]) => a - b, os_date: (vm, [f]) => { const d = new Date(), p = (n) => String(n).padStart(2, "0"), days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], yday = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 864e5 + 0.5); f = f.replace(/^!/, "");
    if (f.startsWith("*t")) { const t = new Table(); for (const [k, v] of Object.entries({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), min: d.getMinutes(), sec: d.getSeconds(), wday: d.getDay() + 1, yday: yday + 1, isdst: false })) t.set(k, v); return t; }
    const one = { Y: () => d.getFullYear(), y: () => p(d.getFullYear() % 100), m: () => p(d.getMonth() + 1), d: () => p(d.getDate()), H: () => p(d.getHours()), I: () => p(d.getHours() % 12 || 12), M: () => p(d.getMinutes()), S: () => p(d.getSeconds()), p: () => (d.getHours() < 12 ? "AM" : "PM"), A: () => days[d.getDay()], a: () => days[d.getDay()].slice(0, 3), B: () => months[d.getMonth()], b: () => months[d.getMonth()].slice(0, 3), j: () => String(yday + 1).padStart(3, "0"), w: () => d.getDay(), "%": () => "%" }, w = (s) => s.replace(/%(.)/g, (_, c) => { const g = { c: "%a %b %d %H:%M:%S %Y", x: "%m/%d/%y", X: "%H:%M:%S", D: "%m/%d/%y", F: "%Y-%m-%d", T: "%H:%M:%S", R: "%H:%M" }[c]; if (g) return w(g); if (!one[c]) throw vm.fail(`os.date does not know "%${c}"`); return String(one[c]()); }); return w(f); },

  // ---- The rest
  type: (vm, a) => { if (!a.length) throw vm.fail("type needs a value"); return typeOf(a[0]); }, tonumber: (vm, [x, b]) => { if (b === undefined) return vm.number(x); const m = /^\s*(-?)([0-9a-zA-Z]+)\s*$/.exec(typeof x === "string" ? x : ""); if (!m) return undefined; let n = 0; for (const c of m[2].toLowerCase()) { const d = parseInt(c, 36); if (d >= b) return undefined; n = n * b + d; } return m[1] ? -n : n; },
  next: (vm, [t, k]) => t.after(k) || [undefined], select: (vm, a) => { if (a[0] === "#") return a.length - 1; const n = vm.number(a[0]); if (n === undefined || n === 0) throw vm.fail('select needs a number from 1, or "#"'); return n < 0 ? a.slice(Math.max(1, a.length + n)) : a.slice(whole(n)); },
  ipairs: (vm, [l]) => { if (!(l instanceof Table)) throw vm.fail(`ipairs needs a list, and this is ${said(l)}`); return [vm.step ||= new Func(null, null, null, { title: "ipairs", key: "", x: { r: "..." }, spec: [], skip: 0, call: (vm2, [t, i]) => { const v = vm2.now(t, i + 1); return v === undefined ? [undefined] : [i + 1, v]; } }), l, 0]; },
  error: (vm, [m, level], t) => { const e = vm.fail(m); if (typeof m !== "string" || level === 0 || !t.frames.at(-1)?.proto) e.where = ""; throw e; }, assert: (vm, a) => { if (truth(a[0])) return a; const e = vm.fail(a.length > 1 ? a[1] : "assert: this is not true"); if (a.length > 1) e.where = ""; throw e; }, print: (vm, a) => { vm.host.print?.(a.map((v) => vm.shown(v)).join("\t")); return []; },
  setmetatable: (vm, [t, m]) => { if (m !== undefined && !(m instanceof Table)) throw vm.fail(`setmetatable needs a table or nil, and this is ${said(m)}`); if (t.lib !== null) throw vm.fail("this table belongs to the game"); if (t.meta?.get("__metatable") !== undefined) throw vm.fail("this metatable is locked"); t.meta = m; return t; }, getmetatable: (vm, [x]) => (x instanceof Table ? x.meta?.get("__metatable") ?? x.meta : undefined),
  rawget: (vm, [t, k]) => t.get(k), rawset: (vm, [t, k, v]) => { if (k === undefined || k !== k) throw vm.fail("nothing can be kept under nil"); t.set(k, v); return t; }, rawequal: (vm, [a, b]) => vm.same(a, b), rawlen: (vm, [x]) => { if (typeof x !== "string" && !(x instanceof Table)) throw vm.fail(`rawlen needs a table or a text, and this is ${said(x)}`); return x.length; }, collectgarbage: (vm, [w]) => (w === "count" ? 64 : 0),
};
const bad = (vm, c) => { throw vm.fail(`the new text has %${c}, and the pattern has fewer ( )`); };
const some = (vm, a, title) => a.map((x) => { const n = vm.number(x); if (n === undefined) throw vm.fail(`${title} needs numbers, and this is ${said(x)}`); return n; });
function thread(f) { const t = new Thread(); t.stack[0] = f; t.sp = 1; return t; }
export { Match, at, Env, Thing };

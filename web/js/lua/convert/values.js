// The values of C++ as Lua: numbers, texts, pointers, members, calls. A value is a piece of Lua with how
// tightly it holds together and the type C++ gives it. What needs a line of its own is written before.
import { T, ptr, ref, arr, cls, plain, value, key, sizeOf, layout, isInt, isReal, isNum, isVoid, isBool, isUnsigned, isChar, isPtr, isText, isVec, decay, said } from "./types.js";
import { CxxError } from "./lex.js";
import { memberOf, open } from "./cxx.js";

/** How tightly the parts of a piece of Lua hold together. */
export const P = { or: 1, and: 2, cmp: 3, bor: 4, bxor: 5, band: 6, shift: 7, cat: 8, add: 9, mul: 10, un: 11, lit: 12, pre: 13 };
/** s: the Lua, p: how it holds, t: its C++ type. n: the number it always is. at(): Lua for where it is in memory. set(x): the line
 *  that changes it. q: the pointer it was read from. raw: still to be cut to the size of its type. r: what it can be. temp: made just now. */
export const V = (s, p, t, more) => ({ s, p, t, ...more });
export const par = (v, min) => (v.p >= min && !(min === P.un && v.s[0] === "-") ? v.s : `(${v.s})`);
const RANGE = { bool: [0, 1], char: [-128, 127], schar: [-128, 127], uchar: [0, 255], short: [-32768, 32767], ushort: [0, 65535], wchar: [0, 65535], int: [-0x80000000, 0x7fffffff], long: [-0x80000000, 0x7fffffff], uint: [0, 0xffffffff], ulong: [0, 0xffffffff], llong: [-(2 ** 63), 2 ** 63], ullong: [0, 2 ** 64] };
const rangeOf = (t) => (t.k === "enum" ? RANGE.int : RANGE[t.n] || [-Infinity, Infinity]), range = (v) => (v.n !== undefined ? [v.n, v.n] : v.r || rangeOf(v.t)), fits = (r, t) => { const w = rangeOf(t); return r[0] >= w[0] && r[1] <= w[1]; };
/** The shortest way to write a number of 32 bits with decimals. */
const short = (n) => { if (!Number.isFinite(n)) return n; n = Math.fround(n); for (let i = 1; i < 10; i++) { const x = Number(n.toPrecision(i)); if (Math.fround(x) === n) return x; } return n; };
export const number = (n, t, hex = false) => { if (n === Infinity) return "math.huge"; if (n === -Infinity) return "-math.huge"; if (Number.isNaN(n)) return "(0 / 0)"; if (Object.is(n, -0)) n = 0; if (t && isReal(t)) { const x = t.n === "float" ? short(n) : n; return String(x).replace("e+", "e"); } return hex || Math.abs(n) > 0xffffff ? `${n < 0 ? "-" : ""}0x${Math.abs(n).toString(16).toUpperCase()}` : String(n); };
export const num = (n, t, hex) => { const s = number(n, t, hex); return V(s, s[0] === "-" ? P.un : P.lit, t, { n, fixed: true }); };
/** Bytes of a text of C++ as the text people read, when they are UTF-8. */
export const letters = (s) => { if (!/[^\x00-\x7f]/.test(s)) return s; try { return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, (c) => c.charCodeAt(0))); } catch { return null; } };
export function quote(s) { const l = letters(s), out = (l ?? s).replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/[\x00-\x1f\x7f]/g, (c) => `\\${String(c.charCodeAt(0)).padStart(3, "0")}`); return `"${l === null ? out.replace(/[\x80-\xff]/g, (c) => `\\x${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`) : out}"`; }
const strip = (e) => { while (e.k === "paren") e = e.e; return e; };
const chain = (d) => { const l = []; for (let x = d; x; x = x.bases[0]?.d) l.push(x); return l; };
/** Where a class is inside one that comes from it, or null. */
export const baseAt = (d, o) => { if (d === o) return 0; const l = layout(d); for (const [i, b] of d.bases.entries()) { const r = baseAt(b.d, o); if (r !== null) return (l.bases?.[i]?.at || 0) + r; } return null; };
const RANK = ["int", "uint", "long", "ulong", "llong", "ullong", "float", "double", "ldouble"], promoted = (t) => (t.k === "enum" || (t.k === "b" && ["bool", "char", "schar", "uchar", "short", "ushort", "wchar"].includes(t.n)) ? T.int : plain(t));
const usual = (a, b) => { a = promoted(a); b = promoted(b); return RANK.indexOf(a.n) >= RANK.indexOf(b.n) ? a : b; };
const WORDS = { "&": ["&", P.band], "|": ["|", P.bor], "^": ["~", P.bxor], "<<": ["<<", P.shift], ">>": [">>", P.shift] }, SAME = { "==": "==", "!=": "~=", "<": "<", ">": ">", "<=": "<=", ">=": ">=" }, OTHER = { "==": "~=", "~=": "==", "<": ">=", ">": "<=", "<=": ">", ">=": "<" };
const NOTHING = V("nil", P.lit, T.void), KEEPS = /Ptr|[Ff]ollow|^init|^create|[Rr]egist|^set.*(Addr|Ref)/;

export class Values {
  line(s) { this.o.push(s); }
  /** Lines written apart, to be put inside something. */
  apart(f) { const was = this.o; this.o = []; this.scopes.push(new Set()); try { f(); return this.o; } finally { this.o = was; this.scopes.pop(); } }
  inside(lines) { for (const l of lines) this.o.push(l === "" ? "" : `  ${l}`); }
  hold(v, name = "value") { const n = this.fresh(name); this.line(`local ${n} = ${v.s}`); return V(n, P.pre, v.t, { fixed: true, local: true, sure: v.sure, r: v.r, temp: v.temp, at: isVec(v.t) || v.t.k !== "cls" ? undefined : () => n }); }
  steady(v) { if (v.fns || v.dtor || v.through) { const o = v.object || v.dtor; return !o || this.steady(o); } return v.n !== undefined || !!v.fixed; }
  /** Several values in their order: when one needs lines before it, those already read are kept aside first. */
  several(list) {
    const out = []; for (const f of list) { const mark = this.o.length, v = f(); if (this.o.length > mark && out.some((x) => !this.steady(x))) { const lines = this.o.splice(mark); for (const [i, x] of out.entries()) if (x.fns || x.dtor || x.through) { const o = x.object || x.dtor; if (o && !this.steady(o)) { const n = this.fresh("value"); this.o.push(`local ${n} = ${o.s}`); const kept = V(n, P.pre, o.t, { fixed: true, sure: o.sure, at: o.t.k === "cls" ? () => n : o.at }); out[i] = { ...x, ...(x.dtor ? { dtor: kept } : { object: kept }) }; } } else if (!this.steady(x) && !isVoid(x.t)) { const n = this.fresh("value"); this.o.push(`local ${n} = ${x.s}`); out[i] = V(n, P.pre, x.t, { fixed: true, at: x.t.k === "cls" && !isVec(x.t) ? () => n : x.at, sure: x.sure, raw: x.raw }); } this.o.push(...lines); } out.push(v); } return out;
  }
  /** The same piece of Lua can be written twice: a name or a member of one. */
  simple(v, name = "it") { return /^[\w.]+$/.test(v.s) || v.n !== undefined || /^[\w.]+\[[\w.]*\]$/.test(v.s) ? v : this.hold(v, name); }
  known(v) { return v; }
  /** Something that cannot be translated: the script stops there and says it, when it gets to it. */
  unknown(message, at, t) { this.problem(message, at); const s = `${this.help("unknown")}(${quote(message)})`; return V(s, P.pre, isVoid(t) ? T.void : t, { call: s, fixed: true }); }

  // ---- From one type to another
  cut(v) { return v.raw ? V(`${this.lib("cpp")}.${said(v.t)}(${v.s})`, P.pre, v.t) : v; }
  /** implicit: what C++ does by itself. mem: it goes into memory or to the game, which cut whole numbers by themselves. */
  conv(v, t, { mem = false, cast = false, at = null } = {}) {
    if (t.k === "ref") return this.conv(v, t.to, { mem, cast, at }); if (v.fns) return this.functionAs(v, t, at); const a = v.t;
    if (isVoid(t)) return v; if (a.k === "cls" && t.k === "cls") { if (isVec(a) && isVec(t)) return { ...v, t }; if (a.d === t.d || baseAt(a.d, t.d) !== null) return a.d === t.d ? v : { ...this.up(v, a.d, t.d), t }; }
    if (a.k === "cls" || t.k === "cls") { const u = this.userConv(v, t); if (u?.how === "to") return this.conv(this.invoke(u.f, v, [], { at }), t, { mem, cast, at }); if (u?.how === "vec") return this.conv(V(this.place(v), P.pre, ptr(u.to), { sure: true }), t, { mem, cast, at }); if (t.k === "cls") return this.make(t, [v], { at }); return this.unknown(`${this.show(a)} cannot become ${this.show(t)}`, at, t); }
    if (isBool(t)) return this.truth(v);
    if (isInt(t)) {
      if (isBool(a)) return v.n !== undefined ? num(v.n, t) : V(`${par(v, P.and)} and 1 or 0`, P.or, t, { r: [0, 1] });
      if (isReal(a)) { if (v.n !== undefined) return num(this.wrap(Math.trunc(v.n), t), t); return mem && sizeOf(t) === 4 ? { ...v, t, r: undefined } : V(`${this.lib("cpp")}.${said(t)}(${v.s})`, P.pre, t); }
      if (isInt(a)) { if (v.n !== undefined) { const n = this.wrap(v.n, t); return n === v.n ? { ...v, t } : num(n, t, n > 0xffff); } if (!v.raw && fits(range(v), t)) return { ...v, t, r: v.r || range(v), fixed: v.fixed }; if (sizeOf(t) === 4 && sizeOf(a) <= 4) return V(v.s, v.p, t, mem ? {} : { raw: true, fixed: v.fixed }); if (sizeOf(t) === 8) return { ...this.cut(v), t }; return V(`${this.lib("cpp")}.${said(t)}(${v.s})`, P.pre, t); }
      if (isPtr(a) || a.k === "fn") { if (v.s === "nil") return num(0, t); const x = a.k === "fn" || a.to?.k === "fn" ? this.functionAt(v) : V(`${this.lib("cpp")}.address(${v.s})`, P.pre, T.ulong); return sizeOf(t) === 4 ? { ...x, t } : this.conv(x, t); } if (a.k === "mptr") return V(`${par(v, P.pre)}[0]`, P.pre, t);
    }
    if (isReal(t)) { if (isBool(a)) return v.n !== undefined ? num(v.n, t) : V(`${par(v, P.and)} and 1 or 0`, P.or, t); if (isNum(a)) { const x = this.cut(v); return x.n !== undefined ? num(t.n === "float" && isReal(a) ? short(x.n) : x.n, t) : { ...V(x.s, x.p, t), fixed: x.fixed, at: a.k === t.k && a.n === t.n ? v.at : undefined, q: a.n === t.n ? v.q : undefined, local: v.local }; } }
    if (t.k === "mptr") return v.n === 0 ? V(`${this.lib("cpp")}.temp("u32[3]")`, P.pre, t, { temp: true }) : { ...v, t };
    if (isPtr(t) || t.k === "fn") return this.pointerTo(v, decay(t), cast, at);
    if (t.k === "tp" || a.k === "tp") return { ...v, t }; this.problem(`${this.show(a)} cannot become ${this.show(t)}`, at); return { ...v, t };
  }
  wrap(n, t) { if (t.k === "b" && t.n === "bool") return n ? 1 : 0; const s = sizeOf(t); if (s === 8) return n; const m = 2 ** (s * 8), u = ((n % m) + m) % m; return isUnsigned(t) || u < m / 2 ? u : u - m; }
  pointerTo(v, t, cast, at) {
    const a = decay(v.t), to = t.to; if (v.n === 0 || v.s === "nil") return V("nil", P.lit, t, { fixed: true });
    if (isNum(a)) { if (to.k === "fn") return V(`${this.lib("cpp")}.fn(${this.cut(v).s}, "${this.sign(to)}")`, P.pre, t); return V(`${this.lib("cpp")}.cast("${this.say(t)}", ${v.s})`, P.pre, t); }
    if (to.k === "fn") { if (a.k === "ptr" && a.to.k === "fn") return { ...v, t }; return V(`${this.help("asFunction")}(${v.s}, "${this.sign(to)}")`, P.pre, t); } if (a.k === "ptr" && a.to.k === "fn") { const x = this.functionAt(v); return isVoid(to) ? { ...x, t, sure: true } : V(`${this.lib("cpp")}.cast("${this.say(t)}", ${x.s})`, P.pre, t); }
    const x = a.to, keep = (more) => { const r = { ...more, p: more.p ?? v.p, s: undefined, t, n: undefined, sure: v.sure, fixed: v.fixed }; Object.defineProperty(r, "s", { get: () => v.s, enumerable: true }); if (v.of) r.of = v.of; if (v.local) r.local = true; return r; };
    if (x === undefined) { this.problem(`${this.show(v.t)} is not a pointer`, at); return { ...v, t }; } if (key(plain(x)) === key(plain(to)) || (isVec(x) && isVec(to))) return isChar(to) && isText(a) && !isText(t) ? V(this.chars(v), P.pre, t, { sure: v.sure }) : keep({}); if (isChar(x) && isChar(to)) return isText(a) && !isText(t) ? V(`${this.lib("cpp")}.cast("${this.say(t)}", ${v.s})`, P.pre, t) : isText(t) ? keep({}) : V(`${this.lib("cpp")}.cast("${this.say(t)}", ${v.s})`, P.pre, t);
    if (x.k === "cls" && to.k === "cls" && !isVec(to)) { if (baseAt(x.d, to.d) !== null) return { ...this.up(v, x.d, to.d), t }; if (cast && baseAt(to.d, x.d)) { const off = baseAt(to.d, x.d); return V(`${this.lib("cpp")}.cast("${this.say(t)}", ${this.lib("cpp")}.cast("u8*", ${v.s}) - ${off})`, P.pre, t); } }
    if (isVoid(to)) return keep({}); if (!cast && !isVoid(x) && x.k === "ptr" && to.k === "ptr") return keep({}); if (isText(t)) return isVoid(x) || sizeOf(x) !== 1 || true ? V(`${this.lib("cpp")}.cast("s8*", ${v.s})`, P.pre, t, { sure: v.sure }) : v; this.sized(to); return V(`${this.lib("cpp")}.cast("${this.say(t)}", ${v.s})`, P.pre, t, { sure: v.sure });
  }
  chars(v) { return `${this.lib("cpp")}.chars(${v.s})`; }
  /** The same object seen as one of the classes it comes from. */
  up(v, d, to) { if (d === to || (chain(d).includes(to) && !isVec(to))) return v; const off = baseAt(d, to), s = off ? `${this.lib("cpp")}.cast("u8*", ${v.s}) + ${off}` : v.s; const text = `${this.lib("cpp")}.cast("${this.say(ptr(cls(to)))}", ${s})`; return V(text, P.pre, v.t, { sure: v.sure, at: () => text }); }
  truth(v) {
    const t = v.t; if (isBool(t)) return v; if (v.n !== undefined) return V(v.n ? "true" : "false", P.lit, T.bool, { n: v.n ? 1 : 0, fixed: true }); if (v.fns) return V("true", P.lit, T.bool, { n: 1 }); if (isNum(t)) return this.compare("~=", isInt(t) && v.raw ? this.cut(v) : v, "0");
    if (t.k === "mptr") return V(`${par(v, P.pre)}[2] ~= 0`, P.cmp, T.bool); if (isPtr(t) || t.k === "fn") return v.s === "nil" ? V("false", P.lit, T.bool, { n: 0, fixed: true }) : v.sure && !v.of ? V("true", P.lit, T.bool, { n: 1 }) : this.compare("~=", v, "nil"); if (t.k === "cls") { const u = this.userConv(v, T.bool); if (u) return this.truth(this.conv(v, u.f ? value(u.f.t.ret) : ptr(u.to))); } return v;
  }
  compare(op, v, s) { return V(`${par(v, P.cmp + 1)} ${op} ${s}`, P.cmp, T.bool, { not: () => V(`${par(v, P.cmp + 1)} ${OTHER[op]} ${s}`, P.cmp, T.bool) }); }
  not(v) { v = this.truth(v); return v.n !== undefined ? V(v.n ? "false" : "true", P.lit, T.bool, { n: v.n ? 0 : 1 }) : v.not ? v.not() : V(`not ${par(v, P.un)}`, P.un, T.bool, { not: () => v }); }
  condition(e) { return this.truth(this.ev(e)); }

  /** What a class can become by itself, or how something becomes a class. */
  userConv(v, t) {
    const a = v.t; if (a.k === "cls") { if (isVec(a) && t.k === "ptr" && (isVec(t.to) || isReal(t.to))) return { how: "vec", to: isVec(t.to) ? a : a }; const seen = new Set(), dig = (d) => { if (seen.has(d)) return null; seen.add(d); for (const f of d.scope?.own("operator conv") || []) { const r = value(f.t.ret); if (f.d === "fn" && (key(plain(r)) === key(plain(t)) || (r.k === "ptr" && t.k === "ptr" && (isVoid(t.to) || key(plain(r.to)) === key(plain(t.to)))) || (isNum(r) && isNum(t)) || (r.k === "ptr" && isBool(t)) || (r.k === "cls" && t.k === "cls" && r.d === t.d))) return f; } for (const b of d.bases) { const r = dig(b.d); if (r) return r; } return null; }; const f = dig(a.d); if (f) return { how: "to", f }; }
    if (t.k === "cls" && !this.converting) { if (isVec(t)) return isNum(a) ? { how: "make" } : null; const c = (t.d.scope?.own("()") || []).filter((f) => f.d === "fn" && f.t.params.length && f.params.slice(1).every((p) => p.def)); this.converting = true; try { const f = c.find((x) => this.cost(v, x.t.params[0]) < 50); if (f) return { how: "make", f }; } finally { this.converting = false; } } return null;
  }

  // ---- Which function is meant
  cost(v, p) {
    if (v.fns) { const t = p.k === "ref" ? p.to : p; if (t.k === "ptr" && t.to.k === "fn") return v.fns.some((f) => f.d === "tmpl" || this.sameSign(f.t, t.to)) ? 0 : 3; if (t.k === "mptr") return v.fns.some((f) => f.d === "tmpl" || (f.t && this.sameSign(f.t, t.to))) ? 0 : 6; return t.k === "ptr" && isVoid(t.to) ? 4 : 99; }
    const a = v.t; if (p.k === "ref") { const u = p.to; if (a.k === "cls" && u.k === "cls") return this.cost(v, plain(u)) + (a.c && !u.c ? 6 : 0) + (!a.c && u.c ? 0.1 : 0); if (!u.c) return (v.at || a.k === "arr") && key(plain(decay(a))) === key(plain(decay(u))) ? 0 : (v.at || v.temp) && isPtr(a) && isPtr(u) ? 5 : 99; return this.cost(v, u) + 0.1; }
    if (a.k === "cls") { if (p.k === "cls") { if (a.d === p.d) return 0; if (isVec(a) && isVec(p)) return 0.5; const b = baseAt(a.d, p.d); if (b !== null) return 1; } return this.converting ? 99 : this.userConv(v, p) ? 12 : 99; } if (p.k === "cls") return this.converting ? 99 : this.userConv(v, p) ? 12 : 99;
    if (isNum(a) && isNum(p)) { const x = plain(a), y = plain(p); if (x.k === y.k && (x.n === y.n && x.d === y.d)) return 0; if (y.k === "enum") return 20; if (x.k === "enum") return isInt(y) && !isBool(y) ? 1 : 2; if (isBool(y)) return 4; if (isReal(x) !== isReal(y)) return 3; if (x.n === "float" && y.n === "double") return 1; if (sizeOf(x) < 4 && y.n === "int") return 1; return sizeOf(x) === sizeOf(y) && isUnsigned(x) === isUnsigned(y) ? 1.5 : 2; }
    if (isPtr(p) || p.k === "mptr") { if (v.n === 0 && isInt(a)) return 1; if (!isPtr(a) && a.k !== "mptr" && a.k !== "fn") return 99; if (p.k === "mptr") return a.k === "mptr" ? 0 : 99; const x = decay(a).to, y = p.to; if (!x) return 99; const c = x.c && !y.c ? 6 : !x.c && y.c ? 0.1 : 0; if (key(plain(x)) === key(plain(y)) || (isVec(x) && isVec(y))) return c; if (isVoid(y)) return 4 + c; if (x.k === "cls" && y.k === "cls" && baseAt(x.d, y.d) !== null) return 1 + c; if (isChar(x) && isChar(y)) return 5; return x.k === "ptr" && y.k === "ptr" && key(plain(x.to)) === key(plain(y.to)) ? 0.5 : 60; }
    if (isPtr(a) && isBool(p)) return 5; if (isPtr(a) && isInt(p)) return 30; return p.k === "tp" ? 10 : 99;
  }
  sameSign(a, b) { return a.params.length === b.params.length && a.params.every((p, i) => key(plain(p)) === key(plain(b.params[i]))); }
  typeFor(v) { if (v.fns) { const f = v.fns.length === 1 && v.fns[0]; return !f || f.d === "tmpl" ? undefined : v.member ? { k: "mptr", d: f.cls, to: f.t } : ptr(f.t); } return v.t; }
  /** Of the functions with a name, the one that takes these values. */
  pick(decls, vs, targs, object = null) {
    let best = null, score = Infinity; for (const d of decls) {
      let f = d, c = 0; if (d.d === "tmpl") { if (d.kind !== "fn") continue; const a = this.cxx.deduce(d, vs.map((v) => this.typeFor(v)), targs); if (!a || a.some(open)) continue; try { f = this.cxx.fnOf(d, a); } catch (e) { if (!(e instanceof CxxError)) throw e; continue; } c = 0.5; } else if (d.d !== "fn") continue;
      const ps = f.t.params; if ((vs.length > ps.length && !f.t.va) || (vs.length < ps.length && !f.params.slice(vs.length).every((p) => p.def))) continue; vs.forEach((v, i) => { c += ps[i] ? this.cost(v, ps[i]) : 8; }); if (object && !!f.t.c !== !!object.c) c += f.t.c ? 0.05 : 7; if (c < score) { best = f; score = c; }
    } return best;
  }

  // ---- What a function is given
  /** follow: the game keeps where the value is. copy: whoever takes a class by value gets its own. */
  pass(v, t, { game = false, follow = false, asValue = false, at = null } = {}) {
    const put = (s) => s; if (t.k === "ref") {
      const u = t.to; if (u.k === "cls" && !isVec(u)) return put(this.conv(v, u, { at }).s); if (u.k === "arr") return put(this.conv(v, ptr(u.of), { at }).s); if (v.fns) return put(this.functionAs(v, u, at).s);
      const same = v.at && (key(plain(v.t)) === key(plain(u)) || (isVec(v.t) && isVec(u))); if (asValue) return this.cut(this.conv(v, u, { at })).s; if (u.c && isVec(u) && game && !(follow && same && !v.local)) return this.conv(v, u, { at }).s; if (same) return v.at(); const x = this.cut(this.conv(v, plain(u), { at })); return `${this.lib("cpp")}.temp("${this.say(plain(u))}", ${x.s})`;
    }
    if (t.k === "ptr" && t.to.c && isVec(t.to) && v.of && isVec(v.of.t) && game && !(follow && !v.of.local)) return v.of.s; if (t.k === "ptr" && t.to.c && isVec(t.to) && isVec(v.t) && game && !(follow && v.at && !v.local)) return v.s;
    if (t.k === "cls") { const x = this.conv(v, t, { at }); return isVec(t) || x.temp || game ? x.s : this.copied(x, t).s; }
    const x = this.conv(v, t, { mem: game, at }); return game && sizeOf(t) === 4 ? x.s : this.cut(x).s;
  }
  copied(v, t) { return V(`${this.help("copyOf")}(${this.kindOf(t)}, ${v.s})`, P.pre, t, { temp: true, sure: true }); }
  /** Whether a function of the scripts gets the value itself where C++ gives "const T&". */
  asValue(f, i) {
    const t = f.t.params[i]; if (t.k !== "ref" || !t.to.c || (t.to.k === "cls" && !isVec(t.to)) || t.to.k === "arr" || t.to.k === "fn") return false; f.modes ||= []; if (f.modes[i] !== undefined) return f.modes[i]; if (f.virtual || f.asked) return (f.modes[i] = isVec(t.to)); f.modes[i] = true; const p = f.params[i], tree = this.treeOf(f); if (!p?.name || !tree) return true;
    let far = false; const look = (n) => { if (!n || typeof n !== "object" || far) return; if (Array.isArray(n)) return n.forEach(look); if (n.k === "un" && n.op === "&" && strip(n.a).decls?.[0] === p) { far = true; return; } if (n.k === "asm") { far = true; return; } if (n.k === "decl") { for (const v of n.vars) { if (v.t.k === "ref" && v.init && strip(v.init).decls?.[0] === p) far = true; look(v.init); look(v.args); } return; } for (const [k, v] of Object.entries(n)) if (!SKIP.has(k)) look(v); }; look(tree); look((f.inits || []).map((x) => (x.field?.t.k === "ref" ? { k: "un", op: "&", a: x.args[0] } : x.args))); return (f.modes[i] = !far);
  }
  given(f, vs, own, at) {
    const ps = f.t.params, all = [...vs]; for (let i = vs.length; i < ps.length; i++) all.push(this.ev(this.defaultOf(f.params[i]))); const follow = f.ctor || KEEPS.test(f.name) || (f.cls && f.ctor);
    const out = ps.map((t, i) => this.pass(all[i], t, { game: !own, follow, asValue: own && this.asValue(f, i), at })); if (f.t.va) { const more = all.slice(ps.length).map((v) => this.conv(v, v.fns ? ptr(v.fns[0].t) : isReal(v.t) ? T.double : isInt(v.t) || isBool(v.t) ? usual(v.t, T.int) : v.t.k === "cls" ? (this.userConv(v, ptr(T.void)) ? ptr(T.void) : v.t) : decay(v.t))); if (own) out.push(more.length ? `${this.help("packed")}("${more.map((v) => (isReal(v.t) ? "f64" : sizeOf(v.t) === 8 ? "s64" : "u32")).join(" ")}", ${more.map((v) => v.s).join(", ")})` : `${this.help("packed")}("")`); else { out.push(...more.map((v) => v.s)); out.more = more.map((v) => v.t); } } return out;
  }
  defaultOf(p) { if (!p.def.tree) { const c = this.cxx, was = [c.toks, c.i, c.scope]; [c.toks, c.i, c.scope] = [p.def.toks, p.def.from, p.def.scope]; try { p.def.tree = c.assignment(); } finally { [c.toks, c.i, c.scope] = was; } } return p.def.tree; }

  /** A call. object: the value before "." or "->". direct: "Class::name(…)" goes to that class whatever the object is. */
  invoke(f, object, vs, { direct = false, at = null } = {}) {
    if (isVec(cls(f.cls || { path: [] }))) { const r = this.vecCall(object, f.name === "conv" ? "conv" : f.name, vs, at, f); if (r) return r; } const own = this.owned(f), args = this.given(f, vs, own, at), name = this.nameOf(f, args.more); let s;
    if (f.cls && !f.static) { let o = object || this.self(at); if (isVec(cls(f.cls))) { s = `${name}(${[this.place(o), ...args].join(", ")})`; } else { const d = value(o.t).k === "cls" ? value(o.t).d : f.cls; if (d !== f.cls && !chain(d).includes(f.cls) && baseAt(d, f.cls) !== null) o = this.up(o, d, f.cls); else this.use(d); s = direct ? `${this.use(f.cls).lua}.${name}(${[o.s, ...args].join(", ")})` : `${par(o, P.pre)}:${name}(${args.join(", ")})`; } } else s = `${f.cls ? `${this.use(f.cls).lua}.` : ""}${name}(${args.join(", ")})`;
    return this.result(s, f.t.ret);
  }
  /** What a call gives back. */
  result(s, t) {
    if (isVoid(t)) return V(s, P.pre, T.void, { call: s }); if (t.k === "ref") { const u = t.to; if ((u.k === "cls" && !isVec(u)) || u.k === "arr") return V(s, P.pre, u, { call: s, sure: true, at: () => s }); return this.through(s, u, { call: s }); }
    if (t.k === "cls") this.sized(t); return V(s, P.pre, t, { call: s, temp: t.k === "cls", sure: t.k === "cls" });
  }
  /** What a pointer leads to. */
  through(q, t, more = {}) { if (t.k === "cls" && !isVec(t)) return V(q, P.pre, t, { at: () => q, sure: true, fixed: more.fixed }); const s = `${q}[0]`; return V(s, P.pre, t, { q, at: () => q, set: (x) => `${s} = ${x}`, mem: true, ...more, fixed: false }); }
  /** Lua for where a value is, also when it was only read. */
  place(v) { if (v.at) return v.at(); if (v.t.k === "cls" && !isVec(v.t)) return v.s; return `${this.lib("cpp")}.temp("${this.say(plain(v.t))}", ${this.cut(v).s})`; }

  // ---- Functions as values
  functionValue(fns, member = false) { return V("nil", P.lit, ptr(T.void), { fns, member }); }
  functionAs(v, t, at) {
    if (t.k === "ref") t = t.to; const want = t.k === "ptr" && t.to.k === "fn" ? t.to : t.k === "fn" ? t : t.k === "mptr" ? t.to : null; let f = v.fns.find((x) => x.d === "fn" && want && this.sameSign(x.t, want)) || null;
    if (!f) for (const x of v.fns) if (x.d === "tmpl") { const a = v.targs?.length >= x.params.length ? v.targs : this.cxx.deduce(x, want ? want.params : [], v.targs); if (a && !a.some(open)) { f = this.cxx.fnOf(x, a); break; } } else if (!f && x.d === "fn") f = x; if (!f) { return this.unknown("Which of the functions with this name is meant is not clear", at, t); }
    if (t.k === "mptr" || (v.member && f.cls && !f.static)) return this.memberPointer(f, t); const x = this.functionText(f); return want ? V(x.s, x.p, t, { fn: f, sure: true, fixed: true }) : this.conv(V(x.s, x.p, ptr(f.t), { fn: f, sure: true }), t, { cast: true });
  }
  functionText(f) { f.asked = true; const name = this.nameOf(f); return V(f.cls ? `${this.use(f.cls).lua}.${name}` : name, P.pre, ptr(f.t)); }
  /** Where a function is, as a number. */
  functionAt(v) { const f = v.fn || (v.fns?.length === 1 && v.fns[0].d === "fn" ? v.fns[0] : null); if (f && !this.owned(f)) return V(`${this.lib("kamek")}.address(${quote(this.symbol(f))})`, P.pre, T.ulong); const t = decay(v.t).to; return V(`${this.lib("cpp")}.callback(${v.s}, "${this.sign(f?.t || t, f)}")`, P.pre, T.ulong); }
  memberPointer(f, t) { const own = this.owned(f), at = f.virtual ? null : own ? `${this.lib("cpp")}.callback(${this.functionText(f).s}, "${this.sign(f.t, f, ptr(cls(f.cls)))}")` : `${this.lib("kamek")}.address("${this.symbol(f)}")`; if (f.virtual) { this.nameOf(f); layout(f.cls); return V(`${this.lib("cpp")}.temp("s32[3]", { 0, ${layout(f.cls).vptr}, ${8 + f.slot * 4} })`, P.pre, t.k === "mptr" ? t : { k: "mptr", d: f.cls, to: f.t }, { temp: true, sure: true }); } return V(`${this.lib("cpp")}.temp("s32[3]", { 0, -1, ${at} })`, P.pre, t.k === "mptr" ? t : { k: "mptr", d: f.cls, to: f.t }, { temp: true, sure: true }); }

  // ---- Members
  self(at) { if (!this.fn?.f.cls) this.problem('"this" is not here', at); const d = this.fn?.f.cls, t = d ? cls(d) : T.void; return V("self", P.pre, this.fn?.f.t?.c ? { ...t, c: true } : t, { fixed: true, sure: true, at: () => "self" }); }
  /** The object a member is read from: also through "->" of a class. */
  objectOf(e) { let v = this.ev(e.a); if (e.arrow) { while (v.t.k === "cls") { const f = memberOf(v.t.d, "operator->")?.find((x) => x.d === "fn"); if (!f) break; v = this.invoke(f, v, [], { at: e.at }); } const t = decay(v.t); if (t.k !== "ptr") { this.problem(`"->" needs a pointer`, e.at); return v; } return isVec(t.to) ? (v.of && !v.of.at ? v.of : this.through(v.s, t.to)) : V(v.s, v.p, t.to, { fixed: v.fixed, sure: true, at: () => v.s, call: v.call }); } return v; }
  field(o, x, at) {
    const real = x.real || x, d = value(o.t).d, owner = x.within ? x.within[0].cls : x.cls, t = real.t; if (isVec(value(o.t))) return this.part(o, real.name);
    let off = 0; if (x.within) { layout(owner); for (const w of x.within) { if (w.t.k === "cls") layout(w.t.d); off += w.at || 0; } } layout(real.cls);
    let obj = o, home = owner; if (d && d !== owner) { if (isVec(cls(owner))) { home = d; off += baseAt(d, owner) || 0; } else if (!chain(d).includes(owner) && baseAt(d, owner) !== null) obj = this.up(o, d, owner); else this.use(d); }
    const name = this.fieldName(home, real, off + (real.at || 0)), s = `${par(obj, P.pre)}.${name}`, at_ = () => `${this.lib("cpp")}.ref(${obj.s}, "${name}")`, c = o.t.c && t.k !== "ref" ? { ...t, c: true } : t;
    if (t.k === "ref") { const u = t.to; return (u.k === "cls" && !isVec(u)) || u.k === "arr" ? V(s, P.pre, u, { at: () => s, sure: true }) : this.through(s, u); } if (t.k === "arr") return V(s, P.pre, t, { at: () => s, sure: true, fixed: obj.fixed }); if (t.k === "cls" && !isVec(t)) return V(s, P.pre, c, { at: () => s, set: (x_) => `${s} = ${x_}`, mem: true, sure: true, fixed: obj.fixed }); if (t.k === "mptr" && t.to.k === "fn") return V(s, P.pre, t, { at: () => s, set: (x_) => `${s} = ${x_}`, mem: true, sure: true });
    return V(s, P.pre, c, { at: real.bits === undefined ? at_ : undefined, set: (x_) => `${s} = ${x_}`, mem: true, r: real.bits !== undefined && isUnsigned(t) ? [0, 2 ** real.bits - 1] : undefined });
  }
  /** x, y and z of a vec. */
  part(o, n) { if (o.q || (o.t.k === "ptr")) { const s = `${o.q || o.s}.${n}`; return V(s, P.pre, T.float, { at: () => `${this.lib("cpp")}.ref(${o.q || o.s}, "${n}")`, set: (x) => `${s} = ${x}`, mem: true }); } const s = `${par(o, P.pre)}.${n}`; return V(s, P.pre, T.float, { set: o.set && /^[\w.\[\]]+$/.test(o.s) ? (x) => `${s} = ${x}` : o.set ? (x) => o.set(`vec(${["x", "y", "z"].map((k) => (k === n ? x : `${par(o, P.pre)}.${k}`)).join(", ")})`) : undefined, at: o.at ? () => `${this.lib("cpp")}.ref(${o.at()}, "${n}")` : undefined, local: o.local, fixed: o.fixed }); }

  // ---- The three numbers of a place, with what Lua has for them
  /** null: Lua has nothing for it. */
  vecCall(o, name, vs, at, f) {
    const p = (v, m = P.pre) => par(v, m), v = (i) => (isVec(value(vs[i].t)) ? this.asVec(vs[i]) : this.conv(vs[i], T.float)), give = (s, pr = P.pre) => { this.put(o, V(s, pr, o.t), at); return V("nil", P.lit, T.void, { done: true }); }, back = (s, pr = P.pre) => { this.put(o, V(s, pr, o.t), at); return o; }; const R = (s, pr, t, more) => V(s, pr, t, more), vecs = vs.length && vs.every((x) => isVec(value(x.t)) || (isPtr(x.t) && isVec(decay(x.t).to || T.void)));
    if (!o) o = this.self(at); if (isPtr(o.t)) o = this.through(o.s, o.t.to); if (o.t.k === "cls" && o.s === "self" && !o.q) o = this.through("self", o.t); const t = plain(o.t);
    switch (name) {
      case "operator=": case "set": if (vs.length === 3) return give(`vec(${vs.map((_, i) => v(i).s).join(", ")})`); if (vecs) return name === "set" ? give(v(0).s, v(0).p) : back(v(0).s, v(0).p); return null;
      case "setAll": { const x = this.simple(v(0)); return give(`vec(${x.s}, ${x.s}, ${x.s})`); } case "zero": return give("vec(0, 0, 0)"); case "negate": return give(`-${p(vs.length ? v(0) : o, P.un)}`, P.un);
      case "add": case "sub": { const op = name === "add" ? "+" : "-", [a, b] = vs.length === 2 ? [v(0), v(1)] : [o, v(0)]; return give(`${p(a, P.add)} ${op} ${p(b, P.add + 1)}`, P.add); }
      case "mul": case "div": { const [a, b] = vs.length === 2 ? [v(0), v(1)] : [o, v(0)]; if (!isVec(b.t)) return give(`${p(a, P.mul)} ${name === "mul" ? "*" : "/"} ${p(b, P.mul + 1)}`, P.mul); return give(`${this.help(name === "mul" ? "vecMul" : "vecDiv")}(${a.s}, ${b.s})`); }
      case "scale": { const [n, a] = vs.length === 2 ? [v(0), v(1)] : [v(0), o]; return give(`${p(a, P.mul)} * ${p(n, P.mul + 1)}`, P.mul); } case "setLength": { const [a, n] = vs.length === 2 ? [v(0), v(1)] : [o, v(0)]; return give(`${p(a)}:unit() * ${p(n, P.mul + 1)}`, P.mul); }
      case "normalize": { const a = vs.length ? this.simple(v(0)) : this.simple(o); if (this.quiet) return give(`${p(a)}:unit()`); const l = this.hold(V(`${p(a)}:length()`, P.pre, T.float), "length"); this.put(o, V(`${p(a)}:unit()`, P.pre, t), at); return l; }
      case "length": return R(`${p(o)}:length()`, P.pre, T.float); case "dot": return R(`${p(o)}:dot(${v(0).s})`, P.pre, T.float); case "distance": return R(`${p(o)}:distance(${v(0).s})`, P.pre, T.float); case "cross": if (vs.length !== 1) return null; return R(`${p(o)}:cross(${v(0).s})`, P.pre, t);
      case "squared": case "squaredInline": { const a = vs.length ? this.hold(V(`${p(o, P.add)} - ${p(v(0), P.add + 1)}`, P.add, t), "way") : this.simple(o); return R(`${p(a)}:dot(${a.s})`, P.pre, T.float); } case "angle": return R(`math.rad(${p(o)}:angle(${v(0).s}))`, P.pre, T.float);
      case "epsilonEquals": return R(`${this.help("vecNear")}(${o.s}, ${v(0).s}, ${v(1).s})`, P.pre, T.bool); case "isZero": { const a = this.simple(o); return R(`${p(a)}:dot(${a.s}) <= 0.0000038146973`, P.cmp, T.bool); } case "rejection": { const n = this.simple(v(1)), a = this.simple(v(0)); return give(`${p(a, P.add)} - ${p(n, P.mul)} * ${p(n)}:dot(${a.s})`, P.add); }
      case "operator+=": return back(`${p(o, P.add)} + ${p(v(0), P.add + 1)}`, P.add); case "operator-=": return back(`${p(o, P.add)} - ${p(v(0), P.add + 1)}`, P.add); case "operator*=": return isVec(v(0).t) ? back(`${this.help("vecMul")}(${o.s}, ${v(0).s})`) : back(`${p(o, P.mul)} * ${p(v(0), P.mul + 1)}`, P.mul); case "operator/=": return isVec(v(0).t) ? back(`${this.help("vecDiv")}(${o.s}, ${v(0).s})`) : back(`${p(o, P.mul)} / ${p(v(0), P.mul + 1)}`, P.mul);
      case "operator+": return vecs ? R(`${p(o, P.add)} + ${p(v(0), P.add + 1)}`, P.add, t) : null; case "operator-": return vs.length ? R(`${p(o, P.add)} - ${p(v(0), P.add + 1)}`, P.add, t) : R(`-${p(o, P.un)}`, P.un, t); case "operator*": return isVec(v(0).t) ? R(`${this.help("vecMul")}(${o.s}, ${v(0).s})`, P.pre, t) : R(`${p(o, P.mul)} * ${p(v(0), P.mul + 1)}`, P.mul, t); case "operator/": return R(`${p(o, P.mul)} / ${p(v(0), P.mul + 1)}`, P.mul, t); case "operator==": return this.compare("==", o, par(v(0), P.cmp + 1));
      case "toVecPtr": return V(this.place(o), P.pre, ptr(t), { sure: true }); case "operator conv": { const r = f.t.ret, s = this.place(o); return V(isVec(r.to || T.void) ? s : `${this.lib("cpp")}.cast("f32*", ${s})`, P.pre, r, { sure: true, of: isVec(r.to || T.void) ? o : undefined }); }
    } return null;
  }
  asVec(v) { if (isVec(v.t)) return v; const t = decay(v.t); if (t.k === "ptr" && isVec(t.to)) return v.of || this.through(v.s, t.to); return this.conv(v, this.vecType()); }
  /** A new value for something that can change. */
  put(o, v, at) { if (o.set) this.line(o.set(v.s)); else if (o.at) this.line(`${o.at()}[0] = ${v.s}`); else if (o.t.k === "cls" && isVec(o.t)) { const n = this.fresh("place"); this.line(`local ${n} = ${v.s}`); o.s = n; o.p = P.pre; } else this.problem("This cannot be changed", at); }

  // ---- Objects made here
  kindOf(t) { t = plain(t); if (t.k === "cls" && !isVec(t)) return this.use(t.d).lua; this.sized(t); return `"${this.say(t)}"`; }
  /** how: "temp", "new", "static", or { heap, align } */
  make(t, vs, { how = "temp", at = null, list = null } = {}) {
    t = plain(t); const cpp = this.lib("cpp"), kind = this.kindOf(t), fn = typeof how === "string" ? `${cpp}.${how}(${kind}` : `${cpp}.newIn(${how.heap}, ${how.align}, ${kind}`, R = (s) => V(s, P.pre, t, { temp: true, sure: true, call: s, at: () => s });
    if (isVec(t)) { const x = this.vecOf(vs, at); return how === "temp" ? V(x.s, x.p, t, { fixed: x.fixed }) : R(`${fn}, ${x.s})`); }
    if (t.k !== "cls") { if (t.k === "arr") return R(`${fn}${list ? `, ${list}` : ""})`); const x = vs.length ? this.cut(this.conv(vs[0], t, { at })) : null; return how === "temp" ? x || this.zero(t) : R(`${fn}${x ? `, ${x.s}` : ""})`); }
    if (list) return R(`${fn}, ${list})`); const d = t.d, copy = this.isCopy(t, vs); if (copy && vs[0].temp && how === "temp" && vs[0].t.d === d) return vs[0]; const f = this.ctorFor(t, vs, at);
    if (copy && !f) { if (how === "temp") return this.copied(vs[0], t); const n = this.fresh("made"); this.line(`local ${n} = ${fn}, {})`); this.line(`${cpp}.copy(${n}, ${this.conv(vs[0], t).s})`); return R(n); }
    if (!f) { const w = this.work(d); if (w === "work") { this.implicit(d); return R(`${fn})`); } if (w === "tie" && this.builds(d)) { const n = this.fresh("made"); this.line(`local ${n} = ${fn}, {})`); this.line(`${cpp}.tie(${n}, ${kind})`); return R(n); } return R(`${fn}${this.builds(d) ? ", {}" : ""})`); }
    const own = this.owned(f), args = this.given(f, vs, own, at), name = this.nameOf(f); if (name === "construct") return R(`${fn}${args.length ? `, ${args.join(", ")}` : ""})`); return R(`${this.use(d).lua}.${name}(${[`${fn}, {})`, ...args].join(", ")})`);
  }
  isCopy(t, vs) { return vs.length === 1 && vs[0].t.k === "cls" && !vs[0].fns && (vs[0].t.d === t.d || baseAt(vs[0].t.d, t.d) !== null); }
  /** The constructor for these values, or null when it does nothing but what the class needs. */
  ctorFor(t, vs, at) {
    const d = t.d, ctors = (d.scope?.own("()") || []).filter((x) => x.d === "fn" || x.d === "tmpl"); let f = null; if (this.isCopy(t, vs)) f = ctors.find((x) => x.d === "fn" && x.t.params.length >= 1 && x.t.params[0].k === "ref" && value(x.t.params[0]).d === d) || null; else if (ctors.length) { f = this.pick(ctors, vs, null); if (!f && vs.length) this.problem(`${d.name} has no constructor for these values`, at); } else if (vs.length) this.problem(`${d.name} has no constructor for these values`, at); return f && this.does(f) ? f : null;
  }
  /** Runs a constructor on memory that is already there. */
  construct(at_, t, vs, at) {
    t = plain(t); if (t.k !== "cls" || isVec(t)) { const x = isVec(t) ? this.vecOf(vs, at) : vs.length ? this.conv(vs[0], t, { mem: true, at }) : null; if (x && vs.length) this.line(`${at_}[0] = ${x.s}`); return; } const d = t.d, f = this.ctorFor(t, vs, at); if (!f && this.isCopy(t, vs)) { this.line(`${this.lib("cpp")}.copy(${at_}, ${this.conv(vs[0], t).s})`); return; }
    if (f) { const args = this.given(f, vs, this.owned(f), at); this.line(`${this.use(d).lua}.${this.nameOf(f)}(${[at_, ...args].join(", ")})`); return; } const w = this.work(d); if (w === "work") { this.implicit(d); this.line(`${this.use(d).lua}.construct(${at_})`); } else if (w === "tie") this.line(`${this.lib("cpp")}.tie(${at_}, ${this.use(d).lua})`);
  }
  eachMade(list, count, d) { const i = this.fresh("i"), l = this.apart(() => this.construct(`${list}[${i}]`, cls(d), [])); if (!l.length) return; this.line(`for ${i} = 0, ${count.n !== undefined ? count.n - 1 : `${par(count, P.add)} - 1`} do`); this.inside(l); this.line("end"); }
  vecOf(vs, at) { if (!vs.length) return V("vec(0, 0, 0)", P.pre, this.vecType(), { fixed: true }); if (vs.length === 1) { if (isNum(vs[0].t)) { const x = this.simple(this.conv(vs[0], T.float)); return V(`vec(${x.s}, ${x.s}, ${x.s})`, P.pre, this.vecType()); } return this.asVec(vs[0]); } if (vs.length !== 3) this.problem("A place has three numbers", at); const s = vs.map((v) => this.conv(v, T.float)); return V(`vec(${s.map((x) => x.s).join(", ")})`, P.pre, this.vecType(), { fixed: s.every((x) => x.n !== undefined) }); }
  zero(t) { return isVec(t) ? V("vec(0, 0, 0)", P.pre, t, { fixed: true }) : isBool(t) ? V("false", P.lit, t, { n: 0, fixed: true }) : isNum(t) ? num(0, t) : V("nil", P.lit, t, { fixed: true }); }
  /** { a, b } for a type, as a table: the members by name, the lines of a list by place. null: it needs more than that. */
  tableOf(e, t, at) {
    t = plain(t); if (t.k === "arr") { if (e.k === "str") return isChar(t.of) ? quote(e.v) : `{ ${[...(letters(e.v) ?? e.v)].map((c) => c.codePointAt(0)).join(", ")} }`; } return t.k === "arr" || t.k === "cls" ? this.rowOf({ items: e.items, i: 0 }, t, at) : null;
  }
  /** The table of a list or an object, from where the reader of a { } is. */
  rowOf(from, t, at) {
    const more = () => from.i < from.items.length; if (t.k === "arr") { const out = []; while (more() && !(t.n && out.length >= t.n)) out.push(this.nextOf(from, t.of, at)); while (out.length > 1 && /^(0|nil|false|\{\}|\{ (0|nil|false) \})$/.test(out.at(-1))) out.pop(); return this.wide(out); }
    const out = []; for (const [d, f, off] of this.dataOf(t.d)) { if (!more()) break; const s = this.nextOf(from, f.t, at); if (!/^(0|nil|false|\{\}|\{ (0|nil|false) \})$/.test(s)) out.push(`${this.fieldName(d, f, off)} = ${s}`); } return out.length ? `{ ${out.join(", ")} }` : "{}";
  }
  /** The next value of a { } for something of type t. C++ lets the inner { } out: then a list or an object inside takes as many values as it needs. */
  nextOf(from, t, at) {
    t = plain(t); const x = from.items[from.i], whole = x.k === "list" || isVec(t) || (t.k === "arr" ? x.k === "str" && !isText(t.of) && t.of.k !== "cls" && t.of.k !== "arr" : t.k !== "cls" || t.d.scope?.own("()")?.length || this.peek(x)?.t.k === "cls"); if (!whole) { const was = from.i, s = this.rowOf(from, t, at); if (from.i === was) from.i++; return s; } from.i++; return this.itemOf(x, t, at);
  }
  itemOf(x, t, at) { t = plain(t); if (isVec(t)) return x.k === "list" ? this.vecOf(x.items.map((y) => this.ev(y)), at).s : this.conv(this.ev(x), t, { at }).s; if (x.k === "list") return t.k === "arr" || t.k === "cls" ? this.tableOf(x, t, at) : this.itemOf(x.items[0] || { k: "num", v: 0, t: T.int }, t, at); if (t.k === "arr" && x.k === "str") return this.tableOf(x, t, at); return this.conv(this.ev(x), t, { mem: true, at }).s; }
  wide(items) { const s = `{ ${items.join(", ")} }`; if (s.length < 150) return s; const lines = []; let l = ""; for (const x of items) { if (l && l.length + x.length > 130) { lines.push(l); l = ""; } l += `${x}, `; } if (l) lines.push(l); return `{\n${lines.map((y) => `  ${y.trimEnd()}`).join("\n")}\n}`; }
  peek(e) { const was = this.o; this.o = []; try { return this.ev(e); } finally { this.o = was; } }
  dataOf(d) { layout(d); return [...d.bases.flatMap((b, i) => this.dataOf(b.d).map(([x, f, off]) => [isVec(cls(b.d)) ? d : x, f, off])), ...d.members.filter((m) => m.k === "var" && !m.v.static && m.v.name).map((m) => [d, m.v, m.v.at])]; }

  // ---- Expressions
  ev(e) { const f = this[`_${e.k}`]; if (!f) { return this.unknown(`"${e.k}" cannot be translated`, e.at, T.int); } return f.call(this, e); }
  _num(e) { return e.chr !== null && e.chr !== undefined ? num(e.v, e.t) : num(e.v, e.t, e.hex); }
  _bool(e) { return V(e.v ? "true" : "false", P.lit, T.bool, { n: e.v ? 1 : 0, fixed: true }); }
  _str(e) { if (!e.wide) return V(quote(e.v), P.lit, ptr({ ...T.char, c: true }), { sure: true, fixed: true, text: e.v }); const s = letters(e.v) ?? e.v; if (/[^\x01-\xff]/.test(s)) return V(this.wideText(s), P.pre, ptr({ ...T.wchar, c: true }), { sure: true, fixed: true }); return V(`${this.lib("cpp")}.wide(${quoteWide(s)})`, P.pre, ptr({ ...T.wchar, c: true }), { sure: true, fixed: true }); }
  _this(e) { const v = this.self(e.at); return V("self", P.pre, ptr(v.t), { fixed: true, sure: true }); }
  _paren(e) { return this.ev(e.e); }
  _sizeof(e) { return num(sizeOf(value(e.t || this.peek(e.e).t)), T.ulong); }
  _typeof(e) { return num(isReal(e.t) ? 3 : sizeOf(e.t) === 8 ? 2 : e.t.k === "cls" ? 0 : 1, T.int); }
  _list(e) { return this.unknown("A list of values is not expected here", e.at, T.int); }
  _declared(e) { this.declare(e.v, e.at); return this.variable(e.v, e.at); }
  _comma(e) { this.effect(e.a); return this.ev(e.b); }
  _name(e) {
    const d = e.decls[0]; if (d.d === "const") return num(d.v, d.t); if (d.d === "fn" || d.d === "tmpl") return { ...this.functionValue(e.decls, !!d.cls && !d.static), targs: e.targs };
    if (d.d === "var") { if (d.field) return this.field(this.selfAs(d, e.at), d, e.at); return this.variable(d, e.at); } return this.unknown(`"${e.name}" is not a value`, e.at, T.int);
  }
  selfAs() { return this.self(); }
  variable(d, at) {
    const i = this.fn?.vars.get(d); if (!i) return this.global(d, at); const t = d.t.k === "ref" ? d.t.to : d.t, s = i.lua, more = { local: true };
    if (i.mode === "obj") return V(s, P.pre, t, { at: () => s, sure: true, fixed: true, set: t.k === "cls" ? (x) => `${this.lib("cpp")}.copy(${s}, ${x})` : undefined, ...more }); if (i.mode === "ptr" || i.mode === "box") return this.through(s, t, more);
    const v = V(s, P.pre, t, { set: (x) => `${s} = ${x}`, fixed: !this.changes(d), r: i.r, at: () => { d.box = true; this.dirty = true; return s; }, ...more }); if (d.v !== undefined && d.v !== null && t.c && isNum(t)) v.n = d.v; return v;
  }
  _member(e) {
    let o; if (e.a.k === "name" && !e.arrow && e.a.decls[0]?.d === "class") o = this.self(e.at); else o = this.objectOf(e); const t = value(o.t); if (e.name === "~") return V("nil", P.lit, T.void, { fns: [], dtor: o }); if (t.k !== "cls") { return this.unknown(`"${e.name}" is asked of something that is not a class`, e.at, T.int); }
    const l = e.qual?.d === "class" ? memberOf(e.qual, e.name) : memberOf(t.d, e.name); if (!l) { return this.unknown(`${t.d.name} has no "${e.name}"${t.d.complete ? "" : ": the class is only named, never described"}`, e.at, T.int); }
    const d = l[0]; if (d.d === "const") return num(d.v, d.t); if (d.d === "var") return d.field ? this.field(o, d, e.at) : this.variable(d, e.at); return { ...this.functionValue(l, true), object: o, direct: e.qual?.d === "class", targs: e.targs };
  }
  _index(e) {
    const [a, i] = this.several([() => this.ev(e.a), () => this.ev(e.i)]); if (a.t.k === "cls") { const f = this.operator("operator[]", a, [i]); if (f) return this.invoke(f, a, [i], { at: e.at }); const u = memberOf(a.t.d, "operator conv")?.find((x) => x.d === "fn" && value(x.t.ret).k === "ptr"); if (isVec(a.t)) { const n = i.n; if (n !== undefined) return this.part(a, "xyz"[n]); return this.element(V(`${this.lib("cpp")}.cast("f32*", ${this.place(a)})`, P.pre, ptr(T.float)), this.cut(this.conv(i, T.long))); } if (u) return this.element(this.invoke(u, a, [], { at: e.at }), this.cut(this.conv(i, T.long))); return this.unknown(`${a.t.d.name} has no [ ]`, e.at, T.int); }
    return isPtr(a.t) ? this.element(a, isInt(i.t) || isBool(i.t) ? this.cut(isBool(i.t) ? this.conv(i, T.int) : i) : this.conv(i, T.long)) : this.element(i, this.cut(a));
  }
  element(a, i) {
    const t = decay(a.t).to, base = isText(decay(a.t)) ? this.chars(a) : par(a, P.pre); this.sized(t); const s = `${base}[${i.s}]`; if (t.k === "cls" && !isVec(t)) return V(s, P.pre, t, { at: () => s, set: (x) => `${s} = ${x}`, mem: true, sure: true }); if (t.k === "arr") return V(s, P.pre, t, { at: () => s, sure: true });
    return V(s, P.pre, t, { q: i.n === 0 ? base : undefined, at: () => (i.n === 0 ? base : `${this.lib("cpp")}.ref(${base}, ${i.s})`), set: (x) => `${s} = ${x}`, mem: true });
  }
  _un(e) {
    const { op } = e; if (op === "&") return this.addressOf(e); if (op === "++" || op === "--") return this.step(e, op[0], true, e.at); const a = this.ev(e.a); if (a.fns && op === "*") return a;
    if (op === "*") { if (a.t.k === "cls") { const f = this.operator("operator*", a, []); if (f) return this.invoke(f, a, [], { at: e.at }); const u = this.userConv(a, ptr(T.void)); if (u) return this.deref(this.conv(a, u.f ? value(u.f.t.ret) : ptr(u.to)), e.at); } return this.deref(a, e.at); }
    if (a.t.k === "cls") { if (isVec(a.t) && op === "-") return this.vecCall(a, "operator-", [], e.at); if (op !== "!") { const f = this.operator(`operator${op}`, a, []); if (f) return this.invoke(f, a, [], { at: e.at }); } }
    if (op === "!") return this.not(a); const t = promoted(a.t); if (op === "+") return this.conv(a, t); const x = this.conv(a, t); if (x.n !== undefined && op === "-") return num(isInt(t) ? this.wrap(-x.n, t) : -x.n, t, false);
    if (op === "-") return V(`-${par(x, P.un)}`, P.un, t, isInt(t) && isUnsigned(t) ? { raw: true } : isInt(t) ? { r: [-range(x)[1], -range(x)[0]] } : {}); if (x.n !== undefined) return num(this.wrap(isUnsigned(t) ? 0xffffffff - x.n : ~x.n, t), t, true); return V(`~${par(x, P.un)}`, P.un, t, isUnsigned(t) ? { raw: true } : x.raw ? { raw: true } : {});
  }
  deref(a, at) { const t = decay(a.t); if (t.k !== "ptr") { return this.unknown('"*" needs a pointer', at, T.int); } if (t.to.k === "fn") return a; if (a.of) return a.of; if (isText(t)) return this.element(a, num(0, T.int)); if (t.to.k === "cls" && !isVec(t.to)) return V(a.s, a.p, t.to, { at: () => a.s, sure: true, fixed: a.fixed, call: a.call }); if (t.to.k === "arr") return this.element(a, num(0, T.int)); const q = par(a, P.pre); return this.through(q, t.to, { local: a.local }); }
  addressOf(e) {
    const x = strip(e.a); if (x.k === "name" && ["fn", "tmpl"].includes(x.decls[0].d)) return { ...this.functionValue(x.decls, !!x.decls[0].cls && !x.decls[0].static), targs: x.targs }; const v = this.ev(e.a); if (v.fns) return v; if (v.t.k === "cls") { const f = this.operator("operator&", v, []); if (f) return this.invoke(f, v, [], { at: e.at }); }
    if (v.t.k === "arr") return V(v.s, v.p, ptr(v.t), { sure: true }); if (v.t.k === "cls" && !isVec(v.t)) return V(v.s, v.p, ptr(v.t), { sure: true, fixed: v.fixed }); if (!v.at) { if (v.keep) return V(v.keep(), P.pre, ptr(v.t), { sure: true, fixed: true }); if (!v.set) return V(this.place(v), P.pre, ptr(v.t), { sure: true }); return this.unknown("This has no place in memory", e.at, ptr(v.t)); }
    const r = { p: P.pre, t: ptr(v.t), sure: true, of: v, fixed: v.local }; let s = null; Object.defineProperty(r, "s", { get: () => (s ??= v.at()), enumerable: true }); return r;
  }
  _post(e) { return this.step(e, e.op[0], false, e.at); }
  /** x++ and ++x. */
  step(e, op, before, at) {
    const wanted = this.loose !== e, a = e.a;
    const v = this.stable(this.ev(a)); if (v.t.k === "cls") { const vs = before ? [] : [num(0, T.int)], f = this.operator(`operator${op}${op}`, v, vs); if (f) return this.invoke(f, v, vs, { at }); }
    const one = num(1, T.int), was = !before && wanted ? this.hold(v, v.s.replace(/.*\W/, "") || "was") : null; this.assign(v, this.arith(op, v, one, at), at); return was || (wanted ? this.again(v) : V("nil", P.lit, T.void, { done: true }));
  }
  again(v) { const c = { ...v, call: undefined }; return c; }
  /** Something that is read and then changed: what is before the last "." is worked out only once. */
  stable(v) { if (!v.set || !/\(/.test(v.s) || v.local) return v; const m = /^(.*?)(\.\w+|\[[\w. ]+\])$/s.exec(v.s); if (!m || !/\(/.test(m[1]) || !balanced(m[1])) return v; const n = this.fresh("it"); this.line(`local ${n} = ${m[1]}`); const s = `${n}${m[2]}`; return V(s, P.pre, v.t, { set: (x) => `${s} = ${x}`, mem: v.mem, at: v.at && (() => (m[2][0] === "." ? `${this.lib("cpp")}.ref(${n}, "${m[2].slice(1)}")` : m[2] === "[0]" ? n : `${this.lib("cpp")}.ref(${n}, ${m[2].slice(1, -1)})`)), q: m[2] === "[0]" ? n : undefined }); }
  assign(o, v, at) { const t = o.t; if (!o.set && o.at && t.k === "cls" && !isVec(t)) { this.line(`${this.lib("cpp")}.copy(${o.at()}, ${this.conv(v, t, { at }).s})`); return; } if (!o.set && o.at && t.k === "mptr" && t.to.k === "fn") { this.line(`${this.lib("cpp")}.copy(${o.at()}, ${this.conv(v, t, { at }).s}, 3)`); return; } if (!o.set) { this.problem("This cannot be changed", at); return; } if (t.k === "cls" && !isVec(t)) { this.line(o.set(this.conv(v, t, { at }).s)); return; } const x = this.conv(v, t, { mem: o.mem, at }); this.line(o.set(o.mem ? x.s : this.cut(x).s)); }
  _asg(e) {
    if (e.b.k === "list") { const o = this.ev(e.a); this.line(`${this.lib("cpp")}.copy(${this.place(o)}, ${this.tableOf(e.b, o.t, e.at) ?? "nil"})`); return o; } const op = e.op.slice(0, -1), wanted = this.loose !== e; let o, v; if (op) [o, v] = this.several([() => this.stable(this.ev(e.a)), () => this.ev(e.b)]); else { const l = strip(e.a); if (l.k === "name" || l.k === "member" || l.k === "index" || l.k === "un") { v = this.ev(e.b); const mark = this.o.length; o = this.ev(e.a); if (this.o.length > mark && !this.steady(v)) { const lines = this.o.splice(mark); v = this.hold(v); this.o.push(...lines); } } else [o, v] = this.several([() => this.ev(e.a), () => this.ev(e.b)]); }
    if (o.t.k === "cls") { if (isVec(o.t)) { if (op || !isVec(value(v.t))) { const r = this.vecCall(o, `operator${e.op}`, [v], e.at); if (r) return r; } } else { const f = this.operator(`operator${e.op}`, o, [v]), other = !op && this.isCopy(o.t, [v]) && ![o.t.d, v.t.d].includes(f && value(f.t.params[0]).d); if (f && !other && this.does(f)) return this.invoke(f, o, [v], { at: e.at }); if (op) { this.problem(`${o.t.d.name} has no "${e.op}"`, e.at); return o; } } }
    this.assign(o, op ? this.arith(op, o, v, e.at) : v, e.at); return wanted ? this.again(o) : V("nil", P.lit, T.void, { done: true });
  }
  operator(name, a, vs) { const l = a.t.k === "cls" ? memberOf(a.t.d, name) : null; return l ? this.pick(l, vs, null, a.t) : null; }
  freeOperator(name, vs) { const seen = [this.cxx.root]; for (const v of vs) if (v.t?.k === "cls") for (let s = v.t.d.scope?.up; s; s = s.up) seen.push(s); for (const s of new Set(seen)) { const l = s.own(name); if (l) { const f = this.pick(l, vs, null); if (f && f.t.params.every((p, i) => this.cost(vs[i], p) < 50)) return f; } } return null; }
  _bin(e) {
    const { op } = e; if (op === "&&" || op === "||") return this.both(e); if (op === ".*" || op === "->*") { const [a, m] = this.several([() => this.ev(e.a), () => this.ev(e.b)]); return V("nil", P.lit, T.void, { fns: [], through: m, object: op === "->*" ? this.deref(a, e.at) : a }); }
    const [a, b] = this.several([() => this.ev(e.a), () => this.ev(e.b)]); return this.binary(op, a, b, e.at);
  }
  binary(op, a, b, at) {
    if ((a.t.k === "cls" || b.t.k === "cls") && !a.fns && !b.fns) { if (isVec(a.t) && (["+", "-", "==", "*", "/"].includes(op))) { const r = this.vecCall(a, `operator${op}`, [b], at); if (r) return r; } if (isVec(a.t) && op === "!=") return this.not(this.vecCall(a, "operator==", [b], at)); const f = this.operator(`operator${op}`, a, [b]); if (f) return this.invoke(f, a, [b], { at }); const g = this.freeOperator(`operator${op}`, [a, b]); if (g) return this.invoke(g, null, [a, b], { at }); if (op === "!=") { const h = this.operator("operator==", a, [b]); if (h) return this.not(this.invoke(h, a, [b], { at })); } const w = (v) => { if (v.t.k !== "cls") return v; const u = memberOf(v.t.d, "operator conv")?.find((x) => x.d === "fn"); return u ? this.invoke(u, v, [], { at }) : v; }, x = w(a), y = w(b); if (x === a && y === b) { return this.unknown(`"${op}" is not known for ${this.show(a.t)} and ${this.show(b.t)}`, at, T.int); } return this.binary(op, x, y, at); }
    if (SAME[op]) return this.relation(SAME[op], a, b, at); return this.arith(op, a, b, at);
  }
  relation(op, a, b, at) {
    const far = (v) => isPtr(v.t) || v.fns || v.t.k === "fn"; if (a.t.k === "mptr" || b.t.k === "mptr") { const m = a.t.k === "mptr" ? a : b, o = m === a ? b : a; if (o.n === 0) return op === "==" ? this.not(this.truth(m)) : this.truth(m); return V(`${par(a, P.pre)}[2] ${op} ${par(b, P.pre)}[2]`, P.cmp, T.bool); }
    if (far(a) || far(b)) { if (a.fns) a = this.functionAs(a, b.fns ? ptr(a.fns[0].t) : b.t.k === "ptr" ? b.t : ptr(a.fns[0].t), at); if (b.fns) b = this.functionAs(b, isPtr(a.t) ? a.t : ptr(b.fns[0].t), at); const nil = (v) => v.n === 0 || v.s === "nil"; if (nil(a) || nil(b)) { const v = nil(a) ? b : a; if (nil(v)) return V(op === "==" ? "true" : "false", P.lit, T.bool, { n: +(op === "==") }); if (["==", "~="].includes(op)) return isNum(v.t) ? this.compare(op, v, "0") : this.compare(op, v, "nil"); }
      if (["==", "~="].includes(op) && far(a) && far(b)) { const x = this.meet(a, b), y = this.meet(b, a); return this.compare(op, x, par(y, P.cmp + 1)); } const x = this.conv(a, T.ulong), y = this.conv(b, T.ulong); return this.compare(op, x, par(y, P.cmp + 1)); }
    if (isBool(a.t) && isBool(b.t)) { if (a.n !== undefined && b.n === undefined) [a, b] = [b, a]; if (b.n !== undefined && ["==", "~="].includes(op)) return (op === "==") === !!b.n ? a : this.not(a); if (["==", "~="].includes(op)) return this.compare(op, a, par(b, P.cmp + 1)); }
    if (["==", "~="].includes(op)) { if (isBool(a.t) && b.n !== undefined && (b.n === 0 || b.n === 1)) return (op === "==") === !!b.n ? a : this.not(a); if (isBool(b.t) && a.n !== undefined && (a.n === 0 || a.n === 1)) return (op === "==") === !!a.n ? b : this.not(b); } const t = usual(a.t, b.t), real = isReal(t); let x = this.cut(this.conv(a, t)), y = this.cut(this.conv(b, t)); if (x.n !== undefined && y.n !== undefined) { const r = { "==": x.n === y.n, "~=": x.n !== y.n, "<": x.n < y.n, ">": x.n > y.n, "<=": x.n <= y.n, ">=": x.n >= y.n }[op]; return V(r ? "true" : "false", P.lit, T.bool, { n: +r, fixed: true }); }
    if (real && t.n === "float" && ["==", "~="].includes(op)) { const exact = (v) => (v.n !== undefined && Math.fround(v.n) !== Number(v.s) || v.n === undefined && [P.add, P.mul].includes(v.p) ? V(`${this.lib("cpp")}.f32(${v.s})`, P.pre, t) : v); x = exact(x); y = exact(y); } const r = this.compare(op, x, par(y, P.cmp + 1)); if (real && !["==", "~="].includes(op)) r.not = undefined; return r;
  }
  /** Two pointers of different classes that may be the same object. */
  meet(v, o) { const t = decay(v.t), u = decay(o.t); if (isText(t) || isText(u)) return V(`${this.lib("cpp")}.address(${v.s})`, P.pre, T.ulong); return t.k === "ptr" && u.k === "ptr" && t.to.k === "cls" && u.to.k === "cls" && t.to.d !== u.to.d && baseAt(t.to.d, u.to.d) > 0 ? this.up(v, t.to.d, u.to.d) : v; }
  arith(op, a, b, at) {
    const pa = isPtr(a.t), pb = isPtr(b.t); if (pa || pb) { if (op === "-" && pa && pb) { this.sized(decay(a.t).to); const x = isText(decay(a.t)) ? V(this.chars(a), P.pre, a.t) : a, y = isText(decay(b.t)) ? V(this.chars(b), P.pre, b.t) : b; return V(`${par(x, P.add)} - ${par(y, P.add + 1)}`, P.add, T.long); } const p = pa ? a : b, i = this.cut(this.conv(pa ? b : a, pa && isInt(b.t) ? promoted(b.t) : T.long)), t = decay(p.t); if (op !== "+" && op !== "-") { this.problem(`"${op}" cannot be used with a pointer`, at); return a; } this.sized(t.to); if (i.n === 0) return V(p.s, p.p, t, { sure: p.sure }); const s = isText(t) ? this.chars(p) : par(p, P.add); return i.n < 0 ? V(`${s} ${op === "+" ? "-" : "+"} ${-i.n}`, P.add, t, { sure: true }) : V(`${s} ${op} ${par(i, P.add + 1)}`, P.add, t, { sure: true }); }
    if (a.fns || b.fns || (!isNum(a.t) && !isBool(a.t)) || (!isNum(b.t) && !isBool(b.t))) { this.problem(`"${op}" is not known for ${this.show(a.t)} and ${this.show(b.t)}`, at); return V("0", P.lit, T.int); }
    const shift = op === "<<" || op === ">>", t = shift ? promoted(a.t) : usual(a.t, b.t); if (a.n !== undefined && b.n !== undefined) { const r = this.fold(op, a.n, b.n, t); if (r !== null) return num(r, t, (a.s.startsWith("0x") || b.s.startsWith("0x")) && isInt(t)); }
    if (isReal(t)) { const x = this.conv(a, t), y = this.conv(b, t), pr = op === "+" || op === "-" ? P.add : P.mul; if (y.n < 0 && op === "+") return V(`${par(x, pr)} - ${number(-y.n, t)}`, pr, t); if (y.n < 0 && op === "-") return V(`${par(x, pr)} + ${number(-y.n, t)}`, pr, t); return V(`${par(x, pr)} ${op} ${par(y, pr + 1)}`, pr, t); }
    const u = isUnsigned(t), x = this.conv(a, t), y = this.conv(b, shift ? promoted(b.t) : t), rx = x.raw ? rangeOf(t) : range(x), ry = y.raw ? rangeOf(t) : range(y), small = sizeOf(t) === 4;
    if (op === "+" || op === "-" || op === "*") {
      const pr = op === "*" ? P.mul : P.add, all = op === "+" ? [rx[0] + ry[0], rx[1] + ry[1]] : op === "-" ? [rx[0] - ry[1], rx[1] - ry[0]] : [Math.min(rx[0] * ry[0], rx[0] * ry[1], rx[1] * ry[0], rx[1] * ry[1]), Math.max(rx[0] * ry[0], rx[1] * ry[1], rx[0] * ry[1], rx[1] * ry[0])], fine = fits(all, t);
      if (op === "*" && small && !fine && (x.raw || y.raw || (x.n ?? 0) > 0x1fffff || (y.n ?? 0) > 0x1fffff)) return V(`${this.help("times")}(${x.s}, ${y.s})`, P.pre, t, { raw: true });
      const far = small && !fine && (x.raw || y.raw || (u && (op === "-" || (op === "+" && ((x.n ?? 0) > 0x7fffffff || (y.n ?? 0) > 0x7fffffff))))), l = !u && !small ? this.cut(x) : x, r = y; if (op === "+" && u && y.n > 0x7fffffff && small) return V(`${par(l, pr)} - ${number(0x100000000 - y.n, t)}`, pr, t, { raw: true });
      if (r.n < 0 && op !== "*") return V(`${par(l, pr)} ${op === "+" ? "-" : "+"} ${number(-r.n, t)}`, pr, t, fine ? { r: all } : far ? { raw: true } : {}); return V(`${par(l, pr)} ${op} ${par(r, pr + 1)}`, pr, t, far ? { raw: true } : fine ? { r: all } : {});
    }
    if (op === "/" || op === "%") { const l = this.cut(x), r = this.cut(y), sure = rx[0] >= 0 && ry[0] >= 0 && !x.raw && !y.raw || u; return sure ? V(`${par(l, P.mul)} ${op === "/" ? "//" : "%"} ${par(r, P.mul + 1)}`, P.mul, t, { r: op === "/" ? [0, Math.max(0, rx[1])] : [0, r.n !== undefined ? r.n - 1 : ry[1]] }) : V(`${this.lib("cpp")}.${op === "/" ? "div" : "mod"}(${l.s}, ${r.s})`, P.pre, t); }
    if (op === "&") { if (y.n >= 0 && y.n <= 0x7fffffff) return V(`${par(x, P.band)} & ${par(y, P.band + 1)}`, P.band, t, { r: [0, y.n] }); if (x.n >= 0 && x.n <= 0x7fffffff) return V(`${par(x, P.band)} & ${par(y, P.band + 1)}`, P.band, t, { r: [0, x.n] }); } if (op === ">>") { const l = this.cut(x); if (rx[0] >= 0 && !x.raw || u) return V(`${par(l, P.shift)} >> ${par(y, P.shift + 1)}`, P.shift, t, y.n !== undefined ? { r: [0, Math.floor((x.raw ? 0xffffffff : rx[1]) / 2 ** y.n)] } : {}); return y.n !== undefined ? V(`${par(l, P.mul)} // ${2 ** y.n}`, P.mul, t) : V(`${par(l, P.mul)} // (1 << ${par(y, P.shift + 1)})`, P.mul, t); }
    if (op === "<<") { const fine = y.n !== undefined && fits([rx[0] * 2 ** y.n, rx[1] * 2 ** y.n], t); return V(`${par(x, P.shift)} << ${par(y, P.shift + 1)}`, P.shift, t, fine ? { r: [rx[0] * 2 ** y.n, rx[1] * 2 ** y.n] } : small ? { raw: true } : {}); }
    const w = WORDS[op]; if (!w) { this.problem(`"${op}" is not known`, at); return V("0", P.lit, T.int); } const l = this.cut(x), r = this.cut(y), top = 2 ** Math.ceil(Math.log2(Math.max(rx[1], ry[1]) + 1)) - 1; return V(`${par(l, w[1])} ${w[0]} ${par(r, w[1] + 1)}`, w[1], t, rx[0] >= 0 && ry[0] >= 0 && top <= 0xffffffff ? { r: [0, top] } : {});
  }
  fold(op, a, b, t) { if (isReal(t)) { const r = { "+": a + b, "-": a - b, "*": a * b, "/": a / b }[op]; return r === undefined ? null : r; } if ((op === "/" || op === "%") && !b) return null; const A = BigInt(Math.trunc(a)), B = BigInt(Math.trunc(b)), r = { "+": () => A + B, "-": () => A - B, "*": () => A * B, "/": () => A / B, "%": () => A % B, "&": () => A & B, "|": () => A | B, "^": () => A ^ B, "<<": () => A << B, ">>": () => A >> B }[op]?.(); return r === undefined ? null : sizeOf(t) === 8 ? Number(r) : Number(isUnsigned(t) ? BigInt.asUintN(32, r) : BigInt.asIntN(32, r)); }
  both(e) {
    const and = e.op === "&&", a = this.condition(e.a); if (a.n !== undefined) return !!a.n === and ? this.condition(e.b) : a; let b; const lines = this.apart(() => { b = this.condition(e.b); }); if (lines.length) { const n = this.fresh("ok"); this.line(`local ${n} = ${a.s}`); this.line(and ? `if ${n} then` : `if not ${n} then`); this.inside([...lines, `${n} = ${b.s}`]); this.line("end"); return V(n, P.pre, T.bool, { fixed: true }); }
    if (b.n !== undefined && !!b.n === and) return a; const p = and ? P.and : P.or; return V(`${par(a, p)} ${and ? "and" : "or"} ${par(b, p + 1)}`, p, T.bool);
  }
  _cond(e) {
    const c = this.condition(e.c); if (c.n !== undefined) return this.ev(c.n ? e.a : e.b); let a, b; const la = this.apart(() => { a = this.ev(e.a); }), lb = this.apart(() => { b = this.ev(e.b); }); let t;
    if (a.fns || b.fns) t = a.fns ? (b.fns ? ptr(a.fns[0].t) : b.t) : a.t; else if (isVoid(a.t) || isVoid(b.t)) { this.line(`if ${c.s} then`); this.inside(this.apart(() => { this.o.push(...la); this.finish(a); })); this.line("else"); this.inside(this.apart(() => { this.o.push(...lb); this.finish(b); })); this.line("end"); return V("nil", P.lit, T.void, { done: true }); } else if (isBool(a.t) && isBool(b.t)) t = T.bool; else if (isNum(a.t) && isNum(b.t)) t = plain(a.t).k === "enum" && key(plain(a.t)) === key(plain(b.t)) ? a.t : usual(a.t, b.t); else if (isPtr(a.t) || isPtr(b.t)) { t = isPtr(a.t) && a.n !== 0 ? decay(a.t) : decay(b.t); if (isPtr(a.t) && isPtr(b.t) && t.to.k === "cls" && decay(b.t).to.k === "cls" && baseAt(t.to.d, decay(b.t).to.d) !== null) t = decay(b.t); if (!isPtr(t)) t = ptr(T.void); } else t = a.t.k === "cls" ? a.t : b.t;
    const text = isText(t); let x, y; la.push(...this.apart(() => { x = this.cut(this.conv(a, t, { at: e.at })); })); lb.push(...this.apart(() => { y = this.cut(this.conv(b, t, { at: e.at })); })); void text; const both = t.k === "cls" && a.at && b.at && !isVec(t);
    if (!la.length && !lb.length) {
      if (isBool(t)) { if (x.n === 1 && y.n === 0) return c; if (x.n === 0 && y.n === 1) return this.not(c); if (y.n === 0) return V(`${par(c, P.and)} and ${par(x, P.and + 1)}`, P.and, T.bool); if (x.n === 1) return V(`${par(c, P.or)} or ${par(y, P.or + 1)}`, P.or, T.bool); }
      else if (isNum(t) || isVec(t) || x.sure || y.s === "nil") { const r = V(`${par(c, P.and)} and ${par(x, P.and + 1)} or ${par(y, P.or + 1)}`, P.or, t, isInt(t) ? { r: [Math.min(range(x)[0], range(y)[0]), Math.max(range(x)[1], range(y)[1])] } : { sure: x.sure && y.sure }); if (both) r.at = () => `(${r.s})`; return r; } else if (x.s === "nil" || y.sure) { const n = this.not(c); return V(`${par(n, P.and)} and ${par(y, P.and + 1)} or ${par(x, P.or + 1)}`, P.or, t); }
    }
    const n = this.fresh("value"); this.line(`local ${n}`); this.line(`if ${c.s} then`); this.inside([...la, `${n} = ${x.s}`]); this.line("else"); this.inside([...lb, `${n} = ${y.s}`]); this.line("end"); return V(n, P.pre, t, { fixed: true, at: both ? () => n : undefined, sure: x.sure && y.sure });
  }
  _cast(e) {
    let t = e.t; if (isVoid(t)) { this.effect(e.e); return V("nil", P.lit, T.void, { done: true }); } const v = this.ev(e.e); if (t.k === "ref") { const u = t.to; if (v.t.k === "cls" && u.k === "cls" && !isVec(u)) { if (baseAt(v.t.d, u.d) !== null) return { ...this.up(v, v.t.d, u.d), t: u }; } if (key(plain(v.t)) === key(plain(u)) || (isVec(v.t) && isVec(u))) return { ...v, t: u }; const p = this.conv(V(this.place(v), P.pre, ptr(v.t)), ptr(u), { cast: true, at: e.at }); return this.deref(p, e.at); }
    if (v.fns) return this.functionAs(v, t, e.at); if (t.k === "enum" && isNum(v.t)) return { ...this.conv(v, isReal(v.t) ? T.int : v.t), t }; return isNum(t) && isNum(v.t) ? this.conv(v, t) : this.conv(v, t, { cast: true, at: e.at });
  }
  _make(e) { if (e.t.k !== "cls" && e.t.k !== "arr") return e.args.length ? this._cast({ ...e, k: "cast", t: e.t, e: e.args[0] }) : this.zero(e.t); if (e.args[0]?.k === "list") { if (isVec(e.t)) return this.vecOf(this.several(e.args[0].items.map((x) => () => this.ev(x))), e.at); return this.make(e.t, [], { list: this.tableOf(e.args[0], e.t, e.at), at: e.at }); } return this.make(e.t, this.several(e.args.map((x) => () => this.ev(x))), { at: e.at }); }
  _new(e) {
    let how = "new"; if (e.place) { const l = this.several(e.place.map((x) => () => this.ev(x))), a = l[0]; if (isPtr(a.t) && !(decay(a.t).to.k === "cls" && /Heap/.test(decay(a.t).to.d.name))) return this.built(e, a); how = isPtr(a.t) || a.n === 0 && l.length > 1 ? { heap: a.n === 0 ? "nil" : a.s, align: l[1] ? l[1].s : "0" } : { heap: "nil", align: a.s }; }
    if (e.count) { const c = this.cut(this.conv(this.ev(e.count), T.long)), t = e.t, name = c.n !== undefined ? this.kindOf(arr(t, c.n)) : `${JSON.stringify(`${this.say(t)}[`)} .. ${par(c, P.cat + 1)} .. "]"`; this.sized(t); const s = typeof how === "string" ? `${this.lib("cpp")}.new(${name})` : `${this.lib("cpp")}.newIn(${how.heap}, ${how.align}, ${name})`; if (t.k === "cls" && !isVec(t) && this.work(t.d) !== "none") { const n = this.hold(V(s, P.pre, ptr(t), { sure: true }), "list"); this.eachMade(n.s, c, t.d); return n; } return V(s, P.pre, ptr(t), { sure: true, temp: true, call: s }); }
    if (e.args?.[0]?.k === "list") return this.asPointer(this.make(e.t, [], { how, list: this.tableOf(e.args[0], e.t, e.at) }), e.t); return this.asPointer(this.make(e.t, this.several((e.args || []).map((x) => () => this.ev(x))), { how, at: e.at }), e.t);
  }
  asPointer(v, t) { return V(v.s, v.p, ptr(t), { sure: true, call: v.call }); }
  /** new (place) T(…): the constructor runs on memory that is already there. */
  built(e, a) { const p = this.hold(this.conv(a, ptr(e.t), { cast: true }), "made"), vs = this.several((e.args || []).map((x) => () => this.ev(x))); this.construct(p.s, e.t, vs, e.at); return V(p.s, P.pre, ptr(e.t), { sure: true, fixed: true }); }
  _delete(e) { const v = this.ev(e.e), t = decay(v.t).to; if (t?.k === "cls") { const f = this.dtorOf(t.d); if (f) { this.use(t.d); this.nameOf(f); } } const s = `${this.lib("cpp")}.delete(${v.s})`; return V(s, P.pre, T.void, { call: s }); }
  _call(e) {
    const f = strip(e.f), quiet = this.loose === e;
      if (f.k === "name" && f.decls[0].d === "fn") { const r = this.builtIn(f, e); if (r) return r; } const list = [() => this.ev(f), ...e.args.map((x) => () => this.ev(x))]; const [g, ...vs] = this.several(list); this.quiet = quiet; if (g.dtor) return this.destroyed(g.dtor, e.at); if (g.through) return this.callMember(g.object, g.through, vs, e.at);
      if (g.fns) { const all = g.fns, x = this.pick(all, vs, g.targs, g.object?.t || (g.member && !g.object ? this.fn?.f.cls && { c: this.fn.f.t.c } : null)); if (!x) { return this.unknown(`No "${f.name || "function"}" takes these values`, e.at, all[0]?.t?.ret ? value(all[0].t.ret) : T.int); } let o = g.object || null; if (!o && x.cls && !x.static && this.fn?.f.cls !== x.cls) { const d = this.fn?.f.cls; if (!d || baseAt(d, x.cls) === null) { return this.unknown(`"${x.name}" needs an object`, e.at, value(x.t.ret)); } } return this.invoke(x, o, vs, { direct: g.direct || (f.k === "name" && f.qual?.d === "class" && x.cls && !x.static), at: e.at }); }
      if (g.t.k === "cls") { const x = this.operator("operator()", g, vs); if (x) return this.invoke(x, g, vs, { at: e.at }); } const t = decay(g.t); if (t.k === "ptr" && t.to.k === "fn") { const args = t.to.params.map((p, i) => this.pass(vs[i], p, { game: true, at: e.at })); return this.result(`${par(g, P.pre)}(${args.join(", ")})`, t.to.ret); } return this.unknown("This is not a function", e.at, T.int);
  }
  /** (object->*pointer)(…) */
  callMember(o, m, vs, at) { const t = m.t.to; if (t?.k !== "fn") { return this.unknown("This is not a pointer to a function of a class", at, T.int); } const args = t.params.map((p, i) => this.pass(vs[i], p, { game: true, at })); return this.result(`${this.help("callMember")}(${[m.s, `"${this.sign(t, null, ptr(m.t.d ? cls(m.t.d) : T.void))}"`, o.s, ...args].join(", ")})`, t.ret); }
  destroyed(o, at) { const f = this.dtorOf(o.t.d); if (!f || !this.does(f)) return V("nil", P.lit, T.void, { done: true }); return this.invoke(f, o, [], { at }); }
  /** What the compiler knows by itself. */
  builtIn(f, e) {
    const d = f.decls[0], n = f.name, one = () => this.ev(e.args[0]); if (d.owner && d.owner.path.length) return null; switch (n) {
      case "__fabsf": case "__fabs": case "fabs": case "fabsf": { const v = one(), t = n === "__fabsf" ? T.float : T.double, x = this.conv(v, isReal(v.t) ? v.t : t); return V(`math.abs(${x.s})`, P.pre, t); } case "__fnabsf": return V(`-math.abs(${this.conv(one(), T.float).s})`, P.un, T.float); case "__abs": case "abs": return V(`math.abs(${this.cut(this.conv(one(), T.int)).s})`, P.pre, T.int, { r: [0, 0x7fffffff] });
      case "__frsqrte": return V(`1 / math.sqrt(${this.conv(one(), T.double).s})`, P.mul, T.double); case "__fres": return V(`1 / ${par(this.conv(one(), T.float), P.mul + 1)}`, P.mul, T.float); case "__cntlzw": return V(`${this.help("zeros")}(${this.conv(one(), T.uint, { mem: true }).s})`, P.pre, T.int, { r: [0, 32] }); case "__sync": case "__isync": return V("nil", P.lit, T.void, { done: true });
      case "__fsel": { const [a, b, c] = this.several(e.args.map((x) => () => this.simple(this.conv(this.ev(x), T.float)))); return V(`${par(a, P.cmp + 1)} >= 0 and ${par(b, P.and + 1)} or ${par(c, P.or + 1)}`, P.or, T.float); } case "__fmadds": { const [a, b, c] = this.several(e.args.map((x) => () => this.conv(this.ev(x), T.double))); return V(`${par(a, P.mul)} * ${par(b, P.mul + 1)} + ${par(c, P.add + 1)}`, P.add, T.double); }
      case "__builtin_va_info": { const a = strip(e.args[0]), v = this.ev(a.k === "un" && a.op === "&" ? a.a : a); if (!this.fn?.f.t.va) this.problem("va_start is only for a function with ...", e.at); return V("va", P.lit, T.void, { call: `${this.lib("cpp")}.copy(${this.lib("cpp")}.cast("u32*", ${v.s}), ${this.fn.values || "nil"}, 3)` }); } case "__alloca": return V(`${this.lib("cpp")}.temp("u8[" .. ${this.cut(one()).s} .. "]")`, P.pre, ptr(T.void), { sure: true });
    } return null;
  }
  _asm(e) { this.problem("Assembly is not a value", e.at); return V("0", P.lit, T.int); }

  // ---- A value nobody reads
  finish(v) { if (v.done || v.s === "nil" || !v.s) return; if (v.call) { this.line(v.call[0] === "(" ? `;${v.call}` : v.call); return; } if (/[(:]/.test(v.s) && !/^[\w.]+$/.test(v.s)) this.line(`local _ = ${v.s}`); }
  effect(e) {
    const x = strip(e); if (x.k === "comma") { this.effect(x.a); this.effect(x.b); return; } if (x.k === "bin" && (x.op === "&&" || x.op === "||")) { const c = this.condition(x.a), lines = this.apart(() => this.effect(x.b)); if (lines.length) { this.line(`if ${(x.op === "&&" ? c : this.not(c)).s} then`); this.inside(lines); this.line("end"); } return; }
      if (x.k === "cond") { const c = this.condition(x.c), a = this.apart(() => this.effect(x.a)), b = this.apart(() => this.effect(x.b)); this.branches(c, a, b); return; } this.loose = x; const v = this.ev(x); this.loose = null; this.finish(v);
  }
  branches(c, a, b) { if (!a.length && !b.length) return; if (!a.length) { c = this.not(c); a = b; b = []; } this.line(`if ${c.s} then`); this.inside(a); if (b.length) { this.line("else"); this.inside(b); } this.line("end"); }
}
const quoteWide = (s) => `"${s.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/[\x00-\x1f\x7f-\xff]/g, (c) => `\\${String(c.charCodeAt(0)).padStart(3, "0")}`)}"`;
const balanced = (s) => { let n = 0; for (const c of s) { if (c === "(" || c === "[") n++; else if (c === ")" || c === "]") n--; if (n < 0) return false; } return n === 0; };
/** What in a tree does not lead to other trees. */
export const SKIP = new Set(["t", "at", "decls", "qual", "targs", "within", "scope", "toks", "end", "ops", "field", "base"]);
export { strip, chain, ref };
